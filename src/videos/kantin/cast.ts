// Our cast as lit flat sprites in the 3D world (template cast.ts infrastructure + the cast of this short).
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxContact, fxShadow, fxPuff, fxNote, soldier, townsfolk,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import TALK from "../../../stories/kantin/audio/talk.json";
import { FPS, SHOTS, PLACE, V3, smooth, clamp01, camAt } from "./story";
import { CURB, SRI_AT, BUY_AT, HIDE, BENCH } from "./layout";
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
const onCard = (cam: CamInfo, c: [number, number], q: [number, number, number], base = TR): [number, number] => {
  const P = cam.pos, nx = P.x - c[0], nz = P.z - c[1];
  const dx = q[0] - P.x, dy = q[1] - P.y, dz = q[2] - P.z;
  const t = ((c[0] - P.x) * nx + (c[1] - P.z) * nz) / (dx * nx + dz * nz || 1e-6);
  const X = P.x + t * dx, Y = P.y + t * dy, Z = P.z + t * dz;
  const lat = (X - c[0]) * cam.right.x + (Z - c[1]) * cam.right.z;
  return [Math.round(300 + lat / SU), Math.round(975 - (Y - base) / SU)];
};
export type Stage = { places: Place[]; fx: FxPlace[]; pot: "dry" | "green" | "sprout";
  /** unused here (world.ts keeps the hidden cart and gate) */
  cart: { x: number; z: number; dx: number; dz: number; roll: number; left: number } | null; gate: number };
// ---------------- tokoh (sesuai naskah) ----------------
/** Bu Sri, ibu kantin: stout, maroon kerudung, brown batik dress, white apron */
const SRI: Outfit = { jacket: "#b8642e", dress: "#b8642e", pattern: "batik", apron: "#f4f1ea", pants: "#6a3a26", boots: "#4a3020", hat: "kerudung", cap: "#8a2f4a", skin: SKINS[2], build: "stout" };
/** SD uniform: white shirt, red shorts / skirt */
const KIDB = (hair: string, skin: string, more: Partial<Outfit> = {}): Outfit => ({ jacket: "#f6f3ea", pants: "#c8392f", boots: "#2a1d16", hat: "hair", hair, skin, build: "kid", ...more });
/** Dimas: the clever one, spiky messy hair */
const DIMAS = KIDB("#1e1a1c", SKINS[1], { messy: true });
/** Rani: two plaits with red ribbons, red skirt */
const RANI = KIDB("#2a1d16", SKINS[2], { dress: "#c8392f", braids: "#e8452f" });
/** Andi: neat hair, darker skin */
const ANDI = KIDB("#2a1d16", SKINS[3]);
/** Bayu: an old, yellowed shirt and faded shorts, worn sandals, messy hair */
const BAYU = KIDB("#2a1d16", SKINS[3], { jacket: "#e6dcbc", pants: "#a8645a", boots: "#6a5440", messy: true });
const KID = (v: number): Outfit => KIDB(["#1e1a1c", "#3a2a20", "#2a1d16"][v % 3], SKINS[(v + 1) % 4], v % 2 ? { dress: "#c8392f", pony: true } : {});
/** every name a shot must show (check_frames.mjs projects these through the camera); REQ_FROM / REQ_TO = only inside that window */
export const REQUIRED: Record<number, string[]> = {
  1: ["sri"], 2: ["sri", "andi"], 3: ["dimas"], 4: ["dimas", "sri"], 5: ["bayu"], 6: ["bayu"], 7: ["bayu", "sri"], 8: ["dimas", "bayu"], 9: ["sri"], 10: ["bayu"], 11: ["dimas", "sri"],
};
export const REQ_FROM: Record<number, number> = { 1: 60, 4: 700, 5: 990, 7: 1260, 8: 1485, 10: 1940 };
export const REQ_TO: Record<number, number> = { 2: 360, 11: 2245, 3: 590, 7: 1435 };

const FRONT = { side: false, mirror: false };
type Opt = { face?: [number, number]; expr: Expr; say?: number; shape?: number; look?: number; facing?: -1 | 0 | 1; wave?: number; headTilt?: number; tilt?: number; mode?: FrontOpts["mode"]; phase?: number; prop?: FrontOpts["prop"]; seat?: number };
/** cards that stand closest to something they touch: moved this far toward the lens (the body's thickness) */
const NUDGE: Record<string, number> = { sri: 0.12 };
const put = (out: Stage, cam: CamInfo, t: number, i: number, who: string, o: Outfit, okey: string, p: V3, opt: Opt, scale = 1, noBlob = false) => {
  const fo: FrontOpts = { mode: opt.mode ?? "stand", expr: opt.expr, look: opt.look ?? 0, facing: opt.facing ?? 0, wave: opt.wave,
    headTilt: opt.headTilt ?? 0, tilt: opt.tilt ?? 0, phase: opt.phase ?? 0, blink: lidAt(t, i), say: opt.say, shape: opt.shape, prop: opt.prop, seat: opt.seat };
  const v = opt.face && opt.mode !== "sit" ? viewOf(cam, p[0], p[2], opt.face[0], opt.face[1]) : FRONT;
  const pl = person(cam, { i, o, okey }, p[0], p[1], p[2], v, fo, { mode: "stand", expr: opt.expr, blink: lidAt(t, i) }, scale) as Place; pl.who = who;
  if (NUDGE[who]) pl.nudge = NUDGE[who];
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
  if (Array.isArray(opt.prop) && opt.prop[0] === "push") {   // side view: hands on the handle grips (mirrored cards flip canvas x)
    const hx = (opt.prop[1] + opt.prop[3]) / 2, hy = (opt.prop[2] + opt.prop[4]) / 2;
    so.hand = [Math.round(v.mirror ? 600 - hx : hx), Math.round(hy)];
  }
  const bob = Math.abs(Math.sin((t * rate + (opt.ph0 ?? 0)) * Math.PI * 2)) * 0.04;
  const sc = opt.scale ?? 1;
  const pl = person(cam, { i, o, okey }, p[0], p[1] + bob, p[2], v, fo, so, sc) as Place; pl.who = who; pl.h = o.build === "kid" ? 1.4 : 1.95;
  if (NUDGE[who]) pl.nudge = NUDGE[who];
  out.places.push(pl);
  blob(out, p[0], p[1], p[2], sc);
  return v;
};
const card = (out: Stage, key: string, cw: number, ch: number, draw: (p: Pen) => void, x: number, y: number, z: number, w: number, h: number, soft = false, rot = 0) =>
  out.fx.push({ key, cw, ch, draw, x, y, z, w, h, soft, rot });
