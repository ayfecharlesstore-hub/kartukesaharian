// The kampung street of #27: asphalt road, two trotoars, Pak Harun's old blue house with its blue fence and a gate that opens (GATE),
// the concrete tiang listrik with its wires, the lapak sayur, the pos ronda, the SD gate, street lamps, the gapura at the west end.
import * as THREE from "three";
import { Batch, boxGeo, V, lam, quad } from "./build";
import { roofHD, ctex } from "./paint";
import { CURB, ROAD, NT0, ST1, TREE, SCHOOL, WARUNG, RUMAH, POS, LAMP_POS, LAMP_H, NORTH_GAPS, SOUTH_GAPS, GATE_X, GATE_W, FENCE_Z, FENCE_H, TIANG, TIANG_R, TIANG_H, GAPURA_X } from "./layout";

const col = (c: string) => lam("c" + c, () => ({ color: c }));
const glow = (c: string) => lam("e" + c, () => ({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 1.0 }));
const hash = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const up = (x0: number, x1: number, z0: number, z1: number, y: number, u: number, v: number) => quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), u, v);
const matT = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
/** lamp heads [x, y, z, 0]: cast.ts draws a halo card at each when the light is dusk / night */
export const LAMPS: [number, number, number, number][] = [];
/** objects only seen at dusk / night (light pools on the ground) */
export const NIGHT: THREE.Object3D[] = [];
export const DUSK: THREE.Object3D[] = [];
/** unused here (kept so world.ts compiles): no old halte in this story */
export const HALTE_OLD: THREE.Group = new THREE.Group();
/** the two leaves of Pak Harun's gate: pivots at their hinge posts, rotated by world.ts (0 shut .. 1 open inward) */
export const GATE: THREE.Group[] = [];
/** wet look: puddles on the road and trotoar, shown in the rain shots */
export const WET: THREE.Object3D[] = [];
export const POT_DRY: THREE.Object3D[] = [];
export const POT_GREEN: THREE.Object3D[] = [];
export const POT_SPROUT: THREE.Object3D[] = [];

