import {
  AbsoluteFill,
  Img,
  interpolate,
  OffthreadVideo,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Background } from "../components/Background";
import { HookAudio } from "../components/HookAudio";
import { Overlay } from "../components/Overlay";
import type { RenderProps } from "../types";

const isVideo = (src: string) => /\.(mp4|mov|webm)(\?|$)/i.test(src);

// Top: artist (photos/b-roll). Bottom: reaction face with a punch-in
// around a third of the clip, where the "reaction" lands.
export const ReactionSplit: React.FC<RenderProps> = (props) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const top = props.photos.length ? props.photos : props.broll;
  const face = props.reaction_face ?? props.broll[0] ?? props.photos[1] ?? props.photos[0];

  const hit = Math.round(durationInFrames / 3);
  const punch = interpolate(frame, [hit - 3, hit, hit + 10], [1, 1.12, 1.06], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const mediaStyle: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <AbsoluteFill style={{ flexDirection: "column" }}>
        <div style={{ height: "50%", position: "relative", overflow: "hidden" }}>
          <Background sources={top} dim={0.1} />
        </div>
        <div style={{ height: 6, backgroundColor: "#000" }} />
        <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
          {face ? (
            <AbsoluteFill style={{ transform: `scale(${punch})` }}>
              {isVideo(face) ? <OffthreadVideo src={face} muted style={mediaStyle} /> : <Img src={face} style={mediaStyle} />}
            </AbsoluteFill>
          ) : (
            <AbsoluteFill style={{ background: "linear-gradient(#1a1033, #050506)" }} />
          )}
        </div>
      </AbsoluteFill>
      <Overlay lines={props.overlay_text} style={{ ...props.style, text_position: "top" }} />
      <HookAudio src={props.audio_src} startSec={props.hook.start} />
    </AbsoluteFill>
  );
};
