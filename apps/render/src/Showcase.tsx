import {
  AbsoluteFill,
  Audio,
  interpolate,
  OffthreadVideo,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

// Pitch/backup asset: a 16:9 wall of finished clips from one song, playing at once.
export type ShowcaseProps = {
  title: string; // e.g. "Irina Rimes – Cosmos"
  subtitle: string; // e.g. "30 de clipuri dintr-o singură piesă"
  clips: string[]; // absolute URLs of rendered MP4s (muted here)
  audio_src: string; // song, played from hook_start
  hook_start: number;
};

const COLS = 7;
const ROWS = 2;
const GAP = 16;
const TILE_W = 240;
const TILE_H = Math.round((TILE_W * 16) / 9);

const Tile: React.FC<{ src: string; index: number }> = ({ src, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Tiles pop in left to right, a few frames apart.
  const pop = spring({ frame: frame - 6 - index * 3, fps, config: { damping: 14, stiffness: 160 } });
  return (
    <div
      style={{
        width: TILE_W,
        height: TILE_H,
        borderRadius: 18,
        overflow: "hidden",
        backgroundColor: "#111",
        boxShadow: "0 18px 40px rgba(0,0,0,0.5)",
        transform: `scale(${0.6 + 0.4 * pop}) translateY(${(1 - pop) * 40}px)`,
        opacity: pop,
      }}
    >
      <OffthreadVideo src={src} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    </div>
  );
};

export const Showcase: React.FC<ShowcaseProps> = ({ title, subtitle, clips, audio_src, hook_start }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const tiles = clips.slice(0, COLS * ROWS);
  const titleIn = spring({ frame, fps, config: { damping: 20, stiffness: 120 } });
  const fade = Math.round(0.4 * fps);

  return (
    <AbsoluteFill
      style={{
        background: "radial-gradient(circle at 20% 0%, #2b1450 0%, #0d0716 55%, #050308 100%)",
        fontFamily: '"Segoe UI", "Helvetica Neue", Arial, sans-serif',
        color: "#fff",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 44,
          left: 72,
          right: 72,
          display: "flex",
          alignItems: "baseline",
          gap: 28,
          opacity: titleIn,
          transform: `translateY(${(1 - titleIn) * -20}px)`,
        }}
      >
        <div style={{ fontSize: 64, fontWeight: 800, letterSpacing: -1 }}>HookLab</div>
        <div style={{ fontSize: 34, fontWeight: 600, opacity: 0.9 }}>{title}</div>
        <div style={{ marginLeft: "auto", fontSize: 30, fontWeight: 600, color: "#FFE14D" }}>{subtitle}</div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 40,
          display: "grid",
          gridTemplateColumns: `repeat(${COLS}, ${TILE_W}px)`,
          gap: GAP,
          justifyContent: "center",
        }}
      >
        {tiles.map((src, i) => (
          <Tile key={i} src={src} index={i} />
        ))}
      </div>

      {audio_src ? (
        <Audio
          src={audio_src}
          trimBefore={Math.round(hook_start * fps)}
          volume={(f) =>
            interpolate(f, [0, fade, durationInFrames - fade, durationInFrames], [0, 1, 1, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            })
          }
        />
      ) : null}
    </AbsoluteFill>
  );
};
