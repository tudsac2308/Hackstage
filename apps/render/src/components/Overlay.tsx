import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { RenderProps } from "../types";

type Style = RenderProps["style"];

const FONTS: Record<Style["font"], string> = {
  tiktok: '"Segoe UI Black", "Arial Black", "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  handwritten: '"Segoe Print", "Comic Sans MS", cursive',
};

// Keep text out of TikTok's UI: caption/buttons at the bottom, icons on the right.
const POSITION: Record<Style["text_position"], React.CSSProperties> = {
  top: { justifyContent: "flex-start", paddingTop: "17%" },
  center: { justifyContent: "center", paddingBottom: "8%" },
  bottom: { justifyContent: "flex-end", paddingBottom: "34%" },
};

// TikTok-native text: the classic "background" style (solid box per line)
// for the tiktok font, outlined text for the others. Pops in at the start.
export const Overlay: React.FC<{ lines: string[]; style: Style; delayFrames?: number }> = ({
  lines,
  style,
  delayFrames = 4,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!lines.length) return null;

  const pop = spring({ frame: frame - delayFrames, fps, config: { damping: 14, stiffness: 180 } });
  const boxed = style.font === "tiktok";
  const boxBg = style.theme === "dark" ? "#ffffff" : "#111111";
  const boxFg = style.theme === "dark" ? "#111111" : "#ffffff";

  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        padding: "0 56px 0 48px",
        ...POSITION[style.text_position],
      }}
    >
      <div
        style={{
          transform: `scale(${0.85 + 0.15 * pop})`,
          opacity: pop,
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: boxed ? 0 : 10,
        }}
      >
        {lines.map((line, i) =>
          boxed ? (
            <span
              key={i}
              style={{
                fontFamily: FONTS.tiktok,
                fontWeight: 800,
                fontSize: 44,
                lineHeight: 1.3,
                color: boxFg,
                backgroundColor: boxBg,
                padding: "6px 18px",
                borderRadius: 12,
                boxDecorationBreak: "clone",
                WebkitBoxDecorationBreak: "clone",
              }}
            >
              {line}
            </span>
          ) : (
            <span
              key={i}
              style={{
                fontFamily: FONTS[style.font],
                fontWeight: style.font === "serif" ? 600 : 700,
                fontSize: 50,
                lineHeight: 1.2,
                color: "#fff",
                WebkitTextStroke: "2px rgba(0,0,0,0.85)",
                paintOrder: "stroke fill",
                textShadow: "0 4px 18px rgba(0,0,0,0.6)",
              }}
            >
              {line}
            </span>
          ),
        )}
      </div>
    </AbsoluteFill>
  );
};
