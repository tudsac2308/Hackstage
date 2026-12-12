import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import { mkdirSync } from "node:fs";
import { config } from "./config.js";
import { realRoutes } from "./real.js";
import { createRenderQueue } from "./render.js";
import { mockRoutes } from "./routes.js";

mkdirSync(config.dataDir, { recursive: true });
mkdirSync(config.assetsDir, { recursive: true });

const app = Fastify({ logger: { level: "info" } });

await app.register(cors, { origin: [config.webOrigin] });
await app.register(multipart, { limits: { fileSize: 200 * 1024 * 1024, files: 30 } });

// /files/{project_id}/... -> data/, /files/assets/... -> assets/
await app.register(fastifyStatic, { root: config.assetsDir, prefix: "/files/assets/" });
await app.register(fastifyStatic, {
  root: config.dataDir,
  prefix: "/files/",
  decorateReply: false,
});

app.setErrorHandler((err: { statusCode?: number; message?: string }, _req, reply) => {
  app.log.error(err);
  reply.code(err.statusCode ?? 500).send({ error: err.message ?? "Eroare internă" });
});

const renderQueue = config.mock ? undefined : createRenderQueue(app.log);
if (renderQueue) app.decorate("renderQueue", renderQueue);

await app.register(config.mock ? mockRoutes : realRoutes);

await app.listen({ port: config.port, host: "0.0.0.0" });
app.log.info(`HookLab API on :${config.port} (mock=${config.mock}, data=${config.dataDir})`);

if (renderQueue) {
  renderQueue.recover();
  void renderQueue.warmUp(); // bundle once at startup so the first clip is fast
  renderQueue.kick();
}
