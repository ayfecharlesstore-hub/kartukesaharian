// Our cast as lit flat sprites in the 3D world (template cast.ts infrastructure + the cast of this short).
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxContact, fxShadow, fxPuff, soldier, townsfolk,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import TALK from "../../../stories/kaos/audio/talk.json";
import { FPS, SHOTS, PLACE, V3, smooth, clamp01, camAt } from "./story";
import { RATNA, PAGAR_Z, PAGAR_H, ANT, ANT_Y, TV, roofY, JEMURAN, WARUNG } from "./layout";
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
  /** move the card this many metres toward the lens (kept the same size on screen): the body's thickness, so a thing just behind the person never cuts through the flat card */
  nudge?: number;
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; wall?: boolean; rot?: number; soft?: boolean; hud?: boolean };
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
  return { side: Math.abs(c) < 0.57, back: c <= -0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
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
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean; back?: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed, back: !view.side && !!view.back }, s2: SideOpts = { ...so, light, seed };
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


/** canvas point on a card standing at c (x, z) where the world point q appears from the camera */
const onCard = (cam: CamInfo, c: [number, number], q: [number, number, number]): [number, number] => {
  const P = cam.pos, nx = P.x - c[0], nz = P.z - c[1];
  const dx = q[0] - P.x, dy = q[1] - P.y, dz = q[2] - P.z;
  const t = ((c[0] - P.x) * nx + (c[1] - P.z) * nz) / (dx * nx + dz * nz || 1e-6);
  const X = P.x + t * dx, Y = P.y + t * dy, Z = P.z + t * dz;
  const lat = (X - c[0]) * cam.right.x + (Z - c[1]) * cam.right.z;
  return [Math.round(300 + lat / SU), Math.round(975 - Y / SU)];
};
export type Stage = { places: Place[]; fx: FxPlace[]; pot: "dry" | "green" | "sprout" };
// ---------------- tokoh (sesuai RINCIAN KARAKTER naskah) ----------------
const DIMAS: Outfit = { jacket: "#9a9ea6", pants: "#1e1a1c", boots: "#2a6ad0", hat: "hair", hair: "#1e1a1c", messy: true, skin: SKINS[2] };
const DIMAS_PUCAT: Outfit = { ...DIMAS, skin: "#efe4d4" };
const RATNA_O: Outfit = { jacket: "#8a5a3a", dress: "#7a4a2e", pattern: "batik", shawl: "#d8a070", pants: "#5a3a26", boots: "#3a2a20", hat: "hair", hair: "#2a2226", bun: true, skin: SKINS[2], build: "stout" };
const PAINEM: Outfit = { jacket: "#4a9a5a", dress: "#4a9a5a", pants: "#3d4440", boots: "#5a3b2a", hat: "hair", hair: "#1e1a1c", bun: true, pattern: "floral", skin: SKINS[2], build: "stout" };
const RINA: Outfit = { jacket: "#f08a3a", pants: "#3a5a8a", boots: "#c8b090", hat: "hair", hair: "#1e1a1c", pony: true, skin: SKINS[1] };
const JOKO: Outfit = { jacket: "#3a6ad8", pants: "#1e1a1c", boots: "#2a1d16", hat: "cap", cap: "#3a3a40", pack: "#7a5a3a", skin: SKINS[3] };
const DAFA: Outfit = { jacket: "#d8392f", pants: "#8a5a3a", boots: "#2a1d16", hat: "hair", hair: "#1e1a1c", build: "kid", skin: SKINS[2] };
const HAJI: Outfit = { jacket: "#f4f1ea", dress: "#4a6a5a", pattern: "check", beard: "#ece8e0", pants: "#3d6a5a", boots: "#3a2a20", hat: "peci", cap: "#f4f1ea", moustache: "#e8e4dc", skin: SKINS[1] };
const WARGA = (v: number): Outfit => ({ jacket: ["#3d6a8a", "#8a4a3a", "#5a8a3a", "#c8a06a"][v % 4], dress: v % 2 ? "#a86a8a" : undefined, pants: "#3d4440", boots: "#2a1d16", hat: v % 3 === 0 ? "cap" : "hair", cap: "#3d4466", hair: "#1e1a1c", skin: SKINS[v % 4] });
/** every name a shot must show (check_frames.mjs projects these through the camera); REQ_FROM / REQ_TO = only inside that window */
export const REQUIRED: Record<number, string[]> = {
  1: ["dimas"], 2: ["rina"], 3: ["painem"], 4: ["dimas"], 5: ["ratna"], 6: ["dimas"], 7: [], 8: ["ratna", "dimas"], 9: ["dimas"], 10: [], 11: [],
};
export const REQ_FROM: Record<number, number> = { 1: 70, 2: 290, 3: 460, 4: 640, 5: 1015, 8: 1450, 9: 1600 };
export const REQ_TO: Record<number, number> = { 1: 200, 2: 320, 6: 1145, 9: 1675 };

