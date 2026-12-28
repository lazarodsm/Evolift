# EvoLift

[Usar o EvoLift](https://evolift.pages.dev/) · [Rodar no computador](#rodar-no-computador) · [Guia do aplicativo](docs/guia.md)

Comecei o EvoLift por causa de uma dúvida que eu tinha na academia. Qual era a carga que eu usava **naquela máquina**? O exercício podia ser o mesmo, mas o peso mudava de uma academia para outra. Por isso cada lugar tem sua própria ficha e seu próprio histórico.

[![EvoLift no celular. Progresso no supino, treino em andamento com cronômetro e ranking de peito.](docs/telas.png)](docs/telas.png)

*Capturas da versão local com dados fictícios. O site pede uma conta para registrar os treinos.*

## Durante o treino

Na primeira vez que abro o app no dia, escolho a academia. A ficha já traz os exercícios, as cargas e as repetições que defini para aquele dia da semana. Posso ajustar cada série enquanto treino.

Se faço duas séries de aquecimento e duas de trabalho, uso o cronômetro nas quatro e marco só as duas últimas. O exercício fica concluído quando marco a última série de trabalho. Dá para desfazer a marcação.

## Rodar no computador

Com **Node.js 24.2 ou superior**, execute os comandos na raiz do repositório. O servidor local usa o SQLite que acompanha o Node.

```sh
node --test
node server.mjs
```

Abra [127.0.0.1:4173](http://127.0.0.1:4173), crie uma conta local e cadastre uma academia. Para reproduzir o caso que motivou o projeto, copie a ficha para uma segunda academia e troque a carga do supino. Quando voltar à primeira, a carga original continua lá.

O servidor grava os dados em `data/app.sqlite`. Você pode testar tudo isso sem configurar o Supabase.

## Onde estão as regras

- [Cronômetro](public/rest.js) e [registro das séries](public/training.js) têm estados independentes. O descanso pode começar antes do primeiro exercício.
- [Estatísticas](public/stats.js) contam um dia de treino por data, mesmo com duas sessões. No cálculo de volume, uma série unilateral considera os dois lados.
- [Ranking no PostgreSQL](scripts/muscle-rankings.sql) seleciona a maior carga de cada atleta por grupo muscular e modalidade. Uma remada de 50 kg por lado e uma de 50 kg no total aparecem em classificações separadas.
- [Catálogo](public/catalog.json) mantém o identificador do exercício quando o nome muda. Assim, corrigir um nome preserva o vínculo com os treinos já salvos.

A interface usa JavaScript, HTML e CSS. Em produção, o Cloudflare Pages serve os arquivos estáticos e o Supabase cuida da autenticação e do PostgreSQL. Para configurar uma instância própria, veja o [guia de publicação](docs/guia.md#produção) e as [notas de segurança](SEGURANCA.md).

## Créditos

As 228 animações e o catálogo são distribuídos sob CC BY-SA 4.0. Consulte as [fontes e atribuições dos exercícios](CREDITOS-EXERCICIOS.md) e os [créditos de fotos, fontes e ícones](docs/guia.md#créditos).
