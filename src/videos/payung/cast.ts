// Our cast as lit flat sprites in the 3D world (template cast.ts infrastructure + the cast of this short).
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxContact, fxShadow, fxPuff, soldier, townsfolk,
  Outfit, Expr, FrontOpts, SideOpts, SKINS,
} from "./toon";
import TALK from "../../../stories/payung/audio/talk.json";
import { FPS, SHOTS, PLACE, V3, smooth, clamp01, camAt } from "./story";
import { SLOT, OJEK, WARUNG, TERAS } from "./layout";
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
let LNAME: "day" | "golden" | "rain" | "dusk" = "day";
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
const CONTACT: Record<"day" | "golden" | "rain" | "dusk", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33], rain: [0.3, 0.32, 0.4], dusk: [0.26, 0.25, 0.38] };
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
const AKU: Outfit = { jacket: "#7a808c", pants: "#34466a", boots: "#2a1d16", hat: "hair", hair: "#1e1a1c", skin: SKINS[3] };
const NEK: Outfit = { jacket: "#b9824a", dress: "#7a4a2a", pants: "#5a3b2a", boots: "#3a2a20", hat: "kerudung", cap: "#8a5a3a", skin: SKINS[1] };
const RATNA: Outfit = { jacket: "#e07aa0", dress: "#e07aa0", pants: "#6a3a52", boots: "#5a3b2a", hat: "hair", hair: "#2a1d16", skin: SKINS[2], build: "stout" };
const DARTO: Outfit = { jacket: "#2f8a4a", pants: "#3d4440", boots: "#2a1d16", hat: "cap", cap: "#1f6a3a", moustache: "#2a1d16", skin: SKINS[3], buttons: "#e8c45a" };
const DIMAS: Outfit = { jacket: "#f4f1ea", pants: "#c0302a", boots: "#2a1d16", hat: "hair", hair: "#1e1a1c", build: "kid", skin: SKINS[2], buttons: "#d8392f" };
const KID = (v: number): Outfit => ({ jacket: "#f4f1ea", pants: "#c0302a", boots: "#2a1d16", hat: v ? "kerudung" : "cap", cap: v ? "#f4f1ea" : "#c0302a", build: "kid", skin: SKINS[(v + 1) % 4], dress: v ? "#c0302a" : undefined });
/** every name a shot must show (check_frames.mjs projects these through the camera); FROM = only from that frame on */
export const REQUIRED: Record<number, string[]> = {
  4: ["dimas"], 5: ["ratna"], 6: ["ratna"], 7: ["darto"], 9: ["aku"], 10: ["aku"], 11: ["nek"], 12: ["nek", "aku"], 13: ["aku"],
  14: ["aku", "nek"], 16: ["nek"], 18: ["aku", "nek"],
};
export const REQ_FROM: Record<number, number> = { 11: 1240, 13: 1420, 18: 2100 };

