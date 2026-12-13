// "Nenek Itu Menyiram Bunga di Pot yang Sudah Mati": 11 shots timed to stories/nenek/audio/words.json (30 fps, 63.5 s voice).
// Sentences (frames): 1 0-116 (Nenek Waginem 37, menyiram 59, pot teras 87) | 2 142-272 (mati 211, daunnya gugur 246) | 3 320-427 (Warga berbisik 320, kutipan 381-427)
// 4 470-585 (Sinta 470, bertanya 507; kutipan Sinta 539-585) | 5 631-755 (tersenyum 646; kutipan Nenek 691-755) | 6 800-960 (berbisik 843; kutipan Nenek 881-960)
// 7 1014-1248 (kilas balik: ditanam 1061, merantau 1105; kutipan Bambang 1145-1248, pulang 1234) | 8 1286-1407 (menyiramnya 1352, menunggu 1394)
// 9 1452-1578 (pulang 1474, bibit 1490, senyum paling lebar 1540-1578) | 10 1627-1727 (disiram 1640, harapan 1711) | 11 1769-1902 (Pernahkah 1769)
export const FPS = 30;
export const TOTAL = 1935;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const PLACE = { kampung: 0 };

export type Light = "day" | "golden" | "rain" | "dusk" | "night";
export type ShotDef = { id: number; a: number; b: number; light: Light; place: keyof typeof PLACE; day: number; rain?: boolean; sunAz?: number; sunEl?: number; flash?: boolean };
const sh = (id: number, a: number, b: number, day: number, flash = false): ShotDef => ({ id, a, b, light: "golden", place: "kampung", day, flash });
/** day: 1 = pagi (sekarang), 2 = kilas balik bertahun-tahun lalu (sepia), 3 = sore, Bambang pulang */
export const SHOTS: ShotDef[] = [
  sh(1, 0, 142, 1), sh(2, 142, 300, 1), sh(3, 300, 455, 1), sh(4, 455, 538, 1), sh(5, 538, 628, 1), sh(6, 628, 780, 1), sh(7, 780, 990, 1),
  sh(8, 990, 1270, 2, true), sh(9, 1270, 1430, 1), sh(10, 1430, 1595, 3), sh(11, 1595, TOTAL, 3),
];
export const XFADE: Record<number, number> = { 8: 20, 9: 20, 10: 16, 11: 14 };   // shot 1-7: satu lokasi dan waktu, tanpa cut (kamera meluncur)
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
const H = PLACE.kampung;
const k = (f: number, pos: V3, look: V3, dur = 28, rate = 0.0022, rest: Partial<Cam> = {}): Key => ({ f, dur, s: dolly(pos, look, f, rate, rest) });
const tk = (f: number, dur: number, p0: V3, l0: V3, p1: V3, l1: V3, f0: number, f1: number, rest: Partial<Cam> = {}): Key => ({ f, dur, s: track(p0, l0, p1, l1, f0, f1, rest) });
const CAMS: Record<number, Key[]> = {
  // 1: down from the air over the gang to Nenek watering the pot on her teras
  1: [tk(0, 0, [H - 5.2, 4.4, 1.9], [H - 10.0, 0.9, -2.4], [H - 8.4, 1.4, 1.9], [H - 10.55, 1.0, -2.55], 0, 142, { fov: 42 })],
  // 2: low and close on the pot: the dead twigs, the leaves letting go
  2: [tk(142, 0, [H - 8.8, 1.05, 0.4], [H - 10.55, 1.0, -2.6], [H - 8.2, 1.25, 0.6], [H - 10.2, 1.15, -2.6], 142, 300, { fov: 42 }), tk(272, 28, [H - 8.2, 1.25, 0.6], [H - 10.2, 1.15, -2.6], [H - 6.5, 1.5, 0.2], [H - 1.0, 1.1, -1.5], 272, 300, { fov: 44 })],
  // 3: the warung kopi: the three whisperers on the bench
  3: [tk(300, 40, [H - 3.8, 1.6, 0.3], [H + 1.5, 1.0, -1.4], [H - 2.0, 1.5, 0.2], [H + 1.3, 1.1, -1.8], 300, 455, { fov: 48 })],
  // 4: pasar bunga: Mas Joko's fresh melati, Sinta remembers the dry pot
  4: [tk(455, 40, [H - 9.4, 1.55, 0.0], [H - 4.4, 1.35, 3.5], [H - 9.0, 1.5, 0.4], [H - 5.2, 1.3, -0.2], 455, 538, { fov: 50 })],
  // 5: halaman samping: the lush pots, Nenek and Sinta walk to the sumur
  5: [tk(538, 0, [H - 8.8, 1.45, 0.2], [H - 6.2, 1.2, -1.8], [H - 5.0, 1.5, -0.2], [H - 6.3, 1.1, -5.6], 538, 628, { fov: 50 })],
  // 6: at the sumur: Nenek dips her gayung, smiles, "Sudah, jangan dipikirkan."
  6: [tk(628, 40, [H - 3.5, 1.4, -3.0], [H - 6.4, 1.1, -6.5], [H - 3.2, 1.4, -4.0], [H - 6.3, 1.2, -6.5], 628, 745, { fov: 48 }), tk(745, 35, [H - 3.2, 1.4, -4.0], [H - 6.3, 1.2, -6.5], [H - 2.8, 1.5, 0.6], [H - 6.2, 1.2, -3.0], 745, 780, { fov: 48 })],
  // 7: teras: Nenek whispers to the pot, Sinta overhears
  7: [tk(780, 30, [H - 8.5, 1.35, 2.0], [H - 11.2, 1.05, -2.6], [H - 9.2, 1.3, 1.5], [H - 11.0, 1.1, -2.5], 780, 990, { fov: 46 })],
  // 8: flashback (sepia): young Bambang by the green pot, young Nenek beside him
  8: [tk(990, 30, [H - 8.4, 1.3, 2.0], [H - 10.4, 1.0, -2.5], [H - 8.9, 1.25, 1.6], [H - 10.3, 1.05, -2.4], 990, 1140, { fov: 48 }), tk(1140, 40, [H - 8.9, 1.25, 1.6], [H - 10.3, 1.05, -2.4], [H - 8.5, 1.3, 2.0], [H - 10.2, 1.1, -2.3], 1140, 1270, { fov: 47 })],
  // 9: teras again: Nenek waters, sits to wait; Sinta sits beside her
  9: [tk(1270, 30, [H - 9.6, 1.15, 1.9], [H - 11.2, 0.95, -2.7], [H - 7.9, 1.3, 1.9], [H - 11.6, 1.0, -2.6], 1270, 1430, { fov: 48 })],
  // 10: the gang by the mushola, afternoon: Dafa sees him first, Bambang walks in, close on his widest smile
  10: [tk(1430, 0, [H + 24.2, 1.45, 1.5], [H + 33.0, 1.1, -0.3], [H + 27.0, 1.5, 1.4], [H + 34.5, 1.2, 0.0], 1430, 1498, { fov: 46 }), k(1498, [H + 29.0, 1.5, 1.2], [H + 37.0, 1.3, 0.35], 40, 0.0005, { fov: 44 }), k(1535, [H + 31.4, 1.5, 0.7], [H + 34.4, 1.5, 0.3], 36, 0.0004, { fov: 40 })],
  // 11: the teras at the end: Bambang plants the seedling, they hold hands, the camera rises over the kampung
  11: [k(1595, [H - 5.6, 1.5, 2.0], [H - 9.0, 1.2, -1.9], 0, 0.0006, { fov: 46 }), k(1630, [H - 7.7, 1.4, 1.4], [H - 10.2, 0.95, -2.3], 40, 0.0007, { fov: 44 }),
    k(1735, [H - 8.4, 1.55, 0.6], [H - 10.2, 1.25, -2.3], 40, 0.0006, { fov: 42 }),
    tk(1790, 30, [H - 8.4, 1.55, 0.6], [H - 10.2, 1.25, -2.3], [H - 6.2, 4.4, 1.9], [H - 10.0, 1.0, -2.5], 1790, 1850, { fov: 46 }),
    tk(1850, 30, [H - 6.2, 4.4, 1.9], [H - 10.0, 1.0, -2.5], [H + 3.0, 15.0, 13.0], [H - 8.0, 0.0, -3.0], 1850, 1935, { fov: 50 })],
};
/** frames the camera takes to glide from the previous shot's framing to this one (same place + light, no crossfade) */
export const BLEND = 28;
export const BLENDS: Record<number, number> = { 2: 28, 3: 60, 4: 56, 5: 50, 6: 30, 7: 70 };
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
