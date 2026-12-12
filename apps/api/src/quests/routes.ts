import type { FastifyInstance, FastifyRequest } from "fastify";
import QRCode from "qrcode";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { config } from "../config.js";
import { questMaster, trivia, verifyPhoto } from "./brain.js";
import { addClient, emit } from "./events.js";
import {
  GameError,
  addShells,
  addXp,
  assertCanComplete,
  checkStationToken,
  complete,
  findPlayer,
  isActive,
  isDone,
  leaderboard,
  newId,
  now,
  playerChanged,
  playerRef,
  pushFeed,
  resetState,
  save,
  shellsOf,
  state,
  stationToken,
  toPlayer,
  toQuest,
  tokenExpiresIn,
} from "./state.js";
import type { Duel, Quest, StoredDuel, StoredQuest, Voucher } from "./types.js";

// Beach, Please! Quests API (docs/QUESTS_CONTRACTS.md §2). Always live, independent of API_MOCK.

const FALLBACK_HEADER = "x-quests-fallback";

function header(req: FastifyRequest, name: string) {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v;
}

function me(req: FastifyRequest) {
  const p = findPlayer(header(req, "x-player-id"));
  if (!p) throw new GameError(401, "Nu ești înscris. Alege un pseudonim mai întâi.");
  return p;
}

function staff(req: FastifyRequest) {
  if (header(req, "x-staff-pin") !== config.staffPin) throw new GameError(401, "PIN de staff greșit.");
}

function quest(id: string) {
  const q = state.quests.find((x) => x.id === id);
  if (!q) throw new GameError(404, "Quest-ul nu există.");
  return q;
}

function needVerification(q: StoredQuest, v: StoredQuest["verification"]) {
  if (q.verification !== v) throw new GameError(400, "Quest-ul ăsta se verifică altfel.");
}

const result = (c: ReturnType<typeof complete>, q: StoredQuest, playerId: string) => ({
  completion: c,
  quest: toQuest(q, playerId),
  player: toPlayer(findPlayer(playerId)!),
});

const publicDuel = ({ correct: _c, ...d }: StoredDuel): Duel => d;

function duel(id: string) {
  const d = state.duels.find((x) => x.id === id);
  if (!d) throw new GameError(404, "Duelul nu există.");
  return d;
}

function duelChanged(d: StoredDuel) {
  emit("duel", publicDuel(d));
  save();
}

const voucherCode = () => {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const pick = (n: number) => Array.from(randomBytes(n), (b) => a[b % a.length]).join("");
  return `BP-${pick(4)}-${pick(4)}`;
};

const photosDir = resolve(config.dataDir, "quests", "photos");

