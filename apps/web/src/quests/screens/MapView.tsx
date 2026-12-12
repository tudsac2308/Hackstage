// Open-world festival map: pan/zoom an illustrated Costinești, zone pins with
// progress, fog over locked zones, quests as rarity dots, flash quests pulsing,
// a walking route to the selected target, radar + game-style HUD buttons.
import { AnimatePresence, motion } from 'motion/react';
import { Crosshair, Layers, Lock, Minus, Navigation, Plus, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { isActiveFlash, useGame } from '../game';
import { MapArt } from '../map/MapArt';
import { ENTRANCE, LAYERS, POIS, WORLD, dist, questPos, walkMinutes, zonePos, type Layer, type Pt } from '../map/layout';
import { navigate } from '../router';
import type { Quest, Zone } from '../types';
import { levelProgress, RARITY, SHELL, Shell, useCountdown } from '../ui';

type Selected = { kind: 'zone'; id: string } | { kind: 'quest'; id: string } | { kind: 'poi'; index: number } | null;

const LAST_ZONE_KEY = 'bpq-last-zone';
const LAYERS_KEY = 'bpq-map-layers';
const LEVEL_KEY = 'bpq-map-level';
const MAX_SCALE = 2.4;
const RADAR_RANGE = 650;

const isNight = () => {
  const h = new Date().getHours();
  return h >= 20 || h < 6;
};

function loadLayers(): Set<Layer> {
  try {
    const raw = localStorage.getItem(LAYERS_KEY);
    if (raw) return new Set(JSON.parse(raw) as Layer[]);
  } catch {
    /* ignore */
  }
  return new Set<Layer>(['quests', 'stages', 'rewards', 'food']);
}

export function MapView() {
  const { zones, quests, player } = useGame();
  const level = player ? levelProgress(player.xp).level : 1;
  const zoneById = useMemo(() => new Map(zones.map((z) => [z.id, z])), [zones]);
  const locked = useCallback((z?: Zone) => !!z && level < z.unlock_level, [level]);

  const [lastZone, setLastZone] = useState(() => localStorage.getItem(LAST_ZONE_KEY));
  const me: Pt = useMemo(() => {
    const z = lastZone ? zoneById.get(lastZone) : undefined;
    return z ? { x: zonePos(z).x, y: zonePos(z).y + 70 } : ENTRANCE;
  }, [lastZone, zoneById]);
  const hereZone = lastZone ? zoneById.get(lastZone) : undefined;

  const [layers, setLayers] = useState(loadLayers);
  const [showLayers, setShowLayers] = useState(false);
  const [selected, setSelected] = useState<Selected>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [night] = useState(isNight);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => localStorage.setItem(LAYERS_KEY, JSON.stringify([...layers])), [layers]);

  // "Zone unlocked" toast when the player levelled up since the last visit.
  useEffect(() => {
    if (!player || !zones.length) return;
    const before = Number(localStorage.getItem(LEVEL_KEY) || level);
    const fresh = zones.filter((z) => z.unlock_level > before && z.unlock_level <= level);
    if (fresh.length) setToast(`🔓 Zonă nouă deblocată: ${fresh.map((z) => z.name).join(', ')}`);
    localStorage.setItem(LEVEL_KEY, String(level));
  }, [level, player, zones]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const openQuests = useMemo(
    () => quests.filter((q) => !q.done && !locked(zoneById.get(q.zone_id)) && (!q.flash || isActiveFlash(q))),
    [quests, locked, zoneById],
  );
  const flashQuests = useMemo(() => quests.filter((q) => isActiveFlash(q)), [quests]);
  const posOf = useCallback((q: Quest) => questPos(q, zoneById.get(q.zone_id)), [zoneById]);
  const nearest = useMemo(() => {
    let best: Quest | undefined;
    let bestD = Infinity;
    for (const q of openQuests) {
      const d = dist(me, posOf(q));
      if (d < bestD) [best, bestD] = [q, d];
    }
    return best;
  }, [openQuests, me, posOf]);

  // ---- pan & zoom (ref-driven: no React render while dragging) ----
  const boxRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const view = useRef({ x: 0, y: 0, s: 1 });
  const size = useRef({ w: 1, h: 1 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ dist: 0, moved: 0 });

  // Fully zoomed out = the whole festival fits (contain); smaller axis gets centred.
  const minScale = () => Math.min(size.current.w / WORLD.w, size.current.h / WORLD.h);
  const apply = useCallback((animate = false) => {
    const el = worldRef.current;
    if (!el) return;
    const v = view.current;
    const { w, h } = size.current;
    v.s = Math.min(MAX_SCALE, Math.max(minScale(), v.s));
    const clamp = (pos: number, box: number, world: number) => (world <= box ? (box - world) / 2 : Math.min(0, Math.max(box - world, pos)));
    v.x = clamp(v.x, w, WORLD.w * v.s);
    v.y = clamp(v.y, h, WORLD.h * v.s);
    el.style.transition = animate ? 'transform 450ms cubic-bezier(.2,.8,.2,1)' : 'none';
    el.style.transform = `translate3d(${v.x}px, ${v.y}px, 0) scale(${v.s})`;
    el.style.setProperty('--inv', String(1 / v.s));
  }, []);

  const flyTo = useCallback(
    (p: Pt, s?: number) => {
      const v = view.current;
      if (s) v.s = s;
      v.x = size.current.w / 2 - p.x * v.s;
      v.y = size.current.h * 0.42 - p.y * v.s;
      apply(true);
    },
    [apply],
  );

  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number, animate = false) => {
      const v = view.current;
      const s = Math.min(MAX_SCALE, Math.max(minScale(), v.s * factor));
      v.x = cx - ((cx - v.x) * s) / v.s;
      v.y = cy - ((cy - v.y) * s) / v.s;
      v.s = s;
      apply(animate);
    },
    [apply],
  );

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let first = true;
    const ro = new ResizeObserver(([e]) => {
      size.current = { w: e.contentRect.width, h: e.contentRect.height };
      if (first) {
        first = false;
        view.current.s = Math.max(minScale(), Math.min(1, e.contentRect.width / 520, (e.contentRect.height / WORLD.h) * 1.6));
        flyTo(me);
        apply(false);
      } else apply(false);
    });
    ro.observe(box);
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const r = box.getBoundingClientRect();
      zoomAt(ev.deltaY < 0 ? 1.12 : 1 / 1.12, ev.clientX - r.left, ev.clientY - r.top);
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      ro.disconnect();
      box.removeEventListener('wheel', onWheel);
    };
    // Only on mount: later centring goes through flyTo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPointerDown = (e: RPointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current.moved = 0;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current.dist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onPointerMove = (e: RPointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size === 1) {
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      gesture.current.moved += Math.abs(dx) + Math.abs(dy);
      view.current.x += dx;
      view.current.y += dy;
      apply(false);
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = boxRef.current!.getBoundingClientRect();
      gesture.current.moved += 10;
      if (gesture.current.dist) zoomAt(d / gesture.current.dist, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      gesture.current.dist = d;
    }
  };
  const onPointerUp = (e: RPointerEvent) => {
    pointers.current.delete(e.pointerId);
    gesture.current.dist = 0;
  };
  const onDoubleClick = (e: React.MouseEvent) => {
    const r = boxRef.current!.getBoundingClientRect();
    zoomAt(1.6, e.clientX - r.left, e.clientY - r.top, true);
  };
  // A drag must not count as a tap on a pin.
  const swallowIfDragged = (e: React.MouseEvent) => {
    if (gesture.current.moved > 6) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  // ---- selection ----
  const select = (s: Selected, at?: Pt) => {
    setSelected(s);
    setShowLayers(false);
    if (at) flyTo(at, Math.max(view.current.s, 1));
  };
  const target: Pt | null = useMemo(() => {
    if (!selected) return null;
    if (selected.kind === 'zone') {
      const z = zoneById.get(selected.id);
      return z ? zonePos(z) : null;
    }
    if (selected.kind === 'quest') {
      const q = quests.find((x) => x.id === selected.id);
      return q ? posOf(q) : null;
    }
    return POIS[selected.index] ?? null;
  }, [selected, zoneById, quests, posOf]);

  const enterZone = (z: Zone) => {
    localStorage.setItem(LAST_ZONE_KEY, z.id);
    setLastZone(z.id);
    navigate(`/home?zone=${z.id}`);
  };

  const cycleFlash = () => {
    if (!flashQuests.length) {
      setToast('Niciun quest flash acum. Fii atent la notificări! ⚡');
      return;
    }
    const i = selected?.kind === 'quest' ? flashQuests.findIndex((q) => q.id === selected.id) : -1;
    const q = flashQuests[(i + 1) % flashQuests.length];
    select({ kind: 'quest', id: q.id }, posOf(q));
  };

  const toggleLayer = (l: Layer) =>
    setLayers((cur) => {
      const next = new Set(cur);
      if (next.has(l)) next.delete(l);
      else next.add(l);
      return next;
    });

  const selQuest = selected?.kind === 'quest' ? quests.find((q) => q.id === selected.id) : undefined;
  const selZone = selected?.kind === 'zone' ? zoneById.get(selected.id) : undefined;
  const selPoi = selected?.kind === 'poi' ? POIS[selected.index] : undefined;

  return (
    <Shell fit>
      <div
        ref={boxRef}
        className="relative mx-2 mb-1 flex-1 touch-none overflow-hidden rounded-[22px] border border-line bg-[#0f1513]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onClickCapture={swallowIfDragged}
        // Focusing a pin makes the browser scroll this overflow-hidden box; the map moves by transform only.
        onScroll={(e) => {
          e.currentTarget.scrollLeft = 0;
          e.currentTarget.scrollTop = 0;
        }}
      >
        {/* ---- world (scaled) ---- */}
        <div ref={worldRef} className="absolute left-0 top-0 origin-top-left will-change-transform" style={{ width: WORLD.w, height: WORLD.h }}>
          <MapArt night={night} />

          {/* route to the selected target */}
          {target && (
            <svg className="pointer-events-none absolute left-0 top-0" width={WORLD.w} height={WORLD.h} aria-hidden>
              <style>{`@keyframes bpm-dash { to { stroke-dashoffset: -40 } }`}</style>
              <path
                d={`M${me.x} ${me.y} Q ${(me.x + target.x) / 2 + (target.y - me.y) * 0.15} ${(me.y + target.y) / 2 - (target.x - me.x) * 0.15} ${target.x} ${target.y}`}
                fill="none"
                stroke="#00FF00"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray="4 16"
                vectorEffect="non-scaling-stroke"
                style={{ animation: 'bpm-dash 0.8s linear infinite', filter: 'drop-shadow(0 0 6px #00FF00)' }}
              />
            </svg>
          )}

          {/* fog of war over locked zones */}
          {zones.filter((z) => locked(z)).map((z) => {
            const p = zonePos(z);
            return (
              <div
                key={`fog-${z.id}`}
                className="pointer-events-none absolute rounded-full transition-opacity duration-1000"
                style={{
                  left: p.x - 150,
                  top: p.y - 130,
                  width: 300,
                  height: 260,
                  background: 'radial-gradient(closest-side, rgba(10,12,16,.92), rgba(10,12,16,.75) 60%, rgba(10,12,16,0))',
                }}
              />
            );
          })}

          {/* points of interest */}
          {POIS.map((p, i) =>
            layers.has(p.layer) ? (
              <Pin key={`poi-${i}`} at={p} onTap={() => select({ kind: 'poi', index: i }, p)} z={5}>
                <span className="grid h-8 w-8 place-items-center rounded-full bg-black/80 text-base ring-1 ring-white/25">
                  {LAYERS.find((l) => l.id === p.layer)?.emoji}
                </span>
              </Pin>
            ) : null,
          )}

          {/* quests */}
          {layers.has('quests') &&
            quests.map((q) => {
              const z = zoneById.get(q.zone_id);
              if (locked(z) || (q.flash && !isActiveFlash(q))) return null;
              const flash = isActiveFlash(q);
              const color = flash ? '#00FF00' : RARITY[q.rarity].color;
              const sel = selected?.kind === 'quest' && selected.id === q.id;
              const d = sel ? 30 : q.done ? 16 : 22;
              return (
                <Pin key={q.id} at={posOf(q)} onTap={() => select({ kind: 'quest', id: q.id }, posOf(q))} z={flash ? 8 : 6}>
                  <span className="relative grid place-items-center">
                    {flash && <span className="absolute h-10 w-10 animate-ping rounded-full" style={{ background: `${color}55` }} />}
                    <span
                      className="relative grid place-items-center rounded-full text-[11px] font-black text-black"
                      style={{
                        width: d,
                        height: d,
                        background: q.done ? '#ffffff33' : color,
                        boxShadow: q.done ? 'none' : `0 0 12px ${color}`,
                        border: '2px solid #000',
                      }}
                    >
                      {q.done ? '✓' : flash ? '⚡' : q.rarity === 'legendary' ? '★' : ''}
                    </span>
                  </span>
                </Pin>
              );
            })}

          {/* wandering festival-goers (ambient life) */}
          <style>{`@keyframes bpm-walk { 0%,100% { transform: translate(0,0) } 25% { transform: translate(40px,-18px) } 50% { transform: translate(10px,30px) } 75% { transform: translate(-35px,8px) } }`}</style>
          {[[460, 520], [560, 450], [230, 520], [780, 640], [520, 1120], [300, 650], [700, 860], [820, 450]].map(([x, y], i) => (
            <span
              key={`w-${i}`}
              className="pointer-events-none absolute h-2.5 w-2.5 rounded-full"
              style={{
                left: x,
                top: y,
                background: ['#f472b6', '#38bdf8', '#facc15', '#a3e635'][i % 4],
                animation: `bpm-walk ${9 + (i % 4) * 3}s ease-in-out ${i * 0.8}s infinite`,
                opacity: 0.75,
              }}
            />
          ))}

          {/* zones */}
          {zones.map((z) => (
            <ZonePin key={z.id} zone={z} locked={locked(z)} selected={selZone?.id === z.id} onTap={() => select({ kind: 'zone', id: z.id }, zonePos(z))} />
          ))}

          {/* me */}
          {player && (
            <Pin at={me} z={9}>
              <span className="relative grid place-items-center">
                <span className="absolute h-14 w-14 animate-ping rounded-full bg-neon/30" />
                <span className="relative grid h-11 w-11 place-items-center rounded-full bg-black text-2xl shadow-[0_0_18px_#00FF00] ring-[3px] ring-neon">{player.avatar}</span>
              </span>
              <span className="font-title mt-0.5 rounded bg-neon px-1 text-[10px] leading-4 text-black">TU</span>
            </Pin>
          )}
        </div>

        {/* ---- HUD (screen space) ---- */}
        <div className="pointer-events-none absolute left-2 top-2 flex flex-col items-start gap-1">
          <span className="rounded-full bg-black/75 px-3 py-1.5 text-xs font-semibold ring-1 ring-line backdrop-blur">📍 {hereZone ? hereZone.name : 'La intrare'}</span>
          <span className="rounded-full bg-black/60 px-3 py-1 text-[11px] text-white/70 ring-1 ring-line backdrop-blur">
            {night ? '🌙' : '☀️'} {clock.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })} · {openQuests.length} quest-uri deschise
          </span>
        </div>

        <div className="absolute right-2 top-2 z-10 flex flex-col gap-2">
          <HudButton label="Apropie" onClick={() => zoomAt(1.35, size.current.w / 2, size.current.h / 2, true)}>
            <Plus className="h-5 w-5" />
          </HudButton>
          <HudButton label="Depărtează" onClick={() => zoomAt(1 / 1.35, size.current.w / 2, size.current.h / 2, true)}>
            <Minus className="h-5 w-5" />
          </HudButton>
          <div className="h-1" />
          <HudButton label="Unde sunt" onClick={() => flyTo(me, Math.max(view.current.s, 1))}>
            <Crosshair className="h-5 w-5" />
          </HudButton>
          <HudButton
            label="Cel mai apropiat quest"
            accent
            onClick={() => (nearest ? select({ kind: 'quest', id: nearest.id }, posOf(nearest)) : setToast('Ai terminat tot ce e deschis. Respect! 👑'))}
          >
            <Navigation className="h-5 w-5" />
          </HudButton>
          <HudButton label="Quest-uri flash" onClick={cycleFlash} badge={flashQuests.length || undefined}>
            <Zap className="h-5 w-5" />
          </HudButton>
          <HudButton
            label="Straturi"
            active={showLayers}
            onClick={() => {
              setShowLayers((v) => !v);
              setSelected(null);
            }}
          >
            <Layers className="h-5 w-5" />
          </HudButton>
        </div>

        {!selected && !showLayers && <Radar me={me} zones={zones} nearest={nearest ? posOf(nearest) : undefined} lockedFn={locked} />}

        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -20, opacity: 0 }}
              className="absolute inset-x-14 top-20 z-20 rounded-2xl bg-black/90 px-4 py-2.5 text-center text-sm font-semibold ring-1 ring-neon/60"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showLayers && (
            <Sheet key="layers" onClose={() => setShowLayers(false)}>
              <h3 className="font-title text-2xl">Straturi pe hartă</h3>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {LAYERS.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => toggleLayer(l.id)}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ring-1 transition ${
                      layers.has(l.id) ? 'bg-neon/15 text-white ring-neon' : 'bg-white/5 text-white/50 ring-line'
                    }`}
                  >
                    <span className="text-lg">{l.emoji}</span>
                    {l.label}
                  </button>
                ))}
              </div>
            </Sheet>
          )}
          {target && selZone && (
            <Sheet key={`zone-${selZone.id}`} onClose={() => setSelected(null)}>
              <ZoneCard zone={selZone} locked={locked(selZone)} quests={quests} minutes={walkMinutes(me, target)} onEnter={enterZone} />
            </Sheet>
          )}
          {target && selQuest && (
            <Sheet key={`quest-${selQuest.id}`} onClose={() => setSelected(null)}>
              <QuestCard quest={selQuest} zone={zoneById.get(selQuest.zone_id)} minutes={walkMinutes(me, target)} />
            </Sheet>
          )}
          {target && selPoi && (
            <Sheet key={`poi-${selected?.kind === 'poi' ? selected.index : ''}`} onClose={() => setSelected(null)}>
              <h3 className="font-title pr-8 text-2xl">
                {LAYERS.find((l) => l.id === selPoi.layer)?.emoji} {selPoi.name}
              </h3>
              {selPoi.info && <p className="mt-1 text-sm text-white/70">{selPoi.info}</p>}
              <p className="mt-2 text-xs text-white/50">🚶 ~{walkMinutes(me, target)} min pe jos</p>
            </Sheet>
          )}
        </AnimatePresence>
      </div>
    </Shell>
  );
}

/** Element pinned to a world point that keeps its on-screen size at any zoom. */
function Pin({ at, children, onTap, z = 5 }: { at: Pt; children: ReactNode; onTap?: () => void; z?: number }) {
  const style = { left: at.x, top: at.y, zIndex: z, transform: 'translate(-50%, -50%) scale(var(--inv, 1))' };
  return onTap ? (
    <button onClick={onTap} className="absolute flex flex-col items-center" style={style}>
      {children}
    </button>
  ) : (
    <div className="pointer-events-none absolute flex flex-col items-center" style={style}>
      {children}
    </div>
  );
}

function ZonePin({ zone, locked, selected, onTap }: { zone: Zone; locked: boolean; selected: boolean; onTap: () => void }) {
  const big = zone.map.size === 'xl' ? 64 : zone.map.size === 'l' ? 54 : 46;
  const done = zone.done_count ?? 0;
  const pct = zone.quest_count ? done / zone.quest_count : 0;
  const complete = zone.quest_count > 0 && done >= zone.quest_count;
  const box = big + 12;
  const r = big / 2 + 4;
  const c = 2 * Math.PI * r;
  return (
    <Pin at={zonePos(zone)} onTap={onTap} z={selected ? 12 : 7}>
      <motion.span animate={{ scale: selected ? 1.15 : 1 }} className="relative grid place-items-center" style={{ width: box, height: box }}>
        <svg className="absolute inset-0 -rotate-90" viewBox={`0 0 ${box} ${box}`}>
          <circle cx={box / 2} cy={box / 2} r={r} fill="none" stroke="#ffffff22" strokeWidth="4" />
          {!locked && (
            <circle cx={box / 2} cy={box / 2} r={r} fill="none" stroke={complete ? '#FACC15' : zone.color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} />
          )}
        </svg>
        <span
          className="relative grid place-items-center rounded-full"
          style={{
            width: big,
            height: big,
            background: locked ? '#111' : `radial-gradient(circle at 50% 35%, ${zone.color}aa, #000 80%)`,
            boxShadow: locked ? 'none' : `0 0 0 2px ${zone.color}, 0 0 24px ${zone.color}88`,
            fontSize: big * 0.46,
          }}
        >
          <span style={{ filter: locked ? 'grayscale(1) brightness(.45)' : 'none' }}>{zone.emoji}</span>
          {locked && <Lock className="absolute h-6 w-6 text-white" />}
        </span>
        {complete && <span className="absolute -top-3 text-xl">👑</span>}
      </motion.span>
      <span className="font-title mt-0.5 whitespace-nowrap rounded-md bg-black/70 px-1.5 text-[13px] leading-5" style={{ color: zone.order === 0 ? zone.color : '#fff' }}>
        {zone.name}
      </span>
      {locked && <span className="mt-0.5 rounded bg-black/80 px-1 text-[10px] font-bold uppercase text-white/70">Nivel {zone.unlock_level}</span>}
    </Pin>
  );
}