const pop = (f: number, f0: number, n = 7) => { const u = clamp01((f - f0) / n); return u < 1 ? Math.max(0.05, 1.18 * Math.sin(u * Math.PI * 0.5)) : 1; };
/** a help card that pops in at f0 and shrinks away over the last 6 frames before f1 */
const help = (out: Stage, f: number, f0: number, f1: number, key: string, cw: number, ch: number, draw: (p: Pen) => void, x: number, y: number, z: number, w: number, h: number) => {
  if (f < f0 || f >= f1) return;
  const k = pop(f, f0) * Math.min(1, Math.max(0.05, (f1 - f) / 6));
  card(out, key, cw, ch, draw, x, y, z, w * k, h * k, false);
};

/** keep a help card wholly inside the Shorts safe zone of the camera that films it (lesson #49: cards fit, never cut by the frame):
 *  the card keeps its depth, slides sideways / up-down in the camera plane and shrinks if it would still be too big */
const FIT = { l: -0.86, r: 0.78, t: 0.8, b: -0.4 };
const fitCam = new THREE.PerspectiveCamera(46, 1080 / 1920, 0.05, 500);
const fitCard = (id: number, f: number, q: V3, w: number, h: number) => {
  const c = camAt(id, f);
  fitCam.fov = c.fov; fitCam.position.set(...c.pos); fitCam.up.set(0, 1, 0); fitCam.lookAt(new THREE.Vector3(...c.look));
  fitCam.updateProjectionMatrix(); fitCam.updateMatrixWorld(); fitCam.matrixWorldInverse.copy(fitCam.matrixWorld).invert();
  const v = new THREE.Vector3(...q).applyMatrix4(fitCam.matrixWorldInverse);
  let d = -v.z; if (d < 0.3) return { q, w, h };
  const minD = 1.6; if (d < minD) { v.multiplyScalar(minD / d); d = minD; }   // never right against the lens
  const ty = Math.tan((c.fov * Math.PI) / 360), tx = ty * (1080 / 1920);
  let sc = 1;
  const spanX = (FIT.r - FIT.l), spanY = (FIT.t - FIT.b);
  const hwN = (w / 2) / (d * tx), hhN = (h / 2) / (d * ty);
  sc = Math.min(1, (spanX * 0.9) / (2 * hwN), (spanY * 0.45) / (2 * hhN));
  const hw = hwN * sc, hh2 = hhN * sc;
  let nx = v.x / (d * tx), ny = v.y / (d * ty);
  nx = Math.min(FIT.r - hw, Math.max(FIT.l + hw, nx)); ny = Math.min(FIT.t - hh2, Math.max(FIT.b + hh2, ny));
  v.x = nx * d * tx; v.y = ny * d * ty; v.z = -d;
  const wv = v.applyMatrix4(fitCam.matrixWorld);
  return { q: [wv.x, wv.y, wv.z] as V3, w: w * sc, h: h * sc };
};

// ---------------- kartu efek (benda) ----------------
const INKC = "#241726";
const FONT = "'DejaVu Sans', sans-serif";
/** a paper tag with big text */
const tagDraw = (text: string, col: string, size = 150) => (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#fffaf0"; g.strokeStyle = INKC; g.lineWidth = 14; g.beginPath(); g.roundRect(24, 24, 464, 208, 46); g.fill(); g.stroke();
  g.font = `bold ${size}px ${FONT}`; const tw = g.measureText(text).width; if (tw > 400) { size = Math.floor(size * 400 / tw); g.font = `bold ${size}px ${FONT}`; }
  g.fillStyle = col; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 9; g.strokeText(text, 256, 132); g.fillText(text, 256, 132); };
