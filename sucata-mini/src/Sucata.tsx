import React from "react";

// Sucata mini: rig vetorial. Origem (0,0) = chão, entre os pés. y negativo = para cima.
export const C = {
  linha: "#141218", pelo: "#3a3743", peloClaro: "#4b4756", orelha: "#9a626a",
  olho: "#ffcc33", camisa: "#efe2c6", camisaDobra: "#d9c8a4", relogio: "#ff8a1f",
  nariz: "#8d5f6a", boca: "#5a1724", lingua: "#f0717f", bigode: "#f4f0ea", dente: "#fffaf0",
};
const W = 14; // contorno

export type Boca = "FECHADA" | "OH" | "EE" | "MM" | "AH" | "SORRISO";
export type Braco = { ombro: number; cotovelo: number; apontando?: number; estica?: number; naFrente?: boolean };
export type Pose = {
  x: number;                 // deslocamento do corpo
  y: number;                 // quique (negativo sobe)
  achata: number;            // squash & stretch, 0 = neutro
  inclina: number;           // graus, corpo
  cabeca: number;            // graus, cabeça
  cabecaY: number;
  virada: number;            // px: rosto vira para um lado
  peE: { x: number; y: number };
  peD: { x: number; y: number };
  bracoE: Braco;             // lado esquerdo da tela
  bracoD: Braco;             // lado direito da tela (tem o relógio)
  cauda: number;             // -1..1
  orelhas: number;           // graus
  piscada: number;           // 0 aberto .. 1 fechado
  palpebra: number;          // 0..1, a cara de "sem filtro"
  olhar: { x: number; y: number };
  boca: Boca;
};

const rad = (g: number) => (g * Math.PI) / 180;

// Traço "mangueira": contorno por baixo, cor por cima. Sem emendas nas juntas.
const Tubo: React.FC<{ d: string; w: number; cor: string }> = ({ d, w, cor }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={C.linha} strokeWidth={w + W * 2} />
    <path d={d} stroke={cor} strokeWidth={w} />
  </g>
);

const BracoSVG: React.FC<{ lado: -1 | 1; b: Braco; relogio?: boolean }> = ({ lado, b, relogio }) => {
  const L = 138 + 32 * (b.estica ?? 0);
  const s = { x: lado * 112, y: -372 };
  const a1 = rad(b.ombro), a2 = rad(b.ombro + b.cotovelo);
  const e = { x: s.x + lado * Math.sin(a1) * L, y: s.y + Math.cos(a1) * L };
  const h = { x: e.x + lado * Math.sin(a2) * L, y: e.y + Math.cos(a2) * L };
  const manga = { x: s.x + (e.x - s.x) * 0.55, y: s.y + (e.y - s.y) * 0.55 };
  const ang = (Math.atan2(h.y - e.y, h.x - e.x) * 180) / Math.PI;
  const rel = { x: e.x + (h.x - e.x) * 0.62, y: e.y + (h.y - e.y) * 0.62 };
  const ap = b.apontando ?? 0;
  return (
    <g>
      <Tubo d={`M${s.x},${s.y} Q${e.x},${e.y} ${h.x},${h.y}`} w={54} cor={C.pelo} />
      <g fill="none">
        <path d={`M${s.x},${s.y} L${manga.x},${manga.y}`} stroke={C.linha} strokeWidth={70 + W * 2} />
        <path d={`M${s.x},${s.y} L${manga.x - (manga.x - s.x) * 0.2},${manga.y - (manga.y - s.y) * 0.2}`} stroke={C.camisa} strokeWidth={70} />
      </g>
      <circle cx={s.x} cy={s.y} r={35} fill={C.camisa} />
      {relogio && (
        <g transform={`translate(${rel.x},${rel.y}) rotate(${ang})`}>
          <rect x={-20} y={-38} width={40} height={76} rx={12} fill={C.relogio} stroke={C.linha} strokeWidth={9} />
          <rect x={-22} y={-25} width={44} height={50} rx={13} fill="#c9ced6" stroke={C.linha} strokeWidth={9} />
          <rect x={-12} y={-15} width={24} height={30} rx={6} fill="#1d2430" />
        </g>
      )}
      <g transform={`translate(${h.x},${h.y}) rotate(${ang})`}>
        {ap > 0.05 && <Tubo d={`M10,0 L${10 + 86 * ap},0`} w={26} cor={C.pelo} />}
        <ellipse cx={8} cy={0} rx={46} ry={43} fill={C.pelo} stroke={C.linha} strokeWidth={W} />
        {ap < 0.5 && (
          <g stroke={C.linha} strokeWidth={8} strokeLinecap="round">
            <path d="M32,-14 L49,-13" /><path d="M32,14 L49,13" />
          </g>
        )}
      </g>
    </g>
  );
};

