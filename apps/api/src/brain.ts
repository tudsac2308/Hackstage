import { config } from "./config.js";
import type { Clip, Concept, Format, NextWaveResponse, Project, SongAnalysis } from "./types.js";

// Client for services/brain (docs/CONTRACTS.md §3).

export class BrainError extends Error {}

async function post<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${config.brainUrl}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new BrainError(`brain ${path} unreachable: ${(err as Error).message}`);
  }
  if (!res.ok) {
    throw new BrainError(`brain ${path} -> ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  return (await res.json()) as T;
}

type BrainConcept = Omit<Concept, "id" | "project_id">;

export const brain = {
  analyze: (audio_path: string, lyrics_text?: string) =>
    post<SongAnalysis>("/analyze", { audio_path, lyrics_text }, 180_000),

  concepts: (project: Project, n: number, formats?: Format[], hook_ids?: string[]) =>
    post<BrainConcept[]>("/concepts", { project, n, formats, hook_ids }, 120_000),

  nextWave: (project: Project, concepts: Concept[], clips: Clip[], n: number) =>
    post<{ insight: NextWaveResponse["insight"]; concepts: BrainConcept[] }>(
      "/next-wave",
      { project, concepts, clips, n },
      120_000,
    ),
};
