# Serviço central de IA da AppRocha

Um só serviço para todos os módulos (rótulos agora; faturas, análise de documentos, assistente agronómico, meteorologia,
fertilização, produção, finanças e registo de operações depois). Hoje só existe o necessário para o leitor de rótulos.

**Peças**
- `js/ia.js` (cliente): `TAREFAS` (nome → tipo visão/texto/voz, o que se envia, alternativa local), `executar(tarefa, entrada)`,
  `registarLocal`, `consumo`, `proposta`. Desligada por omissão (`localStorage.ia_ativa`). Se estiver desligada, sem rede, sem sessão
  ou sem quota, devolve a alternativa local (Tesseract no caso dos rótulos).
- `worker/ia.mjs` (servidor, **não publicado**; exemplo de configuração em `worker/wrangler.exemplo.jsonc`): rotas `POST /api/ia/<tarefa>`
  e `GET /api/ia/uso`. O servidor escolhe o modelo por tarefa (`TAREFAS`); o cliente não o pode impor.
- `sw.js` nunca guarda `/api/*` em cache.

**Regras**
1. Autenticação: JWT do Supabase validado por JWKS (`/auth/v1/.well-known/jwks.json`: ES256/RS256, `iss`, `aud`, `exp`) ou, para projetos sem
   chaves assimétricas, pelo servidor Auth (`IA_AUTH=servidor`). O segredo de assinatura nunca é partilhado. Só os utilizadores em `IA_UTILIZADORES`.
2. Sem chaves: o modelo corre pelo binding `env.AI` (conta do Worker). Nada de segredos no navegador, no repositório ou no chat.
3. Consumo central: reserva-se o custo da tarefa antes da chamada, acerta-se com o consumo real, e para-se em `IA_NEURONS_DIA` (por omissão 7000,
   30 % abaixo dos 10 000 gratuitos). No plano gratuito não há cobrança por excesso; confirme no painel que a conta não tem plano pago.
4. A IA nunca acede à base de dados: recebe só o que a app lhe envia e devolve só dados. Perguntas ao assistente usarão ferramentas **só de leitura**
   definidas e executadas pela app. Escritas são `proposta(...)`: a app mostra o resumo e só grava após confirmação do utilizador.
5. Nada é guardado no serviço (nem imagens, nem textos, nem registos com conteúdo). A imagem é reduzida e reencodada (sem metadados) no aparelho.
6. O resultado da IA é sempre «a confirmar»; só passa a certo se a leitura local coincidir.

**Para acrescentar uma tarefa**: entrada em `TAREFAS` (cliente e servidor: tipo, modelo, custo reservado, limite de tamanho, montagem do pedido),
alternativa local com `registarLocal`, e teste em `testes/ia.mjs`.

**Por decidir antes de publicar** (escrita em produção, é do dono): ligar o Worker ao site ou publicá-lo à parte; criar a KV `USO`; preencher `IA_UTILIZADORES`;
esquema do modelo já confirmado (confirmado pelo dono: task query, image Data URI base64, question, reasoning false, max_tokens 1024; resposta em result.answer).
