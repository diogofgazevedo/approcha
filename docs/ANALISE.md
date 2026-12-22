# O que 11 anos de caderno dizem sobre o pomar

Análise feita a 17-12-2026 sobre tudo o que está na app: 455 tratamentos de 2016 a 2026 (287 deles
com notas escritas à mão), 108 produções, 99 medições de calibre, as fertirregas de 2017 a 2021, a fertirrega completa de 2023 e o
clima horário do pomar. Não mexe em nada: é só leitura.

## De onde vêm os dados

| Fonte | O que dá | Período |
|---|---|---|
| `historico.json` (no computador do dono) | tratamentos, produtos, notas, calibres, produções | 2016–2026 |
| `Tratamentos20XX.xlsx` (folhas Fertirrega e Adubação) | unidades de N, P e K na rega | 2017–2021 |
| Estação ILAMAS7 (Ecowitt/WU) | horas reais do pomar | dez-2024 → hoje |
| ERA5 (Open-Meteo `archive-api`) | temperatura, humidade e chuva, hora a hora | 2000 → hoje |

**O ERA5 foi validado contra a estação antes de se usar.** No inverno de 2025-26, a ILAMAS7 registou
**279 horas abaixo de 7,2 °C** e o ERA5 dá **263** nas mesmas horas, com desvio médio de **0,00 °C**.
Para os modelos de doença, correndo os mesmos modelos da app nas duas fontes:

| | 2025 estação | 2025 ERA5 | 2026 estação | 2026 ERA5 |
|---|---|---|---|---|
| Fogo bacteriano: infeções dentro da floração | 4 | 3 | 2 | 1 |
| Fogo bacteriano: infeções de março a junho | 39 | 31 | 35 | 32 |
| Pedrado: dias de infeção | 152 | 98 | 136 | 93 |
| Estenfiliose: dias de alerta | 30 | 52 | 39 | 40 |

O ERA5 serve para o frio (quase exato) e para o fogo bacteriano (erra um dia por época). No pedrado
conta menos dias do que a estação; nenhum dos dois é de confiar em valor absoluto enquanto não houver
sensor de molhagem foliar, porque ambos usam a humidade ≥ 90 % como substituto. (O ERA5 desta tabela
é o ERA5 cru, como vem do Open-Meteo.)

**A humidade era a razão do buraco do pedrado, e corrigi-la fecha-o quase todo (17-12-2026).** Hora a
hora, em 14 738 horas de 2025-2026, a estação está **6,2 % acima** do ERA5 na humidade relativa
(`sync/era5_vies.py`); como o pedrado e a estenfiliose usam a humidade ≥ 90 % como substituto da
molhagem foliar, o ERA5 cru conta menos horas molhadas do que houve (5 179 contra 7 524 da estação).
Somando 6 pontos à humidade do ERA5, as horas ≥ 90 % passam a 7 005 e o acerto hora a hora sobe de
0,81 para 0,87. Correndo os mesmos modelos da app na mesma janela (ponta verde → colheita):

| Dias de infeção / alerta | 2025 estação | 2025 ERA5 cru | 2025 ERA5 +6 % HR | 2026 estação | 2026 ERA5 cru | 2026 ERA5 +6 % HR |
|---|---|---|---|---|---|---|
| Pedrado | 101 | 52 | **81** | 98 | 61 | **91** |
| Estenfiliose | 18 | 24 | 26 | 24 | 26 | 28 |
| Fogo bacteriano (floração) | 4 | 3 | 3 | 2 | 1 | 1 |
| Fogo bacteriano (mar-jun) | 39 | 31 | 34 | 35 | 32 | 33 |

O pedrado passa de 51 % e 62 % dos dias da estação para 80 % e 93 %; a estenfiliose, que já contava a
mais, conta mais 2 dias. A temperatura do ERA5 não precisa de correção nenhuma (desvio +0,07 °C em
14 738 horas, tmin +0,03) e corrigi-la por mês e hora **piora** os indicadores do dia. É com estas
três contas — temperatura como vem, humidade +6, chuva ×1,18 — que o `sync.py` reconstrói o histórico
de 2016 a 2024 na app (`era5_hist`).

## O quadro dos 11 anos

