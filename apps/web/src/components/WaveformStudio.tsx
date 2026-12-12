import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Pause, Play, Plus, Save, Trash2, Volume2, VolumeX } from 'lucide-react';
import { computeWaveformSamples, formatTime } from '../lib/analytics';
import { hookAudioEngine } from '../lib/audioEngine';
import { resolveMediaUrl } from '../lib/api';
import type { Hook, LyricLine, Project } from '../lib/types';

interface WaveformStudioProps {
  project: Project;
  onSaveLyrics: (lyrics: LyricLine[]) => Promise<void>;
}

export function WaveformStudio({ project, onSaveLyrics }: WaveformStudioProps) {
  const analysis = project.analysis;
  const [activeHookId, setActiveHookId] = useState<string | null>(
    analysis?.hooks[0]?.id ?? null,
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState<number>(
    analysis?.hooks[0]?.start ?? 0,
  );
  const [editableLyrics, setEditableLyrics] = useState<LyricLine[]>(
    analysis?.lyrics ?? [],
  );
  const [dirtyLyrics, setDirtyLyrics] = useState(false);
  const [savingLyrics, setSavingLyrics] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setEditableLyrics(project.analysis?.lyrics ?? []);
    setDirtyLyrics(false);
    setActiveHookId(project.analysis?.hooks[0]?.id ?? null);
    setCurrentTime(project.analysis?.hooks[0]?.start ?? 0);
    setIsPlaying(false);
    hookAudioEngine.stop();
  }, [project.id]);

  useEffect(() => {
    return () => {
      hookAudioEngine.stop();
    };
  }, []);

  const bars = useMemo(
    () => computeWaveformSamples(analysis?.waveform ?? [], 96),
    [analysis?.waveform],
  );

  const duration = analysis?.duration ?? 180;
  const hooks = analysis?.hooks ?? [];

  const playHook = (hook: Hook) => {
    if (isPlaying && activeHookId === hook.id) {
      hookAudioEngine.stop();
      setIsPlaying(false);
      return;
    }

    setActiveHookId(hook.id);
    setCurrentTime(hook.start);
    setIsPlaying(true);
    hookAudioEngine.playInterval({
      audioUrl: resolveMediaUrl(project.audio_url),
      start: hook.start,
      end: hook.end,
      bpm: analysis?.bpm ?? 104,
      muted,
      onTimeUpdate: (t) => setCurrentTime(t),
      onEnded: () => setIsPlaying(false),
    });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    hookAudioEngine.setMuted(next);
  };

  const handleWaveformClick = (barIndex: number) => {
    const sec = (barIndex / Math.max(1, bars.length - 1)) * duration;
    const matchedHook = hooks.find((h) => sec >= h.start && sec <= h.end);
    if (matchedHook) {
      playHook(matchedHook);
      return;
    }
    setActiveHookId(null);
    setCurrentTime(sec);
    setIsPlaying(true);
    hookAudioEngine.playInterval({
      audioUrl: resolveMediaUrl(project.audio_url),
      start: sec,
      end: Math.min(duration, sec + 12),
      bpm: analysis?.bpm ?? 104,
      muted,
      onTimeUpdate: (t) => setCurrentTime(t),
      onEnded: () => setIsPlaying(false),
    });
  };

  const handleLyricTextChange = (index: number, nextText: string) => {
    setEditableLyrics((prev) =>
      prev.map((line, i) => (i === index ? { ...line, text: nextText } : line)),
    );
    setDirtyLyrics(true);
    setSavedNotice(false);
  };

  const handleAddLyricLine = () => {
    const last = editableLyrics[editableLyrics.length - 1];
    const start = last ? Number((last.end + 0.2).toFixed(1)) : 45.0;
    const end = Number((start + 3.5).toFixed(1));
    setEditableLyrics((prev) => [...prev, { start, end, text: '' }]);
    setDirtyLyrics(true);
    setSavedNotice(false);
  };

  const handleRemoveLyricLine = (index: number) => {
    setEditableLyrics((prev) => prev.filter((_, i) => i !== index));
    setDirtyLyrics(true);
    setSavedNotice(false);
  };

  const handleSaveLyrics = async () => {
    setSavingLyrics(true);
    try {
      const cleaned = editableLyrics.filter((line) => line.text.trim().length > 0);
      await onSaveLyrics(cleaned);
      setEditableLyrics(cleaned);
      setDirtyLyrics(false);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2600);
    } finally {
      setSavingLyrics(false);
    }
  };

  if (!analysis) {
    return (
      <div className="glass-surface rounded-3xl p-10 text-center">
        <p className="text-base font-medium text-white">
          Această piesă nu are încă o analiză audio completă.
        </p>
        <p className="mt-1 text-sm text-slate-400">
          Rulează analiza pentru a detecta forma de undă, BPM-ul și cele mai bune hook-uri.
        </p>
      </div>
    );
  }

  const playheadPct = Math.min(100, Math.max(0, (currentTime / duration) * 100));

  return (
    <div className="space-y-8">
      {/* Waveform Panel */}
      <section className="glass-surface-elevated relative overflow-hidden rounded-[28px] p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(139,92,246,0.18),transparent_55%)]" />

        <div className="relative space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                Forma de undă &amp; Hook-uri detectate
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Apasă pe un hook sau direct pe unda audio pentru a asculta intervalul exact.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2 font-mono-tabular text-xs text-slate-200">
                {formatTime(currentTime)} / {formatTime(duration)}
              </div>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Activează sunetul' : 'Dezactivează sunetul'}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-slate-200 transition-colors hover:bg-white/[0.09] hover:text-white"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target =
                    hooks.find((h) => h.id === activeHookId) ?? hooks[0];
                  if (target) playHook(target);
                }}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_28px_-8px_rgba(168,85,247,0.75)] transition-all hover:brightness-110 whitespace-nowrap"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-4 w-4" />
                    <span>Pauză</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <span>Redă hook-ul</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Interactive Volumetric SVG Waveform */}
          <div
            data-testid="audio-waveform"
            data-playing={isPlaying ? 'true' : 'false'}
            className="relative rounded-2xl border border-white/[0.07] bg-[#07070D]/90 px-4 pt-9 pb-5"
          >
            {/* Hook Region Markers */}
            <div className="pointer-events-none absolute inset-x-4 top-2.5 h-5">
              {hooks.map((hook, idx) => {
                const leftPct = Math.min(86, (hook.start / duration) * 100);
                const isSelected = activeHookId === hook.id;
                return (
                  <div
                    key={hook.id}
                    style={{ left: `${leftPct}%` }}
                    className={`absolute top-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      isSelected
                        ? 'z-20 bg-violet-500/45 text-white shadow-sm'
                        : 'z-10 bg-white/[0.08] text-slate-300'
                    }`}
                  >
                    0{idx + 1} {hook.label}
                  </div>
                );
              })}
            </div>

            {/* Highlighted Hook Band Overlays */}
            <div className="relative h-32 w-full">
              {hooks.map((hook) => {
                const leftPct = (hook.start / duration) * 100;
                const widthPct = Math.max(3, ((hook.end - hook.start) / duration) * 100);
                const isSelected = activeHookId === hook.id;
                return (
                  <div
                    key={`band-${hook.id}`}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    className={`pointer-events-none absolute inset-y-0 rounded-xl transition-all duration-300 ${
                      isSelected
                        ? 'bg-gradient-to-b from-violet-500/28 via-fuchsia-500/18 to-violet-500/5 border border-violet-400/40'
                        : 'bg-white/[0.04] border border-white/[0.06]'
                    }`}
                  />
                );
              })}

              {/* Animated Playhead */}
              <div
                style={{ left: `${playheadPct}%` }}
                className="pointer-events-none absolute inset-y-0 z-10 w-[2px] bg-gradient-to-b from-fuchsia-300 via-white to-violet-400 shadow-[0_0_16px_rgba(232,121,249,0.95)]"
              />

              {/* Clickable Bars */}
              <div className="relative z-0 flex h-full w-full items-center gap-[3px]">
                {bars.map((amp, i) => {
                  const barSec = (i / Math.max(1, bars.length - 1)) * duration;
                  const inActiveHook = hooks.some(
                    (h) => h.id === activeHookId && barSec >= h.start && barSec <= h.end,
                  );
                  const inAnyHook = hooks.some(
                    (h) => barSec >= h.start && barSec <= h.end,
                  );
                  const isPast = barSec <= currentTime;

                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleWaveformClick(i)}
                      aria-label={`Redă de la ${formatTime(barSec)}`}
                      className="group flex h-full flex-1 items-center justify-center focus:outline-none"
                    >
                      <span
                        style={{ height: `${Math.round(amp * 100)}%` }}
                        className={`block w-full rounded-full transition-all duration-150 group-hover:scale-y-110 ${
                          inActiveHook
                            ? isPast
                              ? 'bg-gradient-to-t from-violet-500 via-fuchsia-400 to-white'
                              : 'bg-gradient-to-t from-violet-600/90 to-fuchsia-400/80'
                            : inAnyHook
                              ? 'bg-violet-400/45 group-hover:bg-violet-300/75'
                              : isPast
                                ? 'bg-slate-400/55'
                                : 'bg-white/[0.15] group-hover:bg-white/[0.3]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sculpted Volumetric Hook Cards (01 / 02 / 03 inspired by reference) */}
          <div className="grid gap-4 md:grid-cols-3">
            {hooks.map((hook, idx) => {
              const isSelected = activeHookId === hook.id;
              const isPlayingThis = isSelected && isPlaying;
              const scorePct = Math.round(hook.score * 100);
              return (
                <motion.button
                  key={hook.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => playHook(hook)}
                  aria-pressed={isSelected}
                  className={`group relative flex flex-col justify-between rounded-[24px] p-6 text-left transition-all duration-300 ${
                    isSelected
                      ? 'volumetric-violet-card text-white'
                      : 'glass-surface text-slate-200 hover:border-violet-400/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <span
                      className={`font-display text-4xl font-light tracking-tight font-mono-tabular ${
                        isSelected ? 'text-white' : 'text-white/85'
                      }`}
                    >
                      0{idx + 1}
                    </span>

                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-full transition-transform group-hover:scale-105 ${
                        isSelected
                          ? 'bg-black/25 text-white backdrop-blur-md'
                          : 'bg-white/[0.08] text-violet-300'
                      }`}
                    >
                      {isPlayingThis ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4 ml-0.5" />
                      )}
                    </div>
                  </div>

                  <div className="mt-6 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-bold capitalize">
                        {hook.label}
                      </span>
                      <span
                        className={`font-mono-tabular text-xs font-semibold ${
                          isSelected ? 'text-white/95' : 'text-violet-300'
                        }`}
                      >
                        Scor {scorePct}%
                      </span>
                    </div>
                    <div
                      className={`font-mono-tabular text-xs ${
                        isSelected ? 'text-white/85' : 'text-slate-400'
                      }`}
                    >
                      {formatTime(hook.start)} – {formatTime(hook.end)} ·{' '}
                      {Math.round(hook.end - hook.start)}s
                    </div>
                    {hook.lyrics && (
                      <p
                        className={`line-clamp-2 pt-1 text-xs leading-relaxed ${
                          isSelected ? 'text-white/90' : 'text-slate-400'
                        }`}
                      >
                        „{hook.lyrics}”
                      </p>
                    )}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Inline Editable Lyrics Section */}
      <section className="glass-surface rounded-[28px] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Versuri sincronizate
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Editează direct orice vers — modificările se salvează pentru clipurile Lyric
              Slideshow.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleAddLyricLine}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.11] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.09] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Adaugă vers</span>
            </button>

            <button
              type="button"
              onClick={handleSaveLyrics}
              disabled={savingLyrics || !dirtyLyrics}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-all whitespace-nowrap ${
                savedNotice
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                  : dirtyLyrics
                    ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_8px_24px_-6px_rgba(168,85,247,0.7)] hover:brightness-110'
                    : 'bg-white/[0.06] text-slate-400 cursor-not-allowed'
              }`}
            >
              {savedNotice ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Versuri salvate</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{savingLyrics ? 'Se salvează...' : 'Salvează versurile'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {editableLyrics.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/[0.12] p-8 text-center text-sm text-slate-400">
            Nu există versuri detectate încă. Apasă „Adaugă vers” pentru a introduce manual
            versurile refrenului.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {editableLyrics.map((line, idx) => {
              const isCurrent =
                isPlaying && currentTime >= line.start && currentTime <= line.end;
              return (
                <div
                  key={`${line.start}-${idx}`}
                  className={`flex items-center gap-4 py-3 transition-colors ${
                    isCurrent ? 'bg-violet-500/12 -mx-3 px-3 rounded-xl' : ''
                  }`}
                >
                  <span className="w-24 shrink-0 font-mono-tabular text-xs text-violet-300">
                    {formatTime(line.start)} – {formatTime(line.end)}
                  </span>

                  <input
                    type="text"
                    value={line.text}
                    onChange={(e) => handleLyricTextChange(idx, e.target.value)}
                    aria-label={`Vers ${idx + 1} la ${formatTime(line.start)}`}
                    placeholder="Scrie versul..."
                    className="min-w-0 flex-1 rounded-xl border border-transparent bg-transparent px-3 py-2 text-sm text-white transition-colors hover:border-white/[0.08] focus:border-violet-400/60 focus:bg-white/[0.04] focus:outline-none"
                  />

                  <button
                    type="button"
                    onClick={() => handleRemoveLyricLine(idx)}
                    aria-label={`Șterge versul ${idx + 1}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