const FRONT = { side: false, mirror: false };
type Opt = { expr: Expr; say?: number; shape?: number; look?: number; facing?: -1 | 0 | 1; wave?: number; headTilt?: number; tilt?: number; mode?: FrontOpts["mode"]; phase?: number };
const put = (out: Stage, cam: CamInfo, t: number, i: number, who: string, o: Outfit, okey: string, p: V3, opt: Opt, scale = 1, noBlob = false) => {
  const fo: FrontOpts = { mode: opt.mode ?? "stand", expr: opt.expr, look: opt.look ?? 0, facing: opt.facing ?? 0, wave: opt.wave,
    headTilt: opt.headTilt ?? 0, tilt: opt.tilt ?? 0, phase: opt.phase ?? 0, blink: lidAt(t, i), say: opt.say, shape: opt.shape };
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
/** closed umbrella leaning on the bench (handle up) */
const umbClosed = (c: string, patched = false) => (p: Pen) => {
  p.poly([[128, 60], [150, 70], [168, 210], [150, 440], [128, 470], [106, 440], [88, 210], [106, 70]], c, 7);
  p.stroke([[112, 120], [124, 440]], 4, "rgba(36,23,38,0.5)"); p.stroke([[146, 120], [134, 440]], 4, "rgba(36,23,38,0.5)");
  p.line([[128, 60], [128, 22], [150, 6], [170, 22]], "#5a3a26", 10);
  if (patched) p.poly([[100, 250], [140, 244], [144, 286], [104, 292]], "#e8e2d0", 5);
};
/** open umbrella held overhead (seen from the side) */
const umbOpen = (c: string) => (p: Pen) => {
  p.poly([[20, 150], [60, 80], [128, 52], [196, 80], [236, 150], [200, 140], [164, 152], [128, 140], [92, 152], [56, 140]], c, 7);
  p.stroke([[128, 52], [128, 40]], 6);
  p.line([[128, 140], [128, 250], [140, 262]], "#5a3a26", 8);
};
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
const calendarCard = (p: Pen) => { const g = p.g;
  paper(g, 40, 40, 420, 420, "#fffaf0");
  g.fillStyle = "#d8392f"; g.beginPath(); g.roundRect(47, 47, 406, 120, [28, 28, 0, 0]); g.fill();
  for (const x of [150, 350]) { g.fillStyle = INKC; g.fillRect(x - 10, 22, 20, 60); }
  txt(g, "HARI", 250, 108, 70, "#fffaf0"); txt(g, "KAMIS", 250, 300, 104, INKC);
};
const clockCard = (p: Pen) => { const g = p.g;
  paper(g, 30, 40, 440, 420, "#fffaf0");
  g.beginPath(); g.arc(250, 205, 120, 0, Math.PI * 2); g.fillStyle = "#e8f0f8"; g.fill(); g.lineWidth = 12; g.strokeStyle = INKC; g.stroke();
  g.beginPath(); g.moveTo(250, 205); g.arc(250, 205, 108, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * 5) / 60); g.closePath(); g.fillStyle = "#f0b429"; g.fill();
  g.lineWidth = 12; g.beginPath(); g.moveTo(250, 205); g.lineTo(250, 110); g.stroke(); g.beginPath(); g.moveTo(250, 205); g.lineTo(300, 230); g.stroke();
  txt(g, "5 MENIT", 250, 395, 78);
};
const turnCard = (p: Pen) => { const g = p.g;
  paper(g, 30, 60, 440, 380, "#fffaf0");
  g.lineWidth = 26; g.strokeStyle = "#2f6fd0"; g.lineCap = "round"; g.lineJoin = "round";
  g.beginPath(); g.moveTo(90, 150); g.lineTo(240, 150); g.lineTo(240, 260); g.lineTo(370, 260); g.stroke();
  g.fillStyle = "#2f6fd0"; g.beginPath(); g.moveTo(410, 260); g.lineTo(360, 222); g.lineTo(360, 298); g.closePath(); g.fill();
  txt(g, "2x BELOK", 250, 370, 74);
};
const countCard = (n: number) => (p: Pen) => { const g = p.g;
  paper(g, 40, 50, 420, 400, "#fffaf0");
  txt(g, String(n), 250, 215, 190, "#d8392f"); txt(g, "PAYUNG", 250, 375, 72);
};
const daysCard = (p: Pen) => { const g = p.g;
  paper(g, 30, 60, 440, 380, "#fffaf0");
  for (let i = 0; i < 7; i++) { const x = 72 + i * 51; g.fillStyle = i < 7 ? "#c4d8ec" : "#fff"; g.beginPath(); g.roundRect(x, 110, 42, 70, 8); g.fill(); g.lineWidth = 6; g.strokeStyle = INKC; g.stroke(); }
  txt(g, "7 HARI", 250, 300, 104, "#2f6fd0"); txt(g, "demam", 250, 395, 58);
};
const twoCard = (p: Pen) => { const g = p.g;
  paper(g, 40, 50, 420, 400, "#fffaf0");
  txt(g, "2", 250, 215, 210, "#2fa05a"); txt(g, "PAYUNG", 250, 375, 72);
};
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
const Hx = PLACE.halte, Gx = PLACE.gang;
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
const actor = (out: Stage, cam: CamInfo, f: number, i: number, who: string, o: Outfit, okey: string, w: WP[], expr: Expr, opt: Partial<Opt> = {}, y = 0, scale = 1) => {
  const t = f / FPS, a = trackAt(w, f);
  if (a.mv) go(out, cam, t, i, who, o, okey, [a.x, y, a.z], [a.dx, a.dz], { expr, rate: Math.min(3.4, Math.max(1.4, a.sp * 0.85)), stride: a.sp > 2.6 ? 1.6 : 1.3, ph0: i * 0.17, scale });
  else put(out, cam, t, i, who, o, okey, [a.x, y, a.z], { expr, ...opt }, scale);
  return a;
};
/** mouth opening from the narration audio, only while the character says the line */
const speak = (f: number): Partial<Opt> => ({ say: (TALK.say as number[])[Math.round(f)] ?? 0, shape: (TALK.shape as number[])[Math.round(f)] ?? 0 });
const SPEECH = { ratna: [[700, 750]], nek: [[1729, 1852]] } as Record<string, number[][]>;
const talk = (who: string, f: number) => { for (const [a, b] of SPEECH[who] ?? []) if (f >= a && f < b) return speak(f); return {}; };
const ex = (f: number, steps: [number, Expr][]): Expr => { let e = steps[0][1]; for (const [s, x] of steps) if (f >= s - 2) e = x; return e; };

