# A empresa

Você é o CEO e decide. Cada área tem um responsável: um agente do Claude Code, com a ficha em `.claude/agents/`.

| Área | Agente | Cuida de | Documentos (em `empresa/privado/`) |
|---|---|---|---|
| Produto | `produto-dev` | o sistema, novas funções, colocar no ar | `produto/` |
| Vendas | `vendas` | cafés, visitas, acompanhamento | `vendas/` |
| Financeiro e jurídico | `financeiro-juridico` | preço, custos, registro, privacidade | `financeiro/` |
| Sucesso do cliente | `sucesso-cliente` | instalação, treino, resumo para o dono | `sucesso-cliente/` |
| Marketing | `marketing-anuncios` | nome, textos, folheto, anúncios | `marketing/` |
| Redes sociais | `redes-sociais` | perfil, posts e vídeos (`estudio/`) | `redes-sociais/` |
| Revisão | `revisor` | confere antes de publicar, enviar ou imprimir | (não grava) |

## Onde o negócio roda

A área do dono, em `/admin`, junta vendas, cafés, dinheiro, material e cópias de segurança. Os dados de vendas ficam no banco do sistema, fora do git.

## Como usar

Peça em português normal, por exemplo "vendas, prepara o roteiro". Os agentes não trabalham sozinhos: cada um entra quando você pede.

## Rotina

- Todo dia: abra o `/admin` e faça o que aparece em "Para fazer".
- Depois de cada visita: anote na ficha do café, na hora, pelo celular.
- Uma vez por semana: baixe uma cópia de segurança e peça "atualiza o painel".
- Antes de enviar, publicar ou gastar: você aprova.

## Situação

- [x] Sistema feito e testado no computador.
- [x] Área de vendas, cobrança e cópias de segurança dentro do sistema.
- [x] Material inicial de cada área (privado, fora do git).
- [ ] Colocar o sistema no ar (`render.yaml` pronto).
- [ ] Testar num iPhone e num Android de verdade.
- [ ] Escolher o nome da marca.
- [ ] Publicar a política de privacidade (a página `/privacy` está pronta).
- [ ] Primeiro café usando.

## Documentos privados

`empresa/privado/` não vai para o git, porque o repositório é público. A sessão na nuvem é temporária: guarde o `.zip` que receber e anexe numa conversa nova.
