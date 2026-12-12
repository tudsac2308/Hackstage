import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "../config.js";
import { emit } from "./events.js";
import type {
  Completion,
  FeedItem,
  LeaderboardEntry,
  LedgerEntry,
  Leaderboard,
  Player,
  Quest,
  Reward,
  Station,
  StoredDuel,
  StoredPlayer,
  StoredQuest,
  Voucher,
  Zone,
} from "./types.js";

// In-memory game state, persisted to data/quests/state.json (no DB, AGENTS.md).

export interface State {
  zones: Zone[];
  quests: StoredQuest[];
  stations: Station[];
  players: StoredPlayer[];
  completions: Completion[];
  ledger: LedgerEntry[];
  duels: StoredDuel[];
  rewards: Reward[];
  vouchers: Voucher[];
  feed: FeedItem[];
}

const dir = resolve(config.dataDir, "quests");
const file = resolve(dir, "state.json");
const fixtures = resolve(config.fixturesDir, "quests");

export const now = () => new Date().toISOString();
export const today = () => now().slice(0, 10);
export const newId = (prefix: string) => `${prefix}-${randomBytes(4).toString("hex")}`;

// Secret answers for the seeded code quests (shown on the stage screen via /api/admin/codes).
const SEED_CODES: Record<string, string> = { "q-cod-scena": "NIBIRU27", "q-lidl-snack": "LIDL50" };

function readFixture<T>(name: string): T {
  return JSON.parse(readFileSync(resolve(fixtures, `${name}.json`), "utf8")) as T;
}

const FAKE_NAMES = [
  "NibiFan", "Costi", "AnaMaria", "Vlad2k", "Bianca", "Teo", "Mara", "Dragos", "Ioana", "Rares",
  "Sami", "Luca", "Irina", "Matei", "Andra", "Bogdan", "Delia", "Eric", "Flavia", "Gabi",
  "Horia", "Ilinca", "Jessica", "Kevin", "Larisa", "Mihnea", "Nora", "Ovidiu", "Patri", "Radu",
  "Sonia", "Tudor", "Uca", "Vera", "Wendy", "Xenia", "Yanis", "Zoe", "Alex", "Cristi",
];
const AVATARS = ["😎", "🌊", "🔥", "💚", "🎧", "🦋", "🏀", "🌴", "⚡", "🐙", "🎯", "🌸", "🚀", "👽", "🦈", "🍉", "🎤", "🪩"];

function seed(): State {
  const zones = readFixture<Zone[]>("zones").map(({ done_count: _d, ...z }) => z);
  // Flash quests are created live by the Quest Master, so the fixture one is not seeded.
  const quests: StoredQuest[] = readFixture<Quest[]>("quests")
    .filter((q) => !q.flash)
    .map(({ done: _d, ...q }) => ({ ...q, ...(SEED_CODES[q.id] ? { code: SEED_CODES[q.id] } : {}) }));
  const stations: Station[] = quests
    .filter((q) => q.station_id)
    .map((q) => ({ id: q.station_id!, name: q.spot, quest_id: q.id }));
  const rewards = readFixture<Reward[]>("rewards");

  // 300 fake players with a long-tail XP curve so a new player has people to overtake.
  const players: StoredPlayer[] = [];
  const ledger: LedgerEntry[] = [];
  const t = now();
  for (let i = 0; i < 300; i++) {
    const base = FAKE_NAMES[i % FAKE_NAMES.length];
    const nickname = i < FAKE_NAMES.length ? base : `${base}${i}`;
    const xp = Math.round(5200 * Math.pow(0.985, i) + Math.random() * 60);
    const id = `p-f${String(i).padStart(3, "0")}`;
    players.push({
      id,
      nickname,
      avatar: AVATARS[i % AVATARS.length],
      xp,
      xp_day: Math.round(xp * (0.25 + Math.random() * 0.35)),
      day: today(),
      fake: true,
      created_at: t,
    });
    ledger.push({ id: newId("l"), player_id: id, delta: Math.round(xp * 0.4), reason: "seed", ref_id: "seed", created_at: t });
  }
  return { zones, quests, stations, players, completions: [], ledger, duels: [], rewards, vouchers: [], feed: [] };
}

function load(): State {
  if (process.env.QUESTS_RESET !== "1" && existsSync(file)) {
    try {
      return JSON.parse(readFileSync(file, "utf8")) as State;
    } catch {
      // corrupt file -> reseed below
    }
  }
  return seed();
}

export let state: State = load();

let saveTimer: NodeJS.Timeout | undefined;
export function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify(state));
    renameSync(`${file}.tmp`, file);
  }, 500);
}
save();

export function resetState() {
  state = seed();
  save();
}

// ---------- players ----------

export const levelOf = (xp: number) => Math.floor(Math.sqrt(xp / 100)) + 1;

export const shellsOf = (playerId: string) =>
  state.ledger.reduce((sum, l) => (l.player_id === playerId ? sum + l.delta : sum), 0);

function dayXp(p: StoredPlayer) {
  return p.day === today() ? p.xp_day : 0;
}

function ranked(scope: "day" | "all") {
  const key = scope === "day" ? dayXp : (p: StoredPlayer) => p.xp;
  return [...state.players].sort((a, b) => key(b) - key(a) || a.created_at.localeCompare(b.created_at)).map(
    (p, i): LeaderboardEntry => ({ rank: i + 1, player_id: p.id, nickname: p.nickname, avatar: p.avatar, xp: key(p) }),
  );
}

