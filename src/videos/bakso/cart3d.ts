// Gerobak bakso Pak Slamet as a real 3D model (boxes, glass case, pot, wheels, handle), so it reads from the side and the back.
// Local axes: +x = the way it is pushed (pot end in front), handle at -x, +z = left side. Ground at y = 0.
import * as THREE from "three";
import { Batch, boxGeo, V, lam } from "./build";
import { ctex } from "./paint";

const col = (c: string) => lam("c" + c, () => ({ color: c }));
const INKC = "#241726";
const sideTex = (sim: boolean) => ctex("cartSide" + (sim ? "S" : ""), 512, 192, (g) => {
  g.fillStyle = "#2f6fd0"; g.fillRect(0, 0, 512, 192);
  g.strokeStyle = "#245ab0"; g.lineWidth = 6; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * 128, 10); g.lineTo(i * 128, 182); g.stroke(); }
  g.font = "bold 92px 'DejaVu Sans', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 14; g.strokeStyle = "#fffaf0"; g.lineJoin = "round"; g.strokeText("BAKSO", 256, 100); g.fillStyle = "#f02a10"; g.fillText("BAKSO", 256, 100);
  g.lineWidth = 10; g.strokeStyle = INKC; g.strokeRect(5, 5, 502, 182);
});
const simTex = () => ctex("cartSIM", 256, 176, (g) => {
  g.fillStyle = "#f6e9a8"; g.fillRect(0, 0, 256, 176); g.lineWidth = 12; g.strokeStyle = INKC; g.strokeRect(6, 6, 244, 164);
  g.fillStyle = "#9ac0e0"; g.fillRect(24, 30, 70, 100); g.lineWidth = 6; g.strokeRect(24, 30, 70, 100);
  g.fillStyle = INKC; g.font = "bold 54px 'DejaVu Sans', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("SIM", 172, 80);
  g.font = "bold 20px 'DejaVu Sans', sans-serif"; g.fillText("MANGKAL", 172, 128);
});
const tmat = (key: string, t: THREE.Texture) => lam(key, () => ({ map: t }));

