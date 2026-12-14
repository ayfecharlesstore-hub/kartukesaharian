// Our cast as lit flat sprites in the 3D world (template cast.ts infrastructure + the cast of this short).
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxContact, fxShadow, fxPuff, soldier, townsfolk,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import TALK from "../../../stories/halte/audio/talk.json";
import { FPS, SHOTS, PLACE, V3, smooth, clamp01, camAt } from "./story";
import { CURB, RAKA_SEAT, SCHOOL, WBENCH, RUMAH, POS, BUS_STOP_X, BUS_Z, BENCH, TREE } from "./layout";
import { LAMPS } from "./places";
import type { VehPose } from "./bus3d";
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
  /** the old halte: 1 whole (flashback), 0..1 a fading memory, 0 gone */
  halte: number; bus: VehPose | null; angkot: VehPose | null; motor: VehPose[] };
// ---------------- tokoh (sesuai RINCIAN KARAKTER naskah) ----------------
const RAKA: Outfit = { jacket: "#f6f6f2", pants: "#c8322a", boots: "#1e1a1c", hat: "hair", hair: "#1e1a1c", build: "kid", pack: "#2f62c8", skin: SKINS[2] };
const RAKA_PELUK: Outfit = { ...RAKA, pack: undefined };                 // the bag is in his arms
const RAKA_BASAH: Outfit = { ...RAKA, jacket: "#cfd6dc", pants: "#8e2622", hair: "#141016", wet: true };
const RAKA_BASAH_PELUK: Outfit = { ...RAKA_BASAH, pack: undefined };
const RAKA_KECIL: Outfit = { jacket: "#f0c43a", pants: "#3a5a8a", boots: "#c8b090", hat: "hair", hair: "#1e1a1c", build: "kid", skin: SKINS[2] };
const SINTA: Outfit = { jacket: "#f6f6f2", dress: "#c8322a", pants: "#c8322a", boots: "#1e1a1c", hat: "hair", hair: "#1e1a1c", braids: "#ec7ab8", build: "kid", pack: "#f28ab0", skin: SKINS[1] };
const PAINEM: Outfit = { jacket: "#4a9a5a", dress: "#4a9a5a", pattern: "floral", apron: "#f4f1ea", pants: "#3d4440", boots: "#5a3b2a", hat: "hair", hair: "#2a2226", bun: true, skin: SKINS[2], build: "stout" };
const IBU: Outfit = { jacket: "#4a7ad0", dress: "#4a7ad0", pattern: "floral", shawl: "#e8d0b0", pants: "#3a4a7a", boots: "#6a4a3a", hat: "hair", hair: "#1e1a1c", pony: true, skin: SKINS[2] };
const IBU_MUDA: Outfit = { ...IBU, jacket: "#6a9ae0", dress: "#6a9ae0" };
const HAJI: Outfit = { jacket: "#f4f1ea", dress: "#4a6a5a", pattern: "check", beard: "#ece8e0", pants: "#3d6a5a", boots: "#3a2a20", hat: "peci", cap: "#f4f1ea", moustache: "#e8e4dc", skin: SKINS[1] };
const AYAH: Outfit = { jacket: "#c8503a", pattern: "check", pants: "#1e1a1c", boots: "#2a1d16", hat: "hair", hair: "#1e1a1c", beard: "#2a2226", pack: "#4a5a3a", skin: SKINS[3] };
const AYAH_BASAH: Outfit = { ...AYAH, jacket: "#a8402e", wet: true };
const JOKO: Outfit = { jacket: "#8ac4e8", pants: "#2a3a5a", boots: "#1e1a1c", hat: "cap", cap: "#2a3a5a", moustache: "#2a1d16", skin: SKINS[3] };
const MURID = (v: number): Outfit => ({ jacket: "#f6f6f2", dress: v % 2 ? "#c8322a" : undefined, pants: "#c8322a", boots: "#1e1a1c", hat: v % 3 === 2 ? "kerudung" : "hair", cap: "#f6f6f2", hair: "#1e1a1c", pony: v % 4 === 1, build: "kid", pack: ["#2fa05a", "#f08a3a", "#8a4ac8", "#d8392f", "#3a8adf"][v % 5], skin: SKINS[v % 4] });
const WARGA = (v: number): Outfit => ({ jacket: ["#3d6a8a", "#8a4a3a", "#5a8a3a", "#c8a06a"][v % 4], dress: v % 2 ? ["#a86a8a", "#d88a4a"][v % 4 > 1 ? 1 : 0] : undefined, pattern: v % 2 ? "floral" : undefined, pants: "#3d4440", boots: "#2a1d16", hat: v % 2 ? "hair" : v % 4 === 0 ? "peci" : "cap", cap: "#3d4466", hair: "#1e1a1c", bun: v % 2 === 1, skin: SKINS[v % 4], build: v === 1 ? "stout" : undefined });
/** every name a shot must show (check_frames.mjs projects these through the camera); REQ_FROM / REQ_TO = only inside that window */
export const REQUIRED: Record<number, string[]> = {
  1: ["raka"], 2: ["raka"], 3: ["painem"], 4: ["sinta", "raka"], 5: ["ibu"], 6: ["raka"], 7: ["raka"], 8: ["ayah", "raka"], 9: ["raka", "haji"], 10: ["raka"], 11: ["raka", "ayah"], 12: [],
};
export const REQ_FROM: Record<number, number> = { 3: 540, 4: 770, 5: 916, 6: 990, 7: 1260, 8: 1650, 9: 1900, 10: 2160, 11: 2230 };
export const REQ_TO: Record<number, number> = { 2: 400, 3: 640, 7: 1408, 8: 1745, 10: 2214 };

