// "Anak Itu Menunggu di Halte yang Sudah Dibongkar": 12 shots timed to stories/halte/audio/words.json (30 fps, 84.3 s voice).
// Words (frames): 1 0-237 (Raka 86, duduk 95, halte 181, dibongkar 221) | 2 263-474 (Bangku 335, atapnya 352, hilang 369, trotoar 409, satu 441, pohon 452)
// 3 511-687 (Painem 553; kutipan 580-690) | 4 718-903 (Sinta 739; kutipan 797-903, Ibumu 871) | 5 940-1129 (menggeleng 950, memeluk 975, tas 990; kutipan Raka 1046-1130)
// 6 1173-1392 (hujan 1198, basah 1318, menatap 1360, ujung 1374) | 7 1435-1752 (Ternyata 1435, berangkat 1496, bus 1598, berpesan 1626; kutipan Ayah 1672-1752)
// 8 1792-1956 (dibongkar 1838, takut 1890, menemukan 1915, berjanji 1947) | 9 1991-2196 (magrib 2006, bus 2046, berhenti 2051, Ayahnya turun 2121-2136, berlari 2159, memeluk 2173, Raka 2186)
// 10 2236-2370 (busnya 2294, janji 2342) | 11 2422-2526 (berubah 2511)
export const FPS = 30;
export const TOTAL = 2545;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const PLACE = { jalan: 0 };

