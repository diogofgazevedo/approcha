# AppRocha — contexto para quem ajuda a desenvolver

Resumo da app para dar a outro programador ou a outro assistente. **Não leva chaves nenhumas**:
não são precisas para perceber nem para escrever código, e as que existem não devem sair do sítio
onde estão guardadas (ver «Segredos», no fim).

## O que é

Caderno de campo e apoio à decisão de um pomar de pera Rocha em Póvoa/Lamas, Cadaval (5,46 ha,
nove parcelas). Regista tratamentos, adubações, regas, trabalhos, observações, calibres e produções;
lê a meteorologia de duas estações; corre modelos de risco de pedrado, estenfiliose e fogo bacteriano;
e avisa pelo telemóvel.

Código: <https://github.com/diogofgazevedo/approcha> (público)
Site: <https://approcha.approcha.workers.dev/>

## Como está feita

Sem framework, sem build, sem npm no site. HTML + CSS + JavaScript em módulos ES, servidos como estão.

```
index.html          esqueleto; js/main.js é type="module"
css/estilo.css      folha de estilo única
js/util.js          utilidades, catálogos, MODS (definição de cada módulo de dados)
js/dados.js         base de dados em memória + leitura/escrita
js/bd.js            adaptador do Supabase (collection().doc().set/delete, onSnapshot) e fila offline
js/config.js        URL e chave publicável do Supabase
js/modelos.js       modelos de doenças e fenologia
js/<página>.js      painel, meteo, registos, tratamentos, parcelas, stock, orcamentos, historico…
sw.js               service worker (funciona sem rede); manifest.webmanifest (instalar no telemóvel)
sync/               Python das tarefas agendadas (meteorologia, alertas, catálogo DGAV)
testes/rapido.js    teste rápido: imprime OK ou os erros
docs/               esquema da base de dados, bibliografia dos modelos, notas de migração
dados/              catálogo de fertilizantes (o historico.json é privado e não está no repositório)
```

Convenções: tudo em português de Portugal, nomes de variáveis curtos, comentários que explicam
*porquê* e não *o quê*. Variáveis de outro módulo não se atribuem diretamente — usa-se o setter
exportado (`setCurMod`, `setMode`, …). `CLAUDE.md` tem o detalhe de cada módulo.

## Dados

Uma só tabela no Supabase, `public.docs`, com os documentos da app:

```sql
create table public.docs (
  colecao text not null, id text not null, dados jsonb not null,
  versao integer not null default 1, atualizado timestamptz not null default now(),
  dono uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (colecao, id));
```

Com RLS: cada utilizador só lê e escreve as suas linhas (`dono = auth.uid()`). O esquema completo,
com as políticas e o gatilho de versão, está em `docs/supabase_esquema.sql`.

Coleções (`COLS` em `js/util.js`): parcelas, estacoes, equipamentos, tratamentos, produtos, insumos,
entradas, regas, fertirrega, adubacoes, trabalhos, registos, calibres, producoes, sifito (catálogo
DGAV), meteo, config, orcamentos. Não há migração de esquema: uma coleção nova é só um `colecao`
novo na mesma tabela.

## Sensor de humectação foliar

Em **Meteorologia**, a AppRocha mostra a leitura da estação selecionada, a hora e o canal
Ecowitt. Com um único canal de folha, a escolha é automática. Com vários, o utilizador escolhe
um e guarda a preferência em `estacoes.canalFolha`. Voltar a «Automático» limpa a preferência.
O canal escolhido é usado depois da sincronização. Os registos anteriores mantêm o canal original.
O cartão não aparece numa estação sem canais, sem canal escolhido e que nunca mediu.

`sync/agora.py` lê os grupos `leaf_ch1` a `leaf_ch8`. `config/agora` guarda `folha` por estação,
com `canais`, `canal`, `manual`, `valor` em percentagem e `ts` em segundos quando a leitura é válida.
`sync/hora.py` passa os canais encontrados a `sync/sync.py`, que também pode descobri-los por
`device/callbacks`. O histórico usa o máximo horário `w` e o canal `wCh`. `config/sync` indica
a cobertura de hoje e erros da consulta. Para os critérios do modelo, ver `docs/BIBLIOGRAFIA.md`.

O ensaio local usa estações simuladas e funciona sem segredos.

```bash
python3 testes/test_folha.py
node testes/folha-app.cjs
```

## Tarefas agendadas (GitHub Actions)

- `hora.yml` — 4×/hora: tempo atual, histórico e previsão, modelos e alertas; notificações por ntfy.
- `dgav.yml` — dia 1 de cada mês: catálogo de fitofármacos do SIFITO/DGAV.
- `testes.yml` — teste rápido a cada alteração.

## Como experimentar

```bash
node testes/rapido.js                 # imprime OK ou os erros
node testes/rapido.js --supabase      # modo site, com um Supabase falso
python3 -m http.server 8000           # e abrir http://localhost:8000 (módulos não carregam por file://)
```

O site publica-se com `bash publicar.sh` (Cloudflare Workers, pasta `publica/`).

## Segredos

A app no browser usa a **chave publicável** do Supabase, que está no código de propósito: é pública
por natureza e quem protege os dados são as regras RLS.

Tudo o resto — chave de serviço do Supabase, chaves da Weather Underground e da Ecowitt, tópico do
ntfy — vive **só** nos segredos do repositório no GitHub (Settings → Secrets and variables → Actions)
e nunca em ficheiros, nem em commits, nem em conversas. Quem precisar de correr as tarefas do `sync/`
põe-nas nas suas próprias variáveis de ambiente. Para ajudar a escrever código não é preciso nenhuma
delas: o repositório é público e o esquema está aqui.
