import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { SandalShort } from "./videos/payung/Bridge";
import { Captions } from "./videos/payung/Captions";
import { FPS } from "./videos/payung/story";
import { NEW_TOTAL } from "./videos/payung/timemap";
const Full: React.FC = () => (
  <AbsoluteFill>
    <SandalShort />
    <Captions />
  </AbsoluteFill>
);
export const Root: React.FC = () => (
  <>
    <Composition id="Payung" component={Full} durationInFrames={NEW_TOTAL} fps={FPS} width={1080} height={1920} />
  </>
);
