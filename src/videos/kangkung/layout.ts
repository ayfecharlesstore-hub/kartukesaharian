// "Kangkung yang Tertinggal di Pagar": one kampung street, x along the road (west = -x, east = +x).
// The asphalt road runs along x (z 1.0..8.0). South side (z > 8): the trotoar where Mang Ujang pushes his cart, Pak Harun's old
// blue house with its blue fence and gate, the concrete tiang listrik, the lapak sayur, and at the west end the gapura (ujung gang).
// North side (z < 1): the pos ronda across from the blue house, the SD where Pak Harun once taught, houses.
export const CURB = 0.15;
export const ROAD = { x0: -90, x1: 90, z0: 1.0, z1: 8.0 };
/** north trotoar z NT0..ROAD.z0, south trotoar ROAD.z1..ST1 */
export const NT0 = -3.2, ST1 = 10.2;
export const TREE: [number, number] = [4.0, -1.0];
/** school gate on the north side (SD NEGERI 3) */
export const SCHOOL = { x0: 8.5, x1: 15.5, gx0: 10.4, gx1: 12.8, z: NT0 - 0.1 };
/** the lapak sayur on the south side: open front facing north (the road), a table of vegetables at the front */
export const WARUNG = { x0: -3.6, x1: 1.4, z0: ST1 + 0.1, z1: ST1 + 3.4 };
/** Pak Harun's old blue house: a small yard between the fence (on the trotoar's edge) and the teras */
export const RUMAH = { x0: -12.5, x1: -6.5, zf: ST1 + 1.6, zb: ST1 + 8.5, h: 3.0 };
export const GATE_X = (RUMAH.x0 + RUMAH.x1) / 2, GATE_W = 0.7, FENCE_Z = ST1 + 0.08, FENCE_H = 1.1;
/** where the kangkung hangs: a nail on the fence just east of the gate, on the street side */
export const HOOK: [number, number, number] = [GATE_X + 1.05, CURB + 0.98, FENCE_Z - 0.06];
/** a second nail for the tempe (last shot) */
export const HOOK2: [number, number, number] = [GATE_X + 1.45, CURB + 0.98, FENCE_Z - 0.06];
/** the house door (Pak Harun comes out of it) */
export const DOOR: [number, number] = [GATE_X, RUMAH.zf - 0.15];
/** pos ronda on the north side */
export const POS = { x0: -9.5, x1: -7.0, z0: -2.9, z1: -0.9 };
/** the concrete tiang listrik Bu Darsih hides behind (back edge of the south trotoar, west of the lapak) */
export const TIANG: [number, number] = [-4.45, 9.95];
export const TIANG_R = 0.16, TIANG_H = 7.2;
/** the gapura at the west end: the ujung gang */
export const GAPURA_X = -18.8;
/** the cart rolls along the south trotoar on this line */
export const CART_Z = 9.0;
/** the cart's stop by the blue house (front pointing west): Mang Ujang stands 1.38 m behind its centre */
export const CART_STOP = HOOK[0] - 0.35 - 1.38;
/** where it stops at the ujung gang */
export const CART_END = GAPURA_X + 3.0;
/** street lamps: [x, z, arm direction toward the road (+1 = +z)] */
export const LAMP_POS: [number, number, number][] = [[-15, 0.7, 1], [2.4, 0.7, 1], [16.5, 0.7, 1], [28, 0.7, 1], [-28, 0.7, 1], [4, 8.3, -1], [16, 8.3, -1], [-24, 8.3, -1]];
export const LAMP_H = 5.2;
/** x ranges on the north side that are NOT filled with ordinary houses */
export const NORTH_GAPS: [number, number][] = [[POS.x0 - 0.6, POS.x1 + 1.5], [SCHOOL.x0 - 0.3, SCHOOL.x1 + 0.3]];
export const SOUTH_GAPS: [number, number][] = [[RUMAH.x0 - 0.4, RUMAH.x1 + 0.4], [WARUNG.x0 - 0.5, WARUNG.x1 + 0.5]];
/** lens obstacles: [name, x0, x1, z0, z1, height] */
export const WALLS: [string, number, number, number, number, number][] = [
  ["rumah utara barat", -90, POS.x0 - 0.6, -12, NT0 - 0.3, 3.4], ["rumah utara tengah", POS.x1 + 1.5, SCHOOL.x0 - 0.3, -12, NT0 - 0.3, 3.4],
  ["rumah utara timur", SCHOOL.x1 + 0.3, 90, -12, NT0 - 0.3, 3.4], ["sekolah", SCHOOL.x0, SCHOOL.x1, -14, SCHOOL.z - 3.5, 4.0],
  ["pagar sekolah kiri", SCHOOL.x0, SCHOOL.gx0, SCHOOL.z - 0.1, SCHOOL.z + 0.1, 1.6], ["pagar sekolah kanan", SCHOOL.gx1, SCHOOL.x1, SCHOOL.z - 0.1, SCHOOL.z + 0.1, 1.6],
  ["pos ronda", POS.x0, POS.x1, POS.z0, POS.z1, 2.6], ["pohon", TREE[0] - 0.25, TREE[0] + 0.25, TREE[1] - 0.25, TREE[1] + 0.25, 3.5],
  ["lapak sayur", WARUNG.x0, WARUNG.x1, WARUNG.z0, WARUNG.z1, 2.6], ["rumah biru", RUMAH.x0, RUMAH.x1, RUMAH.zf, RUMAH.zb, 3.2],
  ["pagar biru", RUMAH.x0, RUMAH.x1, FENCE_Z - 0.05, FENCE_Z + 0.05, FENCE_H + 0.1],
  ["tiang listrik", TIANG[0] - TIANG_R, TIANG[0] + TIANG_R, TIANG[1] - TIANG_R, TIANG[1] + TIANG_R, TIANG_H],
  ["gapura utara", GAPURA_X - 0.3, GAPURA_X + 0.3, NT0 + 0.0, NT0 + 0.6, 4.6], ["gapura selatan", GAPURA_X - 0.3, GAPURA_X + 0.3, ST1 - 0.6, ST1, 4.6],
  ["rumah selatan barat", -90, RUMAH.x0 - 0.4, ST1 + 0.3, 20, 3.4], ["rumah selatan tengah", RUMAH.x1 + 0.4, WARUNG.x0 - 0.5, ST1 + 0.3, 20, 3.4],
  ["rumah selatan timur", WARUNG.x1 + 0.5, 90, ST1 + 0.3, 20, 3.4],
];
export const SLABS: [string, number, number, number, number, number, number][] = [
  ["atap lapak", WARUNG.x0 - 0.3, WARUNG.x1 + 0.3, WARUNG.z0 - 0.6, WARUNG.z1, 2.3, 2.9],
  ["atap teras", RUMAH.x0, RUMAH.x1, RUMAH.zf - 1.6, RUMAH.zf, 2.5, 2.9],
  ["balok gapura", GAPURA_X - 0.3, GAPURA_X + 0.3, NT0, ST1, 4.0, 4.9],
];
