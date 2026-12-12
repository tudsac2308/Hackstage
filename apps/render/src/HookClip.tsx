import { AbsoluteFill } from "remotion";
import { Background } from "./components/Background";
import { HookAudio } from "./components/HookAudio";
import { Overlay } from "./components/Overlay";
import { Pov } from "./formats/Pov";
import type { RenderProps } from "./types";

// Until the dedicated templates land (Pas 4), other formats render as a
// generic background + text clip so the pipeline never breaks.
const Generic: React.FC<RenderProps> = (props) => (
  <AbsoluteFill>
    <Background sources={[...props.broll, ...props.photos]} />
    <Overlay
      lines={props.overlay_text.length ? props.overlay_text : props.lyrics.slice(0, 2).map((l) => l.text)}
      style={props.style}
    />
    <HookAudio src={props.audio_src} startSec={props.hook.start} />
  </AbsoluteFill>
);

export const HookClip: React.FC<RenderProps> = (props) => {
  switch (props.format) {
    case "pov":
      return <Pov {...props} />;
    default:
      return <Generic {...props} />;
  }
};
