# Catálogo de exercícios

O catálogo em português e os GIFs em `public/exercises/` são disponibilizados sob a licença [CC BY-SA 4.0 Internacional](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br). Preserve os créditos, a indicação de alterações e a licença ao redistribuí-los. O aplicativo apresenta os créditos em [Créditos dos exercícios](public/exercises/creditos.html).

## EvoLift

As nove animações com `source` igual a `EvoLift` são ilustrações vetoriais originais de 24 quadros. Para recriá-las, execute `node scripts/movimentos.cjs` com `@napi-rs/canvas` 0.1.100 e `sharp` 0.35.6. Foram usadas como referências de movimento a [elevação lateral no Smith](https://www.youtube.com/watch?v=VvEWTvXpYbk), o [tríceps com barra de costas para a polia](https://www.instagram.com/reel/DYFx0h5JIuv/) e a [extensão de tríceps na polia](https://fisiculturismo.com.br/ferramentas/exercicios/triceps-frances-na-polia-com-barra-overhead-cable-triceps-extension/).

## Everkinetic

Os 214 GIFs de musculação foram montados a partir das ilustrações de posições do projeto [Everkinetic](https://github.com/everkinetic/data), de Greg Priday e colaboradores, com [licença CC BY-SA 4.0](https://github.com/everkinetic/data/blob/446bb9a3d0c3beb6b84f7c9d77dfc8af707a2ab6/LICENSE.md). Foram selecionados, traduzidos e organizados exercícios, equipamentos e grupos musculares. Os GIFs alternam as posições ilustradas em quadros de 360 × 360 pixels. Um exercício com três posições usa três quadros. Essas imagens ilustram posições de referência e não representam a velocidade das repetições.

Em [catalog.json](public/catalog.json), o campo `source` numérico identifica o conjunto de imagens na [versão utilizada](https://github.com/everkinetic/data/tree/446bb9a3d0c3beb6b84f7c9d77dfc8af707a2ab6). As imagens vêm de `dist/png/` e, quando disponíveis apenas como exportações, de `src/images-ai/`. A classificação em português segue o movimento ilustrado. Por exemplo, a imagem 0098 mostra uma puxada alta com pegada aberta.

## Wikimedia Commons

Os cinco GIFs de cardio de [Wensceslao](https://commons.wikimedia.org/wiki/User:Wensceslao) são cópias locais inalteradas de arquivos da [coleção Fitness animations](https://commons.wikimedia.org/wiki/Category:Fitness_animations), sob [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br). O campo `source` de cada um contém o nome original do arquivo.

| Arquivo local | Arquivo de origem |
| --- | --- |
| `corrida-estacionaria.gif` | [Highknees wbs.gif](https://commons.wikimedia.org/wiki/File:Highknees_wbs.gif) |
| `polichinelo.gif` | [Jumpingjacks wbs.gif](https://commons.wikimedia.org/wiki/File:Jumpingjacks_wbs.gif) |
| `pular-corda.gif` | [Jumpingrope wbs.gif](https://commons.wikimedia.org/wiki/File:Jumpingrope_wbs.gif) |
| `polichinelo-alternado.gif` | [Skierjacks wbs.gif](https://commons.wikimedia.org/wiki/File:Skierjacks_wbs.gif) |
| `toque-calcanhares.gif` | [Touchankles wbs.gif](https://commons.wikimedia.org/wiki/File:Touchankles_wbs.gif) |

## Manutenção opcional

Os GIFs já estão incluídos no aplicativo. O utilitário de manutenção usa Node.js, `sharp` 0.35.6 e `jszip` 3.10.1. Execute `node scripts/catalog.cjs` para checar os arquivos, a animação e os identificadores.

Para reconstruir somente os GIFs do Everkinetic, use `node scripts/catalog.cjs caminho/para/arquivo.zip` com o [ZIP do Everkinetic](https://codeload.github.com/everkinetic/data/zip/446bb9a3d0c3beb6b84f7c9d77dfc8af707a2ab6).
