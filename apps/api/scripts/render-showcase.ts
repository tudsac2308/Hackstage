// Renders the 16:9 "Showcase" wall (apps/render/src/Showcase.tsx) for one project:
// up to 14 finished clips playing at once over the song's hook. Pitch slide + demo backup.
//
// Usage (API must be running, it serves the clip files):
//   npm run showcase -- --project <id>            -> data/<id>/showcase.mp4
//   npm run showcase -- --project <id> --subtitle "30 de clipuri dintr-o piesă"

import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { config } from "../src/config.js";
import type { Clip, Project } from "../src/types.js";

const { values: args } = parseArgs({
  options: {
    project: { type: "string" },
    api: { type: "string", default: `http://localhost:${config.port}` },
    subtitle: { type: "string" },
  },
});

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${args.api}${path}`);
  if (!res.ok) throw new Error(`GET ${path} -> ${res.status}`);
  return (await res.json()) as T;
}

async function main() {
  if (!args.project) throw new Error("Pass --project <id>");
  const project = await get<Project>(`/api/projects/${args.project}`);
  const clips = (await get<Clip[]>(`/api/projects/${project.id}/clips`)).filter((c) => c.video_url);
  if (!clips.length) throw new Error("No finished clips in this project yet");

  const abs = (p: string) => (p.startsWith("http") ? p : `${args.api}${p}`);
  const hook = project.analysis?.hooks[0];
  const inputProps = {
    title: `${project.artist} – ${project.title}`,
    subtitle: args.subtitle ?? `${clips.length} clipuri dintr-o singură piesă`,
    clips: clips.map((c) => abs(c.video_url!)),
    audio_src: abs(project.audio_url),
    hook_start: hook?.start ?? 0,
  };

  console.log(`Bundling apps/render ...`);
  const serveUrl = await bundle({ entryPoint: config.renderEntry });
  const composition = await selectComposition({ serveUrl, id: "Showcase", inputProps });
  const out = resolve(config.dataDir, project.id, "showcase.mp4");
  let last = -1;
  await renderMedia({
    serveUrl,
    composition,
    inputProps,
    codec: "h264",
    audioCodec: "aac",
    outputLocation: out,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== last) console.log(`  ${pct}%`);
      last = pct;
    },
  });
  console.log(`✓ ${out}\n  ${args.api}/files/${project.id}/showcase.mp4`);
}

main().catch((e: Error) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
