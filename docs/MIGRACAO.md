# AppRocha: plano de migração para GitHub + Supabase

> Plano de 2026, guardado como histórico. O ntfy foi retirado a 1-1-2027: já não há notificações no telemóvel.

Objetivo: a AppRocha passa a funcionar sozinha, num site teu, sem depender do Claude:
- a app fica alojada na web;
- os dados ficam numa base de dados tua;
- as tarefas de hora a hora correm no GitHub;
- os alertas chegam ao telemóvel por uma app própria.

O Claude pode continuar a ajudar a manter o código, mas deixa de ser preciso para a app funcionar.

## Arquitetura final

```
 telemóvel / computador
        │  abre o site (login por e-mail)
        ▼
 Cloudflare Pages ── serve a app (index.html, css/, js/) a partir do repositório
        │  lê e grava (só tu, com login)
        ▼
 Supabase ── base de dados (tabela única "docs") + login + atualização em tempo real
        ▲  grava (chave de serviço, secreta)
        │
 GitHub Actions ── hora a hora: tempo atual (Ecowitt), histórico (WU + ERA5),
        │          previsão (Open-Meteo), alertas; mensal: catálogo DGAV
        ▼
 ntfy ── notificação no telemóvel quando há alertas de tratamento novos
```

| Serviço | Para quê | Custo |
|---|---|---|
| GitHub (repositório privado) | código, histórico de versões, tarefas agendadas (Actions) | grátis (2000 min/mês de Actions; estimativa de uso: 500 a 1000 min/mês) |
| Supabase | base de dados Postgres, login, tempo real | grátis (500 MB; a AppRocha usa cerca de 4 MB) |
| Cloudflare Pages | alojamento do site, com domínio próprio opcional | grátis (domínio próprio cerca de 10 €/ano, opcional) |
| ntfy | notificações no telemóvel | grátis |
| IA para comentários (opcional, fase 7) | Gemini ou Claude Haiku por API | Gemini tem escalão gratuito; Claude Haiku custa cêntimos por mês para 1 comentário/dia |

Porquê Cloudflare Pages e não GitHub Pages: o GitHub Pages só publica repositórios privados nos planos pagos. A Cloudflare publica um repositório privado de graça.

## O que muda no código

Quase tudo fica igual. A separação em módulos já isolou a base de dados num só sítio.

- **`js/bd.js` (novo):** um adaptador com a mesma forma que a app já usa, `collection(c).doc(id).set()`, `.delete()` e `collection(c).onSnapshot()`, mas por cima do Supabase. Enquanto a migração decorre, a app usa a base do artifact quando abre dentro do Claude e o Supabase quando abre no site.
- **`js/main.js`:** no arranque, usa o adaptador em vez da base do Claude e mostra um ecrã de login (link por e-mail) quando não há sessão.
- **`js/config.js` (novo):** o endereço do projeto Supabase e a chave pública (anon). A chave pública pode estar no site: quem protege os dados são as regras da base de dados (RLS), que só deixam o teu utilizador ler e gravar.
- **`sync/bd.py` (novo):** ler e gravar documentos no Supabase pela API REST, só com a biblioteca padrão do Python.
- **`sync/hora.py`:** em vez de preparar "escritas" para o Claude, grava diretamente com `bd.py`, e envia a notificação para o ntfy. O resto da lógica não muda: o que corre a cada hora, os alertas só de 1/3 a 31/8 e só gravar o que mudou.
- **`sync/sifito.py`:** o mesmo, para o catálogo DGAV.
- **`.github/workflows/hora.yml` e `dgav.yml` (novos):** as tarefas agendadas.
- **`testes/rapido.js`:** passa a correr também no GitHub em cada alteração, para avisar se algo partir.

## Base de dados (Supabase)

Uma só tabela genérica, que guarda os mesmos documentos que hoje (coleção, id e dados em JSON). Assim, a app e os scripts mudam o mínimo.

O SQL completo está em [`docs/supabase_esquema.sql`](supabase_esquema.sql): a tabela `docs`, as regras de acesso, a versão automática e a atualização em tempo real. Pode correr-se mais de uma vez sem estragar nada.

Os scripts das tarefas usam a chave de serviço do Supabase. Essa chave ignora as regras e por isso só existe nos segredos do GitHub, nunca no site nem no código. Ao gravar, indicam o teu id de utilizador como dono, para a app os ver.

## Tarefas no GitHub Actions

