import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { SandalShort } from "./videos/nenek/Bridge";
import { Captions } from "./videos/nenek/Captions";
import { FPS } from "./videos/nenek/story";
import { NEW_TOTAL } from "./videos/nenek/timemap";
const Full: React.FC = () => (
  <AbsoluteFill>
    <SandalShort />
    <Captions />
  </AbsoluteFill>
);
export const Root: React.FC = () => (
  <>
    <Composition id="Nenek" component={Full} durationInFrames={NEW_TOTAL} fps={FPS} width={1080} height={1920} />
  </>
);
