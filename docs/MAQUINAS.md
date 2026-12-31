# Máquinas dos testes: comparação (31-12-2026)

Ramo de ensaio `claude/ensaio-maquinas`, execução 52969060216, três tentativas. Os mesmos quatro grupos, ao mesmo tempo, em cada máquina. Tudo passou nas três. **Nada disto está na `main`.**

| Duração em segundos, com preparação | `ubuntu-slim` (1 processador, 5 GB) | `ubuntu-latest` (4 processadores, 16 GB) |
|---|---|---|
| Serviços | 55 · 42 · 78 | 27 · 36 · 26 |
| Painel | 190 · 165 · 179 | 95 · 86 · 81 |
| Campo | 250 · 163 · 138 | 80 · 94 · 70 |
| Dados | 213 · 188 · 273 | 98 · 99 · 107 |
| **Grupo mais lento (o que se espera)** | **250 · 188 · 273** | **98 · 99 · 107** |
| Soma dos quatro | 708 · 558 · 668 | 300 · 315 · 284 |

## Custo
- **Repositório público (hoje): zero nas duas.** São ambas máquinas normais do GitHub, gratuitas e sem limite em repositórios públicos. As «larger runners» pagam-se sempre: não usar.
- **Se passasse a privado:** 0,002 $/min (`slim`) e 0,006 $/min (`latest`, que aí só tem 2 processadores e seria mais lento do que aqui). Cada tarefa arredonda ao minuto: cerca de 11–14 min por envio na `slim` (0,02–0,03 $) e pelo menos 7 na `latest` (0,04 $ ou mais). O plano gratuito inclui 12 $ por mês.
- `ubuntu-slim` corta qualquer tarefa aos 15 minutos.

Preços: pesquisa na documentação do GitHub a 31-12-2026 (`docs.github.com/en/billing/reference/actions-runner-pricing`), sem abrir a página.

## Proposta (por aprovar)
Em `testes.yml`, no trabalho `grupo`: `runs-on: ubuntu-latest`. A verificação final fica em `ubuntu-slim`. Se o repositório passar a privado, voltar a `ubuntu-slim`.
