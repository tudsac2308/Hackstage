import {
  AbsoluteFill,
  Img,
  interpolate,
  OffthreadVideo,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const MAX_SEGMENT_SEC = 4;

const isVideo = (src: string) => /\.(mp4|mov|webm)(\?|$)/i.test(src);

// Slow push-in so still images and short clips never look frozen.
const PushIn: React.FC<{ children: React.ReactNode; length: number; seed: number }> = ({
  children,
  length,
  seed,
}) => {
  const frame = useCurrentFrame();
  const scale = interpolate(frame, [0, length], [1.04, 1.14]);
  const drift = (seed % 2 === 0 ? 1 : -1) * interpolate(frame, [0, length], [0, 18]);
  return (
    <AbsoluteFill style={{ transform: `scale(${scale}) translateX(${drift}px)` }}>{children}</AbsoluteFill>
  );
};

const Media: React.FC<{ src: string; offsetFrames: number }> = ({ src, offsetFrames }) => {
  const style: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };
  return isVideo(src) ? (
    <OffthreadVideo src={src} muted trimBefore={offsetFrames} style={style} />
  ) : (
    <Img src={src} style={style} />
  );
};

// Cuts through the given media in segments of at most MAX_SEGMENT_SEC,
// cycling the list so short b-roll never runs out. Falls back to a gradient.
export const Background: React.FC<{ sources: string[]; dim?: number; segmentSec?: number }> = ({
  sources,
  dim = 0.25,
  segmentSec,
}) => {
  const { fps, durationInFrames } = useVideoConfig();

  if (!sources.length) {
    return (
      <AbsoluteFill
        style={{ background: "radial-gradient(circle at 30% 20%, #3a1c71 0%, #1a1033 45%, #050506 100%)" }}
      />
    );
  }

  const segment = segmentSec
    ? Math.max(1, Math.round(segmentSec * fps))
    : Math.min(MAX_SEGMENT_SEC * fps, Math.ceil(durationInFrames / sources.length));
  const count = Math.ceil(durationInFrames / segment);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      {Array.from({ length: count }, (_, i) => {
        const src = sources[i % sources.length];
        // Second pass over the same clip starts 1s later so repeats are less obvious.
        const offset = Math.floor(i / sources.length) * fps;
        return (
          <Sequence key={i} from={i * segment} durationInFrames={segment} layout="none">
            <AbsoluteFill>
              <PushIn length={segment} seed={i}>
                <Media src={src} offsetFrames={offset} />
              </PushIn>
            </AbsoluteFill>
          </Sequence>
        );
      })}
      <AbsoluteFill style={{ backgroundColor: `rgba(0,0,0,${dim})` }} />
    </AbsoluteFill>
  );
};
