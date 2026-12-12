// Nibi, the guide: P3's drawings (assets/nibi), animated per mood.
import { motion } from 'motion/react';
import idleArt from '@nibi/nibi-idle.svg';
import happyArt from '@nibi/nibi-happy.svg';
import oopsArt from '@nibi/nibi-oops.svg';

export type NibiMood = 'idle' | 'talk' | 'cheer' | 'sad';

const ART: Record<NibiMood, string> = { idle: idleArt, talk: idleArt, cheer: happyArt, sad: oopsArt };

export function Nibi({ mood = 'idle', size = 120, className = '' }: { mood?: NibiMood; size?: number; className?: string }) {
  const cheer = mood === 'cheer';
  const sad = mood === 'sad';
  const talk = mood === 'talk';
  return (
    <motion.div
      className={`shrink-0 ${className}`}
      style={{ width: size, height: size }}
      animate={
        cheer
          ? { y: [0, -34, 0, -16, 0], rotate: [0, -6, 6, 0] }
          : sad
            ? { y: [0, 3, 0], rotate: [0, -3, 0] }
            : talk
              ? { y: [0, -4, 0], scale: [1, 1.03, 1] }
              : { y: [0, -6, 0] }
      }
      transition={
        cheer
          ? { duration: 0.9, ease: 'easeOut' }
          : { duration: talk ? 0.6 : sad ? 2.6 : 2.2, repeat: Infinity, ease: 'easeInOut' }
      }
    >
      <img src={ART[mood]} alt="Nibi, ghidul tău" width={size} height={size} draggable={false} className="h-full w-full select-none" />
    </motion.div>
  );
}
