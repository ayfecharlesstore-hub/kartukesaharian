import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { SandalShort } from "./videos/halte/Bridge";
import { Captions } from "./videos/halte/Captions";
import { FPS } from "./videos/halte/story";
import { NEW_TOTAL } from "./videos/halte/timemap";
const Full: React.FC = () => (
  <AbsoluteFill>
    <SandalShort />
    <Captions />
  </AbsoluteFill>
);
export const Root: React.FC = () => (
  <>
    <Composition id="Halte" component={Full} durationInFrames={NEW_TOTAL} fps={FPS} width={1080} height={1920} />
  </>
);
