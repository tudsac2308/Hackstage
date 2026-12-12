import { AbsoluteFill } from "remotion";
import { Background } from "../components/Background";
import { HookAudio } from "../components/HookAudio";
import { Overlay } from "../components/Overlay";
import type { RenderProps } from "../types";

// POV: b-roll (or artist photos as fallback) + "POV: ..." text + hook audio.
export const Pov: React.FC<RenderProps> = (props) => {
  const sources = props.broll.length ? props.broll : props.photos;
  return (
    <AbsoluteFill>
      <Background sources={sources} />
      <Overlay lines={props.overlay_text} style={props.style} />
      <HookAudio src={props.audio_src} startSec={props.hook.start} />
    </AbsoluteFill>
  );
};
