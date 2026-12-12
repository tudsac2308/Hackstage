// Mirrors docs/CONTRACTS.md §1. Change only together with the contract.

export type Format = "pov" | "lyric_slideshow" | "meme_text" | "reaction_split";

export interface Project {
  id: string;
  title: string;
  artist: string;
  created_at: string;
  audio_url: string;
  photos: string[];
  status: "uploaded" | "analyzing" | "analyzed" | "error";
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

export interface LyricLine {
  start: number;
  end: number;
  text: string;
  words?: { start: number; end: number; text: string }[];
}

export interface Hook {
  id: string;
  start: number;
  end: number;
  score: number;
  label: string;
  lyrics: string;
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
  style: {
    font: "tiktok" | "serif" | "handwritten";
    text_position: "top" | "center" | "bottom";
    theme: "dark" | "light";
  };
  rationale: string;
}

export interface Clip {
  id: string;
  concept_id: string;
  project_id: string;
  status: "queued" | "rendering" | "done" | "error";
  progress: number;
  video_url?: string;
  thumb_url?: string;
  error?: string;
  metrics?: Metrics;
}

export interface Metrics {
  views: number;
  likes: number;
  shares: number;
  comments: number;
  avg_watch_pct?: number;
  updated_at: string;
}

export interface WaveInsight {
  winners: { concept_id: string; why: string }[];
  best_format: Format;
  best_hook_id: string;
  summary: string;
}

export interface NextWaveResponse {
  insight: WaveInsight;
  concepts: Concept[];
}
