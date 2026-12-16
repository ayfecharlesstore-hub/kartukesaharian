// "Ibu Kantin yang Selalu Salah Hitung Kembalian": 11 shots timed to stories/kantin/audio/words.json (30 fps, 75.9 s voice, the user's own recording).
// Words (frames): 1 0-185 (Bu Sri 0, dua puluh tahun 24-39, kantin sekolah 61-69, Tapi 101, menghitung kembalian 132-143) | 2 185-405 (Gorengan seribu 187-201,
// Bayar dua ribu 226-239, Kembaliannya... dua ribu 265-313, Setiap hari 342) | 3 405-600 KELAS (Di kelas 415, Dimas berbisik 442-463, "Bu Sri udah pikun" 505-523,
// "Kita manfaatin aja" 548-573) | 4 600-830 (Jam istirahat 606, antre panjang 655-673, Dimas menyodorkan dua ribu 695-728, senyum lebar 743, Kembaliannya seribu 786-802)
// 5 830-1045 (Pas 832, Rani pas 860-883, Semuanya pas 903-921, Cuma satu anak 952, lebih 993, Bayu 1024) | 6 1045-1130 KELAS (Anak pendiam 1057, paling belakang 1085)
// 7 1130-1440 besoknya (Dimas mengintip 1163-1171, tiang kantin 1198, Bayu bayar koin lima ratus 1240-1281, gorengan 1339, teh manis 1363, kembalian seribu 1394-1407)
// 8 1440-1595 (Dimas langsung maju 1451-1466, "Bu! Bayu curang! Ibu dikerjain!" 1495-1580) | 9 1595-1880 (jari di bibirnya 1624-1635, "Ssst" 1662, Ibunya Bayu sakit 1687-1708,
// lima ratus 1762-1770, gratis 1822, malu 1851) | 10 1880-2055 (Dimas menoleh 1892-1900, Bayu membungkus separuh 1932-1957, adiknya di rumah 2010-2025)
// 11 2055-2320 besok paginya (2067, Dimas bayar dua ribu 2106-2127, satu gorengan 2141-2148, "Kembaliannya simpan aja, Bu" 2187-2217, "Buat hitungan yang salah besok" 2238-2270)
export const FPS = 30;
export const TOTAL = 2320;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const PLACE = { kantin: 0, kelas: 0 };

