import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Check, Loader2, Save, Sparkles, Trophy } from 'lucide-react';
import {
  computeFormatPerformance,
  computeHookPerformance,
  formatCompactNumber,
} from '../lib/analytics';
import { FORMAT_META } from '../lib/types';
import type { Clip, Concept, Hook, Metrics, WaveInsight } from '../lib/types';

interface PerformancePanelProps {
  hooks: Hook[];
  concepts: Concept[];
  clips: Clip[];
  insight: WaveInsight | null;
  onSaveMetrics: (
    clipId: string,
    metrics: Omit<Metrics, 'updated_at'>,
  ) => Promise<void>;
  onGenerateNextWave: () => Promise<void>;
  onJumpToWave2: () => void;
}

interface DraftRow {
  views: string;
  likes: string;
  shares: string;
  comments: string;
  watchPct: string;
}

export function PerformancePanel({
  hooks,
  concepts,
  clips,
  insight,
  onSaveMetrics,
  onGenerateNextWave,
  onJumpToWave2,
}: PerformancePanelProps) {
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [generatingWave, setGeneratingWave] = useState(false);
  const [waveError, setWaveError] = useState<string | null>(null);

  const conceptMap = useMemo(
    () => new Map(concepts.map((c) => [c.id, c])),
    [concepts],
  );

  const doneClips = useMemo(
    () => clips.filter((c) => c.status === 'done'),
    [clips],
  );

  useEffect(() => {
    const initial: Record<string, DraftRow> = {};
    for (const clip of clips) {
      initial[clip.id] = {
        views: String(clip.metrics?.views ?? 0),
        likes: String(clip.metrics?.likes ?? 0),
        shares: String(clip.metrics?.shares ?? 0),
        comments: String(clip.metrics?.comments ?? 0),
        watchPct: String(Math.round((clip.metrics?.avg_watch_pct ?? 0) * 100)),
      };
    }
    setDrafts(initial);
  }, [clips]);

  const formatData = useMemo(
    () => computeFormatPerformance(clips, concepts),
    [clips, concepts],
  );

  const hookData = useMemo(
    () => computeHookPerformance(clips, concepts, hooks),
    [clips, concepts, hooks],
  );

  const winnerConceptIds = useMemo(
    () => new Set((insight?.winners ?? []).map((w) => w.concept_id)),
    [insight],
  );

  const updateDraft = (clipId: string, field: keyof DraftRow, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [clipId]: {
        ...(prev[clipId] ?? {
          views: '0',
          likes: '0',
          shares: '0',
          comments: '0',
          watchPct: '0',
        }),
        [field]: value,
      },
    }));
  };

  const handleSaveRow = async (clipId: string) => {
    const row = drafts[clipId];
    if (!row) return;
    setSavingId(clipId);
    try {
      await onSaveMetrics(clipId, {
        views: Math.max(0, Number(row.views) || 0),
        likes: Math.max(0, Number(row.likes) || 0),
        shares: Math.max(0, Number(row.shares) || 0),
        comments: Math.max(0, Number(row.comments) || 0),
        avg_watch_pct: Math.min(1, Math.max(0, (Number(row.watchPct) || 0) / 100)),
      });
      setSavedId(clipId);
      window.setTimeout(() => {
        setSavedId((curr) => (curr === clipId ? null : curr));
      }, 1800);
    } finally {
      setSavingId(null);
    }
  };

  const handleNextWave = async () => {
    setWaveError(null);
    setGeneratingWave(true);
    try {
      await onGenerateNextWave();
    } catch (err) {
      setWaveError(
        err instanceof Error
          ? err.message
          : 'Nu am putut genera valul următor. Verifică metricile.',
      );
    } finally {
      setGeneratingWave(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Action Header */}
      <div className="glass-surface-elevated flex flex-wrap items-center justify-between gap-4 rounded-[26px] p-6 sm:p-7">
        <div>
          <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
            Performanță &amp; Bucla de învățare
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Introdu rezultatele reale de pe TikTok, descoperă combinația câștigătoare și
            generează automat Valul 2.
          </p>
        </div>

        <button
          type="button"
          onClick={handleNextWave}
          disabled={generatingWave || doneClips.length === 0}
          className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-purple-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_14px_34px_-10px_rgba(168,85,247,0.85)] transition-all hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
        >
          {generatingWave ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Analizăm câștigătorii...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Generează valul următor</span>
            </>
          )}
        </button>
      </div>

      {waveError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-5 py-3.5 text-sm text-rose-100"
        >
          {waveError}
        </div>
      )}

      {/* Volumetric Wave Insight Hero Card */}
      {insight && (
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="volumetric-violet-card relative overflow-hidden rounded-[28px] p-7 sm:p-9 text-white"
        >
          <div className="relative space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-white/95">
                <Trophy className="h-5 w-5 text-amber-200" />
                <span>Concluzie buclă de învățare · Val 2 generat</span>
              </div>

              <button
                type="button"
                onClick={onJumpToWave2}
                className="inline-flex items-center gap-2 rounded-full bg-black/30 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/45 whitespace-nowrap"
              >
                <span>Vezi conceptele Val 2</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <p className="max-w-3xl font-display text-xl font-semibold leading-snug sm:text-2xl [text-wrap:balance]">
              {insight.summary}
            </p>

            <div className="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-2xl bg-black/25 p-4 backdrop-blur-md">
                <div className="text-xs text-white/75">Cel mai bun format</div>
                <div className="mt-1 font-display text-lg font-bold">
                  {FORMAT_META[insight.best_format].label}
                </div>
              </div>

              <div className="rounded-2xl bg-black/25 p-4 backdrop-blur-md">
                <div className="text-xs text-white/75">Cel mai bun hook</div>
                <div className="mt-1 font-display text-lg font-bold uppercase">
                  {insight.best_hook_id}
                </div>
              </div>

              {insight.winners[0] && (
                <div className="rounded-2xl bg-black/25 p-4 backdrop-blur-md sm:col-span-2 lg:col-span-1">
                  <div className="text-xs text-amber-200 font-medium">
                    🏆 Concept câștigător ({insight.winners[0].concept_id})
                  </div>
                  <div className="mt-1 text-xs leading-relaxed text-white/90">
                    {insight.winners[0].why}
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.section>
      )}

      {/* Recharts Comparison Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Chart 1: Average Views per Format */}
        <section className="glass-surface rounded-[26px] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Views medii per format
              </h3>
              <p className="text-xs text-slate-400">
                Formatul câștigător este evidențiat în gradient violet
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={formatData}
                margin={{ top: 12, right: 12, left: -8, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="bestBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#E879F9" stopOpacity={1} />
                    <stop offset="100%" stopColor="#7C3AED" stopOpacity={0.95} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#94A3B8"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#64748B"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => formatCompactNumber(Number(v))}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={{
                    backgroundColor: '#12121D',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '14px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [
                    `${Number(value).toLocaleString('ro-RO')} views`,
                    'Medie',
                  ]}
                />
                <Bar dataKey="avgViews" radius={[10, 10, 4, 4]} maxBarSize={52}>
                  {formatData.map((entry) => (
                    <Cell
                      key={entry.format}
                      fill={
                        entry.isBest
                          ? 'url(#bestBarGrad)'
                          : 'rgba(148, 163, 184, 0.25)'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Chart 2: Average Views per Hook */}
        <section className="glass-surface rounded-[26px] p-6 space-y-4">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              Views medii per hook
            </h3>
            <p className="text-xs text-slate-400">
              Identifică secțiunea piesei cu cea mai bună retenție organică
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={hookData}
                margin={{ top: 12, right: 12, left: -8, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="bestHookGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#A78BFA" stopOpacity={1} />
                    <stop offset="100%" stopColor="#4F46E5" stopOpacity={0.95} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#94A3B8"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#64748B"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => formatCompactNumber(Number(v))}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={{
                    backgroundColor: '#12121D',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '14px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [
                    `${Number(value).toLocaleString('ro-RO')} views`,
                    'Medie',
                  ]}
                />
                <Bar dataKey="avgViews" radius={[10, 10, 4, 4]} maxBarSize={56}>
                  {hookData.map((entry) => (
                    <Cell
                      key={entry.hookId}
                      fill={
                        entry.isBest
                          ? 'url(#bestHookGrad)'
                          : 'rgba(148, 163, 184, 0.25)'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Metrics Input Table */}
      <section className="glass-surface overflow-hidden rounded-[26px]">
        <div className="border-b border-white/[0.07] px-6 py-5">
          <h3 className="font-display text-lg font-bold text-white">
            Metrici per clip publicat
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Actualizează cifrele din TikTok Studio — graficele se recalculează imediat.
          </p>
        </div>

        {doneClips.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-400">
            Randează cel puțin un clip în tab-ul Galerie pentru a introduce metrici.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.07] text-xs font-medium text-slate-400">
                  <th className="px-6 py-3.5">Clip &amp; Format</th>
                  <th className="px-3 py-3.5 text-right">Views</th>
                  <th className="px-3 py-3.5 text-right">Likes</th>
                  <th className="px-3 py-3.5 text-right">Shares</th>
                  <th className="px-3 py-3.5 text-right">Comments</th>
                  <th className="px-3 py-3.5 text-right">Watch %</th>
                  <th className="px-6 py-3.5 text-right">Acțiune</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {doneClips.map((clip) => {
                  const concept = conceptMap.get(clip.concept_id);
                  const row = drafts[clip.id] ?? {
                    views: '0',
                    likes: '0',
                    shares: '0',
                    comments: '0',
                    watchPct: '0',
                  };
                  const isWinner = concept ? winnerConceptIds.has(concept.id) : false;

                  return (
                    <tr
                      key={clip.id}
                      className={`transition-colors hover:bg-white/[0.03] ${
                        isWinner ? 'bg-amber-500/[0.06]' : ''
                      }`}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 font-medium text-white">
                          {isWinner && (
                            <span title="Concept câștigător" aria-label="Câștigător">
                              🏆
                            </span>
                          )}
                          <span>
                            {concept ? FORMAT_META[concept.format].shortLabel : clip.id}
                          </span>
                          <span className="text-xs text-slate-500">·</span>
                          <span className="font-mono-tabular text-xs text-violet-300 uppercase">
                            {concept?.hook_id ?? 'h1'}
                          </span>
                        </div>
                        <div className="mt-0.5 max-w-[240px] truncate text-xs text-slate-400">
                          {concept?.overlay_text[0] || concept?.caption || clip.id}
                        </div>
                      </td>

                      {(['views', 'likes', 'shares', 'comments', 'watchPct'] as const).map(
                        (field) => (
                          <td key={field} className="px-3 py-4 text-right">
                            <input
                              type="number"
                              min={0}
                              max={field === 'watchPct' ? 100 : undefined}
                              aria-label={`${field} pentru ${clip.id}`}
                              value={row[field]}
                              onChange={(e) =>
                                updateDraft(clip.id, field, e.target.value)
                              }
                              className="w-24 rounded-xl border border-white/[0.1] bg-black/35 px-3 py-2 text-right font-mono-tabular text-xs text-white transition-colors focus:border-violet-400/70 focus:outline-none"
                            />
                          </td>
                        ),
                      )}

                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => void handleSaveRow(clip.id)}
                          disabled={savingId === clip.id}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                            savedId === clip.id
                              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                              : 'bg-white/[0.08] text-white hover:bg-violet-600'
                          }`}
                        >
                          {savedId === clip.id ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Salvat</span>
                            </>
                          ) : (
                            <>
                              <Save className="h-3.5 w-3.5" />
                              <span>Salvează</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