Os modelos são os da própria app (`js/modelos.js`), corridos ano a ano sobre o ERA5, com as datas de
floração lidas das notas do caderno. «Cobertas» é a percentagem dos dias de risco em que havia um
tratamento válido — 10 dias de proteção, cortados quando chovem 20 mm (`P.trat`).

| Ano | Frio (h<7,2) | Floração (dias) | Fogo: infeções na floração | Fogo mar–jun | Pedrado infeções (cobertas) | Estenfiliose alerta (cobertas) | Voltas | t/ha | Total |
|---|---|---|---|---|---|---|---|---|---|
| 2016 | 118 | 26 | 0 | 16 | 29 (41 %) | 19 (58 %) | 21 | 13,5 | 54,0 t |
| 2017 | 356 | 25 | 9 | 38 | 37 (73 %) | 27 (74 %) | 22 | 27,4 | 117,8 t |
| 2018 | 419 | 28 | 0 | 15 | 59 (86 %) | 34 (79 %) | 27 | 28,7 | 123,2 t |
| 2019 | 389 | 28 | 0 | 12 | 58 (76 %) | 28 (64 %) | 26 | 33,2 | 164,8 t |
| 2020 | 218 | 32 | 0 | 25 | 67 (85 %) | 30 (60 %) | 27 | 16,9 | 84,1 t |
| 2021 | 369 | 27 | 0 | 11 | 59 (88 %) | 27 (85 %) | 26 | 36,0 | 179,1 t |
| 2022 | 249 | 31 | 0 | 33 | 45 (89 %) | 22 (91 %) | 31 | 19,5 | 100,5 t |
| 2023 | 376 | 26 | 7 | 50 | 63 (63 %) | 33 (85 %) | 23 | 14,6 | 75,2 t |
| 2024 | 222 | 29 | 1 | 24 | 64 (77 %) | 32 (69 %) | 30 | 15,4 | 83,9 t |
| 2025 | 317 | 37 | 3 | 31 | 52 (65 %) | 24 (50 %) | 20 | 15,3 | 83,7 t |
| 2026 | 263 | 22 | 1 | 32 | 61 (64 %) | 26 (50 %) | 20 | 18,9 | 103,0 t |

## 1. O frio do inverno é o que manda

Correlação entre as horas abaixo de 7,2 °C (15 out – 28 fev) e os t/ha do pomar: **r = 0,68**
(teste de permutação, 20 000 baralhações: **p = 0,023** — não é acaso). Tirando 2023 e 2025, os dois
anos de fogo bacteriano grave, **r = 0,91** e Spearman 0,90.

- Anos com **≥ 350 h**: 2017, 2018, 2019, 2021 → média **31,3 t/ha**.
- Anos com **< 300 h**: 2016, 2020, 2022, 2024, 2026 → média **16,8 t/ha**.
- Reta: **+100 horas de frio ≈ +7,5 t/ha** (sem os anos de fogo).

Testaram-se mais 11 variáveis de clima — chuva do ciclo, chuva e temperatura na floração, dias acima
de 35 °C, graus-dia, geadas. A segunda melhor é os dias de chuva na floração, com r = −0,42, que com
11 anos é ruído.

**As 550 h do Caderno de Especificações não servem de referência aqui.** Em 26 invernos (ERA5,
2001–2026) a média do sítio é **342 h** e desde 2016 o máximo foi 419 h. A fronteira útil neste pomar
anda nas **300–350 h**. E a tendência é de descida: médias por década de **380 h (2001-2010)**,
**329 h (2011-2020)** e **299 h (2021-2026)**, cerca de **−37 h por década** (r = −0,20, que com esta
variabilidade ainda não é significativo, mas a direção bate certo com o que se publica para o Oeste).

Dos três modelos de frio da app, o que melhor prevê **esta** colheita é o mais simples: horas abaixo
de 7,2 °C (r = 0,91 sem os anos de fogo), à frente do Utah (0,69) e do Modelo Dinâmico (0,56) — ao
contrário do que a app afirma hoje em `modelos.js`. Com 11 anos não é prova definitiva.

