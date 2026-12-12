// "X te provoacă la duel" banner, shown on any screen when a challenge arrives.
import { AnimatePresence, motion } from 'motion/react';
import { Clapperboard, Swords, X } from 'lucide-react';
import { useGame } from './game';
import { navigate, useLocation } from './router';
import { SHELL } from './ui';

export function InviteToast() {
  const { invite, dismissInvite } = useGame();
  const { path } = useLocation();
  const show = invite && path !== `/duel/${invite.id}`;
  return (
    <AnimatePresence>
      {show && invite && (
        <motion.div
          className="pt-safe fixed inset-x-0 top-0 z-[60] px-3"
          initial={{ y: -120 }}
          animate={{ y: 0 }}
          exit={{ y: -120 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        >
          <div className="mx-auto flex max-w-md items-center gap-3 rounded-[20px] bg-epic px-4 py-3 shadow-[0_16px_40px_-12px_rgba(168,85,247,.8)]">
            <span className="text-3xl">{invite.challenger.avatar}</span>
            <button
              className="min-w-0 flex-1 text-left"
              onClick={() => {
                navigate(`/duel/${invite.id}`);
                dismissInvite();
              }}
            >
              <p className="font-title truncate text-xl leading-none">{invite.challenger.nickname} te provoacă!</p>
              <p className="text-xs font-semibold text-white/80">
                Duel trivia{invite.stake ? ` · miză ${invite.stake} ${SHELL}` : ''} · atinge ca să răspunzi
              </p>
            </button>
            <Swords className="h-6 w-6 shrink-0" />
            <button onClick={dismissInvite} aria-label="Închide" className="grid h-8 w-8 place-items-center rounded-full bg-black/25">
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** "Clipul tău e gata!" when the HookLab render finishes. */
export function ClipToast() {
  const { clipReady, dismissClip } = useGame();
  const { path } = useLocation();
  const show = clipReady && path !== '/me';
  const ok = clipReady?.clip.status === 'done';
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="pt-safe fixed inset-x-0 top-0 z-[59] px-3"
          initial={{ y: -120 }}
          animate={{ y: 0 }}
          exit={{ y: -120 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        >
          <div className={`mx-auto flex max-w-md items-center gap-3 rounded-[20px] px-4 py-3 ${ok ? 'bg-neon text-black' : 'bg-red-500 text-white'}`}>
            <Clapperboard className="h-7 w-7 shrink-0" />
            <button
              className="min-w-0 flex-1 text-left"
              onClick={() => {
                navigate('/me');
                dismissClip();
              }}
            >
              <p className="font-title truncate text-xl leading-none">{ok ? 'Clipul tău e gata!' : 'Clipul n-a ieșit'}</p>
              <p className="text-xs font-semibold opacity-75">{ok ? 'Atinge ca să-l vezi și să-l descarci' : 'Punctele rămân ale tale'}</p>
            </button>
            <button onClick={dismissClip} aria-label="Închide" className="grid h-8 w-8 place-items-center rounded-full bg-black/15">
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
