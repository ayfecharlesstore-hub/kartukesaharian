// Our cast as lit flat sprites in the 3D world (template cast.ts infrastructure + the cast of this short).
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxContact, fxShadow, fxPuff, soldier, townsfolk,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import TALK from "../../../stories/bakso/audio/talk.json";
import { FPS, SHOTS, PLACE, V3, smooth, clamp01, camAt } from "./story";
import { POS, KAPUR_X, MANGGA, WARUNG, CART_MANGGA } from "./layout";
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
  /** move the card this many metres toward the lens (kept the same size on screen): the body's thickness, so a thing just behind the person never cuts through the flat card */
  nudge?: number;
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
/** Pak Slamet's hands on the two grips of the 3D cart's handle (cart3d.ts: crossbar at local x -1.17, z +-0.27, 0.93 m up) */
const pushProp = (cam: CamInfo, me: [number, number], cx: number, cz: number, dir: [number, number]): FrontOpts["prop"] => {
  const gx = cx - dir[0] * 1.17, gz = cz - dir[1] * 1.17, px = -dir[1], pz = dir[0];
  const a = onCard(cam, me, [gx + px * 0.33, 0.935, gz + pz * 0.33]), b = onCard(cam, me, [gx - px * 0.33, 0.935, gz - pz * 0.33]);
  return ["push", a[0], a[1], b[0], b[1]];
};
export type CartPose = { x: number; z: number; dx: number; dz: number; roll: number; sim: boolean };
export type Stage = { places: Place[]; fx: FxPlace[]; cart?: CartPose };
// ---------------- tokoh ----------------
const RT: Outfit = { jacket: "#8a5a2e", pants: "#1e1a1c", boots: "#5a3b2a", hat: "peci", cap: "#1e1a1c", moustache: "#1e1a1c", skin: SKINS[2], buttons: "#e8c45a", build: "stout" };
const SLAMET: Outfit = { jacket: "#f4f1ea", dress: "#2f6fd0", pants: "#3d4466", boots: "#2a1d16", hat: "cap", cap: "#8a8e98", skin: SKINS[3] };
const BURT: Outfit = { jacket: "#3f8a52", dress: "#8a5a3a", pants: "#5a3b2a", boots: "#3a2a20", hat: "hair", hair: "#2a1d16", skin: SKINS[1], build: "stout" };
const DARMI: Outfit = { jacket: "#f0a0b8", dress: "#f6c0d0", pants: "#c86a8a", boots: "#5a3b2a", hat: "hair", hair: "#1e1a1c", skin: SKINS[2], build: "stout" };
const BIMO: Outfit = { jacket: "#f0c43a", pants: "#2f6fd0", boots: "#2a1d16", hat: "hair", hair: "#1e1a1c", build: "kid", skin: SKINS[3] };
const KID2: Outfit = { jacket: "#d8392f", pants: "#3d4466", boots: "#2a1d16", hat: "hair", hair: "#1e1a1c", build: "kid", skin: SKINS[2] };
const HAJI: Outfit = { jacket: "#f4f1ea", dress: "#3d6a5a", pants: "#3d6a5a", boots: "#3a2a20", hat: "peci", cap: "#f4f1ea", moustache: "#e8e4dc", skin: SKINS[1] };
const RINA: Outfit = { jacket: "#f07a2a", pants: "#3a5a8a", boots: "#f4f1ea", hat: "hair", hair: "#1e1a1c", skin: SKINS[1] };
const WARGA = (v: number): Outfit => ({ jacket: ["#3d6a8a", "#8a4a3a", "#5a8a3a", "#c8a06a"][v % 4], dress: v % 2 ? "#a86a8a" : undefined, pants: "#3d4440", boots: "#2a1d16", hat: v % 3 === 0 ? "cap" : "hair", cap: "#3d4466", hair: "#1e1a1c", skin: SKINS[v % 4] });
/** every name a shot must show (check_frames.mjs projects these through the camera); REQ_FROM = only from that frame on */
export const REQUIRED: Record<number, string[]> = {
  1: ["slamet"], 2: ["rt"], 3: ["slamet"], 4: ["slamet"], 5: ["rt"], 6: ["slamet"], 7: ["slamet"], 8: ["rt", "slamet"],
  9: ["haji"], 10: ["slamet", "rt"],
};
export const REQ_FROM: Record<number, number> = { 3: 700, 4: 880, 9: 2560 };