Isto explica o que está escrito no caderno ano após ano: «pomares muito heterogéneos», «gomos muito
fechados», «floração muito incerta» — e explica as quebras de dormência que começaram em 2022 (óleo
em fevereiro de 2023 «com o intuito de homogeneização da floração», TDZ no Américo em outubro de
2024). Nos três invernos mais fracos depois de 2018 (2020, 2022 e 2024, com 218, 249 e 222 h) foram
precisas **7, 7 e 9 voltas de vingamento**; nos invernos frios bastaram **5**.

## 2. O fogo bacteriano explica os dois anos que fogem à regra

Na reta que só usa o frio, os dois maiores desvios são **2023 (−11,7 t/ha)** e **2025 (−7,5 t/ha)** —
exatamente os dois anos que o caderno regista como de fogo bacteriano grave («Dia 1 de Maio
identificação dos primeiros sintomas»; «Dia 22/5 nove pessoas durante 3,5 dias a tirar fogo de todos
os pomares, infecção muito grave em Água Tinta e Montes Claros»). Pela diferença para o que o inverno
prometia, **o fogo custou cerca de 60 t em 2023 e 41 t em 2025**.

Juntando as duas coisas num só modelo:

| Modelo | R² | Erro deixando um ano de fora |
|---|---|---|
| média simples | 0,00 | 7,7 t/ha |
| só frio | 0,47 | 6,7 t/ha |
| frio + infeções de fogo (mar–jun) | **0,78** | **5,0 t/ha** |
| frio + marca de ano de fogo (2023, 2025) | 0,83 | 4,5 t/ha |
| frio + infeções dentro da floração, só a partir de 2022 | 0,86 | 4,8 t/ha |

O modelo honesto, sem usar o que só se sabe depois, é o terceiro:

```
t/ha = 13,0 + 0,0615 × horas de frio − 0,371 × dias de infeção de fogo (mar–jun)
```

**Atenção ao 2017**: o modelo conta 9 dias de infeção dentro da floração e mesmo assim foi um bom ano
(27,4 t/ha). O Maryblyt prevê risco, não doença: sem inóculo não há infeção. No caderno o fogo só
aparece a partir de 2021 (fosetil «para ajudar as plantas a defenderem-se»), com sintomas em 2023. A
partir daí os dias de risco passam a custar fruta. É por isso que a versão «só a partir de 2022» é a
que melhor ajusta — mas essa usa informação do futuro, e por isso não é a que se deve pôr na app.

A duração da floração pesa: **2025 teve a floração mais longa dos 11 anos (37 dias) e foi o desastre;
2026 teve a mais curta (22 dias) e foi o ano da recuperação.** É o mesmo que já está escrito em
`modelos.js` — floradas longas apanham mais dias de infeção e as primeiras flores infetadas servem de
inóculo às últimas.

## 3. Não dá para aprender que produto resultou

Tirando a média de cada parcela e a média de cada ano (efeitos fixos de dois sentidos, 81
parcela-anos), o que sobra não liga a nada:

| | r |
|---|---|
| voltas | 0,02 |
| fungicidas | −0,18 |
| inseticidas | −0,10 |
| paclote | 0,03 |
| giberelinas | −0,08 |

A razão está nos números: dentro do mesmo ano, as parcelas diferem em **1 a 2 aplicações**
(desvio-padrão) e em **4 a 15 t/ha**. O pomar é tratado quase todo por igual — não há ensaio nenhum
dentro deste caderno. Para responder a «este produto resultou» é preciso deixar linhas por tratar e
registar isso.

O que **se vê** é a cobertura: a percentagem dos dias de risco com tratamento válido. Caiu nos dois
últimos anos (pedrado 64-65 %, estenfiliose 50 %, contra 85-90 % em 2021-2022), a par com a descida
para 20 voltas. Em 2026 isso não custou produção, mas é um número a vigiar.

## 4. As parcelas: quem caiu e quanto

| Parcela | 2017-2021 | 2022-2026 | |
|---|---|---|---|
| Água Tinta | 40,3 | 16,9 | **−58 %** |
| Barroncão | 30,9 | 18,8 | −39 % |
| Tanoeiro | 19,5 | 12,8 | −34 % |
| Torneiro | 40,1 | 28,5 | −29 % |
| Pomar | 22,7 | 16,2 | −28 % |
| Terra do Vale | 13,2 | 14,8 | +12 % |
| Casal | 7,2 | 9,6 | +34 % |
| **Pomar todo** | **25,9** | **16,2** | **−37 %** |

