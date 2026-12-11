// "Payung yang Selalu Tertinggal di Halte": 18 shots timed to the voice words (stories/payung/audio/words.json).
// Sentence frames (30 fps): 1 0-146 | 2 166-392 (biru 235, kuning 275) | 3 421-546 (ambil 492, lari 521) | 4 577-768 (kutipan Ratna 700-748)
// 5 801-910 | 6 942-1136 (Kamis 988) | 7 1136-1303 (Lima 1136, bayangan 1211, menaruh 1236) | 8 1330-1418 (dua 1403)
// 9 1449-1548 (berhenti 1459) | 10 1576-1698 (tiga puluh 1614) | 11 1729-1885 (kutipan Nek 1729-1855, seminggu 1825) | 12 1914-2145 (dua 1998, aku 2137)
// Camera grammar: one place + one time = one continuous camera (glides, never through anyone); cuts/crossfades only when the place or time changes.
export const FPS = 30;
export const TOTAL = 2152;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
/** places sit 600 m apart on the x axis */
export const PLACE = { halte: 0, gang: 600 };

export type Light = "day" | "golden" | "rain" | "dusk";
export type ShotDef = { id: number; a: number; b: number; light: Light; place: keyof typeof PLACE; day: number; rain?: boolean; sunAz?: number; sunEl?: number };
const sh = (id: number, a: number, b: number, light: Light, place: keyof typeof PLACE, day: number, o: Partial<ShotDef> = {}): ShotDef => ({ id, a, b, light, place, day, rain: light === "rain", ...o });
/** day: 1 = hari biasa (payung biru), 2 = hari lain (payung kuning), 3 = Kamis, 4 = sore berikutnya */
export const SHOTS: ShotDef[] = [
  sh(1, 0, 166, "rain", "halte", 1), sh(2, 166, 262, "rain", "halte", 1),
  sh(3, 262, 421, "rain", "halte", 2), sh(4, 421, 577, "rain", "halte", 2), sh(5, 577, 700, "rain", "halte", 2), sh(6, 700, 801, "rain", "halte", 2), sh(7, 801, 940, "rain", "halte", 2),
  sh(8, 940, 1060, "dusk", "halte", 3), sh(9, 1060, 1136, "dusk", "halte", 3), sh(10, 1136, 1195, "dusk", "halte", 3), sh(11, 1195, 1303, "dusk", "halte", 3),
  sh(12, 1303, 1400, "dusk", "gang", 3), sh(13, 1400, 1449, "dusk", "gang", 3), sh(14, 1449, 1576, "dusk", "gang", 3), sh(15, 1576, 1729, "dusk", "gang", 3), sh(16, 1729, 1914, "dusk", "gang", 3),
  sh(17, 1914, 2030, "rain", "halte", 4), sh(18, 2030, TOTAL, "rain", "halte", 4),
];
/** crossfades (frames) when the place or the time changes */
export const XFADE: Record<number, number> = { 3: 8, 8: 10, 12: 8, 17: 10 };
export const FLASH_AT = -100;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
/** camera slides toward the look point (every hold pushes in) */
const dolly = (pos: V3, look: V3, f0: number, rate = 0.0022, rest: Partial<Cam> = {}) => (f: number): Shot => {
  const k = Math.exp(-rate * Math.max(0, f - f0));
  return { pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest };
};
/** sideways track: position and look slide together from p0/l0 to p1/l1 over [f0, f1] */
const track = (p0: V3, l0: V3, p1: V3, l1: V3, f0: number, f1: number, rest: Partial<Cam> = {}) => (f: number): Shot => {
  const k = smooth((f - f0) / (f1 - f0));
  return { pos: p0.map((v, i) => v + (p1[i] - v) * k) as V3, look: l0.map((v, i) => v + (l1[i] - v) * k) as V3, ...rest };
};
const H = PLACE.halte, G = PLACE.gang;
const k = (f: number, pos: V3, look: V3, dur = 28, rate = 0.0022, rest: Partial<Cam> = {}): Key => ({ f, dur, s: dolly(pos, look, f, rate, rest) });
const CAMS: Record<number, Key[]> = {
  // 1: from the air over the rainy halte, down to the umbrella at the end of the bench
  1: [k(0, [H + 7, 30, 27], [H + 0.5, 0, -1], 0, 0.002, { fov: 46 }), k(58, [H + 3.2, 0.66, 3.6], [H + 2.0, 0.7, -1.5], 62, 0.0015, { fov: 40 })],
  2: [k(166, [H + 3.0, 0.78, 0.35], [H + 2.05, 0.62, -1.45], 0, 0.0025, { fov: 36 })],
  // 3: new day, yellow umbrella; "tapi tempatnya selalu sama": rise to a high angle over the whole bench
  3: [k(262, [H + 3.0, 0.78, 0.35], [H + 2.05, 0.62, -1.45], 0, 0.0025, { fov: 36 }), k(308, [H + 1.6, 3.3, 5.4], [H + 1.2, 0.55, -1.4], 40, 0.0015, { fov: 44 })],
  // 4: low angle, kids come through the school gate; Dimas takes the umbrella and runs home along the road
  4: [k(421, [H - 1.2, 0.4, 1.0], [H - 4.4, 1.25, -5.5], 0, 0.0018, { fov: 48, roll: 0.03 }), k(468, [H - 1.4, 0.5, 1.7], [H + 1.6, 0.9, -1.2], 30, 0.0018, { fov: 48, roll: 0.02 }), k(512, [H + 0.6, 0.55, 4.6], [H + 7, 1.0, 1.9], 30, 0.0015, { fov: 46 })],
  5: [k(577, [H + 6.0, 1.45, 3.2], [H + 7.6, 1.35, -1.0], 0, 0.0022, { fov: 38 })],
  6: [k(700, [H + 7.2, 1.3, 1.35], [H + 7.6, 1.6, -1.0], 0, 0.003, { fov: 34, roll: -0.04 })],
  // 7: high slide west past the halte to Pak Darto at the pangkalan ojek
  7: [k(801, [H + 3.0, 3.5, 7.4], [H - 6, 1.0, 2.0], 0, 0.001, { fov: 42 }), k(842, [H - 5.0, 1.6, 5.6], [H - 7.6, 1.2, 2.4], 40, 0.0025, { fov: 40 })],
  // 8: Kamis, dark sky: wide from up high, then down toward the gerobak where Aku hides
  8: [k(940, [H + 11, 9.5, 15], [H + 1.5, 0.6, -1], 0, 0.0015, { fov: 46 }), k(1012, [H + 8.6, 1.6, 4.8], [H + 5.0, 0.9, 0.9], 40, 0.002, { fov: 42 })],
  9: [k(1060, [H + 7.7, 0.5, 2.4], [H + 4.4, 0.85, 0.6], 0, 0.0025, { fov: 42, roll: 0.04 })],
  10: [k(1136, [H + 7.6, 1.5, 3.4], [H + 3.9, 0.9, 0.0], 0, 0.0012, { fov: 40 })],
  11: [k(1195, [H + 7.6, 1.5, 3.4], [H + 3.9, 0.9, 0.0], 0, 0.001, { fov: 40 }), k(1218, [H + 4.4, 1.25, 3.3], [H + 2.0, 0.8, -1.2], 26, 0.002, { fov: 40 }),
    k(1260, [H + 2.6, 1.6, 5.0], [H + 9.5, 1.0, 2.0], 30, 0.0015, { fov: 42 })],
  // 12: the chase from the air over the alley (both turns in view)
  12: [{ f: 1303, s: track([G - 24, 9, 14], [G - 12, 0, 9.5], [G - 9.5, 9.5, 14], [G - 4.5, 0, 5.5], 1303, 1400, { fov: 54 }) }],
  // 13: over the wall into the yard, low, looking back up the alley as they come round the second turn
  13: [k(1400, [G + 8.5, 6.5, 3.8], [G - 1, 1, 1.5], 18, 0.0, { fov: 46 }), k(1415, [G + 8.6, 0.45, 3.6], [G - 2, 1.4, 1.3], 22, 0.0015, { fov: 46, roll: 0.04 })],
  // 14: up and back: Aku stops, the little house and the gorengan cart
  14: [k(1449, [G + 5.6, 1.7, 5.4], [G + 9.4, 1.2, -2.3], 34, 0.0008, { fov: 48 })],
  // 15: sideways along the rack of thirty patched umbrellas; Nek Sumi revealed at the end
  15: [{ f: 1576, dur: 30, s: track([G + 5.0, 1.55, -1.15], [G + 5.6, 1.5, -3.3], [G + 9.6, 1.45, -1.05], [G + 10.5, 1.45, -3.0], 1590, 1712, { fov: 40 }) }],
  // 16: two-shot, then close on Nek Sumi as she speaks
  16: [k(1729, [G + 9.8, 1.4, 1.6], [G + 10.6, 1.35, -1.8], 0, 0.0015, { fov: 42 }), k(1790, [G + 9.8, 1.6, -0.25], [G + 10.9, 1.78, -2.2], 36, 0.0012, { fov: 36 })],
  // 17: next day, rain again: wide from the road edge, two umbrellas on the bench
  17: [k(1914, [H + 1.0, 1.15, 7.8], [H + 1.0, 0.95, -1.5], 0, 0.0025, { fov: 46 })],
  18: [k(2030, [H + 2.5, 0.8, 0.45], [H + 1.8, 0.62, -1.45], 30, 0.0025, { fov: 38 }), k(2080, [H + 3.0, 1.9, 4.6], [H + 7.0, 1.25, 0.4], 40, 0.0025, { fov: 38 })],
};
/** frames the camera takes to glide from the previous shot's framing to this one (same place + light, no crossfade) */
export const BLEND = 28;
export const blends = (id: number) => id > 1 && !XFADE[id] && SHOTS[id - 2].place === SHOTS[id - 1].place && SHOTS[id - 2].day === SHOTS[id - 1].day;
export const camAt = (id: number, f: number): Cam => {
  const cur = run(CAMS[id], f);
  const a = SHOTS[id - 1].a;
  if (blends(id) && f < a + BLEND) return mix(run(CAMS[id - 1], f), cur, glide((f - a + 1) / (BLEND + 1)));
  return cur;
};

