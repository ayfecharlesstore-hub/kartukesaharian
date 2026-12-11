// Layout constants shared by the world (places.ts), the cast (cast.ts) and the frame check. Coordinates are local to each place.
// HALTE (x = 0): bus shelter in front of the school, warung Bu Ratna to the east, pangkalan ojek to the west, road to the south (+z).
export const HALTE = { x0: -3.2, x1: 3.2, z0: -2.5, z1: 0.5, roofY: 2.6 };
export const BENCH = { x0: -2.4, x1: 2.4, z: -1.65, seat: 0.46 };
/** umbrella slots at the east end of the bench: [x, z] */
export const SLOT = { a: [2.05, -1.42] as [number, number], b: [1.55, -1.42] as [number, number] };
export const WARUNG = { x0: 5.8, x1: 9.8, z0: -2.8, z1: 0.1, counter: 1.0, awning: 2.35 };
export const GEROBAK = { x0: 3.7, x1: 5.0, z0: 0.6, z1: 1.3, h: 1.55 };
export const OJEK = { x: -7.6, z: 0.4 };
export const SCHOOL = { fenceZ: -6.5, gate0: -6.2, gate1: -3.2 };
// GANG (x = 600): narrow alley, two turns, then Nek Sumi's yard + house.
// path: A along +x at z 10 (x -24..-4), B along -z at x -4 (z 10..1), C along +x at z 1 (x -4..3), yard x 3..14
export const GANG = { w: 1.3, aZ: 10, bX: -4, cZ: 1, yardX: 3 };
export const YARD = { x0: 3, x1: 14, z0: -5, z1: 6 };
export const TERAS = { x0: 4.2, x1: 12.2, z0: -3.6, z1: -1.4, y: 0.25, roofY: 2.75 };
/** the rack of 30 hanging umbrellas along the house front: 3 rows x 10 */
export const RACK = { x0: 4.8, x1: 11.6, z: -3.3, rows: [2.25, 1.6, 0.95], n: 10 };
export const GORENGAN = { x0: 11.4, x1: 13.0, z0: 0.2, z1: 1.0, h: 1.5 };
/** wall boxes the lens may not pass through: [name, x0, x1, z0, z1, height] (local) */
export const WALLS_GANG: [string, number, number, number, number, number][] = [
  ["tembok", -26, -2.7, 11.3, 11.6, 2.5], ["tembok", -2.7, -2.4, 2.3, 11.6, 2.5], ["tembok", -26, -5.3, 8.4, 8.7, 2.5],
  ["tembok", -5.6, -5.3, -0.3, 8.7, 2.5], ["tembok", -2.7, 3.0, 2.3, 2.6, 2.5], ["tembok", -5.6, 3.0, -0.6, -0.3, 2.5],
  ["rumah", 3.6, 12.8, -8.5, -3.6, 3.2], ["gorengan", GORENGAN.x0 - 0.3, GORENGAN.x1 + 0.3, GORENGAN.z0 - 0.3, GORENGAN.z1 + 0.3, GORENGAN.h],
];
export const WALLS_HALTE: [string, number, number, number, number, number][] = [
  ["bangku", BENCH.x0, BENCH.x1, BENCH.z - 0.5, BENCH.z + 0.4, 1.0], ["dinding halte", HALTE.x0, HALTE.x1, HALTE.z0 - 0.2, HALTE.z0 + 0.15, 2.6],
  ["warung", WARUNG.x0, WARUNG.x1, WARUNG.z0, WARUNG.z1 + 0.2, 2.6], ["gerobak", GEROBAK.x0 - 0.2, GEROBAK.x1 + 0.2, GEROBAK.z0 - 0.2, GEROBAK.z1 + 0.2, GEROBAK.h],
  ["motor", OJEK.x - 1.6, OJEK.x + 1.6, OJEK.z + 0.3, OJEK.z + 1.6, 1.2],
];