**A Água Tinta e o Barroncão são as duas que mais caíram — e são as duas nomeadas na nota do fogo de
2025.** A Água Tinta é também a única que aparece sozinha nas outras notas de doença: estenfiliose em
2022 («um grande ataque como não se vê nos últimos 5-6 anos»), Polyram extra em 2024 «por causa do seu
histórico de estenfiliose», podridões das fossetas apicais em 2023. Era a melhor parcela do pomar, com
49 t/ha em 2019.

A dispersão entre parcelas desapareceu: desvio-padrão de **14,7 t/ha em 2019**, **4,3 em 2025** e
**2,4 em 2026**. O pomar ficou uniforme — uniformemente baixo.

## 5. O calibre de junho já diz como vai ser a colheita

Das medições de calibre saem curvas de crescimento para 6 anos. A velocidade de crescimento do
fruto (mm por dia, ajuste linear) contra os t/ha desse ano: **r = −0,72** (n = 6).

| Ano | mm/dia | Ø a 19 de junho | t/ha |
|---|---|---|---|
| 2019 | 0,418 | 37,0 | 33,2 |
| 2021 | 0,429 | 41,1 | 36,0 |
| 2022 | 0,483 | 33,1 | 19,5 |
| 2020 | 0,535 | 35,2 | 16,9 |
| 2023 | 0,537 | 38,4 | 14,6 |
| 2018 | 0,546 | 31,3 | 28,7 |

É o efeito da carga: menos frutos crescem mais depressa. Com 6 anos é indicação, não lei — mas usa
medições que já se fazem e aparece **dois meses antes da colheita**.

### 5.1 A série de 2024 da Terra do Vale: seis frutos, seis medições

É a única medição fina que existe: **seis frutos marcados**, seguidos à craveira de 24 de junho a
24 de julho de 2024, em vez do intervalo escrito à pressa na folha do tratamento.

| Data | Ø médio | Peso médio | mm/dia | Desvio entre frutos |
|---|---|---|---|---|
| 24-06 | 49,4 | 69 g | — | 2,8 |
| 29-06 | 53,1 | 85 g | 0,74 | 3,2 |
| 08-07 | 57,5 | 107 g | 0,49 | 3,4 |
| 11-07 | 58,9 | 114 g | 0,46 | 3,5 |
| 17-07 | 62,4 | 135 g | 0,59 | 3,5 |
| 24-07 | 63,9 | 144 g | 0,22 | 3,5 |

Quatro coisas saem daqui:

**1. A curva de crescimento da app está certa.** Ajustando a logística aos seis pontos com a taxa que
a app usa (`CAL.r` = 0,0527/dia, média de 12 pomares do Oeste), o erro é de **2,2 g** em pesos de 69
a 144 g. Deixando a taxa livre, o melhor ajuste dá 0,0600/dia e 2,1 g de erro — praticamente o mesmo.
A previsão a 15 de agosto muda de 181 g / 69,4 mm (taxa da app) para 173 g / 68,3 mm (taxa ajustada):
**8 g e 1 mm de diferença**. Não há razão para mexer no parâmetro.

**2. A hierarquia dos frutos fixa-se cedo.** O Ø de 24 de junho explica o de 24 de julho com
**r = 0,992**, e os frutos nem trocam de lugar: o maior no primeiro dia é o maior no último. O desvio
entre frutos *cresce* (2,8 → 3,5 mm), ou seja o fruto grande não só continua grande como se afasta.
Projetando cada fruto com a sua própria curva até 15 de agosto: 4 frutos em 65–70 mm, 1 em 70–75 e 1
acima de 75 — **a mesma árvore dá duas a três categorias**. Uma média de calibre esconde isto; é o
desvio que diz quantas categorias vão sair.

**3. O fruto de 2024 era grande cedo de mais.** A 15 de julho, interpolando: **60,7 mm em 2024**
contra 45,7 em 2018 e 48,1 em 2019 — anos de 28,7 e 33,2 t/ha. A velocidade em julho era mais baixa
(0,42 mm/dia contra 0,55 e 0,58), o que não contradiz nada: um fruto já perto do seu tamanho final
cresce devagar. **O que marca o ano é o nível, não a velocidade dessa altura.** (Os valores de 2018 e
2019 são intervalos escritos no caderno para o pomar todo, em degraus de 5 mm; a comparação é
indicação, não medição.)

