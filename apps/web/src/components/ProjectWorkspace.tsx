import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Film,
  Layers,
  Play,
  RefreshCw,
} from 'lucide-react';
import {
  generateConcepts,
  generateNextWave,
  getProject,
  getStoredInsight,
  listClips,
  listConcepts,
  patchConcept,
  patchLyrics,
  putClipMetrics,
  renderConcepts,
} from '../lib/api';
import { formatTime } from '../lib/analytics';
import { STUDIO_ASSETS } from '../lib/fixtures';
import type {
  Clip,
  Concept,
  Format,
  LyricLine,
  Metrics,
  Project,
  WaveInsight,
} from '../lib/types';
import { ConceptsPanel } from './ConceptsPanel';
import { GalleryPanel } from './GalleryPanel';
import { PerformancePanel } from './PerformancePanel';
import { WaveformStudio } from './WaveformStudio';

export type StudioTab = 'analysis' | 'concepts' | 'gallery' | 'performance';

interface ProjectWorkspaceProps {
  projectId: string;
  onBack: () => void;
  onOpenDemo: (projectId: string) => void;
  onProjectUpdated: (project: Project) => void;
  onNotify: (message: string) => void;
}

export function ProjectWorkspace({
  projectId,
  onBack,
  onOpenDemo,
  onProjectUpdated,
  onNotify,
}: ProjectWorkspaceProps) {
  const [project, setProject] = useState<Project | null>(null);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  const [insight, setInsight] = useState<WaveInsight | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>('analysis');
  const [conceptsWaveFilter, setConceptsWaveFilter] = useState<number | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [proj, cons, clp] = await Promise.all([
        getProject(projectId),
        listConcepts(projectId),
        listClips(projectId, false),
      ]);
      setProject(proj);
      setConcepts(cons);
      setClips(clp);
      setInsight(getStoredInsight(projectId));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Nu am putut încărca proiectul. Verifică conexiunea cu API-ul.',
      );
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    setActiveTab('analysis');
    setConceptsWaveFilter('all');
    void loadAll();
  }, [loadAll]);

  const handleSaveLyrics = async (lyrics: LyricLine[]) => {
    const updated = await patchLyrics(projectId, lyrics);
    setProject(updated);
    onProjectUpdated(updated);
    onNotify('Versurile au fost salvate.');
  };

  const handleGenerateConcepts = async (params: {
    n: number;
    formats: Format[];
    hook_ids: string[];
  }) => {
    const created = await generateConcepts(projectId, params);
    const refreshed = await listConcepts(projectId);
    setConcepts(refreshed);
    setConceptsWaveFilter('all');
    onNotify(`Am generat ${created.length} concepte UGC noi.`);
  };

  const handleUpdateConceptOverlay = async (
    conceptId: string,
    overlayText: string[],
  ) => {
    const updated = await patchConcept(conceptId, { overlay_text: overlayText });
    setConcepts((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleRenderSelection = async (conceptIds: string[]) => {
    const queued = await renderConcepts(projectId, conceptIds);
    const refreshed = await listClips(projectId, false);
    setClips(refreshed);
    setActiveTab('gallery');
    onNotify(`${queued.length} clipuri au intrat în coada de randare 9:16.`);
  };

  const handlePollClips = useCallback(async () => {
    try {
      const updated = await listClips(projectId, true);
      setClips(updated);
    } catch {
      // Ignore transient polling error
    }
  }, [projectId]);

  const handleSaveMetrics = async (
    clipId: string,
    metrics: Omit<Metrics, 'updated_at'>,
  ) => {
    const updated = await putClipMetrics(clipId, metrics);
    setClips((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    onNotify('Metricile au fost actualizate.');
  };

  const handleGenerateNextWave = async () => {
    const res = await generateNextWave(projectId, 4);
    const refreshedConcepts = await listConcepts(projectId);
    setInsight(res.insight);
    setConcepts(refreshedConcepts);
    onNotify(`Valul următor generat: ${res.concepts.length} concepte noi pe tiparul câștigător.`);
  };

  const handleJumpToWave2 = () => {
    const maxWave = concepts.length
      ? Math.max(...concepts.map((c) => c.wave))
      : 2;
    setConceptsWaveFilter(maxWave);
    setActiveTab('concepts');
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1280px] space-y-6 pb-16">
        <div className="h-44 animate-pulse rounded-[28px] border border-white/[0.08] bg-white/[0.03]" />
        <div className="h-14 w-96 max-w-full animate-pulse rounded-2xl bg-white/[0.03]" />
        <div className="h-96 animate-pulse rounded-[28px] border border-white/[0.08] bg-white/[0.03]" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="glass-surface rounded-3xl p-8 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">
            Nu am putut deschide proiectul
          </h2>
          <p className="text-sm text-slate-400">
            {error || 'Proiectul solicitat nu a fost găsit.'}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onBack}
              className="rounded-full border border-white/[0.12] px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/[0.06]"
            >
              Înapoi la catalog
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-2 rounded-full bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Reîncearcă</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tabs: Array<{
    id: StudioTab;
    label: string;
    count?: number;
    icon: typeof Activity;
  }> = [
    {
      id: 'analysis',
      label: 'Analiză & Hook-uri',
      count: project.analysis?.hooks.length,
      icon: Activity,
    },
    { id: 'concepts', label: 'Concepte', count: concepts.length, icon: Layers },
    { id: 'gallery', label: 'Galerie', count: clips.length, icon: Film },
    { id: 'performance', label: 'Performanță', icon: BarChart3 },
  ];

  const doneClipsCount = clips.filter((c) => c.status === 'done').length;

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-7 pb-16">
      {/* Volumetric Project Header */}
      <header className="glass-surface-elevated relative overflow-hidden rounded-[28px] p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.26),transparent_58%),radial-gradient(ellipse_at_bottom_left,rgba(59,130,246,0.14),transparent_55%)]" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-5 min-w-0">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/[0.12] bg-white/[0.04] sm:h-24 sm:w-24">
              <img
                src={project.photos[0] || STUDIO_ASSETS.artistPortrait}
                alt={`${project.artist} – ${project.title}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Catalog proiecte</span>
              </button>

              <h1 className="truncate font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
                {project.artist} — {project.title}
              </h1>

              {project.analysis && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300 sm:text-sm">
                  <span className="font-mono-tabular font-semibold text-violet-300">
                    {project.analysis.bpm} BPM
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="font-mono-tabular">
                    {formatTime(project.analysis.duration)}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="capitalize">
                    {project.analysis.mood.join(' · ')}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenDemo(project.id)}
              disabled={doneClipsCount === 0}
              className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-purple-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_32px_-8px_rgba(168,85,247,0.8)] transition-all hover:brightness-110 disabled:opacity-45 whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              <span>Mod demo</span>
            </button>
          </div>
        </div>
      </header>

      {/* Studio Segmented Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Secțiuni proiect"
        className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5 backdrop-blur-xl"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`relative inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_8px_24px_-6px_rgba(139,92,246,0.75)]'
                  : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`font-mono-tabular text-xs ${
                    active ? 'text-white/90' : 'text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content with Smooth Transitions */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          {activeTab === 'analysis' && (
            <WaveformStudio
              project={project}
              onSaveLyrics={handleSaveLyrics}
            />
          )}

          {activeTab === 'concepts' && (
            <ConceptsPanel
              hooks={project.analysis?.hooks ?? []}
              concepts={concepts}
              insight={insight}
              initialWaveFilter={conceptsWaveFilter}
              onGenerateConcepts={handleGenerateConcepts}
              onUpdateConceptOverlay={handleUpdateConceptOverlay}
              onRenderSelection={handleRenderSelection}
            />
          )}

          {activeTab === 'gallery' && (
            <GalleryPanel
              project={project}
              clips={clips}
              concepts={concepts}
              onPollClips={handlePollClips}
              onOpenDemo={() => onOpenDemo(project.id)}
              onGoToConcepts={() => setActiveTab('concepts')}
            />
          )}

          {activeTab === 'performance' && (
            <PerformancePanel
              hooks={project.analysis?.hooks ?? []}
              concepts={concepts}
              clips={clips}
              insight={insight}
              onSaveMetrics={handleSaveMetrics}
              onGenerateNextWave={handleGenerateNextWave}
              onJumpToWave2={handleJumpToWave2}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
