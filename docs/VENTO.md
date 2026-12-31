# Vento: ILAMAS7 e ILAMAS22 (31-12-2026, só leitura)

Ramo de análise, não integrar na `main`. Guiões: `testes/ensaios/vento.py` (30 dias, 5 min) e `vento_ano.py` (um ano, 30 min). Execuções 52984516017 e 52985155119.

**Conclusão: desde 27/28-07-2026 a ILAMAS22 publica o vento e as rajadas multiplicados por cerca de 2,2.** A rajada de um anemómetro de copos só toma múltiplos de um degrau: 1,84 km/h na ILAMAS7 o ano todo e na ILAMAS22 até 27-07; 4,04 km/h na ILAMAS22 desde 28-07 (4,0 · 7,9 · 12,2 · 16,2 · 20,2). A razão entre as duas passou de 1,5–2,1 para 4,2–8,9. O mais provável é um fator de calibração na consola; falta confirmar lá. O Weather Underground recebe os mesmos valores, logo o fator entra antes da app.

- 1 a 31-12, 7908 leituras coincidentes: velocidade 1,8 / 12,0 km/h (dif. média +10,2; máx. +44); rajada 4,4 / 23,9 (dif. média +19,5; máx. +81). |dif| > 10 km/h: 46 % na velocidade, 77 % na rajada.
- Sem o fator sobra ~3× em dezembro (era 1,5–2,1 de janeiro a julho): local mais abrigado, altura ou rolamento preso na ILAMAS7 (26 % de zeros, até 10 h seguidas). Não se distingue daqui.
- Unidades iguais, sem desfasamento (melhor correlação a 0 min, r 0,78), direção +10° em média, 83 % a menos de 45°. Razão maior com vento norte (4,3 contra ~3,5).
- De setembro a novembro de 2023 a razão também era 4–5: pode ter havido o mesmo fator. Não verificado.

Efeito na app (base: ILAMAS22):
| | Com o vento atual | A dividir por 2,2 |
|---|---|---|
| Dias com «feridas por vento» (fogo bacteriano), ago · set · out · nov · dez | 13 · 11 · 10 · 16 · 17 | 0 · 1 · 0 · 2 · 1 |
| Fire4CAST, dias >= 4 regras, ago · set · out · nov · dez | 8 · 1 · 5 · 12 · 2 | 8 · 1 · 4 · 12 · 2 |
| ET0 simulada com o vento da estação, dezembro | 1,20 mm/dia | 0,87 (ILAMAS7: 0,61) |
| Horas de dia calmas (< 15 e rajada < 30) | 43 % | 95 % (ILAMAS7: 100 %) |
| Horas de dia com aviso >= 19 km/h na ficha | 16 % | 1 % |

A app não usa o vento das estações na ET0, na rega nem nas janelas de tratamento (Open-Meteo). Usa-o nas feridas do fogo bacteriano, no Fire4CAST, no Painel e no vento que preenche a ficha de tratamento.
