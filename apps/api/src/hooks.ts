import type { Hook, LyricLine, SongAnalysis } from "./types.js";

// Keeps every hook inside the real song. Brain output is trusted for
// position but clamped; fixture (fallback) analysis gets hooks rebuilt
// from the song length, because fixture timings belong to another song.

const MIN_SEC = 7;
const DEFAULT_SEC = 12;
const MAX_SEC = 15;

const round = (n: number) => Math.round(n * 10) / 10;

// Clamp one hook into [0, duration], keeping its length where possible.
export function clampHook(hook: Hook, duration: number): Hook | undefined {
  if (duration < 3) return undefined;
  const wanted = Math.min(MAX_SEC, Math.max(MIN_SEC, hook.end - hook.start));
  const length = Math.min(wanted, duration);
  let start = Math.max(0, hook.start);
  if (start + length > duration) start = Math.max(0, duration - length); // slide back inside
  return { ...hook, start: round(start), end: round(start + length) };
}

// Typical pop structure: intro vocal early, first chorus ~30%, drop/bridge ~55%.
export function syntheticHooks(duration: number): Hook[] {
  const length = Math.min(DEFAULT_SEC, duration);
  const at = (pct: number) => Math.max(0, Math.min(duration - length, duration * pct));
  const make = (id: string, label: string, pct: number, score: number): Hook => ({
    id,
    label,
    score,
    start: round(at(pct)),
    end: round(at(pct) + length),
    lyrics: "",
  });
  return [make("h1", "refren", 0.3, 0.7), make("h2", "drop", 0.55, 0.6), make("h3", "intro vocal", 0.08, 0.5)];
}

// Spread pasted lyrics evenly over a hook so karaoke has something real to show.
export function spreadLyrics(text: string, hook: Hook): LyricLine[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 4);
  if (!lines.length) return [];
  const step = (hook.end - hook.start) / lines.length;
  return lines.map((text, i) => ({
    start: round(hook.start + i * step),
    end: round(hook.start + (i + 1) * step),
    text,
  }));
}

function dedupe(hooks: Hook[]): Hook[] {
  const out: Hook[] = [];
  for (const h of hooks) {
    // Drop hooks that mostly overlap one already kept (clamping can stack them at the end).
    if (out.some((o) => Math.min(o.end, h.end) - Math.max(o.start, h.start) > 0.6 * (h.end - h.start))) continue;
    out.push(h);
  }
  return out;
}

export function fitAnalysis(
  analysis: SongAnalysis,
  duration: number | undefined,
  opts: { fromFixture: boolean; lyricsText?: string },
): SongAnalysis {
  if (!duration) return analysis; // unknown length: leave as is

  if (opts.fromFixture) {
    const hooks = syntheticHooks(duration);
    const lyrics = opts.lyricsText ? spreadLyrics(opts.lyricsText, hooks[0]) : [];
    if (lyrics.length) hooks[0] = { ...hooks[0], lyrics: lyrics.map((l) => l.text).join(" / ") };
    return { ...analysis, duration: round(duration), hooks, lyrics };
  }

  let hooks = dedupe(
    analysis.hooks.map((h) => clampHook(h, duration)).filter((h): h is Hook => !!h),
  );
  if (!hooks.length) hooks = syntheticHooks(duration);
  return {
    ...analysis,
    duration: round(duration),
    hooks,
    lyrics: analysis.lyrics.filter((l) => l.start < duration),
  };
}