const FRONT = { side: false, mirror: false };
type Opt = { face?: [number, number]; expr: Expr; say?: number; shape?: number; look?: number; facing?: -1 | 0 | 1; wave?: number; headTilt?: number; tilt?: number; mode?: FrontOpts["mode"]; phase?: number; prop?: FrontOpts["prop"]; seat?: number };
/** sitting on a bench (seat 42-47 cm): torso bottom this many design units above the soles; the card stands at the front edge of the seat */
const SEAT = 195, SEAT_DZ = 0.26;
/** on the curb: hips 17 cm above the road, feet on the road */
const CURB_SEAT = Math.round((CURB + 0.03) / SU);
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
/** help card for "satu pohon": a big 1 on a paper tag */
const satuDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round";
  g.fillStyle = "#fffaf0"; g.strokeStyle = INKC; g.lineWidth = 14; g.beginPath(); g.roundRect(40, 40, 432, 432, 60); g.fill(); g.stroke();
  g.fillStyle = "#2f8a3a"; g.font = "bold 300px 'DejaVu Sans', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("1", 256, 270);
  g.lineWidth = 10; g.strokeText("1", 256, 270); };
/** an open umbrella seen from the side, shaft down to the handle at the bottom of the card */
const umbrellaDraw = (col: string, rib: string) => (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.lineCap = "round";
  g.strokeStyle = INKC; g.lineWidth = 10; g.beginPath(); g.moveTo(256, 150); g.lineTo(256, 470); g.stroke();
  g.beginPath(); g.moveTo(256, 470); g.quadraticCurveTo(256, 500, 230, 498); g.stroke();
  g.fillStyle = col; g.lineWidth = 10; g.beginPath(); g.moveTo(20, 230);
  g.quadraticCurveTo(60, 40, 256, 34); g.quadraticCurveTo(452, 40, 492, 230);
  for (let k = 0; k < 4; k++) { const x0 = 492 - k * 118, x1 = x0 - 118; g.quadraticCurveTo((x0 + x1) / 2, 200, x1, 230); }
  g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = rib; g.lineWidth = 6; for (const x of [138, 256, 374]) { g.beginPath(); g.moveTo(256, 40); g.quadraticCurveTo(x, 90, x, 214); g.stroke(); }
  g.strokeStyle = INKC; g.lineWidth = 8; g.beginPath(); g.moveTo(256, 34); g.lineTo(256, 14); g.stroke(); };
