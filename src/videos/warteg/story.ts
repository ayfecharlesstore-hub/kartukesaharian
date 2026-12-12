// "Payung yang Selalu Tertinggal di Halte": 18 shots timed to the voice words (stories/warteg/audio/words.json).
// Sentence frames (30 fps): 1 0-146 | 2 166-392 (biru 235, kuning 275) | 3 421-546 (ambil 492, lari 521) | 4 577-768 (kutipan Ratna 700-748)
// 5 801-910 | 6 942-1136 (Kamis 988) | 7 1136-1303 (Lima 1136, bayangan 1211, menaruh 1236) | 8 1330-1418 (dua 1403)
// 9 1449-1548 (berhenti 1459) | 10 1576-1698 (tiga puluh 1614) | 11 1729-1885 (kutipan Nek 1729-1855, seminggu 1825) | 12 1914-2145 (dua 1998, aku 2137)
// Camera grammar: one place + one time = one continuous camera (glides, never through anyone); cuts/crossfades only when the place or time changes.
// "Ibu Warteg Itu Menyisihkan Satu Porsi": 18 shots timed to stories/warteg/audio/words.json (30 fps).
// 1 0-417 (satu 120, bungkus 130, ujung 155) | 2 454-644 (hilang 545) | 3 683-899 (kutipan Raka 786-899) | 4 934-1085 (kutipan Sari 1027-1085)
// 5 1132-1490 (gerobak 1211, menunggu 1295, kios 1343, berkedip 1480) | 6 1555-1979 (Pukul sebelas 1555/1576, satpam 1730, mengambil 1790, dua 1820, menunduk 1856, kutipan Darma 1946-1990)
// 7 2029-2151 (berdiri 2047, menahan 2134) | 8 2212-2486 (flashback: membayarkan 2402, sebulan 2465) | 9 2519-2687 (nanti saja 2627-2687)
// 10 2733-3071 (terdiam 2753, bangku 2851, membuka 2924, separuh 2993, koran 3029) | 11 3119-3352 (satu porsi 3141) | 12 3396-3500
export const FPS = 30;
export const TOTAL = 3506;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const PLACE = { pasar: 0 };

