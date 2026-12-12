// The "quest complete" / "try again" moment, shared by quest mode and /claim.
import { useEffect, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Confetti, FlyingRewards } from './Celebration';
import { vibrate } from './game';
import { Nibi } from './Nibi';
import type { CompletionResult } from './types';
import { RewardChips } from './ui';

export function QuestResult({
  result,
  onPrimary,
  primaryLabel,
  onSecondary,
  secondaryLabel,
  extra,
}: {
  result: CompletionResult;
  onPrimary: () => void;
  primaryLabel: string;
  onSecondary?: () => void;
  secondaryLabel?: string;
  extra?: ReactNode;
}) {
  const ok = result.completion.status === 'approved';

  useEffect(() => {
    vibrate(ok ? [40, 60, 40, 60, 120] : [120]);
  }, [ok]);

  return (
    <div className="flex flex-1 flex-col items-center px-6 pb-8 text-center">
      {ok && <Confetti />}
      {ok && <FlyingRewards xp={result.completion.xp} shells={result.completion.shells} />}

      <div className="mt-6">
        <Nibi mood={ok ? 'cheer' : 'sad'} size={128} />
      </div>

      <motion.h2
        className={`font-title mt-4 text-[60px] leading-[0.9] ${ok ? 'neon-text' : 'text-white'}`}
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 14 }}
      >
        {ok ? 'Quest complet!' : 'Mai încearcă'}
      </motion.h2>
      <p className="font-title mt-2 text-2xl text-white/80">{result.quest.title.replace(/^FLASH:\s*/i, '')}</p>

      {result.completion.reason && (
        <motion.div
          className="relative mt-5 max-w-sm rounded-[18px] bg-white px-4 py-3 text-[15px] font-medium leading-snug text-black"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
        >
          <span className="absolute -top-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 bg-white" />
          <span className="relative">{result.completion.reason}</span>
        </motion.div>
      )}

      {ok && (
        <motion.div className="mt-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }}>
          <RewardChips xp={result.completion.xp} shells={result.completion.shells} big />
          <p className="mt-3 text-sm text-white/55">
            Acum ai {result.player.xp} XP · nivel {result.player.level} · locul {result.player.rank_day} azi
          </p>
        </motion.div>
      )}

      {extra && <div className="mt-6 w-full max-w-sm">{extra}</div>}

      <div className="mt-auto flex w-full max-w-sm flex-col gap-3 pt-8">
        <button onClick={onPrimary} className="btn-neon w-full py-4 text-2xl">
          {primaryLabel}
        </button>
        {onSecondary && secondaryLabel && (
          <button onClick={onSecondary} className="btn-dark w-full rounded-full py-3">
            {secondaryLabel}
          </button>
        )}
      </div>
    </div>
  );
}
