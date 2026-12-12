import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CheckSquare,
  Clapperboard,
  Loader2,
  Sparkles,
  Square,
  Trophy,
} from 'lucide-react';
import type { Concept, Format, Hook, WaveInsight } from '../lib/types';
import { ALL_FORMATS, FORMAT_META } from '../lib/types';

interface ConceptsPanelProps {
  hooks: Hook[];
  concepts: Concept[];
  insight: WaveInsight | null;
  initialWaveFilter?: number | 'all';
  onGenerateConcepts: (params: {
    n: number;
    formats: Format[];
    hook_ids: string[];
  }) => Promise<void>;
  onUpdateConceptOverlay: (conceptId: string, overlayText: string[]) => Promise<void>;
  onRenderSelection: (conceptIds: string[]) => Promise<void>;
}

const COUNT_OPTIONS = [10, 20, 30] as const;

export function ConceptsPanel({
  hooks,
  concepts,
  insight,
  initialWaveFilter = 'all',
  onGenerateConcepts,
  onUpdateConceptOverlay,
  onRenderSelection,
}: ConceptsPanelProps) {
  const [count, setCount] = useState<number>(10);
  const [selectedFormats, setSelectedFormats] = useState<Format[]>([...ALL_FORMATS]);
  const [selectedHooks, setSelectedHooks] = useState<string[]>(() =>
    hooks.map((h) => h.id),
  );
  const [selectedConceptIds, setSelectedConceptIds] = useState<string[]>([]);
  const [waveFilter, setWaveFilter] = useState<number | 'all'>(initialWaveFilter);
  const [generating, setGenerating] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [draftOverlays, setDraftOverlays] = useState<Record<string, string>>({});
  const [savedOverlayId, setSavedOverlayId] = useState<string | null>(null);

  useEffect(() => {
    setWaveFilter(initialWaveFilter);
  }, [initialWaveFilter]);

  useEffect(() => {
    setSelectedHooks(hooks.map((h) => h.id));
  }, [hooks]);

  const waves = useMemo(() => {
    const set = new Set(concepts.map((c) => c.wave));
    return Array.from(set).sort((a, b) => a - b);
  }, [concepts]);

  const winnerIds = useMemo(
    () => new Set((insight?.winners ?? []).map((w) => w.concept_id)),
    [insight],
  );

  const visibleConcepts = useMemo(() => {
    if (waveFilter === 'all') return concepts;
    return concepts.filter((c) => c.wave === waveFilter);
  }, [concepts, waveFilter]);

  const hookMap = useMemo(() => new Map(hooks.map((h) => [h.id, h])), [hooks]);

  const toggleFormat = (fmt: Format) => {
    setSelectedFormats((prev) =>
      prev.includes(fmt)
        ? prev.length > 1
          ? prev.filter((f) => f !== fmt)
          : prev
        : [...prev, fmt],
    );
  };

  const toggleHook = (hookId: string) => {
    setSelectedHooks((prev) =>
      prev.includes(hookId)
        ? prev.length > 1
          ? prev.filter((id) => id !== hookId)
          : prev
        : [...prev, hookId],
    );
  };

  const toggleSelectConcept = (id: string) => {
    setSelectedConceptIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectAllVisible = () => {
    const visibleIds = visibleConcepts.map((c) => c.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedConceptIds.includes(id));
    if (allSelected) {
      setSelectedConceptIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedConceptIds(Array.from(new Set([...selectedConceptIds, ...visibleIds])));
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await onGenerateConcepts({
        n: count,
        formats: selectedFormats,
        hook_ids: selectedHooks,
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleRender = async () => {
    if (selectedConceptIds.length === 0) return;
    setRendering(true);
    try {
      await onRenderSelection(selectedConceptIds);
      setSelectedConceptIds([]);
    } finally {
      setRendering(false);
    }
  };

  const commitOverlayEdit = async (concept: Concept) => {
    const raw = draftOverlays[concept.id];
    if (raw === undefined) return;
    const nextLines = raw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const currentStr = concept.overlay_text.join('\n').trim();
    if (nextLines.join('\n') === currentStr) return;

    await onUpdateConceptOverlay(concept.id, nextLines);
    setSavedOverlayId(concept.id);
    window.setTimeout(() => {
      setSavedOverlayId((curr) => (curr === concept.id ? null : curr));
    }, 1800);
  };

  return (
    <div className="space-y-8">
      {/* Generator Control Deck */}
      <section className="glass-surface-elevated rounded-[28px] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
              Generator de concepte UGC
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Alege volumul, formatele și hook-urile. Fiecare text overlay poate fi editat
              direct înainte de randare.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-purple-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_32px_-8px_rgba(168,85,247,0.8)] transition-all hover:brightness-110 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Se generează...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Generează concepte ({count})</span>
              </>
            )}
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 pt-2 border-t border-white/[0.07]">
          {/* Count Selector */}
          <div className="space-y-2.5 lg:col-span-3">
            <div className="text-xs font-medium text-slate-400">Număr de concepte</div>
            <div
              role="group"
              aria-label="Număr de concepte"
              className="grid grid-cols-3 gap-1.5 rounded-2xl bg-white/[0.04] p-1 border border-white/[0.08]"
            >
              {COUNT_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCount(option)}
                  className={`rounded-xl py-2.5 font-mono-tabular text-sm font-semibold transition-all ${
                    count === option
                      ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          {/* Formats Checkboxes */}
          <div className="space-y-2.5 lg:col-span-5">
            <div className="text-xs font-medium text-slate-400">Formate UGC</div>
            <div className="flex flex-wrap gap-2">
              {ALL_FORMATS.map((fmt) => {
                const active = selectedFormats.includes(fmt);
                return (
                  <button
                    key={fmt}
                    type="button"
                    role="checkbox"
                    aria-checked={active}
                    onClick={() => toggleFormat(fmt)}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-all whitespace-nowrap ${
                      active
                        ? 'bg-violet-500/20 text-white border border-violet-400/45'
                        : 'bg-white/[0.03] text-slate-400 border border-white/[0.08] hover:text-slate-200'
                    }`}
                  >
                    {active ? (
                      <CheckSquare className="h-3.5 w-3.5 text-violet-300" />
                    ) : (
                      <Square className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span>{FORMAT_META[fmt].shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hooks Checkboxes */}
          <div className="space-y-2.5 lg:col-span-4">
            <div className="text-xs font-medium text-slate-400">Hook-uri incluse</div>
            <div className="flex flex-wrap gap-2">
              {hooks.map((hook, idx) => {
                const active = selectedHooks.includes(hook.id);
                return (
                  <button
                    key={hook.id}
                    type="button"
                    role="checkbox"
                    aria-checked={active}
                    onClick={() => toggleHook(hook.id)}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-all whitespace-nowrap ${
                      active
                        ? 'bg-fuchsia-500/20 text-white border border-fuchsia-400/45'
                        : 'bg-white/[0.03] text-slate-400 border border-white/[0.08] hover:text-slate-200'
                    }`}
                  >
                    {active ? (
                      <CheckSquare className="h-3.5 w-3.5 text-fuchsia-300" />
                    ) : (
                      <Square className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span className="capitalize">
                      0{idx + 1} · {hook.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Toolbar: Wave Filters + Render Selection CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Filtru valuri"
            className="inline-flex items-center gap-1 rounded-2xl bg-white/[0.04] p-1 border border-white/[0.08]"
          >
            <button
              type="button"
              onClick={() => setWaveFilter('all')}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                waveFilter === 'all'
                  ? 'bg-white/[0.12] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Toate ({concepts.length})
            </button>
            {waves.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWaveFilter(w)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  waveFilter === w
                    ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Val {w}
              </button>
            ))}
          </div>

          {visibleConcepts.length > 0 && (
            <button
              type="button"
              onClick={selectAllVisible}
              className="rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white whitespace-nowrap"
            >
              {visibleConcepts.every((c) => selectedConceptIds.includes(c.id))
                ? 'Deselectează tot'
                : 'Selectează toate'}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleRender}
          disabled={selectedConceptIds.length === 0 || rendering}
          className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-all whitespace-nowrap ${
            selectedConceptIds.length > 0
              ? 'bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white shadow-[0_12px_32px_-8px_rgba(168,85,247,0.85)] hover:brightness-110'
              : 'bg-white/[0.05] text-slate-500 cursor-not-allowed'
          }`}
        >
          {rendering ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Se trimit la randare...</span>
            </>
          ) : (
            <>
              <Clapperboard className="h-4 w-4" />
              <span>
                Randează selecția
                {selectedConceptIds.length > 0 ? ` (${selectedConceptIds.length})` : ''}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Concepts Grid */}
      {generating ? (
        <div className="grid gap-5 md:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-60 animate-pulse rounded-3xl border border-white/[0.08] bg-white/[0.03]"
            />
          ))}
        </div>
      ) : visibleConcepts.length === 0 ? (
        <div className="glass-surface rounded-3xl px-6 py-16 text-center">
          <Sparkles className="mx-auto h-9 w-9 text-violet-400" />
          <h3 className="mt-4 font-display text-lg font-semibold text-white">
            Niciun concept generat încă
          </h3>
          <p className="mt-1.5 text-sm text-slate-400">
            Apasă „Generează concepte” pentru a crea idei UGC personalizate pe hook-urile
            piesei tale.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {visibleConcepts.map((concept) => {
            const isSelected = selectedConceptIds.includes(concept.id);
            const isWinner = winnerIds.has(concept.id);
            const hook = hookMap.get(concept.hook_id);
            const overlayValue =
              draftOverlays[concept.id] ?? concept.overlay_text.join('\n');

            return (
              <motion.article
                key={concept.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`glass-surface relative flex flex-col justify-between rounded-[24px] p-6 transition-all duration-200 ${
                  isSelected
                    ? 'border-violet-400/60 bg-violet-500/[0.08] shadow-[0_18px_48px_-20px_rgba(139,92,246,0.55)]'
                    : isWinner
                      ? 'border-amber-400/45 bg-amber-500/[0.05]'
                      : 'hover:border-white/[0.18]'
                }`}
              >
                <div className="space-y-4">
                  {/* Card Top Metadata & Selection */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span
                        className="font-semibold"
                        style={{ color: FORMAT_META[concept.format].accentHex }}
                      >
                        {FORMAT_META[concept.format].label}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="text-slate-300 capitalize">
                        {hook ? `${hook.id.toUpperCase()} ${hook.label}` : concept.hook_id}
                      </span>
                      {concept.wave >= 2 && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="font-semibold text-fuchsia-300">
                            Val {concept.wave}
                          </span>
                        </>
                      )}
                      {isWinner && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                            <Trophy className="h-3.5 w-3.5" />
                            Câștigător
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      aria-label={`Selectează conceptul ${concept.id} pentru randare`}
                      onClick={() => toggleSelectConcept(concept.id)}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        isSelected
                          ? 'border-violet-400 bg-violet-600 text-white'
                          : 'border-white/[0.12] bg-white/[0.04] text-slate-400 hover:border-violet-400/50 hover:text-white'
                      }`}
                    >
                      {isSelected ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Square className="h-4 w-4 opacity-50" />
                      )}
                    </button>
                  </div>

                  {/* Inline Editable Overlay Text */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor={`overlay-${concept.id}`}
                        className="text-xs font-medium text-slate-400"
                      >
                        Text overlay pe video
                      </label>
                      {savedOverlayId === concept.id && (
                        <span className="text-xs font-medium text-emerald-300">
                          Salvat
                        </span>
                      )}
                    </div>
                    <textarea
                      id={`overlay-${concept.id}`}
                      rows={2}
                      value={overlayValue}
                      placeholder={
                        concept.format === 'lyric_slideshow'
                          ? 'Versurile sincronizate ale hook-ului apar automat pe ecran'
                          : 'Scrie textul afișat pe clip (câte un rând pe linie)...'
                      }
                      onChange={(e) =>
                        setDraftOverlays((prev) => ({
                          ...prev,
                          [concept.id]: e.target.value,
                        }))
                      }
                      onBlur={() => void commitOverlayEdit(concept)}
                      className="w-full resize-none rounded-2xl border border-white/[0.09] bg-black/30 px-4 py-3 font-display text-base font-semibold text-white placeholder:font-normal placeholder:text-slate-500 transition-colors focus:border-violet-400/60 focus:outline-none"
                    />
                  </div>

                  {/* Caption & Hashtags */}
                  <div className="space-y-1.5">
                    <p className="text-sm text-slate-200">{concept.caption}</p>
                    <p className="text-xs text-violet-300/85">
                      {concept.hashtags.map((h) => `#${h.replace(/^#+/, '')}`).join(' ')}
                    </p>
                  </div>
                </div>

                {/* Rationale Footer */}
                <p className="mt-5 border-t border-white/[0.07] pt-3.5 text-xs leading-relaxed text-slate-400">
                  {concept.rationale}
                </p>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
