// "Kangkung yang Tertinggal di Pagar": 10 shots timed to stories/kangkung/audio/words.json (30 fps, 82.8 s voice, the user's own recording).
// Words (frames): 1 0-230 (Mang Ujang 25, kangkung 70, pagar 84, biru 124, mengetuk 167, bayar 217) | 2 255-500 (tiga 262, bulan 269, Jam enam 311,
// gerobaknya 366, berhenti 385, kangkung digantung 413-444, pergi 475, bersiul 490) | 3 536-893 (lapak 540, berbisik 587; Darsih 634-702, yakin 748;
// Ningsih 778-848, sahut 864) | 4 923-1106 (Gosipnya 923, utang 1029, cari muka 1089) | 5 1141-1340 (Senin 1141, bersembunyi 1174, tiang listrik 1207,
// gerobak pergi 1263, mengendap 1299, pagar biru 1316) | 6 1377-1538 (Pintu pagar berderit terbuka 1377-1404, keluar 1446, janda 1477, kakek bertongkat 1520)
// 7 1570-1778 (Pak Harun 1570, Guru SD 1610, istrinya meninggal 1684, kakinya 1727, pasar 1771) | 8 1807-1952 (mengejar 1820, ujung gang 1854, "Mang!" 1893,
// "Kenapa nggak bilang?" 1922) | 9 1979-2241 (tersenyum 2003; Ujang 2047-2241: bekal 2101, Pak Harun 2149, separuh 2182, gantian 2229)
// 10 2278-2485 (Besok paginya 2278, dua 2350, bungkusan 2358, kangkung 2408, tempe 2451, Bu Darsih 2468)
export const FPS = 30;
export const TOTAL = 2530;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const PLACE = { jalan: 0 };

export type Light = "day" | "golden" | "rain" | "dusk" | "night";
export type ShotDef = { id: number; a: number; b: number; light: Light; place: keyof typeof PLACE; day: number; rain?: boolean; drizzle?: boolean; sunAz?: number; sunEl?: number; flash?: boolean };
const sh = (id: number, a: number, b: number, day: number, light: Light = "golden", extra: Partial<ShotDef> = {}): ShotDef => ({ id, a, b, light, place: "jalan", day, ...extra });
/** day: 1 = pagi pertama (opening), 2 = pagi lain tiga bulan kemudian (the routine, the gossip), 3 = Senin pagi, 4 = besok paginya.
 *  Morning light everywhere: sun about 32 degrees up from the north-east, fixed in the world (world.ts shotSun). */
