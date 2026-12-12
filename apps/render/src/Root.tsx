import { Composition } from "remotion";
import { HookClip } from "./HookClip";
import { FPS, HEIGHT, WIDTH, type RenderProps } from "./types";

const defaultProps: RenderProps = {
  format: "pov",
  audio_src: "",
  hook: { start: 52, end: 64 },
  overlay_text: ["POV: e 3 dimineața și încă îi verifici story-urile"],
  lyrics: [],
  photos: [],
  broll: [],
  style: { font: "tiktok", text_position: "center", theme: "dark" },
};

export const Root: React.FC = () => (
  <Composition
    id="HookClip"
    component={HookClip}
    width={WIDTH}
    height={HEIGHT}
    fps={FPS}
    durationInFrames={FPS * 12}
    defaultProps={defaultProps}
    // Clip length = hook length.
    calculateMetadata={({ props }) => ({
      durationInFrames: Math.max(FPS, Math.round((props.hook.end - props.hook.start) * FPS)),
    })}
  />
);