const asphalt = () => ctex("asphalt", 1024, 1024, (g, r) => {
  g.fillStyle = "#5a5c64"; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? "rgba(40,42,48,0.35)" : "rgba(120,122,130,0.25)"; g.fillRect(r() * 1024, r() * 1024, 3 + r() * 5, 3 + r() * 5); }
  g.strokeStyle = "rgba(36,38,44,0.5)"; g.lineWidth = 4; for (let i = 0; i < 6; i++) { g.beginPath(); let x = r() * 1024, y = r() * 1024; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 120; y += (r() - 0.5) * 120; g.lineTo(x, y); } g.stroke(); }
});
const paving = () => ctex("paving", 512, 512, (g, r) => {
  g.fillStyle = "#b8b0a2"; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const c = 168 + Math.floor(r() * 28); g.fillStyle = `rgb(${c},${c - 6},${c - 16})`; g.fillRect(x * 64 + 3, y * 64 + 3, 58, 58); }
});
const poolTex = () => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 63); gr.addColorStop(0, "rgba(255,205,130,1)"); gr.addColorStop(0.5, "rgba(255,180,100,0.45)"); gr.addColorStop(1, "rgba(255,170,90,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
const signTex = (txt: string, bg: string, fg: string, w = 512, h = 128) => ctex("sign" + txt, w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.lineWidth = 10; g.strokeStyle = "#241726"; g.strokeRect(5, 5, w - 10, h - 10);
  g.font = `bold ${Math.round(h * 0.5)}px 'DejaVu Sans', sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = fg; g.fillText(txt, w / 2, h / 2 + 4);
});

export const buildPlaces = (R: THREE.Group) => {
  const b = new Batch();
  const green = col("#3f9a4a"), darkGreen = col("#2a7a3a"), wood = col("#8a5a3a"), darkWood = col("#5a3a26"), concrete = col("#c8c2b6"), steel = col("#8a9098");
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material, B = b) => B.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1)), m);
  const cyl = (x: number, y: number, z: number, r0: number, r1: number, h: number, m: THREE.Material, seg = 12, B = b) =>
    B.add(new THREE.CylinderGeometry(r1, r0, h, seg), m, matT(x, y + h / 2, z));
  const ball = (x: number, y: number, z: number, r: number, m: THREE.Material, sy = 1, B = b) =>
    B.add(new THREE.SphereGeometry(r, 14, 10), m, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z));
  const pastel = ["#f2c6c0", "#c8e2c8", "#c6d8f0", "#f4e2a8", "#e2cdeb", "#f6d2a8", "#bfe3df"];
  void green;
  // ---- ground, road, trotoars ----
  b.add(up(-260, 260, -260, 260, -0.01, 60, 60), col("#7aa85a"));
  const asp = lam("asphalt", () => ({ map: asphalt() })); asp.map!.wrapS = asp.map!.wrapT = THREE.RepeatWrapping;
  b.add(up(ROAD.x0, ROAD.x1, ROAD.z0, ROAD.z1, 0.004, 45, 2), asp);
  for (let x = ROAD.x0; x < ROAD.x1; x += 4) box(x, 0.006, 4.42, x + 2.2, 0.012, 4.58, col("#f2efe4"));   // centre dashes
  for (const z of [ROAD.z0 + 0.15, ROAD.z1 - 0.25]) box(ROAD.x0, 0.006, z, ROAD.x1, 0.012, z + 0.1, col("#e8e4d8"));   // edge lines
  const pav = lam("paving", () => ({ map: paving() })); pav.map!.wrapS = pav.map!.wrapT = THREE.RepeatWrapping;
  box(ROAD.x0, 0, NT0, ROAD.x1, CURB - 0.002, ROAD.z0, concrete); b.add(up(ROAD.x0, ROAD.x1, NT0, ROAD.z0, CURB, 90, 2), pav);
  box(ROAD.x0, 0, ROAD.z1, ROAD.x1, CURB - 0.002, ST1, concrete); b.add(up(ROAD.x0, ROAD.x1, ROAD.z1, ST1, CURB, 90, 1), pav);
  for (let x = ROAD.x0; x < ROAD.x1; x += 1.0) { const c = Math.floor(x) % 2 ? col("#e8e4d8") : col("#3a3a40");   // painted curb stripes
    box(x, 0.02, ROAD.z0 - 0.02, x + 1.0, CURB + 0.004, ROAD.z0 + 0.004, c); box(x, 0.02, ROAD.z1 - 0.004, x + 1.0, CURB + 0.004, ROAD.z1 + 0.02, c); }
  // ---- ordinary houses on both sides ----
  const house = (x0: number, x1: number, zf: number, zb: number, i: number, face: 1 | -1) => {
    const h = 2.9 + hash(i) * 0.4, c = col(pastel[i % pastel.length]);
    box(x0, 0, Math.min(zf, zb), x1, h, Math.max(zf, zb), c);
    const rm = lam("roof" + (i % 3), () => ({ map: roofHD(["#b8553a", "#a8452e", "#8a4a3a"][i % 3]), side: THREE.DoubleSide }));
    const zm = (zf + zb) / 2;
    b.add(quad(V(x0 - 0.2, h, zf + face * 0.4), V(x1 + 0.2, h, zf + face * 0.4), V(x1 + 0.2, h + 1.2, zm), V(x0 - 0.2, h + 1.2, zm), 4, 2), rm);
    b.add(quad(V(x1 + 0.2, h, zb - face * 0.2), V(x0 - 0.2, h, zb - face * 0.2), V(x0 - 0.2, h + 1.2, zm), V(x1 + 0.2, h + 1.2, zm), 4, 2), rm);
    const xm = (x0 + x1) / 2;
    box(xm - 0.45, 0, zf - face * 0.02, xm + 0.45, 2.0, zf + face * 0.04, darkWood);
    for (const dx of [-1.3, 1.3]) if (Math.abs(dx) + 0.5 < (x1 - x0) / 2) box(xm + dx - 0.45, 1.0, zf - face * 0.02, xm + dx + 0.45, 1.8, zf + face * 0.04, col("#3a6a8a"));
  };
  const row = (z0: number, z1: number, face: 1 | -1, gaps: [number, number][], xa: number, xb: number, seed: number) => {
    let i = seed;
    for (let x = xa; x < xb - 1; ) {
      const g = gaps.find(([a, bb]) => x + 4.2 > a && x < bb);
      if (g) { x = g[1] + 0.2; continue; }
      let x1 = Math.min(x + 4.2, xb); const g2 = gaps.find(([a]) => a > x && a < x1); if (g2) x1 = g2[0] - 0.2;
      if (x1 - x > 1.6) house(x, x1, z0, z1, i++, face);
      x = x1 + 0.5;
    }
  };
  row(NT0 - 0.3, -10, 1, NORTH_GAPS, -90, 90, 0);
  row(ST1 + 0.3, 17, -1, SOUTH_GAPS, -90, 90, 20);
  // ---- one small tree on the north trotoar ----
  cyl(TREE[0], CURB, TREE[1], 0.1, 0.07, 1.7, col("#6a4a2e"), 8); ball(TREE[0], CURB + 2.25, TREE[1], 0.85, darkGreen, 0.9); ball(TREE[0] + 0.35, CURB + 2.0, TREE[1] + 0.2, 0.55, col("#3a8a44"), 0.85);
  box(TREE[0] - 0.45, CURB, TREE[1] - 0.45, TREE[0] + 0.45, CURB + 0.08, TREE[1] + 0.45, col("#8a7a62"));
  // ---- pos ronda: a raised wooden platform under a small roof, kentongan ----
  for (const [x, z] of [[POS.x0, POS.z0], [POS.x1, POS.z0], [POS.x0, POS.z1], [POS.x1, POS.z1]] as const) box(x - 0.06, CURB, z - 0.06, x + 0.06, 2.4, z + 0.06, darkWood);
  box(POS.x0, CURB + 0.5, POS.z0, POS.x1, CURB + 0.6, POS.z1, wood);
  b.add(quad(V(POS.x0 - 0.3, 2.4, POS.z1 + 0.3), V(POS.x1 + 0.3, 2.4, POS.z1 + 0.3), V(POS.x1 + 0.3, 2.75, POS.z0 - 0.2), V(POS.x0 - 0.3, 2.75, POS.z0 - 0.2), 4, 2), lam("seng", () => ({ color: "#9aa4ae", side: THREE.DoubleSide })));
  cyl(POS.x1 - 0.1, 1.2, POS.z1, 0.08, 0.08, 0.5, col("#8a5a2a"), 10);
  // ---- school gate: white wall, red iron gate (open), sign over it, a low building behind with a flagpole ----
  {
    const S = SCHOOL, wall = col("#f2efe6");
    box(S.x0, CURB, S.z - 0.12, S.gx0, 1.6, S.z + 0.12, wall); box(S.gx1, CURB, S.z - 0.12, S.x1, 1.6, S.z + 0.12, wall);
    for (const x of [S.gx0, S.gx1]) box(x - 0.2, CURB, S.z - 0.2, x + 0.2, 2.4, S.z + 0.2, col("#d8392f"));
    const bars = col("#c0352a");
    for (const [x0, ang] of [[S.gx0 + 0.2, -1.2], [S.gx1 - 0.2, 1.2]] as const) {   // two gate leaves swung inward
      const len = (S.gx1 - S.gx0) / 2 - 0.25, ex = x0 + Math.sign(-ang) * len * Math.cos(Math.abs(ang)), ez = S.z - len * Math.sin(Math.abs(ang));
      for (let k = 0; k <= 6; k++) { const x = x0 + (ex - x0) * k / 6, z = S.z + (ez - S.z) * k / 6; box(x - 0.02, CURB, z - 0.02, x + 0.02, 1.7, z + 0.02, bars); }
      for (const y of [0.3, 1.65]) for (let k = 0; k < 6; k++) { const xa = x0 + (ex - x0) * k / 6, za = S.z + (ez - S.z) * k / 6, xb = x0 + (ex - x0) * (k + 1) / 6, zb = S.z + (ez - S.z) * (k + 1) / 6;
        box(Math.min(xa, xb) - 0.02, y, Math.min(za, zb) - 0.02, Math.max(xa, xb) + 0.02, y + 0.05, Math.max(za, zb) + 0.02, bars); }
    }
    box(S.gx0 - 0.2, 2.4, S.z - 0.06, S.gx1 + 0.2, 2.5, S.z + 0.06, col("#d8392f"));
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(S.gx1 - S.gx0 + 0.3, 0.5), lam("schoolSign", () => ({ map: signTex("SD NEGERI 3", "#f4f1ea", "#c0352a", 768, 160) })));
    sm.position.set((S.gx0 + S.gx1) / 2, 2.78, S.z + 0.08); sm.receiveShadow = true; R.add(sm);
    box((S.gx0 + S.gx1) / 2 - 1.55, 2.5, S.z - 0.03, (S.gx0 + S.gx1) / 2 + 1.55, 3.04, S.z + 0.06, col("#d8392f"));
    box(S.x0, 0, -14, S.x1, 3.6, S.z - 3.5, col("#f4e2a8"));
    for (let x = S.x0 + 0.8; x < S.x1 - 0.5; x += 1.8) box(x, 1.2, S.z - 3.52, x + 1.0, 2.6, S.z - 3.48, col("#3a6a8a"));
    b.add(quad(V(S.x0 - 0.3, 3.6, S.z - 3.0), V(S.x1 + 0.3, 3.6, S.z - 3.0), V(S.x1 + 0.3, 4.8, -9.5), V(S.x0 - 0.3, 4.8, -9.5), 6, 2), lam("roofS", () => ({ map: roofHD("#b8553a"), side: THREE.DoubleSide })));
    b.add(up(S.x0, S.x1, S.z - 3.5, S.z - 0.15, 0.006, 8, 2), col("#c4a574"));   // packed-earth schoolyard
    cyl(S.x0 + 1.4, 0, S.z - 1.8, 0.04, 0.03, 6.0, steel, 8);
    box(S.x0 + 1.44, 5.2, S.z - 1.81, S.x0 + 2.3, 5.5, S.z - 1.79, col("#d8392f")); box(S.x0 + 1.44, 4.9, S.z - 1.81, S.x0 + 2.3, 5.2, S.z - 1.79, col("#f4f1ea"));
  }
  // ---- the lapak sayur: open front to the north, a slanted table of vegetables, baskets, plastic bags hanging, a seng awning ----
  {
    const W = WARUNG, wc = col("#f2d4a0");
    box(W.x0, 0, W.z1 - 0.15, W.x1, 2.5, W.z1, wc);
    for (const x of [W.x0, W.x1 - 0.15]) box(x, 0, W.z0 + 0.6, x + 0.15, 2.5, W.z1, wc);
    for (const x of [W.x0, W.x1 - 0.1]) box(x, CURB, W.z0 - 0.5, x + 0.1, 2.3, W.z0 - 0.4, darkWood);   // front posts of the awning
    b.add(quad(V(W.x0 - 0.3, 2.3, W.z0 - 0.6), V(W.x1 + 0.3, 2.3, W.z0 - 0.6), V(W.x1 + 0.3, 2.85, W.z1), V(W.x0 - 0.3, 2.85, W.z1), 4, 2), lam("seng", () => ({ color: "#9aa4ae", side: THREE.DoubleSide })));
    // the vegetable table: legs, a slanted top, rows of vegetables
    box(W.x0 + 0.3, CURB, W.z0 + 0.05, W.x1 - 0.3, CURB + 0.72, W.z0 + 0.95, wood);
    const veg = (z: number, y: number, m: THREE.Material, kind: number) => { for (let k = 0; k < 18; k++) { const x = W.x0 + 0.5 + k * 0.22;
      if (kind === 0) ball(x, y, z, 0.085, m, 0.7); else if (kind === 1) ball(x, y, z, 0.06, m); else B2.add(new THREE.CylinderGeometry(0.05, 0.045, 0.3, 8), m, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, z)); } };
    const B2 = b;
    veg(W.z0 + 0.25, CURB + 0.8, col("#3f9a3a"), 2);   // kangkung and bayam bundles in front
    veg(W.z0 + 0.5, CURB + 0.84, col("#e0402e"), 1);   // tomatoes
    veg(W.z0 + 0.75, CURB + 0.9, col("#cfe8a8"), 0);   // cabbages
    for (let k = 0; k < 4; k++) { const x = W.x0 + 0.8 + k * 1.1; cyl(x, CURB, W.z0 + 1.5, 0.22, 0.26, 0.32, col("#c8a06a"), 12); ball(x, CURB + 0.34, W.z0 + 1.5, 0.2, col(["#f08a2a", "#6a3a8a", "#d8261f", "#f2d46a"][k]), 0.5); }
    box(W.x0 + 0.2, 1.6, W.z1 - 0.2, W.x1 - 0.2, 1.64, W.z1 - 0.15, wood);                                       // shelf with bumbu packets
    for (let k = 0; k < 8; k++) box(W.x0 + 0.4 + k * 0.55, 1.64, W.z1 - 0.3, W.x0 + 0.75 + k * 0.55, 1.95, W.z1 - 0.18, col(["#e8454e", "#f0c43a", "#2f9ad8", "#2fa05a"][k % 4]));
    for (let k = 0; k < 6; k++) ball(W.x0 + 0.4 + k * 0.8, 1.98, W.z0 - 0.3, 0.09, lam("bag", () => ({ color: "#f4f1ea", transparent: true, opacity: 0.85 })), 1.4);   // plastic bags hanging
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.38), lam("warungSign", () => ({ map: signTex("SAYUR", "#2fa05a", "#fffaf0", 512, 170) })));
    sm.position.set(-2.25, 2.12, W.z0 - 0.62); sm.rotation.y = Math.PI; sm.receiveShadow = true; R.add(sm);
  }
  // ---- Pak Harun's old blue house: faded blue walls with a few bare patches, teras with one wooden chair, a blue picket fence and gate ----
  {
    const H = RUMAH, wc = col("#8fb2da");
    box(H.x0, 0, H.zf, H.x1, H.h, H.zb, wc);
    for (const [x, y, w, h] of [[-12.0, 0.4, 0.5, 0.3], [-7.4, 2.2, 0.4, 0.25], [-10.9, 2.5, 0.3, 0.2]] as const) box(x, y, H.zf - 0.012, x + w, y + h, H.zf, col("#d8d0c0"));   // where the paint has gone
    const rm = lam("roofR", () => ({ map: roofHD("#8a4a3a"), side: THREE.DoubleSide })), zm = (H.zf + H.zb) / 2;
    b.add(quad(V(H.x0 - 0.2, 2.6, H.zf - 1.7), V(H.x1 + 0.2, 2.6, H.zf - 1.7), V(H.x1 + 0.2, H.h + 1.3, zm), V(H.x0 - 0.2, H.h + 1.3, zm), 4, 2), rm);
    b.add(quad(V(H.x1 + 0.2, H.h, H.zb + 0.2), V(H.x0 - 0.2, H.h, H.zb + 0.2), V(H.x0 - 0.2, H.h + 1.3, zm), V(H.x1 + 0.2, H.h + 1.3, zm), 4, 2), rm);
    box(H.x0, CURB, FENCE_Z + 0.06, H.x1, CURB + 0.08, H.zf, col("#c8bca8"));                                   // yard / teras floor
    for (const x of [H.x0 + 0.1, H.x1 - 0.2]) box(x, CURB, H.zf - 1.5, x + 0.1, 2.6, H.zf - 1.4, col("#f4f1ea"));
    const xm = GATE_X;
    box(xm - 0.45, 0, H.zf - 0.04, xm + 0.45, 2.1, H.zf + 0.02, darkWood);
    box(xm - 0.05, 0.95, H.zf - 0.07, xm + 0.05, 1.05, H.zf - 0.04, col("#e8c45a"));   // door handle
    for (const dx of [-1.9, 1.9]) { box(xm + dx - 0.5, 1.0, H.zf - 0.04, xm + dx + 0.5, 1.8, H.zf + 0.02, col("#3a6a8a")); box(xm + dx - 0.55, 1.8, H.zf - 0.06, xm + dx + 0.55, 1.86, H.zf, col("#f4f1ea")); }
    // one old wooden chair and a pot of lidah mertua on the teras
    { const x = xm + 1.5, z = H.zf - 0.45, y0 = CURB + 0.08, c = col("#8a5a34");
      box(x - 0.22, y0 + 0.42, z - 0.22, x + 0.22, y0 + 0.46, z + 0.22, c); box(x - 0.22, y0 + 0.46, z + 0.18, x + 0.22, y0 + 0.9, z + 0.22, c);
      for (const dx of [-0.18, 0.18]) for (const dz of [-0.18, 0.18]) box(x + dx - 0.02, y0, z + dz - 0.02, x + dx + 0.02, y0 + 0.42, z + dz + 0.02, c); }
    cyl(xm - 1.6, CURB + 0.08, H.zf - 0.4, 0.16, 0.2, 0.3, col("#b8553a"), 12);
    for (let k = 0; k < 5; k++) b.add(new THREE.ConeGeometry(0.04, 0.55, 6), col("#3a8a44"), new THREE.Matrix4().makeRotationZ((k - 2) * 0.18).setPosition(xm - 1.6 + (k - 2) * 0.04, CURB + 0.65, H.zf - 0.4));
    // the blue picket fence on both sides of the gate: posts, two rails, pointed pickets
    const blue = col("#3f78c8"), dblue = col("#2c5a9e");
    for (const [a, c2] of [[H.x0, xm - GATE_W], [xm + GATE_W, H.x1]] as const) {
      for (const y of [CURB + 0.25, CURB + FENCE_H - 0.2]) box(a, y, FENCE_Z - 0.03, c2, y + 0.06, FENCE_Z + 0.03, dblue);
      for (let x = a + 0.05; x < c2 - 0.02; x += 0.14) { box(x - 0.035, CURB, FENCE_Z - 0.015, x + 0.035, CURB + FENCE_H - 0.06, FENCE_Z + 0.015, blue);
        b.add(new THREE.ConeGeometry(0.05, 0.1, 4), blue, matT(x, CURB + FENCE_H - 0.01, FENCE_Z, Math.PI / 4)); }
    }
    for (const x of [H.x0, xm - GATE_W, xm + GATE_W, H.x1]) box(x - 0.06, CURB, FENCE_Z - 0.06, x + 0.06, CURB + FENCE_H + 0.12, FENCE_Z + 0.06, dblue);   // posts
    // the gate: two leaves hinged at the inner posts, swinging into the yard
    for (const s2 of [-1, 1]) {
      const piv = new THREE.Group(), gb = new Batch(), L = GATE_W - 0.08;
      piv.position.set(xm + s2 * GATE_W, 0, FENCE_Z);
      for (const y of [CURB + 0.25, CURB + FENCE_H - 0.2]) gb.add(boxGeo(V(Math.min(0, -s2 * L), y, -0.025), V(Math.max(0, -s2 * L), y + 0.06, 0.025)), dblue);
      for (let k = 0; k < 5; k++) { const x = -s2 * (0.08 + k * (L - 0.1) / 4);
        gb.add(boxGeo(V(x - 0.035, CURB + 0.05, -0.015), V(x + 0.035, CURB + FENCE_H - 0.06, 0.015)), blue);
        gb.add(new THREE.ConeGeometry(0.05, 0.1, 4), blue, matT(x, CURB + FENCE_H - 0.01, 0, Math.PI / 4)); }
      gb.add(boxGeo(V(-s2 * (L - 0.02) - 0.02, CURB + 0.55, -0.05), V(-s2 * (L - 0.02) + 0.02, CURB + 0.65, 0.05)), col("#c8ccd4"));   // latch
      gb.build(piv); piv.userData.s = s2;
      piv.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      R.add(piv); GATE.push(piv);
    }
    // the nails for the bungkusan, and a small house number
    for (const dx of [1.05, 1.45]) box(xm + dx - 0.015, CURB + 0.96, FENCE_Z - 0.06, xm + dx + 0.015, CURB + 0.99, FENCE_Z - 0.02, col("#5a5e66"));
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.24), lam("noRumah", () => ({ map: signTex("17", "#f4f1ea", "#2c5a9e", 128, 96) })));
    nm.position.set(xm + GATE_W + 0.02, CURB + FENCE_H + 0.32, FENCE_Z - 0.07); nm.rotation.y = Math.PI; R.add(nm);
    box(xm + GATE_W - 0.02, CURB + FENCE_H + 0.12, FENCE_Z - 0.06, xm + GATE_W + 0.06, CURB + FENCE_H + 0.2, FENCE_Z - 0.03, dblue);
  }
  // ---- the concrete tiang listrik with a crossarm and three wires along the street ----
  {
    const [x, z] = TIANG, conc = col("#b8b4ac");
    cyl(x, CURB, z, TIANG_R, TIANG_R * 0.7, TIANG_H, conc, 14);
    box(x - 0.05, TIANG_H - 0.4, z - 0.7, x + 0.05, TIANG_H - 0.3, z + 0.7, col("#5a5e66"));
    for (const dz of [-0.6, 0, 0.6]) { cyl(x, TIANG_H - 0.3, z + dz, 0.04, 0.03, 0.12, col("#f4f1ea"), 8);
      for (const [xa, xb] of [[-60, x], [x, 60]] as const) box(xa, TIANG_H - 0.2 + (dz === 0 ? 0.05 : 0), z + dz - 0.008, xb, TIANG_H - 0.185 + (dz === 0 ? 0.05 : 0), z + dz + 0.008, col("#2a2a30")); }
    for (const yy of [1.6, 2.2]) box(x - TIANG_R - 0.005, yy, z - 0.1, x - TIANG_R + 0.005, yy + 0.2, z + 0.1, col("#f0c43a"));   // a stuck-on flyer
  }
  // ---- the gapura at the ujung gang: two red-white pillars and a beam with the gang's name ----
  {
    const gx = GAPURA_X, red = col("#d8392f"), white = col("#f4f1ea");
    for (const [z0, z1] of [[NT0 + 0.05, NT0 + 0.55], [ST1 - 0.55, ST1 - 0.05]] as const) {
      for (let k = 0; k < 8; k++) box(gx - 0.25, CURB + k * 0.53, z0, gx + 0.25, CURB + (k + 1) * 0.53, z1, k % 2 ? white : red);
      box(gx - 0.32, CURB + 4.24, z0 - 0.07, gx + 0.32, CURB + 4.4, z1 + 0.07, red);
    }
    box(gx - 0.2, 4.1, NT0 + 0.3, gx + 0.2, 4.6, ST1 - 0.3, red);
    for (const s2 of [-1, 1]) { const sm = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.42), lam("gapura", () => ({ map: signTex("GANG MELATI", "#d8392f", "#fffaf0", 768, 96) })));
      sm.position.set(gx + s2 * 0.21, 4.35, (NT0 + ST1) / 2); sm.rotation.y = s2 * Math.PI / 2; R.add(sm); }
  }
  // ---- street lamps: grey pole, curved arm over the road, lamp head (glows at dusk) ----
  for (const [x, z, s] of LAMP_POS) {
    cyl(x, CURB, z, 0.08, 0.06, LAMP_H, steel, 8);
    box(x - 0.04, LAMP_H, Math.min(z, z + s * 1.4), x + 0.04, LAMP_H + 0.06, Math.max(z, z + s * 1.4), steel);
    box(x - 0.16, LAMP_H - 0.12, z + s * 1.4 - 0.25, x + 0.16, LAMP_H + 0.02, z + s * 1.4 + 0.25, col("#4a4e56"));
    box(x - 0.13, LAMP_H - 0.15, z + s * 1.4 - 0.2, x + 0.13, LAMP_H - 0.11, z + s * 1.4 + 0.2, glow("#fff2c0"));
    LAMPS.push([x, LAMP_H - 0.25, z + s * 1.4, 0]);
  }
  // trees behind the houses
  for (const [x, z] of [[-30, -13], [-12, -13], [8, -13], [26, -15], [-24, 19], [-4, 20], [12, 19], [30, 19], [-44, -13], [40, -13]] as const) { cyl(x, 0, z, 0.3, 0.22, 2.5, col("#6a4a2e"), 8); ball(x, 3.7, z, 2.0, darkGreen, 0.85); }
  b.build(R);
  // ---- light pools under the lamps (dusk / night) ----
  const pm = new THREE.MeshBasicMaterial({ map: poolTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.45, fog: false });
  for (const [x, y, z] of LAMPS) { const r = Math.min(3.4, 1.2 + y * 0.45); const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), pm);
    m.rotation.x = -Math.PI / 2; m.position.set(x, z > ROAD.z0 && z < ROAD.z1 ? 0.03 : CURB + 0.03, z); m.renderOrder = 3; m.layers.set(3); R.add(m); NIGHT.push(m); }
  // ---- wet look: dark glossy puddles on the road and trotoar (rain shots) ----
  const pud = lam("puddle", () => ({ color: "#3a4250", transparent: true, opacity: 0.55, depthWrite: false }));
  const w = new Batch();
  for (let i = 0; i < 46; i++) { const x = -24 + hash(i, 3) * 48, z = hash(i, 4) < 0.72 ? ROAD.z0 + 0.3 + hash(i, 5) * 6.4 : NT0 + 0.3 + hash(i, 6) * 3.4, rx = 0.4 + hash(i, 7) * 1.1, rz = 0.25 + hash(i, 8) * 0.5;
    const y = z > ROAD.z0 && z < ROAD.z1 ? 0.014 : CURB + 0.008;
    w.add(new THREE.CircleGeometry(1, 18), pud, new THREE.Matrix4().makeRotationX(-Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(rx, 1, rz)).setPosition(x, y, z)); }
  const wg = new THREE.Group(); w.build(wg, false); wg.traverse((o) => { o.layers.set(3); (o as THREE.Mesh).renderOrder = 2; }); R.add(wg); WET.push(wg);
};
