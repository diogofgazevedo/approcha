# Estado do projeto — 21-12-2026

`main` = `77e6453`, publicado, CI verde. Sem alterações por guardar no código.

## Implementado (resumo; detalhe em `docs/REFERENCIA.md`)
- Meteorologia: 2 estações Ecowitt (WU + Ecowitt + ERA5), dia hora a hora, previsão com acerto, horas de frio, comparar anos. Histórico desde 2016 (ILAMAS7 completo; ILAMAS22 2016-2018 e 2023-2026).
- Modelos: pedrado, estenfiliose (BSPcast), fogo bacteriano (Maryblyt + Fire4CAST), bichado, lembretes de observação, acerto dos modelos, calendário de risco.
- Tratamentos (455 do caderno 2016-2026 importados), adubos, catálogo DGAV, stock com faturas, orçamentos por WhatsApp, produções 2016-2026 ligadas às parcelas, calibres, fertirrega 2023, registo por frase/voz, offline.
- Humectação foliar (WN35 na MeteoPóvoa II desde 19-12): canais, cartão em Meteorologia, `stemLim` por cobertura. Estação base dos modelos trocada para a MeteoPóvoa II (confirmado no Supabase).
- Vigia a avisar por ntfy; Painel avisa quando a estação ativa não responde.

## Problemas conhecidos
- **MeteoPóvoa (ILAMAS7) fisicamente calada desde 19-12 08:28 UTC** (pilhas/consola) — o utilizador vai ver. O vigia avisa 1×/dia.
- Sensor WN35 só tem poucos dias (≈78 h): os Modelos usam percentis do pomar até cobrir 90 % da série.
- ERA5 a reconstruir em segundo plano (1 estação/hora): faltam ILAMAS22 2019-2022 e ~550 dias dentro do seu período; ILAMAS7 2016-2019 a refazer por `ERA5_VER=2`. Acaba sozinho em ~1 dia.
- `modelos.js` ainda diz que Utah/Dynamic ajustam melhor, mas as horas < 7,2 °C ajustam melhor.
- `calibreCard` só olha para o ano corrente; densidade do Excelis em falta.
- Tmin do ERA5 +0,96 °C na ILAMAS7: repetir a validação cruzada com 58 000 h.

## Pendente (por ordem recomendada)
1. ~~Bloco B~~ **integrado a 21-12** (`aplicacoes.js`, `balancos.js`, `resultadoObservado`, testes `revisao.*`). Ajuste meu: `unidade()` devolve null para litros sem densidade (não assume 1 kg/L). Falta confirmar na app com dados reais as contagens por produto e os balanços.
2. ~~Bloco A~~ **integrado a 21-12** (`js/epocas.js`: topo compacto + faixa da época com fase do ano; `testes/epocas.mjs`). A faixa corre dentro de `seguro()` no Painel: se falhar fica vazia e o Painel continua. Verificado em 13 datas × desktop/iPhone, 0 erros.
3. Leitor de rótulos por foto (`js/rotulo.js`): desenhado, nunca escrito.
4. Cartão «Frio e colheita» calibrado a 300-350 h (não 550 h); outros cartões de análise.
5. Calibrar vento/rajada/radiação do ERA5.
6. Rótulos de adubos em falta: gama Promi, Cytolan Algas, Eckosil, FitoAlgas Green, Calboron, Sulfacid, Co-actyl, Azuflow, Nitroshot, Rotex, ferro quelatado.

## Unidades dos fertilizantes (21-12, integrado na `main`)
- `js/unidades.js` é o único sítio de conversão. Cada adubação guarda `un` (kg/ha, L/ha, g/ha, mL/ha, kg, L); a ficha tem `teor` (m/m ou m/v) e `dens`. Balanço, stock e tratamentos usam-no; o que não se calcula fica fora, com o motivo.
- Sem `un` no registo, lê-se da nota da importação (só leitura) se `qtd` já for por hectare: as 178 adubações de 2023 confirmam-se (110 kg/ha, 68 L/ha). `frase.js` guarda a unidade ditada e pede confirmação se for ambígua.
- Fichas sem `teor` ficam excluídas (Excelis incluído, sem densidade nem base documentadas). Novatec e sulfato de amónio levam `teor:'m/m'` em `dados/historico.json`: **falta correr a importação** («Adubos a completar») para chegar à base. Fichas e fertirregas só com N-P-K precisam de o confirmar na ficha.
- Migração das 178 adubações: `sync/migrar_unidades.mjs` (simulação por omissão, cópia em `sync/copias/`, `--reverter`). **Não executada em produção.**

## Ações do utilizador
- Correr a importação (completa o `teor` do Novatec e do sulfato) e decidir quando executar `sync/migrar_unidades.mjs --aplicar --confirmo`.
- Documentar densidade e base do teor do Excelis (rótulo da Timac) na ficha.
- Inspecionar a MeteoPóvoa; quando voltar, a troca de estação continua manual.
- Rodar a chave secreta do Supabase colada no chat numa sessão antiga (nunca foi usada nem guardada).
