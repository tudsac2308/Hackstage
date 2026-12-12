import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background } from "../components/Background";
import { HookAudio } from "../components/HookAudio";
import type { RenderProps } from "../types";

// Classic meme layout: solid caption panel on top, video in the rest.
export const MemeText: React.FC<RenderProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const light = props.style.theme === "light";
  const sources = props.broll.length ? props.broll : props.photos;
  const lines = props.overlay_text.length ? props.overlay_text : props.lyrics.slice(0, 1).map((l) => l.text);
  const pop = spring({ frame: frame - 2, fps, config: { damping: 18, stiffness: 200 } });
  const panelTop = props.style.text_position !== "bottom";

  // Shrink the type only when the caption is long, so short memes read big.
  const chars = lines.join(" ").length;
  const fontSize = chars <= 40 ? 64 : chars <= 70 ? 56 : chars <= 110 ? 48 : 40;

  const panel = (
    <div
      style={{
        height: "32%",
        backgroundColor: light ? "#ffffff" : "#000000",
        color: light ? "#000000" : "#ffffff",
        display: "flex",
        alignItems: "center",
        // Clear TikTok's top UI when the panel sits at the top.
        padding: panelTop ? "120px 48px 24px" : "24px 48px 150px",
      }}
    >
      <div
        style={{
          fontFamily: '"Segoe UI", "Helvetica Neue", Arial, sans-serif',
          fontWeight: 700,
          fontSize,
          lineHeight: 1.18,
          letterSpacing: -0.5,
          opacity: pop,
          transform: `translateY(${(1 - pop) * 10}px)`,
        }}
      >
        {/* One balanced paragraph: concept lines are fragments, not forced breaks. */}
        <div style={{ textWrap: "balance" } as React.CSSProperties}>{lines.join(" ")}</div>
      </div>
    </div>
  );

  return (
    <AbsoluteFill style={{ backgroundColor: light ? "#fff" : "#000" }}>
      <AbsoluteFill style={{ flexDirection: "column" }}>
        {panelTop && panel}
        <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
          <Background sources={sources} dim={0} />
        </div>
        {!panelTop && panel}
      </AbsoluteFill>
      <HookAudio src={props.audio_src} startSec={props.hook.start} />
    </AbsoluteFill>
  );
};
