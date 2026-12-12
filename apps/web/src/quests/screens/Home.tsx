import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Lock, Map as MapIcon } from 'lucide-react';
import { useGame } from '../game';
import { Link, navigate, useLocation } from '../router';
import { FlashBanner, levelProgress, Shell, Spinner } from '../ui';
import type { Zone } from '../types';

const ARENA_SIZE: Record<Zone['map']['size'], number> = { xl: 220, l: 190, m: 168 };

export function Home() {
  const { zones, flash, player, feed } = useGame();
  const { query } = useLocation();
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const level = player ? levelProgress(player.xp).level : 1;

  // Open on the zone from ?zone=, else on Main Stage (order 0, the centre).
  const wanted = query.get('zone');
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !zones.length) return;
    let i = zones.findIndex((z) => z.id === wanted);
    if (i < 0) i = Math.max(0, zones.findIndex((z) => z.order === 0));
    el.scrollTo({ left: i * el.clientWidth, behavior: 'instant' as ScrollBehavior });
    setActive(i);
    // Only on first load: later ?zone= updates come from our own scrolling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zones.length]);

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    setActive(Math.round(el.scrollLeft / el.clientWidth));
  }

  function goTo(i: number) {
    const el = scroller.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  }

  // Remember the zone in the URL, so "back" from a zone returns here.
  useEffect(() => {
    const z = zones[active];
    if (z && z.id !== wanted) navigate(`/home?zone=${z.id}`, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const current = zones[active];
  const latest = feed[0];

  return (
    <Shell fit>
      <div
        className="pointer-events-none fixed inset-0 -z-0 transition-[background] duration-700"
        style={{
          background: current
            ? `radial-gradient(120% 60% at 50% 42%, ${current.color}33 0%, #000 62%)`
            : '#000',
        }}
      />
      {flash && (
        <div className="relative z-10 mt-1">
          <FlashBanner quest={flash} />
        </div>
      )}

      <div className="relative z-10 flex min-h-0 flex-1">
        <Link to="/map" className="btn-dark absolute right-4 top-2 z-20 gap-1.5 rounded-full px-3 py-1.5 text-sm">
          <MapIcon className="h-4 w-4" /> Hartă
        </Link>
        {!zones.length ? (
          <div className="grid flex-1 place-items-center">
            <Spinner />
          </div>
        ) : (
          <div
            ref={scroller}
            onScroll={onScroll}
            className="no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
          >
            {zones.map((z, i) => (
              <ZoneArena key={z.id} zone={z} level={level} focused={i === active} />
            ))}
          </div>
        )}
      </div>

      <div className="relative z-10 flex justify-center gap-2 pb-3 pt-1">
        {zones.map((z, i) => (
          <button
            key={z.id}
            onClick={() => goTo(i)}
            aria-label={z.name}
            className="h-2.5 rounded-full transition-all"
            style={{
              width: i === active ? 26 : 10,
              background: i === active ? z.color : z.order === 0 ? '#ffffff88' : '#ffffff30',
            }}
          />
        ))}
      </div>
      {latest && !flash && (
        <p className="relative z-10 truncate px-6 pb-2 text-center text-xs text-white/45">{latest.text}</p>
      )}
    </Shell>
  );
}

function ZoneArena({ zone, level, focused }: { zone: Zone; level: number; focused: boolean }) {
  const locked = level < zone.unlock_level;
  const done = zone.done_count ?? 0;
  const total = zone.quest_count;
  const size = ARENA_SIZE[zone.map.size];
  return (
    <section className="no-scrollbar flex w-full shrink-0 snap-center flex-col overflow-y-auto px-6 py-2 text-center">
      <div className="my-auto flex flex-col items-center">
      {zone.sponsor ? (
        <span className="self-center rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: zone.color, background: `${zone.color}22` }}>
          cu {zone.sponsor}
        </span>
      ) : (
        <span className="h-[26px]" />
      )}

      <motion.div
        className="relative mt-3 grid shrink-0 place-items-center rounded-full"
        style={{
          width: `min(${size}px, 23dvh)`,
          height: `min(${size}px, 23dvh)`,
          background: `radial-gradient(circle at 50% 35%, ${zone.color}55, ${zone.color}10 62%, transparent 70%)`,
          boxShadow: `0 0 0 2px ${zone.color}55, 0 30px 80px -30px ${zone.color}`,
        }}
        animate={{ scale: focused ? 1 : 0.86, opacity: focused ? 1 : 0.55 }}
        transition={{ type: 'spring', stiffness: 160, damping: 20 }}
      >
        <motion.span
          className="select-none"
          style={{ fontSize: `min(${Math.round(size * 0.48)}px, 11.5dvh)`, filter: locked ? 'grayscale(1) brightness(.5)' : 'none' }}
          animate={focused && !locked ? { y: [0, -8, 0] } : { y: 0 }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          {zone.emoji}
        </motion.span>
        {/* the "island" rim */}
        <span
          className="absolute -bottom-3 left-1/2 h-6 w-[78%] -translate-x-1/2 rounded-[50%] blur-[2px]"
          style={{ background: `${zone.color}40` }}
        />
        {locked && (
          <span className="absolute inset-0 grid place-items-center rounded-full bg-black/45">
            <Lock className="h-12 w-12 text-white" strokeWidth={2.5} />
          </span>
        )}
      </motion.div>

      <h2 className="font-title mt-5 text-[clamp(40px,6.5dvh,56px)] leading-[0.9]" style={zone.order === 0 ? { textShadow: `0 0 28px ${zone.color}80` } : undefined}>
        {zone.name}
      </h2>
      <p className="mt-1.5 text-[15px] text-white/65">{zone.tagline}</p>

      <div className="mt-4 w-full max-w-[280px]">
        <div className="flex justify-between text-xs font-semibold uppercase tracking-wider text-white/55">
          <span>Progres</span>
          <span className="font-title text-base text-white">
            {done}/{total} quests
          </span>
        </div>
        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full" style={{ width: `${total ? (done / total) * 100 : 0}%`, background: zone.color }} />
        </div>
      </div>

      <div className="mt-5 mb-2">
        {locked ? (
          <span className="btn-dark gap-2 rounded-full px-6 py-3">
            <Lock className="h-4 w-4" /> Se deschide la nivelul {zone.unlock_level}
          </span>
        ) : (
          <Link to={`/zone/${zone.id}`} className="btn-neon px-9 text-2xl">
            Vezi quests
          </Link>
        )}
      </div>
      </div>
    </section>
  );
}
