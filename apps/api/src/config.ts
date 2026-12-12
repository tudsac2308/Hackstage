import { existsSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Repo root = apps/api/src/../../..
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// Load the shared .env from the repo root (Node 21.7+). Missing file is fine.
const envFile = resolve(REPO_ROOT, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const fromRoot = (p: string) => (isAbsolute(p) ? p : resolve(REPO_ROOT, p));

export const config = {
  port: Number(process.env.API_PORT ?? 4000),
  dataDir: fromRoot(process.env.HOOKLAB_DATA_DIR ?? "./data"),
  assetsDir: fromRoot(process.env.HOOKLAB_ASSETS_DIR ?? "./assets"),
  renderEntry: fromRoot("./apps/render/src/index.ts"),
  fixturesDir: fromRoot("./contracts/fixtures"),
  brainUrl: process.env.BRAIN_URL ?? "http://localhost:8000",
  // API_MOCK=1 (default for now): every route answers from contracts/fixtures.
  mock: (process.env.API_MOCK ?? "1") === "1",
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
  renderConcurrency: Number(process.env.RENDER_CONCURRENCY ?? 2),
  // 0 = split CPU threads evenly across parallel clips.
  renderFrameConcurrency: Number(process.env.RENDER_FRAME_CONCURRENCY ?? 0),
  renderX264Preset: (process.env.RENDER_X264_PRESET ?? "medium") as X264Preset,
  // Beach, Please! Quests: staff/admin PIN (x-staff-pin) and HMAC secret for rotating station QRs.
  staffPin: process.env.STAFF_PIN || "1234",
  questsSecret: process.env.QUESTS_SECRET || "hackstage-dev-secret",
  // Line-up used for duel trivia (comma-separated in .env).
  questsArtists: (process.env.QUESTS_ARTISTS || "Lil Uzi Vert,Yeat,Swae Lee,Trippie Redd,Ken Carson")
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean),
};

type X264Preset =
  | "ultrafast" | "superfast" | "veryfast" | "faster" | "fast"
  | "medium" | "slow" | "slower" | "veryslow" | "placebo";
