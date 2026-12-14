// The street of #26: asphalt road, two trotoars, the bekas halte (post stubs + small tree), the old halte for the flashback
// (its own group, switched on by world.ts), warung Bu Painem across the road, Raka's house, the school gate, pos ronda, street lamps.
import * as THREE from "three";
import { Batch, boxGeo, V, lam, quad } from "./build";
import { roofHD, ctex } from "./paint";
import { CURB, ROAD, NT0, ST1, HALTE, STUBS, BENCH, TREE, SCHOOL, WARUNG, WBENCH, RUMAH, POS, LAMP_POS, LAMP_H, NORTH_GAPS, SOUTH_GAPS } from "./layout";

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
/** the old halte, whole (flashback) or fading away (sentence 2) */
export const HALTE_OLD: THREE.Group = new THREE.Group();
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
  // ---- the bekas halte: four post stubs, the bolt plates of the bench, a lighter patch where the roof stood; one small tree ----
  for (const [x, z] of STUBS) { cyl(x, CURB, z, 0.06, 0.06, 0.25, col("#6a6e76"), 8); box(x - 0.14, CURB, z - 0.14, x + 0.14, CURB + 0.02, z + 0.14, col("#9a9ea6")); }
  for (const x of [BENCH.x0 + 0.2, 0, BENCH.x1 - 0.2]) box(x - 0.08, CURB, BENCH.z - 0.05, x + 0.08, CURB + 0.015, BENCH.z + 0.05, col("#8a8e96"));
  box(HALTE.x0, CURB + 0.001, HALTE.z0, HALTE.x1, CURB + 0.003, HALTE.z1, col("#d4cec2"));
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
  // ---- warung Bu Painem across the road: open front to the north, counter, jars, gorengan, glasses, a bench on the trotoar ----
  {
    const W = WARUNG, wc = col("#f2d4a0");
    box(W.x0, 0, W.z1 - 0.15, W.x1, 2.5, W.z1, wc);
    for (const x of [W.x0, W.x1 - 0.15]) box(x, 0, W.z0 + 0.6, x + 0.15, 2.5, W.z1, wc);
    for (const x of [W.x0, W.x1 - 0.1]) box(x, CURB, W.z0 - 0.9, x + 0.1, 2.4, W.z0 - 0.8, darkWood);   // front posts of the awning
    b.add(quad(V(W.x0 - 0.3, 2.35, W.z0 - 1.0), V(W.x1 + 0.3, 2.35, W.z0 - 1.0), V(W.x1 + 0.3, 2.85, W.z1), V(W.x0 - 0.3, 2.85, W.z1), 4, 2), lam("seng", () => ({ color: "#9aa4ae", side: THREE.DoubleSide })));
    box(W.x0 + 0.3, 0, W.z0 + 0.9, W.x1 - 0.3, 0.95, W.z0 + 1.3, wood);                                         // counter
    for (let k = 0; k < 4; k++) cyl(W.x0 + 0.7 + k * 0.32, 0.95, W.z0 + 1.1, 0.1, 0.1, 0.26, lam("jar", () => ({ color: "#dff4fa", transparent: true, opacity: 0.6, depthWrite: false })), 12);
    for (let k = 0; k < 5; k++) ball(W.x0 + 2.2 + k * 0.2, 1.0, W.z0 + 1.05, 0.065, col("#d8a040"), 0.6);
    for (let k = 0; k < 3; k++) cyl(W.x1 - 1.3 + k * 0.3, 0.95, W.z0 + 1.1, 0.045, 0.045, 0.12, col("#b8603a"), 8);
    box(W.x0 + 0.2, 1.6, W.z1 - 0.2, W.x1 - 0.2, 1.64, W.z1 - 0.15, wood);                                       // shelf with snacks
    for (let k = 0; k < 8; k++) box(W.x0 + 0.4 + k * 0.55, 1.64, W.z1 - 0.3, W.x0 + 0.75 + k * 0.55, 1.95, W.z1 - 0.18, col(["#e8454e", "#f0c43a", "#2f9ad8", "#2fa05a"][k % 4]));
    for (let k = 0; k < 6; k++) box(W.x0 + 0.3 + k * 0.7, 1.95, W.z0 - 0.75, W.x0 + 0.55 + k * 0.7, 2.3, W.z0 - 0.72, col(["#f0c43a", "#e8454e", "#2f9ad8"][k % 3]));   // hanging sachets
    box(WBENCH.x0, CURB + 0.42, WBENCH.z - 0.17, WBENCH.x1, CURB + 0.47, WBENCH.z + 0.17, wood);                 // bench on the trotoar
    for (const x of [WBENCH.x0 + 0.2, WBENCH.x1 - 0.2]) box(x - 0.04, CURB, WBENCH.z - 0.12, x + 0.04, CURB + 0.42, WBENCH.z + 0.12, darkWood);
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.45), lam("warungSign", () => ({ map: signTex("WARUNG BU PAINEM", "#2fa05a", "#fffaf0", 768, 144) })));
    sm.position.set((W.x0 + W.x1) / 2, 2.15, W.z0 - 1.02); sm.rotation.y = Math.PI; sm.receiveShadow = true; R.add(sm);
  }
  // ---- Raka's house: light-blue facade, teras with two plastic chairs and a lamp, a low fence ----
  {
    const H = RUMAH, wc = col("#c6d8f0");
    box(H.x0, 0, H.zf, H.x1, H.h, H.zb, wc);
    const rm = lam("roofR", () => ({ map: roofHD("#a8452e"), side: THREE.DoubleSide })), zm = (H.zf + H.zb) / 2;
    b.add(quad(V(H.x0 - 0.2, 2.6, H.zf - 1.7), V(H.x1 + 0.2, 2.6, H.zf - 1.7), V(H.x1 + 0.2, H.h + 1.3, zm), V(H.x0 - 0.2, H.h + 1.3, zm), 4, 2), rm);
    b.add(quad(V(H.x1 + 0.2, H.h, H.zb + 0.2), V(H.x0 - 0.2, H.h, H.zb + 0.2), V(H.x0 - 0.2, H.h + 1.3, zm), V(H.x1 + 0.2, H.h + 1.3, zm), 4, 2), rm);
    box(H.x0, CURB, ST1, H.x1, CURB + 0.12, H.zf, col("#c8bca8"));                                           // teras floor
    for (const x of [H.x0 + 0.1, H.x1 - 0.2]) box(x, CURB, H.zf - 1.6, x + 0.1, 2.6, H.zf - 1.5, col("#f4f1ea"));
    const xm = (H.x0 + H.x1) / 2;
    box(xm - 0.45, 0, H.zf - 0.04, xm + 0.45, 2.1, H.zf + 0.02, darkWood);
    for (const dx of [-1.9, 1.9]) box(xm + dx - 0.5, 1.0, H.zf - 0.04, xm + dx + 0.5, 1.8, H.zf + 0.02, col("#3a6a8a"));
    for (const [x, c] of [[xm - 1.2, "#2fa05a"], [xm + 1.2, "#2fa05a"]] as const) { const z = H.zf - 0.5, y0 = CURB + 0.12;
      box(x - 0.22, y0 + 0.42, z - 0.22, x + 0.22, y0 + 0.46, z + 0.22, col(c)); box(x - 0.22, y0 + 0.46, z + 0.18, x + 0.22, y0 + 0.85, z + 0.22, col(c));
      for (const dx of [-0.18, 0.18]) for (const dz of [-0.18, 0.18]) box(x + dx - 0.02, y0, z + dz - 0.02, x + dx + 0.02, y0 + 0.42, z + dz + 0.02, col(c)); }
    ball(xm + 0.8, 2.3, H.zf - 0.06, 0.08, glow("#fff2c0")); LAMPS.push([xm + 0.8, 2.3, H.zf - 0.2, 0]);
    for (const [a, c2] of [[H.x0, xm - 0.7], [xm + 0.7, H.x1]] as const) { box(a, CURB, ST1 + 0.05, c2, CURB + 0.75, ST1 + 0.12, col("#f4f1ea")); }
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
  // ---- the old halte (flashback): grey steel posts, a corrugated seng roof, a long wooden bench, glass back panel, the name board ----
  {
    const hb = new Batch(), O = HALTE, post = lam("h_post", () => ({ color: "#6a6e76" })), sengM = lam("h_seng", () => ({ color: "#a8b0b8", side: THREE.DoubleSide })),
      woodM = lam("h_wood", () => ({ color: "#9a6a3a" })), legM = lam("h_leg", () => ({ color: "#4a4e56" })), backM = lam("h_back", () => ({ color: "#d0dce6" }));
    for (const [x, z] of STUBS) hb.add(new THREE.CylinderGeometry(0.06, 0.06, O.roofY - CURB, 8), post, matT(x, CURB + (O.roofY - CURB) / 2, z));
    for (let k = 0; k < 14; k++) { const x = O.x0 - 0.2 + k * ((O.x1 - O.x0 + 0.4) / 14);   // corrugated roof: alternating ribs
      hb.add(boxGeo(V(x, O.roofY + (k % 2) * 0.03, O.z0 - 0.3), V(x + (O.x1 - O.x0 + 0.4) / 14, O.roofY + 0.04 + (k % 2) * 0.03, O.z1 + 0.5)), sengM); }
    hb.add(boxGeo(V(O.x0 - 0.2, O.roofY - 0.08, O.z1 + 0.45), V(O.x1 + 0.2, O.roofY + 0.02, O.z1 + 0.52)), post);
    hb.add(boxGeo(V(BENCH.x0, BENCH.y - 0.05, BENCH.z - 0.2), V(BENCH.x1, BENCH.y, BENCH.z + 0.2)), woodM);
    hb.add(boxGeo(V(BENCH.x0, BENCH.y + 0.15, BENCH.z - 0.24), V(BENCH.x1, BENCH.y + 0.32, BENCH.z - 0.2)), woodM);
    for (const x of [BENCH.x0 + 0.2, 0, BENCH.x1 - 0.2]) hb.add(boxGeo(V(x - 0.04, CURB, BENCH.z - 0.15), V(x + 0.04, BENCH.y - 0.05, BENCH.z + 0.15)), legM);
    hb.add(boxGeo(V(O.x0 + 0.2, CURB + 0.3, O.z0 + 0.1), V(O.x1 - 0.2, 2.2, O.z0 + 0.14)), backM);
    hb.build(HALTE_OLD);
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.42), lam("h_sign", () => ({ map: signTex("HALTE KENANGA", "#2f6fd0", "#fffaf0", 768, 144) })));
    nm.position.set(0, O.roofY + 0.34, O.z1 + 0.5); nm.receiveShadow = true; HALTE_OLD.add(nm);
    HALTE_OLD.add(new THREE.Mesh(boxGeo(V(-1.15, O.roofY + 0.1, O.z1 + 0.47), V(1.15, O.roofY + 0.58, O.z1 + 0.49)), lam("h_signback", () => ({ color: "#1f4f9e" }))));
    HALTE_OLD.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    HALTE_OLD.visible = false; R.add(HALTE_OLD);
  }
};
