// In-browser stand-in for apps/api, built on contracts/fixtures/quests.
// Used when VITE_MOCK=1, or automatically when the API is not reachable.
import zonesFixture from '@fixtures/zones.json';
import questsFixture from '@fixtures/quests.json';
import leaderboardFixture from '@fixtures/leaderboard.json';
import feedFixture from '@fixtures/feed.json';
import type {
  CompletionResult,
  FeedItem,
  Leaderboard,
  Me,
  Player,
  Quest,
  Zone,
} from './types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const KEY = 'bpq-mock-v1';
const FLASH_MINUTES = 15;

interface MockState {
  player: Me | null;
  extraCompletions: Record<string, number>;
  flashBase: number; // ms epoch when the fixture flash quest "started"
}

function load(): MockState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as MockState;
  } catch {
    /* storage unavailable */
  }
  return { player: null, extraCompletions: {}, flashBase: Date.now() - 2 * 60_000 };
}

let state = load();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable */
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function levelFor(xp: number) {
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}

function rankFor(xp: number, base: number) {
  return Math.max(1, base - Math.floor(xp / 15));
}

function requirePlayer(id: string | null): Me {
  if (!state.player || state.player.id !== id) throw new ApiError(404, 'Jucătorul nu există.');
  return state.player;
}

function publicPlayer(p: Me): Player {
  const { completed: _completed, ...rest } = p;
  return rest;
}

function shiftFlash(q: Quest): Quest {
  if (!q.flash) return q;
  if (Date.now() > state.flashBase + FLASH_MINUTES * 60_000) {
    state.flashBase = Date.now() - 60_000;
    save();
  }
  return {
    ...q,
    starts_at: new Date(state.flashBase).toISOString(),
    ends_at: new Date(state.flashBase + FLASH_MINUTES * 60_000).toISOString(),
  };
}

function allQuests(): Quest[] {
  const done = new Set(state.player?.completed ?? []);
  return (questsFixture as Quest[]).map((q) =>
    shiftFlash({
      ...q,
      completions: q.completions + (state.extraCompletions[q.id] ?? 0),
      done: done.has(q.id),
    }),
  );
}

function findQuest(id: string): Quest {
  const q = allQuests().find((x) => x.id === id);
  if (!q) throw new ApiError(404, 'Quest-ul nu există.');
  return q;
}

function complete(
  playerId: string | null,
  quest: Quest,
  approved: boolean,
  reason?: string,
): CompletionResult {
  const p = requirePlayer(playerId);
  if (p.completed.includes(quest.id)) throw new ApiError(409, 'Ai făcut deja quest-ul ăsta.');
  let xp = 0;
  let shells = 0;
  if (approved) {
    xp = quest.xp + (p.completed.length === 0 ? 20 : 0);
    shells = quest.shells;
    p.xp += xp;
    p.shells += shells;
    p.level = levelFor(p.xp);
    p.rank_day = rankFor(p.xp, 301);
    p.rank_all = rankFor(p.xp, 1201);
    p.completed = [...p.completed, quest.id];
    state.extraCompletions[quest.id] = (state.extraCompletions[quest.id] ?? 0) + 1;
    save();
  }
  return {
    completion: {
      id: `c-${Math.random().toString(16).slice(2, 8)}`,
      player_id: p.id,
      quest_id: quest.id,
      status: approved ? 'approved' : 'rejected',
      reason,
      xp,
      shells,
      created_at: new Date().toISOString(),
    },
    quest: { ...findQuest(quest.id) },
    player: publicPlayer(p),
  };
}

export const mock = {
  async createPlayer(nickname: string, avatar: string): Promise<Player> {
    await wait(250);
    const taken = (leaderboardFixture as Leaderboard).top.some(
      (e) => e.nickname.toLowerCase() === nickname.toLowerCase(),
    );
    if (taken) throw new ApiError(409, 'Pseudonimul e deja luat. Încearcă altul.');
    state.player = {
      id: `p-${Math.random().toString(16).slice(2, 6)}`,
      nickname,
      avatar,
      xp: 0,
      shells: 0,
      level: 1,
      rank_day: 301,
      rank_all: 1201,
      created_at: new Date().toISOString(),
      completed: [],
    };
    save();
    return publicPlayer(state.player);
  },

  async me(playerId: string | null): Promise<Me> {
    return { ...requirePlayer(playerId) };
  },

  async zones(): Promise<Zone[]> {
    const quests = allQuests().filter((q) => !q.flash);
    return (zonesFixture as Zone[])
      .map((z) => {
        const inZone = quests.filter((q) => q.zone_id === z.id);
        return {
          ...z,
          quest_count: inZone.length,
          done_count: inZone.filter((q) => q.done).length,
        };
      })
      .sort((a, b) => a.order - b.order);
  },

  async quests(zone?: string): Promise<Quest[]> {
    const qs = allQuests().filter((q) => !zone || q.zone_id === zone);
    return qs.sort((a, b) => Number(!!b.flash) - Number(!!a.flash));
  },

  async quest(id: string): Promise<Quest> {
    return findQuest(id);
  },

  async claim(playerId: string | null, stationId: string, token: string): Promise<CompletionResult> {
    await wait(400);
    if (!token) throw new ApiError(400, 'QR-ul nu e valid.');
    const p = requirePlayer(playerId);
    const candidates = allQuests().filter((q) => q.station_id === stationId);
    if (!candidates.length) throw new ApiError(404, 'Stația nu există.');
    const quest = candidates.find((q) => !p.completed.includes(q.id)) ?? candidates[0];
    return complete(playerId, quest, true, 'QR scanat la timp.');
  },

  async photo(playerId: string | null, questId: string, file: File): Promise<CompletionResult> {
    await wait(1600);
    const wrong = /gresit|wrong|reject/i.test(file.name);
    return complete(
      playerId,
      findQuest(questId),
      !wrong,
      wrong
        ? 'Nu văd ce cere quest-ul în poză. Încearcă din nou, mai de aproape.'
        : 'Se vede clar tot ce cere quest-ul. Bravo!',
    );
  },

  async code(playerId: string | null, questId: string, code: string): Promise<CompletionResult> {
    await wait(500);
    const ok = code.trim().length >= 4;
    return complete(
      playerId,
      findQuest(questId),
      ok,
      ok ? 'Cod corect!' : 'Codul nu e corect. Mai uită-te o dată.',
    );
  },

  async clip(playerId: string | null, questId: string): Promise<CompletionResult> {
    await wait(1800);
    return { ...complete(playerId, findQuest(questId), true, 'Clipul tău e în lucru.'), project_id: 'demo01' };
  },

  // Demo-only shortcut: stands in for the staff phone or the station QR.
  async simulate(playerId: string | null, questId: string): Promise<CompletionResult> {
    await wait(500);
    return complete(playerId, findQuest(questId), true, 'Confirmat (demo).');
  },

  async leaderboard(playerId: string | null): Promise<Leaderboard> {
    const lb = leaderboardFixture as Leaderboard;
    const p = state.player?.id === playerId ? state.player : null;
    if (!p) return lb;
    const me = { rank: p.rank_day, player_id: p.id, nickname: p.nickname, avatar: p.avatar, xp: p.xp };
    return { ...lb, me };
  },

  async feed(): Promise<FeedItem[]> {
    return feedFixture as FeedItem[];
  },

  reset() {
    state = { player: null, extraCompletions: {}, flashBase: Date.now() - 2 * 60_000 };
    save();
  },
};
