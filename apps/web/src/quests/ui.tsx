// Shared look for the player screens (P1's ops screens can reuse these too).
import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import {
  Camera,
  Clapperboard,
  KeyRound,
  Map as MapIcon,
  QrCode,
  ShoppingBag,
  Swords,
  Trophy,
  User,
  UserCheck,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Link, useLocation } from './router';
import { useGame } from './game';
import type { Quest, Rarity, Verification } from './types';

export const RARITY: Record<Rarity, { label: string; color: string }> = {
  common: { label: 'Common', color: '#A3A3A3' },
  rare: { label: 'Rare', color: '#3B82F6' },
  epic: { label: 'Epic', color: '#A855F7' },
  legendary: { label: 'Legendary', color: '#FACC15' },
};

export const VERIFY: Record<Verification, { label: string; icon: LucideIcon; step: string }> = {
  qr: { label: 'Scanezi QR', icon: QrCode, step: 'Scanează QR-ul de la totem cu camera telefonului' },
  photo: { label: 'Poză verificată de AI', icon: Camera, step: 'Fă o poză, AI-ul o verifică pe loc' },
  code: { label: 'Cod secret', icon: KeyRound, step: 'Introdu codul pe care îl găsești acolo' },
  staff: { label: 'Confirmă staff-ul', icon: UserCheck, step: 'Arată-i staff-ului QR-ul tău' },
  clip: { label: 'Clip TikTok', icon: Clapperboard, step: 'Urcă poze sau un video, primești clipul' },
};

export const SHELL = '🐚';

/** XP needed for each level: level = floor(sqrt(xp/100)) + 1. */
export function levelProgress(xp: number) {
  const level = Math.floor(Math.sqrt(xp / 100)) + 1;
  const from = (level - 1) ** 2 * 100;
  const to = level ** 2 * 100;
  return { level, pct: Math.min(1, (xp - from) / (to - from)), toNext: to - xp };
}

export function useCountdown(endsAt?: string) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [endsAt]);
  if (!endsAt) return null;
  const left = Math.max(0, Date.parse(endsAt) - now);
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function RarityPill({ rarity, className = '' }: { rarity: Rarity; className?: string }) {
  const r = RARITY[rarity];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${className}`}
      style={{ color: r.color, background: `${r.color}1f`, boxShadow: `inset 0 0 0 1px ${r.color}66` }}
    >
      {r.label}
    </span>
  );
}

export function RewardChips({ xp, shells, big = false }: { xp: number; shells: number; big?: boolean }) {
  const size = big ? 'text-2xl px-4 py-2' : 'text-sm px-2.5 py-1';
  return (
    <div className="flex items-center gap-2">
      <span className={`font-title rounded-full bg-neon/12 text-neon ${size}`}>+{xp} XP</span>
      <span className={`font-title rounded-full bg-white/8 text-white ${size}`}>
        +{shells} {SHELL}
      </span>
    </div>
  );
}

/** Top bar: avatar, level ring, XP progress, shells, rank. */
export function Hud() {
  const { player, mode } = useGame();
  if (!player) return null;
  const { level, pct } = levelProgress(player.xp);
  return (
    <div className="pt-safe relative z-20 flex items-center gap-3 px-4 pb-2">
      <Link to="/me" className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-coal text-2xl ring-1 ring-line">
        {player.avatar}
        <span className="font-title absolute -bottom-1 -right-1 grid h-6 min-w-6 place-items-center rounded-full bg-neon px-1 text-sm text-black">
          {level}
        </span>
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold">{player.nickname}</span>
          <span id="hud-xp" className="font-title text-sm text-neon">
            {player.xp} XP
          </span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
          <motion.div
            className="h-full rounded-full bg-neon"
            style={{ width: `${Math.round(pct * 100)}%` }}
            initial={false}
            animate={{ width: `${Math.round(pct * 100)}%` }}
            transition={{ type: 'spring', stiffness: 120, damping: 20 }}
          />
        </div>
      </div>
      <div className="flex flex-col items-end gap-0.5">
        <span id="hud-shells" className="font-title text-lg leading-none">
          {player.shells} {SHELL}
        </span>
        <span className="text-[11px] text-white/55">#{player.rank_day} azi</span>
      </div>
      {mode === 'mock' && (
        <span className="absolute right-4 top-0 rounded-b bg-legendary px-1.5 text-[9px] font-bold uppercase text-black">
          demo
        </span>
      )}
    </div>
  );
}

export function FlashBanner({ quest }: { quest: Quest }) {
  const left = useCountdown(quest.ends_at);
  return (
    <Link
      to={`/quest/${quest.id}`}
      className="shimmer relative mx-4 flex items-center gap-3 overflow-hidden rounded-[18px] bg-neon px-4 py-2.5 text-black shadow-[0_10px_30px_-10px_rgba(0,255,0,.7)]"
    >
      <Zap className="h-6 w-6 shrink-0 fill-black" />
      <div className="min-w-0 flex-1">
        <div className="font-title truncate text-lg leading-none">{quest.title.replace(/^FLASH:\s*/i, '')}</div>
        <div className="text-xs font-semibold opacity-75">
          Quest flash · {quest.xp} XP
          {quest.max_completions ? ` · primii ${quest.max_completions}` : ''}
        </div>
      </div>
      {left && <span className="font-title text-2xl tabular-nums">{left}</span>}
    </Link>
  );
}

const TABS: { to: string; label: string; icon: LucideIcon; match: RegExp }[] = [
  { to: '/home', label: 'Hartă', icon: MapIcon, match: /^\/(home|map|zone)/ },
  { to: '/leaderboard', label: 'Clasament', icon: Trophy, match: /^\/leaderboard/ },
  { to: '/duel', label: 'Duel', icon: Swords, match: /^\/duel/ },
  { to: '/shop', label: 'Shop', icon: ShoppingBag, match: /^\/shop/ },
  { to: '/me', label: 'Eu', icon: User, match: /^\/me/ },
];

export function TabBar() {
  const { path } = useLocation();
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-black/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-md">
        {TABS.map(({ to, label, icon: Icon, match }) => {
          const active = match.test(path);
          return (
            <Link key={to} to={to} className="flex flex-1 flex-col items-center gap-1 pt-2.5 pb-1">
              <Icon className={`h-6 w-6 ${active ? 'text-neon' : 'text-white/45'}`} strokeWidth={active ? 2.5 : 2} />
              <span className={`text-[10px] font-semibold uppercase tracking-wide ${active ? 'text-neon' : 'text-white/45'}`}>
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Page frame with HUD on top and tab bar at the bottom. */
export function Shell({ children, hud = true, fit = false }: { children: ReactNode; hud?: boolean; fit?: boolean }) {
  // fit: exactly one screen tall, no page scroll (the zone carousel).
  return (
    <div className={`mx-auto flex max-w-md flex-col pb-20 ${fit ? 'h-[100dvh] overflow-hidden' : 'min-h-[100dvh]'}`}>
      {hud && <Hud />}
      {children}
      <TabBar />
    </div>
  );
}

export function Spinner({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-[3px] border-neon/25 border-t-neon ${className}`}
      aria-label="Se încarcă"
    />
  );
}
