// In-browser stand-in for apps/api, built on contracts/fixtures/quests.
// Used when VITE_MOCK=1, or automatically when the API is not reachable.
import zonesFixture from '@fixtures/zones.json';
import questsFixture from '@fixtures/quests.json';
import leaderboardFixture from '@fixtures/leaderboard.json';
import feedFixture from '@fixtures/feed.json';
import rewardsFixture from '@fixtures/rewards.json';
import duelFixture from '@fixtures/duel.json';
import type {
  Clip,
  ClipRecord,
  CompletionResult,
  Duel,
  DuelSide,
  Reward,
  Voucher,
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

type MockDuel = Duel & { correct: number[] };

interface MockState {
  player: Me | null;
  extraCompletions: Record<string, number>;
  flashBase: number; // ms epoch when the fixture flash quest "started"
  vouchers?: Voucher[];
  stockUsed?: Record<string, number>;
  duels?: Record<string, MockDuel>;
}

const mockClips: ClipRecord[] = [];

// Answers to the fixture trivia (the API keeps these server-side).
const TRIVIA_ANSWERS = [1, 1, 2, 0, 1];

function live(name: string, data: unknown) {
  window.dispatchEvent(new CustomEvent(`bpq:${name}`, { detail: data }));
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
    await wait(1200);
    const r = complete(playerId, findQuest(questId), true, 'Am primit materialele. Montez clipul acum!');
    const clip: Clip = { id: `c-${Math.random().toString(16).slice(2, 6)}`, project_id: 'demo01', status: 'rendering', progress: 0.1 };
    mockClips.unshift({ player_id: r.player.id, quest_id: questId, project_id: 'demo01', clip_id: clip.id, created_at: new Date().toISOString(), clip });
    // No renderer in fixture mode: pretend it finishes in a few seconds.
    [0.45, 0.8].forEach((progress, i) =>
      setTimeout(() => live('clip', { player_id: r.player.id, project_id: 'demo01', clip: { ...clip, progress } }), 1500 * (i + 1)),
    );
    setTimeout(() => {
      const done: Clip = { ...clip, status: 'done', progress: 1 };
      mockClips[0] = { ...mockClips[0], clip: done };
      live('clip', { player_id: r.player.id, project_id: 'demo01', clip: done });
    }, 5000);
    return { ...r, project_id: 'demo01', clip };
  },

  async clips(playerId: string | null): Promise<ClipRecord[]> {
    return mockClips.filter((c) => c.player_id === playerId);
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
    const others = lb.top.filter((e) => e.xp > p.xp);
    if (others.length < lb.top.length) {
      // I made the visible top: insert me and re-rank.
      const top = [...lb.top, me].sort((x, y) => y.xp - x.xp).slice(0, lb.top.length).map((e, i) => ({ ...e, rank: i + 1 }));
      return { ...lb, top, me: top.find((e) => e.player_id === p.id), around_me: undefined };
    }
    const around = [
      { ...me, rank: me.rank - 1, player_id: 'p-up', nickname: 'Sami', avatar: '🐙', xp: me.xp + 25 },
      me,
      { ...me, rank: me.rank + 1, player_id: 'p-down', nickname: 'Irina', avatar: '🌸', xp: Math.max(0, me.xp - 20) },
    ];
    return { ...lb, me, around_me: around };
  },

  async feed(): Promise<FeedItem[]> {
    return feedFixture as FeedItem[];
  },

  async player(id: string): Promise<Player> {
    if (state.player?.id === id) return publicPlayer(state.player);
    const lb = leaderboardFixture as Leaderboard;
    const e = [...lb.top, ...(lb.around_me ?? [])].find((x) => x.player_id === id);
    if (!e) throw new ApiError(404, 'Jucătorul nu există.');
    return {
      id: e.player_id,
      nickname: e.nickname,
      avatar: e.avatar,
      xp: e.xp,
      shells: 0,
      level: levelFor(e.xp),
      rank_day: e.rank,
      rank_all: e.rank * 3,
      created_at: new Date().toISOString(),
    };
  },

  async rewards(): Promise<Reward[]> {
    const used = state.stockUsed ?? {};
    return (rewardsFixture as Reward[]).map((r) => ({ ...r, stock: Math.max(0, r.stock - (used[r.id] ?? 0)) }));
  },

  async vouchers(playerId: string | null): Promise<Voucher[]> {
    return (state.vouchers ?? []).filter((v) => v.player_id === playerId);
  },

  async redeem(playerId: string | null, rewardId: string): Promise<{ voucher: Voucher; player: Player }> {
    await wait(500);
    const p = requirePlayer(playerId);
    const r = (await mock.rewards()).find((x) => x.id === rewardId);
    if (!r) throw new ApiError(404, 'Premiul nu există.');
    if (r.tier !== 'shop') throw new ApiError(409, 'Premiul ăsta nu se cumpără, se câștigă.');
    if (r.stock <= 0) throw new ApiError(409, 'S-a terminat stocul. Revino la următorul drop!');
    if (p.shells < r.cost) throw new ApiError(409, `Îți mai trebuie ${r.cost - p.shells} scoici.`);
    p.shells -= r.cost;
    state.stockUsed = { ...(state.stockUsed ?? {}), [r.id]: (state.stockUsed?.[r.id] ?? 0) + 1 };
    const part = () => Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X');
    const voucher: Voucher = {
      code: `BP-${part()}-${part()}`,
      reward_id: r.id,
      reward_name: r.name,
      player_id: p.id,
      status: 'issued',
      created_at: new Date().toISOString(),
    };
    state.vouchers = [voucher, ...(state.vouchers ?? [])];
    save();
    return { voucher, player: publicPlayer(p) };
  },

  async duels(playerId: string | null): Promise<Duel[]> {
    return Object.values(state.duels ?? {})
      .filter((d) => d.challenger.id === playerId || d.opponent.id === playerId)
      .map(publicDuel)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async duel(id: string): Promise<Duel> {
    const d = state.duels?.[id];
    if (!d) throw new ApiError(404, 'Duelul nu există.');
    return publicDuel(d);
  },

  // Fixture duels: the opponent is a bot that accepts and answers on its own.
  async createDuel(playerId: string | null, opponentId: string, stake: number): Promise<Duel> {
    await wait(300);
    const p = requirePlayer(playerId);
    if (opponentId === p.id) throw new ApiError(400, 'Nu te poți provoca singur.');
    if (stake > p.shells) throw new ApiError(409, 'Nu ai destule scoici pentru miza asta.');
    const opp = await mock.player(opponentId);
    const me: DuelSide = { id: p.id, nickname: p.nickname, avatar: p.avatar };
    const them: DuelSide = { id: opp.id, nickname: opp.nickname, avatar: opp.avatar };
    const qs = (duelFixture as Duel).questions;
    const d: MockDuel = {
      id: `d-${Math.random().toString(16).slice(2, 6)}`,
      challenger: me,
      opponent: them,
      stake,
      status: 'pending',
      questions: qs,
      answers: { [me.id]: qs.map(() => null), [them.id]: qs.map(() => null) },
      scores: { [me.id]: 0, [them.id]: 0 },
      created_at: new Date().toISOString(),
      correct: TRIVIA_ANSWERS,
    };
    p.shells -= stake;
    state.duels = { ...(state.duels ?? {}), [d.id]: d };
    save();
    live('player', publicPlayer(p));
    setTimeout(() => {
      d.status = 'active';
      save();
      live('duel', publicDuel(d));
      qs.forEach((_, i) =>
        setTimeout(() => {
          if (d.status !== 'active') return;
          const choice = Math.random() < 0.6 ? d.correct[i] : (d.correct[i] + 1) % 4;
          answer(d, them.id, i, choice);
        }, (i + 1) * 2600 + Math.random() * 1200),
      );
    }, 1500);
    return publicDuel(d);
  },

  async answerDuel(playerId: string | null, id: string, index: number, choice: number) {
    const d = state.duels?.[id];
    if (!d) throw new ApiError(404, 'Duelul nu există.');
    if (d.status !== 'active') throw new ApiError(409, 'Duelul nu e activ.');
    const p = requirePlayer(playerId);
    if (d.answers[p.id]?.[index] !== null) throw new ApiError(409, 'Ai răspuns deja la întrebarea asta.');
    const correct = answer(d, p.id, index, choice);
    return { correct, duel: publicDuel(d) };
  },

  reset() {
    state = { player: null, extraCompletions: {}, flashBase: Date.now() - 2 * 60_000 };
    save();
  },
};

function publicDuel(d: MockDuel): Duel {
  const { correct: _correct, ...rest } = d;
  return JSON.parse(JSON.stringify(rest));
}

function answer(d: MockDuel, who: string, index: number, choice: number): boolean {
  d.answers[who][index] = choice;
  const correct = d.correct[index] === choice;
  if (correct) d.scores[who] += 1;
  const finished = Object.values(d.answers).every((a) => a.every((x) => x !== null));
  if (finished) {
    d.status = 'done';
    const [a, b] = [d.challenger.id, d.opponent.id];
    d.winner_id = d.scores[a] === d.scores[b] ? null : d.scores[a] > d.scores[b] ? a : b;
    const p = state.player;
    if (p && (p.id === a || p.id === b)) {
      if (d.winner_id === p.id) {
        p.shells += d.stake * 2;
        p.xp += 30;
        p.level = levelFor(p.xp);
      } else if (d.winner_id === null) p.shells += d.stake;
      live('player', publicPlayer(p));
    }
  }
  save();
  live('duel', publicDuel(d));
  return correct;
}
