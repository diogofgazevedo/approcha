# Fase 2 — tempo atual na Cloudflare

**Estado: ensaio em modo sombra a decorrer, de 22-12-2026 10:00 a 24-12-2026 10:00.** Primeiras passagens confirmadas nas duas estações; `NTFY_TOPICO` ainda por configurar (os avisos ficam em fila). CPU às 10:30 de 22-12: 1 ms, 8 invocações, zero erros (visto pelo dono).
A passagem definitiva **só com nova aprovação do dono**.

Objetivo: tempo atual mesmo de 15 em 15 min (o GitHub salta ~70 % das execuções agendadas) e um aviso se o GitHub parar.
Histórico, previsão, modelos e alertas continuam no GitHub, com o mesmo código.

## Modo sombra (`worker-tempo/`, Worker `approcha-tempo`)
- Independente do site: outro Worker, outro Durable Object, outros segredos. Cron `*/15 * * * *`.
- `tempo.mjs`: o mesmo que `agora.py` + `leitura()` de `folha.py` (alterar um obriga a alterar o outro; `testes/tempo.mjs` compara-os). Guarda também que sensores a estação publica e a hora de cada um.
- `vigia.mjs`: lê a lista de execuções do `hora.yml`; avisa pelo ntfy às **3 h** sem uma bem sucedida (o maior intervalo normal medido foi 146 min) ou após 2 falhas seguidas; 7h–22h, 1×/dia, e quando volta. Um aviso que o ntfy recuse fica em fila.
- `diario.mjs`: uma linha por passagem, 7 dias. Uma linha sem fim = passagem interrompida pela Cloudflare (por exemplo, por excesso de CPU).
- **Não altera a produção**: não tem chave nem código do Supabase (há um teste que o verifica) e a chave do GitHub é só de leitura.
- `/relatorio` só responde a pedidos assinados com o `RELATORIO_SECRET`, que só serve para isto; o resto dá 404. Foi preciso ativar o endereço `workers.dev` para poder comparar; desliga-se na passagem definitiva.
- Comparar: workflow `sombra.yml` (à mão). O `hora.py` passou a escrever no registo a linha `agora:` com os valores que gravou.

## Segredos do Worker (criados pelo dono no painel; nunca no repositório)
| Nome | Para quê | Quando |
|---|---|---|
| `EC_APP`, `EC_KEY` | Ecowitt | sombra |
| `RELATORIO_SECRET` | ler o relatório; **igual** no GitHub e no Worker. Sem ele o relatório fica fechado e a recolha segue | sombra |
| `NTFY_TOPICO` | avisos; o mesmo do GitHub. Sem ele a recolha corre na mesma e os avisos ficam em fila | sombra |
| `GITHUB_TOKEN_VIGIA` | token fino, só deste repositório, só «Actions: Read-only», com validade | sombra |
| `SUPABASE_SERVICE_KEY`, `SUPABASE_DONO` | gravar `config/agora`; chave secreta própria do Worker, para se revogar sozinha | só na passagem definitiva |

## Critérios para propor a passagem definitiva
48 h seguidas; ≥ 98 % das passagens feitas e nenhuma interrompida; valores iguais aos do GitHub quando a hora da estação é a mesma;
humectação foliar presente sempre que a ILAMAS22 responde; CPU abaixo de 10 ms; aviso do ntfy recebido.

Pedido pelo dono para a avaliação final: picos de CPU (Metrics, P99 e máximo, não só a mediana), regularidade das recolhas e consumo previsto
depois da passagem definitiva **com a escrita no Supabase** (pedidos, tráfego, linhas), tudo dentro dos planos gratuitos.

## Passagem definitiva (código pronto e desligado; por aprovar)
O código está no ramo `claude/gifted-hawking-cmf58s`. Sem `MODO=definitivo` **e** os segredos próprios, o Worker continua em sombra (`testes/mista.mjs`).

