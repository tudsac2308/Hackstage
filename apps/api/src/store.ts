import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import type { Clip, Concept, Project } from "./types.js";

// File-based storage: data/{project_id}/{project,concepts,clips}.json.
// Single process, so per-file atomic writes (tmp + rename) are enough.

export const newId = () => randomUUID().replace(/-/g, "").slice(0, 8);

export const projectDir = (id: string) => resolve(config.dataDir, id);

function readJson<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function writeJson(path: string, value: unknown) {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2));
  renameSync(tmp, path);
}

const file = (id: string, name: string) => resolve(projectDir(id), name);
const safeId = (id: string) => /^[A-Za-z0-9_-]{1,64}$/.test(id);

export const store = {
  listProjects(): Project[] {
    if (!existsSync(config.dataDir)) return [];
    return readdirSync(config.dataDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(file(d.name, "project.json")))
      .map((d) => readJson<Project>(file(d.name, "project.json"), null as never))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  getProject(id: string): Project | undefined {
    if (!safeId(id)) return undefined;
    return readJson<Project | undefined>(file(id, "project.json"), undefined);
  },

  saveProject(p: Project) {
    mkdirSync(projectDir(p.id), { recursive: true });
    writeJson(file(p.id, "project.json"), p);
  },

  getConcepts(projectId: string): Concept[] {
    if (!safeId(projectId)) return [];
    return readJson<Concept[]>(file(projectId, "concepts.json"), []);
  },

  saveConcepts(projectId: string, concepts: Concept[]) {
    writeJson(file(projectId, "concepts.json"), concepts);
  },

  // Concept/clip ids are globally unique, so look them up across projects.
  findConcept(conceptId: string): { projectId: string; concepts: Concept[]; index: number } | undefined {
    for (const p of this.listProjects()) {
      const concepts = this.getConcepts(p.id);
      const index = concepts.findIndex((c) => c.id === conceptId);
      if (index >= 0) return { projectId: p.id, concepts, index };
    }
    return undefined;
  },

  getClips(projectId: string): Clip[] {
    if (!safeId(projectId)) return [];
    return readJson<Clip[]>(file(projectId, "clips.json"), []);
  },

  saveClips(projectId: string, clips: Clip[]) {
    writeJson(file(projectId, "clips.json"), clips);
  },

  findClip(clipId: string): { projectId: string; clips: Clip[]; index: number } | undefined {
    for (const p of this.listProjects()) {
      const clips = this.getClips(p.id);
      const index = clips.findIndex((c) => c.id === clipId);
      if (index >= 0) return { projectId: p.id, clips, index };
    }
    return undefined;
  },
};