const FRONT = { side: false, mirror: false };
type Opt = { face?: [number, number]; expr: Expr; say?: number; shape?: number; look?: number; facing?: -1 | 0 | 1; wave?: number; headTilt?: number; tilt?: number; mode?: FrontOpts["mode"]; phase?: number; prop?: FrontOpts["prop"]; seat?: number };
/** sitting on a 48 cm bench: torso bottom 195 design units above the soles (hip on the seat, feet on the floor); the card stands at the front edge of the seat */
const SEAT = 195, SEAT_DZ = 0.26;
const put = (out: Stage, cam: CamInfo, t: number, i: number, who: string, o: Outfit, okey: string, p: V3, opt: Opt, scale = 1, noBlob = false) => {
  const fo: FrontOpts = { mode: opt.mode ?? "stand", expr: opt.expr, look: opt.look ?? 0, facing: opt.facing ?? 0, wave: opt.wave,
    headTilt: opt.headTilt ?? 0, tilt: opt.tilt ?? 0, phase: opt.phase ?? 0, blink: lidAt(t, i), say: opt.say, shape: opt.shape, prop: opt.prop, seat: opt.seat };
  // facing a known way (face = world direction): side / back drawing when the camera is beside or behind them
  const v = opt.face && opt.mode !== "sit" ? viewOf(cam, p[0], p[2], opt.face[0], opt.face[1]) : FRONT;
  const pl = person(cam, { i, o, okey }, p[0], p[1], p[2], v, fo, { mode: "stand", expr: opt.expr, blink: lidAt(t, i) }, scale) as Place; pl.who = who; if (who === "slamet") pl.nudge = 0.22; pl.h = (opt.mode === "sit" ? 1.25 : o.build === "kid" ? 1.4 : 1.95) * 1;
  out.places.push(pl);
  if (!noBlob) blob(out, p[0], p[1], p[2], scale);
};
/** a walker or runner: side view when crossing the camera's view, front view when coming at it */
const go = (out: Stage, cam: CamInfo, t: number, i: number, who: string, o: Outfit, okey: string, p: V3, dir: [number, number], opt: { expr?: Expr; rate?: number; ph0?: number; stride?: number; scale?: number; prop?: FrontOpts["prop"] } = {}) => {
  const v = viewOf(cam, p[0], p[2], dir[0], dir[1]), rate = opt.rate ?? 2;
  const ph = Math.round((((t * rate + (opt.ph0 ?? 0)) % 1) + 1) % 1 * 8) / 8, ex = opt.expr ?? "neutral";
  const fo: FrontOpts = { mode: "march", expr: ex, phase: ph, blink: lidAt(t, i), prop: opt.prop };
  const so: SideOpts = { mode: "march", expr: ex, phase: ph, stride: (opt.stride ?? 1.3) * Math.max(0.45, v.fs), blink: lidAt(t, i) };
  if (Array.isArray(opt.prop) && opt.prop[0] === "push") {   // side view: hands on the handle grips (mirrored cards flip canvas x)
    const hx = (opt.prop[1] + opt.prop[3]) / 2, hy = (opt.prop[2] + opt.prop[4]) / 2;
    so.hand = [Math.round(v.mirror ? 600 - hx : hx), Math.round(hy)];
  }
  const bob = Math.abs(Math.sin((t * rate + (opt.ph0 ?? 0)) * Math.PI * 2)) * 0.04;
  const sc = opt.scale ?? 1;
  const pl = person(cam, { i, o, okey }, p[0], p[1] + bob, p[2], v, fo, so, sc) as Place; pl.who = who; if (who === "slamet") pl.nudge = 0.22; pl.h = o.build === "kid" ? 1.4 : 1.95;
  out.places.push(pl);
  blob(out, p[0], p[1], p[2], sc);
};
const card = (out: Stage, key: string, cw: number, ch: number, draw: (p: Pen) => void, x: number, y: number, z: number, w: number, h: number, soft = false, rot = 0) =>
  out.fx.push({ key, cw, ch, draw, x, y, z, w, h, soft, rot });
