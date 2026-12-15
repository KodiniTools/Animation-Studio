import React from "react";
import { registerRoot, Composition } from "remotion";
import { TEMPLATE } from "./TEMPLATE";
const Studio=()=> <Composition id="TEMPLATE" component={TEMPLATE} durationInFrames={450} width={1920} height={1080} fps={30}
 calculateMetadata={({props})=>({durationInFrames:Math.round(props.seconds*30)})} />;
registerRoot(Studio);