// ---------------- lens: depth of field only where there is a subject (close-ups, mediums) ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const at = (x: number, y: number, z: number) => () => [x, y, z] as V3;
export const DOF: Dof[] = [
  { f: 0, cInf: 0 }, { f: 100, dur: 30, cInf: 9, focus: at(H + 2.05, 0.7, -1.45) }, { f: 166, cInf: 12, focus: at(H + 2.05, 0.65, -1.45) },
  { f: 308, dur: 30, cInf: 5, focus: at(H + 0.6, 0.6, -1.4) }, { f: 421, cInf: 4, focus: at(H - 4.2, 1.0, -5.0) }, { f: 520, dur: 24, cInf: 5, focus: at(H + 5, 1.0, 2.0) },
  { f: 577, cInf: 9, focus: at(H + 7.6, 1.5, -1.0) }, { f: 700, cInf: 13, focus: at(H + 7.6, 1.6, -1.0) }, { f: 801, cInf: 0 }, { f: 860, dur: 30, cInf: 8, focus: at(H - 7.6, 1.4, 2.6) },
  { f: 940, cInf: 0 }, { f: 1030, dur: 30, cInf: 7, focus: at(H + 5.6, 0.9, 0.95) }, { f: 1060, cInf: 11, focus: at(H + 5.55, 0.9, 0.95) },
  { f: 1136, cInf: 7, focus: at(H + 1.8, 0.8, -1.2) }, { f: 1218, cInf: 9, focus: at(H + 2.0, 1.0, -1.0) }, { f: 1262, dur: 30, cInf: 5, focus: at(H + 7, 1.0, 2.0) },
  { f: 1303, cInf: 0 }, { f: 1418, dur: 24, cInf: 6, focus: at(G + 2, 1.2, 1.0) }, { f: 1449, dur: 24, cInf: 4, focus: at(G + 7.0, 1.2, 2.4) },
  { f: 1576, cInf: 10, focus: at(G + 8, 1.5, -3.3) }, { f: 1729, cInf: 9, focus: at(G + 10.9, 1.5, -2.3) }, { f: 1790, dur: 30, cInf: 13, focus: at(G + 10.9, 1.6, -2.3) },
  { f: 1914, cInf: 0 }, { f: 2030, cInf: 12, focus: at(H + 1.8, 0.65, -1.45) }, { f: 2080, dur: 30, cInf: 9, focus: at(H + 7.0, 1.4, 0.55) },
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const kk = Math.min(1, (f - d.f) / (d.dur ?? 20));
  return { cInf: p.cInf + (d.cInf - p.cInf) * kk, focus: d.focus };
};
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
void track;
