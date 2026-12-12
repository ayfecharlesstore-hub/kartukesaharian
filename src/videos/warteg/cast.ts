// Our cast as lit flat sprites in the 3D world (template cast.ts infrastructure + the cast of this short).
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxContact, fxShadow, fxPuff, soldier, townsfolk,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import TALK from "../../../stories/warteg/audio/talk.json";
import { FPS, SHOTS, PLACE, V3, smooth, clamp01, camAt } from "./story";
import { BUNGKUS, KASIR, BENCH_G } from "./layout";
import { LAMPS } from "./places";
import { LIGHTS } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";
// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; hud: THREE.MeshBasicMaterial; r: Req | null = null; isHud = false;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.hud = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true, fog: false });
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean, hud = false) { this.isHud = hud; this.mesh.material = hud ? this.hud : soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.hud.map = t; this.mesh.renderOrder = this.isHud ? 20 : 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  who?: string; h?: number; scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean; hud?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" | "rain" | "dusk" | "night" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) walking along (dx, dz); fs = foreshortening of the walk */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];

const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card (review rounds 2-4), multiply, blue-violet: a TIGHT contact pool right under
 *  the feet (~.5 on screen at the core) so nobody floats, plus by day (cards cast no real shadow) a lighter soft tail
 *  stretched AWAY from the sun, length ~1.6 m / tan(sun elevation), capped. Golden: world.ts casts real card shadows. */
const CONTACT: Record<"day" | "golden" | "rain" | "dusk" | "night", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33], rain: [0.3, 0.32, 0.4], dusk: [0.26, 0.25, 0.38], night: [0.16, 0.15, 0.26] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};


export type Stage = { places: Place[]; fx: FxPlace[] };
// ---------------- tokoh ----------------
const SARI: Outfit = { jacket: "#efe1c2", dress: "#2f5a3a", pants: "#2f5a3a", boots: "#3a2a20", hat: "kerudung", cap: "#d2b48a", skin: SKINS[1], build: "stout" };
const SARI_MUDA: Outfit = { ...SARI, build: undefined };
const RAKA: Outfit = { jacket: "#1f3a6a", pants: "#7a5a3a", boots: "#1e1a1c", hat: "hair", hair: "#1e1a1c", skin: SKINS[2] };
const DARMA: Outfit = { jacket: "#9a7e5a", pants: "#7a6448", boots: "#1e1a1c", hat: "cap", cap: "#6a5236", moustache: "#e8e4dc", skin: SKINS[2], buttons: "#e8c45a" };
const DARMA_MUDA: Outfit = { ...DARMA, jacket: "#7a5a2e", pants: "#5a4428", cap: "#4a3418", moustache: "#1e1a1c" };
const ANAK: Outfit = { jacket: "#e8d070", pants: "#8a8e98", boots: "#3a2a20", hat: "hair", hair: "#1e1a1c", build: "kid", skin: SKINS[3] };
const WATI: Outfit = { jacket: "#f0a0b8", dress: "#f6c8d6", pants: "#6a3a52", boots: "#5a3b2a", hat: "hair", hair: "#2a1d16", skin: SKINS[2], build: "stout" };
const HAJI: Outfit = { jacket: "#f4f1ea", dress: "#3d6a5a", pants: "#3d6a5a", boots: "#3a2a20", hat: "peci", cap: "#f4f1ea", moustache: "#d8d4cc", skin: SKINS[1] };
const DIMAS: Outfit = { jacket: "#f07a2a", pants: "#3d4440", boots: "#1e1a1c", hat: "cap", cap: "#1e1a1c", skin: SKINS[3] };
const MBOK: Outfit = { jacket: "#c8a06a", dress: "#8a5a3a", pants: "#5a3b2a", boots: "#3a2a20", hat: "kerudung", cap: "#8a5a3a", skin: SKINS[2], build: "stout" };
const WARGA = (v: number): Outfit => ({ jacket: ["#3d6a8a", "#8a4a3a", "#5a8a3a"][v % 3], pants: "#3d4440", boots: "#2a1d16", hat: v % 2 ? "cap" : "hair", cap: "#3d4466", hair: "#1e1a1c", skin: SKINS[v % 4] });
/** every name a shot must show (check_frames.mjs projects these through the camera); REQ_FROM = only from that frame on */
export const REQUIRED: Record<number, string[]> = {
  1: ["sari"], 5: ["raka"], 6: ["sari"], 7: ["raka"], 9: ["darma"], 10: ["darma"], 11: ["darma"], 12: ["raka", "sari"],
  13: ["sari", "darma"], 14: ["sari", "darma"], 15: ["raka"], 16: ["darma", "anak"],
};
export const REQ_FROM: Record<number, number> = { 1: 150, 5: 760, 9: 1600, 14: 2580, 16: 2940 };

