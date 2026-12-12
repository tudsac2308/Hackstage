import type {
  Clip,
  Concept,
  Format,
  Hook,
  NextWaveResponse,
  Project,
} from './types';
import { ALL_FORMATS, FORMAT_META } from './types';

export interface FormatPerformanceDatum {
  format: Format;
  label: string;
  avgViews: number;
  avgWatchPct: number;
  totalViews: number;
  clipCount: number;
  isBest: boolean;
}

export interface HookPerformanceDatum {
  hookId: string;
  label: string;
  avgViews: number;
  avgWatchPct: number;
  clipCount: number;
  isBest: boolean;
}

export interface NewProjectValidationResult {
  valid: boolean;
  errors: {
    title?: string;
    artist?: string;
    audio?: string;
  };
}

/** Formats float seconds into mm:ss with zero-padded seconds. */
export function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/** Formats large metrics compactly (e.g., 12400 -> "12,4K", 1200000 -> "1,2M"). */
export function formatCompactNumber(value: number): string {
  const n = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (n >= 1_000) {
    return `${(n / 1_000).toFixed(1).replace('.', ',')}K`;
  }
  return Math.round(n).toLocaleString('ro-RO');
}

/** Smoothly upsamples or resamples a waveform array to targetCount bars in [0.08, 1]. */
export function computeWaveformSamples(raw: number[], targetCount = 96): number[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return Array.from({ length: targetCount }, (_, i) => {
      const wave = 0.25 + 0.55 * Math.abs(Math.sin(i * 0.18) * Math.cos(i * 0.07));
      return Number(Math.min(1, Math.max(0.08, wave)).toFixed(3));
    });
  }
  if (raw.length === 1) {
    const val = Math.min(1, Math.max(0.08, raw[0]));
    return Array.from({ length: targetCount }, () => val);
  }

  const out: number[] = [];
  for (let i = 0; i < targetCount; i++) {
    const pos = (i / Math.max(1, targetCount - 1)) * (raw.length - 1);
    const leftIdx = Math.floor(pos);
    const rightIdx = Math.min(raw.length - 1, leftIdx + 1);
    const frac = pos - leftIdx;
    const base = raw[leftIdx] * (1 - frac) + raw[rightIdx] * frac;
    // Add subtle deterministic high-frequency texture so studio waveform feels organic
    const harmonic = 0.055 * Math.sin(i * 1.37) + 0.03 * Math.cos(i * 2.91);
    const clamped = Math.min(1, Math.max(0.08, base + harmonic * base));
    out.push(Number(clamped.toFixed(3)));
  }
  return out;
}

