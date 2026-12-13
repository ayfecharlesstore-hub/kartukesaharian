// "Payung yang Selalu Tertinggal di Halte": 18 shots timed to the voice words (stories/bakso/audio/words.json).
// Sentence frames (30 fps): 1 0-146 | 2 166-392 (biru 235, kuning 275) | 3 421-546 (ambil 492, lari 521) | 4 577-768 (kutipan Ratna 700-748)
// 5 801-910 | 6 942-1136 (Kamis 988) | 7 1136-1303 (Lima 1136, bayangan 1211, menaruh 1236) | 8 1330-1418 (dua 1403)
// 9 1449-1548 (berhenti 1459) | 10 1576-1698 (tiga puluh 1614) | 11 1729-1885 (kutipan Nek 1729-1855, seminggu 1825) | 12 1914-2145 (dua 1998, aku 2137)
// Camera grammar: one place + one time = one continuous camera (glides, never through anyone); cuts/crossfades only when the place or time changes.
// "Pak RT Itu Membuat SIM untuk Gerobak Bakso di Kampungnya": 11 shots timed to stories/bakso/audio/words.json (30 fps).
// 1 0-257 (gerobak 41, kelereng 235) | 2 273-463 (mengangkat tangan 328, Berhenti 375, kutipan RT 375-463) | 3 506-782 (Darmi 565, Bimo 627, pucat 710, ditilang 764)
// 4 820-1127 (ponsel 865, difoto 923/963/1054, mangkok 997, urat 1115) | 5 1173-1384 (kutipan RT 1173-1384, pohon mangga 1299, garis kapur 1367)
// 6 1409-1685 (mendorong 1442, tikungan 1493, menahan napas 1546, berhenti 1640, garis 1675) | 7 1709-1912 (Bagus 1709-1795 kutipan RT, Ting 1817/1841, mengetuk 1886)
// 8 1948-2245 (menyerahkan 1984, SIM 2075, Mengemudi 2125, Mangkal 2226) | 9 2284-2635 (mangkal 2371, antre 2501, Bu RT 2530, Pak Haji 2585)
// 10 2667-2881 (tanya Slamet 2667-2725, jawab RT 2755-2881: setahun 2755, semangkuk 2818) | 11 2903-3035
export const FPS = 30;
export const TOTAL = 3042;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const PLACE = { kampung: 0 };