export function leaderboard(scope: "day" | "all", playerId?: string): Leaderboard {
  const all = ranked(scope);
  const out: Leaderboard = { scope, top: all.slice(0, 100) };
  const i = playerId ? all.findIndex((e) => e.player_id === playerId) : -1;
  if (i >= 0) {
    out.me = all[i];
    out.around_me = all.slice(Math.max(0, i - 2), i + 3);
  }
  return out;
}

export function findPlayer(id: string | undefined) {
  return id ? state.players.find((p) => p.id === id) : undefined;
}

export function toPlayer(p: StoredPlayer): Player {
  return {
    id: p.id,
    nickname: p.nickname,
    avatar: p.avatar,
    xp: p.xp,
    shells: shellsOf(p.id),
    level: levelOf(p.xp),
    rank_day: ranked("day").findIndex((e) => e.player_id === p.id) + 1,
    rank_all: ranked("all").findIndex((e) => e.player_id === p.id) + 1,
    created_at: p.created_at,
  };
}

export const playerRef = (p: StoredPlayer) => ({ id: p.id, nickname: p.nickname, avatar: p.avatar });

export function addXp(p: StoredPlayer, xp: number) {
  const before = levelOf(p.xp);
  if (p.day !== today()) {
    p.day = today();
    p.xp_day = 0;
  }
  p.xp += xp;
  p.xp_day += xp;
  const after = levelOf(p.xp);
  if (after > before) pushFeed("level_up", `${p.avatar} ${p.nickname} a ajuns la nivelul ${after}`);
}

export function addShells(playerId: string, delta: number, reason: LedgerEntry["reason"], ref: string) {
  state.ledger.push({ id: newId("l"), player_id: playerId, delta, reason, ref_id: ref, created_at: now() });
}

// ---------- feed + live updates ----------

export function pushFeed(kind: FeedItem["kind"], text: string) {
  const item: FeedItem = { id: newId("f"), kind, text, created_at: now() };
  state.feed.unshift(item);
  state.feed.length = Math.min(state.feed.length, 200);
  emit("feed", item);
  return item;
}

let lbTimer: NodeJS.Timeout | undefined;
/** Broadcast the day top 10, at most once per second. */
export function leaderboardChanged() {
  if (lbTimer) return;
  lbTimer = setTimeout(() => {
    lbTimer = undefined;
    emit("leaderboard", { scope: "day", top: ranked("day").slice(0, 10) });
  }, 1000);
}

export function playerChanged(p: StoredPlayer) {
  emit("player", toPlayer(p));
  leaderboardChanged();
  save();
}

// ---------- quests ----------

export function toQuest(q: StoredQuest, playerId?: string): Quest {
  const { code: _c, ...pub } = q;
  const out: Quest = { ...pub };
  if (playerId) out.done = isDone(playerId, q.id);
  return out;
}

export const isDone = (playerId: string, questId: string) =>
  state.completions.some((c) => c.player_id === playerId && c.quest_id === questId && c.status === "approved");

export function isActive(q: StoredQuest, at = Date.now()) {
  if (q.starts_at && Date.parse(q.starts_at) > at) return false;
  if (q.ends_at && Date.parse(q.ends_at) < at) return false;
  return true;
}

export class GameError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

/** Checks whether a player may complete a quest; throws GameError with a Romanian message. */
export function assertCanComplete(p: StoredPlayer, q: StoredQuest) {
  if (isDone(p.id, q.id)) throw new GameError(409, "Ai făcut deja acest quest.");
  if (!isActive(q)) throw new GameError(409, "Quest-ul nu e activ acum.");
  if (q.max_completions && q.completions >= q.max_completions)
    throw new GameError(409, "Au terminat deja primii " + q.max_completions + ". Data viitoare!");
  const zone = state.zones.find((z) => z.id === q.zone_id);
  if (zone && levelOf(p.xp) < zone.unlock_level)
    throw new GameError(403, `Zona ${zone.name} se deblochează la nivelul ${zone.unlock_level}.`);
}

/** Records a completion, pays XP + shells for approved ones, and broadcasts updates. */
export function complete(p: StoredPlayer, q: StoredQuest, approved: boolean, reason?: string): Completion {
  const firstToday =
    approved &&
    !state.completions.some((c) => c.player_id === p.id && c.status === "approved" && c.created_at.startsWith(today()));
  const xp = approved ? q.xp + (firstToday ? 20 : 0) : 0;
  const c: Completion = {
    id: newId("c"),
    player_id: p.id,
    quest_id: q.id,
    status: approved ? "approved" : "rejected",
    ...(reason ? { reason } : {}),
    xp,
    shells: approved ? q.shells : 0,
    created_at: now(),
  };
  state.completions.push(c);
  if (approved) {
    q.completions += 1;
    addShells(p.id, q.shells, "quest", c.id);
    addXp(p, xp);
    pushFeed("completion", `${p.avatar} ${p.nickname} a terminat „${q.title}” (+${xp} XP)`);
  }
  playerChanged(p);
  return c;
}

// ---------- rotating QR ----------

const stationSecret = (stationId: string) => createHmac("sha256", config.questsSecret).update(stationId).digest();
const windowOf = (ms: number) => Math.floor(ms / 30_000);

export function stationToken(stationId: string, at = Date.now()) {
  return createHmac("sha256", stationSecret(stationId)).update(String(windowOf(at))).digest("hex").slice(0, 10);
}

/** Accepts the current and previous 30 s window (60 s effective). */
export function checkStationToken(stationId: string, token: string) {
  const t = Date.now();
  return token === stationToken(stationId, t) || token === stationToken(stationId, t - 30_000);
}

export const tokenExpiresIn = () => 30 - Math.floor((Date.now() % 30_000) / 1000);
