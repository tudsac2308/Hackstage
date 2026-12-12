import type { FastifyInstance } from "fastify";
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { mediaDurationSec } from "../audio.js";
import { REPO_ROOT } from "../config.js";
import { fixtures } from "../fixtures.js";
import { fitAnalysis } from "../hooks.js";
import { newId as hooklabId, projectDir, store } from "../store.js";
import type { Clip, Concept, Project } from "../types.js";
import { emit } from "./events.js";
import { GameError, assertCanComplete, complete, findPlayer, pushFeed, save, state, toPlayer, toQuest } from "./state.js";

// Clip quest: the player's photos/videos + the festival song -> one vertical TikTok clip,
// rendered by the HookLab pipeline (apps/render). Points are paid on upload; the clip
// arrives later through the SSE event `clip` and GET /api/clips.

const MEDIA_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov"]);
const MAX_FILES = 6;

export interface ClipJob {
  player_id: string;
  quest_id: string;
  project_id: string;
  clip_id: string;
  notified: boolean;
  created_at: string;
}

interface Song {
  dir: string;
  title: string;
  artist: string;
}

/** Festival song for clip quests: QUESTS_CLIP_SONG (folder with song.mp3 + meta.json), default the 5GANG seed. */
function song(): Song {
  const dir = resolve(REPO_ROOT, process.env.QUESTS_CLIP_SONG || "data/seed/5gang-sos-focuri");
  const meta = existsSync(resolve(dir, "meta.json"))
    ? (JSON.parse(readFileSync(resolve(dir, "meta.json"), "utf8")) as { title?: string; artist?: string })
    : {};
  return { dir, title: meta.title ?? "Piesa festivalului", artist: meta.artist ?? "Beach, Please!" };
}

/** Reuses the analysis of an already analyzed project with the same song, so the clip skips the slow brain call. */
async function analysisFor(s: Song, audioPath: string): Promise<Project["analysis"]> {
  const known = store
    .listProjects()
    .find((p) => p.analysis?.hooks.length && p.title === s.title && p.artist === s.artist);
  if (known?.analysis) return known.analysis;
  return fitAnalysis(fixtures.project().analysis!, await mediaDurationSec(audioPath), { fromFixture: true });
}

const POV_TEXTS = [
  "POV: ești în fața scenei la Beach, Please!",
  "POV: refrenul ăsta la Costinești",
  "POV: vara ta are deja coloană sonoră",
];

function jobs(): ClipJob[] {
  const s = state as typeof state & { clipJobs?: ClipJob[] };
  return (s.clipJobs ??= []);
}

export async function clipRoutes(app: FastifyInstance) {
  app.post<{ Params: { id: string } }>("/api/quests/:id/clip", async (req) => {
    const p = findPlayer(req.headers["x-player-id"] as string | undefined);
    if (!p) throw new GameError(401, "Nu ești înscris. Alege un pseudonim mai întâi.");
    const q = state.quests.find((x) => x.id === req.params.id);
    if (!q) throw new GameError(404, "Quest-ul nu există.");
    if (q.verification !== "clip") throw new GameError(400, "Quest-ul ăsta se verifică altfel.");
    assertCanComplete(p, q);
    const queue = app.renderQueue;
    if (!queue) throw new GameError(503, "Randarea clipurilor e oprită (pornește API-ul cu API_MOCK=0).");
    if (!req.isMultipart()) throw new GameError(400, "Trimite pozele sau video-ul ca multipart/form-data.");

    const s = song();
    const audioSrc = resolve(s.dir, "song.mp3");
    if (!existsSync(audioSrc)) throw new GameError(500, "Piesa pentru clipuri lipsește de pe server.");

    // 1. HookLab project with the player's media
    const id = hooklabId();
    const dir = projectDir(id);
    mkdirSync(resolve(dir, "photos"), { recursive: true });
    const photos: string[] = [];
    for await (const part of req.parts()) {
      if (part.type !== "file") continue;
      const ext = extname(part.filename || "").toLowerCase();
      if (!MEDIA_EXT.has(ext) || photos.length >= MAX_FILES) {
        part.file.resume();
        continue;
      }
      const rel = `photos/${photos.length + 1}${ext}`;
      await pipeline(part.file, createWriteStream(resolve(dir, rel)));
      photos.push(`/files/${id}/${rel}`);
    }
    if (!photos.length) throw new GameError(400, "Urcă cel puțin o poză sau un video (jpg, png, mp4, mov).");

    copyFileSync(audioSrc, resolve(dir, "song.mp3"));
    const project: Project = {
      id,
      title: s.title,
      artist: s.artist,
      created_at: new Date().toISOString(),
      audio_url: `/files/${id}/song.mp3`,
      photos,
      status: "analyzed",
      analysis: await analysisFor(s, resolve(dir, "song.mp3")),
    };
    store.saveProject(project);

    // 2. One POV concept over the main hook, captioned for the festival
    const concept: Concept = {
      id: hooklabId(),
      project_id: id,
      wave: 1,
      format: "pov",
      hook_id: project.analysis?.hooks[0]?.id ?? "h1",
      overlay_text: [POV_TEXTS[Math.floor(Math.random() * POV_TEXTS.length)]],
      caption: `${s.artist} – ${s.title} la Beach, Please! 🌊 făcut de ${p.nickname}`,
      hashtags: ["beachplease", "costinesti", "festival", "fyp"],
      broll: [],
      style: { font: "tiktok", text_position: "top", theme: "dark" },
      rationale: "Quest de clip: media jucătorului peste refren.",
    };
    store.saveConcepts(id, [concept]);

    // 3. Queue the render
    const clip: Clip = { id: hooklabId(), concept_id: concept.id, project_id: id, status: "queued", progress: 0 };
    store.saveClips(id, [clip]);
    queue.kick();

    // 4. Pay the quest now; the clip follows
    const completion = complete(p, q, true, "Clipul tău se randează");
    jobs().push({ player_id: p.id, quest_id: q.id, project_id: id, clip_id: clip.id, notified: false, created_at: completion.created_at });
    save();
    return { completion, quest: toQuest(q, p.id), player: toPlayer(p), project_id: id, clip };
  });

  // The player's clips from clip quests, newest first.
  app.get("/api/clips", async (req) => {
    const p = findPlayer(req.headers["x-player-id"] as string | undefined);
    if (!p) throw new GameError(401, "Nu ești înscris. Alege un pseudonim mai întâi.");
    return jobs()
      .filter((j) => j.player_id === p.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((j) => ({ ...j, clip: store.getClips(j.project_id).find((c) => c.id === j.clip_id) ?? null }));
  });

  // Watch queued clips; announce each one once it is done (or failed).
  const timer = setInterval(() => {
    for (const j of jobs()) {
      if (j.notified) continue;
      const clip = store.getClips(j.project_id).find((c) => c.id === j.clip_id);
      if (!clip || (clip.status !== "done" && clip.status !== "error")) continue;
      j.notified = true;
      emit("clip", { player_id: j.player_id, project_id: j.project_id, clip });
      const p = findPlayer(j.player_id);
      if (p && clip.status === "done") pushFeed("completion", `🎬 ${p.avatar} ${p.nickname} și-a primit clipul de festival`);
      save();
    }
  }, 3000);
  timer.unref();
  app.addHook("onClose", async () => clearInterval(timer));
}
