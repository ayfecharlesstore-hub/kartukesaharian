// "Anak Kos Itu Menjemur Kaos Kaki di Antena TV Tetangga": 11 shots timed to stories/kaos/audio/words.json (30 fps, 69.3 s voice).
// Sentences (frames): 1 0-200 (Dimas 40, memanjat pagar 82, menjemur kaos kaki 112-130, antena TV 147, Bu Ratna 161) | 2 230-358 (Warga heran 230, Jemuran di kosan 271, kenapa 326, antena orang 349)
// 3 403-570 (Bu Painem 403, warung kopi 437; kutipan Painem 482-570) | 4 625-840 (Suatu hari 625, memergokinya 656, Dimas pucat 698-709; kutipan Dimas 749-840, hilang sebelah 827)
// 5 864-1040 (menatap antenanya 901-913, menatap kaos kaki 950-975; kutipan Ratna 1016-1040) | 6 1106-1363 (melongo 1117, Ternyata 1155, nangkring di antena 1206-1224, gambar TV jernih 1244-1282, Sinetron 1315, berbayang 1363)
// 7 1411-1516 (kutipan Ratna: Sewa 1411, gorengan 1457, Kaos kakinya jangan pindah 1492-1516) | 8 1571-1783 (Sejak itu 1571, warga menitipkan 1601-1618, kaos kaki 1634, antena 1657-1686, jemuran paling ramai 1736-1759)
// 9 1825-1946 (Ternyata 1825, kaos kaki Dimas 1849-1861, kering 1885, penangkap sinyal 1934-1946) | 10 1985-2071 (Di kampungmu 1985, jemuran paling aneh 2020-2041)
export const FPS = 30;
export const TOTAL = 2100;
export const D0 = 0;
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const PLACE = { kampung: 0 };