export async function questsRoutes(app: FastifyInstance) {
  // ---------- players ----------

  app.post<{ Body: { nickname?: string; avatar?: string } }>("/api/players", async (req, reply) => {
    const nickname = (req.body?.nickname ?? "").trim().slice(0, 20);
    const avatar = (req.body?.avatar ?? "🌊").trim().slice(0, 8) || "🌊";
    if (nickname.length < 2) throw new GameError(400, "Pseudonimul trebuie să aibă cel puțin 2 caractere.");
    if (state.players.some((p) => p.nickname.toLowerCase() === nickname.toLowerCase()))
      throw new GameError(409, "Pseudonimul e deja luat. Încearcă altul.");
    const p = { id: newId("p"), nickname, avatar, xp: 0, xp_day: 0, day: now().slice(0, 10), created_at: now() };
    state.players.push(p);
    save();
    reply.code(201);
    return toPlayer(p);
  });

  app.get("/api/me", async (req) => {
    const p = me(req);
    const completed = state.completions
      .filter((c) => c.player_id === p.id && c.status === "approved")
      .map((c) => c.quest_id);
    return { ...toPlayer(p), completed };
  });

  app.get<{ Params: { id: string } }>("/api/players/:id", async (req) => {
    const p = findPlayer(req.params.id);
    if (!p) throw new GameError(404, "Jucătorul nu există.");
    return toPlayer(p);
  });

  // ---------- zones + quests ----------

  app.get("/api/zones", async (req) => {
    const pid = findPlayer(header(req, "x-player-id"))?.id;
    return [...state.zones]
      .sort((a, b) => a.order - b.order)
      .map((z) => {
        const qs = state.quests.filter((q) => q.zone_id === z.id && isActive(q));
        return {
          ...z,
          quest_count: qs.length,
          ...(pid ? { done_count: qs.filter((q) => isDone(pid, q.id)).length } : {}),
        };
      });
  });

  app.get<{ Querystring: { zone?: string } }>("/api/quests", async (req) => {
    const pid = findPlayer(header(req, "x-player-id"))?.id;
    return state.quests
      .filter((q) => isActive(q) && (!req.query.zone || q.zone_id === req.query.zone))
      .sort((a, b) => Number(!!b.flash) - Number(!!a.flash))
      .map((q) => toQuest(q, pid));
  });

  app.get<{ Params: { id: string } }>("/api/quests/:id", async (req) =>
    toQuest(quest(req.params.id), findPlayer(header(req, "x-player-id"))?.id),
  );

  app.post<{ Body: { station_id?: string; token?: string } }>("/api/claim", async (req) => {
    const p = me(req);
    const station = state.stations.find((s) => s.id === req.body?.station_id);
    if (!station) throw new GameError(404, "Stația nu există.");
    if (!checkStationToken(station.id, String(req.body?.token ?? "")))
      throw new GameError(400, "QR-ul a expirat. Scanează-l din nou.");
    // A station can serve several quests over time (e.g. a flash quest on the same totem): pick the best open one.
    const candidates = state.quests
      .filter((q) => q.station_id === station.id && q.verification === "qr" && isActive(q) && !isDone(p.id, q.id))
      .sort((a, b) => Number(!!b.flash) - Number(!!a.flash));
    const q = candidates[0] ?? quest(station.quest_id);
    assertCanComplete(p, q);
    return result(complete(p, q, true), q, p.id);
  });

  app.post<{ Params: { id: string }; Body: { code?: string } }>("/api/quests/:id/code", async (req) => {
    const p = me(req);
    const q = quest(req.params.id);
    needVerification(q, "code");
    assertCanComplete(p, q);
    const ok = (req.body?.code ?? "").trim().toUpperCase() === (q.code ?? "").toUpperCase();
    if (!ok) throw new GameError(400, "Cod greșit. Mai încearcă.");
    return result(complete(p, q, true), q, p.id);
  });

  app.post<{ Params: { id: string } }>("/api/quests/:id/photo", async (req, reply) => {
    const p = me(req);
    const q = quest(req.params.id);
    needVerification(q, "photo");
    assertCanComplete(p, q);
    const file = await req.file();
    if (!file) throw new GameError(400, "Lipsește poza.");
    const buf = await file.toBuffer();
    mkdirSync(photosDir, { recursive: true });
    writeFileSync(resolve(photosDir, `${p.id}-${q.id}-${Date.now()}${extname(file.filename) || ".jpg"}`), buf);
    const { value: v, fallback } = await verifyPhoto(buf, file.mimetype, q.photo_prompt ?? q.title);
    if (fallback) reply.header(FALLBACK_HEADER, "fixture");
    return result(complete(p, q, v.ok, v.reason), q, p.id);
  });

  app.post("/api/quests/:id/clip", async () => {
    throw new GameError(501, "Quest-ul de clip vine în curând.");
  });

  // ---------- stations, staff, admin ----------

  app.get("/api/stations", async (req) => {
    staff(req);
    return state.stations;
  });

  app.get<{ Params: { id: string } }>("/api/stations/:id/token", async (req) => {
    staff(req);
    const s = state.stations.find((x) => x.id === req.params.id);
    if (!s) throw new GameError(404, "Stația nu există.");
    const token = stationToken(s.id);
    return { token, url: `/claim?s=${encodeURIComponent(s.id)}&t=${token}`, expires_in: tokenExpiresIn() };
  });

  app.post<{ Body: { player_id?: string; quest_id?: string } }>("/api/staff/confirm", async (req) => {
    staff(req);
    const p = findPlayer(req.body?.player_id);
    if (!p) throw new GameError(404, "Jucătorul nu există.");
    const q = quest(req.body?.quest_id ?? "");
    needVerification(q, "staff");
    assertCanComplete(p, q);
    return result(complete(p, q, true, "Confirmat de staff"), q, p.id);
  });

  app.get("/api/admin/codes", async (req) => {
    staff(req);
    return state.quests.filter((q) => q.code).map((q) => ({ quest_id: q.id, title: q.title, code: q.code }));
  });

  app.post<{ Body: { situation?: string } }>("/api/admin/quest-master", async (req, reply) => {
    staff(req);
    const situation = (req.body?.situation ?? "").trim();
    if (!situation) throw new GameError(400, "Descrie situația din festival.");
    const { value: drafts, fallback } = await questMaster(situation, state.zones);
    if (fallback) reply.header(FALLBACK_HEADER, "fixture");
    const start = Date.now();
    const proposals: Quest[] = drafts.map((d) => ({
      id: newId("qf"),
      title: d.title,
      description: d.description,
      category: d.category,
      rarity: d.rarity,
      verification: d.verification,
      xp: d.xp,
      shells: d.shells,
      zone_id: d.zone_id,
      spot: d.spot,
      guide: d.guide,
      ...(d.photo_prompt ? { photo_prompt: d.photo_prompt } : {}),
      ...(d.max_completions ? { max_completions: d.max_completions } : {}),
      flash: true,
      starts_at: new Date(start).toISOString(),
      ends_at: new Date(start + (d.duration_min || 15) * 60_000).toISOString(),
      completions: 0,
    }));
    return { proposals };
  });

  app.post<{ Body: Quest & { code?: string } }>("/api/admin/quests", async (req, reply) => {
    staff(req);
    const b = req.body;
    if (!b?.title || !b.zone_id || !b.verification) throw new GameError(400, "Quest incomplet.");
    if (!state.zones.some((z) => z.id === b.zone_id)) throw new GameError(400, "Zona nu există.");
    const { done: _d, ...rest } = b;
    const q: StoredQuest = { ...rest, id: b.id || newId("qf"), completions: 0, guide: b.guide ?? [] };
    if (q.verification === "qr" && !q.station_id) {
      // Reuse a totem already in that zone, else open a new station for this quest.
      const existing = state.stations.find((s) => state.quests.find((x) => x.id === s.quest_id)?.zone_id === q.zone_id);
      q.station_id = existing?.id ?? `st-${q.id}`;
      if (!existing) state.stations.push({ id: q.station_id, name: q.spot, quest_id: q.id });
    }
    if (q.verification === "code" && !q.code) q.code = randomBytes(3).toString("hex").toUpperCase();
    state.quests = state.quests.filter((x) => x.id !== q.id);
    state.quests.push(q);
    const pub = toQuest(q);
    if (q.flash) {
      emit("flash", pub);
      pushFeed("flash", `⚡ Quest flash: ${q.title}`);
    }
    save();
    reply.code(201);
    return pub;
  });

  app.post("/api/admin/reset", async (req) => {
    staff(req);
    resetState();
    return { ok: true };
  });

  // ---------- leaderboard + feed + events ----------

  app.get<{ Querystring: { scope?: string } }>("/api/leaderboard", async (req) =>
    leaderboard(req.query.scope === "all" ? "all" : "day", header(req, "x-player-id")),
  );

  app.get("/api/feed", async () => state.feed.slice(0, 30));

  app.get("/api/events", (req, reply) => {
    reply.hijack();
    reply.raw.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
      "access-control-allow-origin": "*",
    });
    reply.raw.write(`retry: 2000\n\n`);
    addClient(reply.raw);
  });

  // ---------- duels ----------

  app.post<{ Body: { opponent_id?: string; stake?: number } }>("/api/duels", async (req, reply) => {
    const p = me(req);
    const o = findPlayer(req.body?.opponent_id);
    if (!o) throw new GameError(404, "Adversarul nu există.");
    if (o.id === p.id) throw new GameError(400, "Nu te poți provoca singur.");
    const stake = Math.max(0, Math.floor(Number(req.body?.stake ?? 0)));
    if (stake > shellsOf(p.id)) throw new GameError(409, "Nu ai destule scoici pentru miza asta.");
    const { value: qs, fallback } = await trivia(5);
    if (fallback) reply.header(FALLBACK_HEADER, "fixture");
    const d: StoredDuel = {
      id: newId("d"),
      challenger: playerRef(p),
      opponent: playerRef(o),
      stake,
      status: "pending",
      questions: qs.map(({ q, options }) => ({ q, options })),
      correct: qs.map((q) => q.answer),
      answers: { [p.id]: qs.map(() => null), [o.id]: qs.map(() => null) },
      scores: { [p.id]: 0, [o.id]: 0 },
      created_at: now(),
    };
    if (stake) addShells(p.id, -stake, "duel_stake", d.id);
    state.duels.push(d);
    pushFeed("duel", `${p.avatar} ${p.nickname} l-a provocat pe ${o.avatar} ${o.nickname} la duel${stake ? ` (miză ${stake} scoici)` : ""}`);
    playerChanged(p);
    duelChanged(d);
    reply.code(201);
    return publicDuel(d);
  });

  app.get<{ Querystring: { mine?: string } }>("/api/duels", async (req) => {
    const p = me(req);
    return state.duels
      .filter((d) => d.challenger.id === p.id || d.opponent.id === p.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(publicDuel);
  });

  app.get<{ Params: { id: string } }>("/api/duels/:id", async (req) => publicDuel(duel(req.params.id)));

  app.post<{ Params: { id: string } }>("/api/duels/:id/accept", async (req) => {
    const p = me(req);
    const d = duel(req.params.id);
    if (d.opponent.id !== p.id) throw new GameError(403, "Duelul nu e pentru tine.");
    if (d.status !== "pending") throw new GameError(409, "Duelul nu mai așteaptă răspuns.");
    if (d.stake > shellsOf(p.id)) throw new GameError(409, "Nu ai destule scoici pentru miză.");
    if (d.stake) addShells(p.id, -d.stake, "duel_stake", d.id);
    d.status = "active";
    playerChanged(p);
    duelChanged(d);
    return publicDuel(d);
  });

  app.post<{ Params: { id: string } }>("/api/duels/:id/decline", async (req) => {
    const p = me(req);
    const d = duel(req.params.id);
    if (d.opponent.id !== p.id && d.challenger.id !== p.id) throw new GameError(403, "Duelul nu e al tău.");
    if (d.status !== "pending") throw new GameError(409, "Duelul a început deja.");
    d.status = "declined";
    if (d.stake) addShells(d.challenger.id, d.stake, "duel_refund", d.id);
    playerChanged(findPlayer(d.challenger.id)!);
    duelChanged(d);
    return publicDuel(d);
  });

  app.post<{ Params: { id: string }; Body: { index?: number; choice?: number } }>(
    "/api/duels/:id/answer",
    async (req) => {
      const p = me(req);
      const d = duel(req.params.id);
      if (d.status !== "active") throw new GameError(409, "Duelul nu e activ.");
      const mine = d.answers[p.id];
      if (!mine) throw new GameError(403, "Nu ești în acest duel.");
      const index = Number(req.body?.index);
      const choice = Number(req.body?.choice);
      if (!(index >= 0 && index < d.questions.length) || !(choice >= 0 && choice < 4))
        throw new GameError(400, "Răspuns invalid.");
      if (mine[index] !== null) throw new GameError(409, "Ai răspuns deja la întrebarea asta.");
      mine[index] = choice;
      const correct = d.correct[index] === choice;
      if (correct) d.scores[p.id] += 1;

      const finished = Object.values(d.answers).every((a) => a.every((x) => x !== null));
      if (finished) {
        d.status = "done";
        const [a, b] = [d.challenger.id, d.opponent.id];
        d.winner_id = d.scores[a] === d.scores[b] ? null : d.scores[a] > d.scores[b] ? a : b;
        if (d.winner_id) {
          const w = findPlayer(d.winner_id)!;
          if (d.stake) addShells(w.id, d.stake * 2, "duel_win", d.id);
          addXp(w, 30);
          const l = d.winner_id === a ? d.opponent : d.challenger;
          pushFeed("duel", `${w.avatar} ${w.nickname} l-a bătut pe ${l.avatar} ${l.nickname} la duel (${d.scores[w.id]}–${d.scores[l.id]})`);
        } else if (d.stake) {
          addShells(a, d.stake, "duel_refund", d.id);
          addShells(b, d.stake, "duel_refund", d.id);
          pushFeed("duel", `${d.challenger.avatar} ${d.challenger.nickname} și ${d.opponent.avatar} ${d.opponent.nickname} au făcut egal la duel`);
        }
        playerChanged(findPlayer(a)!);
        playerChanged(findPlayer(b)!);
      }
      duelChanged(d);
      return { correct, duel: publicDuel(d) };
    },
  );

  // ---------- rewards + vouchers ----------

  app.get("/api/rewards", async () => state.rewards);

  app.post<{ Params: { id: string } }>("/api/rewards/:id/redeem", async (req) => {
    const p = me(req);
    const r = state.rewards.find((x) => x.id === req.params.id);
    if (!r) throw new GameError(404, "Premiul nu există.");
    if (r.stock <= 0) throw new GameError(409, "S-a terminat stocul. Revine la următorul val.");
    if (state.vouchers.some((v) => v.player_id === p.id && v.reward_id === r.id))
      throw new GameError(409, "Ai luat deja acest premiu.");
    if (r.tier === "shop" && shellsOf(p.id) < r.cost) throw new GameError(409, "Nu ai destule scoici.");
    if (r.tier === "competitive") {
      const limit = r.id === "r-soundcheck" ? 10 : 50;
      if (toPlayer(p).rank_day > limit) throw new GameError(409, `Premiul e doar pentru top ${limit} al zilei.`);
    }
    if (r.tier === "guaranteed") {
      const zonesDone = new Set(
        state.completions
          .filter((c) => c.player_id === p.id && c.status === "approved")
          .map((c) => state.quests.find((q) => q.id === c.quest_id)?.zone_id),
      );
      if (zonesDone.size < 5) throw new GameError(409, `Termină quests în 5 zone (ai ${zonesDone.size}).`);
    }
    const v: Voucher = {
      code: voucherCode(),
      reward_id: r.id,
      reward_name: r.name,
      player_id: p.id,
      status: "issued",
      created_at: now(),
    };
    r.stock -= 1;
    if (r.tier === "shop" && r.cost) addShells(p.id, -r.cost, "reward", v.code);
    state.vouchers.push(v);
    pushFeed("reward", `${p.avatar} ${p.nickname} a luat ${r.emoji} ${r.name}`);
    playerChanged(p);
    return { voucher: v, player: toPlayer(p) };
  });

  app.get("/api/vouchers", async (req) => {
    const p = me(req);
    return state.vouchers.filter((v) => v.player_id === p.id);
  });

  app.get<{ Params: { code: string } }>("/api/vouchers/:code", async (req) => {
    staff(req);
    const v = state.vouchers.find((x) => x.code === req.params.code.toUpperCase());
    if (!v) throw new GameError(404, "Voucherul nu există.");
    const p = findPlayer(v.player_id);
    return { ...v, player: p ? playerRef(p) : null };
  });

  // QR codes as SVG, so web clients need no QR library: <img src="/api/qr?data=...">
  app.get<{ Querystring: { data?: string; dark?: string; light?: string } }>("/api/qr", async (req, reply) => {
    const data = req.query.data ?? "";
    if (!data || data.length > 1000) throw new GameError(400, "Parametrul data lipsește sau e prea lung.");
    const hex = (v: string | undefined, d: string) => (v && /^[0-9a-f]{6}$/i.test(v) ? `#${v}` : d);
    const svg = await QRCode.toString(data, {
      type: "svg",
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: hex(req.query.dark, "#000000"), light: hex(req.query.light, "#ffffff") },
    });
    reply.header("content-type", "image/svg+xml").header("cache-control", "public, max-age=3600");
    return svg;
  });

  app.post<{ Params: { code: string } }>("/api/vouchers/:code/use", async (req) => {
    staff(req);
    const v = state.vouchers.find((x) => x.code === req.params.code.toUpperCase());
    if (!v) throw new GameError(404, "Voucherul nu există.");
    if (v.status === "used") throw new GameError(409, `Voucher deja folosit la ${v.used_at}.`);
    v.status = "used";
    v.used_at = now();
    save();
    return v;
  });

  app.log.info(
    `Quests: ${state.quests.length} quests, ${state.zones.length} zones, ${state.players.length} players`,
  );
}
