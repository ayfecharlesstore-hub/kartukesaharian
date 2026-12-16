import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { SandalShort } from "./videos/kangkung/Bridge";
import { Captions } from "./videos/kangkung/Captions";
import { FPS } from "./videos/kangkung/story";
import { NEW_TOTAL } from "./videos/kangkung/timemap";
const Full: React.FC = () => (
  <AbsoluteFill>
    <SandalShort />
    <Captions />
  </AbsoluteFill>
);
export const Root: React.FC = () => (
  <>
    <Composition id="Kangkung" component={Full} durationInFrames={NEW_TOTAL} fps={FPS} width={1080} height={1920} />
  </>
);