export type Light = "day" | "golden" | "rain" | "dusk" | "night";
export type ShotDef = { id: number; a: number; b: number; light: Light; place: keyof typeof PLACE; day: number; rain?: boolean; drizzle?: boolean; sunAz?: number; sunEl?: number; flash?: boolean };
const sh = (id: number, a: number, b: number, day: number, light: Light = "golden", extra: Partial<ShotDef> = {}): ShotDef => ({ id, a, b, light, place: "jalan", day, ...extra });
/** day: 1 = sore biasa, 2 = sore hujan, 3 = menjelang magrib (gerimis, lampu jalan), 4 = kilas balik (sepia) */
export const SHOTS: ShotDef[] = [
  // sore sepulang sekolah, not sunset: sun at 30 deg so the warung and houses on the south side do not shade the whole street
  sh(1, 0, 250, 1, "golden", { sunEl: 30 }), sh(2, 250, 490, 1, "golden", { sunEl: 30 }), sh(3, 490, 705, 1, "golden", { sunEl: 30 }),
  sh(4, 705, 860, 1, "golden", { sunEl: 30 }), sh(5, 860, 940, 1, "golden", { sunEl: 30 }), sh(6, 940, 1150, 1, "golden", { sunEl: 30 }),
  sh(7, 1150, 1410, 2, "rain", { rain: true }),
  sh(8, 1410, 1775, 4, "golden", { flash: true, sunEl: 30 }),
  sh(9, 1775, 1975, 2, "rain", { rain: true }),
  sh(10, 1975, 2215, 3, "dusk", { rain: true, drizzle: true }), sh(11, 2215, 2400, 3, "dusk", { rain: true, drizzle: true }), sh(12, 2400, TOTAL, 3, "dusk", { rain: true, drizzle: true }),
];
/** crossfades only where the time changes: the rain (7), the flashback (8), back to the rain (9), magrib (10) */
export const XFADE: Record<number, number> = { 7: 18, 8: 24, 9: 24, 10: 18 };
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
const k = (f: number, pos: V3, look: V3, dur = 28, rate = 0.0022, rest: Partial<Cam> = {}): Key => ({ f, dur, s: dolly(pos, look, f, rate, rest) });
const tk = (f: number, dur: number, p0: V3, l0: V3, p1: V3, l1: V3, f0: number, f1: number, rest: Partial<Cam> = {}): Key => ({ f, dur, s: track(p0, l0, p1, l1, f0, f1, rest) });
const CAMS: Record<number, Key[]> = {
  // 1: high over the street by the school gate, kids pour out; Raka walks west and sits at the curb (95); down to a medium on him by "halte" (181)
  1: [tk(0, 0, [7.5, 9.0, 10.5], [4.2, 0.2, -1.2], [3.2, 3.2, 7.2], [1.2, 0.7, 0.4], 0, 150, { fov: 48 }),
    tk(150, 30, [3.2, 3.2, 7.2], [1.2, 0.7, 0.4], [1.3, 1.15, 4.3], [0.3, 0.62, 1.0], 150, 250, { fov: 44 })],
  // 2: back and wider: the old halte stands like a memory behind him, its bench (335) and roof (352) fade away (369); along the empty trotoar to the one small tree (441-452)
  2: [tk(250, 0, [2.6, 1.9, 7.4], [0.2, 1.3, -0.6], [3.0, 1.85, 6.6], [0.6, 1.25, -0.7], 250, 395, { fov: 50 }),
    tk(395, 30, [3.0, 1.85, 6.6], [0.6, 1.25, -0.7], [5.6, 1.6, 4.0], [3.4, 1.4, -0.9], 395, 490, { fov: 48 })],
  // 3: across the road to warung Bu Painem: she whispers with her tea (580-690); "Dia menunggu apa?" over the shoulders of the ibu-ibu toward Raka (655-705)
  3: [tk(490, 0, [-0.4, 1.7, 4.0], [-0.4, 1.2, 9.5], [-0.6, 1.65, 4.6], [-0.4, 1.2, 9.5], 490, 640, { fov: 50 }),
    tk(640, 26, [1.9, 1.5, 6.2], [0.2, 1.4, 8.65], [1.5, 1.48, 6.5], [0.2, 1.4, 8.65], 640, 668, { fov: 44 }),
    tk(664, 26, [1.5, 1.48, 6.5], [0.35, 0.78, 1.1], [1.3, 1.45, 5.6], [0.35, 0.78, 1.1], 664, 705, { fov: 40 })],
  // 4: back across the road: Sinta walks up with her pink umbrella and stands by Raka (739-790), "Ka, kamu tidak pulang?" (797)
  4: [tk(705, 0, [2.6, 1.35, 5.0], [0.75, 0.9, 0.75], [2.4, 1.3, 4.6], [0.75, 0.9, 0.75], 705, 860, { fov: 46 })],
  // 5: "Ibumu pasti mencari" (871): glide west to Raka's teras, his mother looks down the street
  5: [tk(860, 0, [-7.6, 1.7, 6.6], [-9.4, 1.5, 11.0], [-8.0, 1.75, 7.2], [-9.4, 1.5, 11.0], 860, 940, { fov: 46 })],
  // 6: back to Raka: he shakes his head (950), hugs his bag (975-990), "Sebentar lagi..." (1046-1130)
  6: [tk(940, 0, [1.4, 1.05, 3.9], [0.5, 0.7, 1.0], [0.95, 0.95, 3.2], [0.4, 0.68, 1.0], 940, 1150, { fov: 42 })],
  // 7: rain (1198): from high above down to Raka soaked (1318), then low along the road to where he stares, the end of the street (1360-1374)
  7: [tk(1150, 0, [4.0, 10.0, 10.0], [0.3, 0.0, 0.8], [2.0, 3.0, 6.4], [0.3, 0.6, 1.0], 1150, 1280, { fov: 48 }),
    tk(1280, 30, [2.0, 3.0, 6.4], [0.3, 0.6, 1.0], [1.2, 1.0, 3.4], [0.3, 0.68, 1.1], 1280, 1335, { fov: 44 }),
    tk(1335, 26, [3.0, 1.0, 1.6], [-20.0, 1.0, 1.15], [2.2, 0.95, 1.45], [-20.0, 1.05, 1.1], 1335, 1410, { fov: 52 })],
  // 8: years ago (sepia): the halte whole, little Raka and his mother on the bench, his father with his bag (1435-1560); the bus pulls in (1598);
  //    "Kalau Ayah pulang, tunggu Ayah di halte ini, ya" close (1672-1752); he climbs aboard (1752-1775)
  8: [tk(1410, 0, [2.2, 2.0, 7.0], [0.0, 1.3, -0.9], [2.8, 1.7, 3.6], [0.0, 1.1, -0.9], 1410, 1560, { fov: 50 }),
    tk(1560, 40, [3.6, 1.6, 1.5], [-2.0, 1.2, 0.2], [3.3, 1.55, 1.3], [-2.0, 1.2, 0.2], 1560, 1640, { fov: 52 }),
    tk(1640, 30, [2.2, 1.45, 1.8], [-0.25, 1.15, -0.8], [1.9, 1.4, 1.5], [-0.25, 1.15, -0.8], 1640, 1745, { fov: 50 }),
    tk(1745, 20, [1.9, 1.4, 1.3], [-1.2, 1.2, 0.6], [2.0, 1.45, 1.35], [-1.6, 1.3, 1.0], 1745, 1775, { fov: 48 })],
  // 9: back in the rain, the same place without its halte: Raka afraid (1890); Pak Haji comes with his umbrella and holds it over him (1880-1975)
  9: [tk(1775, 0, [2.2, 1.35, 4.4], [0.4, 0.9, 0.7], [1.5, 1.25, 3.7], [0.6, 1.0, 0.7], 1775, 1975, { fov: 46 })],
  // 10: magrib, drizzle, the lamps on (2006): the bus's lights come down the road (2046) and stop (2051); to the door: his father steps down (2121-2136); he runs (2159) and hugs Raka (2173)
  10: [tk(1975, 0, [4.6, 1.3, 4.6], [-6.0, 1.3, 1.6], [4.2, 1.3, 4.3], [-6.0, 1.3, 1.6], 1975, 2070, { fov: 48 }),
    tk(2070, 40, [-1.0, 1.7, 3.2], [-5.5, 1.3, 1.4], [-1.4, 1.6, 2.6], [-5.6, 1.3, 1.3], 2070, 2100, { fov: 48 }),
    tk(2100, 34, [-1.7, 1.55, 0.2], [-6.0, 1.25, 1.2], [-1.5, 1.55, 0.0], [-5.8, 1.25, 1.1], 2100, 2145, { fov: 48 }),
    tk(2145, 26, [-2.6, 1.7, 4.0], [-2.1, 1.05, 0.45], [-2.2, 1.65, 3.6], [-1.8, 1.05, 0.45], 2145, 2215, { fov: 50 })],
  // 11: close on the hug from behind his father: Raka's face over his shoulder, crying and smiling; the bus pulls away behind them ("busnya" 2294); "janji" (2342)
  11: [tk(2215, 0, [-4.7, 1.65, 0.0], [-1.6, 1.55, 0.5], [-4.1, 1.7, 0.1], [-1.6, 1.55, 0.5], 2215, 2320, { fov: 42 }),
    tk(2320, 30, [-4.1, 1.7, 0.1], [-1.6, 1.55, 0.5], [-3.9, 2.2, -0.4], [-1.6, 1.5, 0.5], 2320, 2400, { fov: 44 })],
  // 12: up into the dusk over the street, the lamps, the warung watching
  12: [tk(2400, 0, [-3.9, 2.2, -0.4], [-1.6, 1.5, 0.5], [2.5, 13.0, 11.0], [-1.8, 0.0, 2.0], 2400, TOTAL, { fov: 50 })],
};
/** frames the camera takes to glide from the previous shot's framing to this one (same place + light, no crossfade) */
export const BLEND = 28;
export const BLENDS: Record<number, number> = { 2: 30, 3: 60, 4: 60, 5: 56, 6: 56, 11: 30, 12: 24 };
export const blends = (id: number) => id > 1 && !XFADE[id] && SHOTS[id - 2].place === SHOTS[id - 1].place && SHOTS[id - 2].day === SHOTS[id - 1].day;
/** demo stills only: camera override by frame (empty in the real video) */
export const DEMO: Record<number, Cam> = {};
export const camAt = (id: number, f: number): Cam => {
  if (DEMO[f]) return DEMO[f];
  const cur = run(CAMS[id], f);
  const a = SHOTS[id - 1].a;
  const bl = BLENDS[id] ?? BLEND;
  if (blends(id) && f < a + bl) return mix(run(CAMS[id - 1], f), cur, glide((f - a + 1) / (bl + 1)));
  return cur;
};

// ---------------- lens: depth of field only where there is a subject (close-ups, mediums) ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const at = (x: number, y: number, z: number) => () => [x, y, z] as V3;
// no blur at all (user's choice, 13 Dec 2026): every frame sharp
export const DOF: Dof[] = [{ f: 0, cInf: 0 }];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const kk = Math.min(1, (f - d.f) / (d.dur ?? 20));
  return { cInf: p.cInf + (d.cInf - p.cInf) * kk, focus: d.focus };
};
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
void track;