/** a speech or thought bubble with a short line in it; tail at the bottom left (tail -1) or right (tail 1) */
const bubbleDraw = (text: string, col: string, tail: -1 | 1, think = false) => (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#fffaf0"; g.strokeStyle = INKC; g.lineWidth = 12;
  const tx = tail < 0 ? 150 : 362;
  if (think) { for (const [x, y, r] of [[tx - 40 * tail, 300, 22], [tx - 70 * tail, 335, 13]] as const) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); } }
  else { g.beginPath(); g.moveTo(tx - 40, 230); g.lineTo(tx - 50 * tail, 330); g.lineTo(tx + 40, 230); g.closePath(); g.fill(); g.stroke(); }
  g.beginPath(); g.roundRect(20, 30, 472, 230, 100); g.fill(); g.stroke();
  g.fillStyle = "#fffaf0"; g.fillRect(tx - 34, 236, 68, 30);
  let fs = text.length > 7 ? 74 : 104; g.font = `bold ${fs}px ${FONT}`; const tw = g.measureText(text).width; if (tw > 430) { fs = Math.floor(fs * 430 / tw); } g.fillStyle = col; g.font = `bold ${fs}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 6; g.strokeText(text, 256, 148); g.fillText(text, 256, 148); };
/** money: a banknote (n = 2000) or a coin (1000 / 500), with its value written big */
const uangDraw = (n: number) => (p: Pen) => { const g = p.g; g.lineJoin = "round";
  if (n === 2000) { g.fillStyle = "#a9b8d0"; g.strokeStyle = INKC; g.lineWidth = 10; g.beginPath(); g.roundRect(14, 64, 484, 240, 22); g.fill(); g.stroke();
    g.strokeStyle = "#7a8aa8"; g.lineWidth = 6; g.beginPath(); g.ellipse(380, 184, 70, 80, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#2a3a5a"; g.font = `bold 120px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("2000", 210, 190); return; }
  const c = n === 1000 ? "#d8dce2" : "#e6c66a";
  g.fillStyle = c; g.strokeStyle = INKC; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.fill(); g.stroke();
  g.strokeStyle = "rgba(36,23,38,0.35)"; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 90, 0, Math.PI * 2); g.stroke();
  g.fillStyle = INKC; g.font = `bold ${n === 1000 ? 70 : 84}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), 128, 132); };
/** gorengan on a piece of paper: tempe, bakwan, pisang goreng */
const gorenganDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.strokeStyle = INKC;
  g.fillStyle = "#f4f1ea"; g.lineWidth = 10; g.beginPath(); g.moveTo(40, 330); g.lineTo(472, 330); g.lineTo(430, 420); g.lineTo(82, 420); g.closePath(); g.fill(); g.stroke();
  g.lineWidth = 12; g.fillStyle = "#c87a2a"; g.beginPath(); g.roundRect(70, 200, 160, 120, 20); g.fill(); g.stroke();
  g.fillStyle = "#e0a23a"; g.beginPath(); g.ellipse(330, 250, 110, 80, 0.1, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = "#b8682a"; g.beginPath(); g.ellipse(250, 330, 150, 48, -0.12, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = "rgba(255,240,200,0.6)"; for (const [x, y] of [[120, 240], [300, 220], [360, 270], [200, 320]] as const) { g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); } };
/** teh manis: a plastic cup with a sealed lid and a straw, ice in brown tea */
const tehDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.strokeStyle = INKC;
  g.strokeStyle = "#e8452f"; g.lineWidth = 18; g.beginPath(); g.moveTo(300, 40); g.lineTo(270, 160); g.stroke();
  g.strokeStyle = INKC; g.fillStyle = "#b8642a"; g.lineWidth = 12; g.beginPath(); g.moveTo(130, 150); g.lineTo(382, 150); g.lineTo(350, 480); g.lineTo(162, 480); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "rgba(255,255,255,0.5)"; for (const [x, y] of [[200, 220], [290, 260], [230, 330]] as const) { g.beginPath(); g.roundRect(x, y, 50, 44, 8); g.fill(); }
  g.fillStyle = "#e8f2fc"; g.beginPath(); g.roundRect(118, 132, 276, 34, 12); g.fill(); g.stroke(); };
/** a mother in bed under a blanket, a thermometer, and the word SAKIT */
const sakitDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineCap = "round"; g.strokeStyle = INKC;
  g.fillStyle = "#8a5a34"; g.lineWidth = 12; g.beginPath(); g.roundRect(30, 150, 30, 230, 8); g.fill(); g.stroke();
  g.fillStyle = "#f4f1ea"; g.beginPath(); g.roundRect(70, 170, 130, 80, 30); g.fill(); g.stroke();
  g.fillStyle = SKINS[3]; g.beginPath(); g.ellipse(140, 190, 54, 50, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.lineWidth = 7; g.beginPath(); g.moveTo(112, 186); g.lineTo(132, 190); g.moveTo(150, 190); g.lineTo(170, 186); g.stroke(); g.beginPath(); g.arc(141, 216, 12, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke();
  g.fillStyle = "#6a8ad0"; g.lineWidth = 12; g.beginPath(); g.roundRect(60, 230, 400, 110, 26); g.fill(); g.stroke();
  g.fillStyle = "#f4f1ea"; g.beginPath(); g.roundRect(330, 40, 40, 150, 20); g.fill(); g.stroke();
  g.fillStyle = "#e8452f"; g.beginPath(); g.arc(350, 180, 28, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillRect(342, 100, 16, 70);
  g.fillStyle = "#e8452f"; g.font = `bold 92px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 8; g.strokeText("SAKIT", 256, 430); g.fillText("SAKIT", 256, 430); };
