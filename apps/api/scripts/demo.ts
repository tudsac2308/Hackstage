// One command for the Beach, Please! Quests demo: starts brain (:8000), API (:4000, real
// render so the clip quest works) and the player web app (:3000), prefixes their logs,
// prints the LAN URLs and stops everything on Ctrl+C.
//
//   npm run demo                 -> keeps the saved game state
//   npm run demo -- --reset      -> fresh seed (300 fake players)
//   npm run demo -- --sim        -> also runs the demo simulator
//   DEMO_IP=192.168.1.20 npm run demo   -> force the address printed for phones

import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { lanIp } from "./lan.js";
import { config, REPO_ROOT } from "../src/config.js";

const { values: args } = parseArgs({ options: { reset: { type: "boolean" }, sim: { type: "boolean" } } });

const win = process.platform === "win32";
const brainDir = resolve(REPO_ROOT, "services/brain");
const python = [resolve(brainDir, ".venv/Scripts/python.exe"), resolve(brainDir, ".venv/bin/python")].find(existsSync) ?? "python";

const children: ChildProcess[] = [];

function start(name: string, color: number, cmd: string, argv: string[], cwd: string, env: NodeJS.ProcessEnv = {}) {
  // A shell is needed only for npm (.cmd) on Windows; it would split paths with spaces.
  const shell = win && cmd === "npm";
  const child = spawn(cmd, argv, { cwd, env: { ...process.env, ...env }, shell });
  const tag = `\x1b[${color}m${name.padEnd(5)}\x1b[0m │ `;
  const pipe = (s: NodeJS.ReadableStream) =>
    s.on("data", (b: Buffer) => b.toString().split(/\r?\n/).filter(Boolean).forEach((l) => console.log(tag + l)));
  pipe(child.stdout!);
  pipe(child.stderr!);
  child.on("exit", (code) => console.log(`${tag}oprit (cod ${code})`));
  children.push(child);
  return child;
}

async function waitFor(url: string, seconds = 60) {
  for (let i = 0; i < seconds; i++) {
    try {
      if ((await fetch(url)).ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}


function stopAll() {
  for (const c of children) {
    if (c.exitCode !== null || !c.pid) continue;
    // On Windows the shell wrapper hides the real process: kill the whole tree.
    if (win) spawn("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
    else c.kill("SIGTERM");
  }
}
process.on("SIGINT", () => {
  stopAll();
  setTimeout(() => process.exit(0), 800);
});

async function main() {
  start("brain", 35, python, ["main.py"], brainDir);
  start("api", 32, process.execPath, ["--import", "tsx", "src/server.ts"], resolve(REPO_ROOT, "apps/api"), {
    API_MOCK: "0",
    ...(args.reset ? { QUESTS_RESET: "1" } : {}),
  });
  start("web", 36, "npm", ["run", "dev"], resolve(REPO_ROOT, "apps/web"));

  const [brainOk, apiOk, webOk] = await Promise.all([
    waitFor(`${config.brainUrl}/health`),
    waitFor(`http://localhost:${config.port}/api/zones`),
    waitFor("http://localhost:3000/"),
  ]);

  const ip = lanIp();
  const web = `http://${ip}:3000`;
  const ops = `http://${ip}:${config.port}/ops`;
  const mark = (ok: boolean) => (ok ? "✓" : "✗ nu răspunde");
  console.log(`
  Beach, Please! Quests — demo pornit
    brain ${mark(brainOk)}   api ${mark(apiOk)}   web ${mark(webOk)}

    Jucători (telefon):  ${web}
    Ecran mare:          ${ops}/screen.html?web=${web}
    Quest Master:        ${ops}/admin.html?web=${web}
    Staff:               ${ops}/staff.html
    Stații QR:           ${ops}/station.html?web=${web}

    Ctrl+C oprește tot.
`);
  if (!brainOk) console.log("  ! Fără brain, API-ul folosește răspunsuri de rezervă (poze aprobate provizoriu).\n");
  // Warm Gemini up: the first call after start is the slow one, keep it out of the live demo.
  if (brainOk) {
    const t0 = Date.now();
    await fetch(`${config.brainUrl}/trivia`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ artists: [], n: 1 }),
    }).catch(() => undefined);
    console.log(`  AI încălzit în ${((Date.now() - t0) / 1000).toFixed(1)} s.\n`);
  }

  if (args.sim && apiOk) start("sim", 33, process.execPath, ["--import", "tsx", "scripts/quests-sim.ts", "--web", web], resolve(REPO_ROOT, "apps/api"));
}

main().catch((e: Error) => {
  console.error(`✗ ${e.message}`);
  stopAll();
  process.exit(1);
});