const FRONT = { side: false, mirror: false };
type Opt = { face?: [number, number]; expr: Expr; say?: number; shape?: number; look?: number; facing?: -1 | 0 | 1; wave?: number; headTilt?: number; tilt?: number; mode?: FrontOpts["mode"]; phase?: number; prop?: FrontOpts["prop"]; seat?: number };
/** sitting on a rattan chair / bench (seat 48 cm): torso bottom 195 design units above the soles; the card stands at the front edge of the seat */
const SEAT = 195, SEAT_DZ = 0.26;
const put = (out: Stage, cam: CamInfo, t: number, i: number, who: string, o: Outfit, okey: string, p: V3, opt: Opt, scale = 1, noBlob = false) => {
  const fo: FrontOpts = { mode: opt.mode ?? "stand", expr: opt.expr, look: opt.look ?? 0, facing: opt.facing ?? 0, wave: opt.wave,
    headTilt: opt.headTilt ?? 0, tilt: opt.tilt ?? 0, phase: opt.phase ?? 0, blink: lidAt(t, i), say: opt.say, shape: opt.shape, prop: opt.prop, seat: opt.seat };
  const v = opt.face && opt.mode !== "sit" ? viewOf(cam, p[0], p[2], opt.face[0], opt.face[1]) : FRONT;
  const pl = person(cam, { i, o, okey }, p[0], p[1], p[2], v, fo, { mode: "stand", expr: opt.expr, blink: lidAt(t, i) }, scale) as Place; pl.who = who;
  pl.h = (opt.mode === "sit" ? 1.25 : o.build === "kid" ? 1.4 : 1.95) * 1;
  out.places.push(pl);
  if (!noBlob) blob(out, p[0], p[1], p[2], scale);
};
/** a walker: side view when crossing the camera's view, front view when coming at it, back view when walking away */
const go = (out: Stage, cam: CamInfo, t: number, i: number, who: string, o: Outfit, okey: string, p: V3, dir: [number, number], opt: { expr?: Expr; rate?: number; ph0?: number; stride?: number; scale?: number; prop?: FrontOpts["prop"]; say?: number; shape?: number } = {}) => {
  const v = viewOf(cam, p[0], p[2], dir[0], dir[1]), rate = opt.rate ?? 2;
  const ph = Math.round((((t * rate + (opt.ph0 ?? 0)) % 1) + 1) % 1 * 8) / 8, ex2 = opt.expr ?? "neutral";
  const fo: FrontOpts = { mode: "march", expr: ex2, phase: ph, blink: lidAt(t, i), prop: opt.prop, say: opt.say, shape: opt.shape };
  const so: SideOpts = { mode: "march", expr: ex2, phase: ph, stride: (opt.stride ?? 1.3) * Math.max(0.45, v.fs), blink: lidAt(t, i) };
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
const INKC = "#241726";
const leafDraw = (c: string) => (p: Pen) => { const g = p.g; g.fillStyle = c; g.strokeStyle = INKC; g.lineWidth = 8; g.lineJoin = "round";
  g.beginPath(); g.moveTo(40, 128); g.quadraticCurveTo(128, 30, 216, 128); g.quadraticCurveTo(128, 226, 40, 128); g.fill(); g.stroke();
  g.lineWidth = 5; g.beginPath(); g.moveTo(56, 128); g.lineTo(200, 128); g.stroke(); };
const waterDraw = (ph: number) => (p: Pen) => { const g = p.g; g.lineCap = "round";
  for (const [dx, a] of [[-14, 0.55], [0, 0.8], [14, 0.5]] as const) { g.strokeStyle = `rgba(150,205,245,${a})`; g.lineWidth = 12;
    const o = (ph * 37 + dx * 3) % 60; g.beginPath(); g.moveTo(128 + dx, 10 + o * 0.2); g.lineTo(128 + dx + (dx > 0 ? 4 : -4), 246 - o * 0.1); g.stroke(); } };
const splashDraw = (p: Pen) => { const g = p.g; g.fillStyle = "rgba(170,215,250,0.9)"; g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 4;
  for (const [x, y, r] of [[60, 150, 14], [128, 110, 18], [196, 150, 14], [96, 90, 10], [160, 80, 10]] as const) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); } };
