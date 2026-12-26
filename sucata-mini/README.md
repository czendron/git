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
