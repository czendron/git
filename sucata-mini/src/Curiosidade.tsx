import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame } from "remotion";
import { fitTextOnNLines } from "@remotion/layout-utils";
import { Sucata, C } from "./Sucata";
import { poseAt, roteiro, FPS } from "./anim";

export type Props = { chamada: string; texto: string; fundo: string; chao: string; destaqueCor: string };
export const FONTE = "Fredoka";

export const contarPalavras = (t: string) => t.replace(/\*/g, "").trim().split(/\s+/).length;

// "Gatos dormem *70%* da vida" -> blocos antes / destaque / depois
const blocos = (t: string) => {
  const m = t.match(/^(.*?)\*(.+?)\*(.*)$/s);
  const l = m ? [{ t: m[1], d: false }, { t: m[2], d: true }, { t: m[3], d: false }] : [{ t, d: false }];
  return l.map((b) => ({ ...b, t: b.t.replace(/\*/g, "").trim() })).filter((b) => b.t);
};

export const Cartao: React.FC<Props & { inicio: number; ponto: number }> = ({ chamada, texto, destaqueCor, inicio, ponto }) => {
  const f = useCurrentFrame();
  const entra = spring({ frame: f - inicio, fps: FPS, config: { damping: 11, stiffness: 140, mass: 0.7 } });
  const soco = interpolate(f, [ponto + 3, ponto + 8, ponto + 16], [1, 1.06, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (f < inicio) return null;
  const bs = blocos(texto);
  const medidas = bs.map((b) =>
    fitTextOnNLines({
      text: b.t, maxBoxWidth: 800, maxLines: b.d ? 1 : bs.length > 1 ? 2 : 4,
      fontFamily: FONTE, fontWeight: 700, maxFontSize: b.d ? 230 : 104,
    }),
  );
  // encolhe tudo junto se o texto for longo demais para o cartão
  const altura = medidas.reduce((s, m) => s + m.lines.length * m.fontSize * 1.08, 0);
  const k = Math.min(1, 430 / altura);
  return (
    <div style={{ position: "absolute", top: 190, left: 80, right: 80, height: 605, display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", fontFamily: FONTE, fontWeight: 700, color: C.linha, transform: `scale(${entra * soco})`, transformOrigin: "50% 90%" }}>
      <div style={{ background: C.linha, color: "#fff", fontSize: 50, padding: "12px 44px", borderRadius: 50, transform: "rotate(-3deg)", marginBottom: -30, zIndex: 1, whiteSpace: "nowrap" }}>{chamada}</div>
      <div style={{ width: "100%", boxSizing: "border-box", background: "#fffaf0", border: `14px solid ${C.linha}`, borderRadius: 56, padding: "58px 30px 40px", textAlign: "center", boxShadow: `0 16px 0 ${C.linha}` }}>
        {bs.map((b, i) => {
          const sobe = spring({ frame: f - inicio - 6 - i * 16, fps: FPS, config: { damping: 10, stiffness: 160, mass: 0.6 } });
          return (
            <div key={i} style={{ fontSize: medidas[i].fontSize * k, lineHeight: 1.08, color: b.d ? destaqueCor : C.linha, transform: `scale(${sobe})` }}>
              {medidas[i].lines.map((l, j) => <div key={j} style={{ whiteSpace: "nowrap" }}>{l}</div>)}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const Curiosidade: React.FC<Props> = (props) => {
  const f = useCurrentFrame();
  const r = roteiro(contarPalavras(props.texto));
  const p = poseAt(f, r);
  return (
    <AbsoluteFill style={{ background: props.fundo }}>
      <svg viewBox="0 0 1080 1920" width="100%" height="100%">
        <rect x={0} y={1550} width={1080} height={370} fill={props.chao} />
        <path d="M0,1550 H1080" stroke={C.linha} strokeWidth={14} />
        <ellipse cx={540 + p.x * 0.85} cy={1648} rx={205 + p.y} ry={30} fill="#000" opacity={0.14} />
        <g transform="translate(540,1645) scale(0.85)"><Sucata p={p} /></g>
      </svg>
      <Cartao {...props} inicio={r.fala - 6} ponto={r.aponta} />
    </AbsoluteFill>
  );
};