const Perna: React.FC<{ lado: -1 | 1; pe: { x: number; y: number }; x: number; y: number }> = ({ lado, pe, x, y }) => {
  const q = { x: x + lado * 56, y: -188 + y };
  const p = { x: pe.x + lado * 68, y: pe.y - 36 };
  const j = { x: (q.x + p.x) / 2 + lado * 16, y: (q.y + p.y) / 2 };
  return (
    <g>
      <Tubo d={`M${q.x},${q.y} Q${j.x},${j.y} ${p.x},${p.y}`} w={66} cor={C.pelo} />
      <path d={`M${p.x - 58},${pe.y - 8} C${p.x - 62},${pe.y - 72} ${p.x + 62},${pe.y - 72} ${p.x + 58},${pe.y - 8} Q${p.x},${pe.y + 8} ${p.x - 58},${pe.y - 8}Z`}
        fill={C.pelo} stroke={C.linha} strokeWidth={W} strokeLinejoin="round" />
      <path d={`M${p.x - 19},${pe.y - 4} v-18 M${p.x + 19},${pe.y - 4} v-18`} stroke={C.linha} strokeWidth={8} strokeLinecap="round" />
    </g>
  );
};

export const BocaSVG: React.FC<{ tipo: Boca }> = ({ tipo }) => {
  const tr = { stroke: C.linha, strokeWidth: 10, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  if (tipo === "OH")
    return (<g><ellipse cx={0} cy={30} rx={27} ry={33} fill={C.boca} {...tr} />
      <ellipse cx={0} cy={48} rx={16} ry={10} fill={C.lingua} /></g>);
  if (tipo === "EE")
    return (<g><path d="M-62,8 Q0,18 62,8 Q52,52 0,54 Q-52,52 -62,8Z" fill={C.boca} {...tr} />
      <path d="M-54,13 Q0,23 54,13 L50,26 Q0,36 -50,26Z" fill={C.dente} /></g>);
  if (tipo === "AH")
    return (<g><path d="M-52,6 Q0,18 52,6 C58,100 -58,100 -52,6Z" fill={C.boca} {...tr} />
      <path d="M-28,62 Q0,42 28,62 Q14,77 0,77 Q-14,77 -28,62Z" fill={C.lingua} />
      <path d="M-35,13 l9,22 l10,-19Z M35,13 l-9,22 l-10,-19Z" fill={C.dente} /></g>);
  if (tipo === "MM")
    return <path d="M-38,18 Q0,30 38,18" fill="none" {...tr} />;
  if (tipo === "SORRISO")
    return (<g><path d="M-48,8 Q-22,30 0,8 Q26,36 56,-4" fill="none" {...tr} />
      <path d="M20,23 l8,19 l11,-20Z" fill={C.dente} stroke={C.linha} strokeWidth={6} strokeLinejoin="round" /></g>);
  return <path d="M-40,10 Q-20,30 0,8 Q20,30 40,10" fill="none" {...tr} />;
};

const Olho: React.FC<{ lado: -1 | 1; p: Pose }> = ({ lado, p }) => {
  const id = `olho${lado}`;
  const cx = lado * 100, cy = -628;
  const rx = 62, ry = 56;
  const tampa = cy - ry + 2 * ry * Math.min(1, p.palpebra + (1 - p.palpebra) * p.piscada);
  const caida = 7 * (1 - p.piscada); // canto interno um pouco mais baixo
  const yE = tampa - lado * caida, yD = tampa + lado * caida;
  return (
    <g>
      <clipPath id={id}><ellipse cx={cx} cy={cy} rx={rx} ry={ry} /></clipPath>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={C.olho} />
      <g clipPath={`url(#${id})`}>
        <ellipse cx={cx + p.olhar.x} cy={cy + 10 + p.olhar.y} rx={15} ry={36} fill={C.linha} />
        <circle cx={cx + p.olhar.x + 13} cy={cy + 2 + p.olhar.y} r={11} fill="#fff" />
        <path d={`M${cx - 80},${cy - 90} H${cx + 80} V${yD} L${cx - 80},${yE}Z`} fill={C.pelo} />
        <path d={`M${cx - 80},${yE} L${cx + 80},${yD}`} stroke={C.linha} strokeWidth={W + 2} />
      </g>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={C.linha} strokeWidth={W} />
    </g>
  );
};

const Orelha: React.FC<{ lado: -1 | 1; giro: number }> = ({ lado, giro }) => (
  <g transform={`rotate(${lado * giro} ${lado * 160} -755)`}>
    <g transform={`scale(${lado},1)`}>
      <path d="M62,-778 L212,-918 Q236,-934 241,-904 L258,-690Z" fill={C.pelo} stroke={C.linha} strokeWidth={W} strokeLinejoin="round" />
      <path d="M112,-776 L212,-872 L224,-728Z" fill={C.orelha} stroke={C.orelha} strokeWidth={14} strokeLinejoin="round" />
    </g>
  </g>
);

export const Sucata: React.FC<{ p: Pose }> = ({ p }) => {
  const sx = 1 + p.achata, sy = 1 - p.achata;
  const tronco = `translate(${p.x},${p.y}) rotate(${p.inclina} 0 -190) translate(0,-190) scale(${sx},${sy}) translate(0,190)`;
  const c = p.cauda;
  const bE = <BracoSVG lado={-1} b={p.bracoE} />;
  const bD = <BracoSVG lado={1} b={p.bracoD} relogio />;
  return (
    <g>
      <g transform={`translate(${p.x},${p.y})`}>
        <Tubo d={`M-60,-200 C-230,-150 ${-300 + c * 20},-260 ${-262 + c * 55},${-380 - Math.abs(c) * 12} q${8 + c * 22},-55 ${55 + c * 20},-52`} w={46} cor={C.pelo} />
      </g>
      <Perna lado={-1} pe={p.peE} x={p.x} y={p.y} />
      <Perna lado={1} pe={p.peD} x={p.x} y={p.y} />
      <g transform={tronco}>
        {!p.bracoE.naFrente && bE}
        {!p.bracoD.naFrente && bD}
        {/* camisa de linho */}
        <path d="M-118,-418 Q0,-452 118,-418 Q152,-300 138,-182 Q0,-146 -138,-182 Q-152,-300 -118,-418Z"
          fill={C.camisa} stroke={C.linha} strokeWidth={W} strokeLinejoin="round" />
        <path d="M-70,-428 L4,-288 L76,-428Z" fill={C.pelo} stroke={C.linha} strokeWidth={10} strokeLinejoin="round" />
        <path d="M-78,-432 L-112,-372 L-34,-352 L2,-290Z M84,-432 L116,-372 L40,-352 L6,-290Z"
          fill={C.camisa} stroke={C.linha} strokeWidth={11} strokeLinejoin="round" />
        <path d="M4,-288 Q10,-230 4,-168" fill="none" stroke={C.camisaDobra} strokeWidth={10} strokeLinecap="round" />
        <circle cx={28} cy={-256} r={10} fill={C.linha} /><circle cx={28} cy={-206} r={10} fill={C.linha} />
        {/* cabeça */}
        <g transform={`translate(0,${p.cabecaY}) rotate(${p.cabeca} 0 -430)`}>
          <Orelha lado={-1} giro={p.orelhas} />
          <Orelha lado={1} giro={p.orelhas} />
          <path d="M0,-816 C150,-816 258,-745 262,-622 L306,-568 L262,-556 L290,-507 L232,-508 C195,-428 100,-400 0,-400 C-100,-400 -195,-428 -232,-508 L-290,-507 L-262,-556 L-306,-568 L-262,-622 C-258,-745 -150,-816 0,-816Z"
            fill={C.pelo} stroke={C.linha} strokeWidth={W} strokeLinejoin="round" />
          <g transform={`translate(${p.virada},0)`}>
            <Olho lado={-1} p={p} />
            <Olho lado={1} p={p} />
            <ellipse cx={-40} cy={-519} rx={62} ry={46} fill={C.peloClaro} />
            <ellipse cx={40} cy={-519} rx={62} ry={46} fill={C.peloClaro} />
            <ellipse cx={0} cy={-482} rx={52} ry={38} fill={C.peloClaro} />
            <path d="M-27,-562 Q0,-574 27,-562 Q20,-538 0,-530 Q-20,-538 -27,-562Z" fill={C.nariz} stroke={C.linha} strokeWidth={9} strokeLinejoin="round" />
            <path d="M0,-530 V-507" stroke={C.linha} strokeWidth={9} strokeLinecap="round" />
            <g transform="translate(0,-515)"><BocaSVG tipo={p.boca} /></g>
            <g stroke={C.bigode} strokeWidth={7} strokeLinecap="round" fill="none">
              <path d="M-104,-527 Q-200,-548 -318,-534" /><path d="M-102,-504 Q-200,-502 -306,-468" />
              <path d="M104,-527 Q200,-548 318,-534" /><path d="M102,-504 Q200,-502 306,-468" />
            </g>
          </g>
        </g>
        {p.bracoE.naFrente && bE}
        {p.bracoD.naFrente && bD}
      </g>
    </g>
  );
};
