// Our cast as lit flat sprites in the 3D world (template cast.ts infrastructure + the cast of this short).
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxContact, fxShadow, fxPuff, fxNote, fxCreak, soldier, townsfolk,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import TALK from "../../../stories/kangkung/audio/talk.json";
import { FPS, SHOTS, PLACE, V3, smooth, clamp01, camAt } from "./story";
import { CURB, SCHOOL, RUMAH, POS, TREE, HOOK, HOOK2, FENCE_Z, GATE_X, DOOR, TIANG, CART_Z, CART_STOP, CART_END } from "./layout";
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
export type CartPose = { x: number; z: number; dx: number; dz: number; roll: number; left: number };
export type Stage = { places: Place[]; fx: FxPlace[]; pot: "dry" | "green" | "sprout";
  /** the vegetable cart (gerobak3d.ts), null when off the street */
  cart: CartPose | null;
  /** Pak Harun's gate: 0 shut .. 1 swung into the yard */
  gate: number };
// ---------------- tokoh (sesuai naskah) ----------------
/** Mang Ujang, the tukang sayur: orange jacket, blue cap, moustache */
const UJANG: Outfit = { jacket: "#e8a23a", pants: "#4a5060", boots: "#2a1d16", hat: "cap", cap: "#3a6ab0", moustache: "#2a1d16", skin: SKINS[3] };
/** Bu Darsih, the gossip: stout, pink-red floral daster, hair in a bun */
const DARSIH: Outfit = { jacket: "#d8506a", dress: "#d8506a", pattern: "floral", pants: "#a83a52", boots: "#6a4a3a", hat: "hair", hair: "#1e1a1c", bun: true, skin: SKINS[2], build: "stout" };
/** Bu Ningsih: kerudung, yellow cardigan over a blue dress */
const NINGSIH: Outfit = { jacket: "#f0d070", dress: "#6a8ad0", pants: "#3a4a7a", boots: "#5a3b2a", hat: "kerudung", cap: "#3aa0a0", skin: SKINS[1] };
/** Bu Sri: ponytail, green batik */
const SRI: Outfit = { jacket: "#4a8a5a", dress: "#4a8a5a", pattern: "floral", pants: "#2f5a3a", boots: "#5a3b2a", hat: "hair", hair: "#1e1a1c", pony: true, skin: SKINS[3] };
/** the woman who keeps the lapak sayur */
const BU_LAPAK: Outfit = { jacket: "#c86a3a", dress: "#c86a3a", apron: "#f4f1ea", pants: "#5a3b2a", boots: "#3a2a20", hat: "kerudung", cap: "#8a4a6a", skin: SKINS[2], build: "stout" };
/** Pak Harun: retired SD teacher, black peci, white koko, checked sarung, white moustache, a wooden tongkat */
const HARUN: Outfit = { jacket: "#f4f1ea", dress: "#6a4a3a", pattern: "check", pants: "#6a4a3a", boots: "#3a2a20", hat: "peci", cap: "#1e1a1c", moustache: "#ece8e0", skin: SKINS[1], cane: "#8a5a34" };
const WARGA = (v: number): Outfit => ({ jacket: ["#3d6a8a", "#8a4a3a", "#5a8a3a", "#c8a06a"][v % 4], pants: "#3d4440", boots: "#2a1d16", hat: v % 2 ? "cap" : "peci", cap: v % 2 ? "#3d4466" : "#1e1a1c", hair: "#1e1a1c", moustache: v === 0 ? "#2a1d16" : undefined, skin: SKINS[(v + 1) % 4] });
/** every name a shot must show (check_frames.mjs projects these through the camera); REQ_FROM / REQ_TO = only inside that window */
export const REQUIRED: Record<number, string[]> = {
  1: ["ujang"], 2: ["ujang"], 3: ["darsih", "ningsih"], 4: ["sri", "warga"], 5: ["darsih"], 6: ["darsih", "harun"], 7: ["harun"], 8: ["darsih", "ujang"], 9: ["ujang", "darsih"], 10: ["harun"],
};
export const REQ_FROM: Record<number, number> = { 3: 590, 4: 965, 6: 1446, 8: 1880, 10: 2410 };
export const REQ_TO: Record<number, number> = { 2: 500, 10: 2470 };

const FRONT = { side: false, mirror: false };
type Opt = { face?: [number, number]; expr: Expr; say?: number; shape?: number; look?: number; facing?: -1 | 0 | 1; wave?: number; headTilt?: number; tilt?: number; mode?: FrontOpts["mode"]; phase?: number; prop?: FrontOpts["prop"]; seat?: number };
/** sitting on the pos ronda's raised floor: the card stands at its front edge */
const SEAT_DZ = 0.26;
/** cards that stand closest to something they touch: moved this far toward the lens (the body's thickness) */
const NUDGE: Record<string, number> = { ujang: 0.22, harun: 0.16, darsih: 0.12 };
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

