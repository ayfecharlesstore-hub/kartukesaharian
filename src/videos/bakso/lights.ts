// Light presets per time of day. The sun is CAMERA-RELATIVE and frozen per shot (world.ts update()):
// az = degrees from the shot camera's forward axis (0 = sun straight ahead = backlight, +90 = screen right,
// 180 = behind camera), el = elevation. lit/shade/lift are LINEAR RGB multipliers for shade.ts (may exceed 1).
// Field names follow lighting.md 9.1 exactly (the CHAR and POST agents read them); values are tuned on renders.
type C3 = [number, number, number];
export type LightPreset = {
  az: number; el: number;
  lit: C3; shade: C3; lift: C3; lambert: number; sideK: number; term: number;      // world two-tone (shade.ts)
  charTint: C3; charShade: number; charGrad: number; bodyGrad: number; sideTint: C3; // character cards (cast.ts)
  blob: C3; actorShadow: boolean;                                                    // contact blobs / card shadows
  top: string; hor: string; skyCurve: C3; fog: string; fogNear: number; fogFar: number; sunDisc: string; // depth.md 6.5
  sunCol: string; sunI: number; sky: string; ground: string; hemiI: number;         // three lights (unpatched mats only)
  bias: number; normalBias: number;
};
export type LName = "day" | "golden" | "rain" | "dusk" | "night";
export const LIGHTS: Record<LName, LightPreset> = {
  day: {
    az: 75, el: 48,
    lit: [1.58, 1.5, 1.33], shade: [0.3, 0.29, 0.36], lift: [0.05, 0.06, 0.11], lambert: 0.35, sideK: 0.84, term: 0.2,
    charTint: [1.0, 0.94, 0.92], charShade: 0.86, charGrad: 0.07, bodyGrad: 0.2, sideTint: [0.92, 0.90, 0.96],
    blob: [0.62, 0.58, 0.58], actorShadow: false,
    top: "#3e7fd2", hor: "#b8d0ec", skyCurve: [0.0, 0.5, 0.6], fog: "#b8d0ec", fogNear: 25, fogFar: 300, sunDisc: "#000000",
    sunCol: "#fff3e0", sunI: 2.8, sky: "#dcecff", ground: "#b49a78", hemiI: 0.55,
    bias: -0.00025, normalBias: 0.015,
  },
  golden: {
    az: 6, el: 7,
    lit: [1.5, 0.68, 0.24], shade: [0.15, 0.15, 0.3], lift: [0.04, 0.06, 0.17], lambert: 0.35, sideK: 0.82, term: 0.07,
    charTint: [1.0, 0.78, 0.56], charShade: 0.88, charGrad: 0.1, bodyGrad: 0.25, sideTint: [0.85, 0.80, 0.95],
    blob: [0.75, 0.74, 0.9], actorShadow: true,
    top: "#6a4f8c", hor: "#ffd08a", skyCurve: [0.05, 0.6, 1.0], fog: "#efb489", fogNear: 50, fogFar: 380, sunDisc: "#ffcf9e",
    sunCol: "#ffab5e", sunI: 5.5, sky: "#d8b0b8", ground: "#8a6a60", hemiI: 0.5,
    bias: -0.0006, normalBias: 0.03,
  },
  rain: { // overcast afternoon rain: soft, low contrast, cool, no hard sun
    az: 40, el: 60,
    lit: [1.08, 1.1, 1.16], shade: [0.62, 0.66, 0.76], lift: [0.06, 0.07, 0.1], lambert: 0.25, sideK: 0.9, term: 0.35,
    charTint: [0.95, 0.96, 1.0], charShade: 0.92, charGrad: 0.05, bodyGrad: 0.14, sideTint: [0.92, 0.93, 0.98],
    blob: [0.6, 0.6, 0.66], actorShadow: false,
    top: "#7d8ea6", hor: "#c3ccd8", skyCurve: [0.0, 0.5, 0.6], fog: "#aeb9c8", fogNear: 14, fogFar: 170, sunDisc: "#000000",
    sunCol: "#e8eef8", sunI: 1.6, sky: "#c8d2e0", ground: "#6c707a", hemiI: 0.8,
    bias: -0.00025, normalBias: 0.015,
  },
  dusk: { // Kamis sore, mendung gelap sebelum hujan: dim, blue-violet, a little warm light from the west
    az: 20, el: 14,
    lit: [1.0, 0.86, 0.78], shade: [0.36, 0.38, 0.55], lift: [0.05, 0.06, 0.13], lambert: 0.3, sideK: 0.86, term: 0.25,
    charTint: [0.92, 0.88, 0.92], charShade: 0.88, charGrad: 0.08, bodyGrad: 0.2, sideTint: [0.86, 0.85, 0.96],
    blob: [0.62, 0.6, 0.72], actorShadow: false,
    top: "#3e4566", hor: "#a8889a", skyCurve: [0.0, 0.5, 0.6], fog: "#7f7590", fogNear: 18, fogFar: 200, sunDisc: "#000000",
    sunCol: "#ffcfa8", sunI: 1.8, sky: "#8a8aa8", ground: "#5a5060", hemiI: 0.7,
    bias: -0.00025, normalBias: 0.015,
  },
  night: { // pasar malam: warm lamp light from above-front, deep blue shadows, dark navy sky
    az: 30, el: 52,
    lit: [0.66, 0.56, 0.44], shade: [0.15, 0.16, 0.29], lift: [0.03, 0.035, 0.08], lambert: 0.35, sideK: 0.85, term: 0.3,
    charTint: [0.92, 0.8, 0.66], charShade: 0.84, charGrad: 0.1, bodyGrad: 0.22, sideTint: [0.8, 0.8, 0.95],
    blob: [0.5, 0.48, 0.62], actorShadow: false,
    top: "#0e1430", hor: "#2c3460", skyCurve: [0.0, 0.5, 0.6], fog: "#1e2448", fogNear: 16, fogFar: 140, sunDisc: "#000000",
    sunCol: "#ffd9a0", sunI: 1.2, sky: "#30386a", ground: "#2a2430", hemiI: 0.4,
    bias: -0.00025, normalBias: 0.015,
  },
};

