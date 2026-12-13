// Gang kampung of #25: pastel houses, the kos with its jemuran, Bu Ratna's house (pagar besi, teras, TV room, antenna), the warung kopi.
import * as THREE from "three";
import { Batch, boxGeo, V, lam, quad } from "./build";
import { cobbleHD, roofHD } from "./paint";
import { PLACE } from "./story";
import { GANG, RATNA, PAGAR_Z, PAGAR_H, GATE, DOOR, ROOM_ZB, TV, ANT, ANT_Y, ANT_TOP, roofY, KOS, JEMURAN, WARUNG, NORTH_GAPS, SOUTH_GAPS } from "./layout";

const col = (c: string) => lam("c" + c, () => ({ color: c }));
const hash = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const up = (x0: number, x1: number, z0: number, z1: number, y: number, u: number, v: number) => quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), u, v);
const matT = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
/** no lamps and no night in this short; kept so world.ts can toggle them */
export const LAMPS: [number, number, number, number][] = [];
export const NIGHT: THREE.Object3D[] = [];
export const DUSK: THREE.Object3D[] = [];
/** the pot's three states: dead twigs (present), green and flowering (flashback), the new seedling (after Bambang plants it) */
export const POT_DRY: THREE.Object3D[] = [];
export const POT_GREEN: THREE.Object3D[] = [];
export const POT_SPROUT: THREE.Object3D[] = [];

