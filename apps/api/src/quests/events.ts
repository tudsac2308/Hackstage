import type { ServerResponse } from "node:http";

// Server-Sent Events hub for GET /api/events (docs/QUESTS_CONTRACTS.md §2).

const clients = new Set<ServerResponse>();

export function addClient(res: ServerResponse) {
  clients.add(res);
  res.on("close", () => clients.delete(res));
}

export function emit(event: string, data: unknown) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}

// Keep proxies and phones from closing idle connections.
setInterval(() => {
  for (const res of clients) res.write(": ping\n\n");
}, 15_000).unref();

export const clientCount = () => clients.size;
