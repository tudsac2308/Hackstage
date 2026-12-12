// Demo life for Beach, Please! Quests: fake players complete quests every few seconds,
// so the big screen leaderboard and feed keep moving. Also prints the LAN URLs to open.
//
//   npm run quests:sim                      -> one action every ~4 s
//   npm run quests:sim -- --every 2 --web http://192.168.1.20:3000
//
// Uses the public HTTP API only (staff PIN from .env STAFF_PIN, default 1234).

import { networkInterfaces } from "node:os";
import { parseArgs } from "node:util";
import { config } from "../src/config.js";

const { values: args } = parseArgs({
  options: {
    api: { type: "string", default: `http://localhost:${config.port}` },
    web: { type: "string" },
    every: { type: "string", default: "4" },
  },
});

const PIN = config.staffPin;
const API = args.api!;

async function call<T>(path: string, init: RequestInit & { player?: string } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-staff-pin": PIN,
      ...(init.player ? { "x-player-id": init.player } : {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `${path} -> ${res.status}`);
  return data;
}

function lanIp() {
  for (const list of Object.values(networkInterfaces()))
    for (const i of list ?? []) if (i.family === "IPv4" && !i.internal) return i.address;
  return "localhost";
}

interface Q { id: string; verification: string; station_id?: string; done?: boolean }
interface Done { quest: { title: string }; completion: { xp: number } }

const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

async function main() {
  const ip = lanIp();
  const web = args.web ?? `http://${ip}:3000`;
  const ops = `http://${ip}:${config.port}/ops`;
  console.log(`\nBeach, Please! Quests — demo\n`);
  console.log(`  Jucători (telefon):  ${web}`);
  console.log(`  Ecran mare:          ${ops}/screen.html?web=${web}`);
  console.log(`  Quest Master:        ${ops}/admin.html?web=${web}`);
  console.log(`  Staff:               ${ops}/staff.html`);
  console.log(`  Stații QR:           ${ops}/station.html?web=${web}\n`);

  const codes = new Map((await call<{ quest_id: string; code: string }[]>("/api/admin/codes")).map((c) => [c.quest_id, c.code]));
  // Fake players near the top of the board, so their moves show on the big screen.
  const top = (await call<{ top: { player_id: string }[] }>("/api/leaderboard?scope=day")).top.slice(0, 40);
  const fakes = top.map((e) => e.player_id).filter((id) => id.startsWith("p-f"));
  if (!fakes.length) throw new Error("Niciun jucător fals în clasament (pornește API-ul cu QUESTS_RESET=1).");

  const every = Math.max(1, Number(args.every)) * 1000;
  console.log(`Simulare: o acțiune la ~${every / 1000}s, ${fakes.length} jucători falși. Ctrl+C ca să oprești.\n`);

  for (;;) {
    const player = pick(fakes);
    try {
      const quests = await call<Q[]>("/api/quests", { player });
      const q = pick(quests.filter((x) => !x.done && x.verification !== "photo" && x.verification !== "clip"));
      let r: Done | undefined;
      if (q?.verification === "qr" && q.station_id) {
        const { token } = await call<{ token: string }>(`/api/stations/${q.station_id}/token`);
        r = await call<Done>("/api/claim", { method: "POST", player, body: JSON.stringify({ station_id: q.station_id, token }) });
      } else if (q?.verification === "staff") {
        r = await call<Done>("/api/staff/confirm", { method: "POST", body: JSON.stringify({ player_id: player, quest_id: q.id }) });
      } else if (q?.verification === "code" && codes.has(q.id)) {
        r = await call<Done>(`/api/quests/${q.id}/code`, { method: "POST", player, body: JSON.stringify({ code: codes.get(q.id) }) });
      }
      if (r) console.log(`  ${player}  ${r.quest.title}  +${r.completion.xp} XP`);
    } catch (e) {
      // Locked zones and reached limits are normal; another player tries next tick.
      if (!/deblochează|deja|primii|activ/.test((e as Error).message)) console.log(`  ! ${(e as Error).message}`);
    }
    await new Promise((res) => setTimeout(res, every * (0.5 + Math.random())));
  }
}

main().catch((e: Error) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