const pop = (f: number, f0: number, n = 7) => { const u = clamp01((f - f0) / n); return u < 1 ? Math.max(0.05, 1.18 * Math.sin(u * Math.PI * 0.5)) : 1; };

// ---------------- kartu efek (benda) ----------------
/** the blue bakso cart, seen from the side: glass case with bakso and noodles, steaming pot, big wheels, bell; sim = laminated card on the glass */
const gerobak = (sim: boolean) => (p: Pen) => { const g = p.g; const L = 9;
  g.lineJoin = "round"; g.lineWidth = L; g.strokeStyle = INKC;
  const rect = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); };
  rect(40, 200, 360, 170, "#2f6fd0");                                   // body
  for (let i = 0; i < 4; i++) { g.lineWidth = 3; g.beginPath(); g.moveTo(60 + i * 90, 210); g.lineTo(60 + i * 90, 360); g.stroke(); } g.lineWidth = L;
  g.fillStyle = "rgba(210,236,246,0.85)"; g.fillRect(70, 80, 300, 120); g.strokeRect(70, 80, 300, 120);   // glass case
  for (let i = 0; i < 7; i++) { g.fillStyle = "#c8a070"; g.beginPath(); g.arc(100 + i * 22, 180, 11, 0, Math.PI * 2); g.fill(); g.lineWidth = 3; g.stroke(); }
  g.strokeStyle = "#f0d070"; g.lineWidth = 5; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(270 + i * 12, 190); g.bezierCurveTo(260 + i * 12, 150, 290 + i * 12, 130, 275 + i * 12, 110); g.stroke(); }
  g.strokeStyle = INKC; g.lineWidth = L;
  rect(60, 60, 320, 22, "#f0c43a");                                     // roof board
  g.fillStyle = "#d8392f"; g.font = "bold 26px 'DejaVu Sans', sans-serif"; g.textAlign = "center"; g.fillText("BAKSO", 220, 248);
  g.fillStyle = "#c8ccd4"; g.beginPath(); g.ellipse(420, 230, 46, 18, 0, 0, Math.PI * 2); g.fill(); g.stroke(); // pot
  g.fillRect(374, 230, 92, 90); g.strokeRect(374, 230, 92, 90);
  g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 6; for (const dx of [-18, 0, 18]) { g.beginPath(); g.moveTo(420 + dx, 205); g.bezierCurveTo(400 + dx, 175, 440 + dx, 150, 420 + dx, 120); g.stroke(); }
  g.strokeStyle = INKC; g.lineWidth = L;
  for (let i = 0; i < 4; i++) { g.fillStyle = "#fbfaf6"; g.beginPath(); g.ellipse(120 + i * 6, 196 - i * 6, 34, 9, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 3; g.stroke(); } g.lineWidth = L;
  for (const x of [110, 330]) { g.fillStyle = "#3a3a40"; g.beginPath(); g.arc(x, 380, 52, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = "#c8ccd4"; g.beginPath(); g.arc(x, 380, 18, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.beginPath(); g.moveTo(40, 230); g.lineTo(-4 + 10, 200); g.stroke(); rect(4, 190, 14, 22, "#5a3a26");   // handle
  g.fillStyle = "#e8c45a"; g.beginPath(); g.arc(22, 178, 10, 0, Math.PI * 2); g.fill(); g.lineWidth = 4; g.stroke();
  if (sim) { g.lineWidth = 4; rect(250, 100, 92, 62, "#f6e9a8"); rect(258, 108, 26, 36, "#9ac0e0"); g.fillStyle = INKC; g.font = "bold 18px 'DejaVu Sans', sans-serif"; g.fillText("SIM", 312, 132); }
};
const laptop = (p: Pen) => { const g = p.g; g.lineWidth = 7; g.strokeStyle = INKC; g.fillStyle = "#c8ccd4"; g.fillRect(40, 150, 176, 20); g.strokeRect(40, 150, 176, 20);
  g.fillStyle = "#3a3a40"; g.beginPath(); g.moveTo(60, 150); g.lineTo(80, 60); g.lineTo(200, 60); g.lineTo(196, 150); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#9ac0e0"; g.fillRect(88, 70, 100, 66); };
const kelereng = (p: Pen) => { const g = p.g; for (const [x, y, c] of [[60, 200, "#2f6fd0"], [110, 210, "#d8392f"], [150, 196, "#2fa05a"], [190, 214, "#f0c43a"], [230, 204, "#8a4ac8"]] as const) {
  g.fillStyle = c; g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fill(); g.lineWidth = 4; g.strokeStyle = INKC; g.stroke(); } };
const tongkat = (p: Pen) => { const g = p.g; g.lineWidth = 10; g.strokeStyle = "#6a4a2e"; g.beginPath(); g.moveTo(128, 250); g.lineTo(128, 20); g.quadraticCurveTo(128, 0, 150, 6); g.stroke(); };
const nomor = (p: Pen) => { const g = p.g; g.fillStyle = "#fffaf0"; g.fillRect(60, 70, 136, 100); g.lineWidth = 6; g.strokeStyle = INKC; g.strokeRect(60, 70, 136, 100); g.fillStyle = "#d8392f"; g.font = "bold 60px 'DejaVu Sans', sans-serif"; g.textAlign = "center"; g.fillText("01", 128, 142); };
const flash = (p: Pen) => { const g = p.g; const gr = g.createRadialGradient(128, 128, 2, 128, 128, 124);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,255,240,0.6)"); gr.addColorStop(1, "rgba(255,255,240,0)"); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); };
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
const yearCard = (p: Pen) => { const g = p.g; paper(g, 40, 40, 420, 420, "#fffaf0");
  g.fillStyle = "#2f6fd0"; g.beginPath(); g.roundRect(47, 47, 406, 110, [28, 28, 0, 0]); g.fill();
  txt(g, "PERPANJANG", 250, 104, 56, "#fffaf0"); txt(g, "1x", 250, 255, 130, "#d8392f"); txt(g, "SETAHUN", 250, 385, 70); };
const bowlCard = (p: Pen) => { const g = p.g; paper(g, 40, 40, 420, 420, "#fffaf0");
  g.fillStyle = "#fbfaf6"; g.beginPath(); g.moveTo(120, 150); g.lineTo(380, 150); g.lineTo(330, 270); g.lineTo(170, 270); g.closePath(); g.fill(); g.lineWidth = 10; g.strokeStyle = INKC; g.stroke();
  g.fillStyle = "#d8392f"; g.beginPath(); g.arc(250, 205, 22, 0, Math.PI * 2); g.fill();
  for (const dx of [-60, -20, 20, 60]) { g.fillStyle = "#c8a070"; g.beginPath(); g.arc(250 + dx, 140, 22, 0, Math.PI * 2); g.fill(); g.lineWidth = 5; g.stroke(); }
  txt(g, "1 MANGKUK", 250, 335, 66, "#d8392f"); txt(g, "+ TETELAN", 250, 410, 58); };
/** the twist: the laminated card up close (kind 0 = "Surat Izin Mengemudi?", 1 = "Surat Izin MANGKAL!") */
const simCard = (kind: number) => (p: Pen) => { const g = p.g;
  paper(g, 20, 110, 460, 290, "#f6e9a8");
  g.fillStyle = "#9ac0e0"; g.fillRect(48, 150, 120, 150); g.lineWidth = 6; g.strokeStyle = INKC; g.strokeRect(48, 150, 120, 150);
  g.fillStyle = "#e0a878"; g.beginPath(); g.arc(108, 205, 34, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = "#8a8e98"; g.fillRect(74, 168, 68, 14);
  txt(g, "SIM", 320, 175, 86, "#2f6fd0");
  if (kind === 0) { txt(g, "Surat Izin", 320, 248, 40); txt(g, "Mengemudi?", 320, 300, 44, "#8a8e98"); }
  else { txt(g, "Surat Izin", 320, 248, 40); txt(g, "MANGKAL!", 320, 304, 56, "#d8392f"); }
  txt(g, "GEROBAK BAKSO PAK SLAMET", 250, 370, 26); };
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
const SPEECH = { rt: [[375, 465], [1173, 1386], [1709, 1798], [2755, 2883]], slamet: [[2667, 2725]] } as Record<string, number[][]>;
const talk = (who: string, f: number) => { for (const [a, b] of SPEECH[who] ?? []) if (f >= a && f < b) return speak(f); return {}; };
const ex = (f: number, steps: [number, Expr][]): Expr => { let e = steps[0][1]; for (const [s, x] of steps) if (f >= s - 2) e = x; return e; };

type WPt = [number, number, number];
/** the cart's route: arrive and stop at the pos ronda; to the mango tree for the exam; the exam back to the chalk line; (dusk) parked under the tree */
const CART: WPt[] = [[0, -20, 0.3], [372, -3.6, 0.3], [1195, -3.6, 0.3], [1300, 4.5, 0.3], [1345, 4.5, -4.0], [1420, 4.5, -4.0], [1525, 4.5, 0.2], [1642, KAPUR_X + 0.85, 0.3]];
/** which way the cart points (x, z), for the pusher behind it: look a few frames back along the route */
const cartDir = (f: number): [number, number] => {
  for (let k = 0; k < 3000; k += 4) { const a = trackAt(CART, f - k), b = trackAt(CART, f - k - 4); const dx = a.x - b.x, dz = a.z - b.z, l = Math.hypot(dx, dz);
    if (l > 0.01) return [dx / l, dz / l]; }
  return [1, 0];
};
const steam = (p: Pen) => { const g = p.g; g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineWidth = 14; g.lineCap = "round";
  for (const dx of [-40, 0, 40]) { g.beginPath(); g.moveTo(128 + dx, 240); g.bezierCurveTo(100 + dx, 180, 156 + dx, 120, 128 + dx, 40); g.stroke(); } };
/** metres the cart has rolled by frame f (turns the wheels) */
const cartRoll = (f: number) => { let d = 0; for (let k = 2; k <= f; k += 2) { const a = trackAt(CART, k), b = trackAt(CART, k - 2); d += Math.hypot(a.x - b.x, a.z - b.z); } return d; };
/** spoon on the bowl for "Ting! Ting!": wind up over 6 frames, strike ON the word frame, rebound over 4 */
const tapAt = (f: number) => { let k = 0; for (const h of [1817, 1841]) { const d = f - h; if (d >= -6 && d <= 0) k = Math.max(k, 1 + d / 6); else if (d > 0 && d <= 4) k = Math.max(k, 1 - d / 4); } return Math.round(k * 10) / 10; };
export const stage = (id: number, f: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1], t = f / FPS;
  LNAME = s.light;
  findSun(cam, SUN);
  const sw = (a: number, k = 1) => 3 * Math.sin(t * 2.2 * k + a);
  const wob = (a: number) => ({ headTilt: sw(a) });
  const H = PLACE.kampung;
  const prop = (key: string, draw: (p: Pen) => void, x: number, y: number, z: number, w: number, h: number, cw = 256, ch = 256) => card(out, key, cw, ch, draw, x, y, z, w, h);
  if (s.light === "dusk") for (const [x, y, z] of LAMPS) out.fx.push({ key: "halo", cw: 256, ch: 256, draw: halo, x: H + x, y, z, w: 1.6, h: 1.6, soft: true });
  if (s.day === 1) {
    // ---- sore itu: gerobak masuk, diberhentikan, difoto, ujian praktik, kartu SIM ----
    const c = trackAt(CART, f), dir = cartDir(f);
    out.cart = { x: H + c.x, z: c.z, dx: dir[0], dz: dir[1], roll: cartRoll(f), sim: f >= 2030 };
    card(out, "steam", 256, 256, steam, H + c.x + dir[0] * 0.44, 1.75, c.z + dir[1] * 0.44, 0.5, 0.55, true);
    const sx = c.x - dir[0] * 1.38, sz = c.z - dir[1] * 1.38;     // Pak Slamet behind the handle
    const sex = ex(f, [[0, "smile"], [330, "shock"], [692, "nervous"], [1409, "stern"], [1640, "relief_open"], [1817, "grin"], [2104, "shock"], [2226, "laugh"]]);
    const sp: FrontOpts["prop"] = f >= 975 && f < 1190 ? ["item", 3, 0] : f >= 1800 && f < 1915 ? ["item", 4, tapAt(f)] : f >= 2000 ? ["item", 2, 0] : null;
    if (c.mv) go(out, cam, t, 2, "slamet", SLAMET, "slamet", [sx, 0, sz], dir, { expr: sex, rate: c.sp > 1.5 ? 2.2 : 1.6, stride: 1.0, prop: pushProp(cam, [sx, sz], H + c.x, c.z, dir) });
    else put(out, cam, t, 2, "slamet", SLAMET, "slamet", [sx, 0, sz], { expr: sex, look: 1, ...wob(2), prop: sp, ...talk("slamet", f) });
    // Pak RT in front of the pos ronda; walks up to hand over the card
    // ... and goes round to photograph: A = Pak Slamet (from the west), B = the cart (from its north-west corner), C = the bowl
    const rt = trackAt([[0, H - 2.0, 1.45], [700, H - 2.0, 1.45], [745, H - 5.0, 1.3], [790, H - 6.5, 0.35], [940, H - 6.5, 0.35], [958, H - 5.9, -0.75],
      [995, H - 5.9, -0.75], [1008, H - 6.2, -0.05], [1235, H - 6.2, -0.05], [1360, H - 0.6, 1.5], [1950, H - 0.6, 1.5], [1985, H + 2.0, 1.35]], f);
    // where Pak RT faces while photographing, and what each flash lights
    const shoot: [number, number, [number, number], [number, number, number]][] = [
      [820, 945, [1, 0], [sx, 1.45, sz]], [945, 1000, [2.3, 1.05], [H - 3.6, 1.05, 0.3]], [1000, 1080, [1.25, 0.35], [sx - 0.15, 1.15, sz]]];
    const sh = shoot.find(([a, b]) => f >= a && f < b);
    const rex = ex(f, [[0, "smile_closed"], [317, "stern"], [865, "stern"], [1173, "stern"], [1640, "smile"], [1709, "grin"], [1977, "smile"], [2226, "laugh"]]);
    const rp: FrontOpts["prop"] = f >= 862 && f < 1075 ? ["item", 1, 0] : f >= 1955 && f < 1998 ? ["item", 2, 0] : null;
    if (rt.mv) go(out, cam, t, 1, "rt", RT, "rt", [rt.x, 0, rt.z], [rt.dx, rt.dz], { expr: rex, rate: 1.6 });
    else put(out, cam, t, 1, "rt", RT, "rt", [rt.x, 0, rt.z], { face: sh ? sh[2] : undefined, expr: rex, look: -1, ...wob(1), ...talk("rt", f), prop: rp, wave: f >= 326 && f < 470 && !rp ? 1 : undefined });
    // flash: a burst at the phone (in front of Pak RT's face, toward the subject) and a glow on what is being photographed
    for (const fl of [923, 963, 1054]) if (f >= fl - 1 && f < fl + 4 && sh) {
      const l = Math.hypot(sh[2][0], sh[2][1]), fx = sh[2][0] / l, fz = sh[2][1] / l, k = f < fl + 2 ? 1 : 0.55;
      out.fx.push({ key: "flash", cw: 256, ch: 256, draw: flash, x: rt.x + fx * 0.32, y: 1.72, z: rt.z + fz * 0.32, w: 0.7 * k, h: 0.7 * k, soft: true });
      out.fx.push({ key: "flash", cw: 256, ch: 256, draw: flash, x: sh[3][0] - fx * 0.3, y: sh[3][1], z: sh[3][2] - fz * 0.3, w: 1.7 * k, h: 1.7 * k, soft: true });
    }
    // the kids at their marbles; Bimo runs over to copy Pak RT
    const bimo = trackAt([[0, H - 11.2, 1.0], [140, H - 11.2, 1.0], [165, H - 11.4, 1.55], [520, H - 11.4, 1.55], [610, H - 1.2, 0.95]], f);
    const bex = ex(f, [[0, "grin"], [627, "stern"], [710, "grin"], [1546, "nervous"], [1655, "laugh"], [2226, "laugh"]]);
    if (bimo.mv) go(out, cam, t, 5, "bimo", BIMO, "bimo", [bimo.x, 0, bimo.z], [bimo.dx, bimo.dz], { expr: bex, rate: 2.6 });
    else put(out, cam, t, 5, "bimo", BIMO, "bimo", [bimo.x, 0, bimo.z], { expr: bex, mode: f < 520 ? "sit" : "stand", look: 1, ...wob(5), wave: f >= 627 && f < 720 ? 1 : undefined });
    const k2 = trackAt([[0, H - 10.6, 0.6], [140, H - 10.6, 0.6], [165, H - 10.6, 1.4]], f);
    put(out, cam, t, 6, "anak", KID2, "kid2", [k2.x, 0, k2.z], { expr: "grin", mode: "sit", look: -1, ...wob(6) });
    prop("kelereng", kelereng, H - 10.9, 0.12, f < 150 ? 0.8 : 1.5, 0.6, 0.6);
    // neighbours come out: Ibu Darmi with her empty bowl, Bu RT, two from the warung kopi; Pak Haji watches the exam
    const dm = actor(out, cam, f, 3, "darmi", DARMI, "darmi", [[0, H - 7.3, -2.4], [512, H - 7.3, -2.4], [535, H - 7.0, -1.2], [575, H - 6.6, 1.95]],
      ex(f, [[0, "neutral"], [565, "grin"], [1546, "nervous"], [1655, "smile"], [2226, "laugh"]]), { look: 1, ...wob(3), prop: ["item", 0, 0] });
    void dm;
    actor(out, cam, f, 4, "burt", BURT, "burt", [[0, H - 5.6, 2.4], [515, H - 5.6, 2.4], [580, H - 3.0, 1.95]], ex(f, [[0, "neutral"], [600, "smile_closed"], [2226, "laugh"]]), { look: 1, ...wob(4) });
    for (let v = 0; v < 2; v++) {
      const wz = WARUNG.z1 + 0.58 + 0.26;
      const w = trackAt([[0, H - 15.6 + v * 1.4, wz], [508, H - 15.6 + v * 1.4, wz], [600, v ? H - 1.9 : H - 9.6, v ? -1.75 : -1.2]], f);
      const wex = ex(f, [[0, "smile_closed"], [520, "shock"], [700, "grin"], [1546, "nervous"], [1660, "smile"], [2226, "laugh"]]);
      if (w.mv) go(out, cam, t, 8 + v, "warga", WARGA(v), "w" + v, [w.x, 0, w.z], [w.dx, w.dz], { expr: wex, rate: 2 });
      else put(out, cam, t, 8 + v, "warga", WARGA(v), "w" + v, [w.x, 0, w.z], { expr: wex, mode: f < 508 ? "sit" : "stand", seat: f < 508 ? SEAT : undefined, look: 1, ...wob(8 + v) });
    }
    put(out, cam, t, 7, "haji", HAJI, "haji", [H + 7.2, 0, -1.2], { expr: f > 1650 ? "smile" : "smile_closed", look: -1, headTilt: f > 1660 && f < 1700 ? 10 : sw(7) });
    prop("tongkat", tongkat, H + 7.55, 0.6, -1.1, 0.5, 1.2);
    // Mbak Rina at the pos ronda with her laptop (printing + laminating)
    put(out, cam, t, 10, "rina", RINA, "rina", [H - 2.3, 0, POS.z0 + 0.35], { expr: ex(f, [[0, "neutral"], [1950, "smile"]]), mode: "sit", seat: 228, look: 1, ...wob(10) });
    prop("laptop", laptop, H - 1.6, 0.74, POS.z0 + 0.5, 0.5, 0.5);
    front(out, id, f, "sim0", simCard(0), 2062, 2168, 0.42, 0.45);
    front(out, id, f, "sim1", simCard(1), 2168, 2262, 0.42, 0.45);
  } else {
    // ---- menjelang malam: gerobak resmi mangkal di bawah pohon mangga ----
    const M = MANGGA, C = CART_MANGGA;
    out.cart = { x: H + C[0], z: C[1], dx: 1, dz: 0, roll: 0, sim: true };
    card(out, "steam", 256, 256, steam, H + C[0] + 0.44, 1.75, C[1], 0.5, 0.55, true);
    put(out, cam, t, 2, "slamet", SLAMET, "slamet", [H + C[0] + 1.25, 0, C[1] + 0.2], { expr: ex(f, [[0, "grin"], [2667, "smile"], [2755, "laugh"]]), look: -1, ...wob(2), ...talk("slamet", f), prop: ["item", 3, 0], face: f >= 2667 ? undefined : [0.1, 1] });
    put(out, cam, t, 7, "haji", HAJI, "haji", [H + M.x - 1.4, 0, M.z + 1.2 + SEAT_DZ], { expr: ex(f, [[0, "smile_closed"], [2590, "smile"], [2860, "laugh"]]), mode: "sit", seat: SEAT, look: -1, headTilt: f > 2595 && f < 2630 ? 9 : sw(7) });
    const rtd = trackAt([[0, H + 4.2, -6.3], [2600, H + 4.2, -6.3], [2615, H + 4.35, -7.25], [2645, H + 5.6, -7.3]], f);   // steps up to Pak Slamet for the last exchange
    if (rtd.mv) go(out, cam, t, 1, "rt", RT, "rt", [rtd.x, 0, rtd.z], [rtd.dx, rtd.dz], { expr: "smile", rate: 1.6 });
    else put(out, cam, t, 1, "rt", RT, "rt", [rtd.x, 0, rtd.z], { expr: ex(f, [[0, "smile"], [2755, "laugh"], [2900, "grin"]]), look: 1, ...wob(1), ...talk("rt", f) });
    const queue: [string, Outfit, string, number, number, FrontOpts["prop"]][] = [
      ["darmi", DARMI, "darmi", 7.3, -5.1, ["item", 0, 0]], ["bimo", BIMO, "bimo", 7.4, -4.45, null], ["warga", WARGA(0), "w0", 7.5, -3.35, null], ["warga", WARGA(1), "w1", 7.6, -2.65, null]];
    queue.forEach(([who, o, key, x, z, pr], q) => put(out, cam, t, 3 + q, who, o, key, [H + x, 0, z], { expr: f > 2830 ? "laugh" : "grin", look: 1, ...wob(3 + q), prop: pr, face: [0, -1] }));
    // Bu RT beside the queue hands out the numbers: the "01" card in her hand, then passed to Ibu Darmi at the head of the line
    const g = clamp01((f - 2548) / 18), np: [number, number, number] = [H + 8.0 - 0.45 * g, 1.18 - 0.04 * g, -4.2 - 0.7 * g];
    const hand = f >= 2525 && f < 2568 ? onCard(cam, [H + 8.35, -4.2], np) : null;
    put(out, cam, t, 9, "burt", BURT, "burt", [H + 8.35, 0, -4.2], { expr: "smile", look: -1, ...wob(9), face: [-1, 0], prop: hand ? ["grab", hand[0], hand[1]] : null });
    if (f >= 2525) prop("nomor", nomor, np[0], np[1], np[2], 0.3, 0.3);
    put(out, cam, t, 10, "rina", RINA, "rina", [H + 9.3, 0, -6.2], { expr: "grin", look: -1, ...wob(10) });
    front(out, id, f, "tahun", yearCard, 2748, 2815, 0.3, 0.55);
    front(out, id, f, "mangkuk", bowlCard, 2811, 2895, 0.3, 0.55);
  }
  void smooth; void LIGHTS; void NOINK; void CARD_K; void cardShade; void blobMaterial; void bodyFront; void bodySide; void soldier; void townsfolk; void fxPuff; void fxContact;
  return out;
};
