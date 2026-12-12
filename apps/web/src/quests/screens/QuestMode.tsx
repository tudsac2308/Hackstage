import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, Check, Clapperboard, MapPin, QrCode, X } from 'lucide-react';
import { api, ApiError } from '../api';
import { useGame } from '../game';
import { Nibi } from '../Nibi';
import { Qr, staffUrlFor } from '../Qr';
import { QuestResult } from '../QuestResult';
import { ClipPanel } from '../ClipPanel';
import { back, navigate } from '../router';
import type { CompletionResult, Quest } from '../types';
import { RARITY, RarityPill, RewardChips, SHELL, Spinner, useCountdown, VERIFY } from '../ui';

type Phase = 'intro' | 'task' | 'checking' | 'result';

export function QuestMode({ id }: { id: string }) {
  const { quests, zones, player, mode, applyResult } = useGame();
  const [quest, setQuest] = useState<Quest | null>(() => quests.find((q) => q.id === id) ?? null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const known = quests.find((q) => q.id === id);
    if (known) setQuest((q) => q ?? known);
    else
      api
        .quest(id)
        .then(setQuest)
        .catch(() => setMissing(true));
  }, [id, quests]);

  const zone = zones.find((z) => z.id === quest?.zone_id);
  const color = zone?.color ?? '#00FF00';

  const [phase, setPhase] = useState<Phase>('intro');
  const [line, setLine] = useState(0);
  const [result, setResult] = useState<CompletionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const alreadyDone = !!quest && (quest.done || player?.completed.includes(quest.id)) && phase !== 'result';

  async function run(task: () => Promise<CompletionResult>) {
    setError(null);
    setPhase('checking');
    try {
      const r = await task();
      applyResult(r);
      setResult(r);
      setPhase('result');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Ceva n-a mers. Mai încearcă.');
      setPhase('task');
    }
  }

  // Staff quests: the staff phone confirms; we notice by polling /api/me.
  useEffect(() => {
    if (!quest || quest.verification !== 'staff' || phase !== 'task' || mode !== 'api') return;
    const t = setInterval(async () => {
      try {
        const me = await api.me();
        if (me.completed.includes(quest.id)) {
          const r: CompletionResult = {
            completion: {
              id: 'staff',
              player_id: me.id,
              quest_id: quest.id,
              status: 'approved',
              reason: 'Staff-ul te-a confirmat. Respect!',
              xp: quest.xp,
              shells: quest.shells,
              created_at: new Date().toISOString(),
            },
            quest: { ...quest, done: true },
            player: me,
          };
          applyResult(r);
          setResult(r);
          setPhase('result');
        }
      } catch {
        /* keep polling */
      }
    }, 3000);
    return () => clearInterval(t);
  }, [quest, phase, mode, applyResult]);

  const close = () => back(zone ? `/zone/${zone.id}` : '/home');

  if (missing) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-black px-8 text-center text-white/70">
        <div>
          <p>Quest-ul ăsta nu mai există.</p>
          <button onClick={() => navigate('/home')} className="btn-neon mt-6">
            Înapoi la hartă
          </button>
        </div>
      </div>
    );
  }
  if (!quest) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-black">
        <Spinner />
      </div>
    );
  }

  const guide = quest.guide.length ? quest.guide : [quest.description];
  const r = RARITY[quest.rarity];

  return (
    <motion.div
      layoutId={`quest-${quest.id}`}
      className="fixed inset-0 z-40 overflow-y-auto bg-black"
      style={{ borderRadius: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 30 }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(130% 70% at 50% 0%, ${color}66 0%, ${color}14 45%, #000 75%)` }}
      />
      <div className="stars-bg pointer-events-none absolute inset-0 opacity-60" />

      <div className="relative mx-auto flex min-h-full max-w-md flex-col">
        {/* top bar */}
        <div className="pt-safe flex items-center gap-2 px-4">
          <button onClick={close} className="grid h-10 w-10 place-items-center rounded-full bg-black/50 ring-1 ring-white/15" aria-label="Închide">
            <X className="h-5 w-5" />
          </button>
          <RarityPill rarity={quest.rarity} />
          {quest.flash && <FlashTimer endsAt={quest.ends_at} />}
          {player && (
            <span className="font-title ml-auto rounded-full bg-black/50 px-3 py-1 text-sm ring-1 ring-white/15">
              {player.xp} XP · {player.shells} {SHELL}
            </span>
          )}
        </div>

        {phase === 'result' && result ? (
          <QuestResult
            result={result}
            primaryLabel={result.completion.status === 'approved' ? (zone ? `Înapoi în ${zone.name}` : 'Înapoi la hartă') : 'Mai încearcă'}
            onPrimary={() => {
              if (result.completion.status === 'approved') navigate(zone ? `/zone/${zone.id}` : '/home', { replace: true });
              else {
                setResult(null);
                setPhase('task');
              }
            }}
            secondaryLabel="Harta"
            onSecondary={() => navigate(zone ? `/home?zone=${zone.id}` : '/home', { replace: true })}
            extra={
              quest.verification === 'clip' && result.completion.status === 'approved' ? (
                <ClipPanel initial={result.clip} projectId={result.project_id} />
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="px-5 pt-5">
              <h1 className="font-title text-[46px] leading-[0.9]">{quest.title.replace(/^FLASH:\s*/i, '')}</h1>
              <p className="mt-2 flex items-center gap-1 text-sm text-white/65">
                <MapPin className="h-4 w-4" style={{ color }} /> {zone?.name ?? ''} · {quest.spot}
              </p>
            </div>

            {/* Nibi + speech bubble */}
            <Dialogue
              lines={guide}
              line={line}
              onNext={() => (line < guide.length - 1 ? setLine(line + 1) : setPhase('task'))}
              finished={phase !== 'intro'}
              checking={phase === 'checking'}
              done={!!alreadyDone}
              accent={r.color}
            />

            <AnimatePresence>
              {phase !== 'intro' && (
                <motion.div
                  className="mt-2 flex flex-1 flex-col px-5 pb-8"
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 200, damping: 24 }}
                >
                  {alreadyDone ? (
                    <DoneAlready quest={quest} onBack={close} />
                  ) : (
                    <>
                      <Steps quest={quest} color={color} />
                      {error && <p className="mt-4 rounded-xl bg-red-500/15 px-3 py-2 text-sm text-red-300">{error}</p>}
                      <div className="mt-auto pt-6">
                        <Verify quest={quest} busy={phase === 'checking'} mockMode={mode === 'mock'} playerId={player?.id} run={run} />
                      </div>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {phase === 'intro' && (
              <div className="mt-auto px-5 pb-8">
                <button onClick={() => setPhase('task')} className="btn-dark w-full rounded-full py-3 text-base">
                  Sari peste dialog
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </motion.div>
  );
}

function FlashTimer({ endsAt }: { endsAt?: string }) {
  const left = useCountdown(endsAt);
  if (!left) return null;
  return <span className="font-title rounded-full bg-neon px-2.5 py-0.5 text-sm text-black">⚡ {left}</span>;
}

/** Typewriter speech bubble; tap to finish the line, tap again for the next one. */
function Dialogue({
  lines,
  line,
  onNext,
  finished,
  checking,
  done,
  accent,
}: {
  lines: string[];
  line: number;
  onNext: () => void;
  finished: boolean;
  checking: boolean;
  done: boolean;
  accent: string;
}) {
  const text = checking
    ? 'Stai puțin, verific...'
    : done
      ? 'Pe ăsta l-ai făcut deja. Hai la următorul!'
      : finished
        ? 'Hai, te aștept acolo! Pașii sunt mai jos.'
        : lines[line];
  const [shown, setShown] = useState(0);
  const typing = shown < text.length;

  useEffect(() => {
    setShown(0);
    const t = setInterval(() => setShown((n) => (n >= text.length ? n : n + 1)), 22);
    return () => clearInterval(t);
  }, [text]);

  function tap() {
    if (finished) return;
    if (typing) setShown(text.length);
    else onNext();
  }

  return (
    <button onClick={tap} className="relative mt-4 flex w-full items-end gap-1 px-4 text-left" aria-label="Următoarea replică">
      <Nibi mood={checking ? 'talk' : typing ? 'talk' : 'idle'} size={finished ? 92 : 118} />
      <div className="relative mb-12 min-h-[84px] flex-1 rounded-[20px] rounded-bl-[4px] bg-white px-4 py-3 text-[17px] font-medium leading-snug text-black">
        <span>{text.slice(0, shown)}</span>
        <span className="invisible">{text.slice(shown)}</span>
        {!finished && (
          <div className="mt-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-black/45">
            <span>
              {line + 1}/{lines.length}
            </span>
            {!typing && (
              <motion.span animate={{ x: [0, 4, 0] }} transition={{ repeat: Infinity, duration: 1 }} style={{ color: accent === '#A3A3A3' ? '#000' : accent }}>
                atinge ▸
              </motion.span>
            )}
          </div>
        )}
        {checking && <Spinner className="ml-2 inline-block h-4 w-4 align-middle" />}
      </div>
    </button>
  );
}

function Steps({ quest, color }: { quest: Quest; color: string }) {
  const steps = [
    `Mergi la ${quest.spot}`,
    VERIFY[quest.verification].step,
    `Ia-ți ${quest.xp} XP și ${quest.shells} scoici`,
  ];
  return (
    <div className="rounded-[22px] border border-line bg-black/70 p-4">
      <p className="text-[15px] leading-snug text-white/80">{quest.description}</p>
      <ol className="mt-4 flex flex-col gap-3">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-3">
            <span className="font-title grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg text-black" style={{ background: color }}>
              {i + 1}
            </span>
            <span className="text-[15px] font-medium">{s}</span>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex items-center justify-between">
        <RewardChips xp={quest.xp} shells={quest.shells} />
        {quest.sponsor && <span className="text-xs font-semibold uppercase text-white/45">cu {quest.sponsor}</span>}
      </div>
    </div>
  );
}

function DoneAlready({ quest, onBack }: { quest: Quest; onBack: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center pt-4 text-center">
      <span className="grid h-20 w-20 place-items-center rounded-full bg-neon text-black">
        <Check className="h-10 w-10" strokeWidth={3} />
      </span>
      <p className="font-title mt-4 text-3xl">Făcut</p>
      <p className="mt-1 text-sm text-white/55">
        Ai luat deja {quest.xp} XP și {quest.shells} {SHELL} de aici.
      </p>
      <button onClick={onBack} className="btn-neon mt-auto w-full py-4 text-2xl">
        Alt quest
      </button>
    </div>
  );
}

function Verify({
  quest,
  busy,
  mockMode,
  playerId,
  run,
}: {
  quest: Quest;
  busy: boolean;
  mockMode: boolean;
  playerId?: string;
  run: (task: () => Promise<CompletionResult>) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const demoButton = mockMode && (
    <button
      onClick={() => run(() => api.simulate(quest.id))}
      disabled={busy}
      className="btn-dark mt-3 w-full rounded-full py-3 text-sm"
    >
      Simulează (demo fără server)
    </button>
  );

  if (quest.verification === 'photo') {
    const onFile = (e: ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      setPreview(URL.createObjectURL(f));
      run(() => api.photo(quest.id, f));
    };
    return (
      <div>
        {quest.photo_prompt && (
          <p className="mb-3 rounded-2xl bg-white/5 px-3 py-2 text-sm text-white/70">
            <b className="text-white">AI-ul caută:</b> {quest.photo_prompt}
          </p>
        )}
        {preview && busy && (
          <div className="relative mb-3 overflow-hidden rounded-[22px]">
            <img src={preview} alt="" className="h-48 w-full object-cover" />
            <motion.div
              className="absolute inset-x-0 h-1 bg-neon shadow-[0_0_20px_4px_rgba(0,255,0,.7)]"
              animate={{ top: ['0%', '100%', '0%'] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }}
            />
          </div>
        )}
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
        <button onClick={() => fileRef.current?.click()} disabled={busy} className="btn-neon w-full py-4 text-2xl">
          {busy ? <Spinner className="h-6 w-6 border-black/30 border-t-black" /> : <><Camera className="h-6 w-6" /> Fă poza</>}
        </button>
      </div>
    );
  }

  if (quest.verification === 'code') {
    const submit = (e: FormEvent) => {
      e.preventDefault();
      if (code.trim()) run(() => api.code(quest.id, code.trim()));
    };
    return (
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 12))}
          placeholder="CODUL"
          autoCapitalize="characters"
          autoComplete="off"
          enterKeyHint="send"
          className="font-title w-full rounded-[18px] border border-line bg-coal px-4 py-4 text-center text-4xl tracking-[0.3em] text-white outline-none placeholder:text-white/20 focus:border-neon"
        />
        <button type="submit" disabled={busy || !code.trim()} className="btn-neon w-full py-4 text-2xl">
          {busy ? <Spinner className="h-6 w-6 border-black/30 border-t-black" /> : 'Verifică'}
        </button>
      </form>
    );
  }

  if (quest.verification === 'staff') {
    return (
      <div className="flex flex-col items-center text-center">
        {playerId && <Qr value={staffUrlFor(playerId)} size={190} />}
        <p className="mt-3 text-sm text-white/65">Arată-i acest QR staff-ului. Se bifează singur când te confirmă.</p>
        {!mockMode && (
          <p className="mt-2 inline-flex items-center gap-2 text-xs text-white/45">
            <Spinner className="h-3 w-3 border-2" /> aștept confirmarea
          </p>
        )}
        <div className="w-full">{demoButton}</div>
      </div>
    );
  }

  if (quest.verification === 'clip') {
    const onFiles = (e: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []).slice(0, 6);
      e.target.value = '';
      if (files.length) run(() => api.clip(quest.id, files));
    };
    return (
      <div>
        <input ref={fileRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={onFiles} />
        <button onClick={() => fileRef.current?.click()} disabled={busy} className="btn-neon w-full py-4 text-2xl">
          {busy ? <Spinner className="h-6 w-6 border-black/30 border-t-black" /> : <><Clapperboard className="h-6 w-6" /> Urcă poze sau video</>}
        </button>
        <p className="mt-2 text-center text-xs text-white/50">
          1–6 poze sau video scurte{quest.artist ? `. Clipul iese cu piesa lui ${quest.artist}` : ''}.
        </p>
      </div>
    );
  }

  // qr: the phone's own camera opens /claim?s=&t=, which completes the quest.
  return (
    <div>
      <div className="flex items-center gap-3 rounded-[22px] border border-neon/40 bg-neon/10 p-4">
        <QrCode className="h-10 w-10 shrink-0 text-neon" />
        <p className="text-[15px] leading-snug">
          Deschide <b>camera telefonului</b> și scanează QR-ul de la <b>{quest.spot}</b>. Te aduce direct înapoi aici.
        </p>
      </div>
      {demoButton}
    </div>
  );
}
