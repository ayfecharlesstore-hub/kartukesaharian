// Pre-render check: for every sentence-shot, the characters it must show are projected through the real camera
// (start, middle and end of the shot). Fails when someone is missing, behind the lens, or his head is outside the Shorts safe zone.
import * as THREE from "three";
import { SHOTS, camAt, blends } from "./story";
import { stage, REQUIRED, REQ_FROM } from "./cast";
import { PLACE } from "./story";
import { WALLS_HALTE, WALLS_GANG } from "./layout";

const SAFE = { left: -0.92, right: 0.84, top: 0.84, bottom: -0.5 };   // NDC; Shorts safe zone: top 8 %, right 16 %, bottom 25 %, left 4 %
export const runCheck = () => {
  const rows: string[] = []; let bad = 0;
  const cam = new THREE.PerspectiveCamera(40, 9 / 16, 0.2, 1500);
  for (const s of SHOTS) {
    // camera path: every frame of the shot; the lens must not pass through a character or a prop (rak, fence, bikes, stall)
    const oc = PLACE[s.place as keyof typeof PLACE] ?? 0;
    let pathBad = "";
    for (let f = s.a; f < s.b && !pathBad; f += 2) {
      const c = camAt(s.id, f); const [cx, cy, cz] = c.pos;
      const right = new THREE.Vector3(1, 0, 0);
      const st = stage(s.id, f, { pos: new THREE.Vector3(cx, cy, cz), right, sun: new THREE.Vector3(0.5, 0.75, -0.4) });
      for (const p of st.places) {
        const dx = cx - p.x, dz = cz - p.z, h = (p.h ?? 1.95) * (p.scale ?? 1);
        if (Math.hypot(dx, dz) < 0.9 && cy > p.y - 0.2 && cy < p.y + h + 0.3) { pathBad = `f${f} lensa menembus ${p.who ?? "tokoh"}`; break; }
      }
      const lx = cx - oc;
      if (!pathBad) for (const [n, x0, x1, z0, z1, h] of s.place === "halte" ? WALLS_HALTE : WALLS_GANG) {
        if (lx > x0 - 0.15 && lx < x1 + 0.15 && cz > z0 - 0.15 && cz < z1 + 0.15 && cy < h + 0.1) { pathBad = `f${f} lensa menembus ${n}`; break; }
      }
      const SLABS: [string, number, number, number, number, number, number][] = s.place === "halte"
        ? [["atap halte", -3.5, 3.5, -2.7, 0.8, 2.5, 2.9], ["tenda warung", 5.5, 10.1, -2.9, 1.1, 2.25, 2.55], ["terpal ojek", -9.7, -5.5, -1.5, 2.3, 2.2, 2.5]]
        : [["atap teras", 3.9, 12.5, -3.7, -0.9, 2.65, 2.95]];
      if (!pathBad) for (const [n, x0, x1, z0, z1, y0, y1] of SLABS) if (lx > x0 && lx < x1 && cz > z0 && cz < z1 && cy > y0 && cy < y1) { pathBad = `f${f} lensa menembus ${n}`; break; }
      if (!pathBad && cy < 0.2) pathBad = `f${f} lensa di bawah tanah`;
    }
    if (pathBad) bad++;
    rows.push(`${pathBad ? "GAGAL" : "OK  "} bidikan ${String(s.id).padStart(2)} jalur kamera ${pathBad || "bersih"}`);
    const need = REQUIRED[s.id] ?? [];
    for (const f of [Math.min(s.a + 30, s.b - 4), Math.floor((s.a + s.b) / 2), s.b - 3]) {
      const c = camAt(s.id, f);
      cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll); cam.fov = c.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
      const st = stage(s.id, f, { pos: cam.position, right, sun: new THREE.Vector3(0.5, 0.75, -0.4) });
      for (const name of need) {
        if (REQ_FROM[s.id] && f < REQ_FROM[s.id]) continue;
        const ps = st.places.filter((p) => p.who === name);
        let ok = false, why = "tidak ada di panggung", best = "";
        for (const p of ps) {
          const sc = p.scale ?? 1;
          const head = new THREE.Vector3(p.x, p.y + (p.h ?? 1.95) * sc, p.z).project(cam), foot = new THREE.Vector3(p.x, p.y + 0.1, p.z).project(cam), mid = new THREE.Vector3(p.x, p.y + 1.0 * sc, p.z).project(cam);
          const behind = new THREE.Vector3(p.x, p.y + 1, p.z).applyMatrix4(cam.matrixWorldInverse).z > -0.3;
          const inx = head.x > SAFE.left && head.x < SAFE.right, iny = head.y < SAFE.top && head.y > SAFE.bottom - 0.2;
          const hgt = Math.abs(head.y - foot.y) / 2;
          best = `kepala(${head.x.toFixed(2)},${head.y.toFixed(2)}) tinggi ${(hgt * 100).toFixed(0)}%`;
          if (!behind && inx && iny && mid.x > -1 && mid.x < 1) { ok = true; break; }
          why = behind ? "di belakang lensa" : !inx ? "kepala di luar sisi aman" : "kepala di luar atas/bawah aman";
        }
        if (!ok) bad++;
        rows.push(`${ok ? "OK  " : "GAGAL"} bidikan ${String(s.id).padStart(2)} f${f} ${name.padEnd(7)} ${ok ? best : why + " " + best}`);
      }
    }
  }
  // continuity at shot boundaries inside one place+light (camera glides, so nobody may teleport or pop in/out in view)
  for (const s of SHOTS) {
    if (!blends(s.id)) continue;
    const mk = (id: number, f: number) => { const c = camAt(id, f); const r = new THREE.Vector3(1, 0, 0); return stage(id, f, { pos: new THREE.Vector3(...c.pos), right: r, sun: new THREE.Vector3(0.5, 0.75, -0.4) }).places; };
    const A = mk(s.id - 1, s.a - 1), B = mk(s.id, s.a);
    const names = new Set([...A, ...B].map((p) => p.who).filter(Boolean) as string[]);
    const out: string[] = [];
    for (const n of names) {
      const a = A.filter((p) => p.who === n), b = B.filter((p) => p.who === n);
      if (!a.length && b.length) { out.push(`${n} muncul tiba-tiba`); continue; }
      if (a.length && !b.length) { out.push(`${n} hilang tiba-tiba`); continue; }
      let best = 1e9; for (const p of a) for (const q of b) best = Math.min(best, Math.hypot(p.x - q.x, p.z - q.z));
      if (best > 0.6) out.push(`${n} melompat ${best.toFixed(1)} m`);
    }
    rows.push(`INFO  batas ${s.id - 1}->${s.id}: ${out.length ? out.join("; ") : "mulus"}`);
  }
  return { rows, bad };
};
