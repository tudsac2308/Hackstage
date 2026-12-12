import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatCompactNumber } from '../lib/analytics';
import { getProject, listClips, listConcepts } from '../lib/api';
import { hookAudioEngine } from '../lib/audioEngine';
import { STUDIO_ASSETS } from '../lib/fixtures';
import { FORMAT_META } from '../lib/types';
import type { Clip, Concept, Project } from '../lib/types';
import { ClipVisualPreview } from './ClipVisualPreview';

interface DemoModeViewProps {
  projectId: string;
  onExit: (projectId: string) => void;
}

const CLIP_DEMO_DURATION_MS = 6500;

export function DemoModeView({ projectId, onExit }: DemoModeViewProps) {
  const [project, setProject] = useState<Project | null>(null);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([
      getProject(projectId),
      listConcepts(projectId),
      listClips(projectId, false),
    ])
      .then(([proj, cons, clp]) => {
        if (!alive) return;
        setProject(proj);
        setConcepts(cons);
        setClips(clp.filter((c) => c.status === 'done'));
        setActiveIndex(0);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
      hookAudioEngine.stop();
    };
  }, [projectId]);

  const conceptMap = useMemo(
    () => new Map(concepts.map((c) => [c.id, c])),
    [concepts],
  );

  const currentClip = clips[activeIndex];
  const currentConcept = currentClip
    ? conceptMap.get(currentClip.concept_id)
    : undefined;

  const goNext = useCallback(() => {
    if (clips.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % clips.length);
    setProgress(0);
  }, [clips.length]);

  const goPrev = useCallback(() => {
    if (clips.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + clips.length) % clips.length);
    setProgress(0);
  }, [clips.length]);

  // Auto-advance reel cleanly when playing
  useEffect(() => {
    if (!playing || clips.length === 0) return;
    const stepMs = 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + stepMs / CLIP_DEMO_DURATION_MS;
        if (next >= 1) {
          setActiveIndex((idx) => (idx + 1) % clips.length);
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [playing, clips.length]);

  // Sync audio playback when unmuted
  useEffect(() => {
    if (!playing || !project || !currentClip) {
      hookAudioEngine.stop();
      return;
    }
    const hook =
      project.analysis?.hooks.find((h) => h.id === currentConcept?.hook_id) ??
      project.analysis?.hooks[0];

    hookAudioEngine.playInterval({
      start: hook?.start ?? 0,
      end: (hook?.start ?? 0) + 7,
      bpm: project.analysis?.bpm ?? 104,
      muted,
    });
    return () => hookAudioEngine.stop();
  }, [activeIndex, playing, muted, project, currentClip, currentConcept]);

  // Keyboard shortcuts for projector presentation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExit(projectId);
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, onExit, projectId]);

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050509] text-slate-300">
        Se pregătește prezentarea Mod demo...
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#050509] text-white">
      {/* Volumetric Ambient Prism Backdrop */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src={STUDIO_ASSETS.heroPrism}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover opacity-20 blur-2xl scale-110"
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.22),rgba(5,5,9,0.92)_70%)]" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-6 py-5 sm:px-10">
        <button
          type="button"
          onClick={() => onExit(projectId)}
          className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.06] px-4 py-2 text-sm font-medium text-white backdrop-blur-xl transition-colors hover:bg-white/[0.12] whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Înapoi la studio</span>
        </button>

        <div className="text-center hidden sm:block">
          <div className="font-display text-lg font-bold tracking-tight text-white">
            {project?.artist} — {project?.title}
          </div>
          <div className="text-xs text-slate-400">
            Mod demo · Redare automată clipuri 9:16
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Pornește sunetul' : 'Oprește sunetul'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06] text-white backdrop-blur-xl transition-colors hover:bg-white/[0.14]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pauză prezentare' : 'Continuă prezentarea'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-lg transition-transform hover:scale-105"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>
        </div>
      </header>

      {/* Main Projector Stage */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-6 pb-8">
        {clips.length === 0 || !project || !currentClip ? (
          <div className="glass-surface max-w-md rounded-3xl p-8 text-center">
            <h2 className="font-display text-xl font-bold">
              Niciun clip finalizat pentru Mod demo
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Întoarce-te în studio și randează cel puțin un clip pentru a porni prezentarea
              pe tot ecranul.
            </p>
            <button
              type="button"
              onClick={() => onExit(projectId)}
              className="mt-6 rounded-full bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              Înapoi la studio
            </button>
          </div>
        ) : (
          <div className="mx-auto grid w-full max-w-[1160px] items-center gap-8 lg:grid-cols-12">
            {/* Left Info Column */}
            <div className="hidden lg:flex lg:col-span-4 flex-col space-y-6">
              <div>
                <div className="font-display text-6xl font-light text-white/90 font-mono-tabular">
                  {String(activeIndex + 1).padStart(2, '0')}
                  <span className="text-2xl text-slate-500">
                    /{String(clips.length).padStart(2, '0')}
                  </span>
                </div>
                <div className="mt-3 text-sm font-semibold text-violet-300">
                  {currentConcept
                    ? FORMAT_META[currentConcept.format].label
                    : 'Clip UGC'}
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold leading-snug text-white">
                  {currentConcept?.overlay_text[0] || currentConcept?.caption || project.title}
                </h2>
              </div>

              <div className="glass-surface rounded-2xl p-5 space-y-2">
                <div className="text-xs text-slate-400">Caption pregătit</div>
                <p className="text-sm text-white">{currentConcept?.caption}</p>
                <p className="text-xs text-violet-300">
                  {(currentConcept?.hashtags ?? []).map((h) => `#${h}`).join(' ')}
                </p>
              </div>

              {currentClip.metrics && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="glass-surface rounded-2xl p-4">
                    <div className="text-xs text-slate-400">Views</div>
                    <div className="mt-1 font-display text-2xl font-bold font-mono-tabular">
                      {formatCompactNumber(currentClip.metrics.views)}
                    </div>
                  </div>
                  <div className="glass-surface rounded-2xl p-4">
                    <div className="text-xs text-slate-400">Retenție medie</div>
                    <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-violet-300">
                      {Math.round((currentClip.metrics.avg_watch_pct ?? 0) * 100)}%
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Center 9:16 Vertical Hero Frame */}
            <div className="flex flex-col items-center lg:col-span-4">
              <div className="relative flex items-center gap-4">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Clipul anterior"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06] text-white backdrop-blur-xl transition-colors hover:bg-white/[0.15]"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <div className="relative w-[270px] sm:w-[320px] aspect-[9/16] overflow-hidden rounded-[34px] border border-white/[0.18] bg-black shadow-[0_30px_90px_-15px_rgba(139,92,246,0.65)]">
                  {/* Segmented Auto-Play Progress Bar */}
                  <div className="absolute inset-x-4 top-3 z-30 flex gap-1.5">
                    {clips.map((c, idx) => (
                      <div
                        key={c.id}
                        className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"
                      >
                        <div
                          style={{
                            width:
                              idx < activeIndex
                                ? '100%'
                                : idx === activeIndex
                                  ? `${Math.round(progress * 100)}%`
                                  : '0%',
                          }}
                          className="h-full rounded-full bg-white transition-all duration-100"
                        />
                      </div>
                    ))}
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentClip.id}
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.02 }}
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full w-full"
                    >
                      <ClipVisualPreview
                        clip={currentClip}
                        concept={currentConcept}
                        project={project}
                        playing={playing}
                        progressRatio={progress}
                        large
                      />
                    </motion.div>
                  </AnimatePresence>
                </div>

                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Clipul următor"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06] text-white backdrop-blur-xl transition-colors hover:bg-white/[0.15]"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Right Queue Column */}
            <div className="hidden lg:flex lg:col-span-4 flex-col space-y-3">
              <div className="text-xs font-medium text-slate-400">
                Urmează în redare
              </div>
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {clips.map((clip, idx) => {
                  const concept = conceptMap.get(clip.concept_id);
                  const isCurrent = idx === activeIndex;
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      onClick={() => {
                        setActiveIndex(idx);
                        setProgress(0);
                      }}
                      className={`flex w-full items-center gap-3.5 rounded-2xl p-3 text-left transition-all ${
                        isCurrent
                          ? 'volumetric-violet-card text-white'
                          : 'glass-surface text-slate-300 hover:border-violet-400/40'
                      }`}
                    >
                      <span className="font-mono-tabular text-lg font-light w-7 text-center">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">
                          {concept ? FORMAT_META[concept.format].label : clip.id}
                        </div>
                        <div
                          className={`truncate text-xs ${
                            isCurrent ? 'text-white/85' : 'text-slate-400'
                          }`}
                        >
                          {concept?.overlay_text[0] || concept?.caption}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