// ---------------- kartu efek (benda) ----------------
const INKC = "#241726";
const FONT = "'DejaVu Sans', sans-serif";
/** a bundle of kangkung hanging by its red raffia loop (loop at the top of the card): stems bound, leaves fanning down */
const kangkungDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineCap = "round";
  g.strokeStyle = "#d8261f"; g.lineWidth = 9; g.beginPath(); g.ellipse(128, 40, 26, 34, 0, 0, Math.PI * 2); g.stroke();
  for (let k = -4; k <= 4; k++) { g.strokeStyle = INKC; g.lineWidth = 15; g.beginPath(); g.moveTo(128 + k * 3, 80); g.quadraticCurveTo(128 + k * 10, 200, 128 + k * 22, 300); g.stroke();
    g.strokeStyle = "#5aa84a"; g.lineWidth = 8; g.beginPath(); g.moveTo(128 + k * 3, 80); g.quadraticCurveTo(128 + k * 10, 200, 128 + k * 22, 300); g.stroke(); }
  const leaf = (x: number, y: number, a: number, s = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = "#4fb43c"; g.strokeStyle = INKC; g.lineWidth = 7;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(26 * s, 60 * s, 0, 150 * s); g.quadraticCurveTo(-26 * s, 60 * s, 0, 0); g.fill(); g.stroke();
    g.strokeStyle = "#3a8a30"; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 10); g.lineTo(0, 135 * s); g.stroke(); g.restore(); };
  for (const [x, y, a, s] of [[60, 250, 0.55, 1], [196, 250, -0.55, 1], [92, 280, 0.25, 1.1], [164, 280, -0.25, 1.1], [128, 290, 0, 1.2], [40, 300, 0.8, 0.9], [216, 300, -0.8, 0.9], [110, 230, 0.1, 0.9], [150, 230, -0.1, 0.9]] as const) leaf(x, y, a, s);
  g.fillStyle = "#d8261f"; g.strokeStyle = INKC; g.lineWidth = 6; g.beginPath(); g.roundRect(100, 78, 56, 26, 8); g.fill(); g.stroke(); };
/** a packet of tempe in banana leaf, tied with a string loop (loop at the top) */
const tempeDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.strokeStyle = "#e8dcc0"; g.lineWidth = 8; g.beginPath(); g.moveTo(128, 90); g.lineTo(100, 30); g.lineTo(156, 30); g.closePath(); g.stroke();
  g.fillStyle = "#4a8a3a"; g.strokeStyle = INKC; g.lineWidth = 10; g.beginPath(); g.roundRect(28, 90, 200, 140, 22); g.fill(); g.stroke();
  g.strokeStyle = "#3a7030"; g.lineWidth = 5; for (const x of [80, 128, 176]) { g.beginPath(); g.moveTo(x, 96); g.lineTo(x - 8, 224); g.stroke(); }
  g.strokeStyle = "#e8dcc0"; g.lineWidth = 8; g.beginPath(); g.moveTo(28, 160); g.lineTo(228, 160); g.moveTo(128, 90); g.lineTo(128, 230); g.stroke(); };
