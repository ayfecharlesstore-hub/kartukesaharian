// One place: the market street at night (and the same street by day / thirty years ago).
import * as THREE from "three";
import { Batch, boxGeo, V, lam, quad, house } from "./build";
import { grassHD, cobbleHD, rng } from "./paint";
import { PLACE } from "./story";
import { WARTEG, ETALASE, KASIR, BENCH_W, GEROBAK, LAPAK, LORONG, POS, GATE, BENCH_G } from "./layout";

const col = (c: string) => lam("c" + c, () => ({ color: c }));
const glow = (c: string) => lam("e" + c, () => ({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 1.0 }));
const hash = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const up = (x0: number, x1: number, z0: number, z1: number, y: number, u: number, v: number) => quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), u, v);
const matT = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
/** lamp positions (world, place offset added by the caller): used by cast.ts for the glow cards */
export const LAMPS: [number, number, number, number][] = [ // x, y, z, flicker (0/1)
  [0, 2.45, -1.2, 0], [-1.6, 2.5, 0.2, 0], [1.6, 2.5, 0.2, 0], [5.5, 2.2, -1.2, 0],
  [-7.5, 2.55, -1.0, 0], [-10.5, 2.55, -1.0, 1], [-13.5, 2.55, -1.0, 0],
  [-8, 4.6, 2.9, 0], [8, 4.6, 2.9, 0], [16, 4.6, 2.9, 0], [GATE.x, 4.5, GATE.z + 0.5, 0], [-15.3, 2.3, 0.6, 0],
];

