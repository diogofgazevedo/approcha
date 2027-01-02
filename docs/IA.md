# Serviço central de IA da AppRocha

Um só serviço para todos os módulos (rótulos agora; faturas, análise de documentos, assistente agronómico, meteorologia,
fertilização, produção, finanças e registo de operações depois). Hoje só existe o necessário para o leitor de rótulos.

**Peças**
- `js/ia.js` (cliente): `TAREFAS` (nome → tipo visão/texto/voz, o que se envia, alternativa local), `executar(tarefa, entrada)`,
  `registarLocal`, `consumo`, `proposta`. Desligada por omissão (`localStorage.ia_ativa`). Se estiver desligada, sem rede, sem sessão
  ou sem quota, devolve a alternativa local (Tesseract no caso dos rótulos).
- `worker/ia.mjs` (servidor, configurado em `wrangler.jsonc`, publicado; a IA fica fechada até existir o segredo): rotas `POST /api/ia/<tarefa>` e
  `GET /api/ia/uso`; o resto dos pedidos são os ficheiros do site. O servidor escolhe o modelo pelo tipo da tarefa
  (`IA_MODELO_VISAO`; `IA_MODELO_CONVERSA` reservado para um futuro assistente).
- `worker/consumo.mjs`: Durable Object com o único contador diário de Neurons, comum a todos os módulos.
- `sw.js` nunca guarda `/api/*` em cache.

**Regras**
1. Autenticação: JWT do Supabase validado por JWKS (`/auth/v1/.well-known/jwks.json`: ES256/RS256, `iss`, `aud`, `exp`) ou, para projetos sem
   chaves assimétricas, pelo servidor Auth (`IA_AUTH=servidor`). O segredo de assinatura nunca é partilhado. Só os utilizadores em `IA_UTILIZADORES`.
2. Sem chaves: o modelo corre pelo binding `env.AI` (conta do Worker). Nada de segredos no navegador, no repositório ou no chat.
3. Consumo central: a reserva é atómica (um Durable Object), acerta-se com o consumo real e, se o modelo falhar, a reserva
   fica. Limite `IA_NEURONS_DIA` (7000; nunca acima de 10 000). O contador só vê os pedidos deste Worker: as
   pré-visualizações têm contador próprio (1000) e gastam a mesma quota da conta. No plano gratuito não há cobrança por excesso.
4. A IA nunca acede à base de dados: recebe só o que a app lhe envia e devolve só dados. Perguntas ao assistente usarão ferramentas **só de leitura**
   definidas e executadas pela app. Escritas são `proposta(...)`: a app mostra o resumo e só grava após confirmação do utilizador.
5. Nada é guardado no serviço (nem imagens, nem textos, nem registos com conteúdo). A imagem é reduzida e reencodada (sem metadados) no aparelho.
6. O resultado de um só motor é sempre «a confirmar»; só é certo o que coincide com a leitura local (`js/cruzar.js`).

**Leitor de rótulos** (modelo `@cf/mistralai/mistral-small-3.1-24b-instruct`, escolhido no servidor): `rotulo.ler` = transcrição
(método principal; o texto passa pelo mesmo interpretador do Tesseract) e `rotulo.json` = extração direta, **experimental**,
pedida nas instruções e validada na app (o modelo não tem «JSON mode»; o excerto não prova que o valor exista no rótulo).
Consumo medido no ensaio: ~106 Neurons por fotografia (cerca de 65 por dia até ao limite de 7000). O Mistral pode inventar
valores quando o texto não se lê: por isso a confirmação campo a campo é obrigatória. Moondream abandonado (respostas vazias).

**Para acrescentar uma tarefa**: entrada em `TAREFAS` (cliente e servidor: tipo, modelo, custo reservado, limite de tamanho, montagem do pedido),
alternativa local com `registarLocal`, e teste em `testes/ia.mjs`.

**Publicar (só o dono)**
1. Confirmar o plano gratuito. 2. Integrar na `main` (a IA fica a recusar todos os pedidos). 3. No Worker `approcha`
(painel › Settings › Variables and Secrets) criar o segredo `IA_UTILIZADORES` = o seu id em Supabase › Authentication ›
Users. O painel pode não aceitar segredos enquanto o Worker só tiver ficheiros estáticos, por isso esta ordem.
Não há KV nem identificadores para copiar: o Durable Object é criado pela publicação.

**Ensaiar numa pré-visualização (sem tocar na produção)**
1. Criar um segundo projeto Supabase, correr `docs/supabase_esquema.sql` e criar um utilizador.
2. Escrever o URL e a chave publicável desse projeto em `wrangler.jsonc` › `previews.vars`.
3. `npx wrangler preview base-config secret put IA_UTILIZADORES` (id do utilizador de ensaio).
4. Empurrar o ramo. `publicar.sh` troca o `js/config.js` fora da `main`.

A chamada pelo binding `env.AI` e o Worker publicado ainda não foram testados.

**Reverter a app** (o Worker fica como está: não se apaga a classe do Durable Object nem a sua migração)
`git checkout aff5c78 -- css/estilo.css js/main.js js/registos.js js/stock.js js/util.js`, subir `V` em `sw.js`,
commit e `git push origin main`. Os módulos novos ficam sem uso e a base de dados não precisa de nada. No CI, só o
passo `testes/rotulo-app.cjs` passa a falhar (o botão do leitor deixa de existir).

## Perguntas sobre o pomar: ensaio (2-1-2027, só dados inventados)
A IA só traduz a pergunta num plano (JSON: consulta, parcelas, período…). `js/perguntas.js` valida o plano, faz as contas com as funções que a app
já usa e escreve a resposta, com os registos de onde saiu e a pergunta «como foi entendida». A IA nunca vê registos, quilos nem euros: recebe a
pergunta, a data e os nomes de parcelas, produtos e tipos. Não aconselha produtos nem doses e não escreve nada.
Mistral Small 3.1 (o mesmo dos rótulos) contra Llama 3.3 70B, respostas certas à primeira: 1.º lote 24/30 e 25/30; 2.º lote (perguntas nunca vistas) 19/24 e
16/24; 3.º lote (idem, só Mistral) 10/11. Planos do Mistral certos nos dois lotes novos: 33/35 (falhou o preço da pera, lido como receita, e uma comparação de anos; instruções corrigidas, a comparação não foi repetida com a IA). ~32-35 Neurons por pergunta (contra 48), ~1,5 a 2 s.
As falhas de conta foram corrigidas e ficaram em `testes/perguntas.mjs` com os planos guardados. Repetir: `testes/ensaios/perguntas.mjs`.
**Ecrã** (`js/perguntar.js`, botão «Perguntar» no Hoje): só envia depois de «Ligar as perguntas» (`ia_perguntas`, à parte da leitura de rótulos). As
instruções vivem em `js/perguntas-texto.js` e são montadas no Worker (`agro.perguntar`), que só aceita a pergunta (300 letras), datas e listas de
nomes. As respostas ficam em memória até fechar a app. Para funcionar com dados reais falta publicar e criar `IA_UTILIZADORES`; depois, medir com
as perguntas do dono. Provado com ecrã + código do Worker + IA verdadeira (3 perguntas, dados inventados); o binding `env.AI` publicado ainda não.
