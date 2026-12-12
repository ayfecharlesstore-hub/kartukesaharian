// Kampung (x = 0): a paved gang along x (z -1.8..1.8) from the gapura (x -20) to the corner (x 4.5), then north (-z) to the mango tree.
export const GANG = { x0: -24, x1: 6.3, z0: -1.8, z1: 1.8, w: 3.6 };
export const NORTH = { x0: 2.7, x1: 6.3, z0: -14, z1: 1.8 };            // the arm of the gang going north past the corner
export const GAPURA = { x: -20 };
export const WARUNG = { x0: -16.5, x1: -12.5, z0: -5.2, z1: -2.2 };
export const POS = { x0: -3.6, x1: -0.6, z0: 2.3, z1: 4.8 };
export const KAPUR_X = 0.0;                                              // chalk line across the gang in front of the pos ronda
export const MANGGA = { x: 8.2, z: -7.2 };                               // the mango tree at the north arm (test start, later the mangkal spot)
export const LAPANGAN = { x0: 7.2, x1: 18, z0: -14, z1: -2.6 };
/** cart parking spots */
export const CART_POS: [number, number] = [-3.2, 0.2];
export const CART_MANGGA: [number, number] = [5.3, -6.4];
/** lens obstacles: [name, x0, x1, z0, z1, height] */
export const WALLS: [string, number, number, number, number, number][] = [
  ["rumah utara", -24, 2.6, -9, -2.2, 3.4], ["rumah selatan", -24, -3.9, 2.3, 9, 3.4], ["rumah selatan timur", -0.3, 6.6, 2.3, 9, 3.4],
  ["warung kopi", WARUNG.x0, WARUNG.x1, WARUNG.z0, WARUNG.z1 + 1.2, 2.6], ["pos ronda", POS.x0, POS.x1, POS.z0, POS.z1, 2.7],
  ["pohon mangga", MANGGA.x - 0.6, MANGGA.x + 0.6, MANGGA.z - 0.6, MANGGA.z + 0.6, 6], ["rumah barat laut", -2, 2.6, -16, -9, 3.4],
];
export const SLABS: [string, number, number, number, number, number, number][] = [
  ["tajuk mangga", MANGGA.x - 3.6, MANGGA.x + 3.6, MANGGA.z - 3.6, MANGGA.z + 3.6, 2.9, 6.6], ["atap pos", POS.x0 - 0.3, POS.x1 + 0.3, POS.z0 - 0.5, POS.z1 + 0.2, 2.5, 3.0],
  ["gapura", GAPURA.x - 0.4, GAPURA.x + 0.4, -2.6, 2.6, 3.0, 4.0],
];
