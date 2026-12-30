# A empresa

Você é o CEO e decide. Cada área tem um responsável: um agente do Claude Code, com a ficha em `.claude/agents/`.

| Área | Agente | Cuida de | Documentos (em `empresa/privado/`) |
|---|---|---|---|
| Produto | `produto-dev` | o sistema, novas funções, colocar no ar | `produto/` |
| Vendas | `vendas` | cafés, visitas, acompanhamento | `vendas/` |
| Financeiro e jurídico | `financeiro-juridico` | preço, custos, registro, privacidade | `financeiro/` |
| Sucesso do cliente | `sucesso-cliente` | instalação, treino, resumo para o dono | `sucesso-cliente/` |
| Marketing | `marketing-anuncios` | nome, textos, folheto, anúncios | `marketing/` |
| Redes sociais | `redes-sociais` | perfil e posts | `redes-sociais/` |

## Como usar

Peça em português normal, por exemplo "vendas, prepara o roteiro". Os agentes não trabalham sozinhos: cada um entra quando você pede.

## Rotina

- Uma vez por semana: peça "atualiza o painel" (o que cada área fez, o que falta, o que depende de você).
- Depois de cada visita a um café: conte o que ouviu.
- Antes de enviar, publicar ou gastar: você aprova.

## Situação

- [x] Sistema feito e testado no computador.
- [x] Material inicial de cada área (privado, fora do git).
- [ ] Colocar o sistema no ar.
- [ ] Testar num iPhone e num Android de verdade.
- [ ] Escolher o nome da marca.
- [ ] Publicar a política de privacidade.
- [ ] Primeiro café usando.

## Documentos privados

`empresa/privado/` não vai para o git, porque o repositório é público. A sessão na nuvem é temporária: guarde o `.zip` que receber e anexe numa conversa nova.
