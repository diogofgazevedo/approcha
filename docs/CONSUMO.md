# Consumo do Supabase e do GitHub (medido a 23-12-2026)

Cada passagem completa recebe 1,67 MB; 1,3 MB comprimidos são a meteorologia inteira desde 2016 (`testes/ensaios/pesos.py`). Com ~19 por dia são ~1 GB/mês dos 5 GB gratuitos; com 24 por dia (solução mista), ~1,2 GB.

| Oportunidade | Efeito estimado | Risco | Estado |
|---|---|---|---|
| Ler a meteorologia inteira 1×/dia e, nas outras, só os 2 últimos meses (12 na época, por causa dos modelos) | Supabase ~1,2 GB → ~0,1 a 0,25 GB/mês | médio: o `sync.py` tem de saber que não viu tudo, ou volta a pedir dias que já existem | por fazer |
| Fora da época, não ler `tratamentos` e `parcelas` (só servem os alertas) | ~4 % | baixo | por fazer |
| Solução mista: o GitHub não repete a leitura do Worker | menos pedidos à Ecowitt | baixo | pronto, desligado |
| Depois de estável, agendamento do GitHub de 4× para 1×/h, só como reserva | menos ~3 execuções marcadas por hora | baixo | por fazer |
| Alertas sem navegador (`alertas.js` abre o Chromium só para usar módulos da app) | ~2 min por passagem na época | médio: exige comparar todos os alertas com a versão atual | por fazer |
| Testes por área: Python quando muda `sync/`, ecrãs quando muda `js/ css/` | testes de ~4 min para 1 a 2 em mudanças de uma só área | baixo | por fazer |

Não guardar a base na cache do GitHub Actions: num repositório público, um pedido de alteração de fora pode lê-la.
Com o repositório público os minutos do GitHub não têm custo; estas reduções só contam se voltar a privado.
