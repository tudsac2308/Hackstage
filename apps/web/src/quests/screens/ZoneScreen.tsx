import { motion } from 'motion/react';
import { Check, ChevronLeft, Lock, MapPin, Zap } from 'lucide-react';
import { isActiveFlash, useGame } from '../game';
import { back, navigate } from '../router';
import { levelProgress, RARITY, RarityPill, RewardChips, Shell, Spinner, VERIFY } from '../ui';
import type { Quest, Rarity } from '../types';

const RANK: Record<Rarity, number> = { legendary: 0, epic: 1, rare: 2, common: 3 };

export function ZoneScreen({ id }: { id: string }) {
  const { zones, quests, ready, player } = useGame();
  const zone = zones.find((z) => z.id === id);
  const list = quests
    .filter((q) => q.zone_id === id && (!q.flash || isActiveFlash(q)))
    .sort(
      (a, b) =>
        Number(!!b.flash) - Number(!!a.flash) ||
        Number(!!a.done) - Number(!!b.done) ||
        RANK[a.rarity] - RANK[b.rarity],
    );

  if (!zone) {
    return (
      <Shell>
        <div className="grid flex-1 place-items-center text-white/60">{ready ? 'Zona nu există.' : <Spinner />}</div>
      </Shell>
    );
  }

  const level = player ? levelProgress(player.xp).level : 1;
  const locked = level < zone.unlock_level;
  const done = list.filter((q) => q.done && !q.flash).length;
  const total = list.filter((q) => !q.flash).length;

  return (
    <Shell>
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-72"
        style={{ background: `linear-gradient(180deg, ${zone.color}40 0%, transparent 100%)` }}
      />
      <header className="relative flex items-center gap-3 px-4 pt-1">
        <button onClick={() => back(`/home?zone=${zone.id}`)} className="grid h-10 w-10 place-items-center rounded-full bg-black/60 ring-1 ring-line" aria-label="Înapoi">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <span className="text-4xl">{zone.emoji}</span>
        <div className="min-w-0 flex-1">
          <h1 className="font-title text-[clamp(30px,9vw,40px)] leading-none">{zone.name}</h1>
          <p className="truncate text-sm text-white/60">
            {done}/{total} quests făcute{zone.sponsor ? ` · cu ${zone.sponsor}` : ''}
          </p>
        </div>
      </header>

      <div className="relative mt-4 flex flex-col gap-4 px-4 pb-6">
        {locked ? (
          <div className="flex flex-col items-center rounded-[22px] border border-line bg-coal px-6 py-10 text-center">
            <Lock className="h-10 w-10" />
            <p className="font-title mt-3 text-3xl">Se deschide la nivelul {zone.unlock_level}</p>
            <p className="mt-2 text-sm text-white/55">Fă quests în zonele deschise ca să urci de nivel.</p>
          </div>
        ) : (
          list.map((q, i) => <QuestCard key={q.id} quest={q} index={i} />)
        )}
        {!locked && !list.length && <p className="py-16 text-center text-white/50">Niciun quest aici încă. Revino curând!</p>}
      </div>
    </Shell>
  );
}

export function QuestCard({ quest, index = 0 }: { quest: Quest; index?: number }) {
  const r = RARITY[quest.rarity];
  const v = VERIFY[quest.verification];
  const Icon = v.icon;
  const left = quest.max_completions ? Math.max(0, quest.max_completions - quest.completions) : null;
  return (
    <motion.button
      layoutId={`quest-${quest.id}`}
      onClick={() => navigate(`/quest/${quest.id}`)}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: quest.done ? 0.55 : 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      whileTap={{ scale: 0.97 }}
      className={`relative overflow-hidden rounded-[22px] bg-[#0a0a0a] p-4 text-left ${
        quest.rarity === 'legendary' && !quest.done ? 'legendary-glow shimmer' : ''
      }`}
      style={{ boxShadow: quest.rarity === 'legendary' && !quest.done ? undefined : `inset 0 0 0 2px ${r.color}${quest.done ? '55' : 'cc'}` }}
    >
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full blur-2xl"
        style={{ background: `${r.color}30` }}
      />
      <div className="relative flex items-center gap-2">
        {quest.flash ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-neon px-2.5 py-0.5 text-[11px] font-bold uppercase text-black">
            <Zap className="h-3 w-3 fill-black" /> Flash
          </span>
        ) : (
          <RarityPill rarity={quest.rarity} />
        )}
        <span className="inline-flex items-center gap-1 text-xs text-white/55">
          <Icon className="h-3.5 w-3.5" /> {v.label}
        </span>
        {quest.done && (
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-neon/15 px-2 py-0.5 text-[11px] font-bold uppercase text-neon">
            <Check className="h-3.5 w-3.5" /> Făcut
          </span>
        )}
      </div>
      <h3 className="font-title relative mt-3 text-[30px] leading-[0.95]">{quest.title.replace(/^FLASH:\s*/i, '')}</h3>
      <p className="relative mt-1.5 flex items-center gap-1 text-sm text-white/60">
        <MapPin className="h-3.5 w-3.5" /> {quest.spot}
        {quest.sponsor ? ` · ${quest.sponsor}` : ''}
      </p>
      <div className="relative mt-4 flex items-center justify-between gap-2">
        <RewardChips xp={quest.xp} shells={quest.shells} />
        <span className="text-right text-[11px] leading-tight text-white/45">
          {left !== null ? (
            <>
              mai sunt <b className="text-white">{left}</b> locuri
            </>
          ) : (
            <>{quest.completions.toLocaleString('ro-RO')} l-au făcut</>
          )}
        </span>
      </div>
    </motion.button>
  );
}