function HudButton({ children, onClick, label, accent, active, badge }: { children: ReactNode; onClick: () => void; label: string; accent?: boolean; active?: boolean; badge?: number }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      onPointerDown={(e) => e.stopPropagation()}
      className={`relative grid h-11 w-11 place-items-center rounded-full ring-1 backdrop-blur active:scale-90 ${
        accent ? 'bg-neon text-black shadow-[0_0_16px_#00FF0088] ring-neon' : active ? 'bg-white text-black ring-white' : 'bg-black/75 text-white ring-line'
      }`}
    >
      {children}
      {badge ? <span className="font-title absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-neon px-1 text-[11px] text-black">{badge}</span> : null}
    </button>
  );
}

function Radar({ me, zones, nearest, lockedFn }: { me: Pt; zones: Zone[]; nearest?: Pt; lockedFn: (z?: Zone) => boolean }) {
  const R = 46;
  const toRadar = (p: Pt) => {
    let dx = (p.x - me.x) / RADAR_RANGE;
    let dy = (p.y - me.y) / RADAR_RANGE;
    const d = Math.hypot(dx, dy);
    if (d > 0.92) {
      dx = (dx / d) * 0.92;
      dy = (dy / d) * 0.92;
    }
    return { x: R + dx * R, y: R + dy * R };
  };
  const arrow = nearest ? (Math.atan2(nearest.y - me.y, nearest.x - me.x) * 180) / Math.PI + 90 : null;
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 h-[92px] w-[92px] overflow-hidden rounded-full bg-black/80 ring-2 ring-neon/60 backdrop-blur">
      <style>{`@keyframes bpm-sweep { to { transform: rotate(360deg) } }`}</style>
      <div className="absolute inset-0 rounded-full" style={{ background: 'conic-gradient(from 0deg, #00FF0055, transparent 25%)', animation: 'bpm-sweep 3s linear infinite' }} />
      <div className="absolute inset-[23px] rounded-full ring-1 ring-neon/25" />
      {zones.map((z) => {
        const p = toRadar(zonePos(z));
        return <span key={z.id} className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: p.x, top: p.y, background: lockedFn(z) ? '#555' : z.color }} />;
      })}
      {arrow !== null && (
        <span className="absolute left-1/2 top-1/2 h-0 w-0" style={{ transform: `rotate(${arrow}deg)` }}>
          <span className="absolute -left-[6px] -top-[40px] h-0 w-0 border-x-[6px] border-b-[11px] border-x-transparent border-b-neon" />
        </span>
      )}
      <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white ring-2 ring-neon" />
    </div>
  );
}

