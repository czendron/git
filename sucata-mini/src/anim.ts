import { Easing, interpolate, spring } from "remotion";
import type { Boca, Braco, Pose } from "./Sucata";

export const FPS = 30;
export const BOCAS: Boca[] = ["OH", "EE", "MM", "AH"];
export const TROCA_BOCA = 9; // 0,3 s

export const PASSO = 7;          // quadros por passo
export const PASSOS = 8;         // + 1 passo de acerto
export const DIST = 680;         // px percorridos
export const FIM_ANDAR = (PASSOS + 1) * PASSO;

export type Roteiro = { acena: number; fala: number; fimFala: number; aponta: number; total: number };
export const roteiro = (palavras: number): Roteiro => {
  const fala = 102;
  const fimFala = fala + Math.max(105, palavras * 12);
  const aponta = fimFala - 12;
  return { acena: 64, fala, fimFala, aponta, total: fimFala + 33 };
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const misturaBraco = (a: Braco, b: Braco, t: number): Braco => ({
  ombro: mix(a.ombro, b.ombro, t),
  cotovelo: mix(a.cotovelo, b.cotovelo, t),
  apontando: mix(a.apontando ?? 0, b.apontando ?? 0, t),
  estica: mix(a.estica ?? 0, b.estica ?? 0, t),
});
const mola = (f: number, inicio: number, damping = 12, stiffness = 150) =>
  spring({ frame: f - inicio, fps: FPS, config: { damping, stiffness, mass: 0.7 } });

const corpoX = (f: number) => -DIST + (DIST * Math.min(f, PASSOS * PASSO)) / (PASSOS * PASSO);

// Pés plantados no chão: cada pé só se move no próprio passo, sem patinar.
const pe = (f: number, qual: 0 | 1) => {
  const L = DIST / PASSOS;
  let x = -DIST, y = 0;
  for (let k = 0; k <= PASSOS; k++) {
    if (k % 2 !== qual) continue;
    const alvo = k >= PASSOS - 1 ? 0 : corpoX((k + 1) * PASSO) + L / 2;
    const t = interpolate(f, [k * PASSO, (k + 1) * PASSO], [0, 1], clamp);
    if (t <= 0) break;
    y = -Math.sin(Math.PI * t) * 58;
    x = mix(x, alvo, Easing.inOut(Easing.quad)(t));
  }
  return { x, y };
};

const piscadas = [44, 92, 158, 222, 300, 380];
const piscada = (f: number) =>
  Math.max(0, ...piscadas.map((p) => interpolate(f, [p - 3, p, p + 3], [0, 1, 0], clamp)));

const PARADO: Braco = { ombro: 26, cotovelo: -14 };

export type Acao = "completo" | "andar" | "acenar" | "falar" | "apontar";

export const poseAt = (f: number, r: Roteiro): Pose => {
  const andando = f < FIM_ANDAR;
  const forca = interpolate(f, [FIM_ANDAR - PASSO * 2, FIM_ANDAR], [1, 0], clamp);
  const fase = (Math.PI * f) / PASSO;
  const respira = Math.sin(f / 9);

  // corpo
  const quique = -Math.abs(Math.sin(fase)) * 26 * forca;
  const chegada = f >= FIM_ANDAR - 4 ? Math.sin((f - FIM_ANDAR + 4) / 2.6) * Math.exp(-(f - FIM_ANDAR + 4) / 7) * 0.07 : 0;

  // braços
  const gingado = Math.sin(fase) * 22 * forca;
  let bracoE: Braco = { ombro: PARADO.ombro + gingado, cotovelo: PARADO.cotovelo };
  let bracoD: Braco = { ombro: PARADO.ombro - gingado, cotovelo: PARADO.cotovelo };

  // aceno
  const sobe = mola(f, r.acena) - mola(f, r.fala - 8, 16);
  const aceno: Braco = { ombro: 100, cotovelo: 46 + Math.sin((f - r.acena) / 2.3) * 28, estica: 1 };
  bracoD = misturaBraco(bracoD, aceno, sobe);
  let naFrente = sobe > 0.35;

  // gesto da fala
  const falando = f >= r.fala && f < r.fimFala;
  const gesto = mola(f, r.fala + 4) - mola(f, r.aponta - 8, 16);
  const explica: Braco = { ombro: 46 + Math.sin(f / 8) * 7, cotovelo: 48 + Math.sin(f / 6) * 14 };
  bracoE = misturaBraco(bracoE, explica, gesto);

  // apontar (com antecipação: recua antes de subir)
  const recua = interpolate(f, [r.aponta - 8, r.aponta - 2, r.aponta + 3], [0, 1, 0], clamp);
  const ap = mola(f, r.aponta, 10, 170);
  const apontar: Braco = { ombro: 117, cotovelo: 38, apontando: 1, estica: 1 };
  bracoD = misturaBraco({ ...bracoD, ombro: bracoD.ombro - recua * 18 }, apontar, ap);
  if (ap > 0.35) naFrente = true;
  bracoD.naFrente = naFrente;

  // boca
  let boca: Boca = "FECHADA";
  const iFala = Math.floor((f - r.fala) / TROCA_BOCA);
  if (falando) boca = BOCAS[iFala % BOCAS.length];
  if (f >= r.fimFala) boca = "SORRISO";
  if (f >= r.acena + 4 && f < r.fala - 10) boca = "SORRISO";

  const aceno01 = Math.max(0, Math.min(1, sobe));
  const olhaCima = interpolate(f, [r.aponta, r.aponta + 5, r.aponta + 22, r.aponta + 28], [0, 1, 1, 0], clamp);
  const nod = falando ? Math.sin((Math.PI * ((f - r.fala) % TROCA_BOCA)) / TROCA_BOCA) : 0;

  return {
    x: corpoX(f),
    y: quique + (andando ? 0 : respira * 3),
    achata: chegada + (andando ? Math.cos(fase * 2) * 0.018 * forca : respira * 0.006),
    inclina: Math.sin(fase) * 3.5 * forca + aceno01 * -2,
    cabeca: Math.sin(fase - 0.7) * 3 * forca + aceno01 * 5 + (falando ? Math.sin(f / 13) * 3.2 : 0) - olhaCima * 6,
    cabecaY: nod * 9 - Math.abs(Math.sin(fase - 0.8)) * 8 * forca,
    virada: 26 * forca + olhaCima * 14,
    peE: pe(f, 1),
    peD: pe(f, 0),
    bracoE,
    bracoD,
    cauda: Math.sin(f / 8) * (andando ? 1 : 0.7),
    orelhas: Math.abs(Math.sin(fase - 0.9)) * 6 * forca + interpolate(f, [130, 133, 137], [0, 11, 0], clamp) + olhaCima * -5,
    piscada: piscada(f),
    palpebra: 0.34 - aceno01 * 0.14 - olhaCima * 0.2,
    olhar: { x: 9 * forca + olhaCima * 16, y: -olhaCima * 14 },
    boca,
  };
};

// Clipes soltos (fundo transparente), recortados da mesma animação.
const R = roteiro(5);
export const CLIPES: Record<Exclude<Acao, "completo">, { de: number; ate: number }> = {
  andar: { de: 0, ate: FIM_ANDAR + 6 },
  acenar: { de: R.acena - 4, ate: R.fala },
  falar: { de: R.fala, ate: R.fala + TROCA_BOCA * 8 },
  apontar: { de: R.aponta - 10, ate: R.total },
};
export const ROTEIRO_BASE = R;
