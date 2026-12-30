# Cartão fidelidade digital

Cartão de carimbos para cafés, sem app e sem papel, com a área de vendas do negócio junto. Cada café tem a sua página, com logo e cores próprias.

1. O cliente escaneia o QR do balcão e recebe o cartão no navegador do celular.
2. A equipe escaneia o cartão com o celular da loja e carimba. A câmera já reabre para o próximo cliente.
3. O cartão do cliente se atualiza sozinho em poucos segundos.

O que o cliente e o café veem é em inglês australiano. A área do dono do negócio (`/admin`) é em português.

| Quem | Endereço |
|---|---|
| Você (vendas, cafés, dinheiro, cópias) | `/admin` |
| Cliente | `/c/nome-do-cafe` |
| Equipe do café | `/s/nome-do-cafe` (PIN de 6 a 8 números) |
| Dono do café (serviço opcional) | `/o/nome-do-cafe` (outro PIN) |
| Café interessado | `/join` |
| Privacidade | `/privacy` |

## O que a área `/admin` faz

- **Início:** o que fazer hoje (retornos, pedidos do site, testes acabando, pagamentos vencidos, dados que a página de privacidade manda apagar), receita e uso da semana.
- **Vendas:** lista de cafés com situação, próximo passo e anotações; importa e exporta planilha CSV; prévia do cartão com o nome do café, com link para o dono testar; mensagens prontas (nada é enviado sozinho); cobrança, pagamento e recibo.
- **Modo visita** (dentro de Vendas): cafés que faltam visitar, por bairro e na ordem da rua, com rota a pé no mapa; o resultado da conversa é anotado na hora, com um toque.
- **Cafés:** cria o cartão, a placa de balcão e os acessos; mostra mês a mês e os dias mais movimentados; resumo pronto para mandar ao dono; apaga um cartão ou o café inteiro.
- **Posts:** fila de conteúdo. Importa o calendário, guarda o vídeo ou as imagens, avisa o que falta, aprova, copia a legenda e abre o compartilhamento do celular para o Instagram. Monta as imagens de carrossel, story e foto no próprio celular, a partir do texto. Nada é publicado sozinho. O folheto para imprimir fica aqui também.
- **Sistema:** o que falta configurar, baixar e restaurar cópia de segurança (inclusive as que ficam no servidor).

Pedidos feitos pelo site em `/join` entram direto na lista de vendas. Para um café que já está na lista, o pedido vira só uma anotação: ninguém de fora muda a situação de um café.

## Prêmios

- **Prêmio do cartão:** de 3 a 20 carimbos. Cartão cheio, a equipe resgata e ele recomeça.
- **Carimbos de boas-vindas (0 a 3):** o cartão novo já começa com eles. O café pode escolher que o cartão recomece com eles depois de cada prêmio. Eles não contam para os prêmios maiores.
- **Recado no cartão** e **link de avaliação no Google** (opcionais, por café). Sem prêmio em troca de avaliação.
- **Aviso de carimbo repetido:** se o cartão foi carimbado há menos de 10 minutos, a equipe vê um alerta amarelo.
- **Prêmios maiores (até 3, opcionais):** "a cada 50 carimbos, um café da manhã". Contam todos os carimbos que o cliente já teve, então se repetem, e resgatar não gasta carimbos. Um prêmio criado depois só vale para os próximos carimbos.
- **Mudança de regra:** se o café trocar o prêmio ou aumentar os carimbos, quem já está com o cartão cheio fica com o prêmio antigo guardado.

## Serviço opcional: conhecer os clientes

Ligado café por café.

- O cliente **escolhe** se informa nome e e-mail (o e-mail é opcional) e pode apagar quando quiser.
- O dono vê, por ano: cartões usados e não usados, prêmios, quem voltou, mês a mês e a lista de quem informou o nome.
- A equipe não vê nome nem e-mail, e eles não aparecem no cartão.
- O app **não envia e-mails**. Para mandar ofertas seria preciso um consentimento separado e opção de descadastro (Spam Act).

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org) 22.13 ou mais novo.

```bash
npm install
cp .env.example .env     # defina ADMIN_PASSWORD no arquivo .env
npm start
```

