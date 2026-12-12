// Pasar (x = 0): warteg Ibu Sari on the north side of a wet market street (street runs along x, z 3..9).
export const WARTEG = { x0: -3, x1: 3, z0: -4.2, z1: 0, roofF: 2.75, roofB: 3.3 };
/** glass etalase along the front; the "ujung" (east end) holds the bungkus */
export const ETALASE = { x0: -2.3, x1: 2.1, z0: -0.75, z1: -0.1, h: 1.12 };
export const BUNGKUS: [number, number, number] = [-1.9, ETALASE.h + 0.08, -0.42];
export const KASIR = { x: 2.55, z: -0.45 };
export const BENCH_W = { x0: -1.8, x1: 1.8, z: 1.25 };
export const GEROBAK = { x0: -5.6, x1: -4.4, z0: 0.9, z1: 1.7, h: 1.3 };
export const LAPAK = { x0: 3.8, x1: 7.2, z0: -2.8, z1: 0.2 };
/** lorong kios: path along x at z -1 from x -6 to -27, closed kiosks north (z < -2.2) and south (z > 0.4) */
export const LORONG = { x0: -15, x1: -6, z: -1.0, n: -2.2, s: 0.4 };
export const POS = { x0: -18.4, x1: -15.6, z0: -2.4, z1: 0.4 };
export const GATE = { x: 12, z: -1.5 };
export const BENCH_G = { x0: 9.0, x1: 11.4, z: 1.4 };
/** obstacles the lens may not pass through: [name, x0, x1, z0, z1, height] */
export const WALLS: [string, number, number, number, number, number][] = [
  ["warteg", WARTEG.x0, WARTEG.x1, WARTEG.z0, WARTEG.z0 + 0.3, 3.3], ["dinding barat warteg", WARTEG.x0, WARTEG.x0 + 0.2, WARTEG.z0, 0, 3.0],
  ["dinding timur warteg", WARTEG.x1 - 0.2, WARTEG.x1, WARTEG.z0, -0.9, 3.0],
  ["etalase", ETALASE.x0, ETALASE.x1, ETALASE.z0, ETALASE.z1, ETALASE.h + 0.1], ["kasir", KASIR.x - 0.35, KASIR.x + 0.35, KASIR.z - 0.3, KASIR.z + 0.3, 1.0],
  ["bangku warteg", BENCH_W.x0, BENCH_W.x1, BENCH_W.z - 0.25, BENCH_W.z + 0.25, 0.8],
  ["gerobak", GEROBAK.x0, GEROBAK.x1, GEROBAK.z0, GEROBAK.z1, GEROBAK.h], ["lapak sayur", LAPAK.x0, LAPAK.x1, LAPAK.z0, LAPAK.z1, 1.2],
  ["kios utara", LORONG.x0, LORONG.x1, -6, LORONG.n, 3.0], ["kios selatan", LORONG.x0, LORONG.x1, LORONG.s, 2.6, 3.0], ["pos satpam", POS.x0, POS.x1, POS.z0, POS.z1, 2.8],
  ["bangku gerbang", BENCH_G.x0, BENCH_G.x1, BENCH_G.z - 0.3, BENCH_G.z + 0.3, 0.8], ["gerbang", GATE.x - 3.2, GATE.x + 3.2, GATE.z - 0.3, GATE.z + 0.3, 4.2],
];
export const SLABS: [string, number, number, number, number, number, number][] = [
  ["atap warteg", WARTEG.x0 - 0.3, WARTEG.x1 + 0.3, WARTEG.z0 - 0.2, 0.9, 2.6, 3.5], ["atap lorong", LORONG.x0, LORONG.x1, -6, 2.6, 2.9, 3.3],
];
