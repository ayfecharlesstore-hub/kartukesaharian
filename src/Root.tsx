import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { SandalShort } from "./videos/bakso/Bridge";
import { Captions } from "./videos/bakso/Captions";
import { FPS } from "./videos/bakso/story";
import { NEW_TOTAL } from "./videos/bakso/timemap";
const Full: React.FC = () => (
  <AbsoluteFill>
    <SandalShort />
    <Captions />
  </AbsoluteFill>
);
export const Root: React.FC = () => (
  <>
    <Composition id="Bakso" component={Full} durationInFrames={NEW_TOTAL} fps={FPS} width={1080} height={1920} />
  </>
);