const kainDraw = (p: Pen) => { const g = p.g; g.fillStyle = "#d6b48a"; g.strokeStyle = INKC; g.lineWidth = 9; g.lineJoin = "round";
  g.beginPath(); g.moveTo(40, 130); g.lineTo(150, 90); g.lineTo(220, 150); g.lineTo(190, 210); g.lineTo(70, 200); g.closePath(); g.fill(); g.stroke(); };
const thoughtDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#fffaf0"; g.strokeStyle = INKC; g.lineWidth = 12;
  g.beginPath(); g.ellipse(256, 210, 215, 180, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  for (const [x, y, r] of [[150, 420, 26], [110, 470, 15]] as const) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.fillStyle = "#a8553a"; g.beginPath(); g.moveTo(190, 250); g.lineTo(322, 250); g.lineTo(300, 340); g.lineTo(212, 340); g.closePath(); g.fill(); g.lineWidth = 9; g.stroke();
  g.strokeStyle = "#6b5236"; g.lineWidth = 8; g.lineCap = "round";
  for (const [x, y] of [[215, 120], [250, 90], [290, 105], [320, 135], [235, 150]] as const) { g.beginPath(); g.moveTo(256, 250); g.lineTo(x, y); g.stroke(); } };
const koperDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineWidth = 10; g.strokeStyle = INKC;
  g.beginPath(); g.moveTo(170, 132); g.lineTo(170, 20); g.stroke(); g.beginPath(); g.moveTo(140, 20); g.lineTo(200, 20); g.stroke();
  g.fillStyle = "#3f8a8a"; g.beginPath(); g.roundRect(60, 130, 140, 100, 12); g.fill(); g.stroke();
  g.lineWidth = 5; for (const x of [95, 130, 165]) { g.beginPath(); g.moveTo(x, 140); g.lineTo(x, 220); g.stroke(); }
  g.fillStyle = "#3a3a40"; for (const x of [80, 180]) { g.beginPath(); g.arc(x, 238, 10, 0, Math.PI * 2); g.fill(); } };
const tasDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineWidth = 10; g.strokeStyle = INKC;
  g.fillStyle = "#8a7a5a"; g.beginPath(); g.roundRect(70, 90, 116, 140, 26); g.fill(); g.stroke();
  g.fillStyle = "#6a5a3a"; g.beginPath(); g.roundRect(88, 150, 80, 56, 12); g.fill(); g.lineWidth = 6; g.stroke(); };
const kelereng = (p: Pen) => { const g = p.g; for (const [x, y, c] of [[60, 200, "#2f6fd0"], [110, 210, "#d8392f"], [150, 196, "#2fa05a"], [190, 214, "#f0c43a"], [230, 204, "#8a4ac8"]] as const) {
  g.fillStyle = c; g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fill(); g.lineWidth = 4; g.strokeStyle = INKC; g.stroke(); } };
const tongkat = (p: Pen) => { const g = p.g; g.lineWidth = 10; g.strokeStyle = "#6a4a2e"; g.beginPath(); g.moveTo(128, 250); g.lineTo(128, 20); g.quadraticCurveTo(128, 0, 150, 6); g.stroke(); };
const sapu = (p: Pen) => { const g = p.g; g.lineWidth = 9; g.strokeStyle = "#6a4a2e"; g.beginPath(); g.moveTo(150, 10); g.lineTo(110, 190); g.stroke();
  g.fillStyle = "#c8a45a"; g.strokeStyle = INKC; g.lineWidth = 6; g.beginPath(); g.moveTo(100, 180); g.lineTo(130, 180); g.lineTo(160, 250); g.lineTo(70, 250); g.closePath(); g.fill(); g.stroke(); };

// ---------------- panggung ----------------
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
/** mouth opening from the narration audio, only while the character says the line */
const speak = (f: number): { say: number; shape: number } => ({ say: (TALK.say as number[])[Math.round(f)] ?? 0, shape: (TALK.shape as number[])[Math.round(f)] ?? 0 });
const SPEECH = { painem: [[482, 570]], dimas: [[749, 840]], ratna: [[1016, 1042], [1411, 1518]] } as Record<string, number[][]>;
const talk = (who: string, f: number) => { for (const [a, b] of SPEECH[who] ?? []) if (f >= a && f < b) return speak(f); return {}; };
const ex = (f: number, steps: [number, Expr][]): Expr => { let e = steps[0][1]; for (const [s, x] of steps) if (f >= s - 2) e = x; return e; };
/** sock cards: Dimas's striped pair and the village's colourful ones */
const sockDraw = (base: string, stripe: string) => (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.strokeStyle = INKC; g.lineWidth = 9;
  g.fillStyle = base; g.beginPath(); g.moveTo(70, 20); g.lineTo(150, 20); g.lineTo(150, 170); g.lineTo(220, 200); g.lineTo(215, 245); g.lineTo(70, 245); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = stripe; g.lineWidth = 16; for (const y of [55, 100, 145]) { g.beginPath(); g.moveTo(76, y); g.lineTo(144, y); g.stroke(); }
  g.strokeStyle = INKC; g.lineWidth = 6; g.beginPath(); g.moveTo(110, 4); g.lineTo(110, 22); g.stroke(); };
