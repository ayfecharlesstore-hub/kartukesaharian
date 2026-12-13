import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { SandalShort } from "./videos/kaos/Bridge";
import { Captions } from "./videos/kaos/Captions";
import { FPS } from "./videos/kaos/story";
import { NEW_TOTAL } from "./videos/kaos/timemap";
const Full: React.FC = () => (
  <AbsoluteFill>
    <SandalShort />
    <Captions />
  </AbsoluteFill>
);
export const Root: React.FC = () => (
  <>
    <Composition id="Kaos" component={Full} durationInFrames={NEW_TOTAL} fps={FPS} width={1080} height={1920} />
  </>
);
