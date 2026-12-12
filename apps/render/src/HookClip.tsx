import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { RenderProps } from "./types";

// Placeholder: shows format + overlay text so the pipeline can be tested end-to-end.
// Real templates (pov, lyric_slideshow, meme_text, reaction_split) replace this in Pas 3–4.
export const HookClip: React.FC<RenderProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const dark = props.style.theme === "dark";

  return (
    <AbsoluteFill
      style={{
        backgroundColor: dark ? "#0b0b0f" : "#f5f5f5",
        color: dark ? "#fff" : "#111",
        fontFamily: "Arial, Helvetica, sans-serif",
        justifyContent: "center",
        alignItems: "center",
        padding: 48,
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: 28, opacity: 0.6, marginBottom: 24 }}>{props.format}</div>
      {props.overlay_text.map((line, i) => (
        <div key={i} style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.15 }}>
          {line}
        </div>
      ))}
      <div style={{ position: "absolute", bottom: 48, fontSize: 24, opacity: 0.5 }}>
        {(frame / fps).toFixed(1)}s / {(durationInFrames / fps).toFixed(1)}s
      </div>
    </AbsoluteFill>
  );
};
