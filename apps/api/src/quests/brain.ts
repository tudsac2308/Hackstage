import { config } from "../config.js";
import type { QuestDraft, TriviaQuestion, Zone } from "./types.js";

// services/brain client for Quests (docs/QUESTS_CONTRACTS.md §3).
// Every call has a timeout and a fixture fallback so the live demo never blocks on AI.
// Photo checks get longer: a slow answer must not turn into "approved provisionally".

const TIMEOUT = 8_000;
const PHOTO_TIMEOUT = 15_000;

export interface Fallback<T> {
  value: T;
  fallback: boolean;
}

async function call<T>(path: string, init: RequestInit, timeout = TIMEOUT): Promise<T> {
  const res = await fetch(`${config.brainUrl}${path}`, { ...init, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`brain ${path} -> ${res.status}`);
  return (await res.json()) as T;
}

export interface PhotoVerdict {
  ok: boolean;
  confidence: number;
  reason: string;
}

export async function verifyPhoto(photo: Buffer, mime: string, prompt: string): Promise<Fallback<PhotoVerdict>> {
  try {
    const form = new FormData();
    form.append("photo", new Blob([new Uint8Array(photo)], { type: mime }), "photo.jpg");
    form.append("prompt", prompt);
    return { value: await call<PhotoVerdict>("/verify-photo", { method: "POST", body: form }, PHOTO_TIMEOUT), fallback: false };
  } catch {
    return {
      value: { ok: true, confidence: 0, reason: "Verificare AI indisponibilă, aprobat provizoriu." },
      fallback: true,
    };
  }
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export async function questMaster(situation: string, zones: Zone[]): Promise<Fallback<QuestDraft[]>> {
  try {
    const r = await call<{ quests: QuestDraft[] }>(
      "/quest-master",
      json({ situation, zones: zones.map((z) => ({ id: z.id, name: z.name })), now: new Date().toISOString(), artists_now: [] }),
    );
    const valid = r.quests.filter((q) => zones.some((z) => z.id === q.zone_id));
    if (!valid.length) throw new Error("no valid drafts");
    return { value: valid, fallback: false };
  } catch {
    return {
      value: [
        {
          title: "FLASH: Roata în 15 minute",
          description: "Food Promenade e aglomerată. Primii 100 care ajung la roata panoramică iau bonus dublu.",
          category: "explorare",
          rarity: "rare",
          verification: "qr",
          zone_id: "lunapark",
          spot: "Roata panoramică",
          guide: ["Alertă flash! Ai 15 minute.", "Lasă coada de la mâncare și fugi la roată. Primii 100 iau bonus dublu!"],
          xp: 240,
          shells: 160,
          duration_min: 15,
          max_completions: 100,
        },
      ],
      fallback: true,
    };
  }
}

export interface TriviaItem extends TriviaQuestion {
  answer: number;
}

const FALLBACK_TRIVIA: TriviaItem[] = [
  { q: "În ce stațiune are loc Beach, Please!?", options: ["Mamaia", "Costinești", "Vama Veche", "Eforie Nord"], answer: 1 },
  { q: "Cine e confirmat în line-up-ul 2027?", options: ["Travis Scott", "Lil Uzi Vert", "Drake", "Eminem"], answer: 1 },
  { q: "Câte zile ține festivalul?", options: ["3", "4", "5", "7"], answer: 2 },
  { q: "Cum se numește resortul unde are loc festivalul?", options: ["NIBIRU", "Neptun", "Saturn", "Olimp"], answer: 0 },
  { q: "Care e vârsta minimă de acces?", options: ["12", "14", "16", "18"], answer: 1 },
  { q: "Cine a fost headliner în 2024?", options: ["Travis Scott", "Kanye West", "Post Malone", "Future"], answer: 0 },
  { q: "În ce lună are loc festivalul?", options: ["Iunie", "Iulie", "August", "Septembrie"], answer: 1 },
  { q: "Ce artist apare în line-up-ul 2025, 2026 și 2027?", options: ["Yeat", "Drake", "Eminem", "Kendrick Lamar"], answer: 0 },
];

export async function trivia(n = 5): Promise<Fallback<TriviaItem[]>> {
  try {
    const r = await call<{ questions: TriviaItem[] }>(
      "/trivia",
      json({ artists: ["Lil Uzi Vert", "Yeat", "Swae Lee", "Trippie Redd", "Ken Carson"], n }),
    );
    const ok = r.questions.filter((q) => q.options?.length === 4 && q.answer >= 0 && q.answer < 4);
    if (ok.length < n) throw new Error("not enough questions");
    return { value: ok.slice(0, n), fallback: false };
  } catch {
    const shuffled = [...FALLBACK_TRIVIA].sort(() => Math.random() - 0.5);
    return { value: shuffled.slice(0, n), fallback: true };
  }
}
