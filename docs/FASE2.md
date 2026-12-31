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

## Passagem definitiva (por aprovar)
1. O Worker grava `config/agora` (o mesmo id: substitui, não duplica). O `hora.yml` só o grava se o existente tiver mais de 30 min.
2. Relógio: com `config/sync` a 50 min ou mais, dispara o `hora.yml` (no máximo 1×/h; o token passa a «Actions: write»). O agendamento do GitHub fica de reserva.
3. O GitHub passa a vigiar o Worker (tempo atual com mais de 1 h).
4. Uma semana estável → decidir o repositório privado.

Parar ou reverter: em Cloudflare › `approcha-tempo` › Settings, apagar o Cron Trigger (ou o Worker inteiro). Em sombra, nada na app depende dele.

## Credenciais e validade dos tokens (`credenciais.mjs`)
Workflow `credenciais.yml` (à mão) → `/credenciais`, com a assinatura do relatório. Diz, sem valores, que segredos existem e se funcionam:
só pedidos `GET`. Supabase: o id de `config/agora` (chave secreta e dono certos). GitHub: a ficha do `hora.yml` (token válido e validade). `NTFY_TOPICO`: só o formato, sem enviar.
Não prova a escrita no Supabase nem a permissão do `GITHUB_TOKEN_RELOGIO` para lançar tarefas («Actions: Read and write»): confirma-se no GitHub, na página do token, ou na passagem definitiva.
Aviso de validade dos dois tokens do GitHub aos 30, 14, 7, 3 e 1 dias, e se forem recusados: verificado uma vez por dia, das 9h às 22h. Segue pelo ntfy; sem ele, fica em fila.
Publica-se só com aprovação (a `main` publica o Worker): os dois commits «Worker: …» de 30-12-2026 deste ramo aplicam-se sozinhos sobre a `main`.
