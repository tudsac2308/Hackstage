import { motion } from 'motion/react';
import { Lock } from 'lucide-react';
import { useGame } from '../game';
import { navigate } from '../router';
import { levelProgress, Shell } from '../ui';

const ISLAND: Record<'xl' | 'l' | 'm', number> = { xl: 92, l: 72, m: 60 };

export function MapView() {
  const { zones, player } = useGame();
  const level = player ? levelProgress(player.xp).level : 1;
  const hub = zones.find((z) => z.order === 0);

  return (
    <Shell>
      <div className="px-5 pt-2">
        <h1 className="font-title text-5xl">Harta NIBIRU</h1>
        <p className="mt-1 text-sm text-white/55">Atinge o insulă ca să sari în zona ei.</p>
      </div>

      <div className="relative mx-3 mt-4 flex-1 overflow-hidden rounded-[22px] border border-line" style={{ minHeight: 540 }}>
        {/* night beach: sand glow on top, sea at the bottom */}
        <div className="stars-bg absolute inset-0 bg-[linear-gradient(180deg,#0a0d12_0%,#0d1117_55%,#06213a_80%,#03304f_100%)]" />
        <svg className="absolute inset-x-0 bottom-0 h-24 w-full" viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden>
          <path d="M0 40 Q50 25 100 40 T200 40 T300 40 T400 40 V100 H0 Z" fill="#0b4a73" opacity=".55" />
          <path d="M0 60 Q50 45 100 60 T200 60 T300 60 T400 60 V100 H0 Z" fill="#0e5d8f" opacity=".5" />
        </svg>

        {/* paths from Main Stage to every zone */}
        {hub && (
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {zones
              .filter((z) => z.id !== hub.id)
              .map((z) => (
                <line
                  key={z.id}
                  x1={hub.map.x}
                  y1={hub.map.y}
                  x2={z.map.x}
                  y2={z.map.y}
                  stroke="#ffffff"
                  strokeOpacity="0.16"
                  strokeWidth="0.5"
                  strokeDasharray="1.5 1.5"
                />
              ))}
          </svg>
        )}

        {zones.map((z, i) => {
          const size = ISLAND[z.map.size];
          const locked = level < z.unlock_level;
          return (
            <motion.button
              key={z.id}
              onClick={() => navigate(`/home?zone=${z.id}`)}
              className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
              style={{ left: `${z.map.x}%`, top: `${z.map.y}%` }}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.05 * i, type: 'spring', stiffness: 220, damping: 16 }}
              whileTap={{ scale: 0.92 }}
            >
              <span
                className="relative grid place-items-center rounded-full"
                style={{
                  width: size,
                  height: size,
                  background: `radial-gradient(circle at 50% 35%, ${z.color}66, ${z.color}18 65%)`,
                  boxShadow: `0 0 0 2px ${z.color}${z.order === 0 ? 'cc' : '66'}, 0 12px 40px -12px ${z.color}`,
                }}
              >
                <span style={{ fontSize: size * 0.46, filter: locked ? 'grayscale(1) brightness(.5)' : 'none' }}>{z.emoji}</span>
                {locked && <Lock className="absolute h-6 w-6 text-white" />}
                {!locked && z.quest_count > 0 && (
                  <span className="font-title absolute -right-1 -top-1 rounded-full bg-black px-1.5 text-xs ring-1 ring-line">
                    {z.done_count ?? 0}/{z.quest_count}
                  </span>
                )}
              </span>
              <span className="font-title mt-1 whitespace-nowrap text-[13px] leading-none" style={{ color: z.order === 0 ? z.color : '#fff' }}>
                {z.name}
              </span>
              {z.sponsor && <span className="text-[9px] font-semibold uppercase tracking-wide text-white/50">{z.sponsor.split(',')[0]}</span>}
            </motion.button>
          );
        })}
      </div>
      <div className="h-3" />
    </Shell>
  );
}
