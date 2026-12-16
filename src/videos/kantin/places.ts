// The SD school of #28: the long one-storey building with its covered selasar on square pillars, KELAS 5 (open to the sky under a
// roof that casts no shadow, so the sun reaches the desks), the kantin Bu Sri at the east end (glass etalase of gorengan, tea jug,
// money tin, "KANTIN BU SRI" sign), and the schoolyard with the flagpole, a tree and a wooden bench, inside a low fence.
import * as THREE from "three";
import { Batch, boxGeo, V, lam, quad } from "./build";
import { roofHD, ctex } from "./paint";
import { CURB, BLD, SEL, PIL_Z, PILLARS_X, PIL_R, KELAS, KELAS_DOOR, KANTIN, ETA, BENCH, FLAG, TREE } from "./layout";

const col = (c: string) => lam("c" + c, () => ({ color: c }));
const hash = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const up = (x0: number, x1: number, z0: number, z1: number, y: number, u: number, v: number) => quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), u, v);
const matT = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
/** unused in this story (kept so world.ts / cast.ts compile) */
export const LAMPS: [number, number, number, number][] = [];
export const NIGHT: THREE.Object3D[] = [];
export const DUSK: THREE.Object3D[] = [];
export const HALTE_OLD: THREE.Group = new THREE.Group();
export const GATE: THREE.Group[] = [];
export const WET: THREE.Object3D[] = [];
export const POT_DRY: THREE.Object3D[] = [];
export const POT_GREEN: THREE.Object3D[] = [];
export const POT_SPROUT: THREE.Object3D[] = [];

const tiles = (key: string, a: string, b: string) => ctex(key, 512, 512, (g, r) => {
  g.fillStyle = "#9a948a"; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
    g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(x * 128 + 10, y * 128 + 10, 50 + r() * 30, 6); }
});
const earth = () => ctex("earth", 1024, 1024, (g, r) => {
  g.fillStyle = "#cdb48a"; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 2400; i++) { g.fillStyle = r() < 0.5 ? "rgba(150,120,80,0.25)" : "rgba(235,215,175,0.3)"; g.fillRect(r() * 1024, r() * 1024, 3 + r() * 7, 3 + r() * 7); }
  for (let i = 0; i < 40; i++) { g.fillStyle = "rgba(110,150,70,0.35)"; g.beginPath(); g.ellipse(r() * 1024, r() * 1024, 10 + r() * 30, 6 + r() * 12, r() * 3, 0, Math.PI * 2); g.fill(); }
});
const signTex = (txt: string, bg: string, fg: string, w = 512, h = 128, sub?: string) => ctex("sign" + txt + (sub ?? ""), w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.lineWidth = Math.max(8, h * 0.06); g.strokeStyle = "#241726"; g.strokeRect(5, 5, w - 10, h - 10);
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = fg;
  const fit = (t: string, size: number, y: number) => { g.font = `bold ${size}px 'DejaVu Sans', sans-serif`; const tw = g.measureText(t).width; if (tw > w * 0.88) g.font = `bold ${Math.floor(size * w * 0.88 / tw)}px 'DejaVu Sans', sans-serif`; g.fillText(t, w / 2, y); };
  if (sub) { fit(txt, Math.round(h * 0.42), h * 0.36); fit(sub, Math.round(h * 0.3), h * 0.74); } else fit(txt, Math.round(h * 0.5), h / 2 + 4);
});
/** chalkboard: a sum and the day's lesson, in chalk */
const boardTex = () => ctex("papanKelas", 1024, 384, (g) => {
  g.fillStyle = "#2f5a44"; g.fillRect(0, 0, 1024, 384);
  g.strokeStyle = "rgba(240,240,230,0.12)"; g.lineWidth = 40; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(80 + i * 160, 40); g.lineTo(140 + i * 160, 340); g.stroke(); }
  g.fillStyle = "#f4f1ea"; g.textAlign = "left"; g.textBaseline = "middle";
  g.font = "bold 64px 'DejaVu Sans', sans-serif"; g.fillText("MATEMATIKA", 60, 80);
  g.font = "bold 76px 'DejaVu Sans', sans-serif"; g.fillText("2.000 - 1.000 = 1.000", 60, 200);
  g.font = "bold 48px 'DejaVu Sans', sans-serif"; g.fillText("Senin, 16 Desember", 60, 310);
});

