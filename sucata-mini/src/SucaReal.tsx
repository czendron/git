import React from "react";
import { AbsoluteFill, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { Cartao, Props } from "./Curiosidade";

// Suca normal (filmagens já geradas): entra andando 2 s, depois fala no estúdio 6 s.
// Os arquivos ficam em public/ e não vão para o git (ver README).
const CORTE = 60;
const DESCE = 260; // abre espaço para o cartão acima das orelhas
const PAREDE = "#c9805f";

export const SucaReal: React.FC<Props> = (props) => {
  const f = useCurrentFrame();
  const zoom = interpolate(f, [CORTE, 240], [1, 1.04], { extrapolateLeft: "clamp" });
  return (
    <AbsoluteFill style={{ background: PAREDE }}>
      <Sequence durationInFrames={CORTE}>
        <OffthreadVideo src={staticFile("suca-anda.mp4")} muted />
      </Sequence>
      <Sequence from={CORTE}>
        <AbsoluteFill style={{ transform: `translateY(${DESCE}px) scale(${zoom})`, transformOrigin: "50% 45%" }}>
          <OffthreadVideo src={staticFile("suca-fala.mp4")} muted />
        </AbsoluteFill>
        <div style={{ position: "absolute", top: DESCE - 40, left: 0, right: 0, height: 220, background: `linear-gradient(${PAREDE} 25%, ${PAREDE}00)` }} />
      </Sequence>
      <AbsoluteFill style={{ transform: "translateY(-70px)" }}>
        <Cartao {...props} inicio={CORTE + 4} ponto={204} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