const SOCK_RED = sockDraw("#d8392f", "#f4f1ea"), SOCK_BLUE = sockDraw("#2f6fd0", "#f4f1ea");
const SOCKS = [["#f0c43a", "#d8392f"], ["#2fa05a", "#f4f1ea"], ["#ec7ab8", "#f4f1ea"], ["#8a4ac8", "#f0c43a"], ["#f08a3a", "#3a3a40"], ["#f4f1ea", "#3a6ad8"], ["#3a3a40", "#f4f1ea"]].map(([a, b]) => sockDraw(a, b));
const tvDraw = (ghost: boolean) => (p: Pen) => { const g = p.g;
  g.fillStyle = "#f6c890"; g.fillRect(0, 0, 512, 384); g.fillStyle = "#e8a070"; g.fillRect(0, 250, 512, 134);
  const fig = (x: number, body: string, a: number) => { g.globalAlpha = a; g.fillStyle = body; g.beginPath(); g.ellipse(x, 260, 52, 90, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#f2c8a0"; g.beginPath(); g.arc(x, 130, 46, 0, Math.PI * 2); g.fill(); g.fillStyle = "#2a1d16"; g.beginPath(); g.arc(x, 112, 46, Math.PI, 0); g.fill();
    g.fillStyle = "#2a1d16"; g.beginPath(); g.arc(x - 15, 135, 5, 0, 7); g.arc(x + 15, 135, 5, 0, 7); g.fill(); g.globalAlpha = 1; };
  if (ghost) { fig(178, "#c0504a", 0.45); fig(348, "#3a6ad8", 0.45); }
  fig(160, "#c0504a", 1); fig(330, "#3a6ad8", 1);
  if (!ghost) { g.fillStyle = "#e8454e"; g.beginPath(); g.moveTo(245, 110); g.bezierCurveTo(215, 70, 185, 110, 245, 150); g.bezierCurveTo(305, 110, 275, 70, 245, 110); g.fill(); }
  if (ghost) { g.fillStyle = "rgba(255,255,255,0.25)"; for (let y = 0; y < 384; y += 8) g.fillRect(0, y, 512, 3); }
  g.strokeStyle = "#1e2a30"; g.lineWidth = 18; g.strokeRect(0, 0, 512, 384); };
const fotoDraw = (p: Pen) => { const g = p.g; g.fillStyle = "#dfe8f0"; g.fillRect(0, 0, 256, 192);   // family photo: four smiling heads
  for (const [x, y, r, hc, sc] of [[60, 92, 30, "#1e1a1c", "#c0504a"], [128, 84, 32, "#2a2226", "#8a5a3a"], [192, 100, 24, "#1e1a1c", "#3a6ad8"], [150, 130, 18, "#1e1a1c", "#f0b030"]] as const) {
    g.fillStyle = sc; g.beginPath(); g.ellipse(x, y + r * 1.9, r * 1.1, r * 1.2, 0, 0, 7); g.fill();
    g.fillStyle = "#f2c8a0"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = hc; g.beginPath(); g.arc(x, y - r * 0.3, r, Math.PI, 0); g.fill();
    g.strokeStyle = "#2a1d16"; g.lineWidth = 3; g.beginPath(); g.arc(x, y + r * 0.2, r * 0.35, 0.2, Math.PI - 0.2); g.stroke(); }
  g.strokeStyle = "#c8962e"; g.lineWidth = 16; g.strokeRect(0, 0, 256, 192); };
const TV_CLEAR = tvDraw(false), TV_GHOST = tvDraw(true);
const sparkDraw = (p: Pen) => { const g = p.g; g.fillStyle = "#fff6b0"; g.strokeStyle = INKC; g.lineWidth = 6;
  g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, r = k % 2 ? 40 : 110; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); };
