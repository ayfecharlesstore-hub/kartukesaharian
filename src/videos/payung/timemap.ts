import MAP from "../../../stories/payung/audio/timemap.json";
/** frame real (suara baru) -> frame "lama" tempat semua rencana shot/kamera/tokoh ditulis */
export const NEW_TOTAL: number = MAP.newTotal;
export const oldOf = (fn: number): number => {
  const a = MAP.new as number[], b = MAP.old as number[];
  if (fn <= a[0]) return b[0];
  for (let i = 1; i < a.length; i++) if (fn <= a[i]) return b[i - 1] + ((fn - a[i - 1]) / (a[i] - a[i - 1])) * (b[i] - b[i - 1]);
  return b[b.length - 1];
};
