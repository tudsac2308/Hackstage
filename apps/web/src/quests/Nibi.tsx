// Nibi: the guide. A small original alien from planet NIBIRU, with sunglasses and
// a festival wristband. Pure SVG so it ships with no assets.
import { motion } from 'motion/react';

export type NibiMood = 'idle' | 'talk' | 'cheer' | 'sad';

export function Nibi({ mood = 'idle', size = 120, className = '' }: { mood?: NibiMood; size?: number; className?: string }) {
  const cheer = mood === 'cheer';
  const sad = mood === 'sad';
  return (
    <motion.div
      className={className}
      style={{ width: size, height: size * (150 / 120) }}
      animate={
        cheer
          ? { y: [0, -34, 0, -16, 0], rotate: [0, -6, 6, 0] }
          : sad
            ? { y: [0, 3, 0], rotate: [0, -3, 0] }
            : { y: [0, -6, 0] }
      }
      transition={
        cheer
          ? { duration: 0.9, ease: 'easeOut' }
          : { duration: sad ? 2.6 : 2.2, repeat: Infinity, ease: 'easeInOut' }
      }
    >
      <svg viewBox="0 0 120 150" width="100%" height="100%" role="img" aria-label="Nibi, ghidul tău">
        <defs>
          <radialGradient id="nibi-skin" cx="40%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#B8FF9E" />
            <stop offset="60%" stopColor="#74F94D" />
            <stop offset="100%" stopColor="#3FBF2A" />
          </radialGradient>
          <linearGradient id="nibi-lens" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1a1a1a" />
            <stop offset="55%" stopColor="#050505" />
            <stop offset="100%" stopColor="#2b1a3d" />
          </linearGradient>
        </defs>

        {/* shadow */}
        <ellipse cx="60" cy="145" rx="26" ry="4" fill="#00FF00" opacity="0.18" />

        {/* antennae */}
        <path d="M46 26 Q40 10 30 8" stroke="#3FBF2A" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M74 26 Q80 10 90 8" stroke="#3FBF2A" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="30" cy="8" r="5" fill="#00FF00">
          <animate attributeName="opacity" values="1;0.5;1" dur="1.6s" repeatCount="indefinite" />
        </circle>
        <circle cx="90" cy="8" r="5" fill="#00FF00">
          <animate attributeName="opacity" values="0.5;1;0.5" dur="1.6s" repeatCount="indefinite" />
        </circle>

        {/* arms (behind body) */}
        {cheer ? (
          <>
            <path d="M40 104 Q26 88 22 72" stroke="#5EE03A" strokeWidth="9" strokeLinecap="round" fill="none" />
            <path d="M80 104 Q94 88 98 72" stroke="#5EE03A" strokeWidth="9" strokeLinecap="round" fill="none" />
            <rect x="91" y="80" width="13" height="6" rx="2" fill="#FF3D9A" transform="rotate(-62 97 83)" />
          </>
        ) : (
          <>
            <path d="M40 104 Q28 114 26 124" stroke="#5EE03A" strokeWidth="9" strokeLinecap="round" fill="none" />
            <path d="M80 104 Q92 114 94 124" stroke="#5EE03A" strokeWidth="9" strokeLinecap="round" fill="none" />
            <rect x="87" y="113" width="13" height="6" rx="2" fill="#FF3D9A" transform="rotate(62 93 116)" />
          </>
        )}

        {/* body + festival tee */}
        <path d="M38 98 Q60 88 82 98 L86 132 Q60 140 34 132 Z" fill="#0b0b0b" />
        <path d="M38 98 Q60 88 82 98 L86 132 Q60 140 34 132 Z" fill="none" stroke="#1f1f1f" strokeWidth="1.5" />
        <rect x="44" y="112" width="32" height="4" rx="2" fill="#00FF00" />

        {/* legs */}
        <rect x="44" y="132" width="10" height="11" rx="5" fill="#5EE03A" />
        <rect x="66" y="132" width="10" height="11" rx="5" fill="#5EE03A" />

        {/* head */}
        <ellipse cx="60" cy="58" rx="42" ry="38" fill="url(#nibi-skin)" />
        <ellipse cx="44" cy="40" rx="10" ry="6" fill="#fff" opacity="0.25" />

        {/* sunglasses */}
        <path
          d="M20 50 Q22 44 30 44 L52 44 Q58 44 60 49 Q62 44 68 44 L90 44 Q98 44 100 50 L98 62 Q96 72 84 72 L74 72 Q64 72 62 62 L60 56 L58 62 Q56 72 46 72 L36 72 Q24 72 22 62 Z"
          fill="url(#nibi-lens)"
          stroke="#000"
          strokeWidth="1.5"
        />
        <path d="M28 50 L38 50" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
        <path d="M70 50 L80 50" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
        <path d="M30 66 L50 52" stroke="#00FF00" strokeWidth="1.2" opacity="0.35" />
        <path d="M72 66 L92 52" stroke="#00FF00" strokeWidth="1.2" opacity="0.35" />

        {/* mouth */}
        {mood === 'talk' ? (
          <ellipse cx="60" cy="82" rx="6" ry="4" fill="#0b3d0b">
            <animate attributeName="ry" values="4;1.5;4" dur="0.35s" repeatCount="indefinite" />
          </ellipse>
        ) : sad ? (
          <path d="M50 86 Q60 79 70 86" stroke="#0b3d0b" strokeWidth="3" fill="none" strokeLinecap="round" />
        ) : (
          <path
            d={cheer ? 'M46 78 Q60 94 74 78 Z' : 'M48 80 Q60 90 72 80'}
            stroke="#0b3d0b"
            strokeWidth="3"
            fill={cheer ? '#0b3d0b' : 'none'}
            strokeLinecap="round"
          />
        )}
        {/* cheeks */}
        <circle cx="30" cy="78" r="4" fill="#FF3D9A" opacity="0.35" />
        <circle cx="90" cy="78" r="4" fill="#FF3D9A" opacity="0.35" />
      </svg>
    </motion.div>
  );
}
