import { Audio, interpolate, useVideoConfig } from "remotion";

// Plays the song from hook.start for the length of the composition, with short fades.
export const HookAudio: React.FC<{ src: string; startSec: number }> = ({ src, startSec }) => {
  const { fps, durationInFrames } = useVideoConfig();
  if (!src) return null;
  const fade = Math.round(0.3 * fps);
  return (
    <Audio
      src={src}
      trimBefore={Math.round(startSec * fps)}
      durationInFrames={durationInFrames}
      volume={(f) =>
        interpolate(f, [0, fade, durationInFrames - fade, durationInFrames], [0, 1, 1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      }
    />
  );
};
