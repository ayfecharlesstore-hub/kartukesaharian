// Caption menyatu gaya /cartoon-3d-short. Ubah jalur import palabras.json ke words.json cerita baru (format {w,s,e}).
// Teks narasi di layar: potongan pendek mengikuti words.json, kata yang diucapkan disorot, kata penting tetap berwarna.
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

export type Word = { w: string; s: number; e: number; key?: boolean };

const group = (words: Word[], maxWords = 4, maxChars = 22) => {
  const out: Word[][] = [];
  for (const w of words) {
    const g = out[out.length - 1];
    const prev = g?.[g.length - 1];
    const fits = prev && g.length < maxWords && g.map((x) => x.w).join(" ").length + w.w.length < maxChars
      && !/[.!?]$/.test(prev.w) && w.s - prev.e < 0.6;
    if (fits) g.push(w); else out.push([w]);
  }
  return out;
};

import palabras from "../../../stories/kangkung/audio/words.json";
export const Captions: React.FC = () => {
  const words = palabras as Word[];
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps, k = height / 1920;
  const groups = group(words);
  const i = groups.findIndex((g, n) => t >= g[0].s - 0.05 && t < Math.min(groups[n + 1]?.[0].s - 0.05 || Infinity, g[g.length - 1].e + 0.4));
  if (i < 0) return null;
  return (
    <AbsoluteFill style={{ top: 1340 * k, bottom: "auto", height: 240 * k, padding: `0 ${90 * k}px`, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignContent: "center", columnGap: 20 * k, width }}>
      {groups[i].map((w, n) => {
        const on = t >= w.s && t < (groups[i][n + 1]?.s ?? w.e + 0.4);
        return (
          <span key={n} style={{ fontFamily: "'Arial Black', 'DejaVu Sans', sans-serif", fontWeight: 900, fontSize: 72 * k, lineHeight: 1.25, color: on || w.key ? "#FFD83D" : "#fff", WebkitTextStroke: `${12 * k}px #241726`, paintOrder: "stroke fill", transform: on ? "scale(1.08)" : "none" }}>{w.w}</span>
        );
      })}
    </AbsoluteFill>
  );
};
