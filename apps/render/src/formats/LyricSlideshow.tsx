import { AbsoluteFill } from "remotion";
import { Background } from "../components/Background";
import { HookAudio } from "../components/HookAudio";
import { Karaoke } from "../components/Karaoke";
import { Overlay } from "../components/Overlay";
import type { RenderProps } from "../types";

// Artist photos cut on the bar (4 beats) with Ken Burns + synced lyrics.
export const LyricSlideshow: React.FC<RenderProps> = (props) => {
  const sources = props.photos.length ? props.photos : props.broll;
  const bar = props.bpm && props.bpm > 40 ? (60 / props.bpm) * 4 : 2.5;
  const hasLyrics = props.lyrics.length > 0;

  return (
    <AbsoluteFill>
      <Background sources={sources} segmentSec={Math.min(4, Math.max(1, bar))} dim={0.35} />
      {hasLyrics ? (
        <Karaoke lyrics={props.lyrics} style={props.style} />
      ) : (
        <Overlay lines={props.overlay_text} style={props.style} />
      )}
      <HookAudio src={props.audio_src} startSec={props.hook.start} />
    </AbsoluteFill>
  );
};