const FRONT = { side: false, mirror: false };
type Opt = { expr: Expr; say?: number; shape?: number; look?: number; facing?: -1 | 0 | 1; wave?: number; headTilt?: number; tilt?: number; mode?: FrontOpts["mode"]; phase?: number; prop?: FrontOpts["prop"]; seat?: number };
/** sitting on a 48 cm bench: torso bottom 195 design units above the soles (hip on the seat, feet on the floor); the card stands at the front edge of the seat */
const SEAT = 195, SEAT_DZ = 0.26;
const put = (out: Stage, cam: CamInfo, t: number, i: number, who: string, o: Outfit, okey: string, p: V3, opt: Opt, scale = 1, noBlob = false) => {
  const fo: FrontOpts = { mode: opt.mode ?? "stand", expr: opt.expr, look: opt.look ?? 0, facing: opt.facing ?? 0, wave: opt.wave,
    headTilt: opt.headTilt ?? 0, tilt: opt.tilt ?? 0, phase: opt.phase ?? 0, blink: lidAt(t, i), say: opt.say, shape: opt.shape, prop: opt.prop, seat: opt.seat };
  const pl = person(cam, { i, o, okey }, p[0], p[1], p[2], FRONT, fo, {}, scale) as Place; pl.who = who; pl.h = (opt.mode === "sit" ? 1.25 : o.build === "kid" ? 1.4 : 1.95) * 1;
  out.places.push(pl);
  if (!noBlob) blob(out, p[0], p[1], p[2], scale);
};
/** a walker or runner: side view when crossing the camera's view, front view when coming at it */
const go = (out: Stage, cam: CamInfo, t: number, i: number, who: string, o: Outfit, okey: string, p: V3, dir: [number, number], opt: { expr?: Expr; rate?: number; ph0?: number; stride?: number; scale?: number } = {}) => {
  const v = viewOf(cam, p[0], p[2], dir[0], dir[1]), rate = opt.rate ?? 2;
  const ph = Math.round((((t * rate + (opt.ph0 ?? 0)) % 1) + 1) % 1 * 8) / 8, ex = opt.expr ?? "neutral";
  const fo: FrontOpts = { mode: "march", expr: ex, phase: ph, blink: lidAt(t, i) };
  const so: SideOpts = { mode: "march", expr: ex, phase: ph, stride: (opt.stride ?? 1.3) * Math.max(0.45, v.fs), blink: lidAt(t, i) };
  const bob = Math.abs(Math.sin((t * rate + (opt.ph0 ?? 0)) * Math.PI * 2)) * 0.04;
  const sc = opt.scale ?? 1;
  const pl = person(cam, { i, o, okey }, p[0], p[1] + bob, p[2], v, fo, so, sc) as Place; pl.who = who; pl.h = o.build === "kid" ? 1.4 : 1.95;
  out.places.push(pl);
  blob(out, p[0], p[1], p[2], sc);
};
const card = (out: Stage, key: string, cw: number, ch: number, draw: (p: Pen) => void, x: number, y: number, z: number, w: number, h: number, soft = false, rot = 0) =>
  out.fx.push({ key, cw, ch, draw, x, y, z, w, h, soft, rot });
const pop = (f: number, f0: number, n = 7) => { const u = clamp01((f - f0) / n); return u < 1 ? Math.max(0.05, 1.18 * Math.sin(u * Math.PI * 0.5)) : 1; };