export type Light = "day" | "golden" | "rain" | "dusk" | "night";
export type ShotDef = { id: number; a: number; b: number; light: Light; place: keyof typeof PLACE; day: number; rain?: boolean; sunAz?: number; sunEl?: number };
const sh = (id: number, a: number, b: number, light: Light, day: number): ShotDef => ({ id, a, b, light, place: "kampung", day });
/** day: 1 = sore itu (ujian SIM), 2 = menjelang malam, gerobak resmi mangkal */
export const SHOTS: ShotDef[] = [
  sh(1, 0, 273, "golden", 1), sh(2, 273, 506, "golden", 1), sh(3, 506, 820, "golden", 1), sh(4, 820, 1173, "golden", 1), sh(5, 1173, 1409, "golden", 1),
  sh(6, 1409, 1700, "golden", 1), sh(7, 1700, 1948, "golden", 1), sh(8, 1948, 2265, "golden", 1),
  sh(9, 2265, 2667, "dusk", 2), sh(10, 2667, 2903, "dusk", 2), sh(11, 2903, TOTAL, "dusk", 2),
];
export const XFADE: Record<number, number> = { 9: 14 };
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
  // 1: from the air over the kampung, following the bakso cart in through the gapura past the warung kopi and the marble players
  1: [tk(0, 0, [H - 26, 15, 13], [H - 17, 0, 0], [H - 14, 8, 0.3], [H - 8.0, 0.8, 0.3], 0, 273, { fov: 50 })],
  // 2: low, along the gang: Pak RT raises his hand, "Berhenti."
  2: [k(273, [H + 1.9, 2.0, 1.2], [H - 2.9, 1.3, 0.95], 50, 0.0005, { fov: 46, roll: 0.03 })],
  // 3: high and wide from the west: neighbours pour out; then down onto pale Pak Slamet
  3: [k(506, [H - 14.3, 7.4, -2.15], [H - 4.7, 1.6, 0.43], 40, 0.0008, { fov: 48 }),                    // warga keluar dari rumah
    k(562, [H - 6.0, 1.35, -1.1], [H - 6.6, 1.2, 1.95], 30, 0.0010, { fov: 44 }),                          // Ibu Darmi + mangkok kosong
    k(622, [H + 1.4, 1.5, 0.4], [H - 1.7, 1.1, 1.1], 30, 0.0010, { fov: 44 }),                             // Bimo menirukan Pak RT
    k(688, [H - 5.3, 1.75, -1.75], [H - 4.98, 1.45, 0.3], 30, 0.0008, { fov: 44 })],                         // Pak Slamet pucat
  // 4: the photos, then the bowl up close
  4: [k(820, [H - 4.6, 1.65, -1.5], [H - 6.5, 1.45, 0.35], 30, 0.0008, { fov: 42 }),                     // Pak RT mengeluarkan ponsel
    k(866, [H - 8.4, 2.4, -1.6], [H - 6.0, 1.45, 0.3], 20, 0.0, { fov: 44 }),
    k(886, [H - 8.9, 1.85, 1.6], [H - 5.3, 1.45, 0.3], 30, 0.0008, { fov: 46 }),                            // dari belakang Pak RT: Pak Slamet difoto
    k(942, [H - 8.5, 1.9, -1.75], [H - 4.0, 1.1, 0.3], 24, 0.0008, { fov: 44 }),                              // gerobaknya difoto
    k(998, [H - 7.6, 1.7, 0.9], [H - 5.6, 1.3, 0.15], 30, 0.0008, { fov: 50 }),                             // mangkok baksonya difoto
    k(1066, [H - 7.7, 1.7, -0.9], [H - 5.2, 1.3, 0.3], 20, 0.0, { fov: 44 }),
    k(1085, [H - 6.2, 1.6, -1.55], [H - 4.98, 1.32, 0.3], 30, 0.0006, { fov: 42 })],                        // ... lengkap dengan bakso uratnya
  // 5: "Sekarang ujian praktik": on Pak RT, then climb high to see the route to the mango tree
  5: [k(1173, [H - 8.4, 1.8, -1.6], [H - 6.2, 1.5, -0.05], 30, 0.0008, { fov: 42 }), k(1230, [H - 8.0, 2.4, -1.5], [H - 3.5, 1.4, 0.6], 40, 0.0006, { fov: 46 }), k(1300, [H - 9.9, 8.2, 2.6], [H + 1.96, 1.14, -0.56], 60, 0.0006, { fov: 50 })],
  // 6: the exam from up high, then low at the chalk line as the cart stops on it
  6: [k(1409, [H - 9.9, 8.2, 2.6], [H + 1.96, 1.14, -0.56], 0, 0.0006, { fov: 50 }), k(1580, [H - 0.3, 1.8, -1.75], [H + 0.4, 0.25, 0.9], 45, 0.0004, { fov: 50, roll: 0.03 }), k(1662, [H + 4.9, 1.35, -1.75], [H + 1.75, 1.1, 0.35], 34, 0.0004, { fov: 48 })],
  // 7: "Bagus. Sekarang klaksonnya." Ting! Ting!
  7: [k(1700, [H + 5.8, 1.65, 0.9], [H + 1.8, 1.4, 0.55], 40, 0.0004, { fov: 44 })],
  // 8: the laminated card handed over; the twist card up front
  8: [k(1948, [H + 4.56, 1.6, -2.14], [H + 1.73, 1.37, 0.69], 30, 0.0004, { fov: 44 })],
  // 9: dusk: crane down from above the corner to the queue under the lamp
  9: [k(2265, [H - 1.0, 9.0, 3.0], [H + 5.3, 0.5, -5.5], 0, 0.0, { fov: 50 }), k(2300, [H + 3.2, 4.2, -1.2], [H + 5.8, 1.4, -5.6], 90, 0.0008, { fov: 46 }),
    k(2480, [H + 9.4, 3.0, 1.2], [H + 7.4, 1.1, -4.8], 30, 0.0008, { fov: 44 }),                           // warga antre
    k(2503, [H + 6.2, 1.7, -1.6], [H + 7.6, 1.3, -4.0], 18, 0.0, { fov: 44 }),
    k(2522, [H + 5.2, 1.5, -3.3], [H + 8.2, 1.3, -4.15], 28, 0.0006, { fov: 42 }),                           // Bu RT membagikan nomor
    k(2580, [H + 5.0, 1.5, -3.9], [H + 6.8, 1.0, -5.74], 28, 0.0006, { fov: 42 })],                         // Pak Haji duduk paling depan
  10: [k(2667, [H + 2.9, 2.3, -5.4], [H + 6.0, 1.4, -6.7], 30, 0.0, { fov: 54 }), k(2690, [H + 5.4, 1.95, -9.4], [H + 6.05, 1.4, -5.8], 40, 0.0003, { fov: 48 })],
  // 11: rise to the air over the lit kampung
  11: [tk(2903, 30, [H + 5.4, 1.95, -9.4], [H + 6.05, 1.4, -5.8], [H + 3.6, 2.5, -11.4], [H + 5.8, 1.2, -5.6], 2903, 2955, { fov: 50 }),
    tk(2955, 20, [H + 3.6, 2.5, -11.4], [H + 5.8, 1.2, -5.6], [H + 0, 14, -18], [H + 5, 0, -4], 2955, 3042, { fov: 50 })],
};
/** frames the camera takes to glide from the previous shot's framing to this one (same place + light, no crossfade) */
export const BLEND = 28;
export const blends = (id: number) => id > 1 && !XFADE[id] && SHOTS[id - 2].place === SHOTS[id - 1].place && SHOTS[id - 2].day === SHOTS[id - 1].day;
/** demo stills only: camera override by frame (empty in the real video) */
export const DEMO: Record<number, Cam> = {};
export const camAt = (id: number, f: number): Cam => {
  if (DEMO[f]) return DEMO[f];
  const cur = run(CAMS[id], f);
  const a = SHOTS[id - 1].a;
  if (blends(id) && f < a + BLEND) return mix(run(CAMS[id - 1], f), cur, glide((f - a + 1) / (BLEND + 1)));
  return cur;
};

