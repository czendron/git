import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Sucata, BocaSVG, Boca } from "./Sucata";
import { poseAt, CLIPES, ROTEIRO_BASE, Acao, BOCAS } from "./anim";

// Fundo transparente. No "andar" ele entra pela esquerda até o centro.
export const Clipe: React.FC<{ acao: Exclude<Acao, "completo"> }> = ({ acao }) => {
  const f = useCurrentFrame() + CLIPES[acao].de;
  return (
    <AbsoluteFill>
      <svg viewBox="0 0 1080 1100" width="100%" height="100%">
        <g transform="translate(540,1040)"><Sucata p={poseAt(f, ROTEIRO_BASE)} /></g>
      </svg>
    </AbsoluteFill>
  );
};

// Folha de conferência das 4 bocas.
export const Bocas: React.FC = () => (
  <AbsoluteFill style={{ background: "#ffcaa6" }}>
    <svg viewBox="0 0 2000 700">
      {BOCAS.map((b: Boca, i) => (
        <g key={b}>
          <g transform={`translate(${250 + i * 500},1000) scale(0.72)`}>
            <Sucata p={{ ...poseAt(120, ROTEIRO_BASE), boca: b, piscada: 0, cabeca: 0, cabecaY: 0 }} />
          </g>
          <text x={250 + i * 500} y={90} textAnchor="middle" fontSize={76} fontFamily="Fredoka" fontWeight={700}>{b}</text>
        </g>
      ))}
    </svg>
  </AbsoluteFill>
);
