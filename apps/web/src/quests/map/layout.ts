// World layout of the festival map: an original drawing inspired by the real
// Costinești site (sea on top, beach with the stages, promenade, town, camping).
// World units: 1000 x 1400 (portrait, phone first).
import type { Quest, Zone } from '../types';

export const WORLD = { w: 1000, h: 1400 };

export interface Pt {
  x: number;
  y: number;
}

/** Where each zone sits on our drawing. Unknown zones fall back to zone.map (0–100). */
const ZONE_POS: Record<string, Pt> = {
  'main-stage': { x: 500, y: 330 },
  'golden-circle': { x: 500, y: 478 },
  'sponsor-village': { x: 190, y: 500 },
  'sport-arena': { x: 830, y: 470 },
  'food-promenade': { x: 500, y: 660 },
  lunapark: { x: 790, y: 850 },
  'muzeul-planetelor': { x: 225, y: 860 },
  'eco-camp': { x: 500, y: 1110 },
};

export function zonePos(z: Zone): Pt {
  return ZONE_POS[z.id] ?? { x: (z.map.x / 100) * WORLD.w, y: (z.map.y / 100) * WORLD.h };
}

/** Main entrance: where a player stands before visiting any zone. */
export const ENTRANCE: Pt = { x: 500, y: 1330 };

export type Layer = 'quests' | 'rewards' | 'food' | 'wc' | 'water' | 'medic' | 'stages';

export const LAYERS: { id: Layer; label: string; emoji: string }[] = [
  { id: 'quests', label: 'Quest-uri', emoji: '⭐' },
  { id: 'stages', label: 'Scene · acum cântă', emoji: '🎶' },
  { id: 'rewards', label: 'Standuri premii', emoji: '🎁' },
  { id: 'food', label: 'Mâncare & băutură', emoji: '🍕' },
  { id: 'water', label: 'Apă gratuită', emoji: '💧' },
  { id: 'wc', label: 'Toalete', emoji: '🚻' },
  { id: 'medic', label: 'Prim ajutor', emoji: '⛑️' },
];

export interface Poi extends Pt {
  layer: Exclude<Layer, 'quests'>;
  name: string;
  info: string;
}

// Static points of interest (the API does not model them).
export const POIS: Poi[] = [
  { layer: 'stages', x: 500, y: 300, name: 'Main Stage', info: 'Acum: warm-up DJ · Headliner la 23:30' },
  { layer: 'stages', x: 140, y: 330, name: 'Scena Tropical', info: 'Acum: set house la apus' },
  { layer: 'stages', x: 860, y: 330, name: 'Scena Underground', info: 'Acum: trap românesc, live' },
  { layer: 'rewards', x: 150, y: 560, name: 'Stand Coca-Cola', info: 'Ridici premiile cu QR-ul din app' },
  { layer: 'rewards', x: 250, y: 455, name: 'Stand OPPO', info: 'Powerbank-uri și selfie booth' },
  { layer: 'rewards', x: 600, y: 700, name: 'Stand Lidl', info: 'Meniuri și gustări cu voucher' },
  { layer: 'food', x: 400, y: 640, name: 'Food truck-uri', info: 'Burgeri, pizza, shaorma' },
  { layer: 'food', x: 690, y: 640, name: 'Bar Promenadă', info: 'Răcoritoare și cocktailuri' },
  { layer: 'food', x: 720, y: 400, name: 'Beach Bar', info: 'Lângă Sport Arena' },
  { layer: 'water', x: 330, y: 400, name: 'Apă gratuită', info: 'Adu-ți bidonul' },
  { layer: 'water', x: 640, y: 1010, name: 'Apă gratuită', info: 'Lângă camping' },
  { layer: 'wc', x: 90, y: 640, name: 'Toalete', info: '' },
  { layer: 'wc', x: 910, y: 640, name: 'Toalete', info: '' },
  { layer: 'wc', x: 380, y: 1050, name: 'Toalete & dușuri', info: 'Camping' },
  { layer: 'medic', x: 620, y: 560, name: 'Prim ajutor', info: 'Non-stop' },
  { layer: 'medic', x: 520, y: 1260, name: 'Ambulanță', info: 'La intrare' },
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Stable spot for a quest around its zone (a ring, so dots never sit on the zone pin). */
export function questPos(q: Quest, zone: Zone | undefined): Pt {
  const c = zone ? zonePos(zone) : { x: WORLD.w / 2, y: WORLD.h / 2 };
  const h = hash(q.id);
  const angle = ((h % 360) * Math.PI) / 180;
  const r = 62 + ((h >> 9) % 40);
  return { x: c.x + Math.cos(angle) * r, y: c.y + Math.sin(angle) * r * 0.8 };
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** ~1 world unit = 0.45 m; strolling through a crowd ≈ 60 m/min. */
export function walkMinutes(a: Pt, b: Pt) {
  return Math.max(1, Math.round((dist(a, b) * 0.45) / 60));
}
