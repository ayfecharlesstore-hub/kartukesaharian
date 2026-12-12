import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { SandalShort } from "./videos/warteg/Bridge";
import { Captions } from "./videos/warteg/Captions";
import { FPS } from "./videos/warteg/story";
import { NEW_TOTAL } from "./videos/warteg/timemap";
const Full: React.FC = () => (
  <AbsoluteFill>
    <SandalShort />
    <Captions />
  </AbsoluteFill>
);
export const Root: React.FC = () => (
  <>
    <Composition id="Warteg" component={Full} durationInFrames={NEW_TOTAL} fps={FPS} width={1080} height={1920} />
  </>
);
