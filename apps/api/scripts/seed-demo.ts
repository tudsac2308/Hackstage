// Pre-processes demo songs so the gallery is full even if live rendering is slow.
//
// Layout (data/ is gitignored):
//   data/seed/<slug>/song.mp3        (or .wav/.m4a/...)
//   data/seed/<slug>/*.jpg|png|mp4   artist photos/clips (any names)
//   data/seed/<slug>/meta.json       optional: {"title": "...", "artist": "..."}
//   data/seed/<slug>/lyrics.txt      optional: plain lyrics
//
// Usage (API must be running with API_MOCK=0):
//   npm run seed                      all songs, 15 concepts each
//   npm run seed -- --n 20 --only my-song --force

import { existsSync, openAsBlob, readdirSync, readFileSync } from "node:fs";
import { basename, extname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { config } from "../src/config.js";
import type { Clip, Concept, Project } from "../src/types.js";

const AUDIO = [".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"];
const PHOTO = [".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov"];

const { values: args } = parseArgs({
  options: {
    n: { type: "string", default: "15" },
    api: { type: "string", default: `http://localhost:${config.port}` },
    dir: { type: "string", default: resolve(config.dataDir, "seed") },
    only: { type: "string" },
    force: { type: "boolean", default: false },
  },
});

const API = args.api!;
const N = Number(args.n);

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    ...(body instanceof FormData
      ? { body }
      : body !== undefined && { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
  });
  const fallback = res.headers.get("x-hooklab-fallback");
  if (fallback) console.warn(`   ! ${path}: brain offline, fixture data used`);
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function seedSong(dir: string, existing: Project[]) {
  const slug = basename(dir);
  const files = readdirSync(dir);
  const audio = files.find((f) => AUDIO.includes(extname(f).toLowerCase()));
  if (!audio) return console.warn(`- ${slug}: no audio file, skipped`);

  const meta = existsSync(resolve(dir, "meta.json"))
    ? (JSON.parse(readFileSync(resolve(dir, "meta.json"), "utf8")) as { title?: string; artist?: string })
    : {};
  const title = meta.title ?? slug;
  const artist = meta.artist ?? "Artist";

  const already = existing.find((p) => p.title === title && p.artist === artist);
  if (already && !args.force) {
    return console.log(`- ${artist} – ${title}: already seeded (${already.id}), use --force to redo`);
  }

  console.log(`\n▶ ${artist} – ${title}`);
  const form = new FormData();
  form.append("title", title);
  form.append("artist", artist);
  if (existsSync(resolve(dir, "lyrics.txt"))) form.append("lyrics", readFileSync(resolve(dir, "lyrics.txt"), "utf8"));
  form.append("audio", await openAsBlob(resolve(dir, audio)), audio);
  const photos = files.filter((f) => PHOTO.includes(extname(f).toLowerCase())).sort();
  for (const p of photos) form.append("photos", await openAsBlob(resolve(dir, p)), p);

  const project = await call<Project>("POST", "/api/projects", form);
  console.log(`   project ${project.id} (${photos.length} photos)`);

  const t0 = Date.now();
  const analyzed = await call<Project>("POST", `/api/projects/${project.id}/analyze`);
  const hooks = analyzed.analysis?.hooks ?? [];
  console.log(
    `   analyzed in ${((Date.now() - t0) / 1000).toFixed(0)}s: bpm ${analyzed.analysis?.bpm}, ` +
      `hooks ${hooks.map((h) => `${h.label}@${h.start.toFixed(0)}s`).join(", ")}`,
  );

  const concepts = await call<Concept[]>("POST", `/api/projects/${project.id}/concepts`, { n: N });
  const byFormat = concepts.reduce<Record<string, number>>((m, c) => ({ ...m, [c.format]: (m[c.format] ?? 0) + 1 }), {});
  console.log(`   ${concepts.length} concepts: ${JSON.stringify(byFormat)}`);

  await call<Clip[]>("POST", `/api/projects/${project.id}/render`, { concept_ids: concepts.map((c) => c.id) });

  let last = "";
  for (;;) {
    const clips = await call<Clip[]>("GET", `/api/projects/${project.id}/clips`);
    const count = (s: Clip["status"]) => clips.filter((c) => c.status === s).length;
    const line = `   render: ${count("done")}/${clips.length} done, ${count("rendering")} rendering, ${count("error")} errors`;
    if (line !== last) console.log(line);
    last = line;
    if (!count("queued") && !count("rendering")) {
      for (const c of clips.filter((x) => x.status === "error")) console.warn(`   ✗ ${c.id}: ${c.error}`);
      break;
    }
    await sleep(3000);
  }
  console.log(`   ✓ done in ${((Date.now() - t0) / 1000).toFixed(0)}s -> ${API}/api/projects/${project.id}/zip`);
}

async function main() {
  if (!existsSync(args.dir!)) {
    console.error(`Seed folder not found: ${args.dir}\nCreate data/seed/<slug>/ with a song and photos.`);
    process.exit(1);
  }
  const health = await call<{ ok: boolean; mock: boolean }>("GET", "/health").catch(() => null);
  if (!health) throw new Error(`API not reachable at ${API}. Start it with: npm run dev`);
  if (health.mock) throw new Error("API runs with API_MOCK=1. Set API_MOCK=0 in .env and restart it.");

  const dirs = readdirSync(args.dir!, { withFileTypes: true })
    .filter((d) => d.isDirectory() && (!args.only || d.name === args.only))
    .map((d) => resolve(args.dir!, d.name));
  if (!dirs.length) throw new Error(`No song folders in ${args.dir}`);

  const existing = await call<Project[]>("GET", "/api/projects");
  for (const dir of dirs) await seedSong(dir, existing);
  console.log("\nSeed complete.");
}

main().catch((e: Error) => {
  console.error(`\n✗ ${e.message}`);
  process.exit(1);
});
