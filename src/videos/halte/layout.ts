// "Anak Itu Menunggu di Halte yang Sudah Dibongkar": one street, x along the road (west = -x, east = +x).
// The asphalt road runs along x (z 1.0..8.0, two lanes, left-hand traffic: eastbound in the north lane next to Raka's curb).
// North side (z < 1): the trotoar (15 cm curb) with the bekas halte at x 0 (post stubs, one small tree), the school gate at x +16,
// houses behind. South side (z > 8): the trotoar, warung Bu Painem straight across the road from the halte, Raka's house further west.
export const CURB = 0.15;
export const ROAD = { x0: -90, x1: 90, z0: 1.0, z1: 8.0 };
/** north trotoar z NT0..ROAD.z0, south trotoar ROAD.z1..ST1 */
export const NT0 = -3.2, ST1 = 10.2;
/** the old halte (flashback) / where it stood: roof 2.7 m, open toward the road */
export const HALTE = { x0: -2.8, x1: 2.8, z0: -2.3, z1: 0.35, roofY: 2.7 };
/** the four post stubs that are left, cut 25 cm above the trotoar */
export const STUBS: [number, number][] = [[HALTE.x0 + 0.15, HALTE.z0 + 0.15], [HALTE.x1 - 0.15, HALTE.z0 + 0.15], [HALTE.x0 + 0.15, HALTE.z1 - 0.15], [HALTE.x1 - 0.15, HALTE.z1 - 0.15]];
/** the long wooden bench of the old halte: seat 45 cm */
export const BENCH = { x0: -2.0, x1: 2.0, z: -1.55, y: 0.45 + CURB };
export const TREE: [number, number] = [4.0, -1.0];
/** where Raka sits: on the edge of the trotoar, feet on the road, facing the road (+z) */
export const RAKA_SEAT: [number, number] = [0.3, ROAD.z0 + 0.12];
/** school gate on the north side, east of the halte */
export const SCHOOL = { x0: 8.5, x1: 15.5, gx0: 10.4, gx1: 12.8, z: NT0 - 0.1 };
/** warung Bu Painem across the road: open front facing north (the road), a bench on the trotoar in front */
export const WARUNG = { x0: -3.6, x1: 1.4, z0: ST1 + 0.1, z1: ST1 + 3.4 };
export const WBENCH = { x0: -3.0, x1: 0.8, z: ST1 - 0.55 };
/** Raka's house on the south side, west of the warung: teras with plastic chairs and a lamp */
export const RUMAH = { x0: -12.5, x1: -6.5, zf: ST1 + 1.6, zb: ST1 + 8.5, h: 3.0 };
/** pos ronda on the north side west of the halte */
export const POS = { x0: -9.5, x1: -7.0, z0: -2.9, z1: -0.9 };
/** street lamps: [x, z, arm direction toward the road (+1 = +z)] */
export const LAMP_POS: [number, number, number][] = [[-15, 0.7, 1], [2.4, 0.7, 1], [16.5, 0.7, 1], [28, 0.7, 1], [-28, 0.7, 1], [-4.6, 8.3, -1], [4, 8.3, -1], [16, 8.3, -1], [-20, 8.3, -1]];
export const LAMP_H = 5.2;
/** the bus stops a little west of the bekas halte, door (front-left) by the curb */
export const BUS_STOP_X = -10, BUS_Z = 2.75;
/** x ranges on the north side that are NOT filled with ordinary houses */
export const NORTH_GAPS: [number, number][] = [[POS.x0 - 0.6, HALTE.x1 + 2.5], [SCHOOL.x0 - 0.3, SCHOOL.x1 + 0.3]];
export const SOUTH_GAPS: [number, number][] = [[RUMAH.x0 - 0.4, RUMAH.x1 + 0.4], [WARUNG.x0 - 0.5, WARUNG.x1 + 0.5]];
/** lens obstacles: [name, x0, x1, z0, z1, height] */
export const WALLS: [string, number, number, number, number, number][] = [
  ["rumah utara barat", -90, POS.x0 - 0.6, -12, NT0 - 0.3, 3.4], ["rumah utara tengah", HALTE.x1 + 2.5, SCHOOL.x0 - 0.3, -12, NT0 - 0.3, 3.4],
  ["rumah utara timur", SCHOOL.x1 + 0.3, 90, -12, NT0 - 0.3, 3.4], ["sekolah", SCHOOL.x0, SCHOOL.x1, -14, SCHOOL.z - 3.5, 4.0],
  ["pagar sekolah kiri", SCHOOL.x0, SCHOOL.gx0, SCHOOL.z - 0.1, SCHOOL.z + 0.1, 1.6], ["pagar sekolah kanan", SCHOOL.gx1, SCHOOL.x1, SCHOOL.z - 0.1, SCHOOL.z + 0.1, 1.6],
  ["pos ronda", POS.x0, POS.x1, POS.z0, POS.z1, 2.6], ["pohon", TREE[0] - 0.25, TREE[0] + 0.25, TREE[1] - 0.25, TREE[1] + 0.25, 3.5],
  ["warung", WARUNG.x0, WARUNG.x1, WARUNG.z0 + 0.6, WARUNG.z1, 2.6], ["rumah Raka", RUMAH.x0, RUMAH.x1, RUMAH.zf, RUMAH.zb, 3.2],
  ["rumah selatan barat", -90, RUMAH.x0 - 0.4, ST1 + 0.3, 20, 3.4], ["rumah selatan tengah", RUMAH.x1 + 0.4, WARUNG.x0 - 0.5, ST1 + 0.3, 20, 3.4],
  ["rumah selatan timur", WARUNG.x1 + 0.5, 90, ST1 + 0.3, 20, 3.4],
];
export const SLABS: [string, number, number, number, number, number, number][] = [
  ["atap warung", WARUNG.x0 - 0.3, WARUNG.x1 + 0.3, WARUNG.z0 - 0.9, WARUNG.z1, 2.4, 2.9],
  ["atap teras Raka", RUMAH.x0, RUMAH.x1, RUMAH.zf - 1.6, RUMAH.zf, 2.5, 2.9],
];