/** warm light pools under the lamps; world.ts shows them only at night */
export const NIGHT: THREE.Object3D[] = [];
const poolTex = () => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 63); gr.addColorStop(0, "rgba(255,205,130,1)"); gr.addColorStop(0.5, "rgba(255,180,100,0.45)"); gr.addColorStop(1, "rgba(255,170,90,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
export const buildPlaces = (R: THREE.Group) => {
  const b = new Batch();
  const cobble = lam("cobbleHD", () => ({ map: cobbleHD() }));
  const asphalt = col("#3e4048"), wet = col("#5e6478"), white = col("#f2efe6"), cream = col("#efe1c2");
  const green = col("#2f8a62"), darkGreen = col("#1f6a4a"), wood = col("#8a5a3a"), darkWood = col("#5a3a26"), ink = col("#2b2b30"), steel = col("#a8acb4");
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material) => b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1)), m);
  const cyl = (x: number, y: number, z: number, r0: number, r1: number, h: number, m: THREE.Material, seg = 12) =>
    b.add(new THREE.CylinderGeometry(r1, r0, h, seg), m, matT(x, y + h / 2, z));
  const ball = (x: number, y: number, z: number, r: number, m: THREE.Material, sy = 1) =>
    b.add(new THREE.SphereGeometry(r, 14, 10), m, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z));
  const disc = (x: number, z: number, rx: number, rz: number, m: THREE.Material, y = 0.012) =>
    b.add(new THREE.CircleGeometry(1, 24), m, new THREE.Matrix4().makeRotationX(-Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(rx, 1, rz)).setPosition(x, y, z));
  const tree = (x: number, z: number, s = 1, i = 0) => {
    cyl(x, 0, z, 0.28 * s, 0.2 * s, 2.4 * s, wood, 8);
    ball(x, 3.5 * s, z, 2.1 * s, i % 2 ? green : darkGreen, 0.85); ball(x + 1.1 * s, 3.0 * s, z + 0.6 * s, 1.4 * s, i % 2 ? darkGreen : green, 0.85);
  };
  const motor = (x: number, z: number, c: string, ry = 0) => {
    const g = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material) => b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1)), m, matT(x, 0, z, ry));
    for (const dz of [-0.6, 0.6]) b.add(new THREE.TorusGeometry(0.3, 0.07, 8, 20), ink, new THREE.Matrix4().makeRotationY(ry).multiply(matT(0, 0.34, dz, Math.PI / 2)).setPosition(x + Math.sin(ry) * dz, 0.34, z + Math.cos(ry) * dz));
    g(-0.16, 0.36, -0.45, 0.16, 0.72, 0.45, col(c)); g(-0.17, 0.72, -0.2, 0.17, 0.82, 0.45, ink); g(-0.04, 0.72, -0.62, 0.04, 1.08, -0.52, ink); g(-0.36, 1.04, -0.6, 0.36, 1.08, -0.54, ink);
  };
  const shutter = (x0: number, x1: number, z: number, h: number, c: string, face: 1 | -1) => { // closed kiosk front: rolling door + iron bars
    box(x0, 0, z - 0.04, x1, h, z + 0.04, col(c));
    for (let y = 0.25; y < h; y += 0.22) box(x0, y, z + face * 0.05, x1, y + 0.03, z + face * 0.07, col("#8a8e98"));
    for (let x = x0 + 0.15; x < x1; x += 0.28) box(x - 0.02, 0, z + face * 0.1, x + 0.02, h - 0.1, z + face * 0.13, ink);
  };
  const o = PLACE.pasar;
  // ground: street, wet sidewalk, puddles
  b.add(up(o - 260, o + 260, -260, 260, -0.01, 60, 60), col("#57524c")); void grassHD;
  b.add(up(o - 60, o + 60, -8, 2.9, 0.0, 30, 6), cobble);
  b.add(up(o - 160, o + 160, 2.9, 9.5, 0.005, 40, 2), asphalt);
  box(o - 60, 0, 2.8, o + 60, 0.12, 2.95, col("#b8b2a4"));
  for (let x = -60; x < 60; x += 4) box(o + x, 0.006, 6.1, o + x + 2, 0.012, 6.3, white);
  b.add(up(o - 60, o + 60, 9.5, 16, 0.0, 30, 4), cobble);
  for (const [x, z, rx, rz] of [[-4, 4.2, 1.6, 0.6], [6.5, 5.5, 1.2, 0.5], [-12, 7.6, 1.5, 0.6], [12, 3.6, 1.0, 0.4], [-14, -1.0, 0.9, 0.5], [-20, -0.8, 0.7, 0.4], [0.5, 2.3, 0.8, 0.35], [9, 2.4, 0.9, 0.4]] as const)
    disc(o + x, z, rx, rz, wet);
  // ---- warteg Ibu Sari ----
  box(o + WARTEG.x0, 0, WARTEG.z0, o + WARTEG.x1, 3.0, WARTEG.z0 + 0.2, cream);
  box(o + WARTEG.x0, 0, WARTEG.z0, o + WARTEG.x0 + 0.2, 2.8, 0, cream); box(o + WARTEG.x1 - 0.2, 0, WARTEG.z0, o + WARTEG.x1, 2.8, -0.9, cream);
  b.add(up(o + WARTEG.x0, o + WARTEG.x1, WARTEG.z0, 0, 0.01, 6, 4), col("#b8a898"));
  const seng = lam("seng", () => ({ color: "#9aa4ae", side: THREE.DoubleSide }));
  b.add(quad(V(o + WARTEG.x0 - 0.3, WARTEG.roofF, 0.9), V(o + WARTEG.x1 + 0.3, WARTEG.roofF, 0.9), V(o + WARTEG.x1 + 0.3, WARTEG.roofB, WARTEG.z0 - 0.2), V(o + WARTEG.x0 - 0.3, WARTEG.roofB, WARTEG.z0 - 0.2), 8, 4), seng);
  for (let k = 0; k < 13; k++) { const x = o + WARTEG.x0 - 0.3 + k * 0.5; b.add(quad(V(x, WARTEG.roofF + 0.02, 0.9), V(x + 0.05, WARTEG.roofF + 0.02, 0.9), V(x + 0.05, WARTEG.roofB + 0.02, WARTEG.z0 - 0.2), V(x, WARTEG.roofB + 0.02, WARTEG.z0 - 0.2), 1, 1), col("#7a848e")); }
  for (const x of [WARTEG.x0 + 0.1, WARTEG.x1 - 0.1]) box(o + x - 0.07, 0, 0.75, o + x + 0.07, WARTEG.roofF, 0.89, wood);
  box(o - 1.5, WARTEG.roofF - 0.55, 0.88, o + 1.5, WARTEG.roofF - 0.05, 0.94, col("#2f8a62"));                // papan nama
  box(o - 1.35, WARTEG.roofF - 0.47, 0.94, o + 1.35, WARTEG.roofF - 0.13, 0.96, col("#f0c43a"));
  // etalase: wooden base, glass box, steel trays
  box(o + ETALASE.x0, 0, ETALASE.z0, o + ETALASE.x1, 0.7, ETALASE.z1, col("#3d6a8a"));
  box(o + ETALASE.x0, 0.7, ETALASE.z0, o + ETALASE.x1, ETALASE.h, ETALASE.z1, lam("glassE", () => ({ color: "#d8eef6", transparent: true, opacity: 0.32, depthWrite: false })));
  box(o + ETALASE.x0 - 0.03, ETALASE.h, ETALASE.z0 - 0.03, o + ETALASE.x1 + 0.03, ETALASE.h + 0.04, ETALASE.z1 + 0.03, col("#c8ccd4"));
  for (let i = 0; i < 6; i++) { const x = o + ETALASE.x0 + 0.25 + i * 0.6; box(x, 0.72, ETALASE.z0 + 0.1, x + 0.45, 0.8, ETALASE.z1 - 0.1, steel);
    ball(x + 0.22, 0.82, (ETALASE.z0 + ETALASE.z1) / 2, 0.13, col(["#c86a2a", "#e8d070", "#5a8a3a", "#8a3a2a", "#e8a060", "#d8c8a0"][i]), 0.4); }
  box(o + KASIR.x - 0.3, 0, KASIR.z - 0.25, o + KASIR.x + 0.3, 0.9, KASIR.z + 0.25, wood); box(o + KASIR.x - 0.18, 0.9, KASIR.z - 0.12, o + KASIR.x + 0.18, 1.05, KASIR.z + 0.12, col("#3a3a40"));
  // back wall shelves, rice pot, calendar
  box(o - 2.6, 1.2, WARTEG.z0 + 0.2, o + 2.6, 1.25, WARTEG.z0 + 0.55, wood);
  cyl(o - 1.8, 0, WARTEG.z0 + 0.8, 0.35, 0.35, 0.6, col("#c8ccd4"), 16); cyl(o + 1.6, 0, WARTEG.z0 + 0.8, 0.3, 0.3, 0.7, col("#3d6a8a"), 12);
  for (let i = 0; i < 9; i++) box(o - 2.4 + i * 0.55, 1.25, WARTEG.z0 + 0.25, o - 2.1 + i * 0.55, 1.45 + hash(i) * 0.15, WARTEG.z0 + 0.5, col(["#d8392f", "#f0c43a", "#2f6fd0", "#2fa05a", "#f07a2a"][i % 5]));
  // customer bench + two small tables
  box(o + BENCH_W.x0, 0.42, BENCH_W.z - 0.2, o + BENCH_W.x1, 0.48, BENCH_W.z + 0.2, wood);
  for (const x of [BENCH_W.x0 + 0.15, BENCH_W.x1 - 0.15]) box(o + x - 0.04, 0, BENCH_W.z - 0.15, o + x + 0.04, 0.42, BENCH_W.z + 0.15, darkWood);
  for (const x of [-2.4, 2.4]) { box(o + x - 0.35, 0.7, 1.4, o + x + 0.35, 0.75, 2.0, wood); box(o + x - 0.04, 0, 1.66, o + x + 0.04, 0.7, 1.74, darkWood);
    box(o + x - 0.2, 0.42, 2.15, o + x + 0.2, 0.48, 2.45, wood); for (const dx of [-0.15, 0.15]) box(o + x + dx - 0.03, 0, 2.27, o + x + dx + 0.03, 0.42, 2.33, darkWood); } // meja + bangku kecil
  // gerobak kayu + kardus + karung beras
  box(o + GEROBAK.x0, 0.4, GEROBAK.z0, o + GEROBAK.x1, 0.95, GEROBAK.z1, col("#9a6a3e"));
  box(o + GEROBAK.x0 - 0.04, 0.95, GEROBAK.z0 - 0.04, o + GEROBAK.x1 + 0.04, 1.0, GEROBAK.z1 + 0.04, darkWood);
  for (const x of [GEROBAK.x0 + 0.25, GEROBAK.x1 - 0.25]) b.add(new THREE.TorusGeometry(0.24, 0.05, 8, 18), ink, matT(o + x, 0.26, GEROBAK.z1 + 0.06, 0));
  box(o + GEROBAK.x0 - 0.7, 0.72, GEROBAK.z0 + 0.35, o + GEROBAK.x0, 0.77, GEROBAK.z0 + 0.45, wood);
  box(o + GEROBAK.x0 + 0.1, 1.0, GEROBAK.z0 + 0.1, o + GEROBAK.x0 + 0.6, 1.3, GEROBAK.z0 + 0.6, col("#c8a06a"));
  for (const [x, z] of [[-4.0, 0.4], [-3.6, 0.9]]) ball(o + x, 0.32, z, 0.34, col("#e8dcc0"), 0.9);
  // lapak sayur Mbak Wati
  box(o + LAPAK.x0, 0.7, LAPAK.z0, o + LAPAK.x1, 0.78, LAPAK.z1, wood);
  for (const x of [LAPAK.x0 + 0.1, LAPAK.x1 - 0.1]) for (const z of [LAPAK.z0 + 0.1, LAPAK.z1 - 0.1]) box(o + x - 0.04, 0, z - 0.04, o + x + 0.04, 2.3, z + 0.04, darkWood);
  box(o + LAPAK.x0 - 0.2, 2.3, LAPAK.z0 - 0.2, o + LAPAK.x1 + 0.2, 2.36, LAPAK.z1 + 0.5, col("#d8592f"));
  for (let i = 0; i < 6; i++) { const x = o + LAPAK.x0 + 0.4 + i * 0.52; cyl(x, 0.78, -0.4, 0.2, 0.24, 0.2, col("#b8905a"), 10); ball(x, 1.0, -0.4, 0.17, col(["#2fa05a", "#d8392f", "#f07a2a", "#5a8a3a", "#8a4ac8", "#e8d070"][i]), 0.6); }
  for (const z of [-2.2, -1.6]) for (let i = 0; i < 3; i++) cyl(o + LAPAK.x0 + 0.6 + i * 1.1, 0, z, 0.3, 0.34, 0.45, col("#b8905a"), 10);
  cyl(o + 6.6, 1.5, -1.0, 0.01, 0.01, 0.8, ink, 4); cyl(o + 6.6, 1.3, -1.0, 0.18, 0.18, 0.2, steel, 12);
  // lorong kios: closed kiosks on both sides, a roof over the path
  for (let i = 0; i < 3; i++) {
    const x0 = LORONG.x0 + i * 3, x1 = x0 + 2.9, c = ["#3d6a8a", "#8a4a3a", "#4a7a5a", "#6a5a8a", "#8a7a3a"][i % 5];
    box(o + x0, 0, -6, o + x1, 2.9, LORONG.n - 0.12, col("#d8cfbc")); shutter(o + x0 + 0.15, o + x1 - 0.15, LORONG.n - 0.06, 2.4, c, 1);
    box(o + x0, 0, LORONG.s + 0.12, o + x1, 2.9, 2.6, col("#d8cfbc")); shutter(o + x0 + 0.15, o + x1 - 0.15, LORONG.s + 0.06, 2.4, ["#8a7a3a", "#3d6a8a", "#6a5a8a", "#8a4a3a", "#4a7a5a"][i % 5], -1);
  }
  b.add(up(o + LORONG.x0, o + LORONG.x1, -6, 2.6, 3.0, 10, 4), lam("seng2", () => ({ color: "#7a848e", side: THREE.DoubleSide })));
  box(o + LORONG.x0, 2.9, LORONG.n - 0.1, o + LORONG.x1, 3.0, LORONG.n + 0.1, darkWood); box(o + LORONG.x0, 2.9, LORONG.s - 0.1, o + LORONG.x1, 3.0, LORONG.s + 0.1, darkWood);
  for (const x of [-7.5, -10.5, -13.5]) cyl(o + x, 2.6, -1.0, 0.005, 0.005, 0.4, ink, 4);
  // pos satpam: blue booth, kentongan, wall clock
  box(o + POS.x0, 0, POS.z0, o + POS.x1, 2.5, POS.z0 + 0.15, col("#5a86b0")); box(o + POS.x0, 0, POS.z0, o + POS.x0 + 0.15, 2.5, POS.z1, col("#5a86b0"));
  box(o + POS.x0, 0, POS.z1 - 0.15, o + POS.x1, 2.5, POS.z1, col("#5a86b0")); box(o + POS.x0 - 0.2, 2.5, POS.z0 - 0.2, o + POS.x1 + 0.3, 2.62, POS.z1 + 0.2, col("#3d4466"));
  box(o + POS.x1 - 0.08, 1.0, POS.z0 + 0.15, o + POS.x1, 2.5, POS.z0 + 0.5, col("#5a86b0")); box(o + POS.x1 - 0.08, 1.0, POS.z1 - 0.5, o + POS.x1, 2.5, POS.z1 - 0.15, col("#5a86b0"));
  box(o + POS.x0 + 0.3, 0.75, POS.z0 + 0.3, o + POS.x0 + 1.2, 0.8, POS.z1 - 0.3, wood);
  cyl(o + POS.x1 + 0.15, 1.0, POS.z1 - 0.1, 0.07, 0.07, 0.6, col("#b8905a"), 8);
  // street lamps
  for (const x of [-8, 8, 16]) { cyl(o + x, 0, 2.7, 0.07, 0.06, 4.7, col("#5a5e68"), 8); box(o + x - 0.04, 4.6, 2.65, o + x + 0.04, 4.66, 3.1, col("#5a5e68")); }
  // gerbang pasar + bench
  for (const dx of [-3, 3]) box(o + GATE.x + dx - 0.25, 0, GATE.z - 0.25, o + GATE.x + dx + 0.25, 4.0, GATE.z + 0.25, col("#8a8e98"));
  box(o + GATE.x - 3.3, 4.0, GATE.z - 0.25, o + GATE.x + 3.3, 4.6, GATE.z + 0.25, col("#2f6fd0")); box(o + GATE.x - 2.9, 4.1, GATE.z + 0.25, o + GATE.x + 2.9, 4.5, GATE.z + 0.28, col("#f0c43a"));
  for (let x = -2.7; x < 0.2; x += 0.3) box(o + GATE.x + x - 0.025, 0, GATE.z - 0.03, o + GATE.x + x + 0.025, 2.4, GATE.z + 0.03, ink); // half-closed iron gate
  box(o + GATE.x - 2.75, 2.35, GATE.z - 0.04, o + GATE.x + 0.2, 2.45, GATE.z + 0.04, ink); box(o + GATE.x - 2.75, 1.0, GATE.z - 0.04, o + GATE.x + 0.2, 1.08, GATE.z + 0.04, ink);
  box(o + BENCH_G.x0, 0.42, BENCH_G.z - 0.22, o + BENCH_G.x1, 0.48, BENCH_G.z + 0.22, wood); box(o + BENCH_G.x0, 0.48, BENCH_G.z - 0.26, o + BENCH_G.x1, 0.9, BENCH_G.z - 0.2, wood);
  for (const x of [BENCH_G.x0 + 0.15, BENCH_G.x1 - 0.15]) box(o + x - 0.04, 0, BENCH_G.z - 0.18, o + x + 0.04, 0.42, BENCH_G.z + 0.18, darkWood);
  // parking area across the street, shuttered shops behind it
  for (let i = 0; i < 6; i++) motor(o - 2 + i * 1.3, 11.6, ["#2fa05a", "#d8392f", "#2f6fd0", "#3d4466", "#f0c43a", "#8a8e98"][i], Math.PI);
  for (let i = 0; i < 10; i++) { const x0 = -24 + i * 5; box(o + x0, 0, 16, o + x0 + 4.8, 3.2 + hash(i) * 0.8, 21, col(["#d8cfbc", "#c8d8c0", "#e0c8b8"][i % 3])); shutter(o + x0 + 0.4, o + x0 + 4.4, 15.95, 2.4, ["#3d6a8a", "#8a4a3a", "#4a7a5a"][i % 3], -1); }
  // rows of market roofs behind the warteg + trees
  const r = rng(5);
  for (let i = 0; i < 8; i++) house(b, o - 30 + i * 8, -10 - r() * 2, 0, 7, 6, 3.4 + r(), Math.floor(r() * 8), 0);
  for (let i = 0; i < 6; i++) tree(o - 40 + i * 16, -18 - (i % 2) * 3, 1.2, i);
  // emissive bulbs (the glow halos are fx cards in cast.ts)
  for (const [x, y, z] of LAMPS) ball(o + x, y, z, 0.09, glow("#fff2c0"));
  void hash;
  b.build(R);
  const pm = new THREE.MeshBasicMaterial({ map: poolTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55, fog: false });
  for (const [x, y, z] of LAMPS) { const r = Math.min(3.2, 1.2 + y * 0.55); const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), pm);
    m.rotation.x = -Math.PI / 2; m.position.set(o + x, 0.03, z + 0.3); m.renderOrder = 3; m.layers.set(3); R.add(m); NIGHT.push(m); }
};
