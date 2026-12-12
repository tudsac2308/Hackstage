import {
  generateNextWaveFromMetrics,
  buildCaptionCopyText,
} from './analytics';
import {
  BROLL_VISUAL_MAP,
  INITIAL_CLIPS_BY_PROJECT,
  INITIAL_CONCEPTS_BY_PROJECT,
  INITIAL_INSIGHTS_BY_PROJECT,
  INITIAL_PROJECTS,
  STUDIO_ASSETS,
} from './fixtures';
import type {
  Clip,
  Concept,
  Format,
  LyricLine,
  Metrics,
  NextWaveResponse,
  Project,
  WaveInsight,
} from './types';
import { ALL_FORMATS } from './types';

export type ApiMode = 'mock' | 'live';

const STORAGE_KEY = 'hooklab_mock_store_v1';
const MODE_KEY = 'hooklab_api_mode_v1';

interface MockStore {
  projects: Project[];
  conceptsByProject: Record<string, Concept[]>;
  clipsByProject: Record<string, Clip[]>;
  insightsByProject: Record<string, WaveInsight | null>;
}

const DEFAULT_API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:4000';

const ENV_MOCK_DEFAULT: ApiMode =
  (import.meta.env.VITE_MOCK as string | undefined) === '0' ? 'live' : 'mock';

function getInitialStore(): MockStore {
  return {
    projects: structuredClone(INITIAL_PROJECTS),
    conceptsByProject: structuredClone(INITIAL_CONCEPTS_BY_PROJECT),
    clipsByProject: structuredClone(INITIAL_CLIPS_BY_PROJECT),
    insightsByProject: structuredClone(INITIAL_INSIGHTS_BY_PROJECT),
  };
}

function readStore(): MockStore {
  if (typeof window === 'undefined') return getInitialStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getInitialStore();
    const parsed = JSON.parse(raw) as MockStore;
    if (!Array.isArray(parsed.projects)) return getInitialStore();
    return parsed;
  } catch {
    return getInitialStore();
  }
}

function writeStore(store: MockStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Quota exceeded or unavailable storage
  }
}

export function getApiMode(): ApiMode {
  if (typeof window === 'undefined') return ENV_MOCK_DEFAULT;
  const saved = window.localStorage.getItem(MODE_KEY);
  if (saved === 'live' || saved === 'mock') return saved;
  return ENV_MOCK_DEFAULT;
}

export function setApiMode(mode: ApiMode): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(MODE_KEY, mode);
}

export function getApiBaseUrl(): string {
  return DEFAULT_API_URL.replace(/\/$/, '');
}

export function resetMockWorkspace(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function resolveMediaUrl(url?: string): string {
  if (!url) return '';
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('blob:') ||
    url.startsWith('data:') ||
    url.startsWith('/src/assets/')
  ) {
    return url;
  }
  if (getApiMode() === 'live') {
    return `${getApiBaseUrl()}${url.startsWith('/') ? '' : '/'}${url}`;
  }
  return url;
}

