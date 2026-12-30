# Cartão fidelidade digital (versão demo)

Cartão de carimbos para cafés, sem app e sem papel. Cada café tem a sua página, com logo e cores próprias.

1. O cliente escaneia o QR do balcão e recebe o cartão no navegador do celular.
2. A equipe escaneia o cartão com o celular da loja e carimba.
3. O cartão do cliente se atualiza sozinho em poucos segundos.

A interface é em inglês, para o público australiano.

| Quem | Endereço |
|---|---|
| Você (cadastra os cafés) | `/admin` |
| Cliente | `/c/nome-do-cafe` |
| Equipe do café | `/s/nome-do-cafe` (PIN) |
| Dono do café (serviço opcional) | `/o/nome-do-cafe` (outro PIN) |

## Prêmios

- **Prêmio do cartão:** de 3 a 20 carimbos. Cartão cheio, a equipe resgata e ele recomeça.
- **Prêmios maiores (até 3, opcionais):** "a cada 50 carimbos, um café da manhã". Contam todos os carimbos que o cliente já teve, então se repetem, e resgatar não gasta carimbos. Um prêmio criado depois só vale para os próximos carimbos.

Exemplo: cartão de 5 com café grátis e prêmio maior a cada 50. Em 50 cafés pagos, o cliente ganha 10 cafés e 1 café da manhã.

## Serviço opcional: conhecer os clientes

Ligado café por café, no cadastro.

- O cliente **escolhe** se informa nome e e-mail (o e-mail é opcional) e pode apagar quando quiser.
- O dono vê, por ano: cartões usados e não usados, prêmios dados, quem voltou e a lista de quem informou o nome.
- A equipe não vê nome nem e-mail, e eles não aparecem no cartão.
- Desligar o serviço fecha a página do dono. O que já foi informado continua guardado até o cliente apagar.
- O app **não envia e-mails**. Para mandar ofertas seria preciso um consentimento separado e opção de descadastro (Spam Act).
- Antes de usar com clientes de verdade, publique uma política de privacidade.

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org) 22.13 ou mais novo.

```bash
npm install
cp .env.example .env     # defina ADMIN_PASSWORD no arquivo .env
npm start
```

Abra <http://localhost:3000/admin>. Se `ADMIN_PASSWORD` ficar vazio, uma senha temporária aparece no terminal.

A câmera só funciona em `localhost` ou em endereço com **HTTPS**. Para testar em celulares, o sistema precisa estar no ar.

## Colocar no ar

Precisa de uma hospedagem que rode Node.js, com HTTPS e **disco persistente**. O banco é um arquivo dentro de `DATA_DIR`: sem disco persistente, os cafés e cartões somem a cada atualização.

| Variável | Valor |
|---|---|
| `BRAND_NAME` | nome do serviço no site (provisório: `Stamp Card`) |
| `CONTACT_URL` | destino do botão "Get it for your café", como `mailto:…` ou `tel:…`. Sem ele, o botão não aparece |
| `NODE_ENV` | `production` |
| `ADMIN_PASSWORD` | senha forte |
| `SESSION_SECRET` | texto aleatório longo (ver `.env.example`) |
| `BASE_URL` | endereço público, por exemplo `https://cartao.seudominio.com.au` |
| `TRUST_PROXY` | `1`, se a hospedagem colocar um proxy na frente (o usual) |
| `DATA_DIR` | pasta no disco persistente |

- Escolha o domínio definitivo **antes de imprimir placas**: o QR guarda o endereço.
- Rode uma única instância.
- Para backup, pare o servidor e copie a pasta de dados inteira.

## Visual

Visual de startup: laranja e preto, fonte Schibsted Grotesk (licença OFL, servida pelo próprio site), botões arredondados. A página inicial tem um cartão que o dono do café pode testar no próprio celular. No cadastro há seis combinações de cores prontas e a opção de usar as cores do café.

### O copo 3D

No cartão do cliente e na página inicial há um copo de café em 3D (three.js):

- cada carimbo joga um grão no copo e o café sobe;
- cartão cheio: espuma com desenho de coração, confete e "Reward unlocked!";
- dá para girar o copo com o dedo e tocar para ele pular;
- o logo do café aparece no copo.

As telas da equipe e do dono não têm 3D, para continuarem rápidas.

O arquivo do 3D (cerca de 140 KB compactado) é montado quando o servidor liga e carrega depois que o cartão e o QR já apareceram. Celular sem 3D mostra um copo desenhado, e quem pede menos movimento no aparelho não vê as animações.

## Ainda não tem

- **Apple Wallet e Google Wallet.** Dependem de uma conta Apple Developer e de uma conta de emissor do Google Wallet.
- **Recuperação de cartão.** Quem troca de celular, apaga os cookies ou usa aba anônima começa um cartão novo.
- Backup automático, cobrança, exclusão de café e página de política de privacidade.

## Dados guardados

Por cartão: um código aleatório, o número de carimbos e as datas. Nome e e-mail só existem se o café tiver o serviço opcional **e** o cliente decidir informar. Nunca pede telefone.

Quem hospeda o sistema (você) tem acesso ao banco de dados, inclusive a esses nomes e e-mails.

## Testes

```bash
npm test
```
