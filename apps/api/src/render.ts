import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import type { FastifyBaseLogger } from "fastify";
import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { cpus } from "node:os";
import { resolve } from "node:path";
import { config } from "./config.js";
import { projectDir, store } from "./store.js";
import type { Clip, Concept, LyricLine, Project } from "./types.js";

// In-process render queue: picks `queued` clips from data/*/clips.json,
// renders them with Remotion (apps/render, composition "HookClip") and
// writes data/{project}/clips/{clip}.mp4 + .jpg thumbnail.

const COMPOSITION_ID = "HookClip";
const MIN_SEC = 3;
const MAX_SEC = 20;

interface BrollItem {
  id: string;
  file: string; // "assets/broll/x.mp4"
  kind: "broll" | "reaction";
}

// Media is loaded by headless Chrome over HTTP from this API's /files route.
const baseUrl = () => `http://localhost:${config.port}`;
const absUrl = (path: string) => (/^https?:/.test(path) ? path : `${baseUrl()}${path}`);

function loadBroll(): Map<string, string> {
  const index = resolve(config.assetsDir, "broll/index.json");
  if (!existsSync(index)) return new Map();
  const items = JSON.parse(readFileSync(index, "utf8")) as BrollItem[];
  return new Map(
    items.map((b) => [b.id, absUrl(`/files/assets/${b.file.replace(/^\/?assets\//, "")}`)]),
  );
}

// Lines overlapping the hook window, re-timed relative to hook start.
function lyricsInWindow(lyrics: LyricLine[], start: number, end: number): LyricLine[] {
  const shift = (t: number) => Math.max(0, t - start);
  return lyrics
    .filter((l) => l.end > start && l.start < end)
    .map((l) => ({
      start: shift(l.start),
      end: shift(l.end),
      text: l.text,
      ...(l.words && {
        words: l.words
          .filter((w) => w.end > start && w.start < end)
          .map((w) => ({ ...w, start: shift(w.start), end: shift(w.end) })),
      }),
    }));
}

export function buildRenderProps(project: Project, concept: Concept) {
  const hooks = project.analysis?.hooks ?? [];
  const hook = hooks.find((h) => h.id === concept.hook_id) ?? hooks[0] ?? { start: 0, end: 12 };
  const start = Math.max(0, hook.start);
  const length = Math.min(MAX_SEC, Math.max(MIN_SEC, hook.end - hook.start));
  const end = start + length;

  const broll = loadBroll();
  const pick = (ids: string[]) => ids.map((id) => broll.get(id)).filter((u): u is string => !!u);

  return {
    format: concept.format,
    audio_src: absUrl(project.audio_url),
    hook: { start, end },
    overlay_text: concept.overlay_text,
    lyrics: lyricsInWindow(project.analysis?.lyrics ?? [], start, end),
    photos: project.photos.map(absUrl),
    broll: pick(concept.broll),
    reaction_face: concept.reaction_face ? pick([concept.reaction_face])[0] : undefined,
    bpm: project.analysis?.bpm,
    style: concept.style,
  };
}

// Synchronous read-modify-write: safe across concurrent renders because
// nothing awaits between the read and the write.
function updateClip(projectId: string, clipId: string, patch: Partial<Clip>) {
  const clips = store.getClips(projectId);
  const i = clips.findIndex((c) => c.id === clipId);
  if (i < 0) return;
  clips[i] = { ...clips[i], ...patch };
  store.saveClips(projectId, clips);
}

export function createRenderQueue(log: FastifyBaseLogger) {
  const running = new Set<string>();
  let serveUrl: Promise<string> | null = null;
  const frameConcurrency =
    config.renderFrameConcurrency ||
    Math.max(1, Math.floor(cpus().length / Math.max(1, config.renderConcurrency)));
  log.info(
    `render: ${config.renderConcurrency} clips x ${frameConcurrency} frame threads, x264 ${config.renderX264Preset}`,
  );

  const getServeUrl = () => {
    if (!serveUrl) {
      log.info("render: bundling apps/render ...");
      serveUrl = bundle({ entryPoint: config.renderEntry }).then(
        (url) => {
          log.info("render: bundle ready");
          return url;
        },
        (e) => {
          serveUrl = null; // retry on next clip
          throw e;
        },
      );
    }
    return serveUrl;
  };

  async function renderClip(project: Project, clip: Clip) {
    const concept = store.getConcepts(project.id).find((c) => c.id === clip.concept_id);
    if (!concept) throw new Error(`Conceptul ${clip.concept_id} nu mai există`);

    const inputProps = buildRenderProps(project, concept);
    const outDir = resolve(projectDir(project.id), "clips");
    mkdirSync(outDir, { recursive: true });
    const videoPath = resolve(outDir, `${clip.id}.mp4`);
    const tmpPath = resolve(outDir, `${clip.id}.part.mp4`);
    const thumbPath = resolve(outDir, `${clip.id}.jpg`);

    const url = await getServeUrl();
    const composition = await selectComposition({ serveUrl: url, id: COMPOSITION_ID, inputProps });

    let lastWrite = 0;
    await renderMedia({
      serveUrl: url,
      composition,
      inputProps,
      codec: "h264",
      audioCodec: "aac",
      outputLocation: tmpPath,
      concurrency: frameConcurrency,
      x264Preset: config.renderX264Preset,
      onProgress: ({ progress }) => {
        const now = Date.now();
        if (now - lastWrite < 500) return; // throttle disk writes
        lastWrite = now;
        updateClip(project.id, clip.id, { progress: Math.min(0.95, progress) });
      },
    });
    renameSync(tmpPath, videoPath);

    await renderStill({
      serveUrl: url,
      composition,
      inputProps,
      output: thumbPath,
      frame: Math.min(45, composition.durationInFrames - 1),
      imageFormat: "jpeg",
    });

    updateClip(project.id, clip.id, {
      status: "done",
      progress: 1,
      video_url: `/files/${project.id}/clips/${clip.id}.mp4`,
      thumb_url: `/files/${project.id}/clips/${clip.id}.jpg`,
      error: undefined,
    });
  }

  function start(project: Project, clip: Clip) {
    running.add(clip.id);
    updateClip(project.id, clip.id, { status: "rendering", progress: 0 });
    const t0 = Date.now();
    renderClip(project, clip)
      .then(() => log.info(`render: ${clip.id} done in ${((Date.now() - t0) / 1000).toFixed(1)}s`))
      .catch((e: Error) => {
        log.error(`render: ${clip.id} failed: ${e.message}`);
        updateClip(project.id, clip.id, { status: "error", error: e.message.slice(0, 300) });
      })
      .finally(() => {
        running.delete(clip.id);
        kick();
      });
  }

  function kick() {
    for (const project of store.listProjects()) {
      for (const clip of store.getClips(project.id)) {
        if (running.size >= config.renderConcurrency) return;
        if (clip.status === "queued" && !running.has(clip.id)) start(project, clip);
      }
    }
  }

  // Clips left "rendering" by a crash or restart go back to the queue.
  function recover() {
    for (const project of store.listProjects()) {
      const clips = store.getClips(project.id);
      if (!clips.some((c) => c.status === "rendering")) continue;
      store.saveClips(
        project.id,
        clips.map((c) => (c.status === "rendering" ? { ...c, status: "queued" as const, progress: 0 } : c)),
      );
    }
  }

  return { kick, recover, warmUp: () => getServeUrl().catch((e) => log.error(e)) };
}