function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <motion.div
      initial={{ y: '110%' }}
      animate={{ y: 0 }}
      exit={{ y: '110%' }}
      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
      className="absolute inset-x-2 bottom-2 z-30 max-h-[62%] overflow-y-auto rounded-[22px] bg-[#0b0e12]/95 p-4 ring-1 ring-line backdrop-blur-md"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <button aria-label="Închide" onClick={onClose} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/10">
        <X className="h-4 w-4" />
      </button>
      {children}
    </motion.div>
  );
}

function ZoneCard({ zone, locked, quests, minutes, onEnter }: { zone: Zone; locked: boolean; quests: Quest[]; minutes: number; onEnter: (z: Zone) => void }) {
  const list = quests.filter((q) => q.zone_id === zone.id && (!q.flash || isActiveFlash(q)));
  return (
    <div>
      <div className="flex items-center gap-3 pr-8">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-2xl" style={{ background: `${zone.color}33`, boxShadow: `0 0 0 2px ${zone.color}` }}>
          {zone.emoji}
        </span>
        <div className="min-w-0">
          <h3 className="font-title truncate text-2xl leading-none">{zone.name}</h3>
          <p className="mt-1 truncate text-xs text-white/60">{zone.tagline}</p>
        </div>
      </div>
      <p className="mt-2 text-xs text-white/50">
        🚶 ~{minutes} min pe jos · {zone.done_count ?? 0}/{zone.quest_count} quest-uri{zone.sponsor ? ` · ${zone.sponsor}` : ''}
      </p>
      {locked ? (
        <p className="mt-3 rounded-xl bg-white/5 p-3 text-sm text-white/70">🔒 Se deblochează la nivelul {zone.unlock_level}. Fă quest-uri în zonele deschise ca să urci.</p>
      ) : (
        <>
          <ul className="mt-3 space-y-1.5">
            {list.slice(0, 4).map((q) => (
              <li key={q.id}>
                <button onClick={() => navigate(`/quest/${q.id}`)} className="flex w-full items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-left">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: q.done ? '#555' : RARITY[q.rarity].color }} />
                  <span className={`flex-1 truncate text-sm ${q.done ? 'text-white/40 line-through' : ''}`}>{q.title}</span>
                  <span className="font-title text-xs text-neon">+{q.xp}</span>
                </button>
              </li>
            ))}
          </ul>
          <button onClick={() => onEnter(zone)} className="font-title mt-3 w-full rounded-full bg-neon py-3 text-lg text-black shadow-[0_0_24px_#00FF0066]">
            Intră în zonă
          </button>
        </>
      )}
    </div>
  );
}

