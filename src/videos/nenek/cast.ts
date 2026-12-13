// Our cast as lit flat sprites in the 3D world (template cast.ts infrastructure + the cast of this short).
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxContact, fxShadow, fxPuff, soldier, townsfolk,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import TALK from "../../../stories/nenek/audio/talk.json";
import { FPS, SHOTS, PLACE, V3, smooth, clamp01, camAt } from "./story";
import { POT, POT_H, KURSI, SUMUR, WARUNG, JOKO_CART, MUSHOLA } from "./layout";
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
export type Stage = { places: Place[]; fx: FxPlace[]; pot: "dry" | "green" | "sprout" };
// ---------------- tokoh ----------------
const NENEK: Outfit = { jacket: "#d6b48a", dress: "#8a5a3a", pattern: "batik", shawl: "#c98a7a", pants: "#5a3a26", boots: "#3a2a20", hat: "hair", hair: "#ece8e2", bun: true, skin: SKINS[1] };
const NENEK_Y: Outfit = { ...NENEK, hair: "#2a1d16", jacket: "#e0b0a0" };
const SINTA: Outfit = { jacket: "#f0e0b8", pants: "#3a5a8a", boots: "#c8b090", hat: "hair", hair: "#1e1a1c", pony: true, skin: SKINS[2] };
const BAMBANG: Outfit = { pack: "#4a5a3a", jacket: "#6a8ab8", pants: "#1e1a1c", boots: "#2a1d16", hat: "hair", hair: "#1e1a1c", skin: SKINS[3] };
const BAMBANG_Y: Outfit = { ...BAMBANG, pack: undefined, jacket: "#d8d0b8", pants: "#3d4466" };
const PAINEM: Outfit = { jacket: "#4a9a5a", dress: "#4a9a5a", pants: "#3d4440", boots: "#5a3b2a", hat: "hair", hair: "#1e1a1c", bun: true, pattern: "floral", skin: SKINS[2], build: "stout" };
const JOKO: Outfit = { jacket: "#8a8e98", dress: "#8a5a3a", pants: "#3d4466", boots: "#2a1d16", hat: "cap", cap: "#3a3a40", skin: SKINS[3] };
const DAFA: Outfit = { jacket: "#d8392f", pants: "#8a5a3a", boots: "#2a1d16", hat: "hair", hair: "#1e1a1c", build: "kid", skin: SKINS[2] };
const HAJI: Outfit = { jacket: "#f4f1ea", dress: "#4a6a5a", pattern: "check", beard: "#ece8e0", pants: "#3d6a5a", boots: "#3a2a20", hat: "peci", cap: "#f4f1ea", moustache: "#e8e4dc", skin: SKINS[1] };
const WARGA = (v: number): Outfit => ({ jacket: ["#3d6a8a", "#8a4a3a", "#5a8a3a", "#c8a06a"][v % 4], dress: v % 2 ? "#a86a8a" : undefined, pants: "#3d4440", boots: "#2a1d16", hat: v % 3 === 0 ? "cap" : "hair", cap: "#3d4466", hair: "#1e1a1c", skin: SKINS[v % 4] });
/** every name a shot must show (check_frames.mjs projects these through the camera); REQ_FROM = only from that frame on */
export const REQUIRED: Record<number, string[]> = {
  1: ["nenek"], 2: ["nenek"], 3: ["painem"], 4: ["sinta"], 5: ["nenek"], 6: ["nenek"], 7: ["nenek", "sinta"], 8: ["bambang"], 9: ["nenek"], 10: ["bambang"], 11: ["nenek"],
};
export const REQ_FROM: Record<number, number> = { 5: 560, 11: 1690 };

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
const SPEECH = { nenek: [[691, 758], [881, 964]], painem: [[381, 430]], sinta: [[537, 590]], bambang: [[1145, 1252]] } as Record<string, number[][]>;
const talk = (who: string, f: number) => { for (const [a, b] of SPEECH[who] ?? []) if (f >= a && f < b) return speak(f); return {}; };
const ex = (f: number, steps: [number, Expr][]): Expr => { let e = steps[0][1]; for (const [s, x] of steps) if (f >= s - 2) e = x; return e; };
/** the gayung tilts up over 8 frames, holds 22, comes back over 8: one pour every 44 frames inside [f0, f1) */
const pourK = (f: number, f0: number, f1: number) => { if (f < f0 || f >= f1) return 0; const ph = (f - f0) % 44; return ph < 8 ? ph / 8 : ph < 30 ? 1 : ph < 38 ? (38 - ph) / 8 : 0; };
const NX = POT[0] - 0.78, NZ = POT[1] - 0.2;       // Nenek beside the pot (the pot is to her right on screen)
const potTop = (dx = 0): [number, number, number] => [POT[0] + dx, POT_H + 0.5, POT[1]];

