import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  Check,
  Copy,
  Download,
  Film,
  Loader2,
  Play,
  Sparkles,
} from 'lucide-react';
import { buildCaptionCopyText } from '../lib/analytics';
import { downloadProjectZip } from '../lib/api';
import { hookAudioEngine } from '../lib/audioEngine';
import { FORMAT_META } from '../lib/types';
import type { Clip, Concept, Project } from '../lib/types';
import { ClipVisualPreview } from './ClipVisualPreview';

interface GalleryPanelProps {
  project: Project;
  clips: Clip[];
  concepts: Concept[];
  onPollClips: () => Promise<void>;
  onOpenDemo: () => void;
  onGoToConcepts: () => void;
}

export function GalleryPanel({
  project,
  clips,
  concepts,
  onPollClips,
  onOpenDemo,
  onGoToConcepts,
}: GalleryPanelProps) {
  const [hoveredClipId, setHoveredClipId] = useState<string | null>(null);
  const [playingClipId, setPlayingClipId] = useState<string | null>(null);
  const [copiedClipId, setCopiedClipId] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);
  const [celebratingIds, setCelebratingIds] = useState<Record<string, boolean>>({});
  const prevStatusRef = useRef<Record<string, Clip['status']>>({});

  const conceptMap = useMemo(
    () => new Map(concepts.map((c) => [c.id, c])),
    [concepts],
  );

  const hasActiveJobs = useMemo(
    () => clips.some((c) => c.status === 'queued' || c.status === 'rendering'),
    [clips],
  );

  const doneCount = useMemo(
    () => clips.filter((c) => c.status === 'done').length,
    [clips],
  );

  // Detect transitions into "done" to trigger celebration animation
  useEffect(() => {
    const newlyDone: string[] = [];
    for (const clip of clips) {
      const prev = prevStatusRef.current[clip.id];
      if (prev && prev !== 'done' && clip.status === 'done') {
        newlyDone.push(clip.id);
      }
      prevStatusRef.current[clip.id] = clip.status;
    }

    if (newlyDone.length > 0) {
      setCelebratingIds((curr) => {
        const next = { ...curr };
        newlyDone.forEach((id) => {
          next[id] = true;
        });
        return next;
      });

      window.setTimeout(() => {
        setCelebratingIds((curr) => {
          const next = { ...curr };
          newlyDone.forEach((id) => {
            delete next[id];
          });
          return next;
        });
      }, 2200);
    }
  }, [clips]);

  // 2-second polling while queued or rendering clips exist
  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = window.setInterval(() => {
      void onPollClips();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [hasActiveJobs, onPollClips]);

  useEffect(() => {
    return () => {
      hookAudioEngine.stop();
    };
  }, []);

  const handleTogglePlay = (clip: Clip) => {
    if (clip.status !== 'done') return;
    if (playingClipId === clip.id) {
      hookAudioEngine.stop();
      setPlayingClipId(null);
      return;
    }
    const concept = conceptMap.get(clip.concept_id);
    const hook =
      project.analysis?.hooks.find((h) => h.id === concept?.hook_id) ??
      project.analysis?.hooks[0];

    setPlayingClipId(clip.id);
    hookAudioEngine.playInterval({
      start: hook?.start ?? 0,
      end: hook?.end ?? 10,
      bpm: project.analysis?.bpm ?? 104,
      onEnded: () => setPlayingClipId(null),
    });
  };

  const handleCopyCaption = async (clip: Clip, concept?: Concept) => {
    const text = concept
      ? buildCaptionCopyText(concept)
      : `${project.artist} – ${project.title} #fyp`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback in non-HTTPS contexts
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
    setCopiedClipId(clip.id);
    window.setTimeout(() => {
      setCopiedClipId((curr) => (curr === clip.id ? null : curr));
    }, 2000);
  };

  const handleDownloadSingle = (clip: Clip, concept?: Concept) => {
    const text = [
      `HookLab Clip ${clip.id} — ${project.artist} – ${project.title}`,
      `Format: ${concept ? FORMAT_META[concept.format].label : 'UGC'}`,
      concept?.overlay_text.length ? `Overlay: ${concept.overlay_text.join(' / ')}` : '',
      `Caption:\n${concept ? buildCaptionCopyText(concept) : ''}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hooklab-${clip.id}-${concept?.format ?? 'clip'}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    setZipError(null);
    setDownloadingZip(true);
    try {
      await downloadProjectZip(project, clips, concepts);
    } catch (err) {
      setZipError(
        err instanceof Error ? err.message : 'Nu am putut descărca arhiva ZIP.',
      );
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Gallery Header */}
      <div className="glass-surface flex flex-wrap items-center justify-between gap-4 rounded-[26px] p-6">
        <div>
          <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
            Galerie clipuri 9:16
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            <span className="font-mono-tabular text-white">{doneCount}</span> din{' '}
            <span className="font-mono-tabular text-white">{clips.length}</span> clipuri gata
            de postat
            {hasActiveJobs ? ' · Actualizare automată la fiecare 2 secunde' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {doneCount > 0 && (
            <button
              type="button"
              onClick={onOpenDemo}
              className="inline-flex items-center gap-2 rounded-full border border-violet-400/35 bg-violet-500/15 px-5 py-2.5 text-sm font-medium text-violet-100 transition-colors hover:bg-violet-500/25 whitespace-nowrap"
            >
              <Play className="h-4 w-4 text-violet-300" />
              <span>Mod demo pe tot ecranul</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={doneCount === 0 || downloadingZip}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-all whitespace-nowrap ${
              doneCount > 0
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_10px_28px_-8px_rgba(168,85,247,0.75)] hover:brightness-110'
                : 'bg-white/[0.06] text-slate-500 cursor-not-allowed'
            }`}
          >
            {downloadingZip ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
            <span>Descarcă tot (ZIP)</span>
          </button>
        </div>
      </div>

      {zipError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-5 py-3.5 text-sm text-rose-100"
        >
          {zipError}
        </div>
      )}

      {clips.length === 0 ? (
        <div className="glass-surface rounded-3xl px-6 py-16 text-center">
          <Film className="mx-auto h-10 w-10 text-violet-400" />
          <h3 className="mt-4 font-display text-lg font-semibold text-white">
            Galeria ta este goală
          </h3>
          <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-400">
            Selectează conceptele preferate din tab-ul Concepte și apasă „Randează selecția”
            pentru a genera primele clipuri 9:16.
          </p>
          <button
            type="button"
            onClick={onGoToConcepts}
            className="mt-6 rounded-full bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
          >
            Mergi la Concepte
          </button>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {clips.map((clip) => {
            const concept = conceptMap.get(clip.concept_id);
            const isDone = clip.status === 'done';
            const isCelebrating = Boolean(celebratingIds[clip.id]);
            const isPlaying =
              isDone && (playingClipId === clip.id || hoveredClipId === clip.id);
            const progressPct = Math.round(clip.progress * 100);

            return (
              <motion.article
                key={clip.id}
                layout
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{
                  opacity: 1,
                  scale: isCelebrating ? [1, 1.03, 1] : 1,
                }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className={`glass-surface group relative flex flex-col overflow-hidden rounded-[26px] transition-all duration-300 ${
                  isCelebrating
                    ? 'border-fuchsia-400 shadow-[0_0_40px_-6px_rgba(217,70,239,0.75)]'
                    : 'hover:border-violet-400/40'
                }`}
              >
                {/* Done Celebration Light Sweep */}
                {isCelebrating && (
                  <div
                    aria-hidden="true"
                    className="animate-done-sweep pointer-events-none absolute inset-y-0 left-0 z-30 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                  />
                )}

                {/* 9:16 Vertical Stage */}
                <div
                  onMouseEnter={() => isDone && setHoveredClipId(clip.id)}
                  onMouseLeave={() => setHoveredClipId(null)}
                  className="relative aspect-[9/16] w-full overflow-hidden bg-[#080810]"
                >
                  {isDone ? (
                    <>
                      <ClipVisualPreview
                        clip={clip}
                        concept={concept}
                        project={project}
                        playing={isPlaying}
                      />
                      <button
                        type="button"
                        onClick={() => handleTogglePlay(clip)}
                        aria-label={
                          playingClipId === clip.id
                            ? `Oprește clipul ${clip.id}`
                            : `Redă clipul ${clip.id} cu sunet`
                        }
                        className="absolute right-3 top-3 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white backdrop-blur-md transition-transform hover:scale-105 hover:bg-violet-600/80"
                      >
                        <Play className="h-4 w-4 ml-0.5" />
                      </button>

                      {isCelebrating && (
                        <div className="absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-semibold text-white shadow-lg">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Gata de postat</span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="relative flex h-full w-full flex-col items-center justify-center p-6 text-center">
                      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(139,92,246,0.22),transparent_68%)]" />
                      <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/[0.06] border border-white/[0.12]">
                        <Loader2 className="h-6 w-6 animate-spin text-violet-300" />
                      </div>
                      <div className="relative z-10 mt-4 font-display text-base font-semibold text-white">
                        {clip.status === 'rendering'
                          ? 'Se randează 9:16...'
                          : clip.status === 'error'
                            ? 'Eroare la randare'
                            : 'În coada de randare'}
                      </div>
                      <div className="relative z-10 mt-1 font-mono-tabular text-xs text-violet-300">
                        {progressPct}%
                      </div>
                      <div className="relative z-10 mt-4 h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-white/[0.1]">
                        <div
                          style={{ width: `${Math.max(8, progressPct)}%` }}
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400 transition-all duration-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Controls */}
                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className="font-semibold"
                        style={{
                          color: concept
                            ? FORMAT_META[concept.format].accentHex
                            : '#A78BFA',
                        }}
                      >
                        {concept ? FORMAT_META[concept.format].shortLabel : 'Clip'}
                      </span>
                      <span className="font-mono-tabular text-slate-400">
                        {concept ? `Val ${concept.wave} · ${concept.hook_id.toUpperCase()}` : clip.id}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-xs text-slate-300">
                      {concept?.caption || 'Pregătit pentru TikTok & Reels'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => void handleCopyCaption(clip, concept)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        copiedClipId === clip.id
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                          : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                      }`}
                    >
                      {copiedClipId === clip.id ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Copiat</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copiază</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!isDone}
                      onClick={() => handleDownloadSingle(clip, concept)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.09] disabled:opacity-40 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Descarcă</span>
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