Abra <http://localhost:3000/admin>. Se `ADMIN_PASSWORD` ficar vazio, uma senha temporária aparece no terminal. A câmera só funciona em `localhost` ou em endereço com **HTTPS**.

## Colocar no ar (Render)

O arquivo `render.yaml` já descreve tudo: servidor em Singapura, disco para o banco e verificação de saúde.

1. Crie a conta em <https://render.com> e escolha **New → Blueprint**, apontando para este repositório.
2. Ele pede só a `ADMIN_PASSWORD` (12 caracteres ou mais). O resto se preenche depois em **Environment**.
3. Quando terminar, abra o endereço `…onrender.com/admin` e confira a aba **Sistema**.
4. Com o domínio comprado, adicione-o no Render e preencha `BASE_URL` com `https://seu-dominio`.

Escolha o domínio definitivo **antes de imprimir placas**: o QR guarda o endereço.

O disco exige o plano pago (Starter). Em outra hospedagem: Node 22, HTTPS, uma única instância e uma pasta persistente em `DATA_DIR`.

## Configuração

| Variável | Para quê |
|---|---|
| `NODE_ENV=production` | exige senha forte, segredo e endereço https |
| `ADMIN_PASSWORD` | senha do `/admin` |
| `SESSION_SECRET` | texto aleatório longo que assina logins e links |
| `BASE_URL` | endereço público (no Render, o `onrender.com` vale enquanto não houver domínio) |
| `TRUST_PROXY=1` | quantos proxies há na frente (o usual é 1; confira o endereço mostrado em **Sistema**) |
| `MEDIA_LIMIT_MB` | espaço para vídeos e imagens dos posts (padrão 500) |
| `DATA_DIR` | pasta do banco e das cópias |
| `BRAND_NAME` | nome do serviço (provisório: `Stamp Card`) |
| `SENDER_NAME` | assina as mensagens prontas |
| `BUSINESS_NAME`, `ABN`, `PRIVACY_EMAIL`, `DATA_LOCATION` | privacidade, cobrança e recibo |
| `PAYMENT_DETAILS` | como o café paga |
| `PRICE_LINE` | frase de preço no folheto |
| `CONTACT_URL` | manda o botão do site para outro lugar (`mailto:`, `tel:`, `https:`) |
| `ENQUIRIES=off` | esconde o formulário do site |
| `INDEXABLE=1` | deixa o Google mostrar a página inicial |

## Cópias de segurança

O sistema faz uma cópia por dia (guarda 14) no próprio disco. Os vídeos e imagens dos posts não entram na cópia: guarde os originais. Uma cópia no mesmo disco não protege contra perder a hospedagem: baixe uma por semana em **Sistema → Baixar cópia** e guarde fora. Para voltar atrás: **Sistema → Cópias no servidor** (um dia, ou o que havia antes da última restauração) ou **Restaurar de um arquivo**.

A cópia tem dados de clientes. Não a coloque no git nem em pasta compartilhada.

## Visual

Laranja e preto, fonte Schibsted Grotesk (licença OFL, servida pelo próprio site), botões arredondados. A página inicial tem um cartão para testar.

## Vídeos e carrosséis

A pasta `estudio/` monta Reels e carrosséis com as telas reais do sistema, e um vídeo curto com "o cartão do seu café" para mostrar na visita. Ela é separada: o sistema no ar não precisa dela. Ver `estudio/README.md`.

## Ainda não tem

- **Apple Wallet e Google Wallet.** Dependem de uma conta Apple Developer e de uma conta de emissor do Google Wallet.
- **Recuperação automática de cartão.** O cliente pode salvar o link do cartão; sem isso, quem troca de celular ou apaga os cookies começa um novo.
- **Cobrança automática.** Pagamentos são registrados à mão.
- **Envio de mensagens e publicação automática.** O sistema só prepara o texto e o arquivo.

## Dados guardados

Por cartão: um código aleatório, o número de carimbos e as datas. Nome e e-mail só existem se o café tiver o serviço opcional **e** o cliente decidir informar; o cliente nunca precisa dar telefone. Da área de vendas: os dados dos cafés, anotações e pagamentos.

Quem hospeda o sistema (você) tem acesso a tudo isso.

## Testes

```bash
npm test
```