function QuestCard({ quest, zone, minutes }: { quest: Quest; zone?: Zone; minutes: number }) {
  const flash = isActiveFlash(quest);
  const left = useCountdown(flash ? quest.ends_at : undefined);
  return (
    <div>
      <div className="flex items-center gap-2 pr-8">
        <span className="rounded-full px-2 py-0.5 text-[10px] font-black uppercase text-black" style={{ background: flash ? '#00FF00' : RARITY[quest.rarity].color }}>
          {flash ? '⚡ Flash' : RARITY[quest.rarity].label}
        </span>
        {left && <span className="font-title text-sm text-neon">{left}</span>}
        <span className="truncate text-xs text-white/50">{zone?.name}</span>
      </div>
      <h3 className="font-title mt-2 text-2xl leading-tight">{quest.title}</h3>
      <p className="mt-1 line-clamp-2 text-sm text-white/70">{quest.description}</p>
      <p className="mt-2 text-xs text-white/50">
        📍 {quest.spot} · 🚶 ~{minutes} min
      </p>
      <div className="mt-3 flex items-center gap-2">
        <span className="font-title rounded-full bg-white/10 px-3 py-1 text-sm text-neon">+{quest.xp} XP</span>
        <span className="font-title rounded-full bg-white/10 px-3 py-1 text-sm">
          +{quest.shells} {SHELL}
        </span>
      </div>
      {quest.done ? (
        <p className="mt-3 rounded-xl bg-white/5 p-3 text-center text-sm text-white/60">✓ Gata, l-ai făcut deja</p>
      ) : (
        <button onClick={() => navigate(`/quest/${quest.id}`)} className="font-title mt-3 w-full rounded-full bg-neon py-3 text-lg text-black shadow-[0_0_24px_#00FF0066]">
          Pornește quest-ul
        </button>
      )}
    </div>
  );
}
