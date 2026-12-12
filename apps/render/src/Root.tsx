import { Composition } from "remotion";
import { HookClip } from "./HookClip";
import { Showcase, type ShowcaseProps } from "./Showcase";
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

const showcaseDefaults: ShowcaseProps = {
  title: "Artist – Piesă",
  subtitle: "30 de clipuri dintr-o singură piesă",
  clips: [],
  audio_src: "",
  hook_start: 0,
};

export const Root: React.FC = () => (
  <>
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
    {/* Pitch asset: wall of finished clips (render via scripts/render-showcase.ts). */}
    <Composition
      id="Showcase"
      component={Showcase}
      width={1920}
      height={1080}
      fps={FPS}
      durationInFrames={FPS * 12}
      defaultProps={showcaseDefaults}
    />
  </>
);
