// Vehicles as real 3D models (rule 22: seen from the front, the side and the back): the intercity bus, the angkot, motorbikes.
// Local axes: +x = forward, +z = the vehicle's right side (driver side, Indonesia drives on the left), ground y = 0.
import * as THREE from "three";
import { Batch, boxGeo, V, lam } from "./build";
import { ctex } from "./paint";

const col = (c: string) => lam("c" + c, () => ({ color: c }));
const glow = (c: string) => lam("e" + c, () => ({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 1.2 }));
const INKC = "#241726";
const tmat = (key: string, t: THREE.Texture) => lam(key, () => ({ map: t }));
const busSide = (right: boolean) => ctex("busSide" + (right ? "R" : "L"), 1024, 256, (g) => {
  g.fillStyle = "#f4f1ea"; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = "#e8642a"; g.fillRect(0, 150, 1024, 34); g.fillStyle = "#d8392f"; g.fillRect(0, 190, 1024, 18); g.fillStyle = "#2f6fd0"; g.fillRect(0, 214, 1024, 10);
  g.font = "bold 74px 'DejaVu Sans', sans-serif"; g.textBaseline = "middle"; g.textAlign = "center";
  g.lineWidth = 12; g.strokeStyle = "#fffaf0"; g.lineJoin = "round"; g.strokeText("MAWAR INDAH", right ? 560 : 464, 82); g.fillStyle = "#c0352a"; g.fillText("MAWAR INDAH", right ? 560 : 464, 82);
  g.lineWidth = 8; g.strokeStyle = INKC; g.strokeRect(4, 4, 1016, 248);
});
const busFront = () => ctex("busFront", 512, 128, (g) => {
  g.fillStyle = "#1e2a3a"; g.fillRect(0, 0, 512, 128);
  g.font = "bold 58px 'DejaVu Sans', sans-serif"; g.textBaseline = "middle"; g.textAlign = "center"; g.fillStyle = "#ffb43a"; g.fillText("ANTAR KOTA", 256, 66);
});
const angkotSide = () => ctex("angkotSide", 512, 128, (g) => {
  g.fillStyle = "#2f9ad8"; g.fillRect(0, 0, 512, 128); g.fillStyle = "#f0c43a"; g.fillRect(0, 84, 512, 18);
  g.font = "bold 40px 'DejaVu Sans', sans-serif"; g.textBaseline = "middle"; g.textAlign = "center"; g.fillStyle = "#fffaf0"; g.fillText("T. 05", 256, 44);
  g.lineWidth = 6; g.strokeStyle = INKC; g.strokeRect(3, 3, 506, 122);
});

type Kind = "bus" | "angkot" | "motor";
export type VehPose = { x: number; z: number; dx: number; dz: number; roll: number; door?: number; lights?: boolean };

