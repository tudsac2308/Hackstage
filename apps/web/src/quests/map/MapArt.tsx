// Original illustrated festival map (no official artwork). Drawn in WORLD units
// (1000 x 1400): sea + shipwreck on top, beach with the stages, promenade, town,
// lunapark, planet museum, camping and the main gate at the bottom.
import { memo } from 'react';
import { WORLD } from './layout';

const PALMS: [number, number, number][] = [
  [60, 420, 1], [330, 250, 0.8], [670, 250, 0.8], [950, 420, 1], [70, 760, 0.9], [940, 760, 0.9],
  [420, 560, 0.7], [580, 560, 0.7], [120, 1000, 1], [880, 1000, 1], [300, 1260, 0.9], [700, 1260, 0.9],
];

const TENTS: [number, number, string][] = [
  [400, 1080, '#22C55E'], [450, 1150, '#16A34A'], [530, 1070, '#4ADE80'], [590, 1150, '#22C55E'],
  [640, 1090, '#15803D'], [360, 1150, '#4ADE80'], [500, 1190, '#16A34A'],
];

function Palm({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 C 4 -20 2 -40 6 -58" stroke="#6b4a2b" strokeWidth="6" fill="none" strokeLinecap="round" />
      <g className="bpm-sway" style={{ transformOrigin: '6px -58px' }}>
        {[-150, -110, -60, -20, 20].map((a) => (
          <path key={a} d="M6 -58 q 18 -6 34 6" stroke="#1f9d55" strokeWidth="7" fill="none" strokeLinecap="round" transform={`rotate(${a} 6 -58)`} />
        ))}
      </g>
    </g>
  );
}

function Stage({ x, y, w, color, label }: { x: number; y: number; w: number; color: string; label: string }) {
  return (
    <g transform={`translate(${x - w / 2} ${y})`}>
      <rect x="0" y="0" width={w} height={w * 0.32} rx="6" fill="#111827" stroke={color} strokeWidth="3" />
      <rect x={w * 0.08} y={w * 0.06} width={w * 0.84} height={w * 0.14} rx="3" fill={color} opacity="0.35" className="bpm-screen" />
      {[0.1, 0.9].map((k) => (
        <rect key={k} x={w * k - 4} y={-w * 0.18} width="8" height={w * 0.5} fill="#374151" />
      ))}
      <rect x={w * 0.06} y={-w * 0.2} width={w * 0.88} height="8" fill="#4b5563" />
      <text x={w / 2} y={w * 0.32 + 18} textAnchor="middle" fontSize="15" fontWeight="800" fill="#ffffff" opacity="0.55" letterSpacing="2">
        {label}
      </text>
    </g>
  );
}