export const stage = (id: number, f: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1], t = f / FPS;
  LNAME = s.light;
  findSun(cam, SUN);
  const sw = (a: number, k = 1) => 3 * Math.sin(t * 2.2 * k + a);
  const wob = (a: number) => ({ headTilt: sw(a) });
  const H = Hx, G = Gx, SA = SLOT.a, SB = SLOT.b;
  const benchUmb = (c: string, slot: [number, number], patched = false) => card(out, "umb" + c + patched, 256, 512, umbClosed(c, patched), H + slot[0], 0.55, slot[1], 0.48, 0.96);
  const ojek = () => put(out, cam, t, 4, "darto", DARTO, "darto", [H + OJEK.x, 0, 2.6], { expr: s.day === 2 && f > 800 ? "stern" : "smile_closed", look: 1, ...wob(4) });
  const ratna = (e: Expr, look = -1) => put(out, cam, t, 3, "ratna", RATNA, "ratna", [H + 7.6, 0, (WARUNG.z0 + WARUNG.z1) / 2 - 0.2], { expr: e, look, ...wob(3), ...talk("ratna", f) }, 1, true);
  if (s.day === 1) {
    // ---- hari biasa, hujan: payung biru di ujung bangku ----
    benchUmb("#2f6fd0", SA);
    ratna("neutral", 0); ojek();
  } else if (s.day === 2) {
    // ---- hari lain, hujan: payung kuning; anak-anak pulang; Bu Ratna curiga; Pak Darto berjaga ----
    if (f < 492) benchUmb("#f0b429", SA);
    const d = actor(out, cam, f, 10, "dimas", DIMAS, "dimas",
      [[262, H - 4.7, -12], [421, H - 4.7, -12], [458, H - 4.7, -5.4], [472, H - 3.8, -1.3], [488, H + 1.6, -1.05], [512, H + 1.6, -1.0], [530, H + 2.9, 1.9], [600, H + 16, 2.1], [700, H + 40, 2.1]],
      ex(f, [[0, "neutral"], [480, "grin"], [521, "laugh"]]), { look: 1, ...wob(10) });
    if (f >= 492) { const kk = clamp01((f - 492) / 10), up = f >= 512 ? 1 : kk; // takes it, then opens it overhead as he runs
      if (f < 512) card(out, "umbY", 256, 512, umbClosed("#f0b429"), d.x + 0.25, 0.6 + 0.3 * up, d.z + 0.05, 0.42, 0.84);
      else card(out, "umbYo", 256, 256, umbOpen("#f0b429"), d.x, 1.85, d.z, 1.0, 1.0); }
    for (let v = 0; v < 2; v++) actor(out, cam, f, 11 + v, "anak", KID(v), "kid" + v,
      [[262, H - 4.2 - v, -13], [421, H - 4.2 - v, -13], [470, H - 4.4 - v * 0.6, -5.6], [500, H - 6 - v, -2.2], [620, H - 24 - v, -2.0]], ex(f, [[0, "smile_closed"], [500, "grin"]]));
    ratna(ex(f, [[0, "neutral"], [577, "stern"], [640, "nervous"], [700, "stern"]]), -1); ojek();
  } else if (s.day === 3 && s.place === "halte") {
    // ---- Kamis, mendung: Aku sembunyi di balik gerobak; bayangan bungkuk menaruh payung hijau ----
    const a = trackAt([[940, H + 22, 2.2], [1040, H + 6.4, 2.0], [1058, H + 5.55, 0.95]], f);
    if (a.mv) go(out, cam, t, 1, "aku", AKU, "aku", [a.x, 0, a.z], [a.dx, a.dz], { expr: "stern", rate: 1.8 });
    else put(out, cam, t, 1, "aku", AKU, "aku", [H + 5.55, 0, 0.95], { expr: ex(f, [[0, "stern"], [1200, "shock"], [1236, "dazed"], [1276, "stern"]]), mode: "sit", look: -1, headTilt: f > 1200 ? -4 : sw(1) });
    const n = actor(out, cam, f, 2, "nek", NEK, "nek",
      [[940, H - 46, -0.9], [1205, H - 5.5, -0.95], [1234, H + 1.6, -1.0], [1256, H + 1.6, -1.0], [1270, H + 3.1, 0.2], [1280, H + 3.3, 2.0], [1303, H + 11, 2.1]],
      ex(f, [[0, "nervous"], [1236, "smile_closed"], [1256, "nervous"]]), { look: 1, ...wob(2) }, 0, 0.92);
    if (f < 1236) card(out, "umbG", 256, 512, umbClosed("#2fa05a"), n.x + 0.28, 0.7, n.z + 0.05, 0.4, 0.8);
    else if (f < 1246) card(out, "umbG", 256, 512, umbClosed("#2fa05a"), H + SA[0] - 0.2 * (1 - (f - 1236) / 10), 0.6, SA[1], 0.46, 0.92);
    else benchUmb("#2fa05a", SA);
    front(out, id, f, "kamis", calendarCard, 981, 1062);
    front(out, id, f, "menit", clockCard, 1129, 1194, 0.3, 0.62);
  } else if (s.place === "gang") {
    // ---- gang becek: kejar-kejaran, lalu rumah Nek Sumi ----
    const n = trackAt([[1303, G - 18, 10], [1362, G - 4, 10], [1398, G - 4, 1.2], [1424, G + 3, 1.0], [1446, G + 7.0, 0.2], [1462, G + 8.2, -1.2], [1476, G + 8.2, -2.3], [1520, G + 10.9, -2.3]], f);
    const ny = n.z < -1.4 ? TERAS.y : 0;
    const ne = ex(f, [[0, "nervous"], [1459, "dazed"], [1576, "smile_closed"], [1729, "pained"], [1880, "smile_closed"]]);
    if (n.mv) go(out, cam, t, 2, "nek", NEK, "nek", [n.x, ny, n.z], [n.dx, n.dz], { expr: ne, rate: 2.2, scale: 0.92 });
    else put(out, cam, t, 2, "nek", NEK, "nek", [n.x, ny, n.z], { expr: ne, look: -1, ...wob(2), ...talk("nek", f), headTilt: f > 1729 && f < 1860 ? -6 + sw(2) * 0.5 : sw(2) }, 0.92);
    actor(out, cam, f, 1, "aku", AKU, "aku",
      [[1303, G - 20.5, 10], [1368, G - 6, 10], [1385, G - 4, 8.4], [1414, G - 4, 1.4], [1440, G + 1, 1.0], [1462, G + 7.0, 2.4], [1600, G + 7.0, 2.4], [1700, G + 8.6, 0.2]],
      ex(f, [[0, "stern"], [1459, "dazed"], [1600, "relief"], [1729, "pained"], [1880, "smile"]]), { look: 1, ...wob(1) });
    front(out, id, f, "belok", turnCard, 1396, 1448);
    if (f >= 1607 && f < 1726) { const c = Math.min(30, Math.max(1, Math.round(1 + 29 * clamp01((f - 1607) / 34)))); front(out, id, f, "n" + c, countCard(c), 1607, 1726); }
    front(out, id, f, "hari7", daysCard, 1818, 1888, 0.26, 0.62, -0.55);
  } else {
    // ---- sore berikutnya, hujan: dua payung di bangku ----
    benchUmb("#2fa05a", SA); benchUmb("#2f6fd0", SB, true);
    put(out, cam, t, 1, "aku", AKU, "aku", [H + 6.5, 0, 0.6], { expr: ex(f, [[0, "smile_closed"], [2137, "grin"]]), look: -1, ...wob(1) });
    put(out, cam, t, 2, "nek", NEK, "nek", [H + 7.35, 0, 0.62], { expr: ex(f, [[0, "smile_closed"], [2056, "smile"]]), look: -1, ...wob(2) }, 0.92);
    ratna("smile", -1); ojek();
    actor(out, cam, f, 10, "dimas", DIMAS, "dimas", [[1914, H - 4.7, -9], [1980, H - 4.7, -5.4], [2010, H - 3.8, -1.3], [2040, H - 0.6, -1.0]], ex(f, [[0, "neutral"], [2040, "grin"]]), { look: 1, ...wob(10) });
    front(out, id, f, "dua", twoCard, 1991, 2062);
  }
  void smooth; void LIGHTS; void NOINK; void CARD_K; void cardShade; void blobMaterial; void bodyFront; void bodySide; void soldier; void townsfolk; void fxPuff; void fxContact;
  return out;
};