export type Light = "day" | "golden" | "rain" | "dusk" | "night";
export type ShotDef = { id: number; a: number; b: number; light: Light; place: keyof typeof PLACE; day: number; rain?: boolean; sunAz?: number; sunEl?: number };
const sh = (id: number, a: number, b: number, light: Light, day: number): ShotDef => ({ id, a, b, light, place: "pasar", day });
/** day: 1 = malam pertama, 2 = pagi, 3 = malam berikutnya, 4 = tiga puluh tahun lalu (flashback) */
export const SHOTS: ShotDef[] = [
  sh(1, 0, 200, "night", 1), sh(2, 200, 440, "night", 1),
  sh(3, 440, 600, "day", 2), sh(4, 600, 680, "day", 2), sh(5, 680, 930, "day", 2), sh(6, 930, 1110, "day", 2),
  sh(7, 1110, 1290, "night", 3), sh(8, 1290, 1530, "night", 3), sh(9, 1530, 1700, "night", 3), sh(10, 1700, 1840, "night", 3), sh(11, 1840, 2010, "night", 3), sh(12, 2010, 2190, "night", 3),
  sh(13, 2190, 2500, "golden", 4), sh(14, 2500, 2710, "golden", 4),
  sh(15, 2710, 2800, "night", 3), sh(16, 2800, 3110, "night", 3), sh(17, 3110, 3390, "night", 3), sh(18, 3390, TOTAL, "night", 3),
];
export const XFADE: Record<number, number> = { 3: 10, 7: 10, 13: 14, 15: 14 };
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
const H = PLACE.pasar;
const k = (f: number, pos: V3, look: V3, dur = 28, rate = 0.0022, rest: Partial<Cam> = {}): Key => ({ f, dur, s: dolly(pos, look, f, rate, rest) });
const tk = (f: number, dur: number, p0: V3, l0: V3, p1: V3, l1: V3, f0: number, f1: number, rest: Partial<Cam> = {}): Key => ({ f, dur, s: track(p0, l0, p1, l1, f0, f1, rest) });
const CAMS: Record<number, Key[]> = {
  // 1: from the air over the closing market, down to the warteg as Ibu Sari sets the bungkus at the end of the etalase
  1: [k(0, [H + 6, 22, 20], [H - 2, 0, -1], 0, 0.0015, { fov: 50 }), k(80, [H - 0.6, 1.6, 3.7], [H - 1.1, 1.15, -0.8], 90, 0.0015, { fov: 40 })],
  // 2: close on the brown paper bungkus with the red rubber band, then low up to her face "seperti menunggu seseorang"
  2: [k(200, [H - 1.25, 1.45, 0.78], [H - 1.9, 1.2, -0.42], 0, 0.0025, { fov: 34 }), k(355, [H - 0.2, 1.0, 2.15], [H + 0.5, 1.62, -1.35], 40, 0.0012, { fov: 38, roll: 0.03 })],
  // 3-6: morning, same warteg
  3: [k(440, [H - 0.2, 1.6, 2.6], [H - 1.2, 1.15, -0.6], 0, 0.0012, { fov: 44 })],
  4: [k(600, [H + 3.6, 2.7, 8.6], [H + 1.0, 1.2, -1.0], 30, 0.001, { fov: 46 })],
  5: [k(680, [H + 3.0, 1.55, 3.0], [H + 0.85, 1.45, 0.3], 30, 0.001, { fov: 40 })],
  6: [k(930, [H - 0.6, 1.6, 2.4], [H + 0.8, 1.5, -1.2], 30, 0.0012, { fov: 40 })],
  // 7: next night, low behind the gerobak with Raka hiding
  7: [k(1110, [H - 2.8, 0.8, 5.0], [H - 5.6, 1.0, 1.8], 0, 0.0012, { fov: 44, roll: 0.03 })],
  // 8: "ia menunggu... melewati kios-kios": glide to the mouth of the closed kiosk alley and push in (flickering lamp)
  8: [k(1290, [H - 3.6, 1.6, -0.6], [H - 12, 1.5, -1.0], 40, 0.0, { fov: 44 }), tk(1335, 40, [H - 3.6, 1.6, -0.9], [H - 12, 1.5, -1.0], [H - 6.6, 1.7, -1.0], [H - 16, 1.4, -1.0], 1335, 1525, { fov: 44 })],
  // 9: pukul sebelas: back out to the street corner; the old guard comes down the alley, Raka in the foreground
  9: [k(1530, [H - 3.9, 1.8, -1.75], [H - 12, 1.2, -0.8], 40, 0.0, { fov: 44 }), tk(1590, 10, [H - 3.9, 1.8, -1.75], [H - 12, 1.2, -0.8], [H - 3.7, 1.8, -1.9], [H - 6.4, 1.25, -1.0], 1600, 1700, { fov: 44 })],
  10: [k(1700, [H - 4.0, 1.6, 4.6], [H - 3.0, 1.2, 0.0], 30, 0.0, { fov: 42 }), tk(1730, 10, [H - 4.0, 1.6, 4.6], [H - 3.0, 1.2, 0.0], [H + 0.4, 1.5, 4.3], [H - 1.6, 1.35, 0.4], 1742, 1792, { fov: 42 })],
  // 11: close: two hands, a deep bow, "terima kasih, Bu"
  11: [k(1840, [H - 0.1, 1.5, 2.8], [H - 1.7, 1.4, 0.55], 30, 0.0008, { fov: 38 })],
  // 12: wide from the street: Raka jumps up, Ibu Sari holds his hand
  12: [k(2010, [H - 4.4, 2.6, 9.2], [H - 4.4, 1.0, 1.4], 36, 0.0008, { fov: 54 }), k(2108, [H - 3.8, 1.55, 5.2], [H - 3.75, 1.15, 2.0], 30, 0.001, { fov: 42 })],
  // 13-14: thirty years ago, same warteg by day
  13: [k(2190, [H + 1.7, 2.1, 7.6], [H + 1.7, 1.1, 0.7], 0, 0.0008, { fov: 46 })],
  14: [k(2500, [H + 2.0, 1.7, 5.2], [H + 2.0, 1.4, 0.6], 0, 0.0008, { fov: 44 })],
  // 15-18: back to that night
  15: [k(2710, [H - 2.3, 1.6, 4.6], [H - 3.4, 1.5, 1.75], 0, 0.0012, { fov: 38 })],
  16: [k(2800, [H - 1.0, 2.2, 4.9], [H + 9.8, 1.0, 1.3], 30, 0.001, { fov: 42 }), tk(2880, 40, [H - 1.0, 2.2, 4.9], [H + 9.8, 1.0, 1.3], [H + 7.4, 1.35, 4.6], [H + 10.2, 0.9, 1.4], 2880, 3000, { fov: 40 })],
  17: [tk(3110, 0, [H + 7.4, 1.35, 4.6], [H + 10.2, 0.9, 1.4], [H + 5, 8, 11], [H + 6, 0.3, 0.4], 3140, 3390, { fov: 44 })],
  18: [k(3390, [H + 5, 8, 11], [H + 6, 0.3, 0.4], 0, 0.0, { fov: 44 }), tk(3392, 30, [H + 5, 8, 11], [H + 6, 0.3, 0.4], [H + 5, 17, 18], [H + 2, 0, -1], 3392, 3506, { fov: 48 })],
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
  { f: 0, cInf: 0 }, { f: 130, dur: 40, cInf: 8, focus: at(H - 1.4, 1.3, -0.8) }, { f: 200, cInf: 13, focus: at(H - 1.9, 1.2, -0.42) }, { f: 360, dur: 30, cInf: 10, focus: at(H + 0.55, 1.62, -1.35) },
  { f: 440, cInf: 10, focus: at(H - 1.9, 1.15, -0.42) }, { f: 600, cInf: 0 }, { f: 680, cInf: 9, focus: at(H + 0.85, 1.5, 0.5) }, { f: 930, cInf: 9, focus: at(H + 0.8, 1.55, -1.2) },
  { f: 1110, cInf: 8, focus: at(H - 5.9, 1.0, 2.2) }, { f: 1290, dur: 30, cInf: 0 }, { f: 1530, cInf: 5, focus: at(H - 9, 1.3, -1.0) }, { f: 1700, cInf: 7, focus: at(H - 2.5, 1.3, 0.5) },
  { f: 1840, cInf: 12, focus: at(H - 1.75, 1.5, 0.6) }, { f: 2010, cInf: 6, focus: at(H - 3.8, 1.2, 1.9) }, { f: 2190, cInf: 6, focus: at(H + 1.2, 1.2, 0.5) }, { f: 2500, cInf: 10, focus: at(H + 2.2, 1.5, 0.5) },
  { f: 2710, cInf: 12, focus: at(H - 3.6, 1.5, 1.9) }, { f: 2800, cInf: 4, focus: at(H + 10, 1.0, 1.4) }, { f: 2880, dur: 60, cInf: 9, focus: at(H + 10, 0.9, 1.4) }, { f: 3140, dur: 60, cInf: 0 },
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
