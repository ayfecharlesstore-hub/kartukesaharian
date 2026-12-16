// Gerobak sayur Mang Ujang as a real 3D model: a wooden cart on two bicycle wheels, a sloped rack of vegetables
// (kangkung, bayam, wortel, tomat, terong, kol), plastic bags hanging on the side, a blue tarp roof on four poles.
// Local axes: +x = the way it is pushed, handle at -x (grips at local x -1.17, z +-0.33, 0.935 m up, like cart3d.ts),
// +z = left side. Ground at y = 0 (set() lifts it onto the trotoar).
import * as THREE from "three";
import { Batch, boxGeo, V, lam } from "./build";
import { ctex } from "./paint";

const col = (c: string) => lam("g" + c, () => ({ color: c }));
const INKC = "#241726";
const sideTex = () => ctex("gerobakSide", 512, 160, (g) => {
  g.fillStyle = "#c8894a"; g.fillRect(0, 0, 512, 160);
  g.strokeStyle = "#9a6430"; g.lineWidth = 5; for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(0, i * 53); g.lineTo(512, i * 53); g.stroke(); }
  g.fillStyle = "#fffaf0"; g.strokeStyle = INKC; g.lineWidth = 8; g.beginPath(); g.roundRect(96, 22, 320, 116, 18); g.fill(); g.stroke();
  g.font = "bold 70px 'DejaVu Sans', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#2f8a3a"; g.fillText("SAYUR", 256, 82);
  g.lineWidth = 10; g.strokeStyle = INKC; g.strokeRect(5, 5, 502, 150);
});
const tmat = (key: string, t: THREE.Texture) => lam(key, () => ({ map: t }));