**4. A carga que isto implica.** A Terra do Vale fez 4 082 kg em 0,31 ha em 2024 = **13 168 kg/ha**.
Com 181 g por fruto à colheita, são cerca de **73 000 frutos por hectare**. É o número que falta para
fechar o ciclo: a colheita é frutos × peso, e uma só destas duas coisas foi medida até hoje. Se a
monda deixasse 20 % mais frutos com o mesmo peso médio, seriam mais 2,6 t/ha.

Para repetir isto em 2027 chegam **seis frutos por parcela, marcados com fita, medidos de 15 em 15
dias desde o vingamento**. Não é a amostra de 20 a 50 frutos que o cartão da app pede (essa serve
para a distribuição por calibres); é a amostra que serve para a curva — e dá, em meados de junho, o
nível que diz como vai ser a colheita.

### 5.2 A série de 2023: três parcelas, cinco frutos cada

Água Tinta, Montes Claros (Barroncão) e Casal, de 1 de junho a 31 de julho de 2023, cinco frutos
marcados por parcela — 39 medições. É a série mais completa que o pomar tem.

| Parcela | Medições | Ø 1/06 | Ø 31/07 | mm/dia | Taxa logística ajustada | Erro do ajuste | t/ha 2023 |
|---|---|---|---|---|---|---|---|
| Água Tinta | 10 | 27,1 | 58,4 | 0,528 | 0,0520 | 1,5 g | 14,3 |
| Barroncão | 13 | 29,4 | 59,6 | 0,517 | 0,0530 | 0,7 g | 17,6 |
| Casal | 16 | 30,4 | 60,8 | 0,544 | 0,0590 | 2,5 g | **4,7** |

**A taxa da app ficou validada quatro vezes.** `CAL.r` = 0,0527/dia vinha de 12 pomares do Oeste.
Ajustada livremente a cada série dá 0,0520, 0,0530 e 0,0590 em 2023 e 0,0600 em 2024 — três das
quatro a menos de 1 % do valor usado. O crescimento do fruto neste pomar é o do Oeste.

**O que decide a colheita é o número de frutos, não o calibre.** Juntando a previsão do peso à
colheita com os quilos realmente apanhados:

| Parcela | kg/ha 2023 | Peso previsto a 15/08 | Frutos por hectare |
|---|---|---|---|
| Água Tinta | 14 341 | 133 g | ~108 000 |
| Barroncão | 17 569 | 140 g | ~125 300 |
| Casal | 4 730 | 154 g | ~30 700 |

O Casal teve o **maior fruto do pomar e a pior colheita**: quatro vezes menos frutos do que o
Barroncão e apenas 10 % mais peso em cada um. Entre parcelas, o peso do fruto varia 16 % e o número
de frutos varia 4 vezes — **a colheita é o número de frutos**. O calibre diz que a carga é baixa, não
quanto se vai apanhar. É por isso que medir calibres não chega: falta contar frutos (por metro de
ramo ou por árvore, em junho), que é a única coisa que nunca foi medida.

**A hierarquia dos frutos.** Como em 2024, o Ø de junho manda no de julho: r = 0,91 na Água Tinta e
0,84 no Casal. O Barroncão é a exceção — **r = −0,24**, com o fruto que começou mais pequeno (28,0 mm)
a acabar o maior (66,1 mm, +38 mm contra os +26 do fruto 1). Ou é um fruto marcado trocado pelo
caminho, ou foi mesmo assim; com cinco frutos não se sabe.

**A estenfiliose de 29 de junho decide-se na parcela, não na calda.** Na mesma folha: **14 % de
frutos com estenfiliose na Água Tinta e 1 % nos Montes Claros**. Os tratamentos de 2023 foram do
pomar todo, e nesse ano o modelo da app teve 33 dias de alerta de estenfiliose com **28 cobertos
(85 %)** — a melhor cobertura de sempre a seguir a 2022. Catorze vezes mais doença numa parcela com
exatamente a mesma proteção: a diferença está na parcela (vigor, arejamento, humidade à superfície,
inóculo), não no produto. É o mesmo resultado do ponto 4, visto de outro lado.