const delay = (ms = 240) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, init);
  if (!res.ok) {
    let message = `Eroare server (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // Ignore parse error
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

const CONCEPT_BANK: Record<
  Format,
  Array<{ overlay: string[]; caption: string; hashtags: string[]; rationale: string; broll: string[] }>
> = {
  pov: [
    {
      overlay: ['POV: e 3 dimineața și încă îi verifici story-urile'],
      caption: 'de ce mă fac așa 😭🎧',
      hashtags: ['fyp', 'pov', 'muzicaromaneasca', 'dor'],
      rationale: 'POV relatabil pe tema dorului, optimizat pentru refren melancolic.',
      broll: ['city_night_01'],
    },
    {
      overlay: ['POV: conduci pe ploaie și nu mai dai skip la piesa asta'],
      caption: 'terapie pe 4 roți 🌧️',
      hashtags: ['fyp', 'pov', 'nightdrive', 'vibes'],
      rationale: 'Scenariu universal de condus noaptea cu retenție ridicată.',
      broll: ['car_window_rain_02'],
    },
    {
      overlay: ['POV: ai șters conversația, dar știi fiecare vers pe de rost'],
      caption: 'm-a lovit fix unde trebuia 💔',
      hashtags: ['fyp', 'pov', 'relatable', 'piesenoi'],
      rationale: 'Contrast emoțional puternic în primele 2 secunde.',
      broll: ['bedroom_night_01'],
    },
  ],
  lyric_slideshow: [
    {
      overlay: [],
      caption: 'versul ăsta merită ascultat cu căștile 💔',
      hashtags: ['lyrics', 'fyp', 'muzicaromaneasca'],
      rationale: 'Versurile refrenului sunt citabile; slideshow-ul construiește recunoaștere.',
      broll: [],
    },
    {
      overlay: [],
      caption: 'dacă ai trecut prin asta, înțelegi fiecare cuvânt 🎧',
      hashtags: ['lyrics', 'fyp', 'piesenoi', 'dor'],
      rationale: 'Portretele artistului cu Ken Burns cresc atașamentul de brand.',
      broll: [],
    },
  ],
  meme_text: [
    {
      overlay: ['dă tag cuiva care a plecat', 'și a luat vara cu el'],
      caption: 'tag-uiește-l fără context 👇',
      hashtags: ['tag', 'fyp', 'relatable'],
      rationale: 'Format „tag someone” care accelerează share-urile și comentariile.',
      broll: ['beach_sunset_03'],
    },
    {
      overlay: ['eu zicând „e doar o piesă”', 'tot eu la al 14-lea replay:'],
      caption: 'nu pot să mă opresc 😭🔥',
      hashtags: ['meme', 'fyp', 'muzicaromaneasca'],
      rationale: 'Auto-ironie TikTok nativă, perfectă pentru rewatch-uri.',
      broll: ['city_night_01'],
    },
  ],
  reaction_split: [
    {
      overlay: ['când auzi drop-ul prima dată pe căști'],
      caption: 'nu mă așteptam la intrarea asta 🤯',
      hashtags: ['reaction', 'fyp', 'drop'],
      rationale: 'Reacția autentică în split-screen menține privitorul până la drop.',
      broll: [],
    },
    {
      overlay: ['reacția prietenului meu când i-am pus piesa asta'],
      caption: 'a cerut link-ul după 5 secunde ⚡',
      hashtags: ['reaction', 'fyp', 'piesenoi'],
      rationale: 'Validare socială vizuală care stimulează salvările.',
      broll: [],
    },
  ],
};

function makeId(prefix: string): string {
  return `${prefix}${Math.random().toString(36).slice(2, 7)}`;
}

// ============================================================================
// Public HookLab API Client (mirrors docs/CONTRACTS.md §2)
// ============================================================================

export async function listProjects(): Promise<Project[]> {
  if (getApiMode() === 'live') {
    return fetchJson<Project[]>('/api/projects');
  }
  await delay(180);
  return readStore().projects;
}

export async function getProject(id: string): Promise<Project> {
  if (getApiMode() === 'live') {
    return fetchJson<Project>(`/api/projects/${encodeURIComponent(id)}`);
  }
  await delay(160);
  const project = readStore().projects.find((p) => p.id === id);
  if (!project) throw new Error('Proiectul nu a fost găsit.');
  return project;
}

export async function createProject(params: {
  title: string;
  artist: string;
  lyrics?: string;
  audioFile?: File | null;
  photoFiles?: File[];
  demoPreset?: boolean;
}): Promise<Project> {
  if (getApiMode() === 'live') {
    const form = new FormData();
    form.append('title', params.title.trim());
    form.append('artist', params.artist.trim());
    if (params.lyrics?.trim()) form.append('lyrics', params.lyrics.trim());
    if (params.audioFile) form.append('audio', params.audioFile);
    for (const photo of params.photoFiles ?? []) {
      form.append('photos', photo);
    }
    return fetchJson<Project>('/api/projects', { method: 'POST', body: form });
  }

  await delay(320);
  const store = readStore();
  const id = makeId('p_');
  const audioUrl = params.audioFile ? URL.createObjectURL(params.audioFile) : `/files/${id}/song.mp3`;

  const photoUrls: string[] = [];
  if (params.photoFiles && params.photoFiles.length > 0) {
    for (const file of params.photoFiles.slice(0, 6)) {
      photoUrls.push(URL.createObjectURL(file));
    }
  } else {
    photoUrls.push(
      STUDIO_ASSETS.artistPortrait,
      STUDIO_ASSETS.brollSunsetSea,
      STUDIO_ASSETS.brollCityNight,
    );
  }

  const created: Project = {
    id,
    title: params.title.trim(),
    artist: params.artist.trim(),
    created_at: new Date().toISOString(),
    audio_url: audioUrl,
    photos: photoUrls,
    status: 'uploaded',
  };

  store.projects = [created, ...store.projects];
  store.conceptsByProject[id] = [];
  store.clipsByProject[id] = [];
  store.insightsByProject[id] = null;
  writeStore(store);

  // Remember custom lyrics text in session so analyzeProject can use it
  if (typeof window !== 'undefined' && params.lyrics?.trim()) {
    window.sessionStorage.setItem(`hooklab_lyrics_${id}`, params.lyrics.trim());
  }

  return created;
}

export async function analyzeProject(id: string): Promise<Project> {
  if (getApiMode() === 'live') {
    return fetchJson<Project>(`/api/projects/${encodeURIComponent(id)}/analyze`, {
      method: 'POST',
    });
  }

  await delay(650);
  const store = readStore();
  const idx = store.projects.findIndex((p) => p.id === id);
  if (idx < 0) throw new Error('Proiectul nu există.');

  const customLyricsRaw =
    typeof window !== 'undefined'
      ? window.sessionStorage.getItem(`hooklab_lyrics_${id}`)
      : null;

  const customLines: LyricLine[] = customLyricsRaw
    ? customLyricsRaw
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 8)
        .map((text, i) => ({
          start: Number((46 + i * 3.8).toFixed(1)),
          end: Number((46 + (i + 1) * 3.8).toFixed(1)),
          text,
        }))
    : [
        { start: 12.0, end: 16.2, text: 'Luminile se sting pe bulevardul gol' },
        { start: 46.0, end: 50.1, text: 'Ne prinde dimineața cu muzica la maxim' },
        { start: 50.2, end: 54.4, text: 'Și tot ce nu ne-am spus rămâne în refren' },
        { start: 54.5, end: 58.6, text: 'Nu mai dăm înapoi, lăsăm noaptea să ardă' },
      ];

  const hookLyrics = customLines.slice(0, 3).map((l) => l.text).join(' / ');
  const analyzed: Project = {
    ...store.projects[idx],
    status: 'analyzed',
    analysis: {
      duration: 184.0,
      bpm: 112,
      mood: ['nocturn', 'melancolic', 'energetic'],
      themes: ['nopți de oraș', 'emoție', 'refren viral'],
      language: 'ro',
      waveform: [
        0.14, 0.2, 0.28, 0.36, 0.44, 0.58, 0.76, 0.91, 0.94, 0.86, 0.64, 0.52,
        0.48, 0.66, 0.85, 0.92, 0.82, 0.61, 0.39, 0.22,
      ],
      lyrics: customLines,
      hooks: [
        {
          id: 'h1',
          start: 46.0,
          end: 58.6,
          score: 0.94,
          label: 'refren',
          lyrics: hookLyrics,
        },
        {
          id: 'h2',
          start: 108.0,
          end: 119.0,
          score: 0.82,
          label: 'drop',
          lyrics: customLines[customLines.length - 1]?.text ?? '',
        },
        {
          id: 'h3',
          start: 12.0,
          end: 21.0,
          score: 0.65,
          label: 'intro vocal',
          lyrics: customLines[0]?.text ?? '',
        },
      ],
    },
  };

  store.projects[idx] = analyzed;
  writeStore(store);
  return analyzed;
}

export async function patchLyrics(id: string, lyrics: LyricLine[]): Promise<Project> {
  if (getApiMode() === 'live') {
    return fetchJson<Project>(`/api/projects/${encodeURIComponent(id)}/lyrics`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lyrics }),
    });
  }

  await delay(200);
  const store = readStore();
  const idx = store.projects.findIndex((p) => p.id === id);
  if (idx < 0 || !store.projects[idx].analysis) {
    throw new Error('Proiectul nu are încă o analiză activă.');
  }
  store.projects[idx].analysis!.lyrics = lyrics;
  writeStore(store);
  return store.projects[idx];
}

export async function listConcepts(projectId: string): Promise<Concept[]> {
  if (getApiMode() === 'live') {
    return fetchJson<Concept[]>(`/api/projects/${encodeURIComponent(projectId)}/concepts`);
  }
  await delay(160);
  return readStore().conceptsByProject[projectId] ?? [];
}

export async function generateConcepts(
  projectId: string,
  params: { n: number; formats?: Format[]; hook_ids?: string[] },
): Promise<Concept[]> {
  if (getApiMode() === 'live') {
    return fetchJson<Concept[]>(`/api/projects/${encodeURIComponent(projectId)}/concepts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
  }

  await delay(480);
  const store = readStore();
  const project = store.projects.find((p) => p.id === projectId);
  if (!project || !project.analysis) {
    throw new Error('Rulează analiza piesei înainte de a genera concepte.');
  }

  const formats = params.formats?.length ? params.formats : ALL_FORMATS;
  const hookIds = params.hook_ids?.length
    ? params.hook_ids
    : project.analysis.hooks.map((h) => h.id);
  const existing = store.conceptsByProject[projectId] ?? [];
  const currentWave = existing.length ? Math.max(...existing.map((c) => c.wave)) : 1;

  const created: Concept[] = Array.from({ length: params.n }, (_, i) => {
    const fmt = formats[i % formats.length];
    const hookId = hookIds[i % hookIds.length] ?? 'h1';
    const bank = CONCEPT_BANK[fmt];
    const tpl = bank[i % bank.length];
    const variationSuffix = i >= bank.length ? ` (#${i + 1})` : '';
    return {
      id: makeId('c_'),
      project_id: projectId,
      wave: currentWave,
      format: fmt,
      hook_id: hookId,
      overlay_text: tpl.overlay.map((line, lineIdx) =>
        lineIdx === 0 && variationSuffix ? `${line}${variationSuffix}` : line,
      ),
      caption: tpl.caption,
      hashtags: [...tpl.hashtags],
      broll: [...tpl.broll],
      ...(fmt === 'reaction_split' ? { reaction_face: 'reaction_shock_01' } : {}),
      style: {
        font: fmt === 'lyric_slideshow' ? 'serif' : 'tiktok',
        text_position: fmt === 'pov' ? 'center' : 'top',
        theme: fmt === 'meme_text' ? 'light' : 'dark',
      },
      rationale: tpl.rationale,
    };
  });

  store.conceptsByProject[projectId] = [...created, ...existing];
  writeStore(store);
  return created;
}

