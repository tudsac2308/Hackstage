// Mirrors docs/CONTRACTS.md §4 (RenderProps).

export type Format = "pov" | "lyric_slideshow" | "meme_text" | "reaction_split";

export interface LyricLine {
  start: number;
  end: number;
  text: string;
  words?: { start: number; end: number; text: string }[];
}

export interface RenderProps {
  format: Format;
  audio_src: string;
  hook: { start: number; end: number };
  overlay_text: string[];
  lyrics: LyricLine[]; // times relative to hook.start
  photos: string[];
  broll: string[];
  reaction_face?: string;
  bpm?: number; // cuts on the beat when present
  style: {
    font: "tiktok" | "serif" | "handwritten";
    text_position: "top" | "center" | "bottom";
    theme: "dark" | "light";
  };
  // Index signature so Remotion accepts it as composition props.
  [key: string]: unknown;
}

export const FPS = 30;
export const WIDTH = 720;
export const HEIGHT = 1280;
