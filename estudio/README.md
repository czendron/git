# Estúdio de vídeos e carrosséis

Vídeos para Reels (1080×1920) e carrosséis (1080×1350) feitos com **as telas reais do sistema**, animadas com [Remotion](https://www.remotion.dev). Os textos saem em inglês australiano. O nome **"Stamp Card" é provisório**.

## O que sai

Tudo vai para `estudio/out/`, numerado como o calendário de posts.

| Arquivo | Peça | O que é |
|---|---|---|
| `reels/01-minus-the-card.mp4` | 1 | 12 s: "Your coffee card. Minus the card." |
| `carousels/02-three-steps/` | 2 | 5 telas: os três passos |
| `reels/03-explainer.mp4` | 3 | 31 s: do scan ao café grátis |
| `carousels/04-paper-vs-phone/` | 4 | 7 telas: papel x celular |
| `carousels/06-which-card/` | 6 | 6 telas: o cartão em várias cores |
| `reels/08-team-screen.mp4` | 8 | 16 s: a tela da equipe |
| `carousels/09-owner-questions/` | 9 | 7 telas: perguntas de dono |
| `reels/extra-counter-rhythm.mp4` | extra | 15 s: o "ritmo do balcão" (som ligado) |
| `cafes/<nome-do-café>.mp4` | visita | 10 s: "o cartão do seu café" |

Cada vídeo vem com a capa (`.capa.jpg`), a legenda pronta para colar (`.legenda.txt`) e o texto alternativo (`.alt.txt`). Cada carrossel tem `legenda.txt` e `alt.txt` na própria pasta. Os vídeos de café não têm legenda, porque não são para publicar.

A sessão na nuvem é temporária: **baixe o que for usar**.

## Gerar

Precisa do Node 22.

```bash
# na pasta principal do projeto (uma vez): o sistema precisa estar instalado
npm install
# na pasta estudio/ (uma vez)
cd estudio && npm install

npm run render                    # tudo (cerca de 5 minutos na nuvem)
npm run render -- reel            # só os vídeos do calendário
npm run render -- carousel        # só os carrosséis
npm run render -- explainer       # uma peça só
```

Para ver e ajustar no navegador antes de renderizar: `npm run studio` (rode `npm run render` pelo menos uma vez antes).

## Trocar nome, cores, slogan e endereço

Edite `brand.json` e rode `npm run render`.

| Campo | O que muda |
|---|---|
| `name` | o nome em todos os vídeos, telas e legendas (`{brand}` em `posts.json`) |
| `tagline` | o slogan |
| `url` | o endereço no fim dos vídeos. Vazio não mostra nada |
| `cta`, `place` | a chamada e o lugar |
| `colours` | cores da marca. Não mudam as cores do cartão de exemplo |
| `music` | `false` tira a música de fundo |

Se mudar o `url` ou o `tagline`, rode também `npm run capture` antes: o QR da placa que aparece nos vídeos leva ao endereço (ou mostra o slogan, enquanto não houver endereço).

## Legendas

Ficam em `posts.json`: legenda, hashtags (no máximo 5), texto alternativo e o quadro usado como capa. As legendas vieram do calendário de posts.

## "O cartão do seu café" (um vídeo por café)

Crie o arquivo `empresa/privado/cartoes-dos-cafes.json` (essa pasta **não vai para o repositório**):

```json
[
  {
    "nome": "Example Espresso Bar",
    "premio": "a free coffee",
    "carimbos": 8,
    "corFundo": "#3d261c",
    "corDestaque": "#f2b766",
    "logo": "logo-do-cafe.png"
  }
]
```

- `premio` em inglês. `carimbos` de 3 a 20 (se faltar, 8). `logo` é opcional: um arquivo de imagem na mesma pasta do JSON.
- Rode `npm run cafes`. Para outro arquivo: `npm run cafes -- caminho/lista.json`.
- Sem esse arquivo, saem os dois exemplos de `cafes.exemplo.json`.
- O vídeo é para **mostrar ao próprio dono** (na visita ou por mensagem, se ele pedir). Publicar ou usar o logo dele em outro lugar só com autorização por escrito.

## Vídeos filmados no seu celular

Veja `footage/LEIA-ME.md`: você coloca o vídeo, escreve as legendas num arquivo pequeno e o estúdio põe o título, as legendas, a marca e a tela final.

## Como postar

1. Passe os arquivos para o celular (Google Drive ou e-mail para você).
2. **Reel:** Instagram → **+** → Reel → escolha o `.mp4`. Na capa, escolha a imagem `.capa.jpg`. Cole a legenda.
3. **Carrossel:** Instagram → **+** → Publicação → marque as imagens `01`, `02`, `03`... na ordem. Cole a legenda.
4. Em **Mais opções**, escreva o texto alternativo e, se quiser, agende.
5. Também dá para agendar pelo computador, no Meta Business Suite.

Antes de aprovar, confira: a tela do vídeo é igual à do sistema no ar; números aparecem com o selo "Demo data"; nenhum café, pessoa ou marca real aparece sem autorização.

## Telas do sistema

`npm run capture` sobe o sistema numa porta separada (4137), com dados de mentira numa pasta temporária, fotografa as telas e apaga os dados. Rode de novo quando o sistema mudar de aparência ou de texto, e confira os vídeos: se uma tela mudou muito, o dedo que "toca" nos botões pode precisar de ajuste. O `npm run render` só fotografa sozinho quando ainda não há telas salvas.

Se alguém estiver mexendo no código naquele momento, aponte para uma cópia parada: `STUDIO_APP=/caminho/da/copia npm run capture`.

Em outro computador, se aparecer "Playwright não encontrado": `npm i -D playwright && npx playwright install chromium` dentro de `estudio/`. O Remotion baixa o navegador dele na primeira vez.

## Sons

Todos são **gerados por código** (`scripts/sfx.mjs`): carimbo, moedor, vapor, xícara, colher e a música de fundo. Nenhum som ou música de terceiros. Se preferir uma música da biblioteca do Instagram, desligue a daqui (`music: false`) e escolha no app.

O volume de cada vídeo é ajustado sozinho ao padrão das redes (cerca de -16 LUFS).

## Licença do Remotion

O Remotion é **gratuito** para pessoa física, empresa com fins lucrativos com **até 3 funcionários**, organização sem fins lucrativos e para avaliar a ferramenta, inclusive para uso comercial. Com **4 ou mais funcionários**, é obrigatório comprar a licença de empresa. Confira os termos atuais em <https://www.remotion.dev/docs/license> (a versão 5.0 vai mudar um pouco a licença).
