// Client for apps/api (docs/QUESTS_CONTRACTS.md §2).
// Requests go to same-origin /api; Vite proxies them to :4000, so phones on the
// laptop's IP need no extra config.
// VITE_MOCK=1 -> fixtures only; VITE_MOCK=0 -> API only; unset -> API, and fall
// back to fixtures if the API is down.
import { ApiError, mock } from './mock';
import type { ClipRecord, CompletionResult, Duel, FeedItem, Leaderboard, Me, Player, Quest, Reward, Voucher, Zone } from './types';

export { ApiError };

type Mode = 'api' | 'mock';
const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
const MOCK_SETTING = env.VITE_MOCK;
const BASE = (env.VITE_API_URL ?? '').replace(/\/$/, '');

let mode: Mode = MOCK_SETTING === '1' ? 'mock' : 'api';
const listeners = new Set<(m: Mode) => void>();

export function getMode(): Mode {
  return mode;
}

export function onModeChange(fn: (m: Mode) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function fallBackToMock() {
  if (MOCK_SETTING === '0' || mode === 'mock') return;
  mode = 'mock';
  console.warn('[quests] API unreachable, using fixtures');
  listeners.forEach((fn) => fn(mode));
}

const PLAYER_KEY = 'bpq-player-id';

export function getPlayerId(): string | null {
  try {
    return localStorage.getItem(PLAYER_KEY);
  } catch {
    return null;
  }
}

export function setPlayerId(id: string | null) {
  try {
    if (id) localStorage.setItem(PLAYER_KEY, id);
    else localStorage.removeItem(PLAYER_KEY);
  } catch {
    /* storage unavailable */
  }
}

class Unreachable extends Error {}

async function http<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const pid = getPlayerId();
  if (pid) headers.set('x-player-id', pid);
  if (init.body && !(init.body instanceof FormData)) headers.set('content-type', 'application/json');
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers });
  } catch {
    throw new Unreachable();
  }
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
  // Proxy errors (API down) come back as 5xx without JSON; no proxy -> index.html.
  if (!isJson && (res.status >= 500 || res.ok)) throw new Unreachable();
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error ?? 'Ceva n-a mers. Mai încearcă.');
  return body as T;
}

// Run against the API; on an unreachable API switch to the fixtures for the session.
async function call<T>(viaApi: () => Promise<T>, viaMock: () => Promise<T>): Promise<T> {
  if (mode === 'mock') return viaMock();
  try {
    return await viaApi();
  } catch (e) {
    if (e instanceof Unreachable) {
      if (MOCK_SETTING === '0') throw new ApiError(503, 'Serverul nu răspunde. Mai încearcă.');
      fallBackToMock();
      return viaMock();
    }
    throw e;
  }
}

const json = (body: unknown) => JSON.stringify(body);

export const api = {
  createPlayer: (nickname: string, avatar: string) =>
    call<Player>(
      () => http('/api/players', { method: 'POST', body: json({ nickname, avatar }) }),
      () => mock.createPlayer(nickname, avatar),
    ),

  me: () => call<Me>(() => http('/api/me'), () => mock.me(getPlayerId())),

  zones: () => call<Zone[]>(() => http('/api/zones'), () => mock.zones()),

  quests: (zone?: string) =>
    call<Quest[]>(
      () => http(zone ? `/api/quests?zone=${encodeURIComponent(zone)}` : '/api/quests'),
      () => mock.quests(zone),
    ),

  quest: (id: string) =>
    call<Quest>(() => http(`/api/quests/${encodeURIComponent(id)}`), () => mock.quest(id)),

  claim: (station_id: string, token: string) =>
    call<CompletionResult>(
      () => http('/api/claim', { method: 'POST', body: json({ station_id, token }) }),
      () => mock.claim(getPlayerId(), station_id, token),
    ),

  photo: (id: string, file: File) => {
    const fd = new FormData();
    fd.append('photo', file);
    return call<CompletionResult>(
      () => http(`/api/quests/${encodeURIComponent(id)}/photo`, { method: 'POST', body: fd }),
      () => mock.photo(getPlayerId(), id, file),
    );
  },

  code: (id: string, code: string) =>
    call<CompletionResult>(
      () => http(`/api/quests/${encodeURIComponent(id)}/code`, { method: 'POST', body: json({ code }) }),
      () => mock.code(getPlayerId(), id, code),
    ),

  clip: (id: string, files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files[]', f));
    return call<CompletionResult>(
      () => http(`/api/quests/${encodeURIComponent(id)}/clip`, { method: 'POST', body: fd }),
      () => mock.clip(getPlayerId(), id),
    );
  },

  leaderboard: (scope: 'day' | 'all' = 'day') =>
    call<Leaderboard>(() => http(`/api/leaderboard?scope=${scope}`), () => mock.leaderboard(getPlayerId())),

  feed: () => call<FeedItem[]>(() => http('/api/feed'), () => mock.feed()),

  player: (id: string) =>
    call<Player>(() => http(`/api/players/${encodeURIComponent(id)}`), () => mock.player(id)),

  rewards: () => call<Reward[]>(() => http('/api/rewards'), () => mock.rewards()),

  vouchers: () => call<Voucher[]>(() => http('/api/vouchers'), () => mock.vouchers(getPlayerId())),

  redeem: (rewardId: string) =>
    call<{ voucher: Voucher; player: Player }>(
      () => http(`/api/rewards/${encodeURIComponent(rewardId)}/redeem`, { method: 'POST' }),
      () => mock.redeem(getPlayerId(), rewardId),
    ),

  duels: () => call<Duel[]>(() => http('/api/duels?mine=1'), () => mock.duels(getPlayerId())),

  duel: (id: string) => call<Duel>(() => http(`/api/duels/${encodeURIComponent(id)}`), () => mock.duel(id)),

  createDuel: (opponent_id: string, stake: number) =>
    call<Duel>(
      () => http('/api/duels', { method: 'POST', body: json({ opponent_id, stake }) }),
      () => mock.createDuel(getPlayerId(), opponent_id, stake),
    ),

  acceptDuel: (id: string) =>
    call<Duel>(() => http(`/api/duels/${encodeURIComponent(id)}/accept`, { method: 'POST' }), () => mock.duel(id)),

  declineDuel: (id: string) =>
    call<Duel>(() => http(`/api/duels/${encodeURIComponent(id)}/decline`, { method: 'POST' }), () => mock.duel(id)),

  answerDuel: (id: string, index: number, choice: number) =>
    call<{ correct: boolean; duel: Duel }>(
      () => http(`/api/duels/${encodeURIComponent(id)}/answer`, { method: 'POST', body: json({ index, choice }) }),
      () => mock.answerDuel(getPlayerId(), id, index, choice),
    ),

  clips: () => call<ClipRecord[]>(() => http('/api/clips'), () => mock.clips(getPlayerId())),

  // Fixture mode only: completes a qr/staff quest without the station or staff phone.
  simulate: (id: string) => mock.simulate(getPlayerId(), id),
};
