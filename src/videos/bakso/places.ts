// The kampung: gapura, paved gang with pastel houses and laundry, warung kopi, pos ronda + chalk line, the corner, the mango tree and a small field.
import * as THREE from "three";
import { Batch, boxGeo, V, lam, quad } from "./build";
import { cobbleHD, roofHD } from "./paint";
import { PLACE } from "./story";
import { GANG, NORTH, GAPURA, WARUNG, POS, KAPUR_X, MANGGA, LAPANGAN } from "./layout";

const col = (c: string) => lam("c" + c, () => ({ color: c }));
const glow = (c: string) => lam("e" + c, () => ({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 1.0 }));
const hash = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const up = (x0: number, x1: number, z0: number, z1: number, y: number, u: number, v: number) => quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), u, v);
const matT = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
/** lamps lit at dusk: [x, y, z, flicker] (the hanging lamp under the mango tree + two street lamps) */
export const LAMPS: [number, number, number, number][] = [[MANGGA.x - 2.2, 2.6, MANGGA.z + 1.0, 0], [-8, 3.6, 2.0, 0], [2.0, 3.6, -2.0, 0], [-1.9, 2.3, 2.6, 0]];
export const NIGHT: THREE.Object3D[] = [];
/** things that exist only at dusk (mangkal set-up: tikar, plastic chairs) */
export const DUSK: THREE.Object3D[] = [];
const poolTex = () => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 63); gr.addColorStop(0, "rgba(255,205,130,1)"); gr.addColorStop(0.5, "rgba(255,180,100,0.45)"); gr.addColorStop(1, "rgba(255,170,90,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };

export const buildPlaces = (R: THREE.Group) => {
  const b = new Batch(), d = new Batch();
  const cobble = lam("cobbleHD", () => ({ map: cobbleHD() }));
  const green = col("#3f9a4a"), darkGreen = col("#2a7a3a"), wood = col("#8a5a3a"), darkWood = col("#5a3a26"), ink = col("#2b2b30"), white = col("#f4f2ea");
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material, B = b) => B.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1)), m);
  const cyl = (x: number, y: number, z: number, r0: number, r1: number, h: number, m: THREE.Material, seg = 12, B = b) =>
    B.add(new THREE.CylinderGeometry(r1, r0, h, seg), m, matT(x, y + h / 2, z));
  const ball = (x: number, y: number, z: number, r: number, m: THREE.Material, sy = 1) =>
    b.add(new THREE.SphereGeometry(r, 16, 12), m, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z));
  const o = PLACE.kampung;
  const pastel = ["#f2c6c0", "#c8e2c8", "#c6d8f0", "#f4e2a8", "#e2cdeb", "#f6d2a8", "#bfe3df"];
  // ground: grass everywhere, paving on the gang and its north arm, field
  b.add(up(o - 260, o + 260, -260, 260, -0.01, 60, 60), col("#7aa85a"));
  b.add(up(o + GANG.x0 - 6, o + GANG.x1, GANG.z0, GANG.z1, 0.004, 18, 2), cobble);
  b.add(up(o + NORTH.x0, o + NORTH.x1, NORTH.z0, NORTH.z1, 0.005, 2, 10), cobble);
  b.add(up(o + LAPANGAN.x0, o + LAPANGAN.x1, LAPANGAN.z0, LAPANGAN.z1, 0.006, 4, 4), col("#86b85e"));
  box(o + KAPUR_X - 0.06, 0.006, GANG.z0 + 0.1, o + KAPUR_X + 0.06, 0.014, GANG.z1 - 0.1, white);           // garis kapur
  // houses: a row of pastel facades with doors, windows, tiled roofs, laundry lines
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
    if (hash(i, 4) > 0.45 && !(x1 > -11 && x0 < -3.5)) { // jemuran (none by the photo spot: it hid Ibu Darmi and blocked the lens)
      const zl = zf + face * 0.9;
      for (const x of [x0 + 0.3, x1 - 0.3]) cyl(o + x, 0, zl, 0.03, 0.03, 1.9, ink, 6);
      box(o + x0 + 0.3, 1.88, zl - 0.01, o + x1 - 0.3, 1.9, zl + 0.01, ink);
      for (let k = 0; k < 4; k++) { const x = x0 + 0.7 + k * (x1 - x0 - 1.4) / 3; box(o + x - 0.25, 1.25, zl - 0.01, o + x + 0.25, 1.88, zl + 0.01, col(pastel[(i + k + 2) % pastel.length])); }
    }
  };
  let i = 0;
  for (let x = -24; x < 2.6 - 0.1; x += 4.2) { if (x + 4.2 > WARUNG.x0 && x < WARUNG.x1) { x = WARUNG.x1 - 4.2 + 0.0; continue; } house(x, Math.min(x + 4.0, 2.6), -2.2, -8.5, i++, 1); }
  for (let x = -24; x < -3.9; x += 4.2) house(x, Math.min(x + 4.0, -3.9), 2.3, 8.5, i++, -1);
  house(-0.3, 3.0, 2.3, 8.5, i++, -1); house(3.2, 6.6, 2.3, 8.5, i++, -1);
  house(-2, 2.6, -9.2, -15.5, i++, 1); house(-2.0, 2.6, -9.2, -9.4, i, 1); // west of the north arm
  // gapura: two pillars, a beam, red-white
  for (const z of [-2.3, 2.3]) box(o + GAPURA.x - 0.3, 0, z - 0.3, o + GAPURA.x + 0.3, 3.4, z + 0.3, col("#f4f2ea"));
  box(o + GAPURA.x - 0.35, 3.0, -2.6, o + GAPURA.x + 0.35, 3.8, 2.6, col("#d8392f")); box(o + GAPURA.x - 0.37, 3.15, -2.2, o + GAPURA.x + 0.37, 3.65, 2.2, white);
  // warung kopi: seng roof, bench, gorengan display, glasses
  box(o + WARUNG.x0, 0, WARUNG.z0, o + WARUNG.x1, 2.4, WARUNG.z0 + 0.15, col("#e8d6b0"));
  for (const x of [WARUNG.x0, WARUNG.x1 - 0.15]) box(o + x, 0, WARUNG.z0, o + x + 0.15, 2.4, WARUNG.z1, col("#e8d6b0"));
  b.add(quad(V(o + WARUNG.x0 - 0.3, 2.4, WARUNG.z1 + 1.0), V(o + WARUNG.x1 + 0.3, 2.4, WARUNG.z1 + 1.0), V(o + WARUNG.x1 + 0.3, 2.8, WARUNG.z0), V(o + WARUNG.x0 - 0.3, 2.8, WARUNG.z0), 4, 2), lam("seng", () => ({ color: "#9aa4ae", side: THREE.DoubleSide })));
  box(o + WARUNG.x0 + 0.3, 0, WARUNG.z1 - 0.5, o + WARUNG.x1 - 0.3, 0.95, WARUNG.z1 - 0.1, wood);
  box(o + WARUNG.x0 + 0.5, 0.95, WARUNG.z1 - 0.45, o + WARUNG.x0 + 1.6, 1.35, WARUNG.z1 - 0.15, lam("glassW", () => ({ color: "#d8eef6", transparent: true, opacity: 0.4, depthWrite: false })));
  for (let k = 0; k < 4; k++) ball(o + WARUNG.x0 + 0.7 + k * 0.25, 1.02, WARUNG.z1 - 0.3, 0.07, col("#d8a040"), 0.6);
  for (let k = 0; k < 3; k++) cyl(o + WARUNG.x0 + 2.2 + k * 0.4, 0.95, WARUNG.z1 - 0.3, 0.05, 0.05, 0.12, col("#5a3a26"), 8);
  box(o + WARUNG.x0 + 0.2, 0.42, WARUNG.z1 + 0.4, o + WARUNG.x1 - 0.2, 0.48, WARUNG.z1 + 0.75, wood);
  for (const x of [WARUNG.x0 + 0.4, WARUNG.x1 - 0.4]) box(o + x - 0.04, 0, WARUNG.z1 + 0.45, o + x + 0.04, 0.42, WARUNG.z1 + 0.7, darkWood);
  // pos ronda: green wooden hut on posts, bench inside, kentongan, schedule board
  for (const x of [POS.x0 + 0.1, POS.x1 - 0.1]) for (const z of [POS.z0 + 0.1, POS.z1 - 0.1]) box(o + x - 0.07, 0, z - 0.07, o + x + 0.07, 2.4, z + 0.07, col("#2f8a4a"));
  box(o + POS.x0, 0.45, POS.z0, o + POS.x1, 0.55, POS.z1, wood);                                                // floor (lincak)
  box(o + POS.x0, 0.55, POS.z1 - 0.1, o + POS.x1, 1.6, POS.z1, col("#2f8a4a"));
  b.add(quad(V(o + POS.x0 - 0.3, 2.45, POS.z0 - 0.45), V(o + POS.x1 + 0.3, 2.45, POS.z0 - 0.45), V(o + POS.x1 + 0.3, 2.85, POS.z1 + 0.2), V(o + POS.x0 - 0.3, 2.85, POS.z1 + 0.2), 3, 2), lam("roofP", () => ({ map: roofHD("#8a4a3a"), side: THREE.DoubleSide })));
  cyl(o + POS.x0 + 0.25, 1.3, POS.z0 + 0.05, 0.09, 0.09, 0.7, col("#b8905a"), 8);
  box(o + POS.x1 - 1.1, 1.0, POS.z1 - 0.12, o + POS.x1 - 0.3, 1.5, POS.z1 - 0.1, white);
  for (let k = 0; k < 4; k++) box(o + POS.x1 - 1.0, 1.08 + k * 0.1, POS.z1 - 0.125, o + POS.x1 - 0.5 - (k % 2) * 0.1, 1.11 + k * 0.1, POS.z1 - 0.12, ink);
  // the mango tree: big trunk, roots, wide crown with mangoes, round bamboo bench
  cyl(o + MANGGA.x, 0, MANGGA.z, 0.55, 0.38, 3.2, col("#6a4a2e"), 12);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; b.add(new THREE.BoxGeometry(0.25, 0.18, 1.1).translate(0, 0, 0.55), col("#6a4a2e"), new THREE.Matrix4().makeRotationY(a).setPosition(o + MANGGA.x, 0.06, MANGGA.z)); }
  for (let k = 0; k < 14; k++) { const a = k * 2.4, r = 1.2 + hash(k) * 1.9; ball(o + MANGGA.x + Math.cos(a) * r, 4.0 + hash(k, 2) * 1.6, MANGGA.z + Math.sin(a) * r, 1.4 + hash(k, 3) * 0.6, k % 2 ? green : darkGreen, 0.75); }
  for (let k = 0; k < 10; k++) { const a = k * 1.9; ball(o + MANGGA.x + Math.cos(a) * 2.4, 3.1 + hash(k, 5) * 0.6, MANGGA.z + Math.sin(a) * 2.4, 0.1, col("#e8b02a"), 1.2); }
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.add(new THREE.BoxGeometry(0.9, 0.06, 0.32), col("#c8a66a"), new THREE.Matrix4().makeRotationY(-a + Math.PI / 2).setPosition(o + MANGGA.x + Math.cos(a) * 1.35, 0.45, MANGGA.z + Math.sin(a) * 1.35)); }
  // the corner: plant pots
  for (const [x, z] of [[2.4, 1.5], [2.4, -1.9], [6.6, 2.0], [6.6, -2.4]] as const) { cyl(o + x, 0, z, 0.2, 0.26, 0.4, col("#b8503a"), 10); ball(o + x, 0.68, z, 0.34, green, 0.9); }
  // field: goal posts, a few trees
  for (const z of [LAPANGAN.z0 + 1, LAPANGAN.z1 - 1]) { for (const dx of [-0.9, 0.9]) cyl(o + 17, 0, z + dx, 0.05, 0.05, 1.3, white, 6); }
  for (const [x, z] of [[19, -16], [21, -4], [-8, -18], [12, -18]] as const) { cyl(o + x, 0, z, 0.3, 0.22, 2.5, col("#6a4a2e"), 8); ball(o + x, 3.7, z, 2.0, darkGreen, 0.85); }
  // street lamps
  for (const [x, z] of [[-8, 2.0], [2.0, -2.0]] as const) { cyl(o + x, 0, z, 0.06, 0.05, 3.7, col("#5a5e68"), 8); }
  // dusk only: the hanging lamp, tikar, plastic chairs for the queue
  cyl(o + MANGGA.x - 2.2, 2.6, MANGGA.z + 1.0, 0.006, 0.006, 0.9, ink, 4, d);
  box(o + MANGGA.x - 3.4, 0.008, MANGGA.z + 1.4, o + MANGGA.x - 0.6, 0.02, MANGGA.z + 3.6, col("#d8b860"), d);
  for (let k = 0; k < 6; k++) { const x = o + 2.7 + 0.0, z = MANGGA.z - 0.6 + k * 0.85; void x;
    const cx = o + MANGGA.x - 3.9 + (k % 2) * 0.0, cz = MANGGA.z + 4.2 - k * 0.0; void cx; void cz; void z; }
  for (const [x, z, c] of [[MANGGA.x - 1.4, MANGGA.z + 1.2, "#d8392f"], [MANGGA.x - 0.6, MANGGA.z + 1.9, "#2f6fd0"], [MANGGA.x - 2.2, MANGGA.z + 2.6, "#2fa05a"]] as const) {
    box(o + x - 0.22, 0.42, z - 0.22, o + x + 0.22, 0.46, z + 0.22, col(c), d); box(o + x - 0.22, 0.46, z - 0.24, o + x + 0.22, 0.85, z - 0.2, col(c), d);
    for (const dx of [-0.18, 0.18]) for (const dz of [-0.18, 0.18]) box(o + x + dx - 0.02, 0, z + dz - 0.02, o + x + dx + 0.02, 0.42, z + dz + 0.02, col(c), d);
  }
  for (const [x, y, z] of LAMPS) ball(o + x, y, z, 0.09, glow("#fff2c0"));
  b.build(R);
  const dg = new THREE.Group(); d.build(dg); R.add(dg); DUSK.push(dg);
  const pm = new THREE.MeshBasicMaterial({ map: poolTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5, fog: false });
  for (const [x, y, z] of LAMPS) { const r = Math.min(3.2, 1.2 + y * 0.55); const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), pm);
    m.rotation.x = -Math.PI / 2; m.position.set(o + x, 0.03, z + 0.3); m.renderOrder = 3; m.layers.set(3); R.add(m); NIGHT.push(m); }
};