export const stage = (id: number, f: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [], pot: id === 8 ? "green" : id === 11 && f >= 1655 ? "sprout" : "dry" };
  const s = SHOTS[id - 1], t = f / FPS;
  LNAME = s.light;
  findSun(cam, SUN);
  const sw = (a: number, k = 1) => 3 * Math.sin(t * 2.2 * k + a);
  const wob = (a: number) => ({ headTilt: sw(a) });
  const prop = (key: string, draw: (p: Pen) => void, x: number, y: number, z: number, w: number, h: number, cw = 256, ch = 256) => card(out, key, cw, ch, draw, x, y, z, w, h);
  /** Nenek at the pot with her gayung: the hand is projected to a point above the pot, and the water falls while it tilts */
  const nenekPour = (nx: number, nz: number, k: number, expr: Expr, extra: Partial<Opt> = {}) => {
    const hp = onCard(cam, [nx, nz], potTop(-0.2));
    put(out, cam, t, 1, "nenek", NENEK, "nenek", [nx, 0, nz], { expr, look: 0, prop: ["pour", hp[0], hp[1], k], ...wob(1), ...extra }, 0.94);
    if (k > 0.45) {
      card(out, "air" + (f % 3), 256, 256, waterDraw(f % 3), POT[0] - 0.03, POT_H + 0.36, POT[1], 0.1, 0.5, true);
      if (f % 4 < 2) card(out, "cipratan", 256, 256, splashDraw, POT[0], POT_H + 0.05, POT[1] + 0.03, 0.34, 0.2, true);
    }
  };
  if (id <= 2) {
    // ---- teras rumah Nenek, pagi: Nenek menyiram pot yang rantingnya sudah kering; daun kering berguguran ----
    if (f < 236) nenekPour(NX, NZ, pourK(f, 36, 232), ex(f, [[0, "smile_closed"]]));
    else {   // mengelap bibir pot dengan ujung kebaya
      const dx = 0.16 * Math.sin((f - 236) * 0.5), rim = potTop(-0.1 + dx);
      const hp = onCard(cam, [NX, NZ], [rim[0], POT_H + 0.02, rim[2]]);
      put(out, cam, t, 1, "nenek", NENEK, "nenek", [NX, 0, NZ], { expr: "smile_closed", look: 0, prop: ["grab", hp[0], hp[1]], ...wob(1) }, 0.94);
      card(out, "kain", 256, 256, kainDraw, rim[0], POT_H + 0.02, rim[2] + 0.02, 0.2, 0.2, true);
    }
    const w = trackAt([[0, -21, 1.6], [300, -3.5, 1.6]], f);
    go(out, cam, t, 3, "warga", WARGA(2), "w2", [w.x, 0, w.z], [1, 0], { expr: "smile_closed", rate: 1.7, stride: 1.1 });
    if (f >= 240) for (let k = 0; k < 7; k++) {          // dry leaves let go of the twigs ("daunnya gugur semua", 259)
      const f0 = 244 + k * 6, u = clamp01((f - f0) / 46);
      if (u <= 0) continue;
      const y = 0.95 - (0.95 - (POT_H + 0.03)) * u * u * 0.5 - 0.5 * (0.95 - POT_H - 0.03) * u, x = POT[0] - 0.22 + (k % 4) * 0.15 + 0.07 * Math.sin(u * 7 + k);
      card(out, "daun" + (k % 2), 256, 256, leafDraw(k % 2 ? "#a06a2a" : "#b8843a"), x, Math.max(POT_H + 0.03, y), POT[1] + 0.1 + (k % 3) * 0.08, 0.12, 0.09, false, u * 5 + k);
    }
  } else if (id === 3) {
    // ---- warung kopi di ujung gang: Bu Painem dan warga berbisik ----
    const bz = WARUNG.z1 + 0.58 + SEAT_DZ, bx = (WARUNG.x0 + WARUNG.x1) / 2;
    const qt = f >= 381 && f < 432;
    put(out, cam, t, 4, "painem", PAINEM, "painem", [bx - 1.1, 0, bz], { expr: qt ? "grin" : ex(f, [[0, "smile_closed"], [421, "laugh"]]), mode: "sit", seat: SEAT, look: -1, headTilt: qt ? -6 : 5 + sw(4), ...talk("painem", f) });
    put(out, cam, t, 5, "warga", WARGA(1), "w1", [bx, 0, bz], { expr: ex(f, [[0, "smile_closed"], [330, "grin"], [421, "laugh"]]), mode: "sit", seat: SEAT, look: -1, headTilt: f >= 320 ? 7 : sw(5) });
    put(out, cam, t, 6, "warga", WARGA(3), "w3", [bx + 1.1, 0, bz], { expr: ex(f, [[0, "smile_closed"], [335, "smile"], [421, "laugh"]]), mode: "sit", seat: SEAT, look: -1, headTilt: f >= 330 ? 8 : sw(6) });
    prop("sapu", sapu, bx - 1.75, 0.55, bz + 0.05, 0.5, 0.5);
  } else if (id === 4) {
    // ---- pasar bunga: Mas Joko menawarkan melati segar; Sinta teringat pot kering di teras ----
    const jx = JOKO_CART[0] - 0.1, jz = JOKO_CART[1] + 0.75;
    put(out, cam, t, 7, "joko", JOKO, "joko", [jx, 0, jz], { expr: ex(f, [[0, "grin"]]), look: -1, ...wob(7), prop: ["item", 6, 0] });
    const sx = JOKO_CART[0] - 1.6, sz = JOKO_CART[1] - 1.4;
    put(out, cam, t, 2, "sinta", SINTA, "sinta", [sx, 0, sz], { expr: ex(f, [[0, "neutral"], [498, "dazed"], [520, "nervous"]]), look: 1, ...wob(2), prop: ["item", 7, 0] });
    const th = pop(f, 500, 9);
    if (f >= 498) card(out, "pikir", 512, 512, thoughtDraw, sx - 0.55, 2.75, sz, 0.9 * th, 0.9 * th, false);
  } else if (id === 5 || id === 6) {
    // ---- halaman samping dan sumur: Nenek mengambil air, Sinta mengikuti dan bertanya ----
    const nw: WP[] = [[538, NX, NZ], [556, -9.3, -2.4], [588, -7.6, -4.8], [624, SUMUR.x - 0.3, SUMUR.z + 0.95]];
    const n = trackAt(nw, f);
    const hold: Opt["prop"] = null;
    const sx0 = trackAt(nw, f - 24);
    void hold;
    if (f < 626) {
      go(out, cam, t, 1, "nenek", NENEK, "nenek", [n.x, 0, n.z], [n.dx || 1, n.dz], { expr: "smile_closed", rate: 1.5, stride: 1.0, scale: 0.94 });
      const sd = trackAt([[538, -11.9, -2.5], [546, -11.5, -2.4], ...nw.slice(1).map(([a, x, z]) => [a + 22, x - 0.5, z + 0.2] as WP)], f);
      if (sd.mv) go(out, cam, t, 2, "sinta", SINTA, "sinta", [sd.x, 0, sd.z], [sd.dx, sd.dz], { expr: f >= 537 ? "nervous" : "neutral", rate: 1.5, stride: 1.0, ...talk("sinta", f) });
      else put(out, cam, t, 2, "sinta", SINTA, "sinta", [sd.x, 0, sd.z], { expr: "nervous", look: 1, ...wob(2), ...talk("sinta", f), prop: ["item", 7, 0] });
    } else {
      // at the sumur: Nenek dips her gayung in the timba, smiles, answers; Sinta watches
      const hp = onCard(cam, [SUMUR.x - 0.3, SUMUR.z + 0.95], [SUMUR.x + 0.2, 1.0, SUMUR.z + 0.45]);
      const dip = 0.15 + 0.15 * Math.sin(t * 3);
      put(out, cam, t, 1, "nenek", NENEK, "nenek", [SUMUR.x - 0.3, 0, SUMUR.z + 0.95], { expr: ex(f, [[0, "smile_closed"], [631, "smile"], [665, "smile_closed"], [691, "smile"]]), look: 1, prop: ["pour", hp[0], hp[1], dip], ...wob(1), ...talk("nenek", f) }, 0.94);
      put(out, cam, t, 2, "sinta", SINTA, "sinta", [SUMUR.x - 1.55, 0, SUMUR.z + 0.95 - 0.3], { expr: ex(f, [[0, "nervous"], [757, "dazed"]]), look: 1, ...wob(2), prop: ["item", 7, 0] });
    }
    if (f >= 626) { /* nothing else */ }
    // the lush pots are part of the yard (places.ts); a hen-free yard, only the two of them
    void n; void sx0;
  } else if (id === 7) {
    // ---- teras: Nenek menyiram dan berbisik; Sinta mendengar ----
    const k = pourK(f, 790, 880);
    nenekPour(NX, NZ, f < 880 ? k : 0.0, ex(f, [[0, "smile_closed"], [881, "smile_closed"], [950, "nervous"]]), { ...talk("nenek", f), headTilt: f >= 881 ? 8 : sw(1) });
    put(out, cam, t, 2, "sinta", SINTA, "sinta", [-12.15, 0, -2.55], { expr: ex(f, [[0, "nervous"], [826, "shock"], [885, "dazed"]]), look: 1, ...wob(2) });
  } else if (id === 8) {
    // ---- kilas balik (sepia): Bambang muda sebelum merantau; melati hijau dan berbunga ----
    const bx = POT[0] + 0.75, bz = POT[1] + 0.35;
    const hp = onCard(cam, [bx, bz], [POT[0] + 0.28, POT_H + 0.1, POT[1]]);
    put(out, cam, t, 3, "bambang", BAMBANG_Y, "bambangy", [bx, 0, bz], { expr: ex(f, [[0, "smile"], [1166, "smile_closed"], [1228, "relief_open"]]), look: -1, prop: f < 1130 ? ["grab", hp[0], hp[1]] : null, ...wob(3), ...talk("bambang", f) }, 0.96);
    put(out, cam, t, 1, "nenek", NENEK_Y, "nenek_y", [POT[0] - 0.8, 0, POT[1] + 0.3], { expr: ex(f, [[0, "smile"], [1166, "nervous"], [1234, "relief"]]), look: 1, ...wob(1) }, 0.94);
    prop("tas", tasDraw, bx + 0.75, 0.32, bz + 0.15, 0.6, 0.6);
  } else if (id === 9) {
    // ---- teras, kini: Nenek menyiram lagi, lalu duduk menunggu; Sinta ikut duduk ----
    const sitN = f >= 1362, sitS = f >= 1408;
    if (!sitN) {
      const w = trackAt([[0, NX, NZ], [1330, NX, NZ], [1362, KURSI[1][0], KURSI[1][1] + SEAT_DZ]], f);
      if (f < 1330) nenekPour(NX, NZ, pourK(f, 1274, 1330), "smile_closed");
      else go(out, cam, t, 1, "nenek", NENEK, "nenek", [w.x, 0, w.z], [w.dx || -1, w.dz], { expr: "smile_closed", rate: 1.4, stride: 0.9, scale: 0.94 });
    } else put(out, cam, t, 1, "nenek", NENEK, "nenek", [KURSI[1][0], 0, KURSI[1][1] + SEAT_DZ], { expr: "smile_closed", mode: "sit", seat: SEAT, look: 1, ...wob(1) }, 0.94);
    if (!sitS) {
      const w = trackAt([[1270, KURSI[0][0] - 0.9, -3.1], [1340, KURSI[0][0] - 0.9, -3.1], [1408, KURSI[0][0], KURSI[0][1] + SEAT_DZ]], f);
      if (w.mv) go(out, cam, t, 2, "sinta", SINTA, "sinta", [w.x, 0, w.z], [w.dx, w.dz], { expr: "smile_closed", rate: 1.4, stride: 0.9 });
      else put(out, cam, t, 2, "sinta", SINTA, "sinta", [w.x, 0, w.z], { expr: "neutral", look: 1, ...wob(2) });
    } else put(out, cam, t, 2, "sinta", SINTA, "sinta", [KURSI[0][0], 0, KURSI[0][1] + SEAT_DZ], { expr: "smile_closed", mode: "sit", seat: SEAT, look: 1, ...wob(2) });
  } else if (id === 10) {
    // ---- gang dan depan mushola, sore: Bambang pulang; Dafa berlari memberi tahu; Pak Haji menyambut ----
    const bw: WP[] = [[1430, 47.0, 0.4], [1535, 34.4, 0.4], [1595, 34.4, 0.4]];
    const b = trackAt(bw, f);
    const bex = ex(f, [[0, "smile_closed"], [1483, "smile"], [1535, "laugh"]]);
    const bp: Opt["prop"] = ["item", 6, 0];
    const kz = b.z + 0.45;
    if (b.mv) go(out, cam, t, 3, "bambang", BAMBANG, "bambang", [b.x, 0, b.z], [b.dx, b.dz], { expr: bex, rate: 1.9, stride: 1.2, prop: bp });
    else put(out, cam, t, 3, "bambang", BAMBANG, "bambang", [b.x, 0, b.z], { expr: bex, look: -1, ...wob(3), prop: bp });
    prop("koper", koperDraw, b.x + 0.8, 0.28, kz, 0.6, 0.6);
    put(out, cam, t, 4, "haji", HAJI, "haji", [MUSHOLA.x0 + 2.6, 0, -1.2], { expr: ex(f, [[0, "smile_closed"], [1500, "smile"], [1540, "laugh"]]), look: 1, wave: f >= 1505 && f < 1560 ? 1 : undefined, headTilt: sw(4) });
    prop("tongkat", tongkat, MUSHOLA.x0 + 3.0, 0.6, -1.1, 0.5, 1.2);
    const d = trackAt([[1430, 29.4, 0.0], [1462, 29.4, 0.0], [1470, 29.0, -0.2], [1575, 13.2, -0.8]], f);
    if (d.mv) go(out, cam, t, 5, "dafa", DAFA, "dafa", [d.x, 0, d.z], [d.dx, d.dz], { expr: "laugh", rate: 2.8, stride: 1.3 });
    else put(out, cam, t, 5, "dafa", DAFA, "dafa", [d.x, 0, d.z], { expr: ex(f, [[0, "grin"], [1452, "shock"]]), mode: f < 1462 ? "sit" : "stand", look: -1, ...wob(5) });
    if (f < 1466) prop("kelereng", kelereng, 29.9, 0.12, 0.15, 0.6, 0.6);
    for (let v = 0; v < 2; v++) put(out, cam, t, 8 + v, "warga", WARGA(v), "w" + v, [11.0 + v * 1.1, 0, 0.55 + v * 0.1], { expr: ex(f, [[0, "smile_closed"], [1560, "shock"]]), look: 1, ...wob(8 + v) });
  } else {
    // ---- teras, sore: Bambang menanam bibit baru; Nenek bergetar haru; warga ikut menyambut ----
    const bw: WP[] = [[1595, -4.8, 0.7], [1628, -9.25, -1.6], [1640, -9.25, -1.6]];
    const b = trackAt(bw, f), crouch = f >= 1640 && f < 1735;
    const bx = -9.55, bz = -2.15;
    const meet: [number, number, number] = [POT[0], 1.02, bz - 0.05];
    const bex = ex(f, [[0, "laugh"], [1640, "smile"], [1735, "relief_open"]]);
    if (f < 1632) {
      if (b.mv) go(out, cam, t, 3, "bambang", BAMBANG, "bambang", [b.x, 0, b.z], [b.dx, b.dz], { expr: bex, rate: 2.0, stride: 1.2, prop: ["item", 6, 0] });
      else put(out, cam, t, 3, "bambang", BAMBANG, "bambang", [b.x, 0, b.z], { expr: bex, look: -1, prop: ["item", 6, 0] });
    } else if (crouch) put(out, cam, t, 3, "bambang", BAMBANG, "bambang", [bx, 0, bz], { expr: bex, mode: "sit", look: 1, ...wob(3) }, 0.96);
    else {
      const hp = onCard(cam, [bx, bz], meet);
      put(out, cam, t, 3, "bambang", BAMBANG, "bambang", [bx, 0, bz], { expr: bex, look: -1, prop: f >= 1740 ? ["grab", hp[0], hp[1]] : null, ...wob(3) }, 0.96);
    }
    if (f < 1632) prop("koper", koperDraw, b.x - 0.7, 0.28, b.z + 0.4, 0.6, 0.6); else prop("koper", koperDraw, -8.6, 0.28, -1.75, 0.6, 0.6);
    const nxx = POT[0] - 0.65, hp2 = onCard(cam, [nxx, bz], meet);
    put(out, cam, t, 1, "nenek", NENEK, "nenek", [nxx, 0, bz], { expr: ex(f, [[0, "smile_closed"], [1600, "shock"], [1618, "nervous"], [1650, "relief_open"], [1735, "relief_open"]]), look: 1, prop: f >= 1740 ? ["grab", hp2[0], hp2[1]] : null, ...wob(1), headTilt: 4 + sw(1) }, 0.94);
    put(out, cam, t, 2, "sinta", SINTA, "sinta", [-12.0, 0, -2.6], { expr: ex(f, [[0, "smile_closed"], [1650, "nervous"], [1735, "relief_open"]]), look: 1, ...wob(2) });
    // the village comes to welcome him
    const wz = [[-6.2, 0.6, "painem"], [-5.2, 1.0, "dafa"], [-7.4, 1.0, "haji"], [-4.4, 0.5, "w"]] as const;
    put(out, cam, t, 4, "painem", PAINEM, "painem", [-4.6, 0, -1.0], { expr: ex(f, [[0, "grin"], [1740, "laugh"]]), look: -1, ...wob(4) });
    put(out, cam, t, 5, "dafa", DAFA, "dafa", [-3.8, Math.abs(Math.sin(t * 5)) * 0.05, -0.8], { expr: "laugh", look: -1 });
    put(out, cam, t, 6, "haji", HAJI, "haji", [-5.6, 0, -0.9], { expr: "smile", look: -1, ...wob(6) });
    prop("tongkat", tongkat, -5.25, 0.6, -0.85, 0.5, 1.2);
    put(out, cam, t, 8, "warga", WARGA(1), "w1", [-2.9, 0, -1.0], { expr: "grin", look: -1, ...wob(8) });
    void wz;
  }
  void smooth; void LIGHTS; void NOINK; void CARD_K; void cardShade; void blobMaterial; void bodyFront; void bodySide; void soldier; void townsfolk; void fxPuff; void fxContact; void SUMUR; void PLACE;
  return out;
};