const M = { sunEl: 32 };
export const SHOTS: ShotDef[] = [
  sh(1, 0, 258, 1, "day", M),
  sh(2, 258, 530, 2, "day", M), sh(3, 530, 915, 2, "day", M), sh(4, 915, 1141, 2, "day", M),
  sh(5, 1141, 1370, 3, "day", M), sh(6, 1370, 1560, 3, "day", M), sh(7, 1560, 1800, 3, "day", M), sh(8, 1800, 1975, 3, "day", M), sh(9, 1975, 2278, 3, "day", M),
  sh(10, 2278, TOTAL, 4, "day", M),
];
/** crossfades only where the day changes: three months later (2), Senin (5), besok paginya (10) */
export const XFADE: Record<number, number> = { 2: 20, 5: 24, 10: 24 };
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
  // 1: high over the kampung street, down to Mang Ujang at the blue fence as he hangs the kangkung (70-90); "Nggak mengetuk" (167): along the fence
  //    to the shut door; "Nggak minta bayar" (217): he walks back to his cart
  1: [tk(0, 0, [-3.6, 11.0, 1.6], [-8.4, 0.6, 9.6], [-6.3, 1.75, 6.3], [-8.3, 1.0, 9.9], 0, 135, { fov: 48 }),
    tk(135, 30, [-6.3, 1.75, 6.3], [-8.3, 1.0, 9.9], [-6.9, 1.65, 5.9], [-9.0, 1.15, 10.1], 135, 258, { fov: 46 })],
  // 2: three months later, 06.05: the cart comes from the east along the trotoar (258-385) and stops; the kangkung from its handle onto the nail (413-444);
  //    off he goes west, whistling (460-530)
  2: [tk(258, 0, [-2.6, 1.8, 5.5], [-5.2, 1.0, 9.2], [-6.6, 1.7, 5.6], [-9.2, 1.0, 9.6], 258, 385, { fov: 48 }),
    tk(392, 26, [-6.6, 1.55, 7.0], [-8.2, 1.05, 10.0], [-6.9, 1.5, 7.3], [-8.3, 1.05, 10.0], 392, 458, { fov: 44 }),
    tk(458, 26, [-6.9, 1.5, 7.3], [-8.6, 1.05, 10.0], [-8.4, 1.6, 6.4], [-11.0, 1.15, 9.3], 458, 530, { fov: 46 })],
  // 3: east along the trotoar to the lapak sayur: the ibu-ibu whisper (587); Bu Darsih, sure of it (634-757); Bu Ningsih waves it off (778-893)
  3: [tk(530, 0, [-3.0, 1.6, 6.2], [-2.3, 1.2, 9.9], [-2.85, 1.55, 6.6], [-2.3, 1.2, 9.9], 530, 610, { fov: 46 }),
    tk(610, 30, [-2.85, 1.55, 6.6], [-2.3, 1.3, 9.8], [-2.7, 1.5, 6.95], [-2.3, 1.3, 9.8], 610, 765, { fov: 44 }),
    tk(765, 30, [-2.05, 1.5, 6.9], [-2.15, 1.3, 9.8], [-1.85, 1.5, 7.05], [-2.15, 1.3, 9.8], 765, 915, { fov: 44 })],
  // 4: across the road the gossip spreads to the pos ronda: "punya utang" (1029), "cari muka" (1089)
  4: [tk(915, 0, [-4.9, 2.0, 5.2], [-7.9, 1.1, -0.6], [-5.8, 1.75, 3.4], [-8.0, 1.05, -0.6], 915, 1010, { fov: 48 }),
    tk(1010, 30, [-5.8, 1.75, 3.4], [-8.0, 1.05, -0.6], [-6.5, 1.6, 2.8], [-8.0, 1.05, -0.55], 1010, 1141, { fov: 46 })],
  // 5: Senin: Bu Darsih behind the tiang listrik, Mang Ujang at the fence beyond it (1141-1225); the cart leaves (1258-1284);
  //    she creeps to the blue fence (1290-1360)
  5: [tk(1141, 0, [-1.2, 1.6, 9.45], [-6.0, 1.3, 9.85], [-1.5, 1.55, 9.5], [-6.0, 1.3, 9.85], 1141, 1245, { fov: 46 }),
    tk(1245, 30, [-1.5, 1.55, 9.5], [-6.0, 1.3, 9.85], [-1.9, 1.55, 9.4], [-7.0, 1.2, 9.8], 1245, 1300, { fov: 46 }),
    tk(1300, 26, [-1.9, 1.55, 9.4], [-7.0, 1.2, 9.8], [-4.6, 1.5, 8.5], [-8.3, 1.1, 10.0], 1300, 1370, { fov: 44 })],
  // 6: the gate creaks open (1380-1410); out of the door comes not a janda but an old man with a tongkat (1440-1540)
  6: [tk(1370, 0, [-6.5, 1.5, 6.8], [-8.75, 1.15, 10.0], [-6.85, 1.5, 6.6], [-8.75, 1.15, 10.0], 1370, 1440, { fov: 48 }),
    tk(1440, 30, [-6.85, 1.5, 6.6], [-8.75, 1.2, 10.0], [-7.1, 1.5, 6.45], [-8.6, 1.2, 9.95], 1440, 1560, { fov: 48 })],
  // 7: Pak Harun steps out to the nail and takes the kangkung; once the SD teacher (1610); his wife (1684); too weak to walk to the market (1727-1778)
  7: [tk(1560, 0, [-7.1, 1.5, 6.45], [-8.6, 1.2, 9.95], [-7.2, 1.45, 6.6], [-8.4, 1.3, 9.7], 1560, 1640, { fov: 46 }),
    tk(1640, 30, [-7.2, 1.45, 6.6], [-8.4, 1.35, 9.7], [-7.45, 1.5, 6.9], [-8.45, 1.45, 9.7], 1640, 1725, { fov: 46 }),
    tk(1725, 30, [-7.45, 1.5, 6.9], [-8.45, 1.45, 9.7], [-7.0, 1.6, 6.3], [-8.6, 1.3, 9.8], 1725, 1800, { fov: 48 })],
  // 8: Bu Darsih runs after the cart to the ujung gang (1807-1867): "Mang!" (1893) "Kenapa nggak bilang?" (1922-1952)
  8: [tk(1800, 0, [-6.0, 1.5, 6.0], [-8.4, 1.1, 9.4], [-10.9, 1.55, 6.1], [-13.8, 1.15, 9.2], 1800, 1885, { fov: 48 }),
    tk(1885, 30, [-11.6, 1.55, 6.5], [-13.9, 1.3, 9.2], [-11.9, 1.52, 6.8], [-13.9, 1.3, 9.2], 1885, 1975, { fov: 46 })],
  // 9: Mang Ujang only smiles (1979-2017); "Dulu saya sering nggak bawa bekal" (2047-2110); "Pak Harun bagi nasinya separuh" (2132-2194); "Sekarang gantian" (2217-2241)
  9: [tk(1975, 0, [-13.1, 1.55, 6.0], [-14.05, 1.4, 9.15], [-13.35, 1.55, 6.35], [-14.05, 1.4, 9.15], 1975, 2040, { fov: 46 }),
    tk(2040, 30, [-13.35, 1.55, 6.35], [-14.05, 1.45, 9.15], [-13.65, 1.6, 6.45], [-14.1, 1.45, 9.1], 2040, 2140, { fov: 46 }),
    tk(2140, 30, [-13.65, 1.6, 6.45], [-14.1, 1.45, 9.1], [-13.0, 1.65, 6.0], [-14.0, 1.5, 9.1], 2140, 2278, { fov: 48 })],
  // 10: the next morning: two bundles on the blue fence (2350); the kangkung (2391-2418) and the tempe from Bu Darsih (2437-2481); Pak Harun at the gate;
  //     up over the street, Bu Darsih and Mang Ujang peeking from behind the tiang listrik
  10: [tk(2278, 0, [-7.2, 1.3, 8.5], [-8.25, 1.1, 10.2], [-7.35, 1.3, 8.7], [-8.25, 1.1, 10.2], 2278, 2380, { fov: 42 }),
    tk(2380, 30, [-6.6, 1.55, 7.4], [-8.9, 1.2, 10.1], [-6.4, 1.6, 7.1], [-8.6, 1.2, 10.0], 2380, 2440, { fov: 46 }),
    tk(2440, 30, [-6.4, 1.6, 7.1], [-8.6, 1.2, 10.0], [-6.2, 10.5, 0.8], [-6.3, 0.3, 9.9], 2440, TOTAL, { fov: 56 })],
};
/** frames the camera takes to glide from the previous shot's framing to this one (same place + light, no crossfade) */
export const BLEND = 28;
export const BLENDS: Record<number, number> = { 3: 50, 4: 50, 6: 30, 7: 30, 8: 30, 9: 34 };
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