/** Builds ready-to-paste TikTok caption + #hashtags string. */
export function buildCaptionCopyText(concept: Pick<Concept, 'caption' | 'hashtags'>): string {
  const cleanTags = (concept.hashtags ?? [])
    .map((tag) => tag.trim().replace(/^#+/, ''))
    .filter(Boolean)
    .map((tag) => `#${tag}`);
  const caption = (concept.caption ?? '').trim();
  if (!cleanTags.length) return caption;
  if (!caption) return cleanTags.join(' ');
  return `${caption}\n\n${cleanTags.join(' ')}`;
}

/** Computes average views & watch rate per UGC format and highlights the best performer. */
export function computeFormatPerformance(
  clips: Clip[],
  concepts: Concept[],
): FormatPerformanceDatum[] {
  const conceptMap = new Map(concepts.map((c) => [c.id, c]));
  const buckets = new Map<
    Format,
    { views: number[]; watchPcts: number[] }
  >();

  for (const fmt of ALL_FORMATS) {
    buckets.set(fmt, { views: [], watchPcts: [] });
  }

  for (const clip of clips) {
    if (!clip.metrics) continue;
    const concept = conceptMap.get(clip.concept_id);
    if (!concept) continue;
    const bucket = buckets.get(concept.format);
    if (!bucket) continue;
    bucket.views.push(Math.max(0, clip.metrics.views));
    if (typeof clip.metrics.avg_watch_pct === 'number') {
      bucket.watchPcts.push(Math.max(0, Math.min(1, clip.metrics.avg_watch_pct)));
    }
  }

  const rows: FormatPerformanceDatum[] = ALL_FORMATS.map((fmt) => {
    const bucket = buckets.get(fmt)!;
    const count = bucket.views.length;
    const totalViews = bucket.views.reduce((sum, v) => sum + v, 0);
    const avgViews = count > 0 ? Math.round(totalViews / count) : 0;
    const avgWatchPct =
      bucket.watchPcts.length > 0
        ? Math.round(
            (bucket.watchPcts.reduce((s, w) => s + w, 0) / bucket.watchPcts.length) *
              100,
          )
        : 0;

    return {
      format: fmt,
      label: FORMAT_META[fmt].shortLabel,
      avgViews,
      avgWatchPct,
      totalViews,
      clipCount: count,
      isBest: false,
    };
  });

  let maxAvg = 0;
  let bestIndex = -1;
  rows.forEach((row, idx) => {
    if (row.clipCount > 0 && row.avgViews > maxAvg) {
      maxAvg = row.avgViews;
      bestIndex = idx;
    }
  });
  if (bestIndex >= 0) {
    rows[bestIndex].isBest = true;
  }

  return rows;
}

/** Computes average views per Hook and highlights the top-performing hook. */
export function computeHookPerformance(
  clips: Clip[],
  concepts: Concept[],
  hooks: Hook[],
): HookPerformanceDatum[] {
  const conceptMap = new Map(concepts.map((c) => [c.id, c]));
  const buckets = new Map<string, { views: number[]; watchPcts: number[] }>();

  for (const hook of hooks) {
    buckets.set(hook.id, { views: [], watchPcts: [] });
  }

  for (const clip of clips) {
    if (!clip.metrics) continue;
    const concept = conceptMap.get(clip.concept_id);
    if (!concept) continue;
    const bucket = buckets.get(concept.hook_id);
    if (!bucket) continue;
    bucket.views.push(Math.max(0, clip.metrics.views));
    if (typeof clip.metrics.avg_watch_pct === 'number') {
      bucket.watchPcts.push(Math.max(0, Math.min(1, clip.metrics.avg_watch_pct)));
    }
  }

  const rows: HookPerformanceDatum[] = hooks.map((hook, idx) => {
    const bucket = buckets.get(hook.id)!;
    const count = bucket.views.length;
    const totalViews = bucket.views.reduce((sum, v) => sum + v, 0);
    const avgViews = count > 0 ? Math.round(totalViews / count) : 0;
    const avgWatchPct =
      bucket.watchPcts.length > 0
        ? Math.round(
            (bucket.watchPcts.reduce((s, w) => s + w, 0) / bucket.watchPcts.length) *
              100,
          )
        : 0;

    return {
      hookId: hook.id,
      label: `0${idx + 1} · ${hook.label}`,
      avgViews,
      avgWatchPct,
      clipCount: count,
      isBest: false,
    };
  });

  let maxAvg = 0;
  let bestIndex = -1;
  rows.forEach((row, idx) => {
    if (row.clipCount > 0 && row.avgViews > maxAvg) {
      maxAvg = row.avgViews;
      bestIndex = idx;
    }
  });
  if (bestIndex >= 0) {
    rows[bestIndex].isBest = true;
  }

  return rows;
}

/** Validates New Project form strictly in Romanian. */
export function validateNewProjectForm(input: {
  title: string;
  artist: string;
  hasAudio: boolean;
}): NewProjectValidationResult {
  const errors: NewProjectValidationResult['errors'] = {};
  if (!input.artist.trim()) {
    errors.artist = 'Introdu numele artistului înainte de analiză.';
  }
  if (!input.title.trim()) {
    errors.title = 'Introdu titlul piesei pentru a crea proiectul.';
  }
  if (!input.hasAudio) {
    errors.audio = 'Încarcă fișierul audio (.mp3 sau .wav) al piesei.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/** Pure deterministic learning loop: analyzes clip metrics and produces Wave N+1 concepts + Romanian insight. */
export function generateNextWaveFromMetrics(
  project: Project,
  concepts: Concept[],
  clips: Clip[],
  n = 4,
): NextWaveResponse {
  const conceptMap = new Map(concepts.map((c) => [c.id, c]));
  const hooks = project.analysis?.hooks ?? [];
  const formatPerf = computeFormatPerformance(clips, concepts);
  const hookPerf = computeHookPerformance(clips, concepts, hooks);

  const rankedClips = clips
    .filter((clip) => clip.metrics && conceptMap.has(clip.concept_id))
    .map((clip) => {
      const m = clip.metrics!;
      const engagement = m.views > 0 ? (m.likes + m.shares * 2 + m.comments * 1.5) / m.views : 0;
      const watch = m.avg_watch_pct ?? 0.5;
      const score = m.views * (0.65 + watch * 0.5) * (1 + engagement);
      return { clip, concept: conceptMap.get(clip.concept_id)!, score };
    })
    .sort((a, b) => b.score - a.score);

  const bestFormatRow = formatPerf.find((f) => f.isBest) ?? formatPerf[0];
  const bestHookRow = hookPerf.find((h) => h.isBest) ?? hookPerf[0];
  const bestFormat: Format = bestFormatRow?.format ?? 'pov';
  const bestHookId: string = bestHookRow?.hookId ?? hooks[0]?.id ?? 'h1';
  const bestHookObj = hooks.find((h) => h.id === bestHookId);

  const avgAllViews =
    rankedClips.length > 0
      ? Math.max(
          1,
          Math.round(
            rankedClips.reduce((sum, item) => sum + (item.clip.metrics?.views ?? 0), 0) /
              rankedClips.length,
          ),
        )
      : 1000;

  const winners = rankedClips.slice(0, 2).map((item) => {
    const m = item.clip.metrics!;
    const mult = (m.views / avgAllViews).toFixed(1).replace('.', ',');
    const watchPct = Math.round((m.avg_watch_pct ?? 0.65) * 100);
    return {
      concept_id: item.concept.id,
      why: `${FORMAT_META[item.concept.format].shortLabel} pe ${item.concept.hook_id.toUpperCase()} are ${formatCompactNumber(m.views)} views (${mult}× față de medie) și retenție ${watchPct}%.`,
    };
  });

  const nextWaveNumber =
    (concepts.length > 0 ? Math.max(...concepts.map((c) => c.wave)) : 1) + 1;

  const waveTemplates: Record<Format, Array<{ overlay: string[]; caption: string; rationale: string; broll: string[] }>> = {
    pov: [
      {
        overlay: ['POV: ai șters pozele dar nu și playlist-ul vostru'],
        caption: 'de ce încă o ascult 🥲🎧',
        rationale: 'Double-down pe formatul POV câștigător cu un unghi de nostalgie personală.',
        broll: ['city_night_01'],
      },
      {
        overlay: ['POV: conduci noaptea spre nicăieri și intră refrenul ăsta'],
        caption: '3 dimineața și ploaie pe parbriz 🌧️',
        rationale: 'Cadru nocturn în mașină + refren melancolic — retenție mare pe primele 3 secunde.',
        broll: ['car_window_rain_02'],
      },
      {
        overlay: ['POV: îi scrii mesajul, îl ștergi și dai replay la piesa asta'],
        caption: 'neînțeles până nu o pățești 💔',
        rationale: 'Micro-poveste cu tensiune emoțională care încurajează comentarii de tip „eu”.',
        broll: ['bedroom_night_01'],
      },
      {
        overlay: ['POV: ultimul apus din august pe care nu l-ai uitat niciodată'],
        caption: 'vara aia avea soundtrack-ul ăsta 🌅',
        rationale: 'Contrast vizual cald pe tema verii pierdute pentru distribuiri în story.',
        broll: ['beach_sunset_03'],
      },
    ],
    meme_text: [
      {
        overlay: ['trimite asta persoanei care ți-a luat vara', 'fără să zici nimic'],
        caption: 'știe deja cine e 👇',
        rationale: 'CTA direct pentru DM shares, optimizat pentru algoritmul TikTok.',
        broll: ['beach_sunset_03'],
      },
      {
        overlay: ['eu: am trecut peste', 'tot eu când intră refrenul:'],
        caption: 'zero vindecare azi 😭',
        rationale: 'Structură meme contrastantă cu rată mare de rewatch.',
        broll: ['city_night_01'],
      },
      {
        overlay: ['piesa care explică ultimele 6 luni', 'în exact 12 secunde'],
        caption: 'salveaz-o pentru mai târziu 🔖',
        rationale: 'Împinge salvări în colecții și comentarii cu povești personale.',
        broll: ['car_window_rain_02'],
      },
      {
        overlay: ['dacă o asculți după 00:00', 'nu mai ai nicio șansă să dormi'],
        caption: 'clubul de noapte 🌙🎧',
        rationale: 'Apel la identitatea de ascultător nocturn cu engagement rapid.',
        broll: ['bedroom_night_01'],
      },
    ],
    lyric_slideshow: [
      {
        overlay: [],
        caption: 'versul care doare cel mai tare 💔',
        rationale: 'Sincronizare cuvânt-cu-cuvânt pe versul viral pentru recunoaștere rapidă.',
        broll: [],
      },
      {
        overlay: [],
        caption: 'pune căștile și citește al doilea vers 🎧',
        rationale: 'Curiosity hook în caption care crește timpul mediu de vizionare.',
        broll: [],
      },
      {
        overlay: [],
        caption: 'cum să scrii așa ceva și să pleci??',
        rationale: 'Întrebare deschisă care generează replici în secțiunea de comentarii.',
        broll: [],
      },
      {
        overlay: [],
        caption: 'pentru cine știe exact despre cine e piesa asta',
        rationale: 'Slideshow intim cu portretul artistului pentru consolidarea brandului.',
        broll: [],
      },
    ],
    reaction_split: [
      {
        overlay: ['reacția reală când intră drop-ul cu căștile la maxim'],
        caption: 'nu mă așteptam la finalul ăsta 🤯',
        rationale: 'Split-screen dinamic cu reacție autentică — păstrează atenția până la beat drop.',
        broll: [],
      },
      {
        overlay: ['i-am pus piesa unui prieten care zicea că nu ascultă românește'],
        caption: 'secunda 4 l-a convins 🔥',
        rationale: 'Premisă socială puternică + dovadă vizuală în jumătatea de jos.',
        broll: [],
      },
      {
        overlay: ['prima reacție la refrenul care rupe în studio'],
        caption: 'piele de găină instant 🎧⚡',
        rationale: 'Autenticitate de studio care convertește ascultători noi în urmăritori.',
        broll: [],
      },
      {
        overlay: ['când crezi că e piesă liniștită și vine drop-ul'],
        caption: 'așteaptă până la secunda 5 👀',
        rationale: 'Loop de anticipare care ridică rata de completare peste 75%.',
        broll: [],
      },
    ],
  };

  const count = Math.max(1, Math.min(n, 8));
  const pool = waveTemplates[bestFormat];
  const generated: Concept[] = Array.from({ length: count }, (_, idx) => {
    const tpl = pool[idx % pool.length];
    return {
      id: `w${nextWaveNumber}_${Date.now().toString(36).slice(-4)}_${idx + 1}`,
      project_id: project.id,
      wave: nextWaveNumber,
      format: bestFormat,
      hook_id: bestHookId,
      overlay_text: [...tpl.overlay],
      caption: tpl.caption,
      hashtags: ['fyp', bestFormat === 'pov' ? 'pov' : bestFormat, 'muzicaromaneasca', `val${nextWaveNumber}`],
      broll: tpl.broll,
      ...(bestFormat === 'reaction_split' ? { reaction_face: 'reaction_shock_01' } : {}),
      style: {
        font: bestFormat === 'lyric_slideshow' ? 'serif' : 'tiktok',
        text_position: bestFormat === 'pov' ? 'center' : 'top',
        theme: 'dark',
      },
      rationale: tpl.rationale,
    };
  });

  const bestHookLabel = bestHookObj ? `${bestHookObj.label} (${bestHookObj.id})` : bestHookId;
  const bestFormatLabel = FORMAT_META[bestFormat].label;
  const summary = `Hook-ul „${bestHookLabel}” în format ${bestFormatLabel} conduce clar performanța cu o medie de ${formatCompactNumber(bestFormatRow?.avgViews ?? 0)} views și retenție ${bestFormatRow?.avgWatchPct ?? 68}%. Valul ${nextWaveNumber} dublează ${count} variante noi pe acest tipar câștigător, optimizate pentru primele 3 secunde.`;

  return {
    insight: {
      winners,
      best_format: bestFormat,
      best_hook_id: bestHookId,
      summary,
    },
    concepts: generated,
  };
}
