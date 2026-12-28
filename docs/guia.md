# Guia do EvoLift

[Abra o aplicativo](https://evolift.pages.dev/)

Organize uma semana de treino por academia, acompanhe as séries e compare o progresso com outros atletas.

## Como usar

1. Selecione **Criar conta** ou **Entrar**. Uma conta nova começa vazia. Quem já tem uma sessão válida vai direto para o aplicativo. Ao sair, o navegador volta à tela de acesso.
2. Adicione uma academia, selecione o dia da semana e escolha os exercícios. Informe de 1 a 30 **séries de trabalho** por exercício, as repetições e a carga em kg. Em movimentos unilaterais, registre a carga e as repetições por lado. Em bilaterais, informe a carga total.
3. Uma segunda academia pode começar com uma cópia do plano da primeira. As alterações em uma ficha não afetam a outra.
4. Ao abrir o aplicativo em um novo dia, escolha a academia de hoje. Para trocar, use o seletor no topo. O treino em andamento continua associado ao local de origem.
5. Durante o aquecimento e nos intervalos, use **Descanso** para iniciar, pausar, retomar ou zerar o cronômetro. Ele mantém o tempo no mesmo navegador e funciona independentemente das marcações e do relógio de duração total.
6. Ajuste as séries, a carga e as repetições durante o treino. Marque cada série de trabalho feita. A última marcação conclui o exercício. Desmarcar uma série reabre o exercício. Com dois aquecimentos e duas séries de trabalho, por exemplo, marque apenas as duas de trabalho.
7. Toque em **Finalizar** para salvar as séries marcadas, mesmo se o treino ficar incompleto. Você pode atualizar a ficha do dia e da academia com o número de séries definido e os valores da última série concluída de cada exercício.
8. Registre o peso corporal pelo botão **+** do gráfico ou pelo histórico. Uma nova pesagem na mesma data substitui a anterior.

O tema acompanha o sistema até você escolher o modo claro ou escuro no topo da tela. A preferência fica no navegador. Com uma conta conectada, abra **Minha conta** para trocar, recortar ou remover a foto de perfil. O app envia o recorte em JPEG de 400 × 400 pixels. Sem foto, os rankings exibem as iniciais.

Na biblioteca e em **Adicionar exercício**, a busca aceita apelidos e abreviações como “T bar”, “puxada frontal triang”, “rosca 45” e “fechamento de pernas”. Escolher **Leg press 45° unilateral** ativa a opção por lado na ficha. A modalidade e o histórico usam o mesmo identificador do leg press 45° já cadastrado.

## Como os indicadores são calculados

- **Carga máxima e repetições** usam os maiores valores de cada dia para o exercício, a modalidade e a academia selecionados. As duas medidas podem vir de séries diferentes. O valor em destaque corresponde à última medição no período. A porcentagem compara essa medição com a primeira.
- **Peso corporal** é privado e independe da academia.
- **Frequência** conta os dias distintos com treino em qualquer academia entre segunda e domingo. A meta visual considera a quantidade de dias planejados na academia selecionada.
- **Volume** soma carga × repetições das séries concluídas e considera os dois lados nos movimentos unilaterais. A estimativa de duração antes do treino considera 2,5 minutos por série, arredondando para cinco minutos.

## Rankings

- **Maior carga** reúne todos os atletas que registraram uma série concluída no grupo muscular escolhido, independentemente das fichas atuais ou das academias. Cada atleta aparece uma vez por grupo e modalidade, com sua maior carga histórica e o exercício correspondente. Em **Pernas**, por exemplo, 500 kg no agachamento ficam à frente de 400 kg no leg press. As classificações bilateral (total) e unilateral (por lado) são separadas. Ao excluir um treino, o ranking volta a usar a maior marca restante.
- **Constância semanal** reúne todos os atletas que concluíram treinos na semana. Cada dia vale um ponto, mesmo com mais de um treino.

Empates compartilham a posição. As marcas são declaradas pelos atletas e as máquinas podem variar entre academias. Outros usuários autenticados podem ver nome, foto e resultados nos rankings. E-mail, peso corporal e o histórico detalhado ficam privados.

## Produção

Consulte também a [revisão de segurança e os riscos conhecidos](../SEGURANCA.md).

### Supabase

A aplicação usa Supabase Auth e funções RPC do PostgreSQL. Mantenha o esquema `liftly_private` fora dos esquemas expostos pela Data API. As tabelas usam políticas de segurança por linha (RLS). O identificador de atleta é separado do identificador de login.

**Instalação nova.** No SQL Editor do projeto, execute os quatro arquivos nesta ordem.

1. [scripts/setup.sql](../scripts/setup.sql) cria a estrutura de contas, fichas e históricos.
2. [scripts/avatar.sql](../scripts/avatar.sql) adiciona as fotos de perfil.
3. [scripts/shared-rankings.sql](../scripts/shared-rankings.sql) configura a visibilidade das fotos e os rankings e revoga o acesso à função antiga de classificação.
4. [scripts/muscle-rankings.sql](../scripts/muscle-rankings.sql) calcula os recordes por grupo muscular. Ao alterar o catálogo, atualize o mapa entre as tags `$catalog$` e execute os testes antes de aplicar o SQL.

**Atualização da versão com rankings por exercícios em comum.** Execute apenas o passo 4 antes de publicar a interface.

Configure a **Site URL** de Auth com a origem exata do site. Em [public/config.js](../public/config.js), defina a URL do projeto e a chave publicável. Ajuste o domínio do Supabase em [public/_headers](../public/_headers). Mantenha chaves secretas e `service_role` fora de `public/`.

O cadastro atual aceita e-mail e senha sem comprovação de titularidade do endereço. Para verificar e-mails, configure um serviço SMTP no Supabase antes de ativar a confirmação. O app ainda não oferece recuperação de senha.

### Cloudflare Pages

Compacte apenas o conteúdo de [public/](../public), com `index.html` e `_headers` na raiz do ZIP. Publique o pacote como implantação de produção no projeto Pages `evolift`. O envio ao GitHub não publica automaticamente o site.

O acesso público é exclusivo de [evolift.pages.dev](https://evolift.pages.dev/). Use essa mesma origem na configuração **Site URL** do Supabase Auth.

## Desenvolvimento local

Com Node.js 24.2 ou superior, execute na raiz do projeto.

```sh
node server.mjs
```

Abra [http://127.0.0.1:4173](http://127.0.0.1:4173). Em localhost e loopback, o servidor usa SQLite em data/app.sqlite. Nenhuma conta local é copiada para o Supabase. O servidor de desenvolvimento também aceita as variáveis PORT e DB_PATH.

```sh
node --test
```

Os testes de servidor, estatísticas e cronômetro usam recursos nativos do Node. O teste adicional `node scripts/fluxo.cjs` precisa de Playwright e Chrome. A variável CHROME_PATH permite indicar o executável. O script usa duas contas e um banco temporário em memória.

## Créditos

- As 228 animações estão documentadas em [CREDITOS-EXERCICIOS.md](../CREDITOS-EXERCICIOS.md). O catálogo e os GIFs são distribuídos sob CC BY-SA 4.0. Os movimentos ilustrados por posições não indicam velocidade de execução.
- [Foto dos halteres de Eduardo Cano Photo Co.](https://unsplash.com/photos/black-dumbbells-on-black-metal-rack-7ltjONcH_mI) e [retrato usado nos testes](https://images.unsplash.com/photo-1500648767791-00dcc994a43e) sob a [licença Unsplash](https://unsplash.com/license).
- [Fonte Inter](../public/assets/Inter-LICENSE.txt) e [ícones Lucide](../public/assets/lucide-LICENSE.txt).