export type Light = "day" | "golden" | "rain" | "dusk" | "night";
export type ShotDef = { id: number; a: number; b: number; light: Light; place: keyof typeof PLACE; day: number; rain?: boolean; sunAz?: number; sunEl?: number; flash?: boolean };
const sh = (id: number, a: number, b: number, day: number, flash = false): ShotDef => ({ id, a, b, light: "golden", place: "kampung", day, flash });
/** day: 1 = pagi pertama, 2 = "suatu hari" (pagi lain), 3 = sore, antena penuh kaos kaki */
export const SHOTS: ShotDef[] = [
  sh(1, 0, 226, 1), sh(2, 226, 400, 1), sh(3, 400, 612, 1),
  sh(4, 612, 860, 2), sh(5, 860, 1095, 2), sh(6, 1095, 1240, 2), sh(7, 1240, 1395, 2), sh(8, 1395, 1560, 2),
  sh(9, 1560, 1810, 3), sh(10, 1810, 1975, 3), sh(11, 1975, TOTAL, 3),
];
/** crossfades only where the time changes: "Suatu hari" (4) and the afternoon (9); inside a block the camera glides */
export const XFADE: Record<number, number> = { 4: 18, 9: 18 };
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
  // 1: from high over the gang down to Dimas climbing the pagar (82), hanging the socks on the antenna (112-150), then he climbs down
  1: [tk(0, 0, [H + 0.5, 6.2, 2.0], [H - 3.2, 1.6, -2.6], [H - 1.4, 2.1, 1.3], [H - 3.0, 2.3, -2.3], 0, 100, { fov: 46 }),
    tk(100, 30, [H - 1.4, 2.1, 1.3], [H - 3.0, 2.3, -2.3], [H - 2.0, 2.6, 0.7], [H - 3.0, 2.9, -2.4], 100, 226, { fov: 44 })],
  // 2: warga heran looking up (230) -> the kos jemuran with one lonely sock, Rina with her basket (271-320) -> back to the antenna (326-358)
  2: [tk(226, 0, [H + 1.6, 1.8, 1.9], [H - 2.0, 1.75, -1.8], [H + 1.3, 1.85, 1.8], [H - 2.2, 1.9, -1.9], 226, 262, { fov: 56 }),
    tk(262, 26, [H - 5.0, 1.6, 1.6], [H - 8.6, 1.3, -3.3], [H - 5.6, 1.55, 1.4], [H - 8.5, 1.35, -3.3], 262, 322, { fov: 50 }),
    tk(322, 26, [H - 4.4, 1.5, 1.4], [H - 3.0, 3.0, -2.7], [H - 4.0, 1.6, 1.1], [H - 3.0, 3.2, -2.7], 322, 400, { fov: 48 })],
  // 3: along the gang to the warung kopi: Bu Painem whispers over her coffee (403-570)
  3: [tk(400, 50, [H + 3.0, 1.5, 0.6], [H + 6.4, 1.0, -1.8], [H + 4.4, 1.45, 0.3], [H + 6.2, 1.1, -1.8], 400, 612, { fov: 48 })],
  // 4: another morning: Dimas on the pagar again (625), Bu Ratna steps out with her remote (649), Dimas pale (698), climbs down, explains (749-840)
  4: [tk(612, 0, [H - 5.8, 2.3, 1.7], [H - 2.0, 1.95, -2.6], [H - 5.5, 2.3, 1.5], [H - 1.9, 1.95, -2.6], 612, 690, { fov: 52 }),
    tk(690, 20, [H - 2.3, 2.3, 0.4], [H - 3.0, 2.55, -2.3], [H - 2.2, 2.25, 0.3], [H - 3.0, 2.5, -2.3], 690, 735, { fov: 44 }),
    tk(735, 30, [H - 0.6, 1.5, 1.7], [H - 2.5, 1.35, -2.2], [H - 1.0, 1.5, 1.4], [H - 2.5, 1.4, -2.2], 735, 860, { fov: 48 })],
  // 5: Bu Ratna looks up at her antenna (901), then at the socks (950), "Jangan diambil dulu" (1016)
  5: [tk(860, 30, [H - 0.4, 1.45, 1.7], [H - 2.8, 2.6, -2.6], [H - 0.6, 1.5, 1.5], [H - 2.9, 2.7, -2.6], 860, 935, { fov: 54 }),
    tk(935, 24, [H - 2.4, 2.8, -0.2], [H - 3.0, 3.35, -2.7], [H - 2.5, 2.9, -0.5], [H - 3.0, 3.35, -2.72], 935, 995, { fov: 40 }),
    tk(995, 24, [H - 1.0, 1.6, -0.4], [H - 1.9, 1.55, -2.7], [H - 1.2, 1.6, -0.7], [H - 1.9, 1.6, -2.7], 995, 1095, { fov: 44 })],
  // 6: Dimas melongo (1106) -> up to the antenna: Mas Joko on the roof shakes his head (1155-1240)
  6: [tk(1095, 0, [H - 1.6, 1.6, 0.5], [H - 2.4, 1.5, -1.7], [H - 1.8, 1.6, 0.3], [H - 2.4, 1.55, -1.7], 1095, 1150, { fov: 42 }),
    tk(1150, 30, [H - 1.0, 3.0, 0.8], [H - 2.6, 3.7, -3.2], [H - 1.2, 3.1, 0.6], [H - 2.6, 3.8, -3.2], 1150, 1240, { fov: 48 })],
  // 7: down and in through the front door to the TV: the picture is clear (1244-1282), the sinetron no longer doubled (1315-1363)
  7: [tk(1240, 0, [H - 0.6, 1.5, 0.9], [H - 0.6, 1.05, -6.25], [H - 0.6, 1.2, -3.75], [H - 0.6, 1.0, -6.25], 1240, 1300, { fov: 46 }), tk(1300, 20, [H - 0.6, 1.2, -3.75], [H - 0.6, 1.0, -6.25], [H - 0.6, 1.12, -4.15], [H - 0.6, 1.0, -6.25], 1300, 1330, { fov: 44 }), tk(1330, 40, [H - 0.6, 1.12, -4.15], [H - 0.6, 1.0, -6.25], [H - 3.6, 1.6, -3.35], [H + 0.1, 1.25, -5.45], 1330, 1374, { fov: 60 }), tk(1374, 18, [H - 3.6, 1.6, -3.35], [H + 0.1, 1.25, -5.45], [H - 0.6, 1.35, -3.75], [H - 1.4, 1.4, 0.0], 1374, 1395, { fov: 50 })],
  // 8: back out to the teras: Bu Ratna with the gorengan, laughing (1411-1516); Dimas relieved; Pak Haji passing by laughs
  8: [tk(1395, 0, [H - 1.2, 1.6, 1.8], [H - 2.5, 1.35, -2.3], [H - 1.6, 1.6, 1.5], [H - 2.5, 1.4, -2.3], 1395, 1560, { fov: 52 })],
  // 9: afternoon: warga bring their socks (1601-1677), Dafa's tiny sock; up to the antenna, now the busiest jemuran (1686-1783)
  9: [tk(1560, 0, [H - 0.4, 1.6, 1.8], [H - 2.6, 2.2, -2.4], [H - 0.6, 1.7, 1.6], [H - 2.6, 2.3, -2.4], 1560, 1680, { fov: 52 }),
    tk(1680, 30, [H - 1.8, 3.2, 0.4], [H - 3.0, 3.8, -2.7], [H - 1.9, 3.3, 0.2], [H - 3.0, 3.9, -2.7], 1680, 1810, { fov: 46 })],
  // 10: close on Dimas's red and blue socks, the signal waves (1916-1946)
  10: [tk(1810, 0, [H - 2.8, 3.4, -0.6], [H - 3.25, 3.4, -2.72], [H - 2.95, 3.4, -1.0], [H - 3.3, 3.35, -2.72], 1810, 1975, { fov: 40 })],
  // 11: the camera rises over the kampung, the antenna full of socks below
  11: [tk(1975, 0, [H - 2.95, 3.4, -1.0], [H - 3.3, 3.35, -2.72], [H + 3.0, 14.0, 11.0], [H - 2.0, 0.0, -3.0], 1975, TOTAL, { fov: 50 })],
};
/** frames the camera takes to glide from the previous shot's framing to this one (same place + light, no crossfade) */
export const BLEND = 28;
export const BLENDS: Record<number, number> = { 2: 24, 3: 50, 5: 30, 6: 24, 7: 22, 8: 50, 10: 24, 11: 20 };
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
