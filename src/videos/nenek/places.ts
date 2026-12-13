// The kampung of Nenek Waginem: paved gang with pastel houses, Nenek's teras with the clay pot, the side yard with the sumur and banana tree,
// the warung kopi, the pasar bunga lot with Mas Joko's cart, and the mushola at the east end.
import * as THREE from "three";
import { Batch, boxGeo, V, lam, quad } from "./build";
import { cobbleHD, roofHD } from "./paint";
import { PLACE } from "./story";
import { GANG, NENEK, TERAS, POT, POT_H, KURSI, YARD, SUMUR, PISANG, WARUNG, PASAR, JOKO_CART, MUSHOLA, NORTH_GAPS, SOUTH_GAPS } from "./layout";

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
  // ground: grass everywhere, paving on the gang, packed earth in the side yard and pasar lot
  b.add(up(o - 260, o + 260, -260, 260, -0.01, 60, 60), col("#7aa85a"));
  b.add(up(o + GANG.x0 - 6, o + GANG.x1 + 2, GANG.z0, GANG.z1, 0.004, 24, 2), cobble);
  b.add(up(o + YARD.x0, o + YARD.x1, YARD.z0, YARD.z1, 0.005, 4, 4), dirt);
  b.add(up(o + PASAR.x0, o + PASAR.x1, PASAR.z0 - 0.6, PASAR.z1, 0.005, 6, 3), col("#cdbb92"));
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
  row(-2.2, -8.5, 1, NORTH_GAPS, -30, 44, 0);
  row(2.3, 8.5, -1, SOUTH_GAPS, -30, 44, 20);
  // ---- Nenek Waginem's house: set back, with a concrete teras, two pillars, a small roof, rattan chairs and the clay pot ----
  const nz = NENEK.zf, hN = 3.0;
  box(o + NENEK.x0, 0, NENEK.zb, o + NENEK.x1, hN, nz, col("#d9c9a8"));                                           // walls (warm beige)
  const nrm = lam("roofN", () => ({ map: roofHD("#a8452e"), side: THREE.DoubleSide }));
  b.add(quad(V(o + NENEK.x0 - 0.25, hN, nz - 0.3), V(o + NENEK.x1 + 0.25, hN, nz - 0.3), V(o + NENEK.x1 + 0.25, hN + 1.3, (nz + NENEK.zb) / 2), V(o + NENEK.x0 - 0.25, hN + 1.3, (nz + NENEK.zb) / 2), 4, 2), nrm);
  b.add(quad(V(o + NENEK.x1 + 0.25, hN, NENEK.zb), V(o + NENEK.x0 - 0.25, hN, NENEK.zb), V(o + NENEK.x0 - 0.25, hN + 1.3, (nz + NENEK.zb) / 2), V(o + NENEK.x1 + 0.25, hN + 1.3, (nz + NENEK.zb) / 2), 4, 2), nrm);
  box(o + TERAS.x0, 0, TERAS.z0, o + TERAS.x1, 0.12, TERAS.z1, col("#b8b4aa"));                                    // semen floor
  box(o + TERAS.x0 - 0.05, 0.12, TERAS.z1 - 0.05, o + TERAS.x1 + 0.05, 0.16, TERAS.z1 + 0.05, col("#9a968c"));      // front edge
  box(o + (TERAS.x0 + TERAS.x1) / 2 - 0.5, 0, nz - 0.03, o + (TERAS.x0 + TERAS.x1) / 2 + 0.5, 2.1, nz + 0.05, darkWood);   // front door
  for (const dx of [-2.2, 2.2]) box(o + (TERAS.x0 + TERAS.x1) / 2 + dx - 0.45, 1.0, nz - 0.03, o + (TERAS.x0 + TERAS.x1) / 2 + dx + 0.45, 1.8, nz + 0.05, col("#3a6a8a"));
  b.add(quad(V(o + TERAS.x0 - 0.2, 2.45, TERAS.z0), V(o + TERAS.x1 + 0.2, 2.45, TERAS.z0), V(o + TERAS.x1 + 0.2, 2.75, TERAS.z1 + 0.25), V(o + TERAS.x0 - 0.2, 2.75, TERAS.z1 + 0.25), 3, 1), lam("roofT", () => ({ map: roofHD("#8a4a3a"), side: THREE.DoubleSide })));
  for (const [kx, kz] of KURSI) {   // rattan chairs: woven seat, back, legs
    const c = col("#b88a4e");
    box(o + kx - 0.28, 0.4, kz - 0.26, o + kx + 0.28, 0.46, kz + 0.26, c);
    box(o + kx - 0.28, 0.46, kz - 0.28, o + kx + 0.28, 0.98, kz - 0.22, c);
    for (const dx of [-0.24, 0.24]) for (const dz of [-0.22, 0.22]) box(o + kx + dx - 0.025, 0.12, kz + dz - 0.025, o + kx + dx + 0.025, 0.4, kz + dz + 0.025, darkWood);
  }
  // the clay pot: reddish-brown, thick rim with fine cracks, damp soil
  const clay = col("#c9693f"), soil = col("#4a3424");
  const px = o + POT[0], pz = POT[1];
  cyl(px, 0.12, pz, 0.2, 0.27, POT_H - 0.12 - 0.05, clay, 16);
  cyl(px, POT_H - 0.05, pz, 0.31, 0.31, 0.05, col("#b05a38"), 16);
  cyl(px, POT_H - 0.04, pz, 0.26, 0.26, 0.035, soil, 16);
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.5; box(px + Math.cos(a) * 0.3 - 0.004, POT_H - 0.05, pz + Math.sin(a) * 0.3 - 0.004, px + Math.cos(a) * 0.3 + 0.004, POT_H, pz + Math.sin(a) * 0.3 + 0.004, ink); }   // hairline cracks
  // pot states
  const dry = new Batch(), grn = new Batch(), spr = new Batch();
  const twig = col("#6b5236"), twig2 = col("#7a6040");
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.3, lean = 0.2 + 0.25 * hash(k, 2), len = 0.42 + 0.36 * hash(k, 3);
    stick(px + Math.cos(a) * 0.05, POT_H, pz + Math.sin(a) * 0.05, Math.sin(a) * lean, -Math.cos(a) * lean, len, 0.012, k % 2 ? twig : twig2, dry);
    stick(px + Math.cos(a) * (0.05 + len * lean * 0.55), POT_H + len * 0.55, pz + Math.sin(a) * (0.05 + len * lean * 0.55), Math.sin(a + 0.9) * 0.9, -Math.cos(a + 0.9) * 0.9, 0.16, 0.007, twig, dry);
  }
  for (let k = 0; k < 26; k++) {   // green leaves and white jasmine flowers (flashback only)
    const a = k * 2.4, r = 0.05 + 0.17 * hash(k, 5), y = POT_H + 0.12 + 0.46 * hash(k, 6);
    ball(px + Math.cos(a) * r, y, pz + Math.sin(a) * r, 0.07 + 0.04 * hash(k, 7), k % 3 ? green : darkGreen, 0.7, grn);
    if (k % 2 === 0) ball(px + Math.cos(a + 1) * (r + 0.07), y + 0.04, pz + Math.sin(a + 1) * (r + 0.07), 0.04, white, 1, grn);
  }
  for (let k = 0; k < 4; k++) stick(px, POT_H, pz, 0.14 * (k - 1.5), 0.1 * (k % 2 ? 1 : -1), 0.5, 0.012, darkGreen, grn);
  stick(px, POT_H, pz, 0.05, 0.04, 0.22, 0.01, darkGreen, spr);   // the new melati seedling: a short stem and three leaves
  for (const [dx, dy, dz] of [[-0.06, 0.2, 0], [0.06, 0.24, 0.02], [0, 0.3, -0.04]] as const) ball(px + dx, POT_H + dy, pz + dz, 0.055, green, 0.55, spr);
  for (const [B, arr] of [[dry, POT_DRY], [grn, POT_GREEN], [spr, POT_SPROUT]] as const) { const g = new THREE.Group(); B.build(g); R.add(g); arr.push(g); }
  // ---- halaman samping: lush pots with flowers, jemuran, the sumur and the banana tree ----
  const flo = ["#e8454e", "#f4c430", "#ec7ab8", "#f08a2e", "#b06ae0", "#f6f0e0"];
  for (let k = 0; k < 9; k++) {
    const x = -6.9 + k * 0.5, z = -2.9 - (k % 3) * 0.55;
    cyl(o + x, 0, z, 0.15, 0.2, 0.32, col(k % 2 ? "#b8503a" : "#c8683a"), 10);
    ball(o + x, 0.62, z, 0.34, k % 2 ? green : darkGreen, 0.8);
    for (let j = 0; j < 5; j++) ball(o + x + 0.24 * Math.cos(j * 1.3 + k), 0.7 + 0.13 * (j % 3), z + 0.24 * Math.sin(j * 1.3 + k), 0.08, col(flo[(k + j) % 6]), 1);
  }
  for (const z of [-4.2, -7.0]) cyl(o + YARD.x1 - 0.5, 0, z, 0.03, 0.03, 1.9, ink, 6);
  box(o + YARD.x1 - 0.53, 1.88, -7.0, o + YARD.x1 - 0.47, 1.92, -4.2, ink);
  for (let k = 0; k < 4; k++) box(o + YARD.x1 - 0.55, 1.2, -6.8 + k * 0.7, o + YARD.x1 - 0.47, 1.88, -6.3 + k * 0.7, col(pastel[(k + 2) % pastel.length]));
  const sx = o + SUMUR.x, sz = SUMUR.z, stone = col("#9a9aa0");
  cyl(sx, 0, sz, 0.62, 0.55, 0.85, stone, 18); cyl(sx, 0.85, sz, 0.5, 0.5, 0.02, col("#2a3a4a"), 18);                  // ring wall + dark water
  for (const dx of [-0.7, 0.7]) box(sx + dx - 0.05, 0, sz - 0.05, sx + dx + 0.05, 2.05, sz + 0.05, darkWood);          // posts
  box(sx - 0.8, 2.0, sz - 0.05, sx + 0.8, 2.1, sz + 0.05, darkWood);                                                // crossbeam
  b.add(quad(V(sx - 0.95, 2.1, sz + 0.55), V(sx + 0.95, 2.1, sz + 0.55), V(sx + 0.95, 2.5, sz), V(sx - 0.95, 2.5, sz), 2, 1), lam("seng", () => ({ color: "#9aa4ae", side: THREE.DoubleSide })));
  b.add(quad(V(sx + 0.95, 2.1, sz - 0.55), V(sx - 0.95, 2.1, sz - 0.55), V(sx - 0.95, 2.5, sz), V(sx + 0.95, 2.5, sz), 2, 1), lam("seng", () => ({ color: "#9aa4ae", side: THREE.DoubleSide })));
  box(sx - 0.01, 1.2, sz - 0.01, sx + 0.01, 2.0, sz + 0.01, ink);                                                    // rope
  cyl(sx, 0.9, sz + 0.3, 0.14, 0.17, 0.3, col("#3a8adf"), 10);                                                     // the timba (bucket) on the rim
  // banana tree
  cyl(o + PISANG.x, 0, PISANG.z, 0.2, 0.14, 3.0, col("#6a8a3e"), 10);
  for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; b.add(new THREE.BoxGeometry(0.55, 0.04, 2.0).translate(0, 0, 1.0), k % 2 ? green : darkGreen, new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationX(0.45)).setPosition(o + PISANG.x, 3.0, PISANG.z)); }
  // ---- warung kopi: seng roof, wooden bench, gorengan, coffee glasses ----
  box(o + WARUNG.x0, 0, WARUNG.z0, o + WARUNG.x1, 2.4, WARUNG.z0 + 0.15, col("#e8d6b0"));
  for (const x of [WARUNG.x0, WARUNG.x1 - 0.15]) box(o + x, 0, WARUNG.z0, o + x + 0.15, 2.4, WARUNG.z1, col("#e8d6b0"));
  b.add(quad(V(o + WARUNG.x0 - 0.3, 2.4, WARUNG.z1 + 1.0), V(o + WARUNG.x1 + 0.3, 2.4, WARUNG.z1 + 1.0), V(o + WARUNG.x1 + 0.3, 2.8, WARUNG.z0), V(o + WARUNG.x0 - 0.3, 2.8, WARUNG.z0), 4, 2), lam("seng", () => ({ color: "#9aa4ae", side: THREE.DoubleSide })));
  box(o + WARUNG.x0 + 0.3, 0, WARUNG.z1 - 0.5, o + WARUNG.x1 - 0.3, 0.95, WARUNG.z1 - 0.1, wood);
  for (let k = 0; k < 4; k++) ball(o + WARUNG.x0 + 0.7 + k * 0.25, 1.02, WARUNG.z1 - 0.3, 0.07, col("#d8a040"), 0.6);
  for (let k = 0; k < 3; k++) cyl(o + WARUNG.x0 + 2.2 + k * 0.4, 0.95, WARUNG.z1 - 0.3, 0.05, 0.05, 0.12, col("#5a3a26"), 8);
  box(o + WARUNG.x0 + 0.2, 0.42, WARUNG.z1 + 0.4, o + WARUNG.x1 - 0.2, 0.48, WARUNG.z1 + 0.75, wood);
  for (const x of [WARUNG.x0 + 0.4, WARUNG.x1 - 0.4]) box(o + x - 0.04, 0, WARUNG.z1 + 0.45, o + x + 0.04, 0.42, WARUNG.z1 + 0.7, darkWood);
  // ---- pasar bunga: three lapak with tiered shelves of colourful pots, striped awnings, and Mas Joko's cart ----
  const lapak = (x: number, c1: string) => {
    const z = PASAR.z0 + 1.7;
    for (const dx of [-1.4, 1.4]) cyl(o + x + dx, 0, z - 0.7, 0.04, 0.04, 2.3, darkWood, 6);
    b.add(quad(V(o + x - 1.7, 2.3, z + 0.3), V(o + x + 1.7, 2.3, z + 0.3), V(o + x + 1.7, 2.6, z - 1.2), V(o + x - 1.7, 2.6, z - 1.2), 4, 1), lam("aw" + c1, () => ({ color: c1, side: THREE.DoubleSide })));
    for (let t = 0; t < 3; t++) {
      box(o + x - 1.3, 0.3 + t * 0.4, z - 0.5 + t * 0.12, o + x + 1.3, 0.34 + t * 0.4, z + 0.1 + t * 0.12, wood);
      for (let k = 0; k < 7; k++) { const px2 = o + x - 1.1 + k * 0.37, py = 0.34 + t * 0.4, pz2 = z - 0.2 + t * 0.12;
        cyl(px2, py, pz2, 0.08, 0.11, 0.16, col(["#c8683a", "#d8392f", "#2f6fd0", "#f0c43a"][(k + t) % 4]), 8);
        ball(px2, py + 0.26, pz2, 0.14, (k + t) % 3 ? green : darkGreen, 0.85);
        ball(px2 + 0.05, py + 0.34, pz2, 0.06, col(flo[(k * 2 + t) % 6]), 1); }
    }
  };
  lapak(PASAR.x0 + 2.2, "#e8454e"); lapak(PASAR.x0 + 6.0, "#2f9a8a"); lapak(PASAR.x1 - 1.9, "#f0b030");
  {
    const cx = o + JOKO_CART[0], cz = JOKO_CART[1];
    box(cx - 0.8, 0.5, cz - 0.4, cx + 0.8, 0.58, cz + 0.4, wood); box(cx - 0.8, 0.58, cz - 0.4, cx + 0.8, 0.9, cz - 0.34, wood); box(cx - 0.8, 0.58, cz + 0.34, cx + 0.8, 0.9, cz + 0.4, wood);
    for (const dx of [-0.5, 0.5]) { b.add(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 14), col("#3a3a40"), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(cx + dx, 0.28, cz - 0.46)); b.add(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 14), col("#3a3a40"), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(cx + dx, 0.28, cz + 0.46)); }
    box(cx - 1.3, 0.78, cz - 0.03, cx - 0.8, 0.82, cz + 0.03, darkWood);   // handle
    for (let k = 0; k < 6; k++) for (let r = 0; r < 2; r++) { const px2 = cx - 0.62 + k * 0.25, pz2 = cz - 0.18 + r * 0.36;
      cyl(px2, 0.58, pz2, 0.07, 0.1, 0.14, col(["#c8683a", "#d8392f", "#2f6fd0", "#f0c43a"][(k + r) % 4]), 8); ball(px2, 0.86, pz2, 0.13, (k + r) % 3 ? green : darkGreen, 0.85); ball(px2 + 0.04, 0.95, pz2, 0.055, col(flo[(k + r * 2) % 6]), 1); }
  }
  // ---- mushola: small white building with a green roof, a step, a shoe rack, a bedug drum ----
  const mw = MUSHOLA, mz = mw.z1;
  box(o + mw.x0, 0, mw.z0, o + mw.x1, 3.2, mz, white);
  b.add(quad(V(o + mw.x0 - 0.3, 3.2, mz + 0.4), V(o + mw.x1 + 0.3, 3.2, mz + 0.4), V(o + mw.x1 + 0.3, 4.3, (mz + mw.z0) / 2), V(o + mw.x0 - 0.3, 4.3, (mz + mw.z0) / 2), 4, 2), lam("roofM", () => ({ color: "#2f8a4a", side: THREE.DoubleSide })));
  b.add(quad(V(o + mw.x1 + 0.3, 3.2, mw.z0 - 0.2), V(o + mw.x0 - 0.3, 3.2, mw.z0 - 0.2), V(o + mw.x0 - 0.3, 4.3, (mz + mw.z0) / 2), V(o + mw.x1 + 0.3, 4.3, (mz + mw.z0) / 2), 4, 2), lam("roofM", () => ({ color: "#2f8a4a", side: THREE.DoubleSide })));
  const mx = (mw.x0 + mw.x1) / 2;
  box(o + mx - 0.6, 0, mz - 0.03, o + mx + 0.6, 2.2, mz + 0.05, col("#2f8a4a"));
  for (const dx of [-2.2, 2.2]) box(o + mx + dx - 0.4, 1.0, mz - 0.03, o + mx + dx + 0.4, 2.0, mz + 0.05, col("#9ac0e0"));
  box(o + mw.x0, 0, mz, o + mw.x1, 0.2, mz + 0.9, col("#cfcac0"));
  box(o + mw.x1 - 1.4, 0.2, mz + 0.1, o + mw.x1 - 0.2, 0.7, mz + 0.5, wood);
  for (let k = 0; k < 4; k++) box(o + mw.x1 - 1.3 + k * 0.28, 0.5, mz + 0.5, o + mw.x1 - 1.1 + k * 0.28, 0.58, mz + 0.8, col(["#2f6fd0", "#d8392f", "#f0c43a", "#2fa05a"][k]));   // sandals
  // trees at the corners
  for (const [x, z] of [[-28, -12], [20, -12], [40, -13], [-12, -14], [26, 12], [-20, 14]] as const) { cyl(o + x, 0, z, 0.3, 0.22, 2.5, col("#6a4a2e"), 8); ball(o + x, 3.7, z, 2.0, darkGreen, 0.85); }
  b.build(R);
};
