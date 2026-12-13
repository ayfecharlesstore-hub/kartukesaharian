// Gang kampung (x = 0): a paved gang along x (z -1.8..1.8) from the west end (x -30) to the east end (x 30).
// North side (z < 0), west to east: houses, the kos (with the jemuran in its front yard), Bu Ratna's house (pagar besi, teras,
// the TV room behind the front door, the antenna on the front eave), the warung kopi, houses. South side: houses.
export const GANG = { x0: -30, x1: 30, z0: -1.8, z1: 1.8, w: 3.6 };
/** Bu Ratna's house: a hollow shell so the camera can glide in through the front door to the TV */
export const RATNA = { x0: -4, x1: 2, zf: -3.0, zb: -8.5, h: 2.9 };
export const PAGAR_Z = -2.25, PAGAR_H = 1.15;
export const GATE: [number, number] = [-1.3, 0.1];                              // gate in the pagar, straight in front of the door
export const DOOR: [number, number] = [-1.2, 0.0];                              // front door gap (x), 2.2 m high
export const ROOM_ZB = -6.6;                                                     // the TV room's back wall
export const TV: [number, number, number] = [-0.6, 0.62, -6.25];                 // TV tabung on its table: centre of the screen at y 0.62 + 0.42
/** the antenna mast sits on the front eave; the lowest crossbar (where Dimas hangs his socks) at y ANT_Y */
export const ANT: [number, number] = [-3.0, -2.72];
export const ANT_Y = 3.38, ANT_TOP = 4.9;
/** roof height of Bu Ratna's house at depth z (front slope) */
export const roofY = (z: number) => RATNA.h + 1.2 * Math.max(0, Math.min(1, (-2.6 - z) / 3.15));
export const KOS = { x0: -12.5, x1: -5.2, zf: -5.4, zb: -10 };                  // the kos building, set back behind its front yard
export const JEMURAN = { x0: -11.2, x1: -6.4, z: -3.5, y: 1.8 };                // clothesline in the kos front yard
export const WARUNG = { x0: 4.5, x1: 8.5, z0: -5.2, z1: -2.2 };                 // warung kopi
/** x ranges on the north side that are NOT filled with ordinary houses */
export const NORTH_GAPS: [number, number][] = [[KOS.x0 - 0.2, KOS.x1 + 0.2], [RATNA.x0 - 0.5, RATNA.x1 + 0.3], [WARUNG.x0 - 0.5, WARUNG.x1 + 0.5]];
export const SOUTH_GAPS: [number, number][] = [];
/** lens obstacles: [name, x0, x1, z0, z1, height] */
export const WALLS: [string, number, number, number, number, number][] = [
  ["rumah barat", -30, KOS.x0 - 0.3, -9.6, -2.2, 3.4], ["kos", KOS.x0, KOS.x1, KOS.zb, KOS.zf, 3.6],
  ["dinding depan kiri", RATNA.x0, DOOR[0], RATNA.zf - 0.15, RATNA.zf, 2.9], ["dinding depan kanan", DOOR[1], RATNA.x1, RATNA.zf - 0.15, RATNA.zf, 2.9],
  ["dinding sisi barat", RATNA.x0, RATNA.x0 + 0.15, RATNA.zb, RATNA.zf, 2.9], ["dinding sisi timur", RATNA.x1 - 0.15, RATNA.x1, RATNA.zb, RATNA.zf, 2.9],
  ["dinding ruang TV", RATNA.x0, RATNA.x1, ROOM_ZB - 0.15, ROOM_ZB, 2.9], ["meja TV", TV[0] - 0.5, TV[0] + 0.5, TV[2] - 0.3, TV[2] + 0.3, 1.1],
  ["sofa", 0.9, 1.85, -5.9, -3.9, 0.9],
  ["pagar kiri", RATNA.x0, GATE[0], PAGAR_Z - 0.05, PAGAR_Z + 0.05, PAGAR_H], ["pagar kanan", GATE[1], RATNA.x1, PAGAR_Z - 0.05, PAGAR_Z + 0.05, PAGAR_H],
  ["warung kopi", WARUNG.x0, WARUNG.x1, WARUNG.z0, WARUNG.z1 + 1.2, 2.6], ["rumah timur", WARUNG.x1 + 0.6, 30, -9.6, -2.2, 3.4],
  ["rumah antara", RATNA.x1 + 0.4, WARUNG.x0 - 0.6, -9.6, -2.2, 3.4],
  ["rumah selatan", -30, 30, 2.3, 9, 3.4],
];
export const SLABS: [string, number, number, number, number, number, number][] = [
  ["atap warung", WARUNG.x0 - 0.3, WARUNG.x1 + 0.3, WARUNG.z0, WARUNG.z1 + 1.0, 2.4, 2.9],
  ["plafon rumah Bu Ratna", RATNA.x0, RATNA.x1, RATNA.zb, RATNA.zf + 0.4, 2.6, 4.3],
  ["ambang pintu", DOOR[0], DOOR[1], RATNA.zf - 0.2, RATNA.zf + 0.05, 2.15, 2.9],
];
