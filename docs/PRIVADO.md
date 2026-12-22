# Repositório privado — plano (suspenso a 22-12-2026: o dono decidiu manter o repositório público)

O que se ganha: ramos, versões antigas (11 commits com `dados/historico.json`), documentos e registos das tarefas deixam de ser públicos.
O que não se desfaz: cópias que alguém já tenha feito. Não há forks nem pull requests.

## Implicações
| Peça | Efeito | Verificar depois |
|---|---|---|
| Site (Cloudflare Workers Builds) | funciona com repositórios privados se a aplicação «Cloudflare Workers and Pages» mantiver acesso a este | uma compilação verde |
| Worker `approcha-tempo` | recolha igual (não lê o GitHub); a vigia usa `GITHUB_TOKEN_VIGIA`, já configurado | `sombra.yml` sem consultas falhadas |
| Supabase e segredos | sem mudança | `hora.yml` verde e `config/agora` recente |
| GitHub Actions | deixa de ser ilimitado: o plano gratuito inclui 12 USD/mês; `ubuntu-slim` custa 0,002 USD/min; sem método de pagamento, bloqueia em vez de cobrar | Settings › Billing, ao fim de uma semana |
| Permissões das tarefas | suficientes (`contents: read`; `sombra.yml` também `actions: read`) | — |
| Codex e outras ferramentas | precisam de acesso autorizado ao repositório | — |

Consumo estimado (medido a 22-12): hora a hora ≈ 1000 min/mês fora de época e ≈ 2200 na época (3 min com navegador, estimativa); testes ≈ 1400 ao ritmo de dezembro.
Pior caso ≈ 3600 min ≈ 7,2 USD de 12. Se a conta mostrar ainda a franquia antiga (2000 min), a época não cabe: passar antes o tempo atual para o Worker (Fase 2).

## Passos
1. Dono: guardar o `historico.json` no computador.
2. Dono: GitHub › Settings › General › Danger Zone › Change visibility › Private.
3. Verificar logo a seguir: endereço anónimo do ficheiro dá 404; `hora.yml` e `sombra.yml` verdes; compilação da Cloudflare verde.
4. Só depois, publicar a renovação na `main` (já sem o ficheiro).

Reverter: a mesma opção, Public (volta a expor o histórico).

Apagar o ficheiro também das versões antigas obriga a reescrever todos os ramos; não é preciso com o repositório privado e só se faz com pedido expresso.