const signalDraw = (p: Pen) => { const g = p.g; g.lineCap = "round"; g.strokeStyle = "#fff6b0"; g.lineWidth = 16;
  for (const r of [60, 110, 160]) { g.beginPath(); g.arc(256, 300, r, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); }
  g.strokeStyle = INKC; g.lineWidth = 5; for (const r of [52, 68, 102, 118, 152, 168]) { g.beginPath(); g.arc(256, 300, r, Math.PI * 1.22, Math.PI * 1.78); g.stroke(); } };
const ideaDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round";   // thought bubble: the kos clothesline with only one sock, the other gone
  g.fillStyle = "#fffaf0"; g.strokeStyle = INKC; g.lineWidth = 12;
  g.beginPath(); g.ellipse(256, 210, 215, 180, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  for (const [x, y, r] of [[150, 420, 26], [110, 470, 15]] as const) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.lineWidth = 6; g.beginPath(); g.moveTo(90, 130); g.lineTo(420, 130); g.stroke();
  g.fillStyle = "#d8392f"; g.lineWidth = 7; g.beginPath(); g.moveTo(170, 130); g.lineTo(215, 130); g.lineTo(215, 230); g.lineTo(255, 248); g.lineTo(252, 275); g.lineTo(170, 275); g.closePath(); g.fill(); g.stroke();
  g.setLineDash([14, 12]); g.beginPath(); g.moveTo(300, 130); g.lineTo(345, 130); g.lineTo(345, 230); g.lineTo(385, 248); g.lineTo(382, 275); g.lineTo(300, 275); g.closePath(); g.stroke(); g.setLineDash([]);
  g.fillStyle = INKC; g.font = "bold 90px sans-serif"; g.textAlign = "center"; g.fillText("?", 340, 225); };
/** where Dimas hangs his socks: under the lowest crossbar, left of the mast */
const HANG: [number, number, number][] = [[ANT[0] - 0.42, ANT_Y - 0.2, ANT[1] + 0.03], [ANT[0] - 0.22, ANT_Y - 0.2, ANT[1] + 0.03]];
const DX = ANT[0] - 0.15, DZ = PAGAR_Z + 0.12;                 // Dimas standing on the pagar's top rail, under the antenna
const climbY = (f: number, up0: number, up1: number, dn0: number, dn1: number) => f < up0 ? 0 : f < up1 ? PAGAR_H * smooth((f - up0) / (up1 - up0)) : f < dn0 ? PAGAR_H : f < dn1 ? PAGAR_H * (1 - smooth((f - dn0) / (dn1 - dn0))) : 0;

