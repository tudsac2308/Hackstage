import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { api, ApiError } from '../api';
import { useGame } from '../game';
import { Nibi } from '../Nibi';
import { navigate, useLocation } from '../router';
import { Spinner } from '../ui';

const AVATARS = ['🦈', '🔥', '😎', '🌊', '👽', '🦩', '🐙', '🎧', '⚡', '🌴', '🦄', '🐬'];

export function Onboarding() {
  const { ready, player, signIn } = useGame();
  const { query } = useLocation();
  const next = query.get('next') || '/home';
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (player) navigate(next, { replace: true });
  }, [player, next]);

  const name = nickname.trim();
  const valid = name.length >= 2 && name.length <= 16;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const p = await api.createPlayer(name, avatar);
      await signIn(p);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Ceva n-a mers. Mai încearcă.');
      setBusy(false);
    }
  }

  if (!ready || player) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-black">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="stars-bg relative mx-auto flex min-h-[100dvh] max-w-md flex-col overflow-hidden px-5 pt-safe pb-8">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[140%] -translate-x-1/2 rounded-full bg-neon/25 blur-[90px]" />

      <motion.header
        className="relative mt-8 text-center"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-white/50">Costinești · NIBIRU · 2027</p>
        <h1 className="font-title mt-3 text-[64px]">Beach, Please!</h1>
        <div className="font-title neon-text -mt-1 text-[88px] leading-[0.85]">Quests</div>
      </motion.header>

      <div className="relative mt-6 flex items-end gap-2">
        <Nibi mood="talk" size={86} />
        <motion.div
          className="relative mb-10 flex-1 rounded-[18px] rounded-bl-[4px] bg-white px-4 py-3 text-[15px] font-medium leading-snug text-black"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.3 }}
        >
          Salut, eu sunt Nibi! Alege-ți un nume și hai să cucerim festivalul.
        </motion.div>
      </div>

      <form onSubmit={submit} className="relative mt-2 flex flex-1 flex-col">
        <label className="text-xs font-semibold uppercase tracking-widest text-white/55" htmlFor="nick">
          Pseudonim
        </label>
        <input
          id="nick"
          value={nickname}
          onChange={(e) => setNickname(e.target.value.slice(0, 16))}
          placeholder="ex. Rechinu"
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="go"
          className="mt-2 w-full rounded-[18px] border border-line bg-coal px-4 py-4 text-xl font-semibold text-white outline-none placeholder:text-white/25 focus:border-neon"
        />

        <div className="mt-5 text-xs font-semibold uppercase tracking-widest text-white/55">Avatar</div>
        <div className="mt-2 grid grid-cols-6 gap-2">
          {AVATARS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAvatar(a)}
              className={`grid aspect-square place-items-center rounded-2xl text-[28px] transition ${
                a === avatar ? 'bg-neon/15 ring-2 ring-neon' : 'bg-coal ring-1 ring-line'
              }`}
              aria-pressed={a === avatar}
            >
              {a}
            </button>
          ))}
        </div>

        {error && <p className="mt-4 rounded-xl bg-red-500/15 px-3 py-2 text-sm text-red-300">{error}</p>}

        <div className="mt-auto pt-8">
          <button type="submit" disabled={!valid || busy} className="btn-neon w-full py-4 text-2xl">
            {busy ? <Spinner className="h-6 w-6 border-black/30 border-t-black" /> : 'Intră în joc'}
          </button>
          <p className="mt-3 text-center text-xs text-white/40">Fără cont, fără parolă. Doar un pseudonim.</p>
        </div>
      </form>
    </div>
  );
}