export async function patchConcept(
  conceptId: string,
  patch: Partial<Concept>,
): Promise<Concept> {
  if (getApiMode() === 'live') {
    return fetchJson<Concept>(`/api/concepts/${encodeURIComponent(conceptId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  }

  await delay(180);
  const store = readStore();
  for (const [projectId, list] of Object.entries(store.conceptsByProject)) {
    const idx = list.findIndex((c) => c.id === conceptId);
    if (idx >= 0) {
      const updated: Concept = {
        ...list[idx],
        ...patch,
        id: list[idx].id,
        project_id: projectId,
      };
      list[idx] = updated;
      writeStore(store);
      return updated;
    }
  }
  throw new Error('Conceptul nu a fost găsit.');
}

export async function listClips(projectId: string, advanceMockRender = false): Promise<Clip[]> {
  if (getApiMode() === 'live') {
    return fetchJson<Clip[]>(`/api/projects/${encodeURIComponent(projectId)}/clips`);
  }

  await delay(140);
  const store = readStore();
  const clips = store.clipsByProject[projectId] ?? [];
  const concepts = store.conceptsByProject[projectId] ?? [];
  const conceptMap = new Map(concepts.map((c) => [c.id, c]));

  if (advanceMockRender) {
    let changed = false;
    let activeRendering = clips.filter((c) => c.status === 'rendering').length;

    const updated = clips.map((clip) => {
      if (clip.status === 'rendering') {
        changed = true;
        const nextProgress = Number(Math.min(1, clip.progress + 0.34).toFixed(2));
        if (nextProgress >= 1) {
          const concept = conceptMap.get(clip.concept_id);
          const thumb =
            (concept?.broll[0] && BROLL_VISUAL_MAP[concept.broll[0]]) ||
            (concept?.format === 'reaction_split'
              ? STUDIO_ASSETS.brollReaction
              : STUDIO_ASSETS.artistPortrait);
          return {
            ...clip,
            status: 'done' as const,
            progress: 1,
            thumb_url: clip.thumb_url || thumb,
          };
        }
        return { ...clip, progress: nextProgress };
      }

      if (clip.status === 'queued' && activeRendering < 2) {
        activeRendering += 1;
        changed = true;
        return { ...clip, status: 'rendering' as const, progress: 0.24 };
      }

      return clip;
    });

    if (changed) {
      store.clipsByProject[projectId] = updated;
      writeStore(store);
      return updated;
    }
  }

  return clips;
}

export async function renderConcepts(
  projectId: string,
  conceptIds: string[],
): Promise<Clip[]> {
  if (getApiMode() === 'live') {
    return fetchJson<Clip[]>(`/api/projects/${encodeURIComponent(projectId)}/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ concept_ids: conceptIds }),
    });
  }

  await delay(260);
  const store = readStore();
  const concepts = store.conceptsByProject[projectId] ?? [];
  const conceptMap = new Map(concepts.map((c) => [c.id, c]));
  const existing = store.clipsByProject[projectId] ?? [];

  const queued: Clip[] = conceptIds.map((conceptId, idx) => {
    const concept = conceptMap.get(conceptId);
    const thumb =
      (concept?.broll[0] && BROLL_VISUAL_MAP[concept.broll[0]]) ||
      (concept?.format === 'reaction_split'
        ? STUDIO_ASSETS.brollReaction
        : STUDIO_ASSETS.artistPortrait);
    return {
      id: makeId('k_'),
      concept_id: conceptId,
      project_id: projectId,
      status: idx < 2 ? 'rendering' : 'queued',
      progress: idx < 2 ? 0.18 : 0,
      thumb_url: thumb,
    };
  });

  store.clipsByProject[projectId] = [...queued, ...existing];
  writeStore(store);
  return queued;
}