const PAYUNG_HAJI = umbrellaDraw("#2f5a8a", "#21406a");
/** a small hand (Raka's, on his father's shoulder) */
const handDraw = (skin: string) => (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.fillStyle = skin; g.strokeStyle = INKC; g.lineWidth = 10;
  g.beginPath(); g.ellipse(128, 140, 70, 58, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.lineWidth = 7; for (const x of [92, 124, 156]) { g.beginPath(); g.moveTo(x, 186); g.lineTo(x + 4, 200); g.stroke(); } };
const HAND = handDraw(SKINS[2]);
/** tears (happy crying): a drop under each eye */
const tearDraw = (p: Pen) => { const g = p.g; g.fillStyle = "#bfe4fa"; g.strokeStyle = INKC; g.lineWidth = 8;
  for (const x of [70, 186]) { g.beginPath(); g.moveTo(x, 40); g.quadraticCurveTo(x + 30, 110, x, 130); g.quadraticCurveTo(x - 30, 110, x, 40); g.fill(); g.stroke(); } };
/** the cardboard box of oleh-oleh lying on the trotoar */
const kardusDraw = (p: Pen) => { const g = p.g; g.lineJoin = "round"; g.fillStyle = "#c89a5e"; g.strokeStyle = INKC; g.lineWidth = 10;
  g.beginPath(); g.rect(30, 70, 196, 150); g.fill(); g.stroke(); g.strokeStyle = "#d8392f"; g.lineWidth = 12;
  g.beginPath(); g.moveTo(128, 70); g.lineTo(128, 220); g.moveTo(30, 145); g.lineTo(226, 145); g.stroke(); };
/** warm glow around a street lamp / headlight at dusk */
const haloDraw = (p: Pen) => { const g = p.g, gr = g.createRadialGradient(128, 128, 4, 128, 128, 126);
  gr.addColorStop(0, "rgba(255,240,200,0.95)"); gr.addColorStop(0.18, "rgba(255,214,150,0.55)"); gr.addColorStop(0.5, "rgba(255,190,120,0.16)"); gr.addColorStop(1, "rgba(255,180,110,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256); };
/** rain drips falling off the umbrella edge */
const dripDraw = (ph: number) => (p: Pen) => { const g = p.g; g.strokeStyle = "rgba(190,225,250,0.9)"; g.lineWidth = 6; g.lineCap = "round";
  for (let k = 0; k < 7; k++) { const x = 20 + k * 36, y = ((ph * 60 + k * 47) % 220); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 26); g.stroke(); } };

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
const SPEECH = { painem: [[580, 690]], sinta: [[797, 903]], raka: [[1046, 1130]], ayah: [[1672, 1752]] } as Record<string, number[][]>;
const talk = (who: string, f: number) => { for (const [a, b] of SPEECH[who] ?? []) if (f >= a && f < b) return speak(f); return {}; };
const ex = (f: number, steps: [number, Expr][]): Expr => { let e = steps[0][1]; for (const [s, x] of steps) if (f >= s - 2) e = x; return e; };

// ---------------- vehicles ----------------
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
const LANE_N = 2.75, LANE_S = 6.25;
/** the intercity bus: eastbound in the north lane (door, front-left, on the curb side) */
const busPose = (x: number, door: number, lights: boolean): VehPose => ({ x, z: BUS_Z, dx: 1, dz: 0, roll: x, door, lights });
const ramp = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));

