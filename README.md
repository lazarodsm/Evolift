# Liftly

[Abra o aplicativo](https://liftly.lazarodolglas.workers.dev/)

Organize uma semana de treino por academia, acompanhe as séries e compare o progresso com outros atletas.

## Como usar

1. Selecione **Criar conta** ou **Entrar**. A tela de demonstração usa dados fictícios que ficam apenas no navegador. Uma conta nova começa vazia.
2. Adicione uma academia, selecione o dia da semana e escolha os exercícios. Informe as séries, as repetições e a carga em kg. Para um movimento unilateral, registre os valores de um lado.
3. Uma segunda academia pode começar com uma cópia do plano da primeira. As alterações em uma ficha não afetam a outra.
4. Ao abrir o aplicativo em um novo dia, escolha a academia de hoje. Para trocar, use o seletor no topo. O treino em andamento continua associado ao local de origem.
5. Inicie o treino, ajuste os valores reais e marque cada série feita. Ao finalizar, é possível atualizar o plano com a última série concluída de cada exercício.
6. Registre o peso corporal pelo botão **+** do gráfico ou pelo histórico. Uma nova pesagem na mesma data substitui a anterior.

## Como os indicadores são calculados

- **Carga máxima e repetições** usam os maiores valores de cada dia para o exercício e a academia selecionados. As duas medidas podem vir de séries diferentes. O valor em destaque corresponde à última medição no período. A porcentagem compara essa medição com a primeira.
- **Peso corporal** é privado e independe da academia.
- **Frequência** conta os dias distintos com treino em qualquer academia entre segunda e domingo. A meta visual considera a quantidade de dias planejados na academia selecionada.
- **Volume** soma carga × repetições das séries concluídas e considera os dois lados nos movimentos unilaterais. A estimativa de duração antes do treino considera 2,5 minutos por série, arredondando para cinco minutos.
- **Ranking** compara a maior carga histórica declarada em uma série por exercício e a frequência da semana atual. Empates compartilham a posição. As máquinas podem variar entre academias. As marcas são registradas pelos próprios atletas.

## Produção

O Cloudflare Workers serve exclusivamente o conteúdo de [public/](public). A publicação foi feita pelo envio direto desses arquivos. Para publicar alterações, compacte o conteúdo da pasta com o arquivo index.html na raiz do ZIP e use **New deployment** no Worker. Um push ao GitHub por si só não publica uma versão.

A aplicação usa Supabase Auth, PostgreSQL e três funções RPC. A configuração em [config.js](public/config.js) usa a chave publicável. Nunca coloque uma chave secreta ou service_role nesta pasta. Os cabeçalhos em [public/_headers](public/_headers) restringem a conexão à origem do site e ao projeto Supabase.

Para instalar em outro projeto Supabase, execute [scripts/setup.sql](scripts/setup.sql) no SQL Editor, mantenha o esquema liftly_private fora dos esquemas expostos pela Data API, configure o Site URL de Auth com o domínio exato, substitua a URL e a chave publicável e ajuste o domínio em _headers. As tabelas têm políticas por usuário. O ranking usa um identificador de atleta separado do login e devolve apenas nome de exibição e resultados.

O cadastro da versão inicial usa e-mail e senha sem verificação de titularidade. Para verificar e-mails, configure um serviço SMTP no Supabase antes de ativar a confirmação. Não há fluxo de recuperação de senha nesta versão.

## Desenvolvimento local

Com Node.js 24.2 ou superior, execute na raiz do projeto.

```sh
node server.mjs
```

Abra [http://127.0.0.1:4173](http://127.0.0.1:4173). Em localhost e loopback, o servidor usa SQLite em data/app.sqlite. Nenhuma conta local é copiada para o Supabase. O servidor de desenvolvimento também aceita as variáveis PORT e DB_PATH.

```sh
node --test
```

Os testes de servidor e estatísticas usam recursos nativos do Node. O teste adicional `node scripts/fluxo.cjs` precisa de Playwright e Chrome. A variável CHROME_PATH permite indicar o executável. O script usa duas contas e um banco temporário em memória.

## Créditos

- As 219 animações estão documentadas em [CREDITOS-EXERCICIOS.md](CREDITOS-EXERCICIOS.md). O catálogo e os GIFs são distribuídos sob CC BY-SA 4.0. Os movimentos ilustrados por posições não indicam velocidade de execução.
- [Foto de treino de sports brand](https://unsplash.com/photos/man-lifting-dumbbell-LHAQQ9zCCso) e [retrato ilustrativo do perfil](https://images.unsplash.com/photo-1500648767791-00dcc994a43e) sob a [licença Unsplash](https://unsplash.com/license).
- [Fonte Inter](public/assets/Inter-LICENSE.txt) e [ícones Lucide](public/assets/lucide-LICENSE.txt).
