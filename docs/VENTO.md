# Vento das duas estações: escala do aparelho ou corte do eucaliptal? (31-12-2026)

Só leitura; nada foi alterado. Ensaio: `testes/ensaios/vento_abrigo.py`. Substitui a primeira conclusão, que só considerava a calibração. Não aplicar o fator 2,2. Proposta técnica, só para um erro confirmado: `VENTO_CORRECAO.md`.

O utilizador informou que o eucaliptal a noroeste da ILAMAS22 foi cortado por volta de 27–28 de julho de 2026.

## Conclusão (2.ª revisão, 31-12-2026)
Ensaios: `vento_abrigo`, `vento_rever`, `vento_direcao`, `vento_agosto`, `vento_placebo` e `feridas.mjs`, em `testes/ensaios/`.
- **Escala ×2,2 a 27-07 às 17:40: demonstrada.** Degraus da rajada 1,84 → 4,03 km/h; 4,03 também a 15-09, 10-10 e 10-11 de 2023. ILAMAS7 sempre 1,84.
- **«10 a 25 % devido ao corte»: retirado.** Poisson com condições equivalentes (ERA5) e blocos de 5 dias, corte (O+NO+N) / outras: ago–dez 1,02 [0,89–1,16] p 0,78; seis semanas 0,89 [0,73–1,08] p 0,21; tudo antes 1,08 [0,99–1,20] p 0,14. Deteta com segurança cerca de 20 %. Sem corte: 0,98 e 1,18.
- **Mudança real por volta de 12–13 de agosto, com a escala constante** (ERA5 N+NO; 28-07 a 11-08 → 12-08 a 07-09): medido O+NO+N 46 → 67 %, NO 5 → 21 %, rajada/média 3,09 → 2,64, velocidade/ERA5 ×1,26 [1,18–1,34]; ILAMAS7 ×0,96. Em agosto de 2025 a ILAMAS22 também subiu 1,17; a razão entre estações (1,32) não teve igual antes do corte. Data escolhida pelos dados; sem outras direções para comparar. Atribuir ao corte: confiança baixa a moderada, depende das datas reais.
- A ILAMAS7 desceu do lado norte face ao ERA5 (0,78 [0,64–0,91]): não é termo de comparação perfeito.

## Feridas por vento, ILAMAS22, os mesmos 137 dias (1-8 a 25-12)
- App, calendário 58; app, modelos de 30 dias 55; rajada Ecowitt ≥ 50: 107; calendário a dividir por 2,2: 2.
- A rajada só está na base desde 9-12; antes a regra usa a média horária ≥ 25. Os 67 seguiam a regra da app (68 com o dia 31 mais avançado); os 114 contavam só rajadas, em 147 dias, e não eram o que a app mostra.
- `models()` recebe o registo do dia, sem `gmax`, e usa sempre a média; `riskCal` usa a rajada. Diferença registada, não alterada.

## ET0, ago–set, os mesmos 54 dias (mm/dia)
- **App: Open-Meteo previsão 4,27** (arquivo; igual ao pedido da app em 86 dias). ERA5 4,87, antes mal identificado como o da app. Hargreaves 3,86 (acumulados e recurso). Estação 4,59; a dividir por 2,2, 4,04.
- Altura 1,5 / 2 / 3 / 5 / 10 m: 4,65 / 4,59 / 4,52 / 4,44 / 4,35; a dividir por 2,2: 4,07 / 4,04 / 4,00 / 3,95 / 3,90. Altura real por medir; tinha-se assumido 2 m.

## Outros
Horas 6–21 h com v < 15 e rajada < 30: 33 %; a dividir por 2,2, 87 %. HR média sem mudança; secagem após chuva 5,9 → 4,3 h, sem significado provado. Folha só desde 19-12-2026. Danos: sem dados.

## A verificar
Ganho do vento na consola da ILAMAS22; o que se fez a 27-07 entre as 16:55 e as 17:40; anemómetro de mão ao lado; norte e prumo do mastro; copos da ILAMAS7; datas do corte e o que se fez por volta de 12-08; altura dos anemómetros.