/** wilted leftover kangkung: yellow-brown, drooping, two flies */
const layuDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineCap = "round";
  for (let k = -3; k <= 3; k++) { g.strokeStyle = INKC; g.lineWidth = 13; g.beginPath(); g.moveTo(256, 120); g.quadraticCurveTo(256 + k * 30, 260, 256 + k * 70, 330 + Math.abs(k) * 20); g.stroke();
    g.strokeStyle = "#a8a04a"; g.lineWidth = 7; g.beginPath(); g.moveTo(256, 120); g.quadraticCurveTo(256 + k * 30, 260, 256 + k * 70, 330 + Math.abs(k) * 20); g.stroke();
    g.fillStyle = "#b89a4a"; g.strokeStyle = INKC; g.lineWidth = 6; g.beginPath(); g.ellipse(256 + k * 70, 350 + Math.abs(k) * 20, 22, 40, k * 0.3, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.fillStyle = "#d8261f"; g.beginPath(); g.roundRect(230, 110, 52, 24, 8); g.fill(); g.stroke();
  for (const [x, y] of [[150, 120], [380, 170]] as const) { g.fillStyle = INKC; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(220,235,250,0.9)"; g.strokeStyle = INKC; g.lineWidth = 3; g.beginPath(); g.ellipse(x - 8, y - 12, 9, 6, -0.6, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(x + 8, y - 12, 9, 6, 0.6, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = INKC; g.lineWidth = 3; g.setLineDash([6, 8]); g.beginPath(); g.arc(x, y + 30, 30, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.setLineDash([]); } };
/** a paper tag with big text */
const tagDraw = (text: string, col: string, size = 150) => (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#fffaf0"; g.strokeStyle = INKC; g.lineWidth = 14; g.beginPath(); g.roundRect(24, 24, 464, 208, 46); g.fill(); g.stroke();
  g.font = `bold ${size}px ${FONT}`; const tw = g.measureText(text).width; if (tw > 400) { size = Math.floor(size * 400 / tw); g.font = `bold ${size}px ${FONT}`; }
  g.fillStyle = col; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 9; g.strokeText(text, 256, 132); g.fillText(text, 256, 132); };
/** a round alarm clock at 06.05 with the time written under it */
const jamDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineCap = "round";
  g.fillStyle = "#e8452f"; g.strokeStyle = INKC; g.lineWidth = 12;
  for (const x of [150, 362]) { g.beginPath(); g.arc(x, 92, 44, Math.PI, 0); g.closePath(); g.fill(); g.stroke(); }
  g.beginPath(); g.arc(256, 240, 170, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = "#fffaf0"; g.beginPath(); g.arc(256, 240, 136, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = INKC; for (let h = 0; h < 12; h++) { const a = h * Math.PI / 6; g.beginPath(); g.arc(256 + 112 * Math.sin(a), 240 - 112 * Math.cos(a), h % 3 ? 6 : 11, 0, Math.PI * 2); g.fill(); }
  const hand = (a: number, l: number, w: number) => { g.lineWidth = w; g.beginPath(); g.moveTo(256, 240); g.lineTo(256 + l * Math.sin(a), 240 - l * Math.cos(a)); g.stroke(); };
  hand(Math.PI * (6 / 6 + 5 / 360), 66, 16); hand(Math.PI * 2 * 5 / 60, 104, 10);
  g.fillStyle = "#fffaf0"; g.beginPath(); g.roundRect(96, 420, 320, 120, 30); g.fill(); g.stroke();
  g.fillStyle = "#e8452f"; g.font = `bold 96px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 7; g.strokeText("06.05", 256, 484); g.fillText("06.05", 256, 484); };
/** a torn-off calendar page: SENIN */
const seninDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#fffaf0"; g.strokeStyle = INKC; g.lineWidth = 14; g.beginPath(); g.roundRect(40, 60, 432, 400, 36); g.fill(); g.stroke();
  g.fillStyle = "#d8392f"; g.beginPath(); g.roundRect(40, 60, 432, 120, [36, 36, 0, 0]); g.fill(); g.stroke();
  g.fillStyle = "#fffaf0"; g.font = `bold 92px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("SENIN", 256, 124);
  g.fillStyle = INKC; for (const x of [140, 256, 372]) { g.beginPath(); g.arc(x, 60, 16, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = "#d8392f"; g.font = `bold 200px ${FONT}`; g.fillText("☀", 256, 330); };
/** a speech or thought bubble with a short line in it; tail at the bottom left (tail -1) or right (tail 1) */
const bubbleDraw = (text: string, col: string, tail: -1 | 1, think = false) => (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#fffaf0"; g.strokeStyle = INKC; g.lineWidth = 12;
  const tx = tail < 0 ? 150 : 362;
  if (think) { for (const [x, y, r] of [[tx - 40 * tail, 300, 22], [tx - 70 * tail, 335, 13]] as const) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); } }
  else { g.beginPath(); g.moveTo(tx - 40, 230); g.lineTo(tx - 50 * tail, 330); g.lineTo(tx + 40, 230); g.closePath(); g.fill(); g.stroke(); }
  g.beginPath(); g.roundRect(20, 30, 472, 230, 100); g.fill(); g.stroke();
  g.fillStyle = "#fffaf0"; g.fillRect(tx - 34, 236, 68, 30);
  g.fillStyle = col; g.font = `bold ${text.length > 7 ? 74 : 104}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 6; g.strokeText(text, 256, 148); g.fillText(text, 256, 148); };
/** a pink heart: "naksir" */
const heartDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.fillStyle = "#f05a8a"; g.strokeStyle = INKC; g.lineWidth = 14;
  g.beginPath(); g.moveTo(128, 222); g.bezierCurveTo(-30, 120, 40, -10, 128, 70); g.bezierCurveTo(216, -10, 286, 120, 128, 222); g.fill(); g.stroke();
  g.fillStyle = "#ffd0e0"; g.beginPath(); g.ellipse(76, 80, 18, 28, -0.6, 0, Math.PI * 2); g.fill(); };
/** a chalkboard: GURU SD */
const papanDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineCap = "round";
  g.fillStyle = "#8a5a34"; g.strokeStyle = INKC; g.lineWidth = 14; g.beginPath(); g.roundRect(20, 30, 472, 300, 22); g.fill(); g.stroke();
  g.fillStyle = "#2f5a44"; g.beginPath(); g.rect(52, 62, 408, 236); g.fill(); g.stroke();
  g.fillStyle = "#f4f1ea"; g.font = `bold 84px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("GURU SD", 256, 140);
  g.font = `bold 64px ${FONT}`; g.fillText("1 + 1 = 2", 256, 232); };
/** a framed photo with a black ribbon: his late wife, in a kerudung, smiling */
const fotoDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineCap = "round";
  g.fillStyle = "#c8a46a"; g.strokeStyle = INKC; g.lineWidth = 14; g.beginPath(); g.roundRect(56, 24, 400, 464, 24); g.fill(); g.stroke();
  g.fillStyle = "#e8eef2"; g.beginPath(); g.rect(96, 64, 320, 384); g.fill(); g.stroke();
  g.fillStyle = "#3a8a7a"; g.beginPath(); g.ellipse(256, 300, 140, 170, 0, Math.PI, 0); g.lineTo(396, 448); g.lineTo(116, 448); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "#3a8a7a"; g.beginPath(); g.ellipse(256, 220, 96, 110, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = SKINS[2]; g.beginPath(); g.ellipse(256, 236, 64, 76, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = INKC; for (const x of [230, 282]) { g.beginPath(); g.arc(x, 226, 7, 0, Math.PI * 2); g.fill(); }
  g.lineWidth = 7; g.beginPath(); g.arc(256, 254, 24, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
  g.fillStyle = "#1e1a1c"; g.beginPath(); g.moveTo(330, 24); g.lineTo(456, 24); g.lineTo(456, 150); g.closePath(); g.fill(); };
/** a road sign: PASAR, far away */
const pasarDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#2f7a4a"; g.strokeStyle = INKC; g.lineWidth = 14; g.beginPath(); g.moveTo(30, 60); g.lineTo(400, 60); g.lineTo(482, 150); g.lineTo(400, 240); g.lineTo(30, 240); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "#fffaf0"; g.font = `bold 92px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("PASAR", 220, 128);
  g.font = `bold 58px ${FONT}`; g.fillText("2 KM", 220, 202);
  g.fillStyle = "#9a9aa2"; g.fillRect(230, 240, 30, 250); g.strokeRect(230, 240, 30, 250); };
/** an open, empty lunch box with a question mark */
const bekalDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#3a8adf"; g.strokeStyle = INKC; g.lineWidth = 14; g.beginPath(); g.moveTo(80, 160); g.lineTo(432, 160); g.lineTo(400, 60); g.lineTo(112, 60); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.roundRect(60, 200, 392, 220, 30); g.fill(); g.stroke();
  g.fillStyle = "#e8f2fc"; g.beginPath(); g.roundRect(90, 228, 332, 164, 20); g.fill(); g.stroke();
  g.fillStyle = "#d8392f"; g.font = `bold 150px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 8; g.strokeText("?", 256, 312); g.fillText("?", 256, 312); };
/** a nasi bungkus opened on its banana leaf, the rice split in two halves */
const nasiDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#4a8a3a"; g.strokeStyle = INKC; g.lineWidth = 14; g.beginPath(); g.moveTo(30, 280); g.lineTo(256, 120); g.lineTo(482, 280); g.lineTo(256, 440); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "#fbfaf6"; for (const [x, dx] of [[190, -16], [322, 16]] as const) { g.beginPath(); g.ellipse(x + dx, 280, 70, 56, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.strokeStyle = "#d8392f"; g.lineWidth = 8; g.setLineDash([16, 12]); g.beginPath(); g.moveTo(256, 190); g.lineTo(256, 370); g.stroke(); g.setLineDash([]); };
/** "gantian": two arrows chasing each other round a circle */
const gantiDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineCap = "round";
  for (const [a0, col] of [[0, "#2f8a3a"], [Math.PI, "#e8822f"]] as const) {
    g.strokeStyle = INKC; g.lineWidth = 40; g.beginPath(); g.arc(256, 256, 150, a0 + 0.35, a0 + 2.6); g.stroke();
    g.strokeStyle = col; g.lineWidth = 26; g.beginPath(); g.arc(256, 256, 150, a0 + 0.35, a0 + 2.6); g.stroke();
    const ax = 256 + 150 * Math.cos(a0 + 2.75), ay = 256 + 150 * Math.sin(a0 + 2.75), tx = -Math.sin(a0 + 2.75), ty = Math.cos(a0 + 2.75);
    g.fillStyle = col; g.strokeStyle = INKC; g.lineWidth = 10; g.beginPath();
    g.moveTo(ax + tx * 50, ay + ty * 50); g.lineTo(ax - tx * 20 + ty * 50, ay - ty * 20 - tx * 50); g.lineTo(ax - tx * 20 - ty * 50, ay - ty * 20 + tx * 50); g.closePath(); g.fill(); g.stroke(); } };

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
const SPEECH = { darsih: [[634, 702], [1893, 1898], [1922, 1952]], ningsih: [[778, 818], [830, 848]], ujang: [[2047, 2110], [2132, 2194], [2217, 2241]] } as Record<string, number[][]>;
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
const TR = CURB;   // trotoar top
/** the kangkung card: 0.2 m wide, 0.44 m tall, its raffia loop at the top */
const KW = 0.2, KH = 0.44, TW = 0.2, TH = 0.25;
/** where Mang Ujang stands to hang a bundle on the nail (just east of it, half a step back from the fence) */
const HANG: [number, number] = [HOOK[0] + 0.62, FENCE_Z - 0.55];
/** where Bu Darsih peeks at the fence (east of the nail) */
const PEEK: [number, number] = [HOOK[0] + 0.5, FENCE_Z - 0.66];
/** Pak Harun at the nail (west of it) */
const HARUN_AT: [number, number] = [HOOK[0] - 0.4, FENCE_Z - 0.55];
/** behind the tiang listrik (east of it: hidden from the cart, which stops to the west) */
const HIDE: [number, number] = [TIANG[0] + 0.36, TIANG[1] + 0.05];
const UX = (cx: number) => cx + 1.38;   // Mang Ujang's spot behind the westbound cart's handle
export const stage = (id: number, f: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [], pot: "dry", cart: null, gate: 0 };
  const s = SHOTS[id - 1], t = f / FPS;
  LNAME = s.light;
  findSun(cam, SUN);
  const sw = (a: number, k = 1) => 3 * Math.sin(t * 2.2 * k + a);
  const wob = (a: number) => ({ headTilt: sw(a) });
  const W: [number, number] = [-1, 0];
  /** the cart heading west with its front at cx; roll = distance rolled */
  const cartAt = (cx: number) => { out.cart = { x: cx, z: CART_Z, dx: -1, dz: 0, roll: 40 - cx, left: 3 }; };
  /** Mang Ujang pushing (or holding) the handle of the cart at cx */
  const ujangCart = (cx: number, moving: boolean, e: Expr, more: Partial<Opt> = {}) => {
    const me: [number, number] = [UX(cx), CART_Z], gx = cx + 1.17;
    const a = onCard(cam, me, [gx, TR + 0.935, CART_Z + 0.33]), b = onCard(cam, me, [gx, TR + 0.935, CART_Z - 0.33]);
    const pr: FrontOpts["prop"] = ["push", a[0], a[1], b[0], b[1]];
    if (moving) go(out, cam, t, 1, "ujang", UJANG, "ujang", [me[0], TR, me[1]], W, { expr: e, rate: 1.6, stride: 0.85, prop: pr });
    else put(out, cam, t, 1, "ujang", UJANG, "ujang", [me[0], TR, me[1]], { expr: e, face: W, prop: pr, ...wob(1), ...more });
  };
  /** a kangkung bundle card with its loop at the world point (x, y, z) */
  const kangkung = (x: number, y: number, z: number, key = "kangkung") => card(out, key, 256, 512, kangkungDraw, x, y - KH / 2, z, KW, KH, false);
  const tempe = (x: number, y: number, z: number) => card(out, "tempe", 256, 320, tempeDraw, x, y - TH / 2, z, TW, TH, false);
  /** a bundle carried in the hand of someone standing at me, the loop at world point q: the arm reaches it exactly */
  const carry = (me: [number, number], q: [number, number, number]) => { kangkung(q[0], q[1], q[2]); const c = onCard(cam, me, q); return ["grab", c[0], c[1]] as FrontOpts["prop"]; };
  /** the hang: the loop goes from the hand (low, in front of him) up onto the nail between f0 and f1 */
  const hangPath = (me: [number, number], f0: number, f1: number, hook: [number, number, number] = HOOK): [number, number, number] => {
    const k = smooth(ramp(f, f0, f1)), lo: [number, number, number] = [me[0] - 0.22, TR + 0.82, me[1] + 0.25];
    return [lo[0] + (hook[0] - lo[0]) * k, lo[1] + (hook[1] - lo[1]) * k, lo[2] + (hook[2] - lo[2]) * k];
  };
  /** the hanging bundle on the nail */
  const onHook = (hook: [number, number, number] = HOOK) => kangkung(hook[0], hook[1] + 0.02, hook[2]);
  const creak = (f0: number) => { if (f >= f0 && f < f0 + 30) card(out, "creak" + Math.floor((f - f0) / 4), 256, 256, (p) => fxCreak(p, (f - f0) / 30), GATE_X - 0.35, TR + 1.4, FENCE_Z - 0.1, 0.55, 0.55, false); };

  if (id === 1) {
    // ---- pagi pertama: the cart parked by the blue fence; Mang Ujang hangs a bundle on the nail (70-90), does not knock, walks back, pushes off ----
    cartAt(CART_STOP);
    const e = ex(f, [[0, "smile_closed"], [162, "neutral"], [200, "smile_closed"], [217, "smile"]]);
    if (f < 172) {
      const q: [number, number, number] = f < 70 ? [HANG[0] - 0.22, TR + 0.82, HANG[1] + 0.25] : hangPath(HANG, 70, 92);
      const lookDoor = f >= 150 && f < 172;
      if (f < 94) put(out, cam, t, 1, "ujang", UJANG, "ujang", [HANG[0], TR, HANG[1]], { expr: e, face: [-0.35, 1], prop: carry(HANG, q), ...wob(1) });
      else { onHook(); put(out, cam, t, 1, "ujang", UJANG, "ujang", [HANG[0], TR, HANG[1]], { expr: e, face: lookDoor ? [-0.6, 1] : [-0.2, 1], ...wob(1) }); }
    } else {
      onHook();
      const w = trackAt([[172, HANG[0], HANG[1]], [210, UX(CART_STOP), CART_Z]], f);
      if (w.mv) go(out, cam, t, 1, "ujang", UJANG, "ujang", [w.x, TR, w.z], [w.dx, w.dz], { expr: e, rate: 1.6, stride: 0.85 });
      else { const cx = CART_STOP - leaveRun(f, 232, 0.8, 1.2); cartAt(cx); ujangCart(cx, f >= 232, e); }
    }
  } else if (id <= 4) {
    // ---- pagi lain, tiga bulan kemudian (shot 2-4): the routine at the fence, then the lapak sayur gossip, then the pos ronda across the road ----
    // the cart: from the east (258), stops by the fence (385); Mang Ujang hangs the bundle (392-444); pushes west, whistling (470+)
    const uE = ex(f, [[258, "smile_closed"], [413, "smile"], [470, "smile_closed"], [488, "whistle"], [530, "smile_closed"]]);
    let cx: number;
    if (f < 385) cx = CART_STOP + brakeRun(f, 345, 385, 1.4);
    else if (f < 470) cx = CART_STOP;
    else cx = CART_STOP - leaveRun(f, 470, 0.8, 1.25);
    if (cx > -40) cartAt(cx);
    const hand: [number, number, number] = [cx + 1.17, TR + 0.95, CART_Z - 0.36];   // the bundle hangs from the near grip until he takes it
    if (f < 388) { if (f < 385 || true) kangkung(hand[0], hand[1], hand[2]); ujangCart(cx, f < 385, uE); }
    else if (f < 470) {
      const w = trackAt([[388, UX(cx), CART_Z], [408, HANG[0], HANG[1]], [446, HANG[0], HANG[1]], [466, UX(cx), CART_Z]], f);
      if (f < 446) {
        if (w.mv) { const v = go(out, cam, t, 1, "ujang", UJANG, "ujang", [w.x, TR, w.z], [w.dx, w.dz], { expr: uE, rate: 1.7, stride: 0.8 });
          const q: [number, number, number] = v.side ? [w.x + 0.2 * w.dx, TR + 0.82, w.z + 0.2 * w.dz - 0.05] : [w.x + 0.22, TR + 0.82, w.z - 0.2];
          if (v.side) kangkung(q[0], q[1], q[2]); else { /* front / back: the hand holds the loop */ kangkung(q[0], q[1], q[2]); } }
        else { const q = hangPath(HANG, 413, 440); put(out, cam, t, 1, "ujang", UJANG, "ujang", [HANG[0], TR, HANG[1]], { expr: uE, face: [-0.35, 1], prop: f < 444 ? carry(HANG, q) : undefined, ...wob(1) }); if (f >= 444) onHook(); }
      } else {
        onHook();
        if (w.mv) go(out, cam, t, 1, "ujang", UJANG, "ujang", [w.x, TR, w.z], [w.dx, w.dz], { expr: uE, rate: 1.7, stride: 0.8 });
        else ujangCart(cx, false, uE);
      }
    } else {
      onHook();
      if (cx > -40) ujangCart(cx, true, uE);
      if (f >= 486 && f < 540) for (let k = 0; k < 2; k++) { const u = (f - 486 - k * 12) / 40; if (u > 0 && u < 1) card(out, "note" + k, 256, 256, (p) => fxNote(p, k, "#1f2a44"), UX(cx) + 0.2 + 0.3 * u, TR + 1.9 + 0.35 * u, CART_Z - 0.1, 0.26, 0.26, false); }
    }
    // the lapak sayur: Bu Lapak behind the table, the three ibu-ibu at the front; they whisper (587), Darsih (634-757), Ningsih (778-893)
    if (f >= 500 && f < 1141) {
      const DX = -2.45, NX = -1.95, SX = -2.88, IZ = 9.72;
      const whisper = f >= 587 && f < 640;
      const dE = ex(f, [[500, "smile_closed"], [587, "nervous"], [634, "grin"], [700, "grin"], [748, "stern"], [778, "stern"], [800, "nervous"], [864, "stern"]]);
      const nE = ex(f, [[500, "smile_closed"], [587, "nervous"], [634, "shock"], [670, "nervous"], [778, "smile_closed"], [807, "laugh"], [830, "smile_closed"]]);
      put(out, cam, t, 5, "warga", BU_LAPAK, "lapak", [-2.2, TR, 10.75], { expr: ex(f, [[500, "smile_closed"], [640, "shock"], [700, "smile_closed"]]), look: -1, ...wob(5) });
      put(out, cam, t, 2, "darsih", DARSIH, "darsih", [DX, TR, IZ], { expr: dE, look: f < 760 ? 1 : 1, headTilt: whisper ? 10 : f >= 634 && f < 702 ? 5 * Math.sin(t * 5) : sw(2), wave: f >= 645 && f < 668 ? 1 : undefined, ...talk("darsih", f) });
      put(out, cam, t, 3, "ningsih", NINGSIH, "ningsih", [NX, TR, IZ + 0.05], { expr: nE, look: -1, headTilt: whisper ? -10 : sw(3), wave: f >= 795 && f < 820 ? 1 : undefined, ...talk("ningsih", f) });
      // Bu Sri listens, then hurries across the road to the pos ronda with her shopping (850-985)
      const sE = ex(f, [[500, "smile_closed"], [587, "nervous"], [634, "grin"], [850, "grin"], [985, "nervous"], [1029, "shock"], [1060, "grin"]]);
      const sw0 = trackAt([[850, SX, IZ - 0.15], [870, SX - 0.6, 8.6], [985, -7.35, -0.35]], f);
      if (sw0.mv) go(out, cam, t, 4, "sri", SRI, "sri", [sw0.x, sw0.z > 8 || sw0.z < 1 ? TR : 0, sw0.z], [sw0.dx, sw0.dz], { expr: sE, rate: 2.3, stride: 1.1 });
      else put(out, cam, t, 4, "sri", SRI, "sri", [sw0.x, TR, f < 850 ? IZ - 0.15 : sw0.z], { expr: sE, look: f < 850 ? 1 : -1, headTilt: whisper ? 8 : f >= 1029 && f < 1050 ? 10 : sw(4), wave: f >= 980 && f < 1000 ? 1 : undefined });
      // help cards: the heart ("naksir janda", 645), the wilted leftovers ("sayur sisa", 795-850)
      help(out, f, 645, 712, "heart", 256, 256, heartDraw, DX - 0.05, TR + 1.99, IZ - 0.4, 0.24, 0.24);
      help(out, f, 795, 858, "layu", 512, 512, layuDraw, NX + 0.05, TR + 2.2, IZ + 0.1, 0.48, 0.48);
    }
    // the pos ronda: two bapak on its raised floor; "punya utang" (1029), "cari muka" (1089)
    if (f >= 880) {
      const B: [number, number][] = [[POS.x0 + 0.9, POS.z1 + SEAT_DZ], [POS.x0 + 1.7, POS.z1 + SEAT_DZ]];
      const bE = (v: number) => ex(f, [[880, "smile_closed"], [985, v ? "nervous" : "neutral"], [1029, v ? "shock" : "stern"], [1060, "nervous"], [1089, v ? "grin" : "stern"]]);
      for (let v = 0; v < 2; v++) put(out, cam, t, 30 + v, "warga", WARGA(v), "bp" + v, [B[v][0], TR, B[v][1]], { expr: bE(v), mode: "sit", seat: Math.round(0.55 / SU), look: 1, headTilt: f >= 1029 && f < 1045 ? 8 : sw(30 + v) });
      help(out, f, 1029, 1085, "utang", 512, 320, bubbleDraw("UTANG?", "#d8392f", -1), B[0][0] + 0.15, TR + 1.95, B[0][1] + 0.1, 0.62, 0.39);
      help(out, f, 1089, 1141, "carimuka", 512, 320, bubbleDraw("CARI MUKA?", "#2f62c8", 1), B[1][0] + 0.3, TR + 1.95, B[1][1] + 0.1, 0.66, 0.41);
    }
    // help cards: "tiga bulan" (262), "jam enam lewat sedikit" (311)
    help(out, f, 262, 312, "3bulan", 512, 256, tagDraw("3 BULAN", "#2f8a3a", 112), UX(cx) + 0.15, TR + 2.3, CART_Z - 0.2, 0.8, 0.4);
    help(out, f, 314, 372, "jam", 512, 560, jamDraw, UX(cx) + 0.15, TR + 2.25, CART_Z - 0.2, 0.5, 0.55);
  } else if (id <= 9) {
    // ---- Senin (shot 5-9): Bu Darsih spies from the tiang listrik; the gate opens; Pak Harun; she runs after the cart to the ujung gang ----
    help(out, f, 1141, 1196, "senin", 512, 512, seninDraw, -3.55, TR + 1.75, 9.35, 0.42, 0.42);
    // the cart: parked by the fence, leaves at 1258, stops at the ujung gang (1345) where he tidies his vegetables
    const cx = f < 1258 ? CART_STOP : Math.max(CART_END, CART_STOP - leaveRun(f, 1258, 0.8, 1.3));
    const parked = cx <= CART_END + 0.001;
    cartAt(cx);
    const uE = ex(f, [[1141, "smile_closed"], [1893, "shock"], [1905, "neutral"], [1922, "nervous"], [1979, "smile_closed"], [2003, "smile"], [2047, "smile_closed"], [2101, "sad"], [2132, "smile_closed"], [2182, "smile"], [2217, "smile"]]);
    if (f < 1220) {
      // hangs the bundle (1176-1204), then goes back to the handle
      const q = hangPath(HANG, 1176, 1204);
      if (f < 1206) put(out, cam, t, 1, "ujang", UJANG, "ujang", [HANG[0], TR, HANG[1]], { expr: uE, face: [-0.35, 1], prop: carry(HANG, q), ...wob(1) });
      else { onHook(); put(out, cam, t, 1, "ujang", UJANG, "ujang", [HANG[0], TR, HANG[1]], { expr: uE, face: [-0.2, 1], ...wob(1) }); }
    } else {
      if (f < 1560) onHook();
      const w = trackAt([[1220, HANG[0], HANG[1]], [1250, UX(CART_STOP), CART_Z]], f);
      if (f < 1250 && w.mv) go(out, cam, t, 1, "ujang", UJANG, "ujang", [w.x, TR, w.z], [w.dx, w.dz], { expr: uE, rate: 1.6, stride: 0.85 });
      else if (!parked || f < 1893) ujangCart(cx, !parked && f >= 1258, uE);
      else {
        // at the ujung gang: turns round at "Mang!" (1893) and talks to her
        const me: [number, number] = [UX(CART_END), CART_Z];
        put(out, cam, t, 1, "ujang", UJANG, "ujang", [me[0], TR, me[1]], { expr: uE, look: lookTo(cam, me, [me[0] + 1, me[1]]), headTilt: f >= 2047 ? 4 * Math.sin(t * 4) : sw(1), wave: f >= 2217 && f < 2241 ? 1 : undefined, ...talk("ujang", f) });
      }
    }
    // Bu Darsih: behind the tiang (1141-1290), creeps to the fence (1290-1360), peeks (1360-1800), runs after the cart (1803-1880), talks
    const dE = ex(f, [[1141, "grin"], [1250, "nervous"], [1299, "grin"], [1380, "shock"], [1420, "nervous"], [1477, "grin"], [1520, "shock"], [1570, "dazed"], [1640, "nervous"], [1684, "sad"], [1803, "nervous"], [1893, "pained"], [1922, "sad"], [2003, "nervous"], [2101, "sad"], [2182, "relief_open"], [2229, "smile"]]);
    const dw = trackAt([[1290, HIDE[0], HIDE[1]], [1360, PEEK[0], PEEK[1]], [1803, PEEK[0], PEEK[1]], [1880, UX(CART_END) + 0.75, CART_Z + 0.3]], f);
    if (f < 1290) put(out, cam, t, 2, "darsih", DARSIH, "darsih", [HIDE[0], TR, HIDE[1]], { expr: dE, look: lookTo(cam, HIDE, [HANG[0], HANG[1]]), headTilt: -12 + sw(2), tilt: -6 });
    else if (dw.mv) go(out, cam, t, 2, "darsih", DARSIH, "darsih", [dw.x, TR, dw.z], [dw.dx, dw.dz], f < 1400 ? { expr: dE, rate: 1.3, stride: 0.6 } : { expr: dE, rate: 2.4, stride: 1.15 });
    else if (f < 1880) put(out, cam, t, 2, "darsih", DARSIH, "darsih", [PEEK[0], TR, PEEK[1]], { expr: dE, look: lookTo(cam, PEEK, [GATE_X, FENCE_Z]), headTilt: f >= 1520 && f < 1540 ? -12 : sw(2), tilt: f < 1440 ? -5 : 0 });
    else { const me: [number, number] = [dw.x, dw.z]; put(out, cam, t, 2, "darsih", DARSIH, "darsih", [me[0], TR, me[1]], { expr: dE, look: lookTo(cam, me, [UX(CART_END), CART_Z]), headTilt: sw(2), wave: f >= 1893 && f < 1906 ? 1 : undefined, ...talk("darsih", f) }); }
    // the gate creaks open (1380-1410); Pak Harun comes to it (1370-1395), steps out (1440-1500), takes the kangkung (1575-1600)
    out.gate = smooth(ramp(f, 1382, 1410));
    if (id >= 6) creak(1386);
    if (f >= 1365 && f < 1900) {
      const hE = ex(f, [[1365, "neutral"], [1477, "smile_closed"], [1600, "smile"], [1640, "smile_closed"], [1684, "sad"], [1727, "nervous"], [1771, "smile_closed"]]);
      const hw = trackAt([[1365, GATE_X + 0.2, DOOR[1] - 0.1], [1405, GATE_X + 0.25, FENCE_Z + 0.45], [1440, GATE_X + 0.25, FENCE_Z + 0.45], [1500, GATE_X + 0.3, FENCE_Z - 0.6], [1560, HARUN_AT[0], HARUN_AT[1]], [1800, HARUN_AT[0], HARUN_AT[1]], [1880, GATE_X + 0.25, FENCE_Z + 0.6]], f);
      const yard = hw.z > FENCE_Z;
      if (hw.mv) go(out, cam, t, 6, "harun", HARUN, "harun", [hw.x, TR + (yard ? 0.08 : 0), hw.z], [hw.dx, hw.dz], { expr: hE, rate: 1.1, stride: 0.5, prop: f >= 1600 ? ["item", 17, 0] : undefined });
      else if (f < 1575) put(out, cam, t, 6, "harun", HARUN, "harun", [hw.x, TR + (yard ? 0.08 : 0), hw.z], { expr: hE, look: lookTo(cam, [hw.x, hw.z], [PEEK[0], PEEK[1]]), ...wob(6) });
      else if (f < 1602) { const q = hangPath(HARUN_AT, 1575, 1600, HOOK); const qq: [number, number, number] = [q[0], HOOK[1] - (q[1] - HOOK[1]) * 0 , q[2]]; void qq;
        const rq: [number, number, number] = [HOOK[0] + (HARUN_AT[0] + 0.18 - HOOK[0]) * smooth(ramp(f, 1585, 1600)), HOOK[1] + (TR + 1.08 - HOOK[1]) * smooth(ramp(f, 1585, 1600)), HOOK[2] + (HARUN_AT[1] + 0.25 - HOOK[2]) * smooth(ramp(f, 1585, 1600))];
        put(out, cam, t, 6, "harun", HARUN, "harun", [HARUN_AT[0], TR, HARUN_AT[1]], { expr: hE, face: [0.35, 1], prop: carry(HARUN_AT, rq), ...wob(6) }); }
      else put(out, cam, t, 6, "harun", HARUN, "harun", [HARUN_AT[0], TR, HARUN_AT[1]], { expr: hE, look: lookTo(cam, HARUN_AT, [PEEK[0], PEEK[1]]), prop: ["item", 17, 0], headTilt: f >= 1684 && f < 1727 ? -8 : sw(6) });
    }
    // memories over Pak Harun: the chalkboard (1610), his wife (1684), the market far away (1745)
    help(out, f, 1610, 1680, "papan", 512, 360, papanDraw, HARUN_AT[0] + 0.3, TR + 1.95, HARUN_AT[1] - 0.1, 0.56, 0.39);
    help(out, f, 1684, 1740, "foto", 512, 512, fotoDraw, HARUN_AT[0] + 0.3, TR + 1.95, HARUN_AT[1] - 0.1, 0.4, 0.4);
    help(out, f, 1742, 1800, "pasar", 512, 512, pasarDraw, HARUN_AT[0] + 0.3, TR + 1.95, HARUN_AT[1] - 0.1, 0.44, 0.44);
    // what Mang Ujang tells her: the empty lunch box (2091), the rice shared in half (2161-2194), "gantian" (2217)
    const UB: [number, number, number] = [UX(CART_END) + 0.4, TR + 2.08, CART_Z - 0.1];
    help(out, f, 2091, 2140, "bekal", 512, 512, bekalDraw, UB[0], UB[1], UB[2], 0.48, 0.48);
    help(out, f, 2149, 2205, "nasi", 512, 512, nasiDraw, UB[0], UB[1], UB[2], 0.5, 0.5);
    help(out, f, 2182, 2212, "separuh", 512, 256, tagDraw("½", "#d8392f", 170), UB[0] - 0.25, UB[1] + 0.2, UB[2] - 0.05, 0.4, 0.2);
    help(out, f, 2217, 2278, "ganti", 512, 512, gantiDraw, UB[0], UB[1], UB[2], 0.46, 0.46);
  } else {
    // ---- besok paginya (shot 10): two bundles on the nails, the kangkung and the tempe from Bu Darsih; Pak Harun at the gate; the two peek from the tiang ----
    onHook(); tempe(HOOK2[0], HOOK2[1] + 0.02, HOOK2[2]);
    out.gate = 1;
    const cx = TIANG[0] + 2.6; cartAt(cx);
    help(out, f, 2350, 2405, "dua", 512, 256, tagDraw("2", "#2f8a3a", 180), (HOOK[0] + HOOK2[0]) / 2 + 0.2, HOOK[1] + 0.42, HOOK[2] - 0.35, 0.36, 0.18);
    const hE = ex(f, [[2278, "smile_closed"], [2408, "smile"], [2468, "relief_open"]]);
    const hw = trackAt([[2380, GATE_X + 0.25, FENCE_Z + 0.5], [2440, GATE_X + 0.45, FENCE_Z - 0.45]], f);
    if (f >= 2380) {
      if (hw.mv) go(out, cam, t, 6, "harun", HARUN, "harun", [hw.x, TR + (hw.z > FENCE_Z ? 0.08 : 0), hw.z], [hw.dx, hw.dz], { expr: hE, rate: 1.1, stride: 0.5 });
      else put(out, cam, t, 6, "harun", HARUN, "harun", [hw.x, TR + (hw.z > FENCE_Z ? 0.08 : 0), hw.z], { expr: hE, look: lookTo(cam, [hw.x, hw.z], [HOOK[0], HOOK[1]]), ...wob(6) });
    }
    const dE = ex(f, [[2278, "smile_closed"], [2440, "grin"], [2468, "smile"]]);
    put(out, cam, t, 2, "darsih", DARSIH, "darsih", [HIDE[0], TR, HIDE[1]], { expr: dE, look: lookTo(cam, HIDE, [GATE_X, FENCE_Z]), headTilt: -10 + sw(2), tilt: -5 });
    put(out, cam, t, 1, "ujang", UJANG, "ujang", [HIDE[0] + 0.55, TR, HIDE[1] - 0.45], { expr: ex(f, [[2278, "smile_closed"], [2440, "smile"]]), look: lookTo(cam, [HIDE[0] + 0.55, HIDE[1] - 0.45], [GATE_X, FENCE_Z]), headTilt: 8 + sw(1) });
  }
  void smooth; void LIGHTS; void NOINK; void CARD_K; void cardShade; void blobMaterial; void bodyFront; void bodySide; void soldier; void townsfolk; void fxPuff; void fxContact; void PLACE; void TREE; void SCHOOL; void RUMAH; void LAMPS; void SKINS;
  return out;
};