// ---------------- the stage ----------------
const RX = RAKA_SEAT[0], RZ = RAKA_SEAT[1];
const TR = CURB;   // trotoar top
export const stage = (id: number, f: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [], pot: "dry", halte: 0, bus: null, angkot: null, motor: [] };
  const s = SHOTS[id - 1], t = f / FPS;
  LNAME = s.light;
  findSun(cam, SUN);
  const sw = (a: number, k = 1) => 3 * Math.sin(t * 2.2 * k + a);
  const wob = (a: number) => ({ headTilt: sw(a) });
  /** Raka sitting on the curb, feet on the road, facing the road */
  const rakaSit = (o: Outfit, okey: string, e: Expr, more: Partial<Opt> = {}) =>
    put(out, cam, t, 1, "raka", o, okey, [RX, 0, RZ], { expr: e, mode: "sit", seat: CURB_SEAT, look: 0, ...wob(1), ...more });
  const halos = () => { for (const [x, y, z] of LAMPS) card(out, "halo", 256, 256, haloDraw, x, y, z, 1.7, 1.7, true); };
  const motor = (f0: number, x0: number, dir: 1 | -1, v = 9) => { const x = x0 + dir * v * (f - f0) / FPS; if (Math.abs(x) < 70) out.motor.push({ x, z: dir > 0 ? LANE_N - 0.6 : LANE_S + 0.6, dx: dir, dz: 0, roll: Math.abs(x - x0) }); };
  const rider = (i: number, o: Outfit, okey: string) => { const m = out.motor[out.motor.length - 1]; if (m) put(out, cam, t, i, "warga", o, okey, [m.x - 0.15 * m.dx, 0.25, m.z], { expr: "neutral", mode: "sit", seat: SEAT }, 1, true); };

  if (id <= 6) {
    // ---- blok A, sore biasa (shot 1-6): sekolah, bekas halte, warung seberang, teras rumah Raka; satu panggung, kamera meluncur ----
    // Raka walks west from the school gate and sits on the curb at the bekas halte (95)
    const rEx = ex(f, [[0, "smile_closed"], [95, "neutral"], [181, "nervous"], [230, "neutral"], [760, "smile_closed"], [800, "neutral"], [950, "stern"], [975, "nervous"], [1046, "smile_closed"], [1100, "neutral"]]);
    if (f < 92) {
      const w = trackAt([[0, 6.2, 0.1], [80, 0.7, 0.4], [92, RX, RZ - 0.15]], f);
      go(out, cam, t, 1, "raka", RAKA, "raka", [w.x, w.z > 0.98 ? 0 : TR, w.z], [w.dx, w.dz], { expr: rEx, rate: 1.7, stride: 0.95 });
    } else {
      const shake = f >= 948 && f < 975 ? 12 * Math.sin((f - 948) * 0.55) : sw(1);
      const hug = f >= 975;
      rakaSit(hug ? RAKA_PELUK : RAKA, hug ? "rakap" : "raka", rEx, { headTilt: shake, look: f >= 181 && f < 260 ? -1 : 0, prop: hug ? ["item", 14, 0] : undefined, ...talk("raka", f) });
    }
    // school kids pour out of the gate and walk away; two mothers wait
    const gx = (SCHOOL.gx0 + SCHOOL.gx1) / 2;
    for (let v = 0; v < 6; v++) {
      const f0 = -40 + v * 22, dir = v % 2 ? 1 : -1, x1 = gx + dir * (v % 3 === 0 ? 9 : 14);
      const w = trackAt([[f0, gx + (v - 2.5) * 0.3, SCHOOL.z + 0.4], [f0 + 40, gx + (v - 2.5) * 0.25 + dir * 0.8, -0.9 - (v % 3) * 0.5], [f0 + 40 + 30 * Math.abs(x1 - gx) / 1.4, x1, -0.9 - (v % 3) * 0.5]], f);
      if (f > f0 && f < 470) go(out, cam, t, 20 + v, "murid", MURID(v), "m" + v, [w.x, TR, w.z], [w.dx, w.dz], { expr: v % 2 ? "grin" : "smile_closed", rate: 1.8, stride: 0.95 });
    }
    // bapak-bapak at the pos ronda
    for (let v = 0; v < 2; v++) put(out, cam, t, 30 + v, "warga", WARGA(v * 2), "pr" + v, [POS.x0 + 0.7 + v * 1.0, TR, POS.z1 + SEAT_DZ], { expr: ex(f, [[0, "smile_closed"], [240, "smile_closed"]]), mode: "sit", seat: Math.round(0.6 / SU), look: 1, ...wob(30 + v) });
    // warung Bu Painem: two ibu-ibu on the bench, Bu Painem standing at the curb with her glass of tea
    const bz = WBENCH.z + SEAT_DZ;
    const qt = f >= 580 && f < 690;
    const wEx = (v: number) => ex(f, [[0, "smile_closed"], [520, "grin"], [600 + v * 20, "nervous"], [700, "nervous"]]);
    put(out, cam, t, 10, "warga", WARGA(1), "wi1", [-2.3, TR, bz], { expr: wEx(0), mode: "sit", seat: 210, look: 1, headTilt: f >= 560 && f < 700 ? 8 : sw(10) });
    put(out, cam, t, 11, "warga", WARGA(3), "wi3", [-1.55, TR, bz], { expr: wEx(1), mode: "sit", seat: 210, look: 1, headTilt: f >= 560 && f < 700 ? -6 : sw(11) });
    put(out, cam, t, 2, "painem", PAINEM, "painem", [0.2, TR, 8.65], { expr: qt ? ex(f, [[580, "grin"], [655, "smile_closed"]]) : "smile_closed", look: -1, headTilt: qt ? 7 : sw(2), ...talk("painem", f), prop: ["item", 16, 0] });
    // Sinta comes from the school with her folded pink umbrella and stands by Raka (from 772)
    const sw0 = trackAt([[560, 9.6, -0.4], [700, 3.6, 0.15], [772, 1.25, 0.55]], f);
    const sEx = ex(f, [[0, "smile_closed"], [797, "nervous"], [871, "stern"], [950, "nervous"], [1060, "sad"]]);
    if (f >= 560) {
      if (sw0.mv) go(out, cam, t, 3, "sinta", SINTA, "sinta", [sw0.x, TR, sw0.z], [sw0.dx, sw0.dz], { expr: sEx, rate: 1.7, stride: 0.95, prop: ["item", 13, 0] });
      else put(out, cam, t, 3, "sinta", SINTA, "sinta", [sw0.x, TR, sw0.z], { expr: sEx, look: -1, ...wob(3), ...talk("sinta", f), prop: ["item", 13, 0] });
    }
    // Ibu Raka on her teras, looking down the street, anxious
    put(out, cam, t, 4, "ibu", IBU, "ibu", [(RUMAH.x0 + RUMAH.x1) / 2 + 0.4, TR + 0.12, 10.85], { expr: ex(f, [[0, "nervous"], [890, "sad"], [920, "nervous"]]), look: 1, headTilt: 6 * Math.sin(t * 1.3) });
    // the old halte as a memory: fades in behind him (250-275), bench and roof go (335-375)
    if (id === 2) out.halte = Math.min(0.62 * ramp(f, 250, 275), 0.62 * (1 - ramp(f, 335, 375)));
    // help card: "satu pohon" (441-452)
    if (f >= 434 && f < 490) { const k = pop(f, 434, 7); card(out, "satu", 512, 512, satuDraw, TREE[0] + 0.55, 2.55, TREE[1] + 0.6, 0.62 * k, 0.62 * k, false); }
    // traffic: an angkot westbound (520-560), motorbikes
    const ax = 30 - 11 * (f - 470) / FPS; if (f >= 470 && ax > -60) out.angkot = { x: ax, z: LANE_S, dx: -1, dz: 0, roll: 30 - ax };
    motor(140, -40, 1, 9); rider(40, WARGA(4), "mr0");
  } else if (id === 7 || id === 9) {
    // ---- hujan (shot 7, 9): Raka soaked, hugging his bag; Bu Painem watches from under her roof; Pak Haji comes with his umbrella (9) ----
    const rEx = id === 7 ? ex(f, [[1150, "sad"], [1318, "nervous"], [1360, "sad"]]) : ex(f, [[1775, "sad"], [1838, "sad"], [1890, "nervous"], [1930, "sad"], [1947, "relief_open"]]);
    rakaSit(RAKA_BASAH_PELUK, "rakab", rEx, { prop: ["item", 14, 0], look: id === 7 && f >= 1355 ? -1 : 0, face: id === 7 && f >= 1345 ? [-1, 0] : undefined, headTilt: id === 9 && f >= 1890 && f < 1915 ? -8 : sw(1) });
    put(out, cam, t, 2, "painem", PAINEM, "painem", [-0.6, TR, 10.55], { expr: "nervous", look: -1, ...wob(2), prop: ["item", 16, 0] });
    if (id === 9) {
      const h = trackAt([[1790, -7.5, 0.3], [1885, 1.05, 0.45]], f);
      const k = ramp(f, 1885, 1905), ux = h.mv ? h.x + 0.18 : h.x + 0.18 + (RX + 0.3 - h.x - 0.18) * k, uz = h.mv ? h.z + 0.05 : 0.45 + 0.45 * k;
      if (f >= 1790) {
        const hp = onCard(cam, [h.x, h.z], [ux, 1.25, uz]);
        if (h.mv) go(out, cam, t, 5, "haji", HAJI, "haji", [h.x, TR, h.z], [h.dx, h.dz], { expr: "smile_closed", rate: 1.4, stride: 0.9 });
        else put(out, cam, t, 5, "haji", HAJI, "haji", [h.x, TR, h.z], { expr: ex(f, [[1885, "smile_closed"], [1915, "smile"]]), look: -1, prop: ["grab", hp[0], hp[1]], headTilt: -5 + sw(5) });
        card(out, "payung", 512, 512, PAYUNG_HAJI, ux, 1.25 + 0.67, uz, 1.35, 1.35, false);
      }
    }
  } else if (id === 8) {
    // ---- kilas balik (sepia): the halte whole; little Raka between his parents on the bench; the bus pulls in; the promise; he climbs aboard ----
    out.halte = 1;
    const bz = BENCH.z + SEAT_DZ, sk = 0.85;
    const kEx = ex(f, [[1410, "smile_closed"], [1598, "nervous"], [1672, "sad"], [1700, "smile_closed"]]);
    put(out, cam, t, 1, "raka", RAKA_KECIL, "rakak", [0.05, TR, bz], { expr: kEx, mode: "sit", seat: Math.round(0.45 / (SU * sk)), look: -1, ...wob(1) }, sk);
    put(out, cam, t, 4, "ibu", IBU_MUDA, "ibum", [0.85, TR, bz], { expr: ex(f, [[1410, "smile_closed"], [1626, "nervous"]]), mode: "sit", seat: 210, look: -1, ...wob(4) });
    const a = trackAt([[1749, -0.75, -0.55], [1772, -0.55, 1.25]], f);
    const aEx = ex(f, [[1410, "smile"], [1598, "smile_closed"], [1672, "smile"], [1740, "relief_open"]]);
    if (a.mv) go(out, cam, t, 6, "ayah", AYAH, "ayah", [a.x, a.z > 0.98 ? 0 : TR, a.z], [a.dx, a.dz], { expr: aEx, rate: 1.6, stride: 0.95 });
    else if (f < 1772) put(out, cam, t, 6, "ayah", AYAH, "ayah", [a.x, TR, a.z], { expr: aEx, look: 1, ...wob(6), ...talk("ayah", f), wave: f >= 1735 && f < 1749 ? 1 : undefined });
    // the bus: in from the west, stops with its door by the halte (1598), door opens (1610-1630)
    const bx = -5.1 - brakeRun(f, 1555, 1600, 11);
    out.bus = busPose(bx, ramp(f, 1608, 1628), false);
  } else {
    // ---- menjelang magrib (shot 10-12): gerimis, lampu menyala; the bus stops (2051), his father steps down (2121-2136), runs (2159), the hug (2173); the bus leaves (2250+) ----
    halos();
    const bx = f < 2250 ? BUS_STOP_X - brakeRun(f, 1991, 2051, 12) : BUS_STOP_X + leaveRun(f, 2250, 2.6, 11);
    out.bus = busPose(bx, f < 2250 ? ramp(f, 2078, 2098) * (1 - ramp(f, 2205, 2222)) : 0, true);
    for (const s2 of [-1, 1]) card(out, "halo", 256, 256, haloDraw, bx + 5.35, 0.78, BUS_Z + s2 * 0.95, 1.1, 1.1, true);
    put(out, cam, t, 7, "joko", JOKO, "joko", [bx + 3.9, 0.62, BUS_Z + 0.6], { expr: ex(f, [[0, "smile_closed"], [2100, "smile"]]), mode: "sit", seat: SEAT, look: -1, wave: f >= 2100 && f < 2130 ? 1 : undefined }, 1, true);
    // Raka: sits, sees him (2121), stands (2140), runs to him (2152-2173), the hug, lifted up
    const rEx = ex(f, [[1975, "sad"], [2046, "nervous"], [2121, "shock"], [2150, "relief_open"], [2173, "relief_open"], [2230, "laugh"], [2300, "relief_open"]]);
    const HX = -1.85, HZ = 0.45;   // the hug: father at (HX, HZ) facing east, Raka lifted against him
    if (f < 2140) rakaSit(RAKA_BASAH, "rakabp", rEx, { look: f >= 2040 ? -1 : 0 });
    else if (f < 2173) {
      const w = trackAt([[2140, RX, RZ], [2150, 0.1, 0.55], [2173, HX + 0.18, HZ + 0.28]], f);
      go(out, cam, t, 1, "raka", RAKA_BASAH, "rakabp", [w.x, w.z > 0.98 ? 0 : TR, w.z], [w.dx, w.dz], { expr: rEx, rate: 2.6, stride: 1.2 });
    } else {
      const lift = 0.45 * ramp(f, 2173, 2185);
      const ap = onCard(cam, [HX + 0.18, HZ + 0.28], [HX, TR + 1.3, HZ], TR + lift);
      put(out, cam, t, 1, "raka", RAKA_BASAH, "rakabp", [HX + 0.18, TR + lift, HZ + 0.28], { expr: rEx, look: 0, headTilt: 10 + sw(1, 0.5), prop: ["push", ap[0] - 70, ap[1], ap[0] + 70, ap[1]] }, 1, true);
      if (f >= 2215) { card(out, "tangan", 256, 256, HAND, HX - 0.06, TR + 1.5, HZ + 0.2, 0.13, 0.13, false); card(out, "tangan", 256, 256, HAND, HX - 0.06, TR + 1.5, HZ - 0.2, 0.13, 0.13, false); }
      if (f >= 2190) card(out, "air_mata", 256, 160, tearDraw, HX + 0.12, TR + lift + 1.1, HZ + 0.33, 0.16, 0.1, false);
    }
    // the father: steps down from the door with the box (2118-2136), drops it (2150), runs (2152-2173), hugs
    const aEx = ex(f, [[2118, "smile_closed"], [2136, "shock"], [2150, "relief_open"], [2173, "relief_open"], [2240, "smile"]]);
    const dx0 = bx + 4.6;   // the door
    if (f >= 2118 && f < 2173) {
      const w = trackAt([[2118, dx0, BUS_Z - 1.05], [2128, dx0 + 0.15, 1.15], [2136, dx0 + 0.25, 0.55], [2152, dx0 + 0.4, 0.5], [2173, HX, HZ]], f);
      const pr: Opt["prop"] = f < 2150 ? ["item", 15, 0] : undefined;
      if (w.mv) go(out, cam, t, 6, "ayah", AYAH_BASAH, "ayahb", [w.x, w.z > 0.98 ? (w.z > 1.3 ? 0.35 : 0) : TR, w.z], [w.dx, w.dz], { expr: aEx, rate: f >= 2152 ? 2.4 : 1.4, stride: f >= 2152 ? 1.25 : 0.9, prop: pr });
      if (w.mv && pr) {   // walking in side view: the oleh-oleh box carried in front of him (the side card draws no items)
        const gy = w.z > 0.98 ? (w.z > 1.3 ? 0.35 : 0) : TR, n = Math.hypot(w.dx, w.dz) || 1;
        card(out, "kardus_bawa", 256, 256, kardusDraw, w.x + 0.28 * w.dx / n, gy + 0.95, w.z + 0.28 * w.dz / n + 0.05, 0.34, 0.34, false);
      }
      else put(out, cam, t, 6, "ayah", AYAH_BASAH, "ayahb", [w.x, TR, w.z], { expr: aEx, look: 1, ...wob(6), prop: pr });
    } else if (f >= 2173) {
      const rp = onCard(cam, [HX, HZ], [HX + 0.18, TR + 0.45 + 0.75, HZ + 0.28]);
      put(out, cam, t, 6, "ayah", AYAH_BASAH, "ayahb", [HX, TR, HZ], { expr: aEx, look: 1, headTilt: -8 + sw(6, 0.5), face: [1, 0], prop: ["push", rp[0] - 60, rp[1], rp[0] + 60, rp[1] + 10] });
    }
    if (f >= 2150) card(out, "kardus", 256, 256, kardusDraw, dx0 + 0.55, TR + 0.2, 0.35, 0.42, 0.42, false);
    // Pak Haji with his umbrella over where Raka sat, then smiling at them
    const hp = onCard(cam, [1.05, 0.45], [RX + 0.3, 1.25, 0.9]);
    put(out, cam, t, 5, "haji", HAJI, "haji", [1.05, TR, 0.45], { expr: ex(f, [[1975, "smile_closed"], [2121, "shock"], [2173, "smile"], [2250, "relief_open"]]), look: -1, prop: ["grab", hp[0], hp[1]], headTilt: -5 + sw(5) });
    card(out, "payung", 512, 512, PAYUNG_HAJI, RX + 0.3, 1.25 + 0.67, 0.9, 1.35, 1.35, false);
    // warga at the warung watching, moved
    put(out, cam, t, 2, "painem", PAINEM, "painem", [-0.6, TR, 10.55], { expr: ex(f, [[1975, "neutral"], [2173, "relief_open"], [2260, "smile"]]), look: -1, ...wob(2) });
    for (let v = 0; v < 2; v++) put(out, cam, t, 10 + v, "warga", WARGA(1 + v * 2), "wi" + (1 + v * 2), [-2.3 + v * 0.75, TR, 10.5], { expr: ex(f, [[1975, "neutral"], [2173, "relief_open"]]), look: -1, ...wob(10 + v) });
    put(out, cam, t, 4, "ibu", IBU, "ibu", [(RUMAH.x0 + RUMAH.x1) / 2 + 0.4, TR + 0.12, 10.85], { expr: ex(f, [[1975, "nervous"], [2173, "relief_open"]]), look: 1, ...wob(4) });
  }
  void smooth; void LIGHTS; void NOINK; void CARD_K; void cardShade; void blobMaterial; void bodyFront; void bodySide; void soldier; void townsfolk; void fxPuff; void fxContact; void PLACE; void LANE_S; void dripDraw; void ex; void TREE;
  return out;
};
