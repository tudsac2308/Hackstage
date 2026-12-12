/**
 * HookLab shared contracts — exact 1:1 match with Hackstage docs/CONTRACTS.md
 */

export type Format = 'pov' | 'lyric_slideshow' | 'meme_text' | 'reaction_split';

export interface Project {
  id: string;
  title: string;
  artist: string;
  created_at: string;
  audio_url: string;
  photos: string[];
  status: 'uploaded' | 'analyzing' | 'analyzed' | 'error';
  analysis?: SongAnalysis;
}

export interface SongAnalysis {
  duration: number;
  bpm: number;
  mood: string[];
  themes: string[];
  language: string;
  waveform: number[];
  lyrics: LyricLine[];
  hooks: Hook[];
}

export interface LyricWord {
  start: number;
  end: number;
  text: string;
}

export interface LyricLine {
  start: number;
  end: number;
  text: string;
  words?: LyricWord[];
}

export interface Hook {
  id: string;
  start: number;
  end: number;
  score: number;
  label: string;
  lyrics: string;
}

export interface ConceptStyle {
  font: 'tiktok' | 'serif' | 'handwritten';
  text_position: 'top' | 'center' | 'bottom';
  theme: 'dark' | 'light';
}

export interface Concept {
  id: string;
  project_id: string;
  wave: number;
  format: Format;
  hook_id: string;
  overlay_text: string[];
  caption: string;
  hashtags: string[];
  broll: string[];
  reaction_face?: string;
  style: ConceptStyle;
  rationale: string;
}

export interface Metrics {
  views: number;
  likes: number;
  shares: number;
  comments: number;
  avg_watch_pct?: number;
  updated_at: string;
}

export interface Clip {
  id: string;
  concept_id: string;
  project_id: string;
  status: 'queued' | 'rendering' | 'done' | 'error';
  progress: number;
  video_url?: string;
  thumb_url?: string;
  error?: string;
  metrics?: Metrics;
}

export interface WaveWinner {
  concept_id: string;
  why: string;
}

export interface WaveInsight {
  winners: WaveWinner[];
  best_format: Format;
  best_hook_id: string;
  summary: string;
}

export interface NextWaveResponse {
  insight: WaveInsight;
  concepts: Concept[];
}

export interface BrollItem {
  id: string;
  file: string;
  kind: 'broll' | 'reaction';
  tags: string[];
  duration: number;
  source: 'veo' | 'pexels' | 'nano_banana' | 'other';
}

export const ALL_FORMATS: Format[] = [
  'pov',
  'lyric_slideshow',
  'meme_text',
  'reaction_split',
];

export const FORMAT_META: Record<
  Format,
  {
    label: string;
    shortLabel: string;
    description: string;
    accentHex: string;
    gradientClass: string;
  }
> = {
  pov: {
    label: 'POV Text Overlay',
    shortLabel: 'POV',
    description: 'B-roll atmosferic cu scenariu relatabil și hook audio.',
    accentHex: '#8B5CF6',
    gradientClass: 'from-violet-500 to-fuchsia-500',
  },
  lyric_slideshow: {
    label: 'Lyric Slideshow',
    shortLabel: 'Versuri',
    description: 'Pozele artistului cu mișcare Ken Burns și versuri sincronizate.',
    accentHex: '#EC4899',
    gradientClass: 'from-fuchsia-500 to-rose-400',
  },
  meme_text: {
    label: 'Meme Text',
    shortLabel: 'Meme',
    description: 'Text viral de tip „dă tag cuiva” pentru share-uri și comentarii.',
    accentHex: '#3B82F6',
    gradientClass: 'from-indigo-500 to-sky-400',
  },
  reaction_split: {
    label: 'Split Reacție',
    shortLabel: 'Reacție',
    description: 'Ecran împărțit: artistul sus, reacție autentică la drop jos.',
    accentHex: '#10B981',
    gradientClass: 'from-emerald-400 to-teal-500',
  },
};
