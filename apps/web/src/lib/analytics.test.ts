import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCaptionCopyText,
  computeFormatPerformance,
  computeHookPerformance,
  computeWaveformSamples,
  formatCompactNumber,
  formatTime,
  generateNextWaveFromMetrics,
  validateNewProjectForm,
} from './analytics';
import type { Clip, Concept, Hook, Project } from './types';

const sampleHooks: Hook[] = [
  { id: 'h1', start: 52, end: 64, score: 0.92, label: 'refren', lyrics: 'Și dacă pleci, ia vara cu tine' },
  { id: 'h2', start: 118.5, end: 128, score: 0.78, label: 'drop', lyrics: '' },
];

const sampleConcepts: Concept[] = [
  {
    id: 'c1',
    project_id: 'demo01',
    wave: 1,
    format: 'pov',
    hook_id: 'h1',
    overlay_text: ['POV: e 3 dimineața'],
    caption: 'de ce mă fac așa',
    hashtags: ['fyp', 'pov'],
    broll: ['city_night_01'],
    style: { font: 'tiktok', text_position: 'center', theme: 'dark' },
    rationale: 'POV relatabil.',
  },
  {
    id: 'c2',
    project_id: 'demo01',
    wave: 1,
    format: 'lyric_slideshow',
    hook_id: 'h2',
    overlay_text: [],
    caption: 'versul ăsta',
    hashtags: ['lyrics'],
    broll: [],
    style: { font: 'serif', text_position: 'bottom', theme: 'dark' },
    rationale: 'Versuri citabile.',
  },
];

const sampleClips: Clip[] = [
  {
    id: 'k1',
    concept_id: 'c1',
    project_id: 'demo01',
    status: 'done',
    progress: 1,
    metrics: {
      views: 12400,
      likes: 1830,
      shares: 210,
      comments: 96,
      avg_watch_pct: 0.71,
      updated_at: '2026-12-13T06:00:00Z',
    },
  },
  {
    id: 'k2',
    concept_id: 'c2',
    project_id: 'demo01',
    status: 'done',
    progress: 1,
    metrics: {
      views: 3100,
      likes: 240,
      shares: 12,
      comments: 9,
      avg_watch_pct: 0.48,
      updated_at: '2026-12-13T06:00:00Z',
    },
  },
];

test('formatTime handles seconds accurately', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(52.1), '0:52');
  assert.equal(formatTime(192.4), '3:12');
  assert.equal(formatTime(-5), '0:00');
});

test('formatCompactNumber formats Romanian compact views', () => {
  assert.equal(formatCompactNumber(12400), '12,4K');
  assert.equal(formatCompactNumber(1500000), '1,5M');
  assert.equal(formatCompactNumber(420), '420');
});

test('computeWaveformSamples resamples smoothly to requested bar count', () => {
  const samples = computeWaveformSamples([0.1, 0.5, 0.9, 0.4], 48);
  assert.equal(samples.length, 48);
  assert.ok(samples.every((v) => v >= 0.08 && v <= 1));
});

test('buildCaptionCopyText combines caption and deduplicated hash prefixes', () => {
  const text = buildCaptionCopyText({
    caption: 'de ce mă fac așa 😭',
    hashtags: ['fyp', '#pov', 'dor'],
  });
  assert.equal(text, 'de ce mă fac așa 😭\n\n#fyp #pov #dor');
});

test('computeFormatPerformance and computeHookPerformance identify winners', () => {
  const formatPerf = computeFormatPerformance(sampleClips, sampleConcepts);
  const pov = formatPerf.find((f) => f.format === 'pov');
  const lyric = formatPerf.find((f) => f.format === 'lyric_slideshow');
  assert.equal(pov?.avgViews, 12400);
  assert.equal(pov?.isBest, true);
  assert.equal(lyric?.isBest, false);

  const hookPerf = computeHookPerformance(sampleClips, sampleConcepts, sampleHooks);
  const h1 = hookPerf.find((h) => h.hookId === 'h1');
  const h2 = hookPerf.find((h) => h.hookId === 'h2');
  assert.equal(h1?.isBest, true);
  assert.equal(h2?.isBest, false);
});

test('validateNewProjectForm rejects empty required fields with Romanian errors', () => {
  const invalid = validateNewProjectForm({ title: '  ', artist: '', hasAudio: false });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.title);
  assert.ok(invalid.errors.artist);
  assert.ok(invalid.errors.audio);

  const valid = validateNewProjectForm({ title: 'Vara cu tine', artist: 'Mira', hasAudio: true });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('generateNextWaveFromMetrics builds Wave 2 concepts targeting winning format and hook', () => {
  const project: Project = {
    id: 'demo01',
    title: 'Artist Demo – Piesa Demo',
    artist: 'Artist Demo',
    created_at: '2026-12-12T10:00:00Z',
    audio_url: '/files/demo01/song.mp3',
    photos: [],
    status: 'analyzed',
    analysis: {
      duration: 192.4,
      bpm: 104,
      mood: ['melancolic'],
      themes: ['dor'],
      language: 'ro',
      waveform: [0.2, 0.5, 0.9],
      lyrics: [],
      hooks: sampleHooks,
    },
  };

  const result = generateNextWaveFromMetrics(project, sampleConcepts, sampleClips, 4);
  assert.equal(result.insight.best_format, 'pov');
  assert.equal(result.insight.best_hook_id, 'h1');
  assert.equal(result.concepts.length, 4);
  assert.ok(result.concepts.every((c) => c.wave === 2 && c.format === 'pov' && c.hook_id === 'h1'));
  assert.ok(result.insight.winners.some((w) => w.concept_id === 'c1'));
});
