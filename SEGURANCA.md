# EvoLift | Revisão de segurança

Revisão de 18 de dezembro de 2026 para a publicação `ae4a9b2f` no Cloudflare Workers.

## Correções verificadas

- **Dados entre contas.** A política que autorizava leitura ampla das pontuações foi removida. O ranking por grupo exibe a todos os usuários autenticados o nome, o identificador de atleta, o grupo muscular, a modalidade, o exercício e a carga da melhor série histórica de cada atleta por grupo e modalidade. As consultas de constância semanal e de exercícios em comum seguem disponíveis para clientes compatíveis. Os rankings omitem e-mail, peso corporal, academia e séries detalhadas de outros atletas.
- **Sessão no navegador.** Ao sair ou trocar de conta, outras abas recebem um aviso sem dados pessoais e recarregam a sessão. O app remove formulários fechados e descarta respostas pendentes de gravações de uma conta anterior. O modo de demonstração não aceita uma foto pessoal.
- **Fotos.** O aplicativo recorta a imagem e produz um JPEG de 400 × 400 antes do envio. O banco limita o tamanho a 256 KiB e verifica a estrutura básica do arquivo. Só o titular pode alterar a própria foto. Não há URL pública de foto. As consultas de ranking exigem autenticação e aceitam até 20 atletas por vez.
- **Site.** A política de conteúdo limita os scripts à origem do aplicativo e as conexões à própria origem e ao projeto Supabase. Foram confirmados em produção os cabeçalhos de HTTPS, bloqueio de enquadramento, isolamento entre origens, tipo de conteúdo, referências e permissões do dispositivo.

## Verificações

| Verificação | Resultado |
| --- | --- |
| Permissões no Supabase de produção | Três tabelas do aplicativo com segurança por linha (RLS), sete funções públicas do aplicativo para usuários autenticados e nenhuma liberada para anônimos |
| Security Advisor do Supabase após nova análise | 0 erros, 0 avisos, 0 sugestões |
| Testes locais | 19 testes aprovados e fluxo no Chrome com duas contas temporárias, duas academias e encerramento de sessão em duas abas |
| Arquivos públicos | 250 arquivos conferidos byte a byte com a versão local. A pasta publicada contém a chave publicável do Supabase. Nenhum segredo administrativo foi identificado na verificação dos arquivos. |

## Riscos que permanecem

1. O cadastro permite informar um e-mail sem comprovar a titularidade. Isso permite que alguém se cadastre com o endereço de outra pessoa. Antes de usar o e-mail como identidade verificada, configure [SMTP no Supabase](https://supabase.com/docs/guides/auth/auth-smtp) e ative a confirmação. A recuperação de senha ainda não está disponível na interface.
2. Nome de exibição, foto e resultados são visíveis a outros usuários autenticados nas classificações. A participação na constância de uma semana passada também pode permitir a consulta da foto atual. Remover a foto da conta impede novas consultas dessa imagem pelo aplicativo. As marcas são declaradas pelos próprios atletas.
3. A sessão é armazenada no navegador. Em aparelho compartilhado, encerre a sessão ao terminar. A revogação no servidor depende de conectividade e um token de acesso já emitido pode continuar válido até expirar, conforme o [modelo de sessões do Supabase](https://supabase.com/docs/guides/auth/sessions).
## Atualização da tela de acesso

A versão posterior à revisão removeu a demonstração e passou a exigir uma sessão válida para exibir o painel. O navegador não lê mais os exemplos salvos localmente. O teste de interface cobre o acesso por link direto, o retorno pelo navegador e a saída em duas abas. O novo endereço usa o mesmo banco de dados, mas requer novo login na primeira visita.

A revisão cobriu o código, as configurações, os testes locais de autorização e a publicação. Não houve teste de invasão, simulação de abuso em produção ou análise de carga. Os resultados se referem à versão e à data acima.