## 6. Coisas operacionais que se vêem nos dados

- **A ordem da colheita é sempre a mesma.** Em 2026 (entregas) e em 2021 (notas): Casal e Tanoeiro
  primeiro, Água Tinta sempre em último, com o pomar todo apanhado em 11 dias (10 a 20 de agosto).
- **O esforço por tonelada dobrou e voltou a descer**: voltas por tonelada 0,145 em 2021, 0,358 em
  2024, 0,194 em 2026.
- **O registo da fertirrega parou.** Há unidades de N, P e K por aplicação em 2017, 2018 e 2019 (só
  Montes Claros e Água Tinta), texto solto em 2020, duas aplicações em 2021 — e nada a partir de 2022.
  As folhas «Fertirrega» dos ficheiros de 2024 e 2025 são cópias da de 2019. É precisamente o período
  em que a produção caiu para metade: não se pode dizer que tenha sido por isso, mas também não se
  pode excluir, porque não há registo.

## 7. A fertirrega de 2023, aplicação a aplicação

O ponto 6 dizia que o registo da fertirrega tinha parado em 2021. Parou **no Excel**: de 2023 há a
folha do produtor com as 178 aplicações, parcela a parcela, de 8 de maio a 3 de agosto.

| Parcela | ha | Aplicações | Novatec Solub BS 21 | Excelis 6-3-10 | Dias entre aplicações | t/ha 2023 |
|---|---|---|---|---|---|---|
| Barroncão (Montes Claros) | 1,15 | 46 | 242 kg/ha | 293 kg/ha | 1,9 | 17,6 |
| Torneiro | 0,68 | 45 | 238 | 308 | 2,0 | 31,9 |
| Água Tinta | 1,02 | 27 | 221 | 255 L/ha | 3,1 | 14,3 |
| Tanoeiro | 0,94 | 26 | 160 | 149 L/ha | 3,5 | 8,1 |
| Casal | 0,67 | 14 | 75 | 134 L/ha | 6,7 | 4,7 |
| Terra do Vale | 0,31 | 20 | 323 | 113 L/ha | 5,1 | 12,0 |

**O Casal levou um terço do adubo do Barroncão e deu um quarto da fruta.** Entre as seis parcelas, o
número de aplicações e os t/ha andam juntos: **r = 0,83**. Com seis parcelas e um ano não se pode
dizer que a fertirrega tenha feito a colheita — **aduba-se mais onde há mais fruta para alimentar**,
e o Casal já era a parcela mais fraca em 2022 (6,7 t/ha), antes desta campanha. O que fica provado é
outra coisa: **as parcelas não levam o mesmo tratamento, e as diferenças são enormes** — 46 fertirregas
contra 14, de dois em dois dias contra de sete em sete.

Mais duas coisas da folha:

- **O calendário.** Nada antes de 8 de maio e nada depois de 3 de agosto. A fertirrega acaba com a
  colheita. Vale a pena perguntar ao técnico o que é que isso deixa de fora, porque é no verão que a
  pereira diferencia os gomos de flor do ano seguinte.
- **O ano não vem escrito na folha** — é de 2023, confirmado pelo produtor.

### 7.1 Os rótulos, procurados nos fabricantes

Dos nove produtos da folha, três ficaram com a composição confirmada na ficha do próprio fabricante —
e são precisamente os que pesam:

| Produto | O que é | Composição |
|---|---|---|
| Novatec Solub BS 21 | COMPO EXPERT, hidrossolúvel para fertirrigação | **21 % N** (todo amoniacal) + 60 % SO₃, com 0,8 % de DMPP e um consórcio de *Bacillus* (o «BS») |
| Excelis 6-3-10 | É o **RHIZOVIT EXCELIS III 6-3-10** da Timac Agro Portugal, NPK líquido | **6 % N + 3 % P₂O₅ + 10 % K₂O** |
| Sulfato de amónio | corrente | **21 % N** + 60 % SO₃ |

