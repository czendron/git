# Seus vídeos

Coloque aqui o vídeo que você filmou no celular e um arquivo `.json` com o **mesmo nome**.

1. Copie `exemplo.json` para, por exemplo, `placa.json`.
2. Ponha o vídeo ao lado, por exemplo `placa.mp4`, e escreva esse nome em `"video"`.
3. Escreva as legendas em inglês australiano. `from` e `to` são segundos do vídeo.
   Palavras entre `*asteriscos*` saem em laranja. `title` é a frase grande dos primeiros segundos (pode ficar vazia).
4. Na pasta `estudio/`, rode `npm run render -- footage`. O resultado sai em `out/footage/`.

Filme em pé (9:16), com luz de janela e o celular apoiado. Sem rosto, marca ou nome de outras pessoas sem permissão.
Se o vídeo do iPhone der erro, exporte como MP4 (H.264) e tente de novo.

Os vídeos desta pasta **não vão para o repositório** (estão no `.gitignore`).