export async function putClipMetrics(
  clipId: string,
  metrics: Omit<Metrics, 'updated_at'>,
): Promise<Clip> {
  if (getApiMode() === 'live') {
    return fetchJson<Clip>(`/api/clips/${encodeURIComponent(clipId)}/metrics`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metrics),
    });
  }

  await delay(180);
  const store = readStore();
  for (const list of Object.values(store.clipsByProject)) {
    const idx = list.findIndex((c) => c.id === clipId);
    if (idx >= 0) {
      const updated: Clip = {
        ...list[idx],
        metrics: {
          ...metrics,
          updated_at: new Date().toISOString(),
        },
      };
      list[idx] = updated;
      writeStore(store);
      return updated;
    }
  }
  throw new Error('Clipul nu a fost găsit.');
}

export async function generateNextWave(
  projectId: string,
  n = 4,
): Promise<NextWaveResponse> {
  if (getApiMode() === 'live') {
    return fetchJson<NextWaveResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/next-wave`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ n }),
      },
    );
  }

  await delay(520);
  const store = readStore();
  const project = store.projects.find((p) => p.id === projectId);
  if (!project) throw new Error('Proiectul nu a fost găsit.');
  const concepts = store.conceptsByProject[projectId] ?? [];
  const clips = store.clipsByProject[projectId] ?? [];
  if (!clips.some((c) => c.metrics)) {
    throw new Error('Introdu metrici pentru cel puțin un clip înainte de a genera valul următor.');
  }

  const result = generateNextWaveFromMetrics(project, concepts, clips, n);
  store.conceptsByProject[projectId] = [...result.concepts, ...concepts];
  store.insightsByProject[projectId] = result.insight;
  writeStore(store);
  return result;
}

export function getStoredInsight(projectId: string): WaveInsight | null {
  return readStore().insightsByProject[projectId] ?? null;
}

export function getTotalTrackedViews(): number {
  const store = readStore();
  return Object.values(store.clipsByProject)
    .flat()
    .reduce((sum, clip) => sum + (clip.metrics?.views ?? 0), 0);
}

export async function downloadProjectZip(project: Project, clips: Clip[], concepts: Concept[]): Promise<void> {
  if (getApiMode() === 'live') {
    const res = await fetch(`${getApiBaseUrl()}/api/projects/${encodeURIComponent(project.id)}/zip`);
    if (!res.ok) {
      throw new Error('Arhiva ZIP nu este încă disponibilă pe server.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hooklab-${project.id}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return;
  }

  // In mock mode, package a clean ready-to-post captions & clip manifest bundle
  const conceptMap = new Map(concepts.map((c) => [c.id, c]));
  const doneClips = clips.filter((c) => c.status === 'done');
  const lines = doneClips.map((clip, i) => {
    const c = conceptMap.get(clip.concept_id);
    return [
      `=== ${String(i + 1).padStart(2, '0')} · ${c?.format.toUpperCase() ?? 'CLIP'} (${clip.id}) ===`,
      `Hook: ${c?.hook_id ?? 'h1'} · Val ${c?.wave ?? 1}`,
      c?.overlay_text.length ? `Text overlay: ${c.overlay_text.join(' / ')}` : 'Text overlay: Versuri sincronizate',
      `Caption:\n${c ? buildCaptionCopyText(c) : ''}`,
      '',
    ].join('\n');
  });

  const content = [
    `HookLab Export — ${project.artist} – ${project.title}`,
    `Clipuri pregătite: ${doneClips.length}`,
    `Exportat la: ${new Date().toLocaleString('ro-RO')}`,
    '',
    ...lines,
  ].join('\n');

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hooklab-${project.id}-captions-pack.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
