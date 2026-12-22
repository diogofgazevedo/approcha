# Fase 2 — tempo atual na Cloudflare (plano, por implementar)

Objetivo: tempo atual mesmo de 15 em 15 min (o GitHub salta ~70 % das execuções agendadas) e um aviso se o GitHub parar.
Histórico, previsão, modelos e alertas continuam no GitHub, com o mesmo código.

## Desenho
Worker novo, **separado do site** (`approcha-tempo`, pasta `worker-tempo/`), sem endereço público (`workers_dev:false`, sem rotas),
com um só Cron Trigger `*/15 * * * *` (o plano gratuito dá 5 por conta, 10 ms de CPU e 50 pedidos por execução). Em cada execução:
1. **Tempo atual**: `agora.py` + `leitura()` de `folha.py` passados a JS; 4 pedidos à Ecowitt; grava `config/agora` (o mesmo id: substitui, não duplica).
   Uma estação que falhe fica fora do documento, como hoje.
2. **Relógio da tarefa horária**: se `config/sync` tiver 50 min ou mais, dispara o `hora.yml` por `workflow_dispatch` (no máximo 1 vez por hora).
3. **Vigia do GitHub**: se `config/vigia.visto` tiver mais de 2 h, avisa pelo ntfy (7h–22h, 1×/dia, e quando volta).

No GitHub: o `hora.yml` fica com um agendamento de reserva e só grava `config/agora` se o existente tiver mais de 30 min
(senão uma leitura mais velha podia substituir a do Worker). O `vigia.py` não muda.

## Segredos do Worker (criados pelo dono no painel; nunca no repositório)
| Nome | Para quê |
|---|---|
| `EC_APP`, `EC_KEY` | Ecowitt |
| `SUPABASE_SERVICE_KEY`, `SUPABASE_DONO` | ler `config` e gravar `config/agora`. A chave dá acesso total à base: usar uma chave secreta própria do Worker, para se poder revogar sozinha |
| `GITHUB_TOKEN_HORA` | token fino, só deste repositório, só «Actions: write», com validade |
| `NTFY_TOPICO` | avisos |

## Passos
1. Worker com testes: comparar a saída JS com a do Python para as mesmas respostas gravadas da Ecowitt (incluindo estação calada, sem folha, mudança de hora e meia-noite).
2. Publicar em modo sombra: lê e compara no registo, **sem gravar nem disparar nada**, 2 dias. Medir CPU (< 10 ms) e execuções em falta.
3. Ligar a gravação do tempo atual; depois o relógio; por fim reduzir o agendamento do GitHub.
4. Uma semana estável → decidir o repositório privado.

Reverter: apagar o Cron Trigger e repor o agendamento do `hora.yml`.
Por decidir pelo dono: criar as chaves acima na Cloudflare e o token do GitHub.
