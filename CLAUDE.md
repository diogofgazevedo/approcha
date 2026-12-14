# AppRocha

## Estrutura (sem build, ES modules)

- `index.html` só tem o esqueleto; Chart.js vem do jsdelivr como script clássico; `js/main.js` é `type="module"`.
- `css/estilo.css` · `js/util.js` (utilidades, catálogos, MODS) · `dados.js` (base de dados) · `modelos.js` (doenças, fenologia, calendário de risco) · `alertas.js` (alertas de tratamento) · `painel.js` · `meteo.js` (meteorologia, previsão, frio, comparar anos, importação) · `registos.js` · `tratamentos.js` (incl. catálogo DGAV/SIFITO) · `parcelas.js` (shapefiles, proj4, ortofotos, P3) · `graficos.js` (todos os `draw*` com Chart.js) · `main.js` (navegação, render, eventos, arranque).
- `js/bd.js` + `js/config.js`: fora do Claude a app entra no Supabase (ecrã de entrada) e usa um adaptador com a mesma forma da base de dados dos artifacts (`collection().doc().set/delete`, `onSnapshot`), sobre a tabela `docs` (`docs/supabase_esquema.sql`). Dentro do Claude continua a usar `window.claude.use('db')`.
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

## Tarefas agendadas

- Uma só tarefa de hora a hora, das 6h às 22h (Lisboa), na sessão dedicada «AppRocha — tarefas agendadas» (não nesta conversa): `sync/hora.py` decide o que fazer em cada hora e prepara as escritas; o Claude só descarrega as coleções, corre o script, grava e envia a notificação.
- Tempo atual sempre; histórico WU/ERA5 e previsão às 6, 9, 12, 15, 18 e 21 h; alertas só de 1/3 a 31/8.
- As chaves vêm das variáveis de ambiente `WU_KEY`, `EC_APP` e `EC_KEY`, definidas pelo utilizador nas definições do ambiente.
- Ao alterar um script de `sync/` ou a app, publicar no artifact: a sessão dedicada volta a buscar os ficheiros às 6h (ou se faltarem).
- Catálogo DGAV: mensal, continua como estava.