export const stage = (id: number, f: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [], pot: "dry" };
  const s = SHOTS[id - 1], t = f / FPS;
  LNAME = s.light;
  findSun(cam, SUN);
  const sw = (a: number, k = 1) => 3 * Math.sin(t * 2.2 * k + a);
  const wob = (a: number) => ({ headTilt: sw(a) });
  const prop = (key: string, draw: (p: Pen) => void, x: number, y: number, z: number, w: number, h: number, cw = 256, ch = 256) => card(out, key, cw, ch, draw, x, y, z, w, h);
  const flutter = (k: number) => 7 * Math.sin(t * 3.1 + k * 1.7);
  const hangSocks = (from0: number, from1: number) => {
    if (f >= from0) card(out, "sock_r", 256, 256, SOCK_RED, HANG[0][0], HANG[0][1], HANG[0][2], 0.24, 0.24, false, flutter(0));
    if (f >= from1) card(out, "sock_b", 256, 256, SOCK_BLUE, HANG[1][0], HANG[1][1], HANG[1][2], 0.24, 0.24, false, flutter(1));
  };
  /** Dimas on the pagar: climbs up, reaches to the crossbar while hanging the socks, climbs down; the hand goes to the exact point under the bar */
  const dimasPagar = (o: Outfit, up0: number, up1: number, hang0: number, hang1: number, dn0: number, dn1: number, expr: Expr) => {
    const y = climbY(f, up0, up1, dn0, dn1), z = f < up0 || f >= dn1 ? DZ + 0.3 : DZ;
    let prop: Opt["prop"] = f < hang0 ? ["item", 12, 0] : undefined;
    if (f >= up0 && f < up1) prop = ["grab", ...onCard(cam, [DX, z], [DX - 0.15, PAGAR_H - y, PAGAR_Z])] as Opt["prop"];
    if (f >= hang0 && f < hang1) { const k = f < (hang0 + hang1) / 2 ? 0 : 1; prop = ["grab", ...onCard(cam, [DX, z], [HANG[k][0], HANG[k][1] + 0.12 - y, HANG[k][2]])] as Opt["prop"]; }
    put(out, cam, t, 1, "dimas", o, o === DIMAS ? "dimas" : "dimasp", [DX, y, z], { expr, look: -1, ...wob(1), prop, ...talk("dimas", f) }, 1, y > 0.05);
  };
  if (id <= 3) {
    // ---- blok pagi pertama (shot 1-3): gang, pagar dan antena Bu Ratna, jemuran kos, warung kopi; kamera meluncur, tanpa cut ----
    if (f < 214) dimasPagar(DIMAS, 72, 104, 112, 160, 186, 212, ex(f, [[0, "smile_closed"], [112, "whistle"], [165, "grin"]]));
    else {
      const w = trackAt([[214, DX, DZ + 0.3], [232, DX - 0.4, -1.6], [262, -5.6, -1.7], [300, -6.6, -5.3]], f);
      if (w.mv) go(out, cam, t, 1, "dimas", DIMAS, "dimas", [w.x, 0, w.z], [w.dx, w.dz], { expr: "whistle", rate: 1.6, stride: 1.0 });
      else if (f < 300) put(out, cam, t, 1, "dimas", DIMAS, "dimas", [w.x, 0, w.z], { expr: "smile_closed", look: -1, ...wob(1) });
    }
    hangSocks(112, 136);
    // two warga in the gang look up, puzzled
    for (let v = 0; v < 2; v++) put(out, cam, t, 3 + v, "warga", WARGA(v + 2), "wg" + v, [v ? -2.25 : -1.45, 0, v ? -1.25 : -1.4], { expr: ex(f, [[0, "smile_closed"], [150, "dazed"], [230, "shock"], [262, "dazed"]]), look: -1, headTilt: v ? 6 : -6 });
    // the kos jemuran: Rina with her basket, one red sock alone on the line
    put(out, cam, t, 6, "rina", RINA, "rina", [JEMURAN.x0 + 2.6, 0, JEMURAN.z + 0.55], { expr: ex(f, [[0, "smile_closed"], [285, "nervous"]]), look: 1, ...wob(6), prop: ["item", 11, 0] });
    card(out, "sock_r1", 256, 256, SOCK_RED, JEMURAN.x0 + 3.7, JEMURAN.y - 0.14, JEMURAN.z + 0.02, 0.26, 0.26, false, flutter(3));
    // warung kopi: Bu Painem whispers over her coffee, two warga lean in
    const bz = WARUNG.z1 + 0.58 + SEAT_DZ, bx = (WARUNG.x0 + WARUNG.x1) / 2;
    const qt = f >= 482 && f < 570;
    put(out, cam, t, 7, "painem", PAINEM, "painem", [bx - 1.1, 0, bz], { expr: qt ? "grin" : ex(f, [[0, "smile_closed"], [560, "laugh"]]), mode: "sit", seat: SEAT, look: 1, headTilt: qt ? 6 : -4 + sw(4), ...talk("painem", f), prop: ["item", 10, 0] });
    put(out, cam, t, 8, "warga", WARGA(1), "w1", [bx, 0, bz], { expr: ex(f, [[0, "smile_closed"], [440, "grin"], [560, "laugh"]]), mode: "sit", seat: SEAT, look: -1, headTilt: f >= 430 ? -7 : sw(5) });
    put(out, cam, t, 9, "warga", WARGA(0), "w0", [bx + 1.1, 0, bz], { expr: ex(f, [[0, "smile_closed"], [450, "smile"], [560, "laugh"]]), mode: "sit", seat: SEAT, look: -1, headTilt: f >= 440 ? -8 : sw(6) });
  } else if (id <= 8) {
    // ---- blok "suatu hari" (shot 4-8): pagar, teras, antena, ruang TV; satu waktu, kamera meluncur ----
    const pucat = f >= 698 && f < 860;
    const dEx = ex(f, [[0, "whistle"], [656, "shock"], [700, "nervous"], [860, "nervous"], [1016, "shock"], [1106, "shock"], [1160, "dazed"], [1411, "relief_open"], [1470, "laugh"]]);
    if (f < 760) { dimasPagar(pucat ? DIMAS_PUCAT : DIMAS, 600, 612, 618, 650, 722, 748, dEx); hangSocks(618, 634); }
    else {
      hangSocks(0, 0);
      const w = trackAt([[748, DX, DZ + 0.3], [770, -2.4, -1.75]], f);
      const o = pucat ? DIMAS_PUCAT : DIMAS;
      if (w.mv) go(out, cam, t, 1, "dimas", o, pucat ? "dimasp" : "dimas", [w.x, 0, w.z], [w.dx, w.dz], { expr: dEx, rate: 1.6, stride: 0.9 });
      else put(out, cam, t, 1, "dimas", o, pucat ? "dimasp" : "dimas", [w.x, 0, w.z], { expr: dEx, look: 1, ...wob(1), ...talk("dimas", f), headTilt: f >= 1106 && f < 1150 ? 0 : sw(1) });
      if (f >= 812 && f < 860) { const th = pop(f, 812, 9); card(out, "ide", 512, 512, ideaDraw, w.x - 0.6, 2.55, w.z, 0.85 * th, 0.85 * th, false); }
    }
    // Bu Ratna: out of the door with her remote (649), stern; looks up at the antenna; "Jangan diambil dulu"; later the gorengan, laughing
    const r = trackAt([[640, -0.6, RATNA.zf - 0.6], [652, -0.6, RATNA.zf + 0.2], [684, -1.85, -2.65]], f);
    const rEx = ex(f, [[0, "stern"], [895, "dazed"], [950, "neutral"], [1016, "stern"], [1042, "smile"], [1395, "smile"], [1411, "laugh"]]);
    const rProp: Opt["prop"] = f < 1240 ? ["item", 8, 0] : ["item", 9, 0];
    if (f >= 640) {
      if (r.mv) go(out, cam, t, 2, "ratna", RATNA_O, "ratna", [r.x, 0, r.z], [r.dx, r.dz], { expr: rEx, rate: 1.5, stride: 0.9, prop: rProp });
      else put(out, cam, t, 2, "ratna", RATNA_O, "ratna", [r.x, 0, r.z], { expr: rEx, look: -1, ...wob(2), ...talk("ratna", f), prop: rProp, headTilt: f >= 895 && f < 990 ? -10 : sw(2) });
    }
    // Rina comes along the gang with her basket and stands by Dimas
    const ri = trackAt([[690, -9.5, -1.2], [790, -3.55, -1.35]], f);
    if (ri.mv) go(out, cam, t, 6, "rina", RINA, "rina", [ri.x, 0, ri.z], [ri.dx, ri.dz], { expr: "smile_closed", rate: 1.6, stride: 1.0, prop: ["item", 11, 0] });
    else put(out, cam, t, 6, "rina", RINA, "rina", [ri.x, 0, ri.z], { expr: ex(f, [[0, "smile_closed"], [820, "nervous"], [1106, "shock"], [1411, "laugh"]]), look: 1, ...wob(6), prop: ["item", 11, 0] });
    // Mas Joko, the TV repairman, on the roof by the antenna: shakes his head at the clear picture
    const jz = ANT[1] - 0.2, jy = roofY(jz);
    const jw = trackAt([[1130, ANT[0] + 2.6, jz], [1172, ANT[0] + 0.78, jz], [1232, ANT[0] + 0.78, jz], [1262, ANT[0] + 2.8, jz]], f);
    if (f >= 1130 && f < 1262 && jw.mv) go(out, cam, t, 5, "joko", JOKO, "joko", [jw.x, jy, jw.z], [jw.dx, 0], { expr: "neutral", rate: 1.3, stride: 0.8 });
    if (f >= 1172 && f < 1232) {   // only while the narration speaks of the antenna: he checks the mast and shakes his head at the clear picture
      const hp = onCard(cam, [ANT[0] + 0.78, jz], [ANT[0] + 0.44, ANT_Y + 0.5 - jy, ANT[1]]);
      put(out, cam, t, 5, "joko", JOKO, "joko", [ANT[0] + 0.78, jy, jz], { expr: ex(f, [[0, "neutral"], [1170, "dazed"], [1225, "grin"]]), look: -1, prop: ["grab", hp[0], hp[1]], headTilt: f >= 1170 && f < 1230 ? 11 * Math.sin((f - 1170) * 0.35) : sw(5) }, 1, true);
    }
    // the TV picture: doubled before (1240-1262), clear after with a sparkle
    const sx = TV[0], sy = TV[1] + 0.35, sz = TV[2] + 0.24;
    out.fx.push({ key: f < 1262 ? "tv_ghost" : "tv_clear", cw: 512, ch: 384, draw: f < 1262 ? TV_GHOST : TV_CLEAR, x: sx, y: sy, z: sz, w: 0.7, h: 0.525, wall: true });
    if (f >= 1262 && f < 1290) { const k = pop(f, 1262, 6) * (1 - clamp01((f - 1280) / 10)); card(out, "spark", 256, 256, sparkDraw, sx + 0.25, sy + 0.12, sz + 0.05, 0.22 * k, 0.22 * k, false); }
    out.fx.push({ key: "foto", cw: 256, ch: 192, draw: fotoDraw, x: RATNA.x1 - 0.205, y: 1.8, z: -5.0, w: 0.74, h: 0.54, wall: true, rot: -Math.PI / 2 });
    // Pak Haji walks by and laughs
    const h = trackAt([[1395, -7.5, -1.2], [1462, -3.0, -1.45]], f);
    if (f >= 1395) { if (h.mv) go(out, cam, t, 4, "haji", HAJI, "haji", [h.x, 0, h.z], [h.dx, h.dz], { expr: "smile", rate: 1.4, stride: 0.9 });
      else put(out, cam, t, 4, "haji", HAJI, "haji", [h.x, 0, h.z], { expr: "laugh", look: -1, ...wob(4) }); }
  } else {
    // ---- sore: the antenna full of socks; warga bring theirs, Dafa his tiny one; Bu Ratna hands out gorengan ----
    const SP: [number, number][] = [[-0.62, 0], [0.08, 0], [0.3, 0], [0.52, 0], [-0.45, 1], [-0.22, 1], [0.2, 1], [0.4, 1], [-0.3, 2], [-0.1, 2], [0.14, 2], [0.3, 2]];
    SP.forEach(([dx, row], k) => {
      if (f >= 1600 + k * 7 || k < 3) card(out, "sock_v" + (k % SOCKS.length), 256, 256, SOCKS[k % SOCKS.length], ANT[0] + dx, ANT_Y - 0.2 + row * 0.5, ANT[1] + 0.04 + (k % 2) * 0.02, 0.22, 0.22, false, flutter(k + 2));
    });
    hangSocks(0, 0);
    const dEx = ex(f, [[0, "laugh"], [1825, "grin"], [1934, "laugh"]]);
    if (f < 1775) dimasPagar(DIMAS, -10, -5, 1700, 1740, 1748, 1774, dEx);
    else put(out, cam, t, 1, "dimas", DIMAS, "dimas", [DX, 0, DZ + 0.3], { expr: dEx, look: -1, ...wob(1) });
    put(out, cam, t, 2, "ratna", RATNA_O, "ratna", [-1.85, 0, -2.65], { expr: "laugh", look: -1, ...wob(2), prop: ["item", 9, 0] });
    put(out, cam, t, 3, "dafa", DAFA, "dafa", [-2.55, 0, -1.75], { expr: "laugh", look: -1, wave: f >= 1690 && f < 1745 ? 1 : undefined, ...wob(3) });
    if (f >= 1690 && f < 1745) card(out, "sock_dafa", 256, 256, SOCKS[2], -2.25, 1.55, -1.7, 0.16, 0.16, false, flutter(9));
    if (f >= 1745) card(out, "sock_dafa", 256, 256, SOCKS[2], ANT[0] + 0.1, ANT_Y - 0.17, ANT[1] + 0.06, 0.15, 0.15, false, flutter(9));
    put(out, cam, t, 6, "rina", RINA, "rina", [-3.75, 0, -1.4], { expr: "laugh", look: 1, ...wob(6), wave: f >= 1605 && f < 1660 ? 1 : undefined });
    put(out, cam, t, 7, "painem", PAINEM, "painem", [-0.9, 0, -1.3], { expr: "laugh", look: -1, ...wob(7), wave: f >= 1620 && f < 1675 ? 1 : undefined });
    put(out, cam, t, 4, "haji", HAJI, "haji", [0.3, 0, -0.6], { expr: "laugh", look: -1, ...wob(4) });
    for (let v = 0; v < 3; v++) put(out, cam, t, 8 + v, "warga", WARGA(v), "wc" + v, [-4.6 + v * 0.75, 0, -0.2 - (v % 2) * 0.4], { expr: v % 2 ? "grin" : "laugh", look: 1, ...wob(8 + v), wave: f >= 1630 + v * 12 && f < 1680 + v * 12 ? 1 : undefined });
    put(out, cam, t, 5, "joko", JOKO, "joko", [1.3, 0, -0.9], { expr: "grin", look: -1, ...wob(5) });
    if (f >= 1916) { const k = pop(f, 1916, 8); card(out, "sinyal", 512, 512, signalDraw, ANT[0] - 0.32, ANT_Y - 0.05, ANT[1] + 0.12, 0.55 * k, 0.55 * k, false); }
  }
  void smooth; void LIGHTS; void NOINK; void CARD_K; void cardShade; void blobMaterial; void bodyFront; void bodySide; void soldier; void townsfolk; void fxPuff; void fxContact; void PLACE;
  return out;
};
