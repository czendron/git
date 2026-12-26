# Sucata mini — curiosidades

Avatar flat do Sucata desenhado em SVG e animado com Remotion. Nada é gerado por IA na hora de fazer o vídeo.

## Vídeo novo
1. Edite `curiosidade.json`. O trecho entre `*asteriscos*` vira o destaque grande.
2. `npm install` (só na primeira vez) e `npm run video`.

A duração cresce com o texto (8 s para até 8 palavras). Ideal: até 12 palavras.

## Clipes reutilizáveis (fundo transparente)
`npx remotion render clipe-acenar out/acenar.mov --codec=prores --prores-profile=4444 --image-format=png --pixel-format=yuva444p10le`

Clipes: `clipe-andar`, `clipe-acenar`, `clipe-falar`, `clipe-apontar`.

## Onde mexer
- `src/Sucata.tsx`: desenho, cores, bocas (OH, EE, MM, AH)
- `src/anim.ts`: tempos e movimentos (boca troca a cada 9 quadros = 0,3 s)
- `src/Curiosidade.tsx`: cenário e cartão

Ainda sem áudio.

## Suca normal (filmagem)
Composição `SucaReal`: 2 s entrando + 6 s falando no estúdio, duração fixa de 8 s, mesmo `curiosidade.json`.
Os vídeos não vão para o git. Coloque em `public/` (1080x1920, 30 fps, sem áudio), a partir do Drive:
- `suca-anda.mp4`: `5-porta-sucata.mp4`, de 5,9 s a 8,0 s
- `suca-fala.mp4`: `07.sucata.mp4` (polo verde, 23/11), primeiros 6,1 s

`npx remotion render SucaReal out/suca.mp4 --props=curiosidade.json`
