import type { FastifyInstance, FastifyReply } from "fastify";
import { fixtures } from "./fixtures.js";
import type { Clip, Concept, LyricLine, Metrics } from "./types.js";

// Mock implementation of docs/CONTRACTS.md §2.
// Every route answers from contracts/fixtures; real storage, brain proxy and
// rendering replace these handlers step by step (see prompts/P1-claude-code.md).

const notFound = (reply: FastifyReply, what: string) =>
  reply.code(404).send({ error: `${what} nu există` });

export async function mockRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({ ok: true, mock: true }));

  // Projects
  app.post("/api/projects", async (req) => {
    // Drain any multipart upload so the client gets a clean response.
    if (req.isMultipart()) {
      for await (const part of req.parts()) {
        if (part.type === "file") await part.toBuffer();
      }
    }
    return { ...fixtures.project(), status: "uploaded" as const, analysis: undefined };
  });

  app.get("/api/projects", async () => [fixtures.project()]);

  app.get<{ Params: { id: string } }>("/api/projects/:id", async (req, reply) => {
    const p = fixtures.project();
    return req.params.id === p.id ? p : notFound(reply, "Proiectul");
  });

  app.post<{ Params: { id: string } }>("/api/projects/:id/analyze", async (req, reply) => {
    const p = fixtures.project();
    return req.params.id === p.id ? p : notFound(reply, "Proiectul");
  });

  app.patch<{ Params: { id: string }; Body: { lyrics: LyricLine[] } }>(
    "/api/projects/:id/lyrics",
    async (req) => {
      const p = fixtures.project();
      if (p.analysis && Array.isArray(req.body?.lyrics)) p.analysis.lyrics = req.body.lyrics;
      return p;
    },
  );

  // Concepts
  app.post<{ Params: { id: string }; Body: { n?: number } }>(
    "/api/projects/:id/concepts",
    async (req) => {
      const all = fixtures.concepts();
      const n = Math.max(1, Math.min(req.body?.n ?? all.length, all.length));
      return all.slice(0, n);
    },
  );

  app.get("/api/projects/:id/concepts", async () => fixtures.concepts());

  app.patch<{ Params: { id: string }; Body: Partial<Concept> }>(
    "/api/concepts/:id",
    async (req, reply) => {
      const c = fixtures.concepts().find((x) => x.id === req.params.id);
      return c ? { ...c, ...req.body, id: c.id } : notFound(reply, "Conceptul");
    },
  );

  // Rendering
  app.post<{ Params: { id: string }; Body: { concept_ids?: string[] } }>(
    "/api/projects/:id/render",
    async (req) => {
      const ids = req.body?.concept_ids ?? [];
      return ids.map<Clip>((concept_id, i) => ({
        id: `k${i + 1}`,
        concept_id,
        project_id: req.params.id,
        status: "queued",
        progress: 0,
      }));
    },
  );

  app.get("/api/projects/:id/clips", async () => fixtures.clips());

  app.get("/api/projects/:id/zip", async (_req, reply) =>
    reply.code(501).send({ error: "ZIP nu e disponibil în modul mock" }),
  );

  app.put<{ Params: { id: string }; Body: Omit<Metrics, "updated_at"> }>(
    "/api/clips/:id/metrics",
    async (req, reply) => {
      const clip = fixtures.clips().find((x) => x.id === req.params.id);
      if (!clip) return notFound(reply, "Clipul");
      return { ...clip, metrics: { ...req.body, updated_at: new Date().toISOString() } };
    },
  );

  app.post("/api/projects/:id/next-wave", async () => fixtures.nextWave());
}