// ---------------- lens: depth of field only where there is a subject (close-ups, mediums) ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const at = (x: number, y: number, z: number) => () => [x, y, z] as V3;
export const DOF: Dof[] = [
  { f: 0, cInf: 0 }, { f: 273, cInf: 7, focus: at(H - 2.4, 1.5, 1.2) }, { f: 506, cInf: 0 }, { f: 690, dur: 40, cInf: 7, focus: at(H - 4.2, 1.3, 0.3) },
  { f: 820, cInf: 8, focus: at(H - 2.4, 1.5, 1.0) }, { f: 990, dur: 30, cInf: 12, focus: at(H - 4.0, 1.2, 0.3) }, { f: 1173, cInf: 7, focus: at(H - 2.4, 1.5, 1.0) },
  { f: 1270, dur: 40, cInf: 0 }, { f: 1600, dur: 40, cInf: 7, focus: at(H + 0.3, 0.8, 0.2) }, { f: 1700, cInf: 9, focus: at(H + 0.4, 1.4, 0.5) },
  { f: 1948, cInf: 9, focus: at(H + 0.2, 1.4, 0.6) }, { f: 2265, cInf: 0 }, { f: 2330, dur: 60, cInf: 7, focus: at(H + 5.4, 1.2, -6.4) },
  { f: 2667, cInf: 10, focus: at(H + 5.3, 1.4, -6.2) }, { f: 2903, dur: 60, cInf: 0 },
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