Os outros seis ficaram identificados mas sem números: o **Sulfacid** é o corretor acidificante da
Timac (complexos EQM20 e LCN, bilha de 30 kg) e a página portuguesa não declara a composição — a
ficha do «Sulfacid LCN» do Uruguai dá 15-0-0 (41), outro país e outra designação; o **Co-actyl** é o
CO-ACTYL H da Timac, fertilizante de base orgânica indicado para pomóideas, também sem composição
publicada; e do **Azuflow**, **Nitroshot**, **Rotex** e do ferro quelatado não há ficha nenhuma na
net. Estes seis entram em quantidades pequenas: mesmo pelo seu valor mais provável mudam as contas
abaixo em cerca de 3 kg de N/ha, a não ser na Terra do Vale (uns 10, pelo Azuflow).

### 7.2 O azoto de 2023

| Parcela | N | P₂O₅ | K₂O | SO₃ | t/ha | kg de N por tonelada |
|---|---|---|---|---|---|---|
| Terra do Vale | 74,5 | 3,4 | 11,3 | 194 | 12,0 | 6,2 |
| Torneiro | 74,3 | 9,2 | 30,8 | 160 | 31,9 | **2,3** |
| Barroncão | 74,1 | 8,8 | 29,3 | 161 | 17,6 | 4,2 |
| Água Tinta | 61,6 | 7,6 | 25,5 | 132 | 14,3 | 4,3 |
| Tanoeiro | 42,5 | 4,5 | 14,9 | 96 | 8,1 | 5,3 |
| Casal | 23,7 | 4,0 | 13,4 | 45 | 4,7 | 5,0 |

(kg por hectare. As parcelas que apontaram o Excelis em litros — Água Tinta, Tanoeiro, Casal e Terra
do Vale — ficam por baixo do real, porque a Timac vende a gama ao quilo e falta a densidade do rótulo.)

**E aqui a correlação cai.** Três parcelas levaram o mesmo azoto — **74 kg/ha** na Terra do Vale, no
Torneiro e no Barroncão — e deram **12,0, 31,9 e 17,6 t/ha**. Mesmo azoto, duas vezes e meia a
diferença. Entre as seis parcelas, os t/ha contra o N/ha dão r = 0,72, contra os r = 0,83 do número de
aplicações: o que acompanha a colheita é a **frequência da rega fertilizada**, não a quantidade de
adubo. E o próprio sinal pode estar ao contrário — rega-se mais vezes onde há mais fruta.

O eficiente do pomar é o Torneiro: **2,3 kg de N por tonelada de pera** contra 6,2 na Terra do Vale,
quase o triplo pela mesma fruta.

**O enxofre é a outra metade da história.** O Novatec traz 60 % de SO₃, e com o Sulfacid e o Azuflow
por cima isto é um **programa de acidificação**: de 18 kg de S/ha no Casal a 78 na Terra do Vale. Faz
sentido com águas alcalinas (é o que o rótulo do Sulfacid diz tratar), mas é muito enxofre para um
pomar — vale a pena ver o pH do solo e da água de rega ao lado destes números.


## Limites desta análise

- **11 anos são poucos.** Correlação não é causa. O frio e o fogo explicam 78 % da variação, o que
  deixa 22 % para tudo o resto (carga do ano anterior, poda, rega, nutrição, idade das árvores).
- **O clima de 2016 a 2024 é reanálise, não a estação.** Validado para o frio e para o fogo, mais
  fraco no pedrado.
- **As datas de floração de cada ano foram lidas das notas** («plena floração», «50 % de flor
  aberta», «35 % F2»). Onde a nota não é clara, a janela é um palpite informado.
- **Os anos de fogo foram identificados pelas notas**, não por observações registadas. A app tem
  agora registo de observações; daqui para a frente isto deixa de ser interpretação.
- As produções de 2016 a 2025 são totais por parcela; só 2026 tem entregas uma a uma.
- **As séries finas de calibre são de cinco ou seis frutos** (2023 em três parcelas, 2024 na Terra do
  Vale). Chegam para validar a curva, para ver a dispersão e para estimar a carga; não chegam para
  comparar parcelas com confiança estatística.
- **O número de frutos por hectare é estimado**, não contado: sai dos quilos a dividir pelo peso
  previsto. Um erro de 10 % no peso é um erro de 10 % na carga.
- **As unidades fertilizantes de 2023 contam só três dos nove produtos** (os que têm ficha), e as
  parcelas que apontaram o Excelis em litros ficam por baixo do real enquanto faltar a densidade.
