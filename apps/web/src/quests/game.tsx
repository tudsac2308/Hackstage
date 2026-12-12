// Shared player state: who I am, zones, quests, the live flash quest, SSE.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, getMode, getPlayerId, onModeChange, setPlayerId } from './api';
import type { ClipEvent, CompletionResult, Duel, FeedItem, Me, Player, Quest, Zone } from './types';

interface Game {
  ready: boolean;
  mode: 'api' | 'mock';
  player: Me | null;
  zones: Zone[];
  quests: Quest[];
  flash: Quest | null;
  feed: FeedItem[];
  invite: Duel | null;
  dismissInvite: () => void;
  clipReady: ClipEvent | null;
  dismissClip: () => void;
  signIn: (p: Player) => Promise<void>;
  signOut: () => void;
  refresh: () => Promise<void>;
  applyResult: (r: CompletionResult) => void;
}

const Ctx = createContext<Game | null>(null);

export function useGame(): Game {
  const g = useContext(Ctx);
  if (!g) throw new Error('useGame outside GameProvider');
  return g;
}

export function isActiveFlash(q: Quest, now = Date.now()) {
  if (!q.flash || q.done) return false;
  if (q.starts_at && Date.parse(q.starts_at) > now) return false;
  if (q.ends_at && Date.parse(q.ends_at) <= now) return false;
  if (q.max_completions && q.completions >= q.max_completions) return false;
  return true;
}

const LIVE_EVENTS = ['leaderboard', 'feed', 'flash', 'duel', 'player', 'clip'] as const;
export type LiveEvent = (typeof LIVE_EVENTS)[number];

/** Fixture mode and the SSE stream both publish here, so screens listen in one way. */
export function publishLive(name: LiveEvent, data: unknown) {
  window.dispatchEvent(new CustomEvent(`bpq:${name}`, { detail: data }));
}

export function useLive<T>(name: LiveEvent, fn: (data: T) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const h = (e: Event) => ref.current((e as CustomEvent<T>).detail);
    window.addEventListener(`bpq:${name}`, h);
    return () => window.removeEventListener(`bpq:${name}`, h);
  }, [name]);
}

export function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported (iOS Safari) */
  }
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState(getMode());
  const [player, setPlayer] = useState<Me | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [quests, setQuests] = useState<Quest[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => onModeChange(setMode), []);

  // Re-evaluate flash countdowns every second.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadWorld = useCallback(async () => {
    const [z, q] = await Promise.all([api.zones(), api.quests()]);
    setZones(z);
    setQuests(q);
  }, []);

  const loadMe = useCallback(async () => {
    if (!getPlayerId()) {
      setPlayer(null);
      return;
    }
    try {
      setPlayer(await api.me());
    } catch (e) {
      // Unknown id (server restarted, or switched fixtures <-> API): sign up again.
      if (e instanceof ApiError && (e.status === 404 || e.status === 401)) {
        setPlayerId(null);
        setPlayer(null);
      } else throw e;
    }
  }, []);

  const refresh = useCallback(async () => {
    await loadMe();
    await loadWorld();
  }, [loadMe, loadWorld]);

  useEffect(() => {
    refresh()
      .catch((e) => console.error(e))
      .finally(() => setReady(true));
  }, [refresh, mode]);

  useEffect(() => {
    api.feed().then(setFeed).catch(() => undefined);
  }, [mode]);

  // Live events from the API: re-published on window (fixture mode publishes directly).
  useEffect(() => {
    if (mode !== 'api' || typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/events');
    for (const name of LIVE_EVENTS) {
      es.addEventListener(name, (e) => {
        try {
          publishLive(name, JSON.parse((e as MessageEvent).data));
        } catch {
          /* ignore malformed event */
        }
      });
    }
    return () => es.close();
  }, [mode]);

  useLive<Quest>('flash', (q) => {
    setQuests((qs) => [q, ...qs.filter((x) => x.id !== q.id)]);
    vibrate([200, 80, 200]);
  });
  useLive<Player>('player', (p) => {
    setPlayer((me) => (me && me.id === p.id ? { ...me, ...p } : me));
  });
  useLive<FeedItem>('feed', (f) => setFeed((items) => [f, ...items].slice(0, 30)));

  // A friend challenged me: surface it on every screen.
  const [invite, setInvite] = useState<Duel | null>(null);
  useLive<Duel>('duel', (d) => {
    if (!player) return;
    if (d.opponent.id === player.id && d.status === 'pending') {
      setInvite(d);
      vibrate([80, 60, 80, 60, 200]);
    } else if (invite && d.id === invite.id && d.status !== 'pending') setInvite(null);
  });
  const dismissInvite = useCallback(() => setInvite(null), []);

  // My clip finished rendering (or failed): tell me wherever I am.
  const [clipReady, setClipReady] = useState<ClipEvent | null>(null);
  useLive<ClipEvent>('clip', (e) => {
    if (!player || e.player_id !== player.id) return;
    if (e.clip.status === 'done' || e.clip.status === 'error') {
      setClipReady(e);
      vibrate([60, 40, 160]);
    }
  });
  const dismissClip = useCallback(() => setClipReady(null), []);

  const signIn = useCallback(
    async (p: Player) => {
      setPlayerId(p.id);
      setPlayer({ ...p, completed: [] });
      await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(() => {
    setPlayerId(null);
    setPlayer(null);
  }, []);

  const applyResult = useCallback((r: CompletionResult) => {
    setPlayer((me) => {
      if (!me) return me;
      const completed =
        r.completion.status === 'approved' && !me.completed.includes(r.quest.id)
          ? [...me.completed, r.quest.id]
          : me.completed;
      return { ...me, ...r.player, completed };
    });
    setQuests((qs) => qs.map((q) => (q.id === r.quest.id ? { ...q, ...r.quest, done: r.completion.status === 'approved' || q.done } : q)));
    if (r.completion.status === 'approved') {
      setZones((zs) =>
        zs.map((z) => (z.id === r.quest.zone_id && !r.quest.flash ? { ...z, done_count: (z.done_count ?? 0) + 1 } : z)),
      );
    }
  }, []);

  const flash = useMemo(() => quests.find((q) => isActiveFlash(q, now)) ?? null, [quests, now]);

  const value = useMemo<Game>(
    () => ({ ready, mode, player, zones, quests, flash, feed, invite, dismissInvite, clipReady, dismissClip, signIn, signOut, refresh, applyResult }),
    [ready, mode, player, zones, quests, flash, feed, invite, dismissInvite, clipReady, dismissClip, signIn, signOut, refresh, applyResult],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
