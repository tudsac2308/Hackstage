// Shared player state: who I am, zones, quests, the live flash quest, SSE.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, getMode, getPlayerId, onModeChange, setPlayerId } from './api';
import type { CompletionResult, FeedItem, Me, Player, Quest, Zone } from './types';

interface Game {
  ready: boolean;
  mode: 'api' | 'mock';
  player: Me | null;
  zones: Zone[];
  quests: Quest[];
  flash: Quest | null;
  feed: FeedItem[];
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

  // Live events from the API (not in fixture mode).
  useEffect(() => {
    if (mode !== 'api' || typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/events');
    const parse = <T,>(e: MessageEvent): T | null => {
      try {
        return JSON.parse(e.data) as T;
      } catch {
        return null;
      }
    };
    es.addEventListener('flash', (e) => {
      const q = parse<Quest>(e as MessageEvent);
      if (!q) return;
      setQuests((qs) => [q, ...qs.filter((x) => x.id !== q.id)]);
      vibrate([200, 80, 200]);
    });
    es.addEventListener('player', (e) => {
      const p = parse<Player>(e as MessageEvent);
      if (!p) return;
      setPlayer((me) => (me && me.id === p.id ? { ...me, ...p } : me));
    });
    es.addEventListener('feed', (e) => {
      const f = parse<FeedItem>(e as MessageEvent);
      if (f) setFeed((items) => [f, ...items].slice(0, 30));
    });
    return () => es.close();
  }, [mode]);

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
    () => ({ ready, mode, player, zones, quests, flash, feed, signIn, signOut, refresh, applyResult }),
    [ready, mode, player, zones, quests, flash, feed, signIn, signOut, refresh, applyResult],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
