import React from "react";
import { Composition, Still, continueRender, delayRender } from "remotion";
import "@fontsource/fredoka/700.css";
import { Curiosidade, contarPalavras, FONTE, Props } from "./Curiosidade";
import { Clipe, Bocas } from "./Clipe";
import { SucaReal } from "./SucaReal";
import { roteiro, CLIPES, FPS } from "./anim";
import padrao from "../curiosidade.json";

const espera = delayRender("fonte");
document.fonts.load(`700 100px ${FONTE}`).then(() => continueRender(espera));

export const Root: React.FC = () => (
  <>
    <Composition id="Curiosidade" component={Curiosidade} width={1080} height={1920} fps={FPS} durationInFrames={240}
      defaultProps={padrao as Props}
      calculateMetadata={({ props }) => ({ durationInFrames: roteiro(contarPalavras(props.texto)).total })} />
    {(Object.keys(CLIPES) as (keyof typeof CLIPES)[]).map((a) => (
      <Composition key={a} id={`clipe-${a}`} component={Clipe} width={1080} height={1100} fps={FPS}
        durationInFrames={CLIPES[a].ate - CLIPES[a].de} defaultProps={{ acao: a }} />
    ))}
    <Composition id="SucaReal" component={SucaReal} width={1080} height={1920} fps={FPS} durationInFrames={240}
      defaultProps={padrao as Props} />
    <Still id="bocas" component={Bocas} width={2000} height={700} />
  </>
);