export type Light = "day" | "golden" | "rain" | "dusk" | "night";
export type ShotDef = { id: number; a: number; b: number; light: Light; place: keyof typeof PLACE; day: number; rain?: boolean; drizzle?: boolean; sunAz?: number; sunEl?: number; flash?: boolean };
const sh = (id: number, a: number, b: number, day: number, place: keyof typeof PLACE, extra: Partial<ShotDef> = {}): ShotDef => ({ id, a, b, light: "day", place, day, ...extra });
/** day: 1 = the first day (morning sale, class, jam istirahat), 2 = besoknya, 3 = besok paginya. Late-morning sun, about 48 degrees up (camera-relative, world.ts). */
const M = { sunEl: 48 };
export const SHOTS: ShotDef[] = [
  sh(1, 0, 185, 1, "kantin", M), sh(2, 185, 405, 1, "kantin", M),
  sh(3, 405, 600, 1, "kelas", M),
  sh(4, 600, 830, 1, "kantin", M), sh(5, 830, 1045, 1, "kantin", M),
  sh(6, 1045, 1130, 1, "kelas", M),
  sh(7, 1130, 1440, 2, "kantin", M), sh(8, 1440, 1595, 2, "kantin", M), sh(9, 1595, 1880, 2, "kantin", M), sh(10, 1880, 2055, 2, "kantin", M),
  sh(11, 2055, TOTAL, 3, "kantin", M),
];
/** crossfades where the place or the day changes: into the class (3, 6), back to the kantin (4), besoknya (7), besok paginya (11) */
export const XFADE: Record<number, number> = { 3: 22, 4: 22, 6: 20, 7: 24, 11: 24 };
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
  // 1: high over the schoolyard down to the kantin: Bu Sri behind her etalase, a boy buying (0-120); "nggak pernah bisa menghitung" (132): closer
  1: [tk(0, 0, [9.0, 3.2, 14.0], [8.8, 1.4, 0.0], [10.3, 1.7, 5.6], [8.7, 1.3, 0.0], 0, 125, { fov: 50 }),
    tk(125, 30, [10.3, 1.7, 5.6], [8.7, 1.3, 0.0], [10.1, 1.6, 4.9], [8.6, 1.3, 0.0], 125, 185, { fov: 46 })],
  // 2: from the east end of the counter: seribu (187), the boy pays dua ribu (226), gets dua ribu back (265-313); "setiap hari" (342): back a little
  2: [tk(185, 0, [12.4, 1.55, 4.8], [8.8, 1.2, 0.25], [12.0, 1.5, 4.4], [8.8, 1.2, 0.25], 185, 340, { fov: 50 }),
    tk(340, 30, [12.0, 1.5, 4.4], [8.8, 1.2, 0.25], [12.6, 1.7, 5.2], [8.9, 1.1, 0.6], 340, 405, { fov: 50 })],
  // 3: KELAS 5 from the front corner by the chalkboard: the kids face us; push in to Dimas whispering (442-500), "pikun" (523), "manfaatin" (556)
  3: [tk(405, 0, [-11.6, 1.8, -0.95], [-7.4, 0.95, -4.0], [-9.4, 1.42, -2.65], [-7.4, 1.0, -3.95], 405, 505, { fov: 48 }),
    tk(505, 30, [-9.4, 1.42, -2.65], [-7.4, 1.0, -3.95], [-10.2, 1.55, -2.1], [-7.7, 1.05, -3.95], 505, 600, { fov: 46 })],
  // 4: jam istirahat: the queue at the kantin seen from the yard (624-690); in to Dimas holding out dua ribu (695-760); seribu back (786)
  4: [tk(600, 0, [13.5, 1.85, 6.2], [9.1, 1.0, 1.6], [13.0, 1.75, 5.6], [9.1, 1.0, 1.4], 600, 690, { fov: 50 }),
    tk(690, 30, [13.0, 1.75, 5.6], [9.1, 1.0, 1.4], [11.6, 1.5, 4.6], [8.8, 1.15, 0.3], 690, 830, { fov: 48 })],
  // 5: "Pas" (832); Rani pas (860-883); everyone pas (903); "cuma satu anak" (952): along the queue to Bayu at its end (1024)
  5: [tk(830, 0, [11.6, 1.5, 4.6], [8.8, 1.15, 0.3], [11.5, 1.5, 4.7], [8.5, 1.05, 1.2], 830, 945, { fov: 48 }),
    tk(945, 30, [11.5, 1.5, 4.7], [8.5, 1.05, 1.2], [12.4, 1.5, 4.4], [8.85, 1.05, 3.0], 945, 990, { fov: 46 })],
  // 6: KELAS 5 again: Bayu alone in the back row (1057-1100)
  6: [tk(1045, 0, [-6.6, 1.9, -1.0], [-4.8, 0.8, -6.1], [-5.6, 1.4, -3.6], [-4.75, 0.85, -6.25], 1045, 1130, { fov: 46 })],
  // 7: besoknya: behind Dimas at the pillar west of the kantin (1136-1230); then to the counter: koin lima ratus (1240-1281), gorengan, teh manis, seribu (1311-1407)
  7: [tk(1130, 0, [3.1, 2.0, 5.2], [8.9, 1.25, 0.6], [3.3, 1.95, 5.0], [8.7, 1.2, 0.6], 1130, 1225, { fov: 50 }),
    tk(1225, 34, [3.3, 1.95, 5.0], [8.7, 1.2, 0.6], [5.6, 1.45, 4.8], [8.6, 1.1, 0.6], 1225, 1440, { fov: 48 })],
  // 8: Dimas strides in (1451-1490) and points at Bayu: "Bu! Bayu curang! Ibu dikerjain!" (1495-1580)
  8: [tk(1440, 0, [12.3, 1.6, 5.1], [8.45, 1.2, 0.6], [12.1, 1.6, 4.9], [8.4, 1.2, 0.6], 1440, 1595, { fov: 50 })],
  // 9: Bu Sri, finger on her lips (1613-1662); why (1687-1860), Dimas listening; Bayu goes off to the bench
  9: [tk(1595, 0, [10.35, 1.45, 1.95], [8.85, 1.3, -0.35], [10.2, 1.4, 1.75], [8.85, 1.3, -0.35], 1595, 1700, { fov: 42 }),
    tk(1700, 30, [10.2, 1.4, 1.75], [8.85, 1.3, -0.35], [12.2, 1.6, 4.6], [8.5, 1.2, 0.4], 1700, 1790, { fov: 50 })],
  // 10: Dimas turns (1892); across the yard Bayu on the bench, wrapping half his gorengan (1932-1968) for his little sister (2002-2025)
  10: [tk(1880, 0, [10.1, 1.35, 3.2], [7.8, 1.15, 1.55], [10.0, 1.35, 3.1], [7.8, 1.15, 1.55], 1880, 1925, { fov: 46 }),
    tk(1925, 30, [11.4, 1.5, 2.5], [13.2, 1.0, 4.9], [11.6, 1.5, 2.75], [13.2, 1.0, 4.9], 1925, 2055, { fov: 44 })],
  // 11: besok paginya: Dimas pays dua ribu for one gorengan (2106-2148); "Kembaliannya simpan aja, Bu" (2187-2270); up over the school
  11: [tk(2055, 0, [12.4, 1.55, 4.8], [8.8, 1.2, 0.25], [12.0, 1.5, 4.4], [8.8, 1.2, 0.25], 2055, 2180, { fov: 50 }),
    tk(2180, 30, [12.0, 1.5, 4.4], [8.8, 1.2, 0.25], [12.6, 1.7, 5.2], [8.9, 1.1, 0.6], 2180, 2245, { fov: 50 }),
    tk(2245, 30, [12.6, 1.7, 5.2], [8.9, 1.1, 0.6], [10.2, 11.5, 14.0], [8.8, 0.6, 1.0], 2245, TOTAL, { fov: 54 })],
};
/** frames the camera takes to glide from the previous shot's framing to this one (same place + light, no crossfade) */
export const BLEND = 28;
export const BLENDS: Record<number, number> = { 2: 30, 5: 30, 8: 30, 9: 30, 10: 30 };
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
