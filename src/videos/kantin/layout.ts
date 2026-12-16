// "Ibu Kantin yang Selalu Salah Hitung Kembalian": one SD school, x along the main building (west = -x, east = +x), z toward the yard (south = +z).
// North: the long one-storey school building (front wall z = 0) with a covered selasar (z 0..SEL) on pillars. Its west part holds KELAS 5
// (a classroom with no ceiling under a roof that casts no shadow, so the sun reaches the desks); its east end is the kantin: an open stall
// with a glass etalase of gorengan facing the selasar. South of the selasar: the schoolyard with the flagpole, a tree and a bench.
export const CURB = 0.02;   // floor top (selasar tiles and yard are both at ground level)
export const ROAD = { x0: -90, x1: 90, z0: 1.0, z1: 8.0 };   // unused (kept so shared code compiles)
export const NT0 = -3.2, ST1 = 10.2;                           // unused
export const TREE: [number, number] = [14.6, 7.2];
export const SCHOOL = { x0: -20, x1: 16, gx0: 0, gx1: 0, z: 0 }; // unused
/** main building: front wall z = 0, back wall z = BACK, height H */
export const BLD = { x0: -20, x1: 14, back: -8.0, h: 3.3 };
/** covered selasar in front of the building: floor z 0..SEL, pillars on z = PIL_Z */
export const SEL = 2.6, PIL_Z = 2.4;
export const PILLARS_X = [-19.6, -16.0, -12.4, -8.8, -5.2, -1.6, 1.8, 5.2, 12.4, 13.85];
export const PIL_R = 0.18;
/** the classroom KELAS 5: an open box (no ceiling) behind the front wall; blackboard on the west wall, desks face west */
export const KELAS = { x0: -13.0, x1: -3.8, z0: -7.6, z1: -0.15 };
export const KELAS_DOOR: [number, number] = [-5.2, -4.3];   // door gap in the front wall (x range)
/** the kantin: an open stall at the building's east end; Bu Sri stands behind the etalase, kids stand on the selasar in front of it */
export const KANTIN = { x0: 5.9, x1: 11.9, z0: -4.2, z1: 0 };
/** the etalase counter: top surface height, front face z, x range */
export const ETA = { x0: 6.6, x1: 11.2, z0: -0.15, z1: 0.55, h: 0.95 };
/** where Bu Sri stands (behind the etalase, centre) */
export const SRI_AT: [number, number] = [8.9, -0.75];
/** where a buyer stands in front of the counter (facing north) */
export const BUY_AT: [number, number] = [8.7, 1.25];
/** the tiang kantin Dimas hides behind: the selasar pillar west of the kantin */
export const TIANG: [number, number] = [5.2, PIL_Z];
export const TIANG_R = PIL_R, TIANG_H = 3.0;
/** behind it (west and a little south): out of Bayu's and Bu Sri's sight */
export const HIDE: [number, number] = [5.1, 2.95];
/** a wooden bench in the yard east of the kantin, along x, under the tree */
export const BENCH = { x: 13.4, z: 5.0, w: 1.8 };
/** flagpole */
export const FLAG: [number, number] = [-3.0, 10.0];
export const GAPURA_X = -40;   // unused
export const LAMP_POS: [number, number, number][] = [];
export const LAMP_H = 5.2;
/** lens obstacles: [name, x0, x1, z0, z1, height] */
export const WALLS: [string, number, number, number, number, number][] = [
  ["gedung barat", BLD.x0, KELAS.x0 - 0.1, BLD.back, 0, BLD.h + 1.4],
  ["dinding kelas barat", KELAS.x0 - 0.12, KELAS.x0, KELAS.z0, KELAS.z1, BLD.h],
  ["dinding kelas timur", KELAS.x1, KELAS.x1 + 0.12, KELAS.z0, KELAS.z1, BLD.h],
  ["dinding kelas belakang", KELAS.x0, KELAS.x1, KELAS.z0 - 0.12, KELAS.z0, BLD.h],
  ["gedung tengah", KELAS.x1 + 0.12, KANTIN.x0, BLD.back, 0, BLD.h + 1.4],
  ["dapur kantin", KANTIN.x0, KANTIN.x1, BLD.back, KANTIN.z0, BLD.h + 1.4],
  ["etalase", ETA.x0, ETA.x1, ETA.z0, ETA.z1, ETA.h + 0.35],
  ["gedung timur", KANTIN.x1, BLD.x1, BLD.back, 0, BLD.h + 1.4],
  ...PILLARS_X.map((x) => ["tiang " + x, x - PIL_R, x + PIL_R, PIL_Z - PIL_R, PIL_Z + PIL_R, 3.1] as [string, number, number, number, number, number]),
  ["pohon", TREE[0] - 0.3, TREE[0] + 0.3, TREE[1] - 0.3, TREE[1] + 0.3, 4.0],
  ["bangku", BENCH.x - BENCH.w / 2, BENCH.x + BENCH.w / 2, BENCH.z - 0.25, BENCH.z + 0.25, 0.5],
  ["tiang bendera", FLAG[0] - 0.1, FLAG[0] + 0.1, FLAG[1] - 0.1, FLAG[1] + 0.1, 7.0],
];
export const SLABS: [string, number, number, number, number, number, number][] = [
  ["atap selasar", BLD.x0, BLD.x1, 0, SEL + 0.3, 2.95, 3.6],
];
export const NORTH_GAPS: [number, number][] = [];
export const SOUTH_GAPS: [number, number][] = [];
export const RUMAH = { x0: 0, x1: 0, zf: 0, zb: 0, h: 0 };
export const WARUNG = { x0: 0, x1: 0, z0: 0, z1: 0 };
export const POS = { x0: 0, x1: 0, z0: 0, z1: 0 };
