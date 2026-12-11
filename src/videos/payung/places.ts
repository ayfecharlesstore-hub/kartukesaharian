// The two places of the short, 600 m apart on x: halte depan sekolah (0) and gang becek + rumah Nek Sumi (600).
import * as THREE from "three";
import { Batch, boxGeo, V, lam, quad, house } from "./build";
import { grassHD, cobbleHD, roofHD, rng } from "./paint";
import { PLACE } from "./story";
import { HALTE, BENCH, WARUNG, GEROBAK, OJEK, SCHOOL, GANG, YARD, TERAS, RACK, GORENGAN, WALLS_GANG } from "./layout";

const col = (c: string) => lam("c" + c, () => ({ color: c }));
const hash = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const up = (x0: number, x1: number, z0: number, z1: number, y: number, u: number, v: number) => quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), u, v);
const matT = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
export const UMB = ["#2f6fd0", "#f0b429", "#2fa05a", "#d8392f", "#8a4ac8", "#f07a2a", "#2aa8b8", "#d86aa0", "#3d4466", "#e8e2d0"];

export const buildPlaces = (R: THREE.Group) => {
  const b = new Batch();
  const grass = lam("grassHD", () => ({ map: grassHD() }));
  const cobble = lam("cobbleHD", () => ({ map: cobbleHD() }));
  const asphalt = col("#55585f"), mud = col("#8a6c4e"), puddle = col("#59677c"), white = col("#f2efe6"), cream = col("#efe3c8");
  const green = col("#2f8a62"), darkGreen = col("#1f6a4a"), wood = col("#8a5a3a"), darkWood = col("#5a3a26"), ink = col("#2b2b30");
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material) => b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1)), m);
  const cyl = (x: number, y: number, z: number, r0: number, r1: number, h: number, m: THREE.Material, seg = 12) =>
    b.add(new THREE.CylinderGeometry(r1, r0, h, seg), m, matT(x, y + h / 2, z));
  const ball = (x: number, y: number, z: number, r: number, m: THREE.Material, sy = 1) =>
    b.add(new THREE.SphereGeometry(r, 16, 12), m, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z));
  const disc = (x: number, z: number, rx: number, rz: number, m: THREE.Material, y = 0.012) =>
    b.add(new THREE.CircleGeometry(1, 24), m, new THREE.Matrix4().makeRotationX(-Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(rx, 1, rz)).setPosition(x, y, z));
  const ground = (o: number, m: THREE.Material = grass, ext = 260) => b.add(up(o - ext, o + ext, -ext, ext, -0.01, ext / 4, ext / 4), m);
  const tree = (x: number, z: number, s = 1, i = 0) => {
    cyl(x, 0, z, 0.28 * s, 0.2 * s, 2.4 * s, wood, 8);
    ball(x, 3.5 * s, z, 2.1 * s, i % 2 ? green : darkGreen, 0.85);
    ball(x + 1.1 * s, 3.0 * s, z + 0.6 * s, 1.4 * s, i % 2 ? darkGreen : green, 0.85);
  };
  const palm = (x: number, z: number, s = 1, i = 0) => {
    cyl(x, 0, z, 0.3 * s, 0.18 * s, 6.2 * s, col("#9a7a52"), 8);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + i;
      b.add(new THREE.BoxGeometry(0.4 * s, 0.07 * s, 3.2 * s).translate(0, 0, 1.6 * s), k % 2 ? green : darkGreen,
        new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationX(0.45)).setPosition(x, 6.2 * s, z));
    }
  };
  const pot = (x: number, z: number, i: number) => { cyl(x, 0, z, 0.2, 0.26, 0.4, col("#b8503a"), 10); ball(x, 0.65, z, 0.34, i % 2 ? green : darkGreen, 0.9); };
  /** a closed umbrella hanging by its hook from a rail at height y: patched canopy pointing down */
  const hung = (x: number, y: number, z: number, c: string, i: number) => {
    const L = 0.6, rot = new THREE.Matrix4().makeRotationZ(Math.PI + (hash(i, 3) - 0.5) * 0.12);
    b.add(new THREE.ConeGeometry(0.085, L, 10), col(c), rot.clone().setPosition(x, y - 0.16 - L / 2, z));
    cyl(x, y - 0.17, z, 0.012, 0.012, 0.17, ink, 6);
    b.add(new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI), ink, matT(x + 0.045, y - 0.02, z, 0));
    if (hash(i, 7) > 0.25) { // ditambal: one or two patches of another colour
      const pc = UMB[(i * 3 + 4) % UMB.length], py = y - 0.3 - hash(i, 9) * 0.22;
      box(x - 0.045, py, z + 0.035, x + 0.04, py + 0.09, z + 0.075, col(pc));
      if (hash(i, 11) > 0.6) box(x - 0.03, py - 0.17, z + 0.03, x + 0.03, py - 0.1, z + 0.06, col("#e8e2d0"));
    }
  };
  const motor = (x: number, z: number, c: string) => {
    for (const dz of [-0.6, 0.6]) b.add(new THREE.TorusGeometry(0.3, 0.07, 8, 20), ink, matT(x, 0.34, z + dz, Math.PI / 2));
    box(x - 0.16, 0.36, z - 0.45, x + 0.16, 0.72, z + 0.45, col(c)); box(x - 0.17, 0.72, z - 0.2, x + 0.17, 0.82, z + 0.45, ink);
    box(x - 0.04, 0.72, z - 0.62, x + 0.04, 1.08, z - 0.52, ink); box(x - 0.36, 1.04, z - 0.6, x + 0.36, 1.08, z - 0.54, ink);
  };

  // ================= HALTE =================
  { const o = PLACE.halte;
    ground(o);
    b.add(up(o - 60, o + 60, -6.3, 1.4, 0.0, 30, 4), cobble);                       // trotoar
    box(o - 60, 0, 1.3, o + 60, 0.12, 1.45, col("#d8d2c4"));                         // kerb
    b.add(up(o - 160, o + 160, 1.45, 10.5, 0.005, 40, 2), asphalt);                  // jalan
    for (let x = -60; x < 60; x += 4) box(o + x, 0.006, 5.85, o + x + 2, 0.012, 6.05, white);
    for (const [x, z, rx, rz] of [[-11, 3.2, 1.4, 0.6], [7, 4.4, 1.1, 0.5], [-2, 8.6, 1.6, 0.6], [14, 2.6, 0.9, 0.4], [-4.5, -3.6, 0.8, 0.4], [10.5, -4.2, 0.7, 0.35]] as const)
      disc(o + x, z, rx, rz, puddle);
    // halte: posts, back panel, roof, bench
    for (const x of [HALTE.x0 + 0.1, HALTE.x1 - 0.1]) for (const z of [HALTE.z0 + 0.1, HALTE.z1 - 0.15]) box(o + x - 0.06, 0, z - 0.06, o + x + 0.06, HALTE.roofY, z + 0.06, col("#3d4466"));
    box(o + HALTE.x0, 0.15, HALTE.z0 + 0.05, o + HALTE.x1, 2.3, HALTE.z0 + 0.12, lam("glass", () => ({ color: "#cfe6f2", transparent: true, opacity: 0.28, depthWrite: false })));
    box(o + HALTE.x0, 2.2, HALTE.z0 + 0.04, o + HALTE.x1, 2.3, HALTE.z0 + 0.13, col("#3d4466"));
    box(o + HALTE.x0, 0.0, HALTE.z0 + 0.04, o + HALTE.x1, 0.15, HALTE.z0 + 0.13, col("#3d4466"));
    box(o + HALTE.x0 - 0.25, HALTE.roofY, HALTE.z0 - 0.15, o + HALTE.x1 + 0.25, HALTE.roofY + 0.16, HALTE.z1 + 0.25, col("#d8592f"));
    box(o - 1.1, HALTE.roofY + 0.16, HALTE.z1 + 0.1, o + 1.1, HALTE.roofY + 0.62, HALTE.z1 + 0.18, col("#f0c43a"));   // papan halte
    box(o - 0.95, HALTE.roofY + 0.24, HALTE.z1 + 0.18, o + 0.95, HALTE.roofY + 0.54, HALTE.z1 + 0.2, col("#2f6fd0"));
    box(o + BENCH.x0, BENCH.seat - 0.05, BENCH.z - 0.2, o + BENCH.x1, BENCH.seat, BENCH.z + 0.2, col("#c8803a"));
    box(o + BENCH.x0, BENCH.seat, BENCH.z - 0.24, o + BENCH.x1, BENCH.seat + 0.42, BENCH.z - 0.18, col("#c8803a"));
    for (const x of [BENCH.x0 + 0.2, 0, BENCH.x1 - 0.2]) box(o + x - 0.04, 0, BENCH.z - 0.15, o + x + 0.04, BENCH.seat - 0.05, BENCH.z + 0.15, col("#3d4466"));
    // sekolah: pagar, gerbang, gedung dua lantai, tiang bendera
    b.add(up(o - 30, o + 30, -24, SCHOOL.fenceZ, 0.0, 10, 6), col("#c9b48e"));
    for (const [x0, x1] of [[-30, SCHOOL.gate0], [SCHOOL.gate1, 30]]) {
      box(o + x0, 0.5, SCHOOL.fenceZ - 0.04, o + x1, 0.6, SCHOOL.fenceZ + 0.04, col("#2f8a62")); box(o + x0, 1.3, SCHOOL.fenceZ - 0.04, o + x1, 1.4, SCHOOL.fenceZ + 0.04, col("#2f8a62"));
      for (let x = x0; x <= x1; x += 0.35) box(o + x - 0.025, 0, SCHOOL.fenceZ - 0.025, o + x + 0.025, 1.5, SCHOOL.fenceZ + 0.025, col("#2f8a62"));
    }
    for (const x of [SCHOOL.gate0 - 0.25, SCHOOL.gate1 + 0.25]) box(o + x - 0.25, 0, SCHOOL.fenceZ - 0.25, o + x + 0.25, 2.0, SCHOOL.fenceZ + 0.25, cream);
    box(o - 22, 0, -26, o + 18, 7.2, -16, cream);
    box(o - 22.4, 7.2, -26.4, o + 18.4, 7.6, -15.4, col("#c0462e"));
    box(o - 22.2, 3.5, -16.0, o + 18.2, 3.7, -15.2, col("#d8d0bc"));                // selasar lantai 2
    for (let x = -20; x < 17; x += 3.2) for (const y of [1.2, 4.6]) box(o + x, y, -16.02, o + x + 1.6, y + 1.4, -15.95, col("#3a6a8a"));
    for (let x = -18.4; x < 17; x += 6.4) box(o + x, 0, -16.02, o + x + 1.1, 2.3, -15.95, darkWood);
    cyl(o - 4.5, 0, -11, 0.06, 0.05, 7, col("#d8d8dc"), 8);
    box(o - 4.44, 6.0, -11.02, o - 3.0, 6.45, -10.98, col("#d8392f")); box(o - 4.44, 5.55, -11.02, o - 3.0, 6.0, -10.98, white);
    // warung Bu Ratna
    box(o + WARUNG.x0, 0, WARUNG.z0, o + WARUNG.x1, WARUNG.awning, WARUNG.z0 + 0.15, col("#e8d6b0"));
    for (const x of [WARUNG.x0, WARUNG.x1 - 0.15]) box(o + x, 0, WARUNG.z0, o + x + 0.15, WARUNG.awning, WARUNG.z1, col("#e8d6b0"));
    box(o + WARUNG.x0, 0, WARUNG.z1 - 0.3, o + WARUNG.x1, WARUNG.counter, WARUNG.z1, wood);
    box(o + WARUNG.x0 - 0.05, WARUNG.counter, WARUNG.z1 - 0.35, o + WARUNG.x1 + 0.05, WARUNG.counter + 0.05, WARUNG.z1 + 0.05, darkWood);
    for (let k = 0; k < 8; k++) box(o + WARUNG.x0 - 0.2 + (k * (WARUNG.x1 - WARUNG.x0 + 0.4)) / 8, WARUNG.awning, WARUNG.z0, o + WARUNG.x0 - 0.2 + ((k + 1) * (WARUNG.x1 - WARUNG.x0 + 0.4)) / 8, WARUNG.awning + 0.1, WARUNG.z1 + 0.9, k % 2 ? white : col("#2f6fd0"));
    for (let r = 0; r < 3; r++) {
      box(o + WARUNG.x0 + 0.2, 1.0 + r * 0.45, WARUNG.z0 + 0.15, o + WARUNG.x1 - 0.2, 1.04 + r * 0.45, WARUNG.z0 + 0.45, wood);
      for (let i = 0; i < 12; i++) box(o + WARUNG.x0 + 0.3 + i * 0.3, 1.04 + r * 0.45, WARUNG.z0 + 0.2, o + WARUNG.x0 + 0.5 + i * 0.3, 1.24 + r * 0.45 + hash(i, r) * 0.1, WARUNG.z0 + 0.4, col(UMB[(i + r * 3) % UMB.length]));
    }
    // gerobak (cart) between halte and warung
    box(o + GEROBAK.x0, 0.45, GEROBAK.z0, o + GEROBAK.x1, 1.0, GEROBAK.z1, col("#2f6fd0"));
    box(o + GEROBAK.x0 + 0.05, 1.0, GEROBAK.z0 + 0.05, o + GEROBAK.x1 - 0.05, 1.45, GEROBAK.z1 - 0.05, col("#cfe6f0"));
    box(o + GEROBAK.x0 - 0.05, 1.45, GEROBAK.z0 - 0.05, o + GEROBAK.x1 + 0.05, GEROBAK.h, GEROBAK.z1 + 0.05, col("#f0c43a"));
    for (const x of [GEROBAK.x0 + 0.25, GEROBAK.x1 - 0.25]) b.add(new THREE.TorusGeometry(0.22, 0.05, 8, 18), ink, matT(o + x, 0.24, GEROBAK.z1 + 0.06, 0));
    box(o + GEROBAK.x0 - 0.5, 0.75, GEROBAK.z0 + 0.3, o + GEROBAK.x0, 0.8, GEROBAK.z0 + 0.4, wood);
    // pangkalan ojek: tarp roof on poles, two bikes
    for (const x of [-9.4, -5.8]) for (const z of [-1.2, 2.0]) box(o + x - 0.05, 0, z - 0.05, o + x + 0.05, 2.3, z + 0.05, col("#9a7a52"));
    box(o - 9.6, 2.3, -1.4, o - 5.6, 2.38, 2.2, col("#2a8ac0"));
    motor(o + OJEK.x - 0.9, OJEK.z + 1.0, "#2fa05a"); motor(o + OJEK.x + 0.9, OJEK.z + 1.0, "#d8392f");
    box(o + OJEK.x - 1.2, 0.4, -1.1, o + OJEK.x + 1.2, 0.46, -0.75, col("#c8a66a"));
    for (const x of [-1.1, 1.1]) box(o + OJEK.x + x - 0.04, 0, -1.05, o + OJEK.x + x + 0.04, 0.4, -0.8, darkWood);
    // seberang jalan: deretan rumah + pohon
    const r = rng(7);
    for (let i = 0; i < 12; i++) { const x = -60 + i * 10 + r() * 2; house(b, o + x, 22 + r() * 4, Math.PI, 7 + r() * 2, 6, 3.4 + r() * 1.4, Math.floor(r() * 8), 0); }
    for (let i = 0; i < 8; i++) palm(o - 50 + i * 14 + r() * 3, 29 + r() * 2, 1.05, i);
    for (const [x, z] of [[-14, -3.5], [14, -3.8], [-26, -3], [24, -3.4]]) tree(o + x, z, 1.05, x);
    for (let i = 0; i < 7; i++) tree(o - 30 + i * 10, -30 - (i % 2) * 4, 1.2, i);
    for (const x of [-12, 12]) { cyl(o + x, 0, 1.0, 0.09, 0.07, 7, col("#8a8a90"), 8); box(o + x - 0.8, 6.6, 0.95, o + x + 0.8, 6.7, 1.05, col("#8a8a90")); }
  }

  // ================= GANG + RUMAH NEK SUMI =================
  { const o = PLACE.gang;
    ground(o, col("#7d8a5a"));
    // muddy path: A, B, C and the yard
    b.add(up(o - 26, o - 2.7, GANG.aZ - GANG.w, GANG.aZ + GANG.w, 0.004, 12, 1), mud);
    b.add(up(o + GANG.bX - GANG.w, o + GANG.bX + GANG.w, GANG.cZ - GANG.w, GANG.aZ + GANG.w, 0.004, 1, 5), mud);
    b.add(up(o + GANG.bX - GANG.w, o + YARD.x0, GANG.cZ - GANG.w, GANG.cZ + GANG.w, 0.004, 4, 1), mud);
    b.add(up(o + YARD.x0, o + YARD.x1, YARD.z0, YARD.z1, 0.003, 4, 4), col("#9a7c5a"));
    for (const [x, z, rx, rz] of [[-20, 10.2, 0.9, 0.5], [-13, 9.7, 1.1, 0.6], [-7.5, 10.3, 0.8, 0.5], [-4.1, 6.5, 0.6, 1.0], [-3.8, 3.2, 0.5, 0.8], [-1, 1.1, 0.9, 0.5], [5.5, 2.5, 1.0, 0.6], [9.5, 3.5, 0.8, 0.5]] as const)
      disc(o + x, z, rx, rz, puddle, 0.014);
    const wallC = ["#e9dcc0", "#cfe0c8", "#f0cdc0", "#c8d8e8", "#efe3c8"];
    WALLS_GANG.filter((w) => w[0] === "tembok").forEach(([, x0, x1, z0, z1, h], i) => {
      const n = Math.max(1, Math.round(Math.max(x1 - x0, z1 - z0) / 4)), alongX = x1 - x0 > z1 - z0;
      for (let k = 0; k < n; k++) {
        const a0 = k / n, a1 = (k + 1) / n;
        const bx0 = alongX ? x0 + (x1 - x0) * a0 : x0, bx1 = alongX ? x0 + (x1 - x0) * a1 : x1, bz0 = alongX ? z0 : z0 + (z1 - z0) * a0, bz1 = alongX ? z1 : z0 + (z1 - z0) * a1;
        const hh = h - (hash(i * 7 + k) > 0.6 ? 0.3 : 0);
        box(o + bx0, 0, bz0, o + bx1, hh, bz1, col(wallC[(i * 3 + k) % wallC.length]));
        box(o + bx0 - 0.04, hh, bz0 - 0.04, o + bx1 + 0.04, hh + 0.08, bz1 + 0.04, col("#b8a890"));
      }
    });
    // pots and a few doors along the alley
    for (const [x, z, i] of [[-18, 8.95, 0], [-10, 11.05, 1], [-3.0, 6.5, 2], [-5.0, 4.0, 3], [0.5, 2.05, 4]] as const) pot(o + x, z, i);
    for (const [x, z, ry] of [[-15, 11.28, 0], [-9, 8.72, Math.PI]] as const) box(o + x - 0.45, 0, z - 0.03, o + x + 0.45, 1.95, z + 0.03, darkWood), void ry;
    // houses behind the alley walls (rooftops seen from above)
    const r = rng(11);
    for (let i = 0; i < 3; i++) house(b, o - 22 + i * 5.5, 4.0, 0, 4.6, 5.4, 2.9 + r() * 0.6, Math.floor(r() * 8), 0);
    house(b, o + 1.5, 7.5, 0, 6, 6, 3.2, 3, 0); house(b, o - 10, -5, 0, 7, 6, 3.4, 5, 0);
    // yard: low fence
    for (const [x0, x1, z0, z1] of [[YARD.x0, YARD.x1, YARD.z1, YARD.z1 + 0.12], [YARD.x1, YARD.x1 + 0.12, YARD.z0, YARD.z1 + 0.12]] as const)
      box(o + x0, 0, z0, o + x1, 1.1, z1, col("#b89a6a"));
    // Nek Sumi's house: walls, door, windows, roof
    box(o + 3.6, 0, -8.5, o + 12.8, 2.9, -3.6, col("#e8d9b8"));
    box(o + 7.7, TERAS.y, -3.62, o + 8.7, 2.3, -3.56, darkWood);
    for (const x of [5.2, 10.4]) box(o + x - 0.55, 1.1, -3.62, o + x + 0.55, 2.0, -3.56, col("#3a6a8a"));
    const roofM = lam("roofG", () => ({ map: roofHD("#a8553a"), side: THREE.DoubleSide }));
    b.add(quad(V(o + 3.2, 2.9, -3.3), V(o + 13.2, 2.9, -3.3), V(o + 13.2, 4.6, -6.05), V(o + 3.2, 4.6, -6.05), 6, 2), roofM);
    b.add(quad(V(o + 13.2, 2.9, -8.8), V(o + 3.2, 2.9, -8.8), V(o + 3.2, 4.6, -6.05), V(o + 13.2, 4.6, -6.05), 6, 2), roofM);
    // teras: floor, posts, roof slab, bamboo bench
    box(o + TERAS.x0, 0, TERAS.z0, o + TERAS.x1, TERAS.y, TERAS.z1, col("#c8b49a"));
    for (const x of [TERAS.x0 + 0.1, TERAS.x1 - 0.1]) box(o + x - 0.07, TERAS.y, TERAS.z1 - 0.15, o + x + 0.07, TERAS.roofY, TERAS.z1 - 0.01, wood);
    box(o + TERAS.x0 - 0.2, TERAS.roofY, TERAS.z0, o + TERAS.x1 + 0.2, TERAS.roofY + 0.1, TERAS.z1 + 0.25, col("#8a6a4a"));
    // the rack: 3 rails, 30 patched umbrellas
    RACK.rows.forEach((y, ri) => {
      box(o + RACK.x0 - 0.3, y, RACK.z - 0.05, o + RACK.x1 + 0.3, y + 0.04, RACK.z + 0.0, darkWood);
      for (let i = 0; i < RACK.n; i++) hung(o + RACK.x0 + (i * (RACK.x1 - RACK.x0)) / (RACK.n - 1), y, RACK.z + 0.06, UMB[(i * 7 + ri * 3) % UMB.length], ri * 10 + i);
    });
    // gerobak gorengan in the yard
    box(o + GORENGAN.x0, 0.45, GORENGAN.z0, o + GORENGAN.x1, 1.0, GORENGAN.z1, col("#d8392f"));
    box(o + GORENGAN.x0 + 0.05, 1.0, GORENGAN.z0 + 0.05, o + GORENGAN.x1 - 0.05, 1.42, GORENGAN.z1 - 0.05, col("#cfe6f0"));
    for (let i = 0; i < 6; i++) ball(o + GORENGAN.x0 + 0.25 + i * 0.22, 1.08, GORENGAN.z0 + 0.45, 0.07, col("#d8a040"), 0.6);
    box(o + GORENGAN.x0 - 0.05, 1.42, GORENGAN.z0 - 0.05, o + GORENGAN.x1 + 0.05, GORENGAN.h, GORENGAN.z1 + 0.05, col("#f0c43a"));
    for (const x of [GORENGAN.x0 + 0.25, GORENGAN.x1 - 0.25]) b.add(new THREE.TorusGeometry(0.22, 0.05, 8, 18), ink, matT(o + x, 0.24, GORENGAN.z1 + 0.06, 0));
    for (let i = 0; i < 6; i++) palm(o - 30 + i * 9, -14 - (i % 2) * 5, 1.1, i);
    for (const [x, z] of [[16.5, -2], [17, 5], [-30, 14]]) tree(o + x, z, 1.1, x);
  }
  b.build(R);
};
