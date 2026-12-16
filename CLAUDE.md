# AppRocha

## Estrutura (sem build, ES modules)

- `index.html` só tem o esqueleto; Chart.js vem do jsdelivr como script clássico; `js/main.js` é `type="module"`.
- `css/estilo.css` · `js/util.js` (utilidades, catálogos, MODS) · `dados.js` (base de dados) · `modelos.js` (doenças, fenologia, calendário de risco; estenfiliose com a estrutura do BSPcast (`stemHoras`, `stemR`, CR de 3 dias) e limiares calibrados ao pomar em `stemLim` porque não há sensor de molhagem foliar; fontes de cada modelo em `FONTES` e `docs/BIBLIOGRAFIA.md` — atualizar os dois quando um parâmetro mudar; ET₀ de Penman-Monteith da Open-Meteo em `config/previsao.e0p`, Hargreaves só como recurso) · `alertas.js` (alertas de tratamento) · `painel.js` · `meteo.js` (meteorologia, previsão, frio, comparar anos, importação) · `registos.js` · `tratamentos.js` (incl. catálogo DGAV/SIFITO) · `parcelas.js` (shapefiles, proj4, P3, mapa do concelho por mosaicos WMS da DGT OrtoSat 2023 com os limites CAOP 2025 (concelho e freguesias) de `concelho.js`) · `graficos.js` (todos os `draw*` com Chart.js, tema comum `tema()`) · `comentarios.js` (comentários automáticos por regras no Painel, Modelos e Tratamentos) · `stock.js` (página Stock: entradas por fatura lidas no aparelho — PDF com pdf.js, foto com Tesseract.js `por`, ou texto colado — em `lerTexto`; saídas calculadas dos tratamentos, fertirregas e adubações realizados a partir da 1.ª entrada/contagem; coleção `entradas`, `tipo:'acerto'` nas contagens) · `main.js` (navegação, render, eventos, arranque). O menu lateral são os temas de `HUBS` (main.js); cada página do tema aparece como separador no topo (`subNav`). Equipamentos: módulo `equipamentos` (Exploração); `eqList()` (registos.js) dá as sugestões aos campos do tipo `equip` e ao "Equipamento" dos tratamentos (escolher um pulverizador preenche a capacidade); inspeção, seguro e revisão a caducar em 30 dias aparecem no Painel (`eqAvisos`). Datas não obrigatórias ficam vazias por omissão. Registo rápido: botão flutuante `#fab` → `openQuick` (registos.js); `openForm` mostra só os campos de `QUICK` (o resto em "Mais detalhes"), parcelas em chips (várias = um registo por parcela, `MULTI`) e lembra os últimos valores em `localStorage` `ar_ult`.
- `js/bd.js` + `js/config.js`: fora do Claude a app entra no Supabase (ecrã de entrada) e usa um adaptador com a mesma forma da base de dados dos artifacts (`collection().doc().set/delete`, `onSnapshot`), sobre a tabela `docs` (`docs/supabase_esquema.sql`). Dentro do Claude continua a usar `window.claude.use('db')`. Sem rede: `bd.js` guarda uma cópia das coleções e a fila de escritas no IndexedDB (`approcha`), envia a fila quando volta a rede (evento `approcha-fila` → aviso `#rede` em main.js); `sw.js` guarda a app (mudar `V` só se for preciso limpar a cache) e `manifest.webmanifest` permite instalar no telemóvel. Ficheiros novos na raiz do site têm de ir para `publicar.sh`.
- Variáveis de outro módulo não se atribuem diretamente: usar o setter exportado (`setCurMod`, `setMode`, …).
- `sync/alertas.js` abre a app num endereço local fictício (módulos não carregam por `file://`).
- Teste rápido depois de cada alteração: `node testes/rapido.js` (imprime `OK` ou os erros; `node testes/rapido.js sync/db 2026-05-15` testa alertas em época; `--supabase` testa o modo site com um Supabase falso (`testes/supabase_falso.js`); sem rede para o jsdelivr, definir `CHART_JS` com uma cópia local de `chart.umd.js`).

## Dados

- Os ficheiros de dados (`sync/**/*.json`, `*.jsonl`, logs, shapefiles, PDFs, CSV) são grandes e estão bloqueados para leitura em `.claude/settings.json`.
- Para consultar dados, usa `grep`, `head` ou um script curto (Python/Node) que extraia só o necessário. Nunca leias o ficheiro inteiro.

## Forma de trabalhar (poupar tokens)

- Modelo: Sonnet no dia a dia (cartões, correções, ajustes nos scripts); Opus só para coisas difíceis (lógica dos alertas, bugs que não se percebem).
- Contexto: com mais de metade usado e a mesma tarefa, `/compact`; ao mudar de tarefa, `/clear`.
- Pedidos curtos e concretos: ir direto ao sítio indicado (ex.: "cartão de tratamentos do Painel"), sem varrer a app inteira.
- Trabalho pesado (logs das tarefas agendadas, catálogo DGAV, pesquisas no código todo): quando o pedido começar por "Usa um subagente para…", fazê-lo num subagente e trazer só o resultado.

## Tarefas agendadas (GitHub Actions)

- `.github/workflows/hora.yml`: 4 vezes por hora, 24 h por dia (minutos 8, 23, 38, 53: o GitHub salta muitas execuções agendadas); o `hora.py` só faz histórico, previsão e alertas se a última sincronização (config/sync) tiver 50 min ou mais, nas outras vezes só o tempo atual. `sync/supabase.py baixar` traz as coleções do Supabase para `sync/db/`, `sync/hora.py` decide o que fazer nessa hora, `sync/supabase.py gravar` grava as escritas e envia a notificação pelo ntfy. No fim, sempre (mesmo com falhas), `sync/vigia.py` avisa pelo ntfy se a tarefa falhar, um passo do hora.py der erro ou uma estação ficar 3 h sem leituras (só ao 2.º falhanço seguido, lembra 1×/dia, avisa quando volta; das 7h às 22h; estado em config/vigia; testes com `VIGIA_LOCAL`).
- Tempo atual em todas as execuções; histórico WU/ERA5 (até 55 dias antigos por hora, ~1400 dos 1500 pedidos diários da WU) e previsão 1×/hora; notificações só das 7h às 22h; alertas só de 1/3 a 31/8 (só nessa época se instala o Playwright).
- `.github/workflows/dgav.yml`: catálogo DGAV no dia 1 de cada mês. `.github/workflows/testes.yml`: teste rápido a cada alteração do código.
- Molhagem foliar: `sync/sync.py` (`ec_leaf`, `folha_fill`) já procura o sensor Ecowitt WN35 (canal 1) e junta `w` (%) às horas; sem sensor para logo, sem erro. Limiar na app: `WMIN` em `js/dados.js`.
- Chaves nos segredos do repositório: `WU_KEY`, `EC_APP`, `EC_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_DONO`, `NTFY_TOPICO`. Nunca em ficheiros.
- As tarefas agendadas do Claude (artifact antigo) foram desligadas a 14-12-2026; o artifact ficou como cópia sem atualizações.
