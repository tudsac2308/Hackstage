import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Swords } from 'lucide-react';
import { api } from '../api';
import { useGame, useLive } from '../game';
import { navigate } from '../router';
import type { Leaderboard, LeaderboardEntry } from '../types';
import { Shell, Spinner } from '../ui';

const PODIUM = [
  { place: 2, h: 92, color: '#C0C0C0' },
  { place: 1, h: 124, color: '#FACC15' },
  { place: 3, h: 72, color: '#CD7F32' },
];

export function LeaderboardScreen() {
  const { player } = useGame();
  const [scope, setScope] = useState<'day' | 'all'>('day');
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    api
      .leaderboard(scope)
      .then((b) => {
        setBoard(b);
        setError(false);
      })
      .catch(() => setError(true));
  }, [scope]);

  useEffect(() => {
    setBoard(null);
    load();
  }, [load]);

  // Live top 10 from the server (day scope); my own row is refreshed when my score moves.
  useLive<{ scope: 'day'; top: LeaderboardEntry[] }>('leaderboard', (data) => {
    if (scope !== 'day') return;
    setBoard((b) => (b ? { ...b, top: mergeTop(b.top, data.top) } : b));
  });
  useEffect(() => {
    if (player) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player?.xp]);

  const top = board?.top ?? [];
  const podium = PODIUM.map((p) => ({ ...p, e: top[p.place - 1] }));
  const rest = top.slice(3);
  const meInTop = !!player && top.some((e) => e.player_id === player.id);
  const around = board?.around_me?.length ? board.around_me : board?.me ? [board.me] : [];

  return (
    <Shell>
      <div className="flex items-end justify-between px-5 pt-1">
        <h1 className="font-title text-5xl">Clasament</h1>
        <span className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-neon">
          <span className="h-2 w-2 animate-pulse rounded-full bg-neon" /> live
        </span>
      </div>

      <div className="mx-5 mt-3 grid grid-cols-2 rounded-full bg-coal p-1 ring-1 ring-line">
        {(['day', 'all'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setScope(s)}
            className={`font-title rounded-full py-2 text-lg transition ${scope === s ? 'bg-neon text-black' : 'text-white/60'}`}
          >
            {s === 'day' ? 'Azi' : 'General'}
          </button>
        ))}
      </div>

      {!board ? (
        <div className="grid flex-1 place-items-center">{error ? <p className="text-white/60">Nu pot încărca clasamentul.</p> : <Spinner />}</div>
      ) : (
        <>
          {/* podium */}
          <div className="mt-6 flex items-end justify-center gap-2 px-5">
            {podium.map(({ place, h, color, e }) =>
              e ? (
                <motion.button
                  key={place}
                  layout
                  onClick={() => challenge(e, player?.id)}
                  className="flex w-1/3 flex-col items-center"
                >
                  <span className="relative text-4xl">
                    {e.avatar}
                    {place === 1 && <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-2xl">👑</span>}
                  </span>
                  <span className={`mt-1 max-w-full truncate text-sm font-semibold ${e.player_id === player?.id ? 'text-neon' : ''}`}>
                    {e.nickname}
                  </span>
                  <span className="font-title text-sm text-white/60">{e.xp} XP</span>
                  <div
                    className="font-title mt-2 grid w-full place-items-start justify-center rounded-t-[14px] pt-2 text-3xl text-black"
                    style={{ height: h, background: `linear-gradient(180deg, ${color}, ${color}55)` }}
                  >
                    {place}
                  </div>
                </motion.button>
              ) : (
                <div key={place} className="w-1/3" />
              ),
            )}
          </div>

          <ol className="mt-3 flex flex-col gap-1.5 px-4">
            <AnimatePresence initial={false}>
              {rest.map((e) => (
                <Row key={e.player_id} e={e} me={e.player_id === player?.id} myId={player?.id} />
              ))}
            </AnimatePresence>
          </ol>

          {!meInTop && around.length > 0 && (
            <div className="sticky bottom-20 mt-4 px-4 pb-2">
              <div className="rounded-[18px] bg-black/90 p-1.5 ring-1 ring-line backdrop-blur">
                <p className="px-2 pb-1 pt-0.5 text-[11px] font-bold uppercase tracking-wider text-white/45">În jurul tău</p>
                {around.map((e) => (
                  <Row key={e.player_id} e={e} me={e.player_id === player?.id} myId={player?.id} />
                ))}
              </div>
            </div>
          )}
          <p className="px-6 pb-4 pt-2 text-center text-xs text-white/40">Atinge un jucător ca să-l provoci la duel.</p>
        </>
      )}
    </Shell>
  );
}

function challenge(e: LeaderboardEntry, myId?: string) {
  if (e.player_id !== myId) navigate(`/duel/new?vs=${encodeURIComponent(e.player_id)}`);
}

function Row({ e, me, myId }: { e: LeaderboardEntry; me: boolean; myId?: string }) {
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      onClick={() => challenge(e, myId)}
      className={`flex items-center gap-3 rounded-[14px] px-3 py-2.5 ${me ? 'bg-neon text-black' : 'bg-[#0a0a0a] active:bg-white/5'}`}
    >
      <span className={`font-title w-9 text-right text-xl ${me ? '' : 'text-white/50'}`}>{e.rank}</span>
      <span className="text-2xl">{e.avatar}</span>
      <span className="min-w-0 flex-1 truncate font-semibold">
        {e.nickname}
        {me && ' (tu)'}
      </span>
      <span className="font-title text-lg">{e.xp} XP</span>
      {!me && <Swords className="h-4 w-4 text-white/30" />}
    </motion.li>
  );
}

/** The live event only carries the top 10; keep anything below it from the last load. */
function mergeTop(old: LeaderboardEntry[], live: LeaderboardEntry[]) {
  const ids = new Set(live.map((e) => e.player_id));
  return [...live, ...old.filter((e) => !ids.has(e.player_id) && e.rank > live.length)];
}
