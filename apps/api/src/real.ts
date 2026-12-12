import { ZipArchive } from "archiver";
import type { FastifyInstance, FastifyReply } from "fastify";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { brain, BrainError } from "./brain.js";
import { mediaDurationSec } from "./audio.js";
import { fixtures } from "./fixtures.js";
import { fitAnalysis } from "./hooks.js";
import { newId, projectDir, store } from "./store.js";
import type { Clip, Concept, Format, LyricLine, Metrics, Project } from "./types.js";

// Real implementation of docs/CONTRACTS.md §2: disk storage + brain proxy.
// If brain is down, analyze/concepts/next-wave fall back to fixtures and set
// the `x-hooklab-fallback: fixture` header so the UI can show it.

const AUDIO_EXT = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"]);
const PHOTO_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov"]);
const FORMATS: Format[] = ["pov", "lyric_slideshow", "meme_text", "reaction_split"];

const err = (reply: FastifyReply, code: number, message: string) =>
  reply.code(code).send({ error: message });

const fileUrl = (projectId: string, rel: string) => `/files/${projectId}/${rel}`;

export async function realRoutes(app: FastifyInstance) {
  // Logs the brain failure and marks the response as fixture-backed.
  const fallback = (reply: FastifyReply, e: unknown) => {
    if (!(e instanceof BrainError)) throw e;
    app.log.warn(`${e.message} -> using fixtures`);
    reply.header("x-hooklab-fallback", "fixture");
  };

  const withIds = (projectId: string, wave: number, list: Omit<Concept, "id" | "project_id">[]) =>
    list.map<Concept>((c) => ({
      ...c,
      id: newId(),
      project_id: projectId,
      wave,
      format: FORMATS.includes(c.format) ? c.format : "pov",
    }));

  app.get("/health", async () => ({ ok: true, mock: false }));

  // ---- Projects ----

  app.post("/api/projects", async (req, reply) => {
    if (!req.isMultipart()) return err(reply, 400, "Trimite formularul ca multipart/form-data");

    const id = newId();
    const dir = projectDir(id);
    mkdirSync(resolve(dir, "photos"), { recursive: true });

    const fields: Record<string, string> = {};
    let audioRel: string | undefined;
    const photos: string[] = [];

    for await (const part of req.parts()) {
      if (part.type === "field") {
        fields[part.fieldname] = String(part.value ?? "");
        continue;
      }
      const ext = extname(part.filename || "").toLowerCase();
      if (part.fieldname === "audio" && AUDIO_EXT.has(ext)) {
        audioRel = `song${ext}`;
        await pipeline(part.file, createWriteStream(resolve(dir, audioRel)));
      } else if (part.fieldname.startsWith("photos") && PHOTO_EXT.has(ext)) {
        const rel = `photos/${photos.length + 1}${ext}`;
        await pipeline(part.file, createWriteStream(resolve(dir, rel)));
        photos.push(fileUrl(id, rel));
      } else {
        part.file.resume(); // unknown part: drain and ignore
      }
    }

    if (!audioRel) return err(reply, 400, `Lipsește fișierul audio (${[...AUDIO_EXT].join(", ")})`);

    const project: Project = {
      id,
      title: fields.title?.trim() || "Piesă fără titlu",
      artist: fields.artist?.trim() || "Artist necunoscut",
      created_at: new Date().toISOString(),
      audio_url: fileUrl(id, audioRel),
      photos,
      status: "uploaded",
    };
    store.saveProject(project);
    // Optional pasted lyrics are kept next to the project for /analyze.
    if (fields.lyrics?.trim()) writeFileSync(resolve(dir, "lyrics.txt"), fields.lyrics);
    return project;
  });

  app.get("/api/projects", async () => store.listProjects());

  app.get<{ Params: { id: string } }>("/api/projects/:id", async (req, reply) => {
    return store.getProject(req.params.id) ?? err(reply, 404, "Proiectul nu există");
  });

  app.post<{ Params: { id: string } }>("/api/projects/:id/analyze", async (req, reply) => {
    const project = store.getProject(req.params.id);
    if (!project) return err(reply, 404, "Proiectul nu există");

    store.saveProject({ ...project, status: "analyzing" });
    const dir = projectDir(project.id);
    const audioPath = resolve(dir, project.audio_url.split("/").pop()!);
    const lyricsPath = resolve(dir, "lyrics.txt");
    const lyricsText = existsSync(lyricsPath) ? readFileSync(lyricsPath, "utf8") : undefined;

    // Real length keeps hooks inside the song (fixture hooks belong to another track).
    const duration = await mediaDurationSec(audioPath);
    let fromFixture = false;
    try {
      project.analysis = await brain.analyze(audioPath, lyricsText);
    } catch (e) {
      fallback(reply, e);
      project.analysis = fixtures.project().analysis;
      fromFixture = true;
    }
    if (project.analysis) project.analysis = fitAnalysis(project.analysis, duration, { fromFixture, lyricsText });
    project.status = project.analysis ? "analyzed" : "error";
    store.saveProject(project);
    return project;
  });

  app.patch<{ Params: { id: string }; Body: { lyrics?: LyricLine[] } }>(
    "/api/projects/:id/lyrics",
    async (req, reply) => {
      const project = store.getProject(req.params.id);
      if (!project) return err(reply, 404, "Proiectul nu există");
      if (!project.analysis) return err(reply, 409, "Rulează mai întâi analiza");
      if (!Array.isArray(req.body?.lyrics)) return err(reply, 400, "Câmpul lyrics trebuie să fie o listă");
      project.analysis.lyrics = req.body.lyrics;
      store.saveProject(project);
      return project;
    },
  );

  // ---- Concepts ----

  app.post<{
    Params: { id: string };
    Body: { n?: number; formats?: Format[]; hook_ids?: string[] };
  }>("/api/projects/:id/concepts", async (req, reply) => {
    const project = store.getProject(req.params.id);
    if (!project) return err(reply, 404, "Proiectul nu există");
    if (!project.analysis) return err(reply, 409, "Rulează mai întâi analiza");

    const n = Math.max(1, Math.min(Number(req.body?.n ?? 10), 50));
    const existing = store.getConcepts(project.id);
    const wave = existing.length ? Math.max(...existing.map((c) => c.wave)) : 1;

    let generated: Omit<Concept, "id" | "project_id">[];
    try {
      generated = await brain.concepts(project, n, req.body?.formats, req.body?.hook_ids);
    } catch (e) {
      fallback(reply, e);
      generated = fixtures.concepts().slice(0, n);
    }

    const created = withIds(project.id, wave, generated);
    store.saveConcepts(project.id, [...existing, ...created]);
    return created;
  });

  app.get<{ Params: { id: string } }>("/api/projects/:id/concepts", async (req, reply) => {
    if (!store.getProject(req.params.id)) return err(reply, 404, "Proiectul nu există");
    return store.getConcepts(req.params.id);
  });

  app.patch<{ Params: { id: string }; Body: Partial<Concept> }>(
    "/api/concepts/:id",
    async (req, reply) => {
      const found = store.findConcept(req.params.id);
      if (!found) return err(reply, 404, "Conceptul nu există");
      const { id: _i, project_id: _p, ...patch } = req.body ?? {};
      const updated = { ...found.concepts[found.index], ...patch };
      found.concepts[found.index] = updated;
      store.saveConcepts(found.projectId, found.concepts);
      return updated;
    },
  );

  // ---- Clips ----

  app.post<{ Params: { id: string }; Body: { concept_ids?: string[] } }>(
    "/api/projects/:id/render",
    async (req, reply) => {
      const project = store.getProject(req.params.id);
      if (!project) return err(reply, 404, "Proiectul nu există");
      const known = new Set(store.getConcepts(project.id).map((c) => c.id));
      const ids = (req.body?.concept_ids ?? []).filter((id) => known.has(id));
      if (!ids.length) return err(reply, 400, "Niciun concept valid de randat");

      // Clips are queued here; the Remotion worker (Pas 3) picks them up.
      const queued = ids.map<Clip>((concept_id) => ({
        id: newId(),
        concept_id,
        project_id: project.id,
        status: "queued",
        progress: 0,
      }));
      store.saveClips(project.id, [...store.getClips(project.id), ...queued]);
      app.renderQueue?.kick();
      return queued;
    },
  );

  app.get<{ Params: { id: string } }>("/api/projects/:id/clips", async (req, reply) => {
    if (!store.getProject(req.params.id)) return err(reply, 404, "Proiectul nu există");
    return store.getClips(req.params.id);
  });

  // Finished clips + captions.txt (caption and hashtags per file, ready to paste).
  app.get<{ Params: { id: string } }>("/api/projects/:id/zip", async (req, reply) => {
    const project = store.getProject(req.params.id);
    if (!project) return err(reply, 404, "Proiectul nu există");
    const concepts = new Map(store.getConcepts(project.id).map((c) => [c.id, c]));
    const done = store
      .getClips(project.id)
      .filter((c) => c.status === "done" && existsSync(resolve(projectDir(project.id), "clips", `${c.id}.mp4`)));
    if (!done.length) return err(reply, 409, "Niciun clip gata de descărcat");

    const slug = `${project.artist}-${project.title}`
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || project.id;

    const archive = new ZipArchive({ zlib: { level: 0 } }); // mp4 is already compressed
    archive.on("warning", (w: Error) => app.log.warn(w));
    archive.on("error", (e: Error) => app.log.error(e));

    const captions: string[] = [];
    done.forEach((clip, i) => {
      const c = concepts.get(clip.concept_id);
      const name = `${String(i + 1).padStart(2, "0")}-${c?.format ?? "clip"}-${clip.id}.mp4`;
      archive.file(resolve(projectDir(project.id), "clips", `${clip.id}.mp4`), { name });
      if (c) captions.push(`${name}\n${c.caption}\n${c.hashtags.map((h) => `#${h}`).join(" ")}\n`);
    });
    archive.append(captions.join("\n"), { name: "captions.txt" });
    void archive.finalize();

    return reply
      .header("content-type", "application/zip")
      .header("content-disposition", `attachment; filename="hooklab-${slug}.zip"`)
      .send(archive);
  });

  app.put<{ Params: { id: string }; Body: Partial<Metrics> }>(
    "/api/clips/:id/metrics",
    async (req, reply) => {
      const found = store.findClip(req.params.id);
      if (!found) return err(reply, 404, "Clipul nu există");
      const b = req.body ?? {};
      const num = (v: unknown) => Math.max(0, Number(v) || 0);
      const metrics: Metrics = {
        views: num(b.views),
        likes: num(b.likes),
        shares: num(b.shares),
        comments: num(b.comments),
        ...(b.avg_watch_pct !== undefined && { avg_watch_pct: Math.min(1, num(b.avg_watch_pct)) }),
        updated_at: new Date().toISOString(),
      };
      const updated = { ...found.clips[found.index], metrics };
      found.clips[found.index] = updated;
      store.saveClips(found.projectId, found.clips);
      return updated;
    },
  );

  app.post<{ Params: { id: string }; Body: { n?: number } }>(
    "/api/projects/:id/next-wave",
    async (req, reply) => {
      const project = store.getProject(req.params.id);
      if (!project) return err(reply, 404, "Proiectul nu există");
      const concepts = store.getConcepts(project.id);
      const clips = store.getClips(project.id);
      if (!clips.some((c) => c.metrics)) return err(reply, 409, "Adaugă metrici pentru cel puțin un clip");

      const n = Math.max(1, Math.min(Number(req.body?.n ?? 10), 50));
      const wave = (concepts.length ? Math.max(...concepts.map((c) => c.wave)) : 0) + 1;

      let result: Awaited<ReturnType<typeof brain.nextWave>>;
      try {
        result = await brain.nextWave(project, concepts, clips, n);
      } catch (e) {
        fallback(reply, e);
        result = fixtures.nextWave();
      }

      const created = withIds(project.id, wave, result.concepts.slice(0, n));
      store.saveConcepts(project.id, [...concepts, ...created]);
      return { insight: result.insight, concepts: created };
    },
  );
}

declare module "fastify" {
  interface FastifyInstance {
    // Set by the render worker in Pas 3.
    renderQueue?: { kick(): void };
  }
}