export class Gerobak3D {
  group = new THREE.Group();
  private wheels: THREE.Object3D[] = [];
  /** the kangkung bundles on the front of the rack: one is taken off for Pak Harun each morning */
  private top: THREE.Object3D[] = [];
  constructor(parent: THREE.Object3D) {
    const b = new Batch();
    const wood = col("#b97a3e"), dwood = col("#7a4a24"), green = col("#3f9a3a"), dgreen = col("#2c7a2e"), leaf = col("#5ab84a"),
      orange = col("#f08a2a"), red = col("#e0402e"), purple = col("#6a3a8a"), cabbage = col("#cfe8a8"), steel = col("#b8bcc4"), tarp = col("#2f7ad0"),
      bag = lam("gBag", () => ({ color: "#f4f1ea", transparent: true, opacity: 0.85 })), chili = col("#d8261f");
    const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material) => b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1)), m);
    const ball = (x: number, y: number, z: number, r: number, m: THREE.Material, sy = 1) => b.add(new THREE.SphereGeometry(r, 12, 9), m, new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z));
    // bed of the cart: a wooden box with low walls
    box(-0.75, 0.62, -0.42, 0.75, 0.68, 0.42, dwood);
    box(-0.75, 0.68, -0.42, 0.75, 0.92, -0.38, wood); box(-0.75, 0.68, 0.38, 0.75, 0.92, 0.42, wood);
    box(-0.75, 0.68, -0.42, -0.71, 1.0, 0.42, wood); box(0.71, 0.68, -0.42, 0.75, 0.86, 0.42, wood);
    // the sloped rack rising toward the back (handle end), stepped in three trays
    box(-0.71, 0.68, -0.38, -0.2, 1.02, 0.38, dwood); box(-0.71, 1.02, -0.38, -0.45, 1.2, 0.38, dwood);
    // vegetables: front tray low, middle tray, back tray high
    for (let i = 0; i < 4; i++) {   // kol (cabbages) on the back tray
      ball(-0.58, 1.3, -0.27 + i * 0.18, 0.1, cabbage);
    }
    for (let i = 0; i < 5; i++) ball(-0.33, 1.1, -0.3 + i * 0.15, 0.06, red);              // tomatoes on the middle tray
    for (let i = 0; i < 4; i++) b.add(new THREE.CapsuleGeometry(0.045, 0.16, 4, 10), purple, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-0.32, 1.17, -0.24 + i * 0.16));   // eggplants
    for (let i = 0; i < 6; i++) b.add(new THREE.ConeGeometry(0.03, 0.2, 8), orange, new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(-0.05, 0.98, -0.3 + i * 0.12));   // wortel
    for (let i = 0; i < 6; i++) ball(0.06, 0.96, -0.3 + i * 0.12, 0.022, chili, 2.2);
    // bayam bundles beside the kangkung
    for (let i = 0; i < 3; i++) { ball(0.48, 0.98, 0.12 + i * 0.1, 0.09, dgreen, 0.7); box(0.3, 0.92, 0.1 + i * 0.1, 0.42, 0.95, 0.14 + i * 0.1, col("#c8a06a")); }
    b.build(this.group);
    // kangkung bundles on the front tray: separate meshes so one can be lifted out
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group(), kb = new Batch();
      kb.add(new THREE.CylinderGeometry(0.06, 0.05, 0.42, 10), green, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0, 0));
      kb.add(new THREE.SphereGeometry(0.11, 12, 9), leaf, new THREE.Matrix4().makeScale(1.3, 0.6, 1).setPosition(0.2, 0.02, 0));
      kb.add(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 10), col("#d8261f"), new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-0.04, 0, 0));
      kb.build(g);
      g.position.set(0.36, 0.95, -0.28 + i * 0.12 - (i > 1 ? 0 : 0));
      g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      this.group.add(g); this.top.push(g);
    }
    // two plastic bags on a hook at the back corner
    const bb = new Batch();
    for (const z of [-0.47, 0.47]) { bb.add(new THREE.SphereGeometry(0.1, 10, 8), bag, new THREE.Matrix4().makeScale(0.8, 1.3, 0.5).setPosition(-0.62, 0.78, z)); }
    // four poles and the blue tarp roof
    for (const [x, z] of [[-0.72, -0.4], [-0.72, 0.4], [0.72, -0.4], [0.72, 0.4]]) bb.add(boxGeo(V(x - 0.02, 0.68, z - 0.02), V(x + 0.02, 1.86, z + 0.02)), steel);
    bb.add(boxGeo(V(-0.85, 1.86, -0.5), V(0.85, 1.9, 0.5)), tarp);
    for (const s of [-1, 1]) bb.add(boxGeo(V(-0.85, 1.76, s * 0.5 - 0.01), V(0.85, 1.9, s * 0.5 + 0.01)), tarp);   // the tarp's hanging edge
    // axle, stand leg
    bb.add(boxGeo(V(-0.05, 0.22, -0.46), V(0.05, 0.28, 0.46)), col("#3a3a40"));
    bb.add(boxGeo(V(0.6, 0.0, -0.03), V(0.64, 0.62, 0.03)), col("#3a3a40"));
    // handle: two wooden bars out the back and the crossbar with rubber grips (same place as the bakso cart)
    for (const s of [-1, 1]) bb.add(boxGeo(V(-1.18, 0.9, s * 0.33 - 0.025), V(-0.72, 0.95, s * 0.33 + 0.025)), dwood);
    bb.add(boxGeo(V(-1.2, 0.885, -0.42), V(-1.14, 0.985, 0.42)), dwood);
    for (const s of [-1, 1]) bb.add(boxGeo(V(-1.21, 0.875, s * 0.33 - 0.045), V(-1.13, 0.995, s * 0.33 + 0.045)), col("#2b2b30"));
    bb.build(this.group);
    // bicycle wheels
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 28), col("#2e2e34"));
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 12), steel); hub.rotation.x = Math.PI / 2;
      w.add(tire, hub);
      for (let k = 0; k < 6; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.008, 0.008), steel); sp.rotation.z = (k * Math.PI) / 6; w.add(sp); }
      w.position.set(0, 0.25, s * 0.48);
      w.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      this.group.add(w); this.wheels.push(w);
    }
    // the SAYUR boards on both long sides
    for (const s of [-1, 1]) {
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.4), tmat("gerobakSide", sideTex()));
      pm.position.set(0.05, 0.5, s * 0.425); pm.rotation.y = s > 0 ? 0 : Math.PI; pm.receiveShadow = true;
      this.group.add(pm);
      // the board hangs from the bed on two short straps
    }
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    this.group.visible = false;
    parent.add(this.group);
  }
  /** place at (x, y, z) pointing along (dx, dz); roll = metres travelled (turns the wheels); left = kangkung bundles still on the rack */
  set(on: boolean, x = 0, y = 0, z = 0, dx = 1, dz = 0, roll = 0, left = 3) {
    this.group.visible = on;
    if (!on) return;
    this.group.position.set(x, y, z);
    this.group.rotation.set(0, Math.atan2(-dz, dx), 0);
    for (const w of this.wheels) w.rotation.z = -roll / 0.25;
    this.top.forEach((g, i) => { g.visible = i < left; });
  }
}
