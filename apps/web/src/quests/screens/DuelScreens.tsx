import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, Swords, Trophy } from 'lucide-react';
import { api, ApiError } from '../api';
import { Confetti } from '../Celebration';
import { useGame, useLive, vibrate } from '../game';
import { Nibi } from '../Nibi';
import { Qr } from '../Qr';
import { back, Link, navigate, useLocation } from '../router';
import type { Duel, DuelSide, Player } from '../types';
import { SHELL, Shell, Spinner } from '../ui';

export function duelUrlFor(playerId: string) {
  return `${window.location.origin}/duel/new?vs=${encodeURIComponent(playerId)}`;
}

const STATUS: Record<Duel['status'], string> = {
  pending: 'așteaptă',
  active: 'în joc',
  done: 'gata',
  declined: 'refuzat',
};

/** /duel: my challenge QR + my duels. */
export function DuelHub() {
  const { player, mode } = useGame();
  const [duels, setDuels] = useState<Duel[] | null>(null);

  const load = useCallback(() => {
    api.duels().then(setDuels).catch(() => setDuels([]));
  }, []);
  useEffect(load, [load]);
  useLive<Duel>('duel', load);

  if (!player) return null;
  return (
    <Shell>
      <div className="px-5 pt-1">
        <h1 className="font-title text-5xl">Duel</h1>
        <p className="text-sm text-white/55">5 întrebări despre festival. Cine știe mai mult ia miza și 30 XP.</p>
      </div>

      <div className="mx-4 mt-4 flex flex-col items-center rounded-[22px] bg-[#0a0a0a] p-5 text-center ring-1 ring-line">
        <Qr value={duelUrlFor(player.id)} size={170} />
        <p className="mt-3 text-[15px] font-medium">Prietenul scanează QR-ul ăsta cu camera și te provoacă.</p>
        <div className="mt-4 flex w-full gap-2">
          <Link to="/leaderboard" className="btn-dark flex-1 rounded-full py-3 text-base">
            <Trophy className="h-4 w-4" /> Din clasament
          </Link>
          {mode === 'mock' && (
            <Link to="/duel/new?vs=p-0002" className="btn-dark flex-1 rounded-full py-3 text-base">
              <Swords className="h-4 w-4" /> Jucător test
            </Link>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-2 px-4 pb-6">
        <p className="px-1 text-xs font-bold uppercase tracking-widest text-white/45">Duelurile mele</p>
        {!duels ? (
          <Spinner className="mx-auto mt-6 h-6 w-6" />
        ) : !duels.length ? (
          <p className="py-8 text-center text-sm text-white/50">Niciun duel încă.</p>
        ) : (
          duels.map((d) => {
            const them = d.challenger.id === player.id ? d.opponent : d.challenger;
            const won = d.status === 'done' && d.winner_id === player.id;
            const lost = d.status === 'done' && d.winner_id && d.winner_id !== player.id;
            return (
              <Link
                key={d.id}
                to={`/duel/${d.id}`}
                className="flex items-center gap-3 rounded-[16px] bg-[#0a0a0a] px-3 py-3 ring-1 ring-line"
              >
                <span className="text-3xl">{them.avatar}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">vs {them.nickname}</p>
                  <p className="text-xs text-white/50">
                    {d.scores[player.id] ?? 0}–{d.scores[them.id] ?? 0} · miză {d.stake} {SHELL}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                    won ? 'bg-neon text-black' : lost ? 'bg-red-500/20 text-red-300' : 'bg-white/10 text-white/70'
                  }`}
                >
                  {won ? 'câștigat' : lost ? 'pierdut' : d.status === 'done' ? 'egal' : STATUS[d.status]}
                </span>
              </Link>
            );
          })
        )}
      </div>
    </Shell>
  );
}

/** /duel/new?vs=<id>: landing from a friend's QR or a tap in the leaderboard. */
export function DuelNew() {
  const { player } = useGame();
  const { query } = useLocation();
  const vs = query.get('vs') ?? '';
  const [opponent, setOpponent] = useState<Player | null>(null);
  const [stake, setStake] = useState(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (vs && vs !== player?.id)
      api
        .player(vs)
        .then(setOpponent)
        .catch(() => setError('Jucătorul ăsta nu există.'));
  }, [vs, player?.id]);

  if (!player) return null;
  const shells = player.shells;
  const stakes = [0, 50, 100, 200];

  async function send() {
    if (!opponent) return;
    setBusy(true);
    setError(null);
    try {
      const d = await api.createDuel(opponent.id, Math.min(stake, shells));
      navigate(`/duel/${d.id}`, { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Ceva n-a mers. Mai încearcă.');
      setBusy(false);
    }
  }

  return (
    <Shell hud={false}>
      <DuelHeader title="Provocare" />
      {vs === player.id ? (
        <p className="px-8 py-20 text-center text-white/60">Ăsta e QR-ul tău. Dă-i-l unui prieten să te provoace!</p>
      ) : !opponent ? (
        <div className="grid flex-1 place-items-center">{error ? <p className="text-white/60">{error}</p> : <Spinner />}</div>
      ) : (
        <div className="flex flex-1 flex-col px-5 pb-6">
          <Versus left={player} right={opponent} />

          <p className="mt-8 text-xs font-bold uppercase tracking-widest text-white/45">Miza (scoici de fiecare)</p>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {stakes.map((s) => (
              <button
                key={s}
                disabled={s > shells}
                onClick={() => setStake(s)}
                className={`font-title rounded-[14px] py-3 text-xl ring-1 transition disabled:opacity-30 ${
                  stake === s ? 'bg-neon text-black ring-neon' : 'bg-coal ring-line'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-white/50">
            Ai {shells} {SHELL}. Câștigătorul ia {Math.min(stake, shells) * 2} {SHELL} și 30 XP.
          </p>

          {error && <p className="mt-4 rounded-xl bg-red-500/15 px-3 py-2 text-sm text-red-300">{error}</p>}
          <button onClick={send} disabled={busy} className="btn-neon mt-auto w-full py-4 text-2xl">
            {busy ? <Spinner className="h-6 w-6 border-black/30 border-t-black" /> : <><Swords className="h-6 w-6" /> Trimite provocarea</>}
          </button>
        </div>
      )}
    </Shell>
  );
}

/** /duel/:id: accept, play the 5 questions live, see who won. */
export function DuelRoom({ id }: { id: string }) {
  const { player, refresh } = useGame();
  const [duel, setDuel] = useState<Duel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ index: number; choice: number; correct?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .duel(id)
      .then(setDuel)
      .catch(() => setError('Duelul nu există.'));
  }, [id]);
  useEffect(load, [load]);
  useLive<Duel>('duel', (d) => {
    if (d.id === id) setDuel(d);
  });
  // Fallback if a live event is missed.
  useEffect(() => {
    if (!duel || duel.status === 'done' || duel.status === 'declined') return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [duel?.status, load]);
  useEffect(() => {
    if (duel?.status === 'done') {
      refresh().catch(() => undefined);
      vibrate(duel.winner_id === player?.id ? [60, 50, 60, 50, 200] : [200]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duel?.status]);

  if (!player) return null;
  if (!duel)
    return (
      <Shell hud={false}>
        <DuelHeader title="Duel" />
        <div className="grid flex-1 place-items-center">{error ? <p className="text-white/60">{error}</p> : <Spinner />}</div>
      </Shell>
    );

  const meSide = duel.challenger.id === player.id ? duel.challenger : duel.opponent;
  const them = meSide.id === duel.challenger.id ? duel.opponent : duel.challenger;
  const iAmIn = meSide.id === player.id;
  const mine = duel.answers[meSide.id] ?? [];
  const theirs = duel.answers[them.id] ?? [];
  const index = mine.findIndex((a) => a === null);

  async function act(fn: () => Promise<Duel>) {
    setBusy(true);
    setError(null);
    try {
      setDuel(await fn());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Ceva n-a mers.');
    } finally {
      setBusy(false);
    }
  }

  async function choose(choice: number) {
    if (busy || index < 0) return;
    setBusy(true);
    setPicked({ index, choice });
    try {
      const r = await api.answerDuel(duel!.id, index, choice);
      setPicked({ index, choice, correct: r.correct });
      vibrate(r.correct ? 40 : [100, 50, 100]);
      await new Promise((res) => setTimeout(res, 650));
      setDuel(r.duel);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Ceva n-a mers.');
    } finally {
      setPicked(null);
      setBusy(false);
    }
  }

  return (
    <Shell hud={false}>
      <DuelHeader title={`Duel · miză ${duel.stake} ${SHELL}`} />
      <div className="flex flex-1 flex-col px-5 pb-6">
        <Scoreboard me={meSide} them={them} duel={duel} />

        {error && <p className="mt-3 rounded-xl bg-red-500/15 px-3 py-2 text-sm text-red-300">{error}</p>}

        {!iAmIn ? (
          <p className="py-16 text-center text-white/60">Nu ești în duelul ăsta.</p>
        ) : duel.status === 'pending' ? (
          duel.opponent.id === player.id ? (
            <div className="mt-auto flex flex-col gap-3">
              <p className="text-center text-lg">
                {duel.challenger.avatar} <b>{duel.challenger.nickname}</b> te provoacă la duel
                {duel.stake ? ` pe ${duel.stake} ${SHELL}` : ''}!
              </p>
              <button disabled={busy || player.shells < duel.stake} onClick={() => act(() => api.acceptDuel(duel.id))} className="btn-neon w-full py-4 text-2xl">
                Accept
              </button>
              {player.shells < duel.stake && <p className="text-center text-sm text-red-300">Nu ai destule scoici pentru miză.</p>}
              <button disabled={busy} onClick={() => act(() => api.declineDuel(duel.id))} className="btn-dark w-full rounded-full py-3">
                Refuz
              </button>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <Nibi mood="talk" size={100} />
              <p className="font-title mt-4 text-3xl">Așteptăm pe {them.nickname}</p>
              <p className="mt-1 text-sm text-white/55">Primește provocarea în aplicație. Spune-i s-o deschidă!</p>
              <Spinner className="mt-5 h-6 w-6" />
            </div>
          )
        ) : duel.status === 'declined' ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <Nibi mood="sad" size={100} />
            <p className="font-title mt-4 text-3xl">{them.nickname} a refuzat</p>
            <p className="mt-1 text-sm text-white/55">Miza s-a întors la tine.</p>
          </div>
        ) : duel.status === 'done' ? (
          <DuelResult duel={duel} meId={meSide.id} them={them} />
        ) : index < 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <Nibi mood="idle" size={100} />
            <p className="font-title mt-4 text-3xl">Ai terminat!</p>
            <p className="mt-1 text-sm text-white/55">
              {them.nickname} e la întrebarea {Math.min(5, theirs.filter((a) => a !== null).length + 1)} din {duel.questions.length}.
            </p>
            <Spinner className="mt-5 h-6 w-6" />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={index}
              className="mt-6 flex flex-1 flex-col"
              initial={{ x: 60, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -60, opacity: 0 }}
            >
              <p className="text-xs font-bold uppercase tracking-widest text-neon">
                Întrebarea {index + 1} din {duel.questions.length}
              </p>
              <h2 className="font-title mt-2 text-[34px] leading-[0.95]">{duel.questions[index].q}</h2>
              <div className="mt-6 flex flex-col gap-2.5">
                {duel.questions[index].options.map((o, i) => {
                  const mineNow = picked?.index === index && picked.choice === i;
                  const state = mineNow ? (picked?.correct === undefined ? 'wait' : picked.correct ? 'ok' : 'bad') : null;
                  return (
                    <motion.button
                      key={o}
                      whileTap={{ scale: 0.97 }}
                      disabled={busy}
                      onClick={() => choose(i)}
                      className={`rounded-[18px] px-4 py-4 text-left text-lg font-semibold ring-1 transition ${
                        state === 'ok'
                          ? 'bg-neon text-black ring-neon'
                          : state === 'bad'
                            ? 'bg-red-500 text-white ring-red-500'
                            : state === 'wait'
                              ? 'bg-white text-black ring-white'
                              : 'bg-coal ring-line'
                      }`}
                    >
                      <span className="font-title mr-3 text-white/40">{'ABCD'[i]}</span>
                      {o}
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </Shell>
  );
}

function DuelHeader({ title }: { title: string }) {
  return (
    <header className="pt-safe flex items-center gap-3 px-4 pb-2">
      <button onClick={() => back('/duel')} className="grid h-10 w-10 place-items-center rounded-full bg-coal ring-1 ring-line" aria-label="Înapoi">
        <ChevronLeft className="h-6 w-6" />
      </button>
      <h1 className="font-title text-2xl">{title}</h1>
    </header>
  );
}

function Versus({ left, right }: { left: DuelSide | Player; right: DuelSide | Player }) {
  return (
    <div className="mt-6 flex items-center justify-center gap-4">
      <Fighter side={left} tone="neon" />
      <motion.span
        className="font-title text-5xl text-white/80"
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 12, delay: 0.15 }}
      >
        VS
      </motion.span>
      <Fighter side={right} tone="epic" />
    </div>
  );
}

function Fighter({ side, tone }: { side: DuelSide | Player; tone: 'neon' | 'epic' }) {
  return (
    <div className="flex w-28 flex-col items-center">
      <span className={`grid h-24 w-24 place-items-center rounded-full bg-coal text-5xl ring-2 ${tone === 'neon' ? 'ring-neon' : 'ring-epic'}`}>
        {side.avatar}
      </span>
      <span className="mt-2 max-w-full truncate font-semibold">{side.nickname}</span>
    </div>
  );
}

function Scoreboard({ me, them, duel }: { me: DuelSide; them: DuelSide; duel: Duel }) {
  const total = duel.questions.length;
  const prog = (id: string) => (duel.answers[id] ?? []).filter((a) => a !== null).length;
  return (
    <div className="mt-2 flex items-center gap-3 rounded-[22px] bg-[#0a0a0a] p-3 ring-1 ring-line">
      <Side side={me} score={duel.scores[me.id] ?? 0} done={prog(me.id)} total={total} color="#00FF00" />
      <span className="font-title text-xl text-white/40">vs</span>
      <Side side={them} score={duel.scores[them.id] ?? 0} done={prog(them.id)} total={total} color="#A855F7" right />
    </div>
  );
}

function Side({ side, score, done, total, color, right = false }: { side: DuelSide; score: number; done: number; total: number; color: string; right?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-2 ${right ? 'flex-row-reverse text-right' : ''}`}>
      <span className="shrink-0 text-3xl">{side.avatar}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{side.nickname}</p>
        <div className={`mt-1 flex gap-1 ${right ? 'justify-end' : ''}`}>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className="h-1.5 w-2.5 rounded-full" style={{ background: i < done ? color : '#ffffff1f' }} />
          ))}
        </div>
      </div>
      <motion.span key={score} className="font-title text-4xl" style={{ color }} initial={{ scale: 1.6 }} animate={{ scale: 1 }}>
        {score}
      </motion.span>
    </div>
  );
}

function DuelResult({ duel, meId, them }: { duel: Duel; meId: string; them: DuelSide }) {
  const won = duel.winner_id === meId;
  const draw = duel.winner_id === null || duel.winner_id === undefined;
  const [busy, setBusy] = useState(false);
  async function rematch() {
    setBusy(true);
    try {
      const d = await api.createDuel(them.id, duel.stake);
      navigate(`/duel/${d.id}`, { replace: true });
    } catch {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-1 flex-col items-center text-center">
      {won && <Confetti />}
      <div className="mt-6">
        <Nibi mood={won ? 'cheer' : draw ? 'idle' : 'sad'} size={110} />
      </div>
      <h2 className={`font-title mt-3 text-6xl ${won ? 'neon-text' : ''}`}>{won ? 'Ai câștigat!' : draw ? 'Egal!' : 'Ai pierdut'}</h2>
      <p className="font-title mt-1 text-3xl text-white/80">
        {duel.scores[meId] ?? 0} – {duel.scores[them.id] ?? 0}
      </p>
      <p className="mt-3 text-white/60">
        {won
          ? `+${duel.stake * 2} ${SHELL} și +30 XP`
          : draw
            ? duel.stake
              ? `Miza de ${duel.stake} ${SHELL} s-a întors la tine.`
              : 'Nimeni nu ia nimic. Revanșă?'
            : `${them.nickname} ia miza. Cere revanșa!`}
      </p>
      <div className="mt-auto flex w-full flex-col gap-3 pt-8">
        <button onClick={rematch} disabled={busy} className="btn-neon w-full py-4 text-2xl">
          <Swords className="h-6 w-6" /> Revanșă
        </button>
        <Link to="/duel" className="btn-dark w-full rounded-full py-3">
          Înapoi la dueluri
        </Link>
      </div>
    </div>
  );
}
