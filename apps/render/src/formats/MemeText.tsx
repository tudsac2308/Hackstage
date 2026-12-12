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

  const panel = (
    <div
      style={{
        height: "36%",
        backgroundColor: light ? "#ffffff" : "#000000",
        color: light ? "#000000" : "#ffffff",
        display: "flex",
        alignItems: panelTop ? "flex-end" : "flex-start",
        padding: panelTop ? "0 44px 34px" : "34px 44px 0",
      }}
    >
      <div
        style={{
          fontFamily: '"Segoe UI", "Helvetica Neue", Arial, sans-serif',
          fontWeight: 700,
          fontSize: 46,
          lineHeight: 1.22,
          opacity: pop,
          transform: `translateY(${(1 - pop) * 10}px)`,
        }}
      >
        {lines.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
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