| Falha | Quem cobre | Aviso |
|---|---|---|
| O GitHub salta execuções | o Worker lança `hora.yml` quando o histórico faz 50 min; nunca com outra a correr | não é preciso |
| `hora.yml` falha | repete aos 15, 30 e 60 min | após 2 falhas seguidas |
| Worker parado | `hora.py` lê a Ecowitt se a leitura dele tiver mais de 30 min | ao fim de 1 h, em 2 execuções |
| Supabase em baixo | o Worker guarda a leitura no diário e volta a tentar; o histórico recupera até 7 dias da Ecowitt | ao fim de 45 min |
| Ecowitt em baixo | fica a última leitura boa; depois estação vizinha e ERA5 | 3 h (`vigia.py`) |
| ntfy em baixo | o aviso espera em fila (Worker) | quando voltar |
| Tudo parado | nada automático: falta um vigia externo | por implementar |

`config/agora` guarda, por estação e por sensor, a **última medição válida com a hora em que foi medida** (`horas`, quando não é a da temperatura). O Worker (`leituras.mjs`) e o GitHub (`sync/leituras.py`) usam a mesma regra, comparada em 2000 casos ao acaso por `testes/leituras.mjs`: uma estação calada, uma resposta vazia ou uma leitura mais antiga não apagam nada, e a falha fica em `erros`.
Um sensor sem hora própria válida (em falta, ilegível ou mais de 10 min no futuro) não é uma medição: fica vazio e não substitui a anterior. Máximas e mínimas só contam o que foi medido no dia civil de Lisboa (23, 24 ou 25 horas); o dia é o da medição mais recente de qualquer sensor (31-12-2026, `testes/tempo.mjs`).
A escrita só é aceite se a base ainda estiver na versão que se juntou (`versao=eq.N`); se o outro gravou entretanto, lê-se e junta-se outra vez. O que ficar por enviar com o Supabase em baixo espera no diário do Worker e segue quando a base voltar, mesmo sem resposta da Ecowitt.
Na app, um sensor parado há mais de 90 min deixa de aparecer como leitura de agora; o Estado do sistema diz desde quando. Falhas simuladas: `testes/revisao-codex.mjs`, `mista.mjs`, `leituras.mjs` e `test_passagem.py`.

Ativar, com aprovação do dono e depois da avaliação das 48 h:
1. Publicar este ramo (continua em sombra).
2. O dono cria no Worker `SUPABASE_SERVICE_KEY` (chave secreta nova, só para ele), `SUPABASE_DONO` e `GITHUB_TOKEN_RELOGIO` (token fino, só este repositório, só «Actions: Read and write»).
3. `MODO` passa a `definitivo` no `wrangler.jsonc` e publica-se.
4. Primeira hora: `config/agora` com `origem: worker`, um lançamento por hora, CPU abaixo de 10 ms. Provocar uma falha: apagar o Cron Trigger durante 2 h e ver o GitHub retomar.
5. Uma semana estável → desligar `/relatorio` e o endereço `workers.dev`.

Reverter: `MODO` volta a `sombra` (ou apagar o Cron Trigger). O GitHub retoma sozinho em 30 min; o aviso «Worker sem leituras» cala-se ao fim de 7 dias.

Parar ou reverter: em Cloudflare › `approcha-tempo` › Settings, apagar o Cron Trigger (ou o Worker inteiro). Em sombra, nada na app depende dele.

## Credenciais e validade dos tokens (`credenciais.mjs`)
Workflow `credenciais.yml` (à mão) → `/credenciais`, com a assinatura do relatório. Diz, sem valores, que segredos existem e se funcionam:
só pedidos `GET`. Supabase: o id de `config/agora` (chave secreta e dono certos). GitHub: a ficha do `hora.yml` (token válido e validade). `NTFY_TOPICO`: só o formato, sem enviar.
Não prova a escrita no Supabase nem a permissão do `GITHUB_TOKEN_RELOGIO` para lançar tarefas («Actions: Read and write»): confirma-se no GitHub, na página do token, ou na passagem definitiva.
Aviso de validade dos dois tokens do GitHub aos 30, 14, 7, 3 e 1 dias, e se forem recusados: verificado uma vez por dia, das 9h às 22h. Segue pelo ntfy; sem ele, fica em fila.
Publica-se só com aprovação (a `main` publica o Worker): os dois commits «Worker: …» de 30-12-2026 deste ramo aplicam-se sozinhos sobre a `main`.
