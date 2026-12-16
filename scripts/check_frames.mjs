import { build } from "esbuild";
import fs from "node:fs";
await build({ entryPoints: ["src/videos/kangkung/check_entry.ts"], bundle: true, platform: "node", format: "cjs", outfile: "/tmp/check_bundle.cjs", logLevel: "error", external: [] });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({}), style: {} }) };
const m = await import("/tmp/check_bundle.cjs");
const r = (m.default ?? m).runCheck();
fs.writeFileSync("out/check_frames.txt", r.rows.join("\n"));
console.log(r.rows.filter((x) => x.startsWith("GAGAL") || x.startsWith("INFO")).join("\n") || "semua OK");
console.log(`${r.rows.length} pemeriksaan, ${r.bad} gagal`);