/** a shy, blushing face with the word MALU */
const maluDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineCap = "round"; g.strokeStyle = INKC;
  g.fillStyle = SKINS[3]; g.lineWidth = 12; g.beginPath(); g.arc(256, 200, 150, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = "#f07a8a"; for (const x of [170, 342]) { g.beginPath(); g.ellipse(x, 240, 42, 24, 0, 0, Math.PI * 2); g.fill(); }
  g.lineWidth = 10; for (const x of [200, 312]) { g.beginPath(); g.arc(x, 190, 22, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  g.beginPath(); g.moveTo(226, 290); g.quadraticCurveTo(256, 276, 286, 290); g.stroke();
  for (const x of [150, 362]) { g.beginPath(); g.moveTo(x - 14, 248); g.lineTo(x + 14, 232); g.stroke(); }
  g.fillStyle = "#e8452f"; g.font = `bold 96px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 8; g.strokeText("MALU", 256, 432); g.fillText("MALU", 256, 432); };
/** the school bell for jam istirahat */
const belDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.strokeStyle = INKC;
  g.fillStyle = "#f0c43a"; g.lineWidth = 12; g.beginPath(); g.moveTo(256, 60); g.bezierCurveTo(150, 60, 140, 200, 120, 280); g.lineTo(392, 280); g.bezierCurveTo(372, 200, 362, 60, 256, 60); g.fill(); g.stroke();
  g.beginPath(); g.roundRect(100, 280, 312, 36, 14); g.fill(); g.stroke(); g.fillStyle = "#8a5a34"; g.beginPath(); g.arc(256, 340, 26, 0, Math.PI * 2); g.fill(); g.stroke();
  g.lineWidth = 10; g.lineCap = "round"; for (const s of [-1, 1]) { g.beginPath(); g.arc(256, 190, 200, s < 0 ? 1.05 * Math.PI : -0.2 * Math.PI, s < 0 ? 1.2 * Math.PI : -0.05 * Math.PI); g.stroke(); }
  g.fillStyle = "#c8392f"; g.font = `bold 72px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 7; g.strokeText("ISTIRAHAT", 256, 440); g.fillText("ISTIRAHAT", 256, 440); };
/** a finger over pursed lips: SSST */
const ssstDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineCap = "round"; g.strokeStyle = INKC;
  g.fillStyle = "#fffaf0"; g.lineWidth = 12; g.beginPath(); g.roundRect(20, 30, 472, 230, 100); g.fill(); g.stroke();
  g.fillStyle = "#2f62c8"; g.font = `bold 110px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 6; g.strokeText("SSST...", 256, 148); g.fillText("SSST...", 256, 148); };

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
const SPEECH = { dimas: [[505, 592], [1495, 1590], [2187, 2275]], sri: [[1662, 1862]] } as Record<string, number[][]>;
const talk = (who: string, f: number) => { for (const [a, b] of SPEECH[who] ?? []) if (f >= a && f < b) return speak(f); return {}; };
const ex = (f: number, steps: [number, Expr][]): Expr => { let e = steps[0][1]; for (const [s, x] of steps) if (f >= s - 2) e = x; return e; };
/** distance along a straight run: cruise at v until braking at fb, stop at fs (constant deceleration) */
const brakeRun = (f: number, fb: number, fs: number, v: number) => {   // returns metres still to go before the stop point
  if (f >= fs) return 0;
  const T = (fs - fb) / FPS, a = v / T;
  if (f >= fb) { const r = (fs - f) / FPS; return 0.5 * a * r * r; }
  return 0.5 * v * T + v * (fb - f) / FPS;
};
const leaveRun = (f: number, f0: number, acc: number, vmax: number) => {   // metres travelled since f0, accelerating then cruising
  if (f <= f0) return 0; const t = (f - f0) / FPS, t1 = vmax / acc;
  return t < t1 ? 0.5 * acc * t * t : 0.5 * acc * t1 * t1 + vmax * (t - t1);
};
const ramp = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
/** eyes toward a point: +1 = to the right on screen, -1 = to the left */
const lookTo = (cam: CamInfo, from: [number, number], to: [number, number]) => Math.sign((to[0] - from[0]) * cam.right.x + (to[1] - from[1]) * cam.right.z) as -1 | 0 | 1;

// ---------------- the stage ----------------
const TR = CURB;   // floor top
/** where money and food change hands over the etalase, and the money tin on its top */
const PX: V3 = [8.8, 1.1, 0.18], TIN: V3 = [10.75, 1.13, 0.15], SRI_HAND: V3 = [8.9, 1.15, -0.3];
const lp = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** two-line tag: a small label over a big value */
const tag2Draw = (top: string, big: string, col: string) => (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#fffaf0"; g.strokeStyle = INKC; g.lineWidth = 14; g.beginPath(); g.roundRect(24, 24, 464, 208, 46); g.fill(); g.stroke();
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = INKC; g.font = `bold 58px ${FONT}`; g.fillText(top, 256, 76);
  let size = 112; g.font = `bold ${size}px ${FONT}`; const tw = g.measureText(big).width; if (tw > 410) { size = Math.floor(size * 410 / tw); g.font = `bold ${size}px ${FONT}`; }
  g.fillStyle = col; g.lineWidth = 8; g.strokeText(big, 256, 160); g.fillText(big, 256, 160); };
/** the four queue spots in front of the etalase, nearest first */
const Q: [number, number][] = [[BUY_AT[0], BUY_AT[1]], [8.72, 1.95], [8.75, 2.65], [8.8, 3.35], [8.85, 4.05]];
/** class seats (on the bench east of each desk; desks face west to the chalkboard) */
const SEATS = { dimas: [-7.83, -3.65], andi: [-7.83, -4.25], rani: [-6.23, -4.25], rani6: [-9.43, -3.65], bayu: [-4.63, -6.3],
  k10: [-9.43, -6.3], k11: [-9.43, -4.25], k12: [-6.23, -6.3], k13: [-7.83, -1.6] } as Record<string, [number, number]>;
/** where Dimas stands when he has come up to the counter beside Bayu (day 2) */
const D8: [number, number] = [8.0, 1.5];
/** Bayu on the bench under the tree, facing the selasar */
const BB: [number, number] = [BENCH.x - 0.2, BENCH.z - 0.08];
export const stage = (id: number, f: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [], pot: "dry", cart: null, gate: 0 };
  const s = SHOTS[id - 1], t = f / FPS;
  LNAME = s.light;
  findSun(cam, SUN);
  const sw = (a: number, k = 1) => 3 * Math.sin(t * 2.2 * k + a);
  const wob = (a: number) => ({ headTilt: sw(a) });
  const SEAT = Math.round(0.44 / SU), BSEAT = Math.round(0.46 / SU);
  const obj = (key: string, draw: (p: Pen) => void, cw: number, ch: number, q: V3, w: number, h: number) => card(out, key, cw, ch, draw, q[0], q[1], q[2], w, h, false);
  const note = (q: V3) => obj("uang2000", uangDraw(2000), 512, 368, q, 0.17, 0.122);
  const coin = (q: V3, n: number) => obj("koin" + n, uangDraw(n), 256, 256, q, 0.08, 0.08);
  const bungkus = (q: V3) => obj("gorengan", gorenganDraw, 512, 448, q, 0.2, 0.175);
  const cup = (q: V3) => obj("teh", tehDraw, 512, 512, [q[0], q[1] + 0.07, q[2]], 0.14, 0.14);
  const reach = (me: [number, number], q: V3, base = TR) => { const c = onCard(cam, me, q, base); return ["grab", c[0], c[1]] as FrontOpts["prop"]; };
  const H = (k: string, f0: number, f1: number, draw: (p: Pen) => void, q: V3, w: number, h: number, cw = 512, ch = 256) => {
    if (f < f0 || f >= f1) return;
    const r = fitCard(id, f, q, w, h); help(out, f, f0, f1, k, cw, ch, draw, r.q[0], r.q[1], r.q[2], r.w, r.h); };
  const P = (i: number, who: string, o: Outfit, at: [number, number], opt: Opt, y = TR) => put(out, cam, t, i, who, o, who, [at[0], y, at[1]], opt);
  const W = (i: number, who: string, o: Outfit, w: ReturnType<typeof trackAt>, e: Expr, rate = 2.2, stride = 1.0, prop?: FrontOpts["prop"]) =>
    go(out, cam, t, i, who, o, who, [w.x, TR, w.z], [w.dx, w.dz], { expr: e, rate, stride, prop });
  const sriAt: [number, number] = [SRI_AT[0], SRI_AT[1]];
  const sri = (e: Expr, more: Partial<Opt> = {}) => P(1, "sri", SRI, sriAt, { expr: e, look: lookTo(cam, sriAt, [BUY_AT[0], BUY_AT[1]]), ...wob(1), ...talk("sri", f), ...more });
  const kids = (list: [number, [number, number], Expr][]) => { for (const [v, at, e] of list) P(10 + v, "anak", KID(v), at, { expr: e, look: v % 2 ? 1 : -1, ...wob(10 + v) }); };
  const HQ: V3 = [9.55, 1.92, 0.85];   // help cards in front of the counter, beside the heads

  if (s.place === "kelas") {
    // ---- KELAS 5: the kids sit at their desks facing the chalkboard (and the camera) ----
    const sit = (i: number, who: string, o: Outfit, seat: string, e: Expr, more: Partial<Opt> = {}) => P(i, who, o, SEATS[seat], { expr: e, mode: "sit", seat: SEAT, ...wob(i), ...more }, 0.012);
    const day6 = f >= 1000;
    const whisper = f >= 442 && f < 505;
    sit(2, "dimas", DIMAS, "dimas", day6 ? ex(f, [[1000, "laugh"], [1080, "grin"]]) : ex(f, [[390, "smile_closed"], [442, "grin"], [523, "laugh"], [548, "grin"]]),
      { look: lookTo(cam, SEATS.dimas, SEATS.andi), headTilt: whisper ? 12 : sw(2), ...talk("dimas", f) });
    sit(4, "andi", ANDI, "andi", day6 ? "smile_closed" : ex(f, [[390, "neutral"], [449, "nervous"], [523, "shock"], [548, "grin"]]), { look: lookTo(cam, SEATS.andi, SEATS.dimas), headTilt: whisper ? -10 : sw(4) });
    sit(3, "rani", RANI, day6 ? "rani6" : "rani", day6 ? "laugh" : ex(f, [[390, "neutral"], [449, "nervous"], [523, "laugh"], [560, "grin"]]), { look: day6 ? 1 : lookTo(cam, SEATS.rani, SEATS.dimas), headTilt: whisper ? -8 : sw(3) });
    sit(5, "bayu", BAYU, "bayu", day6 ? ex(f, [[1000, "sad"], [1085, "neutral"], [1100, "sad"]]) : "neutral", { look: 0, headTilt: day6 ? -9 + sw(5) * 0.4 : sw(5) });
    for (const [v, seat] of [[0, "k10"], [1, "k11"], [2, "k12"], [3, "k13"]] as const) sit(10 + v, "anak", KID(v), seat, v % 2 ? "smile_closed" : "neutral", { look: v % 2 ? -1 : 1 });
    const DB: V3 = [SEATS.dimas[0] - 0.2, 1.68, SEATS.dimas[1] + 0.4];
    H("pikun", 520, 553, bubbleDraw("PIKUN!", "#d8392f", -1), DB, 0.6, 0.38, 512, 320);
    H("manfaat", 556, 600, bubbleDraw("MANFAATIN!", "#2f62c8", -1), DB, 0.66, 0.41, 512, 320);
  } else if (s.day === 1 && f < 600) {
    // ---- the first morning: Andi buys a gorengan (seribu), pays dua ribu, gets dua ribu back ----
    const A: [number, number] = [BUY_AT[0], BUY_AT[1]];
    let sp: FrontOpts["prop"] | undefined;
    if (f >= 262 && f < 292) { const q = lp(PX, TIN, smooth(ramp(f, 264, 288))); note(q); sp = reach(sriAt, q); }
    else if (f >= 296 && f < 336) { const q = lp(TIN, PX, smooth(ramp(f, 296, 312))); note(q); sp = reach(sriAt, q); }
    else if (f >= 336 && f < 350) { const q = lp(SRI_HAND, PX, smooth(ramp(f, 336, 346))); bungkus(q); sp = reach(sriAt, q); }
    const counting = f >= 132 && f < 186;
    sri(ex(f, [[0, "smile_closed"], [101, "neutral"], [126, "nervous"], [187, "smile"], [265, "smile_closed"], [342, "smile"]]),
      { prop: sp, headTilt: counting ? 7 * Math.sin(t * 6) : sw(1), look: counting ? -1 : lookTo(cam, sriAt, A) });
    const aE = ex(f, [[0, "smile_closed"], [226, "smile"], [304, "shock"], [318, "grin"], [342, "laugh"], [360, "grin"]]);
    if (f < 352) {
      let ap: FrontOpts["prop"] | undefined;
      if (f >= 226 && f < 264) { note(PX); ap = reach(A, PX); }
      else if (f >= 312 && f < 336) ap = reach(A, PX);
      else if (f >= 346) { ap = ["hold", 0]; }
      P(4, "andi", ANDI, A, { expr: aE, prop: ap, look: lookTo(cam, A, sriAt), ...wob(4) });
    } else { const w = trackAt([[352, A[0], A[1]], [420, 11.6, 5.2]], f); W(4, "andi", ANDI, w, aE, 2.0, 0.9, ["hold", 0]); }
    kids([[0, [6.2, 6.4], "laugh"], [1, [6.9, 6.75], "smile_closed"], [2, [11.9, 9.0], "smile_closed"]]);
    H("20tahun", 24, 96, tagDraw("20 TAHUN", "#2f8a3a", 120), HQ, 0.82, 0.41);
    H("bingung", 140, 186, bubbleDraw("???", "#d8392f", -1, true), [SRI_AT[0] + 0.45, 2.0, 0.65], 0.5, 0.31, 512, 320);
    H("harga1000", 187, 224, tag2Draw("GORENGAN", "Rp1.000", "#2f8a3a"), HQ, 0.8, 0.4);
    H("bayar2000", 226, 263, tag2Draw("BAYAR", "Rp2.000", "#2f62c8"), HQ, 0.8, 0.4);
    H("kembali2000", 304, 341, tag2Draw("KEMBALI", "Rp2.000", "#d8392f"), HQ, 0.8, 0.4);
    H("tiaphari", 342, 404, tagDraw("SETIAP HARI", "#e8822f", 100), HQ, 0.82, 0.41);
  } else if (s.day === 1) {
    // ---- jam istirahat: the queue; Dimas pays dua ribu and gets... seribu. Pas. Rani pas. Everyone pas. Only Bayu gets more ----
    const shift = smooth(ramp(f, 845, 862));
    const qAt = (k: number): [number, number] => { const a = Q[k], b = Q[Math.max(0, k - 1)]; return [a[0] + (b[0] - a[0]) * shift, a[1] + (b[1] - a[1]) * shift]; };
    const IN: Record<string, WP[]> = {
      dimas: [[624, 7.2, 6.8], [668, Q[0][0], Q[0][1]]], rani: [[630, 7.9, 7.4], [676, Q[1][0], Q[1][1]]], andi: [[628, 10.2, 7.1], [682, Q[2][0], Q[2][1]]],
      k10: [[636, 10.9, 7.6], [688, Q[3][0], Q[3][1]]], bayu: [[640, 11.4, 7.6], [704, Q[4][0], Q[4][1]]] };
    const spot = (who: string, k: number, f0: number) => f < f0 ? null : (f < IN[who][1][0] ? trackAt(IN[who], f) : null) ?? { x: qAt(k)[0], z: qAt(k)[1], mv: false, dx: 0, dz: -1, sp: 0 };
    // Bu Sri's hand: takes Dimas's note to the tin (762-782), brings a coin (786-800); Rani's money (876-896)
    let sp: FrontOpts["prop"] | undefined;
    if (f >= 762 && f < 784) { const q = lp(PX, TIN, smooth(ramp(f, 762, 782))); note(q); sp = reach(sriAt, q); }
    else if (f >= 786 && f < 812) { const q = lp(TIN, PX, smooth(ramp(f, 786, 800))); coin(q, 1000); sp = reach(sriAt, q); }
    else if (f >= 876 && f < 896) { const q = lp(TIN, PX, smooth(ramp(f, 876, 890))); coin(q, 1000); sp = reach(sriAt, q); }
    sri(ex(f, [[600, "smile_closed"], [695, "smile"], [786, "smile_closed"], [860, "smile"], [952, "smile_closed"]]), { prop: sp });
    // Dimas
    const dE = ex(f, [[600, "smile_closed"], [655, "grin"], [743, "laugh"], [786, "grin"], [802, "shock"], [832, "dazed"], [880, "nervous"], [952, "stern"]]);
    const dw = spot("dimas", 0, 0);
    if (f < 840) {
      if (dw && dw.mv) W(2, "dimas", DIMAS, dw, dE, 2.6, 1.15);
      else { const me = Q[0]; let pr: FrontOpts["prop"] | undefined;
        if (f >= 695 && f < 762) { const q = lp([me[0] + 0.05, 0.85, me[1] + 0.1], PX, smooth(ramp(f, 695, 712))); note(q); pr = reach(me, q); }
        else if (f >= 798) { const q = f < 812 ? PX : lp(PX, [me[0] - 0.1, 0.92, me[1] + 0.25], smooth(ramp(f, 812, 830))); coin(q, 1000); pr = reach(me, q); }
        P(2, "dimas", DIMAS, me, { expr: dE, prop: pr, look: f >= 812 ? -1 : lookTo(cam, me, sriAt), headTilt: f >= 812 ? -8 : sw(2) }); }
    } else {
      const w = trackAt([[840, Q[0][0], Q[0][1]], [858, 7.75, 1.7]], f), me: [number, number] = [w.x, w.z];
      if (w.mv) W(2, "dimas", DIMAS, w, dE, 2.0, 0.7);
      else { const q: V3 = [me[0] - 0.1, 0.92, me[1] + 0.25]; coin(q, 1000); P(2, "dimas", DIMAS, me, { expr: dE, prop: reach(me, q), look: f < 900 ? -1 : lookTo(cam, me, [Q[3][0], Q[3][1]]), headTilt: f < 900 ? -8 : sw(2) }); }
    }
    // Rani: second; at the counter from 862, pays (864-890), gets seribu, pas
    const rw = spot("rani", 1, 0);
    if (rw && rw.mv) W(3, "rani", RANI, rw, ex(f, [[600, "laugh"]]), 2.5, 1.1);
    else if (rw) { const me: [number, number] = [rw.x, rw.z]; let pr: FrontOpts["prop"] | undefined;
      if (f >= 864 && f < 878) { coin(PX, 1000); pr = reach(me, PX); }
      else if (f >= 890) { const q = lp(PX, [me[0] + 0.12, 0.92, me[1] + 0.25], smooth(ramp(f, 890, 902))); coin(q, 1000); pr = reach(me, q); }
      P(3, "rani", RANI, me, { expr: ex(f, [[600, "smile_closed"], [883, "smile"], [903, "smile_closed"]]), prop: pr, look: lookTo(cam, me, sriAt), ...wob(3) }); }
    for (const [i, who, o, k] of [[4, "andi", ANDI, 2], [11, "k10", KID(1), 3]] as const) {
      const w = spot(who, k, 0); if (!w) continue;
      if (w.mv) W(i, who === "k10" ? "anak" : who, o, w, "laugh", 2.5, 1.1);
      else P(i, who === "k10" ? "anak" : who, o, [w.x, w.z], { expr: f >= 903 ? "smile" : "smile_closed", look: -1, ...wob(i) });
    }
    // Bayu: last, quiet, head down
    const bw = spot("bayu", 4, 0);
    const bE = ex(f, [[600, "neutral"], [700, "sad"], [952, "neutral"], [993, "sad"], [1024, "smile_closed"]]);
    if (bw && bw.mv) W(5, "bayu", BAYU, bw, bE, 1.6, 0.8);
    else if (bw) P(5, "bayu", BAYU, [bw.x, bw.z], { expr: bE, look: 0, headTilt: -8 + sw(5) * 0.5 });
    kids([[0, [5.6, 7.4], "laugh"], [2, [11.9, 8.8], "smile_closed"], [3, [12.4, 9.3], "laugh"]]);
    const BQ: V3 = [Q[3][0] + 0.05, 1.72, Q[3][1] + 0.35];
    H("bel", 606, 652, belDraw, [10.6, 1.95, 3.9], 1.3, 1.3, 512, 512);
    H("d2000", 720, 761, tag2Draw("BAYAR", "Rp2.000", "#2f62c8"), [9.45, 1.85, 1.15], 0.8, 0.4);
    H("d1000", 788, 831, tag2Draw("KEMBALI", "Rp1.000", "#2f8a3a"), [9.45, 1.85, 1.15], 0.8, 0.4);
    H("pas1", 832, 859, tagDraw("PAS ✓", "#2f8a3a", 120), [8.15, 1.9, 2.05], 1.2, 0.6);
    H("pas2", 872, 902, tagDraw("PAS ✓", "#2f8a3a", 120), [9.4, 1.95, 1.6], 1.2, 0.6);
    H("pas3", 903, 948, tagDraw("SEMUA PAS", "#2f8a3a", 110), [9.5, 1.95, 2.0], 0.84, 0.42);
    H("lebih", 986, 1023, tagDraw("+ LEBIH", "#e8822f", 120), BQ, 0.66, 0.33);
    H("bayu", 1024, 1062, tagDraw("BAYU", "#2f62c8", 130), BQ, 0.6, 0.3);
  } else if (s.day === 2) {
    // ---- besoknya: Dimas spies from the pillar; Bayu pays koin lima ratus and gets gorengan, teh manis and seribu; Dimas storms in; Bu Sri explains ----
    let sp: FrontOpts["prop"] | undefined;
    const bun: V3 = [8.62, 1.02, 0.4], CUP: V3 = [8.98, 0.98, 0.42];
    if (f >= 1300 && f < 1326) { const q = lp(PX, TIN, smooth(ramp(f, 1300, 1322))); coin(q, 500); sp = reach(sriAt, q); }
    else if (f >= 1330 && f < 1352) { const q = lp(SRI_HAND, bun, smooth(ramp(f, 1330, 1346))); bungkus(q); sp = reach(sriAt, q); }
    else if (f >= 1355 && f < 1380) { const q = lp([8.3, 1.0, -0.4], CUP, smooth(ramp(f, 1355, 1372))); cup(q); sp = reach(sriAt, [q[0], q[1] + 0.1, q[2]]); }
    else if (f >= 1388 && f < 1416) { const q = lp(TIN, PX, smooth(ramp(f, 1388, 1402))); coin(q, 1000); sp = reach(sriAt, q); }
    else if (f >= 1613 && f < 1676) { const r = reach(sriAt, [SRI_AT[0] + 0.02, TR + 1.56, SRI_AT[1] + 0.1]) as [string, number, number]; sp = ["grab", r[1], r[2], 1]; }   // a finger on her lips, drawn over the face
    if (f >= 1346 && f < 1425) bungkus(bun);
    if (f >= 1372) cup(CUP);
    sri(ex(f, [[1118, "smile_closed"], [1240, "smile"], [1311, "smile_closed"], [1394, "smile"], [1495, "neutral"], [1613, "smile_closed"], [1687, "sad"], [1798, "smile_closed"], [1842, "sad"], [1880, "smile_closed"]]),
      { prop: sp, look: f >= 1451 && f < 1880 ? lookTo(cam, sriAt, D8) : lookTo(cam, sriAt, [BUY_AT[0], BUY_AT[1]]) });
    // Bayu
    const bE = ex(f, [[1118, "neutral"], [1240, "smile_closed"], [1394, "smile"], [1451, "nervous"], [1523, "sad"], [1595, "sad"], [1932, "smile_closed"], [2002, "smile"]]);
    const me: [number, number] = [BUY_AT[0], BUY_AT[1]];
    if (f < 1238) { const w = trackAt([[1190, 10.4, 6.2], [1238, me[0], me[1]]], f); if (f >= 1190) W(5, "bayu", BAYU, w, bE, 1.7, 0.85); }
    else if (f < 1612) { let pr: FrontOpts["prop"] | undefined;
      if (f >= 1240 && f < 1302) { const q = lp([me[0] + 0.05, 0.85, me[1] + 0.1], PX, smooth(ramp(f, 1240, 1256))); coin(q, 500); pr = reach(me, q); }
      else if (f >= 1402 && f < 1425) { coin(PX, 1000); pr = reach(me, PX); }
      else if (f >= 1425) pr = ["hold", 0];
      P(5, "bayu", BAYU, me, { expr: bE, prop: pr, look: f >= 1451 && f < 1595 ? lookTo(cam, me, D8) : lookTo(cam, me, sriAt), headTilt: f >= 1495 ? -10 + sw(5) * 0.4 : sw(5) }); }
    else if (f < 1700) { const w = trackAt([[1612, me[0], me[1]], [1660, 10.6, 4.6], [1690, 12.5, 6.0], [1700, 13.2, 5.5]], f); W(5, "bayu", BAYU, w, bE, 1.6, 0.8, ["hold", 0]); }
    else {
      const wrap = f >= 1932 && f < 1962;
      if (wrap) bungkus([BB[0], 0.66, BB[1] + 0.12]);
      P(5, "bayu", BAYU, BB, { expr: bE, mode: "sit", seat: BSEAT, prop: wrap ? undefined : ["hold", 0], look: 0, headTilt: f < 2002 ? -9 + sw(5) * 0.4 : sw(5) });
    }
    // Dimas
    const dE = ex(f, [[1118, "stern"], [1171, "nervous"], [1240, "stern"], [1311, "shock"], [1394, "stern"], [1613, "shock"], [1687, "sad"], [1892, "sad"], [2025, "relief"]]);
    if (f < 1451) P(2, "dimas", DIMAS, HIDE, { expr: dE, look: lookTo(cam, HIDE, [BUY_AT[0], BUY_AT[1]]), tilt: 6, headTilt: 8 + sw(2) * 0.5 });
    else if (f < 1490) W(2, "dimas", DIMAS, trackAt([[1451, HIDE[0], HIDE[1]], [1490, D8[0], D8[1]]], f), dE, 2.6, 1.2);
    else { const point = f >= 1495 && f < 1595;
      P(2, "dimas", DIMAS, D8, { expr: dE, prop: point ? reach(D8, [8.42, 1.05, 1.5]) : undefined, look: f >= 1892 ? lookTo(cam, D8, BB) : f >= 1595 ? lookTo(cam, D8, sriAt) : lookTo(cam, D8, me),
        headTilt: point ? 4 * Math.sin(t * 5) : sw(2), ...talk("dimas", f) }); }
    kids([[0, [6.0, 7.0], "laugh"], [3, [6.6, 7.3], "smile_closed"], [2, [11.9, 8.8], "smile_closed"]]);
    const PQ: V3 = [9.45, 1.85, 1.1], DB: V3 = [D8[0] - 0.05, 1.7, D8[1] + 0.35], SQ: V3 = [9.6, 1.93, 0.6];
    H("besoknya", 1136, 1172, tagDraw("BESOKNYA", "#2f62c8", 110), [5.6, 1.85, 3.5], 0.8, 0.4);
    H("b500", 1267, 1306, tag2Draw("BAYAR", "Rp500", "#e8822f"), PQ, 0.8, 0.4);
    H("igoreng", 1339, 1363, gorenganDraw, PQ, 0.44, 0.385, 512, 448);
    H("iteh", 1363, 1392, tehDraw, PQ, 0.4, 0.4, 512, 512);
    H("k1000", 1394, 1440, tag2Draw("KEMBALI", "Rp1.000", "#d8392f"), PQ, 0.8, 0.4);
    H("curang", 1523, 1557, bubbleDraw("CURANG!", "#d8392f", -1), DB, 0.6, 0.38, 512, 320);
    H("dikerjain", 1559, 1596, bubbleDraw("DIKERJAIN!", "#d8392f", -1), DB, 0.66, 0.41, 512, 320);
    H("ssst", 1662, 1690, ssstDraw, SQ, 0.6, 0.31, 512, 290);
    H("sakit", 1687, 1735, sakitDraw, SQ, 0.52, 0.52, 512, 512);
    H("jajan", 1736, 1796, tag2Draw("UANG JAJAN", "Rp500", "#e8822f"), SQ, 0.8, 0.4);
    H("gratis", 1814, 1842, tagDraw("GRATIS?", "#2f8a3a", 120), SQ, 0.7, 0.35);
    H("malu", 1842, 1882, maluDraw, [8.3, 2.0, 0.6], 0.7, 0.7, 512, 512);
    const BBQ: V3 = [BB[0] - 0.25, 1.5, BB[1] - 0.25];
    H("separuh", 1950, 1996, tagDraw("½", "#d8392f", 170), BBQ, 0.4, 0.2);
    H("adik", 2002, 2056, bubbleDraw("UNTUK ADIK", "#e8822f", 1, true), [BB[0] - 0.3, 1.62, BB[1] - 0.3], 0.66, 0.41, 512, 320);
  } else {
    // ---- besok paginya: Dimas pays dua ribu for one gorengan: "Kembaliannya simpan aja, Bu" ----
    const me: [number, number] = [BUY_AT[0], BUY_AT[1]];
    let sp: FrontOpts["prop"] | undefined, dp: FrontOpts["prop"] | undefined;
    if (f >= 2106 && f < 2132) { const q = lp([me[0] + 0.05, 0.85, me[1] + 0.1], PX, smooth(ramp(f, 2106, 2120))); note(q); dp = reach(me, q); }
    else if (f >= 2132 && f < 2152) { const q = lp(PX, TIN, smooth(ramp(f, 2132, 2150))); note(q); sp = reach(sriAt, q); }
    else if (f >= 2152 && f < 2172) { const q = lp(SRI_HAND, PX, smooth(ramp(f, 2152, 2166))); bungkus(q); sp = reach(sriAt, q); if (f >= 2164) dp = reach(me, q); }
    if (f >= 2172) dp = ["hold", 0];
    sri(ex(f, [[2040, "smile"], [2113, "neutral"], [2190, "shock"], [2217, "relief_open"], [2238, "smile"]]), { prop: sp });
    P(2, "dimas", DIMAS, me, { expr: ex(f, [[2040, "smile_closed"], [2187, "smile"], [2238, "grin"], [2270, "smile"]]), prop: dp, look: lookTo(cam, me, sriAt), headTilt: f >= 2187 ? 3 * Math.sin(t * 4) : sw(2), ...talk("dimas", f) });
    const bAt: [number, number] = [10.5, 1.6];
    if (f >= 2160) P(5, "bayu", BAYU, bAt, { expr: ex(f, [[2160, "smile_closed"], [2238, "smile"]]), look: lookTo(cam, bAt, me), ...wob(5) });
    kids([[0, [5.8, 6.8], "laugh"], [1, [6.4, 7.1], "smile_closed"], [2, [11.6, 8.3], "smile_closed"], [3, [12.2, 8.7], "laugh"]]);
    const PQ: V3 = [9.45, 1.85, 1.0], DB: V3 = [me[0] - 0.35, 1.72, me[1] + 0.35];
    H("bpagi", 2067, 2102, tagDraw("BESOK PAGINYA", "#2f62c8", 100), PQ, 0.84, 0.42);
    H("d2000b", 2113, 2150, tag2Draw("BAYAR", "Rp2.000", "#2f62c8"), PQ, 0.8, 0.4);
    H("satu", 2141, 2182, tag2Draw("UNTUK", "1 GORENGAN", "#2f8a3a"), PQ, 0.8, 0.4);
    H("simpan", 2192, 2236, bubbleDraw("SIMPAN AJA, BU", "#2f8a3a", -1), DB, 1.1, 0.69, 512, 320);
    H("besok", 2238, 2280, bubbleDraw("UNTUK BESOK", "#e8822f", -1), DB, 1.1, 0.69, 512, 320);
  }
  void LIGHTS; void NOINK; void CARD_K; void cardShade; void blobMaterial; void bodyFront; void bodySide; void soldier; void townsfolk; void fxPuff; void fxContact; void fxNote; void PLACE; void camAt; void FX_UNUSED;
  return out;
};
const FX_UNUSED = 0;
