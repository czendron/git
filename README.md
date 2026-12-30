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

A home tem um cartão que o dono do café pode testar no próprio celular. No cadastro há seis combinações de cores prontas e a opção de usar as cores do café. As fontes (Gabarito, Hanken Grotesk e Courier Prime, licença OFL) são servidas pelo próprio site.

## Ainda não tem

- **Apple Wallet e Google Wallet.** Dependem de uma conta Apple Developer e de uma conta de emissor do Google Wallet.
- **Recuperação de cartão.** Quem troca de celular, apaga os cookies ou usa aba anônima começa um cartão novo.
- Página separada para o dono (os números aparecem na tela da equipe).
- Backup automático, cobrança, exclusão de café e página de política de privacidade.

## Dados guardados

Por cartão: um código aleatório, o número de carimbos e as datas. Não pede nome, e-mail nem telefone.

## Testes

```bash
npm test
```
