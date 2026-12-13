// Kampung Nenek Waginem (x = 0): a paved gang along x (z -1.8..1.8) from the west end (x -30) to the mushola at the east end (x 44).
// North side (z < 0): houses, Nenek's house with the teras + pot melati, the side yard with the sumur, the warung kopi, the mushola.
// South side (z > 0): houses and the pasar bunga lot.
export const GANG = { x0: -30, x1: 44, z0: -1.8, z1: 1.8, w: 3.6 };
export const NENEK = { x0: -15, x1: -9, zf: -3.6, zb: -9.5 };                  // Nenek's house (facade z = zf, faces the gang)
export const TERAS = { x0: -15, x1: -9, z0: -3.6, z1: -1.9 };                  // concrete porch in front of the facade
export const POT: [number, number] = [-10.2, -2.55];                            // the clay pot with the dead jasmine, at the east end of the teras
export const POT_H = 0.42;                                                      // rim height of the pot
export const KURSI: [number, number][] = [[-12.9, -3.25], [-11.95, -3.25]];     // two rattan chairs on the teras
export const YARD = { x0: -8.6, x1: -2.2, z0: -9.2, z1: -2.2 };                // halaman samping
export const SUMUR = { x: -5.4, z: -7.4 };
export const PISANG = { x: -3.3, z: -8.1 };
export const WARUNG = { x0: -0.5, x1: 3.5, z0: -5.2, z1: -2.2 };                  // warung kopi at the end of the gang
export const PASAR = { x0: -13, x1: 2.0, z0: 2.4, z1: 9 };                      // pasar bunga lot (south side)
export const JOKO_CART: [number, number] = [-3.5, 3.9];
export const MUSHOLA = { x0: 30.5, x1: 37.5, z0: -9, z1: -2.4 };
/** x ranges on the north / south side that are NOT filled with ordinary houses */
export const NORTH_GAPS: [number, number][] = [[NENEK.x0 - 0.1, NENEK.x1 + 0.1], [YARD.x0 - 0.2, YARD.x1 + 0.2], [WARUNG.x0 - 0.5, WARUNG.x1 + 0.5], [MUSHOLA.x0 - 0.5, MUSHOLA.x1 + 0.5]];
export const SOUTH_GAPS: [number, number][] = [[PASAR.x0 - 0.3, PASAR.x1 + 0.3]];
/** lens obstacles: [name, x0, x1, z0, z1, height] */
export const WALLS: [string, number, number, number, number, number][] = [
  ["rumah Nenek", NENEK.x0, NENEK.x1, -9.6, NENEK.zf, 3.4], ["rumah barat", -30, -15.2, -9.6, -2.2, 3.4], ["rumah timur A", -2, -0.7, -9.6, -2.2, 3.4],
  ["warung kopi", WARUNG.x0, WARUNG.x1, WARUNG.z0, WARUNG.z1 + 1.2, 2.6], ["rumah antara", 3.9, 30.4, -9.6, -2.2, 3.4], ["mushola", MUSHOLA.x0, MUSHOLA.x1, MUSHOLA.z0, MUSHOLA.z1, 4.2],
  ["rumah selatan barat", -30, -13.4, 2.3, 9, 3.4], ["rumah selatan timur", 2.4, 44, 2.3, 9, 3.4], ["pohon pisang", PISANG.x - 0.8, PISANG.x + 0.8, PISANG.z - 0.8, PISANG.z + 0.8, 4.2],
  ["sumur", SUMUR.x - 0.7, SUMUR.x + 0.7, SUMUR.z - 0.7, SUMUR.z + 0.7, 2.0], ["gerobak Joko", JOKO_CART[0] - 0.9, JOKO_CART[0] + 0.9, JOKO_CART[1] - 0.45, JOKO_CART[1] + 0.45, 1.5],
];
export const SLABS: [string, number, number, number, number, number, number][] = [
  ["atap teras", TERAS.x0 - 0.2, TERAS.x1 + 0.2, TERAS.z0, TERAS.z1 + 0.3, 2.4, 2.9], ["atap warung", WARUNG.x0 - 0.3, WARUNG.x1 + 0.3, WARUNG.z0, WARUNG.z1 + 1.0, 2.4, 2.9],
  ["tajuk pisang", PISANG.x - 2.2, PISANG.x + 2.2, PISANG.z - 2.2, PISANG.z + 2.2, 2.6, 4.6], ["atap sumur", SUMUR.x - 0.9, SUMUR.x + 0.9, SUMUR.z - 0.9, SUMUR.z + 0.9, 2.05, 2.6],
];