export const buildPlaces = (R: THREE.Group) => {
  const b = new Batch();
  const cobble = lam("cobbleHD", () => ({ map: cobbleHD() }));
  const green = col("#3f9a4a"), darkGreen = col("#2a7a3a"), wood = col("#8a5a3a"), darkWood = col("#5a3a26"), ink = col("#2b2b30"), white = col("#f4f2ea");
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material, B = b) => B.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1)), m);
  const cyl = (x: number, y: number, z: number, r0: number, r1: number, h: number, m: THREE.Material, seg = 12, B = b) =>
    B.add(new THREE.CylinderGeometry(r1, r0, h, seg), m, matT(x, y + h / 2, z));
  const ball = (x: number, y: number, z: number, r: number, m: THREE.Material, sy = 1, B = b) =>
    B.add(new THREE.SphereGeometry(r, 14, 10), m, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z));
  /** a thin stick from (x, y, z) leaning by (ax, az) radians, length len */
  const stick = (x: number, y: number, z: number, ax: number, az: number, len: number, r: number, m: THREE.Material, B: Batch) => {
    const rot = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(ax, 0, az)); const t = new THREE.Matrix4().makeTranslation(0, len / 2, 0);
    B.add(new THREE.CylinderGeometry(r * 0.6, r, len, 5), m, new THREE.Matrix4().setPosition(x, y, z).multiply(rot).multiply(t));
  };
  const o = PLACE.kampung;
  const pastel = ["#f2c6c0", "#c8e2c8", "#c6d8f0", "#f4e2a8", "#e2cdeb", "#f6d2a8", "#bfe3df"];
  const dirt = col("#c4a574");
  void white;
  // ground: grass everywhere, paving on the gang, packed earth in the side yard and pasar lot
  b.add(up(o - 260, o + 260, -260, 260, -0.01, 60, 60), col("#7aa85a"));
  b.add(up(o + GANG.x0 - 6, o + GANG.x1 + 2, GANG.z0, GANG.z1, 0.004, 24, 2), cobble);
  b.add(up(o + KOS.x0, o + KOS.x1, KOS.zf, -2.2, 0.005, 4, 4), dirt);
  // ordinary houses: pastel facades, doors, windows, tiled roofs
  const house = (x0: number, x1: number, zf: number, zb: number, i: number, face: 1 | -1) => {
    const h = 2.9 + hash(i) * 0.4, c = col(pastel[i % pastel.length]);
    box(o + x0, 0, Math.min(zf, zb), o + x1, h, Math.max(zf, zb), c);
    const rm = lam("roof" + (i % 3), () => ({ map: roofHD(["#b8553a", "#a8452e", "#8a4a3a"][i % 3]), side: THREE.DoubleSide }));
    const zm = (zf + zb) / 2;
    b.add(quad(V(o + x0 - 0.2, h, zf + face * 0.4), V(o + x1 + 0.2, h, zf + face * 0.4), V(o + x1 + 0.2, h + 1.2, zm), V(o + x0 - 0.2, h + 1.2, zm), 4, 2), rm);
    b.add(quad(V(o + x1 + 0.2, h, zb - face * 0.2), V(o + x0 - 0.2, h, zb - face * 0.2), V(o + x0 - 0.2, h + 1.2, zm), V(o + x1 + 0.2, h + 1.2, zm), 4, 2), rm);
    const xm = (x0 + x1) / 2;
    box(o + xm - 0.45, 0, zf - face * 0.02, o + xm + 0.45, 2.0, zf + face * 0.04, darkWood);
    for (const dx of [-1.3, 1.3]) if (Math.abs(dx) + 0.5 < (x1 - x0) / 2) box(o + xm + dx - 0.45, 1.0, zf - face * 0.02, o + xm + dx + 0.45, 1.8, zf + face * 0.04, col("#3a6a8a"));
    box(o + x0, 0, zf, o + x1, 0.12, zf + face * 0.5, col("#c8bca8"));                                           // teras step
  };
  const row = (z0: number, z1: number, face: 1 | -1, gaps: [number, number][], xa: number, xb: number, seed: number) => {
    let i = seed;
    for (let x = xa; x < xb - 1; ) {
      const g = gaps.find(([a, bb]) => x + 3.8 > a && x < bb);
      if (g) { x = g[1] + 0.2; continue; }
      let x1 = Math.min(x + 3.8, xb); const g2 = gaps.find(([a]) => a > x && a < x1); if (g2) x1 = g2[0] - 0.2;
      if (x1 - x > 1.6) house(x, x1, z0, z1, i++, face);
      x = x1 + 0.4;
    }
  };
  row(-2.2, -8.5, 1, NORTH_GAPS, -30, 30, 0);
  row(2.3, 8.5, -1, SOUTH_GAPS, -30, 30, 20);
  // ---- the kos: a long two-door building set back behind a dirt yard, with a clothesline full of laundry and an ember ----
  {
    const h = 3.2, c = col("#cfe0d6");
    box(o + KOS.x0, 0, KOS.zb, o + KOS.x1, h, KOS.zf, c);
    const rm = lam("roofK", () => ({ map: roofHD("#8a4a3a"), side: THREE.DoubleSide })), zm = (KOS.zf + KOS.zb) / 2;
    b.add(quad(V(o + KOS.x0 - 0.2, h, KOS.zf + 0.4), V(o + KOS.x1 + 0.2, h, KOS.zf + 0.4), V(o + KOS.x1 + 0.2, h + 1.1, zm), V(o + KOS.x0 - 0.2, h + 1.1, zm), 4, 2), rm);
    b.add(quad(V(o + KOS.x1 + 0.2, h, KOS.zb), V(o + KOS.x0 - 0.2, h, KOS.zb), V(o + KOS.x0 - 0.2, h + 1.1, zm), V(o + KOS.x1 + 0.2, h + 1.1, zm), 4, 2), rm);
    for (const x of [-11.0, -8.8, -6.6]) { box(o + x - 0.42, 0, KOS.zf, o + x + 0.42, 2.0, KOS.zf + 0.05, darkWood); box(o + x + 0.6, 1.0, KOS.zf, o + x + 1.3, 1.7, KOS.zf + 0.05, col("#3a6a8a")); }
    box(o + KOS.x0 + 0.2, 1.2, KOS.zf, o + KOS.x0 + 1.6, 1.55, KOS.zf + 0.06, col("#f4f1ea"));   // the KOS sign
    const J = JEMURAN;
    for (const x of [J.x0, J.x1]) cyl(o + x, 0, J.z, 0.04, 0.04, J.y + 0.05, ink, 6);
    box(o + J.x0, J.y - 0.01, J.z - 0.008, o + J.x1, J.y + 0.01, J.z + 0.008, ink);
    const cl = ["#e8454e", "#f4f1ea", "#3a6ad8", "#f0b030", "#2f9a8a", "#c8a0d8", "#9a9ea6", "#f08a3a"];
    for (let k = 0; k < 8; k++) { const x = J.x0 + 0.35 + k * 0.55, w = k % 3 === 0 ? 0.48 : 0.36, hh = k % 2 ? 0.55 : 0.75;   // shirts and towels
      box(o + x - w / 2, J.y - hh, J.z - 0.01, o + x + w / 2, J.y, J.z + 0.01, col(cl[k])); }
    cyl(o + J.x0 + 0.4, 0, J.z + 0.9, 0.22, 0.28, 0.32, col("#2f6fd0"), 12);   // ember
  }
  // ---- Bu Ratna's house: hollow shell (front wall with a door gap), teras, pagar besi with a gate, TV room, antenna on the front eave ----
  {
    const R0 = RATNA, wallC = col("#f2d4a0"), inC = col("#f4e6c8"), floorC = col("#c8b8a0");
    const T = 0.15;
    box(o + R0.x0, 0, R0.zf - T, o + DOOR[0], R0.h, R0.zf, wallC);
    box(o + DOOR[1], 0, R0.zf - T, o + R0.x1, R0.h, R0.zf, wallC);
    box(o + DOOR[0], 2.2, R0.zf - T, o + DOOR[1], R0.h, R0.zf, wallC);
    box(o + R0.x0, 0, R0.zb, o + R0.x0 + T, R0.h, R0.zf, wallC); box(o + R0.x1 - T, 0, R0.zb, o + R0.x1, R0.h, R0.zf, wallC);
    box(o + R0.x0, 0, R0.zb, o + R0.x1, R0.h, R0.zb + T, wallC);
    box(o + R0.x0 + T, 0, ROOM_ZB - T, o + R0.x1 - T, R0.h, ROOM_ZB, inC);                                        // TV room back wall
    box(o + R0.x0 + T, 0, ROOM_ZB, o + R0.x1 - T, 0.03, R0.zf - T, floorC);                                       // floor
    b.add(boxGeo(V(o + R0.x0, 2.62, R0.zb), V(o + R0.x1, 2.7, R0.zf - T), 0, true), col("#f4efe4"));            // plafon (with its underside, seen from inside)
    for (const x of [R0.x0 + T + 0.01, R0.x1 - T - 0.02]) box(o + x, 0, ROOM_ZB, o + x + 0.01, 2.62, R0.zf - T, inC);   // inner face of the side walls
    for (const dx of [-2.0, 1.6]) box(o + (DOOR[0] + DOOR[1]) / 2 + dx - 0.45, 1.0, R0.zf - 0.02, o + (DOOR[0] + DOOR[1]) / 2 + dx + 0.45, 1.8, R0.zf + 0.04, col("#3a6a8a"));
    const rm = lam("roofR", () => ({ map: roofHD("#b8553a"), side: THREE.DoubleSide })), zm = (R0.zf + R0.zb) / 2;
    b.add(quad(V(o + R0.x0 - 0.2, R0.h, -2.6), V(o + R0.x1 + 0.2, R0.h, -2.6), V(o + R0.x1 + 0.2, R0.h + 1.2, zm), V(o + R0.x0 - 0.2, R0.h + 1.2, zm), 4, 2), rm);
    b.add(quad(V(o + R0.x1 + 0.2, R0.h, R0.zb - 0.3), V(o + R0.x0 - 0.2, R0.h, R0.zb - 0.3), V(o + R0.x0 - 0.2, R0.h + 1.2, zm), V(o + R0.x1 + 0.2, R0.h + 1.2, zm), 4, 2), rm);
    for (const x of [R0.x0 - 0.2, R0.x1 + 0.2]) b.add(new THREE.BufferGeometry().setFromPoints([V(o + x, R0.h, -2.6), V(o + x, R0.h, R0.zb - 0.3), V(o + x, R0.h + 1.2, zm)]).toNonIndexed(), wallC);
    box(o + R0.x0, 0, R0.zf, o + R0.x1, 0.1, PAGAR_Z, col("#c8c0b0"));                                            // teras
    for (const k of [0, 1]) { const x = -2.6 + k * 0.55; box(o + x - 0.22, 0.42, R0.zf + 0.35, o + x + 0.22, 0.46, R0.zf + 0.75, col("#2f8ad8")); box(o + x - 0.22, 0.46, R0.zf + 0.32, o + x + 0.22, 0.85, R0.zf + 0.36, col("#2f8ad8"));
      for (const dx of [-0.18, 0.18]) for (const dz of [0.38, 0.72]) box(o + x + dx - 0.02, 0.1, R0.zf + dz - 0.02, o + x + dx + 0.02, 0.42, R0.zf + dz + 0.02, col("#2f8ad8")); }   // kursi plastik biru
    // pagar besi: dark green posts and bars, a top rail; open gate
    const besi = col("#2a5a4a");
    for (const [a, c2] of [[R0.x0, GATE[0]], [GATE[1], R0.x1]] as const) {
      box(o + a, PAGAR_H - 0.06, PAGAR_Z - 0.03, o + c2, PAGAR_H, PAGAR_Z + 0.03, besi); box(o + a, 0.12, PAGAR_Z - 0.03, o + c2, 0.17, PAGAR_Z + 0.03, besi);
      for (let x = a; x <= c2 + 0.01; x += 0.14) box(o + x - 0.012, 0, PAGAR_Z - 0.012, o + x + 0.012, PAGAR_H, PAGAR_Z + 0.012, besi);
    }
    // TV room: TV tabung on a low table, brown sofa, family photo, a rug
    box(o + TV[0] - 0.5, 0, TV[2] - 0.3, o + TV[0] + 0.5, TV[1], TV[2] + 0.3, darkWood);
    box(o + TV[0] - 0.42, TV[1], TV[2] - 0.32, o + TV[0] + 0.42, TV[1] + 0.72, TV[2] + 0.18, col("#3a3a40"));
    box(o + TV[0] - 0.28, TV[1] + 0.1, TV[2] - 0.6, o + TV[0] + 0.28, TV[1] + 0.6, TV[2] - 0.32, col("#2a2a30"));   // the tube's bulge at the back
    box(o + TV[0] - 0.36, TV[1] + 0.08, TV[2] + 0.18, o + TV[0] + 0.36, TV[1] + 0.62, TV[2] + 0.2, col("#1e2a30"));  // dark glass (the picture is a card in front)
    box(o + 0.95, 0, -5.9, o + 1.8, 0.45, -3.9, col("#8a5a3a")); box(o + 1.55, 0.45, -5.9, o + 1.8, 0.9, -3.9, col("#7a4a2e"));
    for (const z of [-5.9, -4.05]) box(o + 0.95, 0.45, z, o + 1.8, 0.7, z + 0.15, col("#7a4a2e"));
    box(o + R0.x1 - T - 0.04, 1.5, -5.4, o + R0.x1 - T, 2.1, -4.6, col("#e8c45a")); box(o + R0.x1 - T - 0.05, 1.56, -5.34, o + R0.x1 - T - 0.04, 2.04, -4.66, col("#9ab8d0"));
    box(o - 1.6, 0.03, -5.8, o + 0.5, 0.04, -4.0, col("#c0504a"));
    // antenna: a mast from the front eave, three crossbars with short rods, guy wires
    const ax = o + ANT[0], az = ANT[1], base = roofY(az), steel = col("#9aa0a8");
    cyl(ax, base - 0.05, az, 0.03, 0.03, ANT_TOP - base, steel, 8);
    for (const [y, w] of [[ANT_Y, 1.3], [ANT_Y + 0.5, 1.0], [ANT_Y + 1.0, 0.7]] as const) {
      box(ax - w / 2, y - 0.015, az - 0.015, ax + w / 2, y + 0.015, az + 0.015, steel);
      for (let k = 0; k < 5; k++) { const x = ax - w / 2 + (k + 0.5) * w / 5; box(x - 0.01, y - 0.01, az - 0.22, x + 0.01, y + 0.01, az + 0.22, steel); }
    }
  }
  // ---- warung kopi: seng roof, wooden bench, gorengan, coffee glasses ----
  box(o + WARUNG.x0, 0, WARUNG.z0, o + WARUNG.x1, 2.4, WARUNG.z0 + 0.15, col("#e8d6b0"));
  for (const x of [WARUNG.x0, WARUNG.x1 - 0.15]) box(o + x, 0, WARUNG.z0, o + x + 0.15, 2.4, WARUNG.z1, col("#e8d6b0"));
  b.add(quad(V(o + WARUNG.x0 - 0.3, 2.4, WARUNG.z1 + 1.0), V(o + WARUNG.x1 + 0.3, 2.4, WARUNG.z1 + 1.0), V(o + WARUNG.x1 + 0.3, 2.8, WARUNG.z0), V(o + WARUNG.x0 - 0.3, 2.8, WARUNG.z0), 4, 2), lam("seng", () => ({ color: "#9aa4ae", side: THREE.DoubleSide })));
  box(o + WARUNG.x0 + 0.3, 0, WARUNG.z1 - 0.5, o + WARUNG.x1 - 0.3, 0.95, WARUNG.z1 - 0.1, wood);
  for (let k = 0; k < 4; k++) ball(o + WARUNG.x0 + 0.7 + k * 0.25, 1.02, WARUNG.z1 - 0.3, 0.07, col("#d8a040"), 0.6);
  for (let k = 0; k < 3; k++) cyl(o + WARUNG.x0 + 2.2 + k * 0.4, 0.95, WARUNG.z1 - 0.3, 0.05, 0.05, 0.12, col("#5a3a26"), 8);
  box(o + WARUNG.x0 + 0.2, 0.42, WARUNG.z1 + 0.4, o + WARUNG.x1 - 0.2, 0.48, WARUNG.z1 + 0.75, wood);
  for (const x of [WARUNG.x0 + 0.4, WARUNG.x1 - 0.4]) box(o + x - 0.04, 0, WARUNG.z1 + 0.45, o + x + 0.04, 0.42, WARUNG.z1 + 0.7, darkWood);
  // trees at the corners
  for (const [x, z] of [[-28, -12], [18, -12], [-16, -14], [24, 12], [-20, 14], [6, -13]] as const) { cyl(o + x, 0, z, 0.3, 0.22, 2.5, col("#6a4a2e"), 8); ball(o + x, 3.7, z, 2.0, darkGreen, 0.85); }
  b.build(R);
};