- **`hora.yml`:**
  - Corre de hora a hora, das 5 às 22 UTC. O script só trabalha das 6h às 22h de Lisboa, o que acerta sozinho a hora de verão e de inverno.
  - Instala Python, e o Chromium (Playwright) só na época dos alertas.
  - Corre `hora.py`.
  - Segredos: `WU_KEY`, `EC_APP`, `EC_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_DONO` (o teu id de utilizador) e `NTFY_TOPICO`.
- **`dgav.yml`:** dia 2 de cada mês, corre `sifito.py`.
- **`testes.yml`:** em cada alteração ao código, corre `testes/rapido.js`.

Notas:
- **Horários:** o GitHub pode atrasar as tarefas agendadas alguns minutos (por vezes 10 a 30) nas horas de maior carga. Para o tempo atual e os alertas, isto não tem importância.
- **Pausa do Supabase:** no plano gratuito, um projeto sem atividade durante 7 dias é pausado. As gravações de hora a hora evitam isso.
- **Repositórios públicos:** num repositório público, o GitHub desliga as tarefas agendadas ao fim de 60 dias sem alterações. Com o repositório privado, isso não acontece.

## Notificações (ntfy)

1. Instalas a app ntfy no telemóvel (Android ou iPhone) e subscreves um tópico com um nome difícil de adivinhar, por exemplo `approcha-7f3k9q`.
2. O `hora.py` envia o texto do alerta para esse tópico, com uma linha de `urllib`.

O nome do tópico funciona como palavra-passe: fica só nos segredos do GitHub.

## Fases

| # | Fase | Quem | O que fica a funcionar |
|---|---|---|---|
| 0 | Criar contas: GitHub, Supabase (região UE, Frankfurt ou Paris), Cloudflare, app ntfy no telemóvel | **tu** | contas prontas |
| 1 | Pôr o código no repositório privado `approcha`: app, `sync/`, testes, README; os ficheiros de dados ficam de fora (`.gitignore`) | eu, depois de ligares o repositório a esta sessão | código com histórico de versões |
| 2 | Criar a tabela: colas o SQL acima no editor SQL do Supabase; ativar o login por e-mail e criar o teu utilizador | **tu** (eu preparo tudo; são 2 minutos) | base de dados pronta e protegida |
| 3 | Adaptador `js/bd.js`, `js/config.js` e ecrã de login; testes com uma base de teste | eu | a app abre e grava no Supabase |
| 4 | Migração dos dados: exporto todas as coleções da base do artifact para JSON e importo-as uma vez no Supabase com um workflow manual ("Importar dados"); depois apaga-se o ficheiro exportado | eu, e tu carregas no botão do workflow | os teus dados no Supabase |
| 5 | `sync/bd.py`, `hora.py` a gravar no Supabase, ntfy e workflows `hora.yml`, `dgav.yml` e `testes.yml`; tu pões os segredos no GitHub (Settings, Secrets and variables, Actions) | eu + **tu** (segredos) | tarefas a correr no GitHub |
| 6 | Ligar a Cloudflare Pages ao repositório e, se quiseres, o teu domínio | **tu** (eu explico passo a passo) | site no ar, por exemplo `approcha.pages.dev` |
| 7 | Comentários automáticos por regras (`js/comentarios.js`): frases geradas pela própria app a partir dos modelos de risco, das horas de frio, da previsão e dos tratamentos; sem custo nem serviços externos | eu | comentários no Painel, nos Modelos e nos Tratamentos |
| 8 | Uma semana em paralelo: artifact e site a funcionar ao mesmo tempo; comparo os dados todos os dias | eu | confiança de que nada se perdeu |
| 9 | Desligar as tarefas agendadas do Claude e a sessão dedicada; o artifact fica como cópia de segurança só de leitura | eu | AppRocha independente |
| 10 (opcional) | IA nos comentários: uma Edge Function do Supabase pede, 1 vez por dia, um comentário ao Gemini ou ao Claude Haiku (com chave tua, guardada no Supabase) e grava-o na base | eu + **tu** (chave da IA) | comentário diário escrito por IA |

## O que preciso de ti para começar

1. **Fase 0:** criar as contas. O GitHub e o Supabase podem usar o mesmo e-mail; o Supabase entra com a conta do GitHub.
2. **Repositório:** criar no GitHub um repositório **privado** vazio chamado `approcha` e dizer-me o nome completo (`utilizador/approcha`), para eu o ligar a esta sessão e enviar o código.
3. **Chaves:** nunca as escrevas na conversa. Vão só para os segredos do GitHub e do Supabase, e eu digo-te onde.

Duração estimada do meu trabalho: as fases 1 a 5 e 7 fazem-se numa ou duas sessões. Depois, uma semana em paralelo antes de desligar o Claude.
