import { useMemo } from 'react';
import { BROLL_VISUAL_MAP, STUDIO_ASSETS } from '../lib/fixtures';
import { resolveMediaUrl } from '../lib/api';
import type { Clip, Concept, Project } from '../lib/types';

interface ClipVisualPreviewProps {
  clip: Clip;
  concept?: Concept;
  project: Project;
  playing: boolean;
  progressRatio?: number;
  large?: boolean;
}

export function ClipVisualPreview({
  clip,
  concept,
  project,
  playing,
  progressRatio = 0.35,
  large = false,
}: ClipVisualPreviewProps) {
  const realVideoUrl = useMemo(() => {
    const resolved = resolveMediaUrl(clip.video_url);
    return resolved && (resolved.startsWith('http') || resolved.startsWith('blob:'))
      ? resolved
      : '';
  }, [clip.video_url]);

  const primaryVisual = useMemo(() => {
    if (clip.thumb_url) return resolveMediaUrl(clip.thumb_url);
    if (concept?.broll[0] && BROLL_VISUAL_MAP[concept.broll[0]]) {
      return BROLL_VISUAL_MAP[concept.broll[0]];
    }
    if (concept?.format === 'lyric_slideshow') {
      return project.photos[0] || STUDIO_ASSETS.artistPortrait;
    }
    if (concept?.format === 'reaction_split') {
      return project.photos[0] || STUDIO_ASSETS.artistPortrait;
    }
    return STUDIO_ASSETS.brollCityNight;
  }, [clip.thumb_url, concept, project.photos]);

  const reactionVisual = useMemo(() => {
    if (concept?.reaction_face && BROLL_VISUAL_MAP[concept.reaction_face]) {
      return BROLL_VISUAL_MAP[concept.reaction_face];
    }
    return STUDIO_ASSETS.brollReaction;
  }, [concept?.reaction_face]);

  const hookLyricsLines = useMemo(() => {
    const hook = project.analysis?.hooks.find((h) => h.id === concept?.hook_id);
    if (hook?.lyrics) {
      return hook.lyrics.split('/').map((s) => s.trim()).filter(Boolean);
    }
    return (project.analysis?.lyrics ?? []).slice(0, 3).map((l) => l.text);
  }, [concept?.hook_id, project.analysis]);

  const activeLyricIndex = Math.min(
    Math.max(0, hookLyricsLines.length - 1),
    Math.floor(progressRatio * Math.max(1, hookLyricsLines.length)),
  );

  if (realVideoUrl) {
    return (
      <video
        src={realVideoUrl}
        muted={!large}
        loop
        playsInline
        autoPlay={playing}
        className="h-full w-full object-cover"
      />
    );
  }

  const format = concept?.format ?? 'pov';
  const positionClass =
    concept?.style.text_position === 'top'
      ? 'justify-start pt-10'
      : concept?.style.text_position === 'bottom'
        ? 'justify-end pb-14'
        : 'justify-center';

  const textStyleClass =
    concept?.style.font === 'serif'
      ? 'font-serif italic tracking-normal'
      : concept?.style.font === 'handwritten'
        ? 'font-display font-medium tracking-wide'
        : 'font-display font-bold tracking-tight';

  const isLightBox = concept?.style.theme === 'light';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#08080E] select-none">
      {/* Background Visual Layer */}
      {format === 'reaction_split' ? (
        <div className="grid h-full w-full grid-rows-2">
          <div className="relative overflow-hidden border-b border-white/15">
            <img
              src={project.photos[0] || STUDIO_ASSETS.artistPortrait}
              alt={`${project.artist} cadru superior`}
              referrerPolicy="no-referrer"
              className={`h-full w-full object-cover transition-transform duration-700 ${
                playing ? 'animate-ken-burns' : ''
              }`}
            />
          </div>
          <div className="relative overflow-hidden">
            <img
              src={reactionVisual}
              alt="Reacție ascultător"
              referrerPolicy="no-referrer"
              className={`h-full w-full object-cover transition-transform duration-700 ${
                playing ? 'scale-105' : ''
              }`}
            />
          </div>
        </div>
      ) : (
        <img
          src={primaryVisual}
          alt={concept?.overlay_text[0] || project.title}
          referrerPolicy="no-referrer"
          className={`h-full w-full object-cover transition-transform duration-700 ${
            playing ? 'animate-ken-burns' : ''
          }`}
        />
      )}

      {/* Contrast Scrim */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/45" />

      {/* Format Overlay Text / Synced Lyrics */}
      <div
        className={`pointer-events-none absolute inset-0 flex flex-col items-center px-4 text-center ${positionClass}`}
      >
        {format === 'lyric_slideshow' ? (
          <div className="space-y-1.5">
            {hookLyricsLines.slice(0, 3).map((line, idx) => {
              const isCurrent = idx === activeLyricIndex;
              return (
                <p
                  key={`${line}-${idx}`}
                  className={`transition-all duration-300 ${textStyleClass} ${
                    large ? 'text-xl leading-snug' : 'text-sm leading-snug'
                  } ${
                    isCurrent
                      ? 'scale-105 text-white drop-shadow-[0_2px_14px_rgba(168,85,247,0.9)]'
                      : 'text-white/45'
                  }`}
                >
                  {line}
                </p>
              );
            })}
          </div>
        ) : (
          <div className="space-y-1.5 max-w-[92%]">
            {(concept?.overlay_text.length
              ? concept.overlay_text
              : [project.title]
            ).map((line, idx) => (
              <div
                key={`${line}-${idx}`}
                className={`inline-block rounded-xl px-3 py-1.5 ${textStyleClass} ${
                  large ? 'text-lg leading-snug' : 'text-xs sm:text-[13px] leading-snug'
                } ${
                  isLightBox
                    ? 'bg-white/95 text-slate-950 shadow-lg'
                    : 'bg-black/60 text-white backdrop-blur-md border border-white/15 shadow-lg'
                }`}
              >
                {line}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Subtle TikTok-native Sound Footer inside 9:16 frame */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-2 text-left">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-semibold text-white drop-shadow">
            @{project.artist.toLowerCase().replace(/\s+/g, '')}
          </div>
          <div className="truncate text-[10px] text-white/80 drop-shadow">
            {concept?.caption || project.title}
          </div>
        </div>
        {playing && (
          <div className="flex items-end gap-[2px] h-3.5 shrink-0" aria-hidden="true">
            <span className="w-[2.5px] h-2 bg-violet-300 rounded-full animate-pulse" />
            <span className="w-[2.5px] h-3.5 bg-fuchsia-300 rounded-full animate-pulse" />
            <span className="w-[2.5px] h-2.5 bg-white rounded-full animate-pulse" />
          </div>
        )}
      </div>
    </div>
  );
}