// ---------------- kartu efek (benda) ----------------
const bungkus = (open = 0) => (p: Pen) => { const g = p.g;
  if (open) { g.fillStyle = "#c89a5a"; g.beginPath(); g.ellipse(128, 150, 110, 52, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 7; g.strokeStyle = INKC; g.stroke();
    g.fillStyle = "#fffaf0"; g.beginPath(); g.ellipse(open > 1 ? 110 : 128, 136, open > 1 ? 50 : 76, 34, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = "#c8602a"; g.beginPath(); g.ellipse(170, 150, 24, 14, 0, 0, Math.PI * 2); g.fill(); g.stroke(); return; }
  g.fillStyle = "#b8864e"; g.beginPath(); g.moveTo(28, 150); g.lineTo(128, 86); g.lineTo(228, 150); g.lineTo(128, 212); g.closePath(); g.fill(); g.lineWidth = 8; g.strokeStyle = INKC; g.stroke();
  g.lineWidth = 3; g.beginPath(); g.moveTo(78, 118); g.lineTo(178, 182); g.stroke();
  g.strokeStyle = "#d8261f"; g.lineWidth = 10; g.beginPath(); g.moveTo(70, 178); g.lineTo(186, 120); g.stroke(); g.beginPath(); g.moveTo(70, 122); g.lineTo(186, 180); g.stroke();
};
const lap = (p: Pen) => { const g = p.g; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? "#d8261f" : "#fffaf0"; g.fillRect(48 + i * 26, 70 + j * 20, 26, 20); }
  g.lineWidth = 6; g.strokeStyle = INKC; g.strokeRect(48, 70, 156, 120); };
const senter = (on: boolean) => (p: Pen) => { const g = p.g;
  if (on) { const gr = g.createLinearGradient(110, 128, 250, 128); gr.addColorStop(0, "rgba(255,240,170,0.75)"); gr.addColorStop(1, "rgba(255,240,170,0)"); g.fillStyle = gr; g.beginPath(); g.moveTo(110, 120); g.lineTo(256, 60); g.lineTo(256, 196); g.lineTo(110, 136); g.closePath(); g.fill(); }
  g.fillStyle = "#2b2b30"; g.fillRect(20, 116, 92, 24); g.fillStyle = "#f0c43a"; g.fillRect(104, 110, 14, 36); g.lineWidth = 5; g.strokeStyle = INKC; g.strokeRect(20, 116, 92, 24); };
const piring = (p: Pen) => { const g = p.g; g.fillStyle = "#f4f6f8"; g.beginPath(); g.ellipse(128, 150, 112, 46, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 7; g.strokeStyle = INKC; g.stroke();
  g.fillStyle = "#fffaf0"; g.beginPath(); g.ellipse(110, 138, 60, 28, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = "#5a8a3a"; g.beginPath(); g.ellipse(170, 146, 30, 16, 0, 0, Math.PI * 2); g.fill(); };
const uang = (p: Pen) => { const g = p.g; g.fillStyle = "#7ac08a"; g.fillRect(40, 90, 176, 84); g.lineWidth = 6; g.strokeStyle = INKC; g.strokeRect(40, 90, 176, 84);
  g.beginPath(); g.arc(128, 132, 24, 0, Math.PI * 2); g.stroke(); };
const tas = (p: Pen) => { const g = p.g; g.fillStyle = "#8a6a4a"; g.fillRect(50, 110, 156, 110); g.lineWidth = 7; g.strokeStyle = INKC; g.strokeRect(50, 110, 156, 110);
  g.fillStyle = "#f4f1ea"; g.fillRect(70, 70, 116, 60); g.strokeRect(70, 70, 116, 60); for (let i = 0; i < 4; i++) { g.fillStyle = INKC; g.fillRect(82, 82 + i * 11, 90 - i * 10, 4); } };
const halo = (p: Pen) => { const g = p.g; const gr = g.createRadialGradient(128, 128, 4, 128, 128, 124);
  gr.addColorStop(0, "rgba(255,236,170,0.95)"); gr.addColorStop(0.25, "rgba(255,210,120,0.45)"); gr.addColorStop(1, "rgba(255,190,90,0)"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); };
// ---------------- kartu bantu (angka & waktu): billboard in front of the lens, upper frame, inside the Shorts safe zone ----------------
const INKC = "#241726";
const paper = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) => {
  const rr = (dx: number, dy: number, c: string) => { g.beginPath(); g.roundRect(x + dx, y + dy, w, h, 34); g.fillStyle = c; g.fill(); };
  rr(16, 18, "rgba(36,23,38,0.35)");                               // shadow
  rr(0, 0, fill); g.lineWidth = 14; g.strokeStyle = INKC; g.beginPath(); g.roundRect(x, y, w, h, 34); g.stroke();
};
const txt = (g: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, c = INKC) => {
  g.font = `bold ${px}px 'DejaVu Sans', 'Arial Black', sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = px * 0.16; g.strokeStyle = "#fffaf0"; g.lineJoin = "round"; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y);
};
const oneCard = (word: string, col: string) => (p: Pen) => { const g = p.g; paper(g, 40, 50, 420, 400, "#fffaf0"); txt(g, "1", 250, 205, 190, col); txt(g, word, 250, 375, 70); };
const clockCard = (p: Pen) => { const g = p.g;
  paper(g, 30, 40, 440, 420, "#fffaf0");
  g.beginPath(); g.arc(250, 200, 118, 0, Math.PI * 2); g.fillStyle = "#e8f0f8"; g.fill(); g.lineWidth = 12; g.strokeStyle = INKC; g.stroke();
  for (let h = 0; h < 12; h++) { const a = (h / 12) * Math.PI * 2; g.beginPath(); g.moveTo(250 + Math.sin(a) * 96, 200 - Math.cos(a) * 96); g.lineTo(250 + Math.sin(a) * 108, 200 - Math.cos(a) * 108); g.lineWidth = 6; g.stroke(); }
  const ah = (-1 / 12) * Math.PI * 2; g.lineWidth = 14; g.beginPath(); g.moveTo(250, 200); g.lineTo(250 + Math.sin(ah) * 60, 200 - Math.cos(ah) * 60); g.stroke();
  g.lineWidth = 9; g.beginPath(); g.moveTo(250, 200); g.lineTo(250, 112); g.stroke();
  txt(g, "PUKUL 11", 250, 392, 76);
};
const handsCard = (p: Pen) => { const g = p.g; paper(g, 40, 50, 420, 400, "#fffaf0");
  for (const dx of [-70, 70]) { g.fillStyle = "#e0a878"; g.beginPath(); g.ellipse(250 + dx, 200, 52, 70, dx < 0 ? -0.3 : 0.3, 0, Math.PI * 2); g.fill(); g.lineWidth = 9; g.strokeStyle = INKC; g.stroke(); }
  txt(g, "2 TANGAN", 250, 375, 72); };
const monthCard = (p: Pen) => { const g = p.g; paper(g, 40, 40, 420, 420, "#fffaf0");
  g.fillStyle = "#d8392f"; g.beginPath(); g.roundRect(47, 47, 406, 110, [28, 28, 0, 0]); g.fill();
  txt(g, "SEBULAN", 250, 104, 64, "#fffaf0"); txt(g, "30 HARI", 250, 300, 104, INKC); };
const halfCard = (p: Pen) => { const g = p.g; paper(g, 40, 50, 420, 400, "#fffaf0");
  g.fillStyle = "#fffaf0"; g.beginPath(); g.arc(250, 200, 100, 0, Math.PI * 2); g.fill(); g.lineWidth = 9; g.strokeStyle = INKC; g.stroke();
  g.fillStyle = "#f0b429"; g.beginPath(); g.moveTo(250, 200); g.arc(250, 200, 100, Math.PI / 2, Math.PI * 1.5); g.closePath(); g.fill(); g.stroke();
  txt(g, "SEPARUH", 250, 375, 70); };
/** the help card in front of the lens: centred a little left of the safe-zone centre, in the upper third of the frame */
const front = (out: Stage, id: number, f: number, key: string, draw: (p: Pen) => void, f0: number, f1: number, sz = 0.34, ny = 0.5, nx = -0.04) => {
  if (f < f0 || f >= f1) return;
  const c = camAt(id, f), P = new THREE.Vector3(...c.pos), L = new THREE.Vector3(...c.look);
  const fw = L.clone().sub(P).normalize(), rt = fw.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), upv = rt.clone().cross(fw).normalize();
  const d = THREE.MathUtils.clamp(P.distanceTo(L) * 0.85, 1.6, 9), hh = d * Math.tan(THREE.MathUtils.degToRad(c.fov / 2)), hw = hh * 9 / 16;
  const s = pop(f, f0, 7) * (f > f1 - 6 ? Math.max(0.05, (f1 - f) / 6) : 1);
  const pos = P.clone().addScaledVector(fw, d).addScaledVector(rt, nx * hw).addScaledVector(upv, ny * hh);
  const w = sz * 2 * hw * s;
  out.fx.push({ key, cw: 512, ch: 512, draw, x: pos.x, y: pos.y, z: pos.z, w, h: w, hud: true });
};

// ---------------- panggung: satu adegan kontinu per blok lokasi ----------------

type WP = [number, number, number]; // frame, x, z
const trackAt = (w: WP[], f: number) => {
  if (f <= w[0][0]) return { x: w[0][1], z: w[0][2], mv: false, dx: 0, dz: 1, sp: 0 };
  for (let i = 1; i < w.length; i++) {
    if (f <= w[i][0]) {
      const a = w[i - 1], b = w[i], k = (f - a[0]) / (b[0] - a[0]), dx = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dz);
      return { x: a[1] + dx * k, z: a[2] + dz * k, mv: d > 0.01, dx: d ? dx / d : 0, dz: d ? dz / d : 1, sp: d / ((b[0] - a[0]) / FPS) };
    }
  }
  const e = w[w.length - 1]; return { x: e[1], z: e[2], mv: false, dx: 0, dz: 1, sp: 0 };
};
/** one character on a waypoint track: walks (side/front view) while moving, stands otherwise */
const actor = (out: Stage, cam: CamInfo, f: number, i: number, who: string, o: Outfit, okey: string, w: WP[], expr: Expr, opt: Partial<Opt> = {}, y0: number | ((x: number, z: number) => number) = 0, scale = 1) => {
  const t = f / FPS, a = trackAt(w, f), y = typeof y0 === "function" ? y0(a.x, a.z) : y0;
  if (a.mv) go(out, cam, t, i, who, o, okey, [a.x, y, a.z], [a.dx, a.dz], { expr, rate: Math.min(3.4, Math.max(1.4, a.sp * 0.85)), stride: a.sp > 2.6 ? 1.6 : 1.3, ph0: i * 0.17, scale });
  else put(out, cam, t, i, who, o, okey, [a.x, y, a.z], { expr, ...opt }, scale);
  return a;
};
/** mouth opening from the narration audio, only while the character says the line */
const speak = (f: number): Partial<Opt> => ({ say: (TALK.say as number[])[Math.round(f)] ?? 0, shape: (TALK.shape as number[])[Math.round(f)] ?? 0 });
const SPEECH = { raka: [[786, 900]], sari: [[1027, 1088]], darma: [[1946, 1992]], darma_muda: [[2627, 2690]] } as Record<string, number[][]>;
const talk = (who: string, f: number) => { for (const [a, b] of SPEECH[who] ?? []) if (f >= a && f < b) return speak(f); return {}; };
const ex = (f: number, steps: [number, Expr][]): Expr => { let e = steps[0][1]; for (const [s, x] of steps) if (f >= s - 2) e = x; return e; };

/** canvas point for a hand that must land on world point m (x, z) at 0.92 m height, for a front-facing card standing at c (x, z) */
const grab = (cam: CamInfo, c: [number, number], m: [number, number]): FrontOpts["prop"] => {
  const off = (m[0] - c[0]) * cam.right.x + (m[1] - c[1]) * cam.right.z;
  return ["grab", Math.round(300 + off / SU), Math.round(975 - 0.92 / SU)];
};
/** world point q seen through the camera, expressed on the canvas of a front card standing at c (x, z) */
const onCard = (cam: CamInfo, c: [number, number], q: [number, number, number]): [number, number] => {
  const P = cam.pos, nx = P.x - c[0], nz = P.z - c[1], nl = Math.hypot(nx, nz) || 1;
  const dx = q[0] - P.x, dy = q[1] - P.y, dz = q[2] - P.z;
  const t = ((c[0] - P.x) * nx + (c[1] - P.z) * nz) / (dx * nx + dz * nz || 1e-6);
  const X = P.x + t * dx, Y = P.y + t * dy, Z = P.z + t * dz;
  const lat = (X - c[0]) * cam.right.x + (Z - c[1]) * cam.right.z;
  return [Math.round(300 + lat / SU), Math.round(975 - Y / SU)];
};
/** Pak Darma takes the bungkus off the etalase: hands reach it (1784-1796), lift it to the chest (1796-1812), then hold (bow lowers it) */
const take = (cam: CamInfo, f: number, c: [number, number], bow: number): FrontOpts["prop"] => {
  if (f >= 1812) return ["hold", bow];
  const [ex, ey] = onCard(cam, c, [PLACE.pasar + BUNGKUS[0], BUNGKUS[1], BUNGKUS[2]]);
  if (f < 1796) { const r = clamp01((f - 1784) / 10); return ["hold", 0, 1 - r, ex, ey, 0]; }
  return ["hold", 0, clamp01((f - 1796) / 16), ex, ey, 1];
};
/** the floor behind the etalase is raised 30 cm (so Ibu Sari's hands work above the counter); ramps down at the west gap */
const BEHIND = (x: number, z: number) => (z < -0.8 ? 0.3 * clamp01((x - PLACE.pasar + 2.65) / 0.3) : 0);
export const stage = (id: number, f: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1], t = f / FPS;
  LNAME = s.light;
  findSun(cam, SUN);
  const sw = (a: number, k = 1) => 3 * Math.sin(t * 2.2 * k + a);
  const wob = (a: number) => ({ headTilt: sw(a) });
  const H = PLACE.pasar, B = BUNGKUS;
  const prop = (key: string, draw: (p: Pen) => void, x: number, y: number, z: number, w: number, h: number, cw = 256, ch = 256) => card(out, key, cw, ch, draw, x, y, z, w, h);
  const onEtalase = () => prop("bk", bungkus(0), H + B[0], B[1], B[2], 0.42, 0.42);
  if (s.light === "night") for (const [x, y, z, fl] of LAMPS) {          // warm halos around the bulbs (one alley lamp flickers)
    const on = !fl || (Math.sin(f * 0.9) + Math.sin(f * 0.37 + 1) > -0.6);
    if (on) out.fx.push({ key: "halo", cw: 256, ch: 256, draw: halo, x: H + x, y, z, w: 1.5, h: 1.5, soft: true });
  }
  if (s.day === 1) {
    // ---- malam pertama: Ibu Sari menyisihkan satu bungkus di ujung etalase ----
    const a = actor(out, cam, f, 1, "sari", SARI, "sari", [[0, H + 1.0, -1.6], [100, H + 1.0, -1.6], [128, H - 1.6, -1.25], [205, H - 1.6, -1.25], [240, H + 0.5, -1.35]],
      ex(f, [[0, "neutral"], [150, "smile_closed"], [383, "smile"]]), { look: 1, ...wob(1) }, BEHIND);
    if (f < 140) prop("bk", bungkus(0), a.x + 0.3, 1.35, a.z + 0.1, 0.38, 0.38); else onEtalase();
    actor(out, cam, f, 5, "wati", WATI, "wati", [[0, H + 5.4, -1.2], [240, H + 5.4, -1.2], [300, H + 5.6, 2.0], [440, H + 16, 2.2]], ex(f, [[0, "smile_closed"]]), { look: -1, ...wob(5) });
    put(out, cam, t, 7, "dimas", DIMAS, "dimas", [H + 3.6, 0, 10.6], { expr: "smile_closed", look: -1, ...wob(7) });
    actor(out, cam, f, 8, "warga", WARGA(0), "w0", [[0, H - 22, 4.2], [440, H + 14, 4.4]], "neutral");
    put(out, cam, t, 9, "warga", WARGA(1), "w1", [H - 8.5, 0, -1.6], { expr: "neutral", look: -1, ...wob(9) });
    front(out, id, f, "satu", oneCard("BUNGKUS", "#b8864e"), 113, 200);
  } else if (s.day === 2) {
    // ---- pagi: bungkus hilang; Raka curiga; Ibu Sari mengelap etalase ----
    put(out, cam, t, 1, "sari", SARI, "sari", [H + 0.8, 0.3, -0.95], { expr: ex(f, [[0, "neutral"], [962, "smile_closed"], [996, "smile"], [1027, "smile_closed"]]), look: 1, ...wob(1), ...talk("sari", f),
      prop: f >= 958 ? ["wipe", Math.round(((f - 958) / 24) * 8) / 8 % 1] : null });
    void lap;
    actor(out, cam, f, 2, "raka", RAKA, "raka", [[440, H - 6, 1.9], [690, H - 6, 1.9], [760, H + 0.85, 0.55]],
      ex(f, [[0, "neutral"], [711, "stern"], [834, "nervous"], [891, "stern"], [1027, "nervous"]]), { look: -1, ...wob(2), ...talk("raka", f) });
    put(out, cam, t, 5, "wati", WATI, "wati", [H + 5.4, 0, -1.2], { expr: "smile", look: -1, ...wob(5) });
    put(out, cam, t, 7, "dimas", DIMAS, "dimas", [H + 3.6, 0, 10.6], { expr: "grin", look: -1, ...wob(7) });
    put(out, cam, t, 8, "warga", WARGA(2), "w2", [H - 2.4, 0, 2.55], { expr: "smile_closed", mode: "sit", seat: SEAT, look: 1, ...wob(8) });
    actor(out, cam, f, 9, "warga", WARGA(0), "w0", [[440, H + 18, 7.6], [1110, H - 20, 7.4]], "neutral");
  } else if (s.day === 4) {
    // ---- tiga puluh tahun lalu, siang: Sari muda makan, Darma muda membayar diam-diam ----
    const sm = trackAt([[2190, H + 0.9, 1.25], [2520, H + 0.9, 1.25], [2575, H + 1.85, 0.8]], f);
    if (f < 2520) { put(out, cam, t, 1, "sari", SARI_MUDA, "sarimuda", [sm.x, 0, sm.z + SEAT_DZ], { expr: ex(f, [[0, "smile_closed"], [2297, "nervous"]]), mode: "sit", seat: SEAT, look: 1, ...wob(1) });
      prop("piring", piring, sm.x + 0.05, 0.72, sm.z + SEAT_DZ + 0.22, 0.5, 0.5); }
    else actor(out, cam, f, 1, "sari", SARI_MUDA, "sarimuda", [[2520, H + 0.9, 1.25], [2575, H + 1.85, 0.8]], ex(f, [[0, "nervous"], [2627, "smile"]]), { look: 1, ...wob(1) });
    if (f >= 2580 && f < 2700) prop("uang", uang, H + 2.05, 1.05, 0.85, 0.36, 0.36);
    put(out, cam, t, 3, "darma", DARMA_MUDA, "darmamuda", [H + KASIR.x + 0.05, 0, 0.28],
      { expr: ex(f, [[0, "smile_closed"], [2627, "grin"], [2690, "smile_closed"]]), look: -1, ...wob(3), ...talk("darma_muda", f), wave: f >= 2620 && f < 2700 ? 0.5 + 0.5 * Math.sin(f * 0.5) : undefined });
    if (f >= 2390 && f < 2440) prop("uang", uang, H + KASIR.x - 0.1, 1.05, 0.0, 0.32, 0.32);
    put(out, cam, t, 6, "mbok", MBOK, "mbok", [H + KASIR.x, 0, -1.1], { expr: "smile", look: 1, ...wob(6) });
    front(out, id, f, "bulan", monthCard, 2458, 2525);
  } else {
    // ---- malam berikutnya ----
    // Raka hides behind the gerobak (sitting), jumps up at "berdiri", Ibu Sari holds his hand; afterwards both watch from the corner
    if (f < 2040) {
      put(out, cam, t, 2, "raka", RAKA, "raka", [H - 5.9, 0, 2.2], { expr: ex(f, [[0, "stern"], [1295, "neutral"], [1709, "shock"], [1790, "stern"]]), mode: "sit", look: 1, ...wob(2) });
      prop("senter", senter(f > 1600), H - 5.45, 0.5, 2.35, 0.36, 0.36);
    } else if (f < 2710) actor(out, cam, f, 2, "raka", RAKA, "raka", [[2040, H - 5.9, 2.2], [2085, H - 4.0, 1.95]], ex(f, [[0, "stern"], [2134, "nervous"]]), { look: 1, ...wob(2), prop: f >= 2131 ? grab(cam, [H - 4.0, 1.95], [H - 3.76, 2.01]) : null });
    else put(out, cam, t, 2, "raka", RAKA, "raka", [H - 3.8, 0, 1.95], { expr: ex(f, [[0, "nervous"], [3120, "relief_open"], [3330, "smile_closed"]]), look: 1, ...wob(2) });
    if (f < 2710) actor(out, cam, f, 1, "sari", SARI, "sari", [[1110, H + 0.4, -1.3], [1990, H + 0.4, -1.3], [2012, H - 2.55, -1.3], [2045, H - 2.6, 0.45], [2125, H - 3.5, 2.08]],
      ex(f, [[0, "smile_closed"], [2113, "neutral"], [2134, "smile_closed"]]), { look: -1, ...wob(1), prop: f >= 2131 ? grab(cam, [H - 3.5, 2.08], [H - 3.76, 2.01]) : null }, BEHIND);
    else put(out, cam, t, 1, "sari", SARI, "sari", [H - 3.05, 0, 1.6], { expr: ex(f, [[0, "smile_closed"], [3212, "smile"]]), look: 1, ...wob(1) });
    if (f < 1796) onEtalase();
    // Pak Darma: from the pos down the alley, takes the bungkus with both hands, bows, then to the bench by the gate
    const dw: WP[] = [[1110, H - 16.9, -1.0], [1400, H - 16.9, -1.0], [1430, H - 15.2, -1.0], [1700, H - 5.2, -1.0], [1735, H - 3.6, -0.4], [1755, H - 3.0, 0.55], [1790, H - 1.75, 0.62],
      [2000, H - 1.75, 0.62], [2090, H + 3.6, 0.7], [2290, H + 8.6, 1.0], [2330, H + 9.6, BENCH_G.z]];
    const sit = f >= 2330;
    const d = trackAt(dw, f), bow = f >= 1856 && f < 1905 ? 1 : 0;
    const dex = ex(f, [[0, "smile_closed"], [1790, "smile_closed"], [1856, "relief"], [1946, "smile_closed"], [2924, "smile"], [2993, "smile_closed"]]);
    if (d.mv) go(out, cam, t, 3, "darma", DARMA, "darma", [d.x, 0, d.z], [d.dx, d.dz], { expr: dex, rate: 1.5, stride: 0.9 });
    else put(out, cam, t, 3, "darma", DARMA, "darma", [d.x, 0, sit ? BENCH_G.z + SEAT_DZ : d.z], { expr: dex, mode: sit ? "sit" : "stand", seat: sit ? SEAT : undefined, look: sit ? 1 : 0,
      headTilt: bow ? 14 : f > 2940 && f < 2990 ? -6 : sw(3), ...talk("darma", f), prop: !sit && f >= 1784 ? take(cam, f, [d.x, d.z], bow) : null });
    if (f >= 1795 && f < 2330 && d.mv) prop("bk", bungkus(0), d.x, 1.05, d.z + 0.25, 0.4, 0.4);
    else if (f >= 2330 && f < 2924) prop("bk", bungkus(0), H + 9.6, 0.66, BENCH_G.z + SEAT_DZ + 0.2, 0.4, 0.4);
    else if (f >= 2924) prop(f < 2993 ? "bko" : "bkh", bungkus(f < 2993 ? 1 : 2), H + 9.6, 0.66, BENCH_G.z + SEAT_DZ + 0.2, 0.5, 0.5);
    // anak penjual koran, asleep on the bench; receives half
    put(out, cam, t, 4, "anak", ANAK, "anak", [H + 10.55, 0, BENCH_G.z + SEAT_DZ], { expr: f < 3029 ? "relief" : "smile_closed", mode: "sit", seat: SEAT, look: -1, headTilt: f < 3029 ? 16 : 4 });
    prop("tas", tas, H + 11.15, 0.66, BENCH_G.z + 0.05, 0.38, 0.38);
    if (f >= 2993) prop("half", bungkus(2), H + 10.4, 0.66, BENCH_G.z + SEAT_DZ + 0.2, 0.36, 0.36);
    // Pak Haji Rahman passes along the street and nods; Dimas at the parking lot
    if (f >= 2710) actor(out, cam, f, 6, "haji", HAJI, "haji", [[2710, H + 22, 3.2], [3300, H - 2, 3.2]], ex(f, [[0, "smile_closed"]]), { look: -1, headTilt: 10 });
    put(out, cam, t, 7, "dimas", DIMAS, "dimas", [H + 3.6, 0, 10.6], { expr: f > 3120 ? "smile" : "neutral", look: -1, ...wob(7) });
    front(out, id, f, "jam", clockCard, 1548, 1640);
    front(out, id, f, "tangan", handsCard, 1813, 1868, 0.28, 0.6, -0.5);
    front(out, id, f, "half", halfCard, 2986, 3060, 0.3, 0.6);
    front(out, id, f, "porsi", oneCard("PORSI", "#b8864e"), 3134, 3212);
  }
  void smooth; void LIGHTS; void NOINK; void CARD_K; void cardShade; void blobMaterial; void bodyFront; void bodySide; void soldier; void townsfolk; void fxPuff; void fxContact;
  return out;
};