/** world-only look per light (sky stops by elevation in degrees, river colours, cloud palette). All colours are
 *  ON-SCREEN targets under the current PBR-Neutral tone map; world.ts pre-inverts the tone map (shade.ts untone). */
export type WorldLook = {
  sky: { c: string[]; e: number[] };                         // 5 stops: c[i] at elevation e[i] (deg), smoothstep between
  water: { near: string; mid: string; far: string; crest: string; trough: string; glint: string; shade: C3 };
  bounce: C3;                                                 // shade.ts uBounce: albedo x bounce on shaded faces turned to the lens
  sat: number;                                                // shade.ts uSat: world albedo saturation (1 = as painted)
  cloud: { lit: string; mid: string; shade: string };
};
export const LOOK: Record<LName, WorldLook> = {
  day: {
    // depth.md 2.2: horizon #9fb6e6 just above the skyline, upper sky #5e93d9 at ~20 deg (grade: frame top #5997e2)
    sky: { c: ["#b8d0ec", "#9cbfea", "#6a9fe0", "#4f8cdb", "#3373cc"], e: [0, 3, 8, 16, 40] },
    water: { near: "#22a7b6", mid: "#167fb2", far: "#1a5596", crest: "#7ddfe8", trough: "#0e4a80", glint: "#ffffff", shade: [0.5, 0.56, 0.72] },
    cloud: { lit: "#fbf8f1", mid: "#e1e5f3", shade: "#c3cbe9" },
    bounce: [0, 0, 0],
    sat: 1.08,
  },
  golden: {
    // sunset, not dusk: #ffd08a horizon, peach/orange through ~10 deg, warm rose at 20, muted warm mauve only near the top
    // (the golden grade adds ~+11/255 blue to shadows/mids, so these lean warm)
    sky: { c: ["#ffc47c", "#f7ae78", "#e8967c", "#c4848e", "#8a6f8a"], e: [0, 4, 10, 20, 40] },
    water: { near: "#1e3a6e", mid: "#355f96", far: "#d4a48e", crest: "#d9a088", trough: "#16294f", glint: "#ffe2b0", shade: [0.42, 0.46, 0.72] },
    cloud: { lit: "#ffd2a8", mid: "#f2a08f", shade: "#a98fc4" },
    bounce: [0.04, 0.02, 0.0],
    sat: 1.1,
  },
  rain: {
    sky: { c: ["#c3ccd8", "#b4bfce", "#9eabbe", "#8c9ab0", "#76869e"], e: [0, 3, 8, 16, 40] },
    water: { near: "#4a6a80", mid: "#3e5a70", far: "#5a6e82", crest: "#c8d4e0", trough: "#2a3e52", glint: "#e8eef6", shade: [0.6, 0.64, 0.74] },
    cloud: { lit: "#d8dde6", mid: "#b8c0cc", shade: "#98a2b2" },
    bounce: [0, 0, 0],
    sat: 0.92,
  },
  dusk: {
    sky: { c: ["#c89a8a", "#a07e90", "#6e6688", "#4e4f72", "#363b5c"], e: [0, 4, 10, 20, 40] },
    water: { near: "#3a3a5a", mid: "#4a4a6a", far: "#8a7a8a", crest: "#b8a0a8", trough: "#26263e", glint: "#ffd8b8", shade: [0.5, 0.5, 0.7] },
    cloud: { lit: "#9a8aa0", mid: "#6e6a86", shade: "#4a4a66" },
    bounce: [0.02, 0.01, 0.0],
    sat: 0.95,
  },
  night: {
    sky: { c: ["#2c3460", "#232a52", "#1a2044", "#141936", "#0e1430"], e: [0, 4, 10, 20, 40] },
    water: { near: "#1e2a48", mid: "#1a2440", far: "#2a3458", crest: "#8a90b8", trough: "#0e1428", glint: "#ffd890", shade: [0.4, 0.42, 0.6] },
    cloud: { lit: "#3a4270", mid: "#2a3058", shade: "#1c2244" },
    bounce: [0.02, 0.01, 0.0],
    sat: 0.95,
  },
};
