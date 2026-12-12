import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { LyricLine, RenderProps } from "../types";

const POSITION: Record<RenderProps["style"]["text_position"], React.CSSProperties> = {
  top: { justifyContent: "flex-start", paddingTop: "18%" },
  center: { justifyContent: "center" },
  bottom: { justifyContent: "flex-end", paddingBottom: "30%" },
};

const FONT: Record<RenderProps["style"]["font"], string> = {
  tiktok: '"Segoe UI Black", "Arial Black", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  handwritten: '"Segoe Print", "Comic Sans MS", cursive',
};

// Shows the current lyric line; with word timings, sung words light up.
export const Karaoke: React.FC<{ lyrics: LyricLine[]; style: RenderProps["style"] }> = ({ lyrics, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const line = lyrics.find((l) => t >= l.start && t < l.end) ?? null;
  if (!line) return null;

  const fadeIn = interpolate(t, [line.start, line.start + 0.15], [0, 1], { extrapolateRight: "clamp" });
  const words = line.words?.length
    ? line.words
    : [{ start: line.start, end: line.end, text: line.text }];

  return (
    <AbsoluteFill style={{ alignItems: "center", padding: "0 56px 0 48px", ...POSITION[style.text_position] }}>
      <div
        style={{
          opacity: fadeIn,
          transform: `translateY(${(1 - fadeIn) * 16}px)`,
          textAlign: "center",
          fontFamily: FONT[style.font],
          fontWeight: style.font === "serif" ? 600 : 800,
          fontSize: 54,
          lineHeight: 1.25,
          textShadow: "0 3px 14px rgba(0,0,0,0.75)",
        }}
      >
        {words.map((w, i) => {
          const sung = t >= w.start;
          const active = sung && t < w.end;
          return (
            <span
              key={i}
              style={{
                color: active ? "#FFE14D" : sung ? "#ffffff" : "rgba(255,255,255,0.45)",
                transform: active ? "scale(1.06)" : undefined,
                display: "inline-block",
                marginRight: 14,
                WebkitTextStroke: "1.5px rgba(0,0,0,0.6)",
                paintOrder: "stroke fill",
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