export class Cart3D {
  group = new THREE.Group();
  private wheels: THREE.Object3D[] = [];
  private sim: THREE.Object3D[] = [];
  private plain: THREE.Object3D[] = [];
  constructor(parent: THREE.Object3D) {
    const b = new Batch();
    const blue = col("#2f6fd0"), dblue = col("#1f4f9e"), yellow = col("#f0c43a"), steel = col("#c8ccd4"), wood = col("#6a4428"),
      glass = lam("cartGlass", () => ({ color: "#dff4fa", transparent: true, opacity: 0.38, depthWrite: false })), bakso = col("#b98552"), mie = col("#f2d46a"), white = col("#fbfaf6");
    const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material) => b.add(boxGeo(V(x0, y0, z0), V(x1, y1, z1)), m);
    const cylY = (x: number, y: number, z: number, r: number, h: number, m: THREE.Material, seg = 20) =>
      b.add(new THREE.CylinderGeometry(r, r, h, seg), m, new THREE.Matrix4().setPosition(x, y + h / 2, z));
    // body: the blue cabinet, a darker skirt, a shelf lip
    box(-0.72, 0.42, -0.34, 0.72, 0.98, 0.34, blue);
    box(-0.74, 0.96, -0.36, 0.74, 1.0, 0.36, dblue);
    // glass case on the back half (the side seen in the old card), with bakso and noodles inside
    box(-0.66, 1.0, -0.3, 0.2, 1.42, -0.27, glass); box(-0.66, 1.0, 0.27, 0.2, 1.42, 0.3, glass);
    box(-0.69, 1.0, -0.3, -0.66, 1.42, 0.3, glass); box(0.2, 1.0, -0.3, 0.23, 1.42, 0.3, glass);
    for (const [x, z] of [[-0.69, -0.33], [-0.69, 0.3], [0.2, -0.33], [0.2, 0.3]]) box(x, 1.0, z, x + 0.03, 1.56, z + 0.03, dblue);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++)
      b.add(new THREE.SphereGeometry(0.045, 12, 9), bakso, new THREE.Matrix4().setPosition(-0.56 + i * 0.08, 1.05, -0.12 + j * 0.1));
    box(-0.1, 1.0, 0.02, 0.12, 1.22, 0.2, mie);
    // roof board
    box(-0.78, 1.56, -0.4, 0.4, 1.62, 0.4, yellow);
    // pot (dandang) on the front half, with a lid and knob
    cylY(0.44, 1.0, 0.0, 0.2, 0.36, steel); cylY(0.44, 1.36, 0.0, 0.21, 0.03, steel); cylY(0.44, 1.39, 0.0, 0.035, 0.04, col("#3a3a40"));
    // bowls stacked on the cabinet top beside the case
    for (let i = 0; i < 4; i++) cylY(0.32, 1.0 + i * 0.03, -0.27, 0.08 - i * 0.003, 0.025, white, 16);
    // two big wheels on an axle, a front stand leg
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.07, 28), col("#2e2e34")); tire.rotation.x = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 18), steel); hub.rotation.x = Math.PI / 2;
      w.add(tire, hub);
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.075), steel); sp.rotation.z = (k * Math.PI) / 3; w.add(sp); }
      w.position.set(0.05, 0.3, s * 0.39);
      w.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      this.group.add(w); this.wheels.push(w);
    }
    box(-0.03, 0.27, -0.42, 0.13, 0.33, 0.42, col("#3a3a40"));   // axle
    box(0.6, 0.0, -0.03, 0.64, 0.44, 0.03, col("#3a3a40"));      // stand leg
    // handle: two wooden bars out the back, a crossbar to push on, a brass bell
    for (const s of [-1, 1]) b.add(boxGeo(V(-1.18, 0.9, s * 0.27 - 0.025), V(-0.72, 0.95, s * 0.27 + 0.025)), wood);
    box(-1.2, 0.885, -0.42, -1.14, 0.985, 0.42, wood);
    for (const s of [-1, 1]) box(-1.21, 0.875, s * 0.33 - 0.045, -1.13, 0.995, s * 0.33 + 0.045, col("#2b2b30"));   // rubber grips
    b.add(new THREE.SphereGeometry(0.05, 12, 9), col("#e8c45a"), new THREE.Matrix4().setPosition(-0.9, 1.0, 0.27));
    b.build(this.group);
    // the BAKSO panels on both long sides, and the laminated SIM on the glass (after the twist)
    for (const sim of [false, true]) for (const s of [-1, 1]) {
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.52), tmat("cartSide" + sim, sideTex(false)));
      pm.position.set(0, 0.7, s * 0.345); pm.rotation.y = s > 0 ? 0 : Math.PI; pm.receiveShadow = true;
      this.group.add(pm); (sim ? this.sim : this.plain).push(pm);
      if (sim) {
        const c = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.18), tmat("cartSIM", simTex()));
        c.position.set(-0.22, 1.25, s * 0.305); c.rotation.y = s > 0 ? 0 : Math.PI; this.group.add(c); this.sim.push(c);
      }
    }
    this.group.visible = false;
    parent.add(this.group);
  }
  /** place at (x, z) pointing along (dx, dz); roll = metres travelled (turns the wheels); sim = card on the glass */
  set(on: boolean, x = 0, z = 0, dx = 1, dz = 0, roll = 0, sim = false) {
    this.group.visible = on;
    if (!on) return;
    this.group.position.set(x, 0, z);
    this.group.rotation.set(0, Math.atan2(-dz, dx), 0);
    for (const w of this.wheels) w.rotation.z = -roll / 0.3;
    for (const o of this.sim) o.visible = sim;
    for (const o of this.plain) o.visible = !sim;
  }
}
