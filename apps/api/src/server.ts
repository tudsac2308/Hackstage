import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";
import { realRoutes } from "./real.js";
import { createRenderQueue } from "./render.js";
import { mockRoutes } from "./routes.js";
import { clipRoutes } from "./quests/clip.js";
import { questsRoutes } from "./quests/routes.js";

mkdirSync(config.dataDir, { recursive: true });
mkdirSync(config.assetsDir, { recursive: true });

const app = Fastify({ logger: { level: "info" } });

// Phones reach the API through the web dev proxy, but LAN/tunnel origins vary during the demo.
await app.register(cors, { origin: true });
await app.register(multipart, { limits: { fileSize: 200 * 1024 * 1024, files: 30 } });

// /files/{project_id}/... -> data/, /files/assets/... -> assets/
await app.register(fastifyStatic, { root: config.assetsDir, prefix: "/files/assets/" });
await app.register(fastifyStatic, {
  root: config.dataDir,
  prefix: "/files/",
  decorateReply: false,
});

// Operations screens for the Quests demo (big screen, station QR, staff, admin): /ops/*.html
await app.register(fastifyStatic, {
  root: resolve(dirname(fileURLToPath(import.meta.url)), "../public/ops"),
  prefix: "/ops/",
  decorateReply: false,
});

app.setErrorHandler((err: { statusCode?: number; message?: string }, _req, reply) => {
  app.log.error(err);
  reply.code(err.statusCode ?? 500).send({ error: err.message ?? "Eroare internă" });
});

const renderQueue = config.mock ? undefined : createRenderQueue(app.log);
if (renderQueue) app.decorate("renderQueue", renderQueue);

await app.register(config.mock ? mockRoutes : realRoutes);
await app.register(questsRoutes); // Beach, Please! Quests, always live
await app.register(clipRoutes); // clip quest -> HookLab render (needs API_MOCK=0)

await app.listen({ port: config.port, host: "0.0.0.0" });
app.log.info(`HookLab API on :${config.port} (mock=${config.mock}, data=${config.dataDir})`);

if (renderQueue) {
  renderQueue.recover();
  void renderQueue.warmUp(); // bundle once at startup so the first clip is fast
  renderQueue.kick();
}