export const buildPlaces = (R: THREE.Group) => {
  const b = new Batch(), roofB = new Batch();
  const cream = col("#f2e4c2"), green = col("#4f9a68"), dgreen = col("#2f6a48"), white = col("#f6f3ea"), wood = col("#9a6a3e"), darkWood = col("#5a3a26");
  const glass = lam("kaca", () => ({ color: "#bfe0e8", transparent: true, opacity: 0.35, depthWrite: false }));
  const pane = col("#4e7f9a"), steel = col("#8a9098");
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material, B = b) => B.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1)), m);
  const cyl = (x: number, y: number, z: number, r0: number, r1: number, h: number, m: THREE.Material, seg = 12, B = b) =>
    B.add(new THREE.CylinderGeometry(r1, r0, h, seg), m, matT(x, y + h / 2, z));
  const ball = (x: number, y: number, z: number, r: number, m: THREE.Material, sy = 1, B = b) =>
    B.add(new THREE.SphereGeometry(r, 14, 10), m, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z));
  const plane = (key: string, tex: () => THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lam(key, () => ({ map: tex() }))); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; R.add(m); return m; };
  const H = BLD.h;

  // ---- ground: grass all round, the packed-earth schoolyard, the tiled selasar ----
  b.add(up(-260, 260, -260, 260, -0.01, 60, 60), col("#7aa85a"));
  const em = lam("earth", () => ({ map: earth() })); em.map!.wrapS = em.map!.wrapT = THREE.RepeatWrapping;
  b.add(up(-21.5, 17.5, SEL, 15.6, 0.004, 8, 3), em);
  const tl = lam("tegel", () => ({ map: tiles("tegel", "#d8cdb8", "#c8bca6") })); tl.map!.wrapS = tl.map!.wrapT = THREE.RepeatWrapping;
  box(BLD.x0, 0, 0, BLD.x1, CURB - 0.002, SEL + 0.15, col("#a89c88")); b.add(up(BLD.x0, BLD.x1, 0, SEL + 0.15, CURB, 34, 3), tl);
  box(BLD.x0, 0, SEL + 0.12, BLD.x1, CURB + 0.004, SEL + 0.18, dgreen);   // edge of the selasar

  // ---- the long building: solid blocks with windows; the classroom and the kantin are open boxes ----
  const windows = (x0: number, x1: number, zf: number, step = 1.9) => {   // windows on a south face at z = zf
    for (let x = x0 + 0.5; x + 1.2 < x1 - 0.3; x += step) {
      box(x, 1.0, zf, x + 1.2, 2.3, zf + 0.03, pane);
      box(x - 0.06, 0.94, zf, x + 1.26, 1.0, zf + 0.06, white); box(x - 0.06, 2.3, zf, x + 1.26, 2.36, zf + 0.06, white);
      box(x - 0.06, 1.0, zf, x, 2.3, zf + 0.06, white); box(x + 1.2, 1.0, zf, x + 1.26, 2.3, zf + 0.06, white); box(x + 0.57, 1.0, zf, x + 0.63, 2.3, zf + 0.06, white);
    }
  };
  const block = (x0: number, x1: number, door?: [number, number, string]) => {
    box(x0, 0, BLD.back, x1, H, 0, cream);
    box(x0, 0, -0.002, x1, 0.9, 0.012, green);   // green skirting
    if (door) { const [d0, d1, lbl] = door;
      box(d0, 0, 0, d1, 2.15, 0.04, darkWood); box(d0 - 0.08, 2.15, 0, d1 + 0.08, 2.23, 0.06, white);
      windows(x0, d0 - 0.1, 0); windows(d1 + 0.1, x1, 0);
      plane("plak" + lbl, () => signTex(lbl, "#2f6a48", "#fffaf0", 512, 128), 1.3, 0.32, (d0 + d1) / 2, 2.55, 0.05);
    } else windows(x0, x1, 0);
  };
  block(BLD.x0, KELAS.x0 - 0.12, [-16.2, -15.3, "KELAS 4"]);
  block(KELAS.x1 + 0.12, KANTIN.x0, [0.2, 1.1, "RUANG GURU"]);
  block(KANTIN.x1, BLD.x1, [12.6, 13.4, "UKS"]);
  // ---- KELAS 5 ----
  {
    const K = KELAS, t = 0.12;
    b.add(up(K.x0, K.x1, K.z0, K.z1, 0.012, 10, 8), lam("tegelK", () => ({ map: tiles("tegelK", "#e2d8c4", "#d2c6ae") })));
    box(K.x0 - t, 0, K.z0 - t, K.x0, H, K.z1 + 0.15, cream); box(K.x1, 0, K.z0 - t, K.x1 + t, H, K.z1 + 0.15, cream);   // west, east
    box(K.x0 - t, 0, K.z0 - t, K.x1 + t, H, K.z0, cream);                                                                  // back (north)
    for (let x = K.x0 + 0.8; x + 1.4 < K.x1 - 0.5; x += 2.2) box(x, 1.1, K.z0 + 0.001, x + 1.4, 2.4, K.z0 + 0.03, pane);   // back windows (inside)
    // front wall with three window openings and the door gap
    const WIN: [number, number][] = [[-12.3, -11.0], [-10.2, -8.9], [-8.1, -6.8]];
    const zf0 = K.z1, zf1 = 0;
    box(K.x0 - t, 0, zf0, K.x1 + t, 1.0, zf1, cream); box(K.x0 - t, 2.3, zf0, K.x1 + t, H, zf1, cream);
    let x = K.x0 - t;
    for (const [a, c] of [...WIN, KELAS_DOOR]) { box(x, 1.0, zf0, a, 2.3, zf1, cream); x = c; }
    box(x, 1.0, zf0, K.x1 + t, 2.3, zf1, cream);
    box(KELAS_DOOR[0], 0, zf0, KELAS_DOOR[1], 1.0, zf1 + 0.001, col("#ece0c6"));   // fill under the door gap's sill line (door is open: no sill)
    box(K.x0 - t, 0, -0.002, K.x1 + t, 0.9, 0.012, green);
    for (const [a, c] of WIN) { box(a, 1.0, zf0 - 0.01, c, 1.06, zf1 + 0.06, white); box(a, 2.24, zf0 - 0.01, c, 2.3, zf1 + 0.06, white);
      for (const xx of [a, (a + c) / 2 - 0.03, c - 0.06]) box(xx, 1.0, zf1 - 0.04, xx + 0.06, 2.3, zf1 + 0.02, white); }
    // the door: open, swung inward against the wall
    box(KELAS_DOOR[1] - 0.05, 0, zf0 - 0.85, KELAS_DOOR[1], 2.1, zf0, darkWood);
    box(KELAS_DOOR[0] - 0.08, 2.1, zf0, KELAS_DOOR[1] + 0.08, 2.18, zf1 + 0.06, white);
    plane("plakK5", () => signTex("KELAS 5", "#2f6a48", "#fffaf0", 512, 128), 1.2, 0.3, (KELAS_DOOR[0] + KELAS_DOOR[1]) / 2, 2.55, 0.05);
    // inside: chalkboard on the west wall, Garuda poster and a clock above it, the teacher's desk, four rows of desks facing west
    box(K.x0, 0.9, -5.6, K.x0 + 0.05, 2.25, -2.1, col("#6a4a2e"));
    plane("papan", boardTex, 3.35, 1.25, K.x0 + 0.056, 1.575, -3.85, Math.PI / 2);
    plane("garuda", () => signTex("PANCASILA", "#c8392f", "#f2d46a", 256, 256), 0.55, 0.55, K.x0 + 0.02, 2.75, -3.85, Math.PI / 2);
    cyl(K.x0 + 0.04, 2.6, -1.4, 0.2, 0.2, 0.04, white, 20); 
    box(K.x0 + 0.9, 0, -4.6, K.x0 + 1.6, 0.75, -3.0, wood); box(K.x0 + 0.85, 0.75, -4.65, K.x0 + 1.65, 0.8, -2.95, darkWood);
    for (const dx of [0, 1, 2, 3]) for (const dz of [0, 1, 2]) {
      const cx = -10.0 + dx * 1.6, cz = -6.0 + dz * 2.05;
      box(cx - 0.28, 0.66, cz - 0.6, cx + 0.28, 0.72, cz + 0.6, wood);                    // desk top
      box(cx - 0.26, 0.2, cz - 0.58, cx + 0.26, 0.66, cz - 0.54, darkWood); box(cx - 0.26, 0.2, cz + 0.54, cx + 0.26, 0.66, cz + 0.58, darkWood);
      box(cx - 0.26, 0.3, cz - 0.56, cx - 0.22, 0.66, cz + 0.56, darkWood);                 // front panel (west)
      box(cx + 0.42, 0.42, cz - 0.6, cx + 0.72, 0.46, cz + 0.6, wood);                     // bench east of the desk
      for (const dzz of [-0.5, 0.5]) for (const dxx of [0.45, 0.69]) box(cx + dxx - 0.02, 0, cz + dzz - 0.02, cx + dxx + 0.02, 0.42, cz + dzz + 0.02, darkWood);
      for (const dzz of [-0.55, 0.55]) for (const dxx of [-0.24, 0.24]) box(cx + dxx - 0.02, 0, cz + dzz - 0.02, cx + dxx + 0.02, 0.66, cz + dzz + 0.02, darkWood);
      if (hash(dx * 3 + dz) > 0.45) box(cx - 0.12, 0.72, cz - 0.3 + hash(dx, dz) * 0.4, cx + 0.12, 0.74, cz - 0.1 + hash(dx, dz) * 0.4, col(["#e8452f", "#2f8adf", "#f0c43a"][(dx + dz) % 3]));   // books
    }
  }
  // ---- the kantin ----
  {
    const K = KANTIN;
    box(K.x0, 0, BLD.back, K.x1, H, K.z0, cream);                                    // dapur behind (solid)
    box(K.x0, 0, K.z0, K.x0 + 0.15, H, 0, cream); box(K.x1 - 0.15, 0, K.z0, K.x1, H, 0, cream);   // side walls
    box(K.x0, 2.2, -0.2, K.x1, H, 0, cream);                                          // lintel over the open front
    box(K.x0, 2.12, -0.02, K.x1, 2.2, 0.04, dgreen);
    b.add(up(K.x0, K.x1, K.z0, 0, 0.012, 6, 4), lam("tegelKt", () => ({ map: tiles("tegelKt", "#e8e2d6", "#bcd8c8") })));
    box(K.x0 + 0.15, 0, K.z0 + 0.001, K.x1 - 0.15, 1.2, K.z0 + 0.02, col("#bcd8c8"));   // tiled lower back wall
    plane("signKantin", () => signTex("KANTIN BU SRI", "#f6c63a", "#c8392f", 1024, 192), 1.9, 0.36, 8.6, 2.5, 0.03);
    // back shelves: jars of kerupuk, sachet strips, a wall calendar
    box(K.x0 + 0.4, 1.45, K.z0, K.x1 - 0.4, 1.5, K.z0 + 0.4, wood); box(K.x0 + 0.4, 0.75, K.z0, K.x1 - 0.4, 0.8, K.z0 + 0.4, wood);
    for (let k = 0; k < 8; k++) { const x = K.x0 + 0.7 + k * 0.62; cyl(x, 1.5, K.z0 + 0.2, 0.15, 0.15, 0.36, glass, 14); cyl(x, 1.5, K.z0 + 0.2, 0.13, 0.13, 0.28, col(["#f2d48a", "#e89a4a", "#f4f1ea", "#d8603a"][k % 4]), 12);
      cyl(x, 1.86, K.z0 + 0.2, 0.16, 0.16, 0.05, col("#c8392f"), 14); }
    for (let k = 0; k < 6; k++) cyl(K.x0 + 0.8 + k * 0.8, 0.8, K.z0 + 0.2, 0.18, 0.18, 0.4, col(["#3a8adf", "#e8452f", "#2fa05a"][k % 3]), 10);   // drinks crates
    for (let k = 0; k < 5; k++) for (let j = 0; j < 4; j++) box(K.x0 + 0.9 + k * 1.0, 2.25 - j * 0.16, K.z0 + 0.05, K.x0 + 1.12 + k * 1.0, 2.38 - j * 0.16, K.z0 + 0.08, col(["#f0c43a", "#e8452f", "#2f8adf", "#7ac84a", "#f08a2a"][(k + j) % 5]));
    // the kompor with a wajan on the east side, a tea table with the big jug and plastic cups on the west side
    box(K.x1 - 1.3, 0, K.z0 + 0.6, K.x1 - 0.25, 0.85, K.z0 + 1.4, col("#8a8e96"));
    cyl(K.x1 - 0.78, 0.85, K.z0 + 1.0, 0.36, 0.26, 0.14, col("#2a2a30"), 18);
    box(K.x0 + 0.2, 0, -2.2, K.x0 + 0.95, 0.8, -1.0, wood);
    cyl(K.x0 + 0.58, 0.8, -1.85, 0.17, 0.17, 0.5, glass, 16); cyl(K.x0 + 0.58, 0.8, -1.85, 0.155, 0.155, 0.38, col("#a85a1e"), 16);   // teh manis jug
    cyl(K.x0 + 0.58, 1.3, -1.85, 0.08, 0.08, 0.06, col("#c8392f"), 12);
    for (let k = 0; k < 3; k++) cyl(K.x0 + 0.5, 0.8 + k * 0.03, -1.3, 0.05, 0.065, 0.12, glass, 10);
    // the etalase: wooden base, glass case, trays of gorengan inside, the price card and the money tin on top
    const E = ETA;
    box(E.x0, 0, E.z0, E.x1, 0.6, E.z1, col("#3f7fb0")); box(E.x0 - 0.02, 0.6, E.z0 - 0.02, E.x1 + 0.02, 0.63, E.z1 + 0.02, white);
    b.add(boxGeo(V(E.x0, 0.63, E.z0), V(E.x1, E.h, E.z1)), glass);
    for (const x of [E.x0, E.x1 - 0.03]) box(x, 0.63, E.z0, x + 0.03, E.h, E.z1, steel);
    box(E.x0, E.h, E.z0, E.x1, E.h + 0.025, E.z1, steel);
    const goreng: [THREE.Material, number][] = [[col("#c87a2a"), 0], [col("#e0a23a"), 1], [col("#b8682a"), 2], [col("#d8962e"), 3]];
    for (let s = 0; s < 4; s++) { const x0 = E.x0 + 0.15 + s * 1.12; box(x0, 0.64, E.z0 + 0.08, x0 + 0.95, 0.66, E.z1 - 0.08, col("#e8e4da"));
      for (let k = 0; k < 9; k++) { const x = x0 + 0.12 + (k % 5) * 0.18, z = E.z0 + 0.2 + Math.floor(k / 5) * 0.25, [m, kind] = goreng[s];
        if (kind === 0) box(x - 0.07, 0.66, z - 0.05, x + 0.07, 0.69, z + 0.05, m);                          // tempe
        else if (kind === 1) ball(x, 0.69, z, 0.07, m, 0.5);                                                 // bakwan
        else if (kind === 2) B2(x, z, m);                                                                    // pisang goreng
        else b.add(new THREE.ConeGeometry(0.07, 0.08, 3), m, matT(x, 0.7, z, k)); } }                         // tahu isi
    function B2(x: number, z: number, m: THREE.Material) { b.add(new THREE.CapsuleGeometry(0.035, 0.12, 4, 8), m, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x, 0.69, z)); }
    plane("hargaGoreng", () => signTex("GORENGAN", "#fffaf0", "#c8392f", 512, 256, "Rp1.000"), 0.62, 0.31, E.x0 + 0.55, E.h + 0.2, E.z1 - 0.12);
    box(E.x0 + 0.5, E.h + 0.02, E.z1 - 0.16, E.x0 + 0.6, E.h + 0.06, E.z1 - 0.1, wood);
    cyl(E.x1 - 0.45, E.h + 0.025, E.z0 + 0.3, 0.14, 0.14, 0.16, col("#c8392f"), 18);            // kaleng uang
    cyl(E.x1 - 0.45, E.h + 0.185, E.z0 + 0.3, 0.145, 0.145, 0.02, col("#f2d46a"), 18);
    box(E.x0 + 1.4, E.h + 0.025, E.z0 + 0.15, E.x0 + 1.8, E.h + 0.06, E.z0 + 0.45, col("#e8e4da"));   // a plate of tissue paper
  }
  // ---- selasar: square pillars, the plafon and the lean-to roof (no shadow) ----
  for (const x of PILLARS_X) { const r = PIL_R;
    box(x - r, 0, PIL_Z - r, x + r, 2.95, PIL_Z + r, white); box(x - r - 0.01, 0, PIL_Z - r - 0.01, x + r + 0.01, 0.7, PIL_Z + r + 0.01, green); }
  box(BLD.x0, 2.9, 0, BLD.x1, 2.95, SEL + 0.3, white, roofB);                                   // plafon
  box(BLD.x0, 2.95, SEL + 0.22, BLD.x1, 3.18, SEL + 0.32, dgreen);                              // listplank
  const rm = lam("roofSel", () => ({ map: roofHD("#b8553a"), side: THREE.DoubleSide }));
  roofB.add(quad(V(BLD.x0, 3.0, SEL + 0.34), V(BLD.x1, 3.0, SEL + 0.34), V(BLD.x1, H + 0.05, -0.05), V(BLD.x0, H + 0.05, -0.05), 12, 1), rm);
  // main roof: gable along the building, ridge over its middle
  { const zm = BLD.back / 2, rmb = lam("roofB", () => ({ map: roofHD("#a8452e"), side: THREE.DoubleSide }));
    roofB.add(quad(V(BLD.x0 - 0.3, H, 0.25), V(BLD.x1 + 0.3, H, 0.25), V(BLD.x1 + 0.3, H + 1.7, zm), V(BLD.x0 - 0.3, H + 1.7, zm), 14, 2), rmb);
    roofB.add(quad(V(BLD.x1 + 0.3, H, BLD.back - 0.3), V(BLD.x0 - 0.3, H, BLD.back - 0.3), V(BLD.x0 - 0.3, H + 1.7, zm), V(BLD.x1 + 0.3, H + 1.7, zm), 14, 2), rmb);
    for (const x of [BLD.x0, BLD.x1]) { const gg = new THREE.BufferGeometry().setFromPoints([V(x, H, 0), V(x, H, BLD.back), V(x, H + 1.65, zm)]); gg.computeVertexNormals();
      gg.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); b.add(gg, lam("gable", () => ({ color: "#f2e4c2", side: THREE.DoubleSide }))); }
  }
  // flower pots along the selasar edge, a trash bin and a wastafel near the kantin
  for (const x of [-18, -14.2, -10.6, -7, -3.4, -0.2, 3.6, 13.0]) { cyl(x, 0, SEL + 0.45, 0.2, 0.25, 0.4, col("#b8553a"), 12); ball(x, 0.62, SEL + 0.45, 0.3, col("#3f9a4a"), 0.8); ball(x + 0.12, 0.75, SEL + 0.5, 0.08, col("#f05a8a")); }
  cyl(3.9, 0, 0.45, 0.22, 0.25, 0.7, col("#2f8adf"), 12); cyl(3.9, 0.7, 0.45, 0.26, 0.26, 0.05, col("#1f5a9a"), 12);
  box(4.4, 0, 0.1, 5.0, 0.85, 0.5, col("#d8dce2")); box(4.45, 0.85, 0.12, 4.95, 0.9, 0.48, steel);
  // ---- the schoolyard: flagpole on its base, a tree with a ring bench, the wooden bench, the fence and gate ----
  { const [fx, fz] = FLAG;
    box(fx - 0.8, 0, fz - 0.8, fx + 0.8, 0.25, fz + 0.8, col("#d8d2c4")); box(fx - 0.5, 0.25, fz - 0.5, fx + 0.5, 0.45, fz + 0.5, col("#d8d2c4"));
    cyl(fx, 0.45, fz, 0.06, 0.04, 7.0, steel, 10); ball(fx, 7.48, fz, 0.08, col("#f2d46a"));
    box(fx + 0.05, 6.6, fz - 0.01, fx + 1.25, 6.95, fz + 0.01, col("#d8392f")); box(fx + 0.05, 6.25, fz - 0.01, fx + 1.25, 6.6, fz + 0.01, white); }
  { const [tx, tz] = TREE; cyl(tx, 0, tz, 0.3, 0.22, 2.6, col("#6a4a2e"), 10);
    ball(tx, 3.7, tz, 1.9, col("#2f7a3a"), 0.8); ball(tx - 1.1, 3.2, tz + 0.5, 1.2, col("#3a8a44"), 0.8); ball(tx + 0.9, 3.4, tz - 0.6, 1.3, col("#3a8a44"), 0.8); }
  { const B = BENCH, x0 = B.x - B.w / 2, x1 = B.x + B.w / 2;
    box(x0, 0.42, B.z - 0.2, x1, 0.47, B.z + 0.2, wood);
    for (const x of [x0 + 0.12, x1 - 0.16]) for (const dz of [-0.16, 0.12]) box(x, 0, B.z + dz, x + 0.04, 0.42, B.z + dz + 0.04, darkWood); }
  const fenceZ = 15.6;
  for (const [a, c] of [[-21.5, -1.6], [1.6, 17.5]] as const) { box(a, 0, fenceZ - 0.1, c, 0.8, fenceZ + 0.1, cream); box(a, 0, fenceZ - 0.12, c, 0.3, fenceZ + 0.12, green);
    for (let x = a + 0.15; x < c; x += 0.22) box(x - 0.02, 0.8, fenceZ - 0.02, x + 0.02, 1.6, fenceZ + 0.02, dgreen);
    box(a, 1.55, fenceZ - 0.03, c, 1.6, fenceZ + 0.03, dgreen); }
  for (const x of [-1.6, 1.6]) box(x - 0.25, 0, fenceZ - 0.25, x + 0.25, 2.2, fenceZ + 0.25, cream);
  { const m = plane("sdSign", () => signTex("SD NEGERI 5 SUKAMAJU", "#2f6a48", "#fffaf0", 1024, 160), 3.4, 0.5, 0, 2.5, fenceZ + 0.05, Math.PI); m.castShadow = false; box(-1.75, 2.2, fenceZ - 0.05, 1.75, 2.75, fenceZ + 0.03, dgreen); }
  for (const [x0, z0, z1] of [[-21.5, SEL + 0.2, fenceZ], [17.5, SEL + 0.2, fenceZ]] as const) { box(x0 - 0.1, 0, z0, x0 + 0.1, 0.8, z1, cream);
    for (let z = z0 + 0.15; z < z1; z += 0.22) box(x0 - 0.02, 0.8, z - 0.02, x0 + 0.02, 1.6, z + 0.02, dgreen); }
  // houses and trees beyond the fence (for the aerial shots)
  const pastel = ["#f2c6c0", "#c8e2c8", "#c6d8f0", "#f4e2a8", "#e2cdeb", "#f6d2a8"];
  for (let i = 0; i < 12; i++) { const x = -26 + i * 4.6, z = 21 + hash(i, 2) * 2, h = 2.7 + hash(i) * 0.4;
    box(x, 0, z, x + 3.8, h, z + 4, col(pastel[i % 6]));
    const rr = lam("roofH" + (i % 3), () => ({ map: roofHD(["#b8553a", "#a8452e", "#8a4a3a"][i % 3]), side: THREE.DoubleSide }));
    b.add(quad(V(x - 0.2, h, z - 0.3), V(x + 4.0, h, z - 0.3), V(x + 4.0, h + 1.1, z + 2), V(x - 0.2, h + 1.1, z + 2), 3, 1), rr);
    b.add(quad(V(x + 4.0, h, z + 4.3), V(x - 0.2, h, z + 4.3), V(x - 0.2, h + 1.1, z + 2), V(x + 4.0, h + 1.1, z + 2), 3, 1), rr); }
  for (const [x, z] of [[-24, -12], [-14, -13], [-4, -12], [6, -13], [16, -12], [24, -6], [24, 6], [-28, 4], [-27, 12], [22, 13], [-10, 18.5], [8, 18.5]] as const) { cyl(x, 0, z, 0.3, 0.22, 2.5, col("#6a4a2e"), 8); ball(x, 3.7, z, 2.0, col("#2a7a3a"), 0.85); }
  void up; void glass;
  b.build(R);
  roofB.build(R, false);   // roofs and plafon cast no shadow: the sun reaches the classroom desks, the kantin and the selasar
};