export const MapArt = memo(function MapArt({ night }: { night: boolean }) {
  return (
    <svg viewBox={`0 0 ${WORLD.w} ${WORLD.h}`} width={WORLD.w} height={WORLD.h} className="absolute left-0 top-0 select-none" aria-hidden>
      <style>{`
        @keyframes bpm-wave { from { transform: translateX(0) } to { transform: translateX(-200px) } }
        @keyframes bpm-spin { to { transform: rotate(360deg) } }
        @keyframes bpm-sway { 0%,100% { transform: rotate(-3deg) } 50% { transform: rotate(4deg) } }
        @keyframes bpm-beam { 0%,100% { transform: rotate(-24deg) } 50% { transform: rotate(24deg) } }
        @keyframes bpm-blink { 0%,100% { opacity: .25 } 50% { opacity: .75 } }
        .bpm-wave { animation: bpm-wave 9s linear infinite }
        .bpm-wave2 { animation: bpm-wave 14s linear infinite reverse }
        .bpm-wheel { animation: bpm-spin 40s linear infinite; transform-box: fill-box; transform-origin: center }
        .bpm-sway { animation: bpm-sway 5s ease-in-out infinite }
        .bpm-beam { animation: bpm-beam 4s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 0% }
        .bpm-screen { animation: bpm-blink 2.4s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .bpm-wave,.bpm-wave2,.bpm-wheel,.bpm-sway,.bpm-beam,.bpm-screen { animation: none } }
      `}</style>
      <defs>
        <linearGradient id="bpm-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#02182b" />
          <stop offset="1" stopColor="#0b4a73" />
        </linearGradient>
        <linearGradient id="bpm-sand" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9b77a" />
          <stop offset="1" stopColor="#b38b4f" />
        </linearGradient>
        <linearGradient id="bpm-land" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a2320" />
          <stop offset="1" stopColor="#0f1513" />
        </linearGradient>
        <pattern id="bpm-grain" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="4" r="1.2" fill="#8a6a3a" opacity=".35" />
          <circle cx="12" cy="13" r="1" fill="#f3d9a4" opacity=".4" />
        </pattern>
        <linearGradient id="bpm-beamfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#74F94D" stopOpacity=".55" />
          <stop offset="1" stopColor="#74F94D" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* land */}
      <rect width={WORLD.w} height={WORLD.h} fill="url(#bpm-land)" />

      {/* sea */}
      <rect width={WORLD.w} height="250" fill="url(#bpm-sea)" />
      <g className="bpm-wave2" opacity=".35">
        <path d="M0 90 q50 -14 100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 V250 H0Z" fill="#0e6aa3" />
      </g>
      <g className="bpm-wave" opacity=".5">
        <path d="M0 180 q50 -16 100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 t100 0 V250 H0Z" fill="#1281c4" />
      </g>
      <g className="bpm-wave">
        <path d="M0 238 q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0" stroke="#e0f2fe" strokeWidth="5" fill="none" opacity=".7" />
      </g>
      {/* the famous shipwreck */}
      <g transform="translate(150 110) rotate(-12)">
        <path d="M-70 0 L70 0 L52 26 L-58 26 Z" fill="#5b3a29" stroke="#2a1a12" strokeWidth="3" />
        <rect x="-20" y="-34" width="10" height="36" fill="#3f2a1e" />
        <rect x="-48" y="-12" width="40" height="12" fill="#7c4a2d" />
        <text x="0" y="56" textAnchor="middle" fontSize="14" fontWeight="800" fill="#bae6fd" opacity=".7" letterSpacing="2">EPAVA</text>
      </g>
      <text x="830" y="70" textAnchor="middle" fontSize="18" fontWeight="800" fill="#bae6fd" opacity=".45" letterSpacing="6">MAREA NEAGRĂ</text>

      {/* beach */}
      <path d="M0 240 Q 250 222 500 236 T 1000 240 V 590 H 0 Z" fill="url(#bpm-sand)" />
      <path d="M0 240 Q 250 222 500 236 T 1000 240 V 590 H 0 Z" fill="url(#bpm-grain)" />
      {night && <rect y="230" width={WORLD.w} height="360" fill="#020617" opacity=".45" />}

      {/* golden circle fence + crowd area */}
      <ellipse cx="500" cy="478" rx="150" ry="62" fill="#FACC15" opacity=".12" stroke="#FACC15" strokeWidth="3" strokeDasharray="10 8" />
      {/* sport courts */}
      <g transform="translate(760 420)">
        <rect width="140" height="90" rx="6" fill="#1d4ed8" opacity=".55" stroke="#bfdbfe" strokeWidth="3" />
        <line x1="70" y1="0" x2="70" y2="90" stroke="#bfdbfe" strokeWidth="3" />
      </g>
      {/* sponsor village tents */}
      {[[120, 470], [190, 440], [260, 490], [150, 540], [230, 560]].map(([x, y], i) => (
        <path key={i} d={`M${x - 26} ${y + 18} L${x} ${y - 16} L${x + 26} ${y + 18} Z`} fill={['#E11D48', '#f8fafc', '#E11D48', '#f43f5e', '#f8fafc'][i]} stroke="#7f1d1d" strokeWidth="2" />
      ))}

      {/* stages */}
      <Stage x={500} y={262} w={220} color="#00FF00" label="MAIN STAGE" />
      <Stage x={140} y={300} w={110} color="#F97316" label="TROPICAL" />
      <Stage x={860} y={300} w={110} color="#A855F7" label="UNDERGROUND" />
      {night && (
        <g style={{ mixBlendMode: 'screen' }}>
          {[430, 500, 570].map((x, i) => (
            <path key={x} d={`M${x} 252 l-40 260 h80 Z`} fill="url(#bpm-beamfill)" className="bpm-beam" style={{ animationDelay: `${i * 0.7}s` }} />
          ))}
        </g>
      )}

      {/* promenade */}
      <rect x="0" y="600" width={WORLD.w} height="90" fill="#2b2f36" />
      <rect x="0" y="600" width={WORLD.w} height="8" fill="#9ca3af" opacity=".5" />
      <rect x="0" y="682" width={WORLD.w} height="8" fill="#9ca3af" opacity=".5" />
      <line x1="0" y1="645" x2={WORLD.w} y2="645" stroke="#facc15" strokeWidth="3" strokeDasharray="22 18" opacity=".55" />
      {[330, 400, 470, 560, 630, 700].map((x, i) => (
        <g key={x} transform={`translate(${x} 618)`}>
          <rect width="46" height="30" rx="4" fill={['#F97316', '#fb923c', '#ea580c', '#f59e0b', '#F97316', '#fb923c'][i]} />
          <rect y="-8" width="46" height="10" rx="3" fill="#fff7ed" opacity=".8" />
        </g>
      ))}
      <text x="500" y="720" textAnchor="middle" fontSize="15" fontWeight="800" fill="#ffffff" opacity=".35" letterSpacing="6">PROMENADA</text>

      {/* town blocks */}
      {[[40, 720, 120, 70], [840, 720, 120, 70], [40, 960, 90, 80], [870, 960, 90, 80], [340, 760, 110, 60], [560, 760, 110, 60]].map(([x, y, w, h], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} rx="8" fill="#232b29" stroke="#2f3a37" strokeWidth="3" />
      ))}
      {/* roads */}
      <path d="M500 690 V 1400" stroke="#2b2f36" strokeWidth="56" />
      <path d="M500 700 V 1400" stroke="#facc15" strokeWidth="3" strokeDasharray="18 16" opacity=".4" />
      <path d="M0 940 H 1000" stroke="#2b2f36" strokeWidth="40" />

      {/* lunapark: ferris wheel */}
      <g transform="translate(790 850)">
        <circle r="86" fill="#A855F7" opacity=".12" />
        <g className="bpm-wheel">
          <circle r="70" fill="none" stroke="#c084fc" strokeWidth="5" />
          {Array.from({ length: 12 }, (_, i) => (
            <g key={i} transform={`rotate(${i * 30})`}>
              <line x1="0" y1="0" x2="0" y2="-70" stroke="#c084fc" strokeWidth="2" />
              <circle cy="-70" r="7" fill={i % 2 ? '#f0abfc' : '#facc15'} />
            </g>
          ))}
        </g>
        <path d="M-30 90 L0 0 L30 90" stroke="#9ca3af" strokeWidth="5" fill="none" />
      </g>

      {/* planet museum dome */}
      <g transform="translate(225 880)">
        <path d="M-80 20 A80 80 0 0 1 80 20 Z" fill="#0e7490" stroke="#67e8f9" strokeWidth="3" />
        <circle cx="-26" cy="-26" r="10" fill="#fde68a" />
        <circle cx="22" cy="-40" r="7" fill="#f472b6" />
        <ellipse cx="22" cy="-40" rx="14" ry="4" fill="none" stroke="#f9a8d4" strokeWidth="2" />
      </g>

      {/* camping */}
      <rect x="320" y="1020" width="360" height="200" rx="26" fill="#14532d" opacity=".55" stroke="#22C55E" strokeWidth="3" strokeDasharray="12 10" />
      {TENTS.map(([x, y, c], i) => (
        <path key={i} d={`M${x - 22} ${y + 14} L${x} ${y - 14} L${x + 22} ${y + 14} Z`} fill={c} stroke="#052e16" strokeWidth="2" />
      ))}

      {/* parking + main gate */}
      <rect x="40" y="1180" width="200" height="150" rx="14" fill="#1f2937" />
      {Array.from({ length: 5 }, (_, i) => (
        <line key={i} x1={60 + i * 38} y1="1195" x2={60 + i * 38} y2="1235" stroke="#e5e7eb" strokeWidth="3" opacity=".4" />
      ))}
      <text x="140" y="1300" textAnchor="middle" fontSize="20" fontWeight="900" fill="#e5e7eb" opacity=".4">P</text>
      <g transform="translate(500 1330)">
        <rect x="-110" y="-26" width="220" height="16" rx="6" fill="#00FF00" opacity=".85" />
        <rect x="-110" y="-26" width="14" height="60" fill="#00FF00" opacity=".85" />
        <rect x="96" y="-26" width="14" height="60" fill="#00FF00" opacity=".85" />
        <text y="-32" textAnchor="middle" fontSize="16" fontWeight="900" fill="#00FF00" letterSpacing="4">INTRARE</text>
      </g>

      {PALMS.map(([x, y, s], i) => (
        <Palm key={i} x={x} y={y} s={s} />
      ))}

      {night && <rect width={WORLD.w} height={WORLD.h} fill="#020617" opacity=".28" pointerEvents="none" />}
    </svg>
  );
});