export class Vehicle3D {
  group = new THREE.Group();
  private wheels: THREE.Object3D[] = [];
  private door: THREE.Object3D | null = null;
  private lamps: THREE.Object3D[] = [];
  private R: number;
  constructor(parent: THREE.Object3D, kind: Kind, body = "#2f9ad8") {
    const b = new Batch();
    const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material) => b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1)), m);
    const glass = lam("vehGlass", () => ({ color: "#9cc4dc", transparent: true, opacity: 0.45, depthWrite: false }));
    const dark = col("#2a2e36"), tire = col("#26262c"), steel = col("#c8ccd4");
    const plane = (w: number, h: number, m: THREE.Material, x: number, y: number, z: number, ry: number) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; p.receiveShadow = true; this.group.add(p); return p; };
    let wheelPos: [number, number][] = [], r = 0.5, wz = 1.1, ww = 0.3;
    if (kind === "bus") {
      const L = 5.25, W = 1.25, Y0 = 0.42, Y1 = 3.1;
      const white = col("#f4f1ea");
      box(-L, Y0, -W, L, 1.55, W, white);                               // lower body
      box(-L, 2.6, -W, L, Y1, W, white);                                 // roof band
      box(-L + 0.1, Y1, -W + 0.15, L - 0.6, Y1 + 0.12, W - 0.15, col("#d8d4cc"));   // roof AC hump
      box(-L, 1.55, -W, -L + 0.12, 2.6, W, white);                       // back panel between the windows
      // side window band: glass with dark pillars every 1.3 m (the door gap at the front-left)
      box(-L + 0.12, 1.55, -W + 0.02, L - 0.12, 2.6, W - 0.02, glass);
      for (let x = -L + 0.2; x < L - 0.6; x += 1.3) for (const s of [-1, 1]) box(x, 1.55, s * W - 0.03, x + 0.12, 2.6, s * W + 0.03, white);
      box(L - 0.12, 0.42, -W, L, 1.25, W, white);                        // front below the windshield
      box(L - 0.05, 1.25, -W + 0.08, L + 0.02, 2.6, W - 0.08, glass);  // windshield
      plane(2.3, 0.4, tmat("busFrontM", busFront()), L + 0.03, 2.82, 0, Math.PI / 2);
      for (const s of [-1, 1]) plane(10.2, 1.22, tmat("busSide" + s, busSide(s > 0)), 0, 0.98, s * (W + 0.006), s > 0 ? 0 : Math.PI);
      box(-L - 0.02, 0.5, -W + 0.2, -L, 1.3, W - 0.2, col("#c0352a"));   // back panel colour
      box(L - 0.02, 0.38, -W, L + 0.12, 0.55, W, dark);                  // bumpers
      box(-L - 0.12, 0.38, -W, -L + 0.02, 0.55, W, dark);
      for (const s of [-1, 1]) this.lamps.push(...[[L + 0.03, 0.75, s * 0.85]].map(([x, y, z]) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.38), glow("#fff4c8")); m.position.set(x, y, z); this.group.add(m); return m; }));
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.2), glow("#ff3a2a")); m.position.set(-L - 0.03, 0.9, s * 0.95); this.group.add(m); }
      // the door at the front left (-z): a panel that folds open toward the front
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.15, 0.05), col("#e8e4dc"));
      d.position.set(L - 1.15, 1.5, -W - 0.04); d.castShadow = true; this.group.add(d); this.door = d;
      for (const y of [0.25, 0.5]) box(L - 1.55, y - 0.05, -W - 0.35, L - 0.75, y, -W, dark);   // two steps
      for (const s of [-1, 1]) box(L - 0.3, 2.1, s * W, L - 0.1, 2.16, s * (W + 0.45), dark);  // mirrors
      wheelPos = [[3.6, -1], [3.6, 1], [-2.6, -1], [-2.6, 1], [-3.7, -1], [-3.7, 1]]; r = 0.52; wz = 1.12; ww = 0.32;
      this.R = 0.52;
    } else if (kind === "angkot") {
      const L = 2.1, W = 0.85, bc = col(body);
      box(-L, 0.35, -W, L, 1.0, W, bc); box(-L, 1.62, -W, L - 0.5, 1.85, W, bc);
      box(-L + 0.08, 1.0, -W + 0.02, L - 0.55, 1.62, W - 0.02, glass);
      for (const x of [-L, -0.6, 0.6]) for (const s of [-1, 1]) box(x, 1.0, s * W - 0.03, x + 0.1, 1.62, s * W + 0.03, bc);
      box(L - 0.55, 1.0, -W, L, 1.12, W, bc);
      b.add(new THREE.BufferGeometry().setFromPoints([V(L - 0.5, 1.85, -W), V(L - 0.5, 1.85, W), V(L, 1.12, W), V(L - 0.5, 1.85, -W), V(L, 1.12, W), V(L, 1.12, -W)]), glass);
      for (const s of [-1, 1]) plane(3.9, 0.62, tmat("angkotSideM", angkotSide()), -0.05, 0.68, s * (W + 0.006), s > 0 ? 0 : Math.PI);
      box(L - 0.02, 0.3, -W, L + 0.08, 0.45, W, dark); box(-L - 0.08, 0.3, -W, -L + 0.02, 0.45, W, dark);
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.24), glow("#fff4c8")); m.position.set(L + 0.03, 0.62, s * 0.6); this.group.add(m); this.lamps.push(m); }
      wheelPos = [[1.35, -1], [1.35, 1], [-1.35, -1], [-1.35, 1]]; r = 0.32; wz = 0.78; ww = 0.2;
      this.R = 0.32;
    } else {
      const bc = col(body);
      box(-0.35, 0.42, -0.14, 0.45, 0.68, 0.14, bc); box(-0.75, 0.62, -0.15, 0.05, 0.75, 0.15, dark);   // body, seat
      box(0.45, 0.3, -0.05, 0.6, 1.05, 0.05, steel); box(0.5, 1.0, -0.38, 0.58, 1.05, 0.38, dark);      // fork, handlebar
      box(0.55, 0.8, -0.12, 0.72, 0.98, 0.12, bc);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.12), glow("#fff4c8")); m.position.set(0.74, 0.9, 0); this.group.add(m); this.lamps.push(m);
      wheelPos = [[0.62, 0], [-0.62, 0]]; r = 0.3; wz = 0; ww = 0.1;
      this.R = 0.3;
    }
    b.build(this.group);
    for (const [x, s] of wheelPos) {
      const w = new THREE.Group();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, ww, 24), tire); t.rotation.x = Math.PI / 2;
      const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, ww + 0.02, 16), steel); h.rotation.x = Math.PI / 2;
      w.add(t, h);
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(r * 0.85, 0.04, ww + 0.04), dark); sp.rotation.z = (k * Math.PI) / 3; w.add(sp); }
      w.position.set(x, r, s * (wz - ww / 2));
      this.group.add(w); this.wheels.push(w);
    }
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    this.group.visible = false;
    parent.add(this.group);
  }
  set(p: VehPose | null | undefined) {
    this.group.visible = !!p;
    if (!p) return;
    this.group.position.set(p.x, 0, p.z);
    this.group.rotation.set(0, Math.atan2(-p.dz, p.dx), 0);
    for (const w of this.wheels) w.rotation.z = -p.roll / this.R;
    if (this.door) { const k = Math.max(0, Math.min(1, p.door ?? 0)); this.door.position.x = 5.25 - 1.15 + 0.85 * k; this.door.position.z = -1.25 - 0.04 - 0.12 * k; }
    for (const m of this.lamps) ((m as THREE.Mesh).material as THREE.MeshLambertMaterial).emissiveIntensity = p.lights ? 2.2 : 0.15;
  }
}
