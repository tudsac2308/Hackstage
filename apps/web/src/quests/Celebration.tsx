// Green confetti + reward chips flying up to the top bar.
import { useMemo } from 'react';
import { motion } from 'motion/react';
import { SHELL } from './ui';

const COLORS = ['#00FF00', '#74F94D', '#FFFFFF', '#FACC15', '#00FF00'];

export function Confetti({ count = 46 }: { count?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const dist = 120 + Math.random() * 220;
        return {
          id: i,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 120,
          rot: Math.random() * 720 - 360,
          color: COLORS[i % COLORS.length],
          w: 6 + Math.random() * 6,
          h: 10 + Math.random() * 8,
          delay: Math.random() * 0.12,
        };
      }),
    [count],
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {bits.map((b) => (
        <motion.span
          key={b.id}
          className="absolute left-1/2 top-1/2 rounded-[2px]"
          style={{ width: b.w, height: b.h, background: b.color }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.6 }}
          animate={{ x: b.x, y: [0, b.y, b.y + 420], opacity: [1, 1, 0], rotate: b.rot, scale: 1 }}
          transition={{ duration: 1.9, delay: b.delay, ease: 'easeOut', times: [0, 0.35, 1] }}
        />
      ))}
    </div>
  );
}

/** "+250 XP" and "+150 🐚" rising from the middle of the screen to the top bar. */
export function FlyingRewards({ xp, shells }: { xp: number; shells: number }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      <motion.span
        className="font-title absolute left-1/2 top-1/2 -translate-x-1/2 rounded-full bg-neon px-4 py-1.5 text-2xl text-black"
        initial={{ y: 40, opacity: 0, scale: 0.6 }}
        animate={{ y: [40, 0, -380], x: [0, 0, 70], opacity: [0, 1, 0], scale: [0.6, 1.15, 0.5] }}
        transition={{ duration: 1.6, delay: 0.35, times: [0, 0.3, 1], ease: 'easeInOut' }}
      >
        +{xp} XP
      </motion.span>
      <motion.span
        className="font-title absolute left-1/2 top-1/2 -translate-x-1/2 rounded-full bg-white px-4 py-1.5 text-2xl text-black"
        initial={{ y: 100, opacity: 0, scale: 0.6 }}
        animate={{ y: [100, 60, -380], x: [0, 0, 130], opacity: [0, 1, 0], scale: [0.6, 1.1, 0.5] }}
        transition={{ duration: 1.6, delay: 0.55, times: [0, 0.3, 1], ease: 'easeInOut' }}
      >
        +{shells} {SHELL}
      </motion.span>
    </div>
  );
}
