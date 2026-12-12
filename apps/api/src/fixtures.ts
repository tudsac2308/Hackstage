import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import type { Clip, Concept, NextWaveResponse, Project } from "./types.js";

// Re-read on every call so edits to contracts/fixtures show up without a restart.
function load<T>(name: string): T {
  return JSON.parse(readFileSync(resolve(config.fixturesDir, name), "utf8")) as T;
}

export const fixtures = {
  project: () => load<Project>("project.json"),
  concepts: () => load<Concept[]>("concepts.json"),
  clips: () => load<Clip[]>("clips.json"),
  nextWave: () => load<NextWaveResponse>("next-wave.json"),
};
