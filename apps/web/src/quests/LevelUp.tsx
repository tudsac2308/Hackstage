// Full-screen "NIVEL N!" moment when the player's level goes up, with any zone it unlocks.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Confetti } from './Celebration';
import { useGame, vibrate } from './game';
import { levelProgress } from './ui';

export function LevelUp() {
  const { player, zones } = useGame();
  const level = player ? levelProgress(player.xp).level : 0;
  const last = useRef<{ id: string; level: number } | null>(null);
  const [shown, setShown] = useState<number | null>(null);

  useEffect(() => {
    if (!player) return;
    const prev = last.current;
    last.current = { id: player.id, level };
    if (prev && prev.id === player.id && level > prev.level) {
      // Let the quest celebration play first.
      const t = setTimeout(() => {
        setShown(level);
        vibrate([60, 40, 60, 40, 60, 40, 300]);
      }, 2200);
      return () => clearTimeout(t);
    }
  }, [player, level]);

  const unlocked = shown ? zones.filter((z) => z.unlock_level === shown) : [];

  return (
    <AnimatePresence>
      {shown && (
        <motion.button
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-black/85 px-8 text-center backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setShown(null)}
        >
          <Confetti count={60} />
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-white/60">Level up</p>
          <motion.p
            className="font-title neon-text text-[140px] leading-none"
            initial={{ scale: 0.2, rotate: -12 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 11 }}
          >
            {shown}
          </motion.p>
          <p className="font-title text-4xl">Nivelul {shown}!</p>
          {unlocked.map((z) => (
            <p key={z.id} className="mt-4 rounded-full px-4 py-2 text-base font-semibold" style={{ background: `${z.color}26`, color: z.color }}>
              {z.emoji} Ai deblocat {z.name}
            </p>
          ))}
          <p className="mt-8 text-xs text-white/45">Atinge ca să continui</p>
        </motion.button>
      )}
    </AnimatePresence>
  );
}
