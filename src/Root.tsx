import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { SandalShort as KangkungShort } from "./videos/kangkung/Bridge";
import { Captions as KangkungCaptions } from "./videos/kangkung/Captions";
import { FPS as KANGKUNG_FPS } from "./videos/kangkung/story";
import { NEW_TOTAL as KANGKUNG_TOTAL } from "./videos/kangkung/timemap";
import { SandalShort as KantinShort } from "./videos/kantin/Bridge";
import { Captions as KantinCaptions } from "./videos/kantin/Captions";
import { FPS as KANTIN_FPS } from "./videos/kantin/story";
import { NEW_TOTAL as KANTIN_TOTAL } from "./videos/kantin/timemap";
const Kangkung: React.FC = () => (
  <AbsoluteFill>
    <KangkungShort />
    <KangkungCaptions />
  </AbsoluteFill>
);
const Kantin: React.FC = () => (
  <AbsoluteFill>
    <KantinShort />
    <KantinCaptions />
  </AbsoluteFill>
);
export const Root: React.FC = () => (
  <>
    <Composition id="Kantin" component={Kantin} durationInFrames={KANTIN_TOTAL} fps={KANTIN_FPS} width={1080} height={1920} />
    <Composition id="Kangkung" component={Kangkung} durationInFrames={KANGKUNG_TOTAL} fps={KANGKUNG_FPS} width={1080} height={1920} />
  </>
);
