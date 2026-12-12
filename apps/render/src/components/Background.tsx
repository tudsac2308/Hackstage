import { useEffect, useState } from "react";
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  Easing,
  Img,
  interpolate,
  OffthreadVideo,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const MAX_SEGMENT_SEC = 4;
const PUNCH_FRAMES = 7;

const isVideo = (src: string) => /\.(mp4|mov|webm)(\?|$)/i.test(src);

// Each cut lands with a short zoom punch, then a slow push-in so stills never look frozen.
const PushIn: React.FC<{ children: React.ReactNode; length: number; seed: number }> = ({
  children,
  length,
  seed,
}) => {
  const frame = useCurrentFrame();
  const punch = interpolate(frame, [0, PUNCH_FRAMES], [0.1, 0], {
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const scale = interpolate(frame, [0, length], [1.04, 1.12]) + punch;
  const drift = (seed % 2 === 0 ? 1 : -1) * interpolate(frame, [0, length], [0, 16]);
  return (
    <AbsoluteFill style={{ transform: `scale(${scale}) translateX(${drift}px)` }}>{children}</AbsoluteFill>
  );
};

// Natural aspect ratio of an image, loaded before the frame is captured.
function useAspect(src: string): number | null {
  const [aspect, setAspect] = useState<number | null>(null);
  const [handle] = useState(() => delayRender(`aspect ${src}`));
  useEffect(() => {
    const img = new Image();
    const done = (value: number) => {
      setAspect(value);
      continueRender(handle);
    };
    img.onload = () => done(img.naturalWidth / Math.max(1, img.naturalHeight));
    img.onerror = () => done(9 / 16); // treat as portrait: plain cover
    img.src = src;
  }, [src, handle]);
  return aspect;
}

// Portrait images fill the frame. Wider ones sit on a blurred copy of
// themselves (TikTok style) so faces at the edges are not cropped away.
const Still: React.FC<{ src: string }> = ({ src }) => {
  const { width, height } = useVideoConfig();
  const aspect = useAspect(src);
  if (aspect === null) return null;

  const cover: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };
  if (aspect <= (width / height) * 1.15) return <Img src={src} style={cover} />;

  // Foreground keeps at least half the frame height; very wide images crop a little at the sides.
  const fgHeight = Math.min(height, Math.max(width / aspect, height * 0.5));
  const fgWidth = fgHeight * aspect;
  return (
    <AbsoluteFill>
      <Img src={src} style={{ ...cover, filter: "blur(38px) brightness(0.6)", transform: "scale(1.25)" }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <Img
          src={src}
          style={{
            width: fgWidth,
            height: fgHeight,
            objectFit: "cover",
            flexShrink: 0,
            boxShadow: "0 20px 60px rgba(0,0,0,0.45)",
          }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Media: React.FC<{ src: string; offsetFrames: number }> = ({ src, offsetFrames }) =>
  isVideo(src) ? (
    <OffthreadVideo
      src={src}
      muted
      trimBefore={offsetFrames}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
    />
  ) : (
    <Still src={src} />
  );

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
