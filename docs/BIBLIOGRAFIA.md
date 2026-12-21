# Bases científicas dos modelos da AppRocha

Revisão feita a 16-12-2026. Para cada modelo: o que a app faz, o estado da verificação e as fontes.
Estado: **confirmado** (os valores batem com a fonte), **corrigido** (mudado nesta revisão), **por validar** (falta a fonte primária ou calibração local).

O cartão «Bases científicas» na página Modelos de risco (`FONTES` em `js/modelos.js`) resume esta lista.

## Doenças

### Pedrado (*Venturia pirina*) — confirmado
- Horas mínimas de folha molhada para infeção por ascósporos: 27, 15, 13, 11, 10, 9 e 9 h a 4, 8, 10, 12, 15, 20 e 25 °C. É exatamente a tabela `P.pirina`.
  Villalta, O., Washington, W.S., Rimmington, G.M., Taylor, P.A. (2000). Effects of temperature and leaf wetness duration on infection of pear leaves by *Venturia pirina*. *Australian Journal of Agricultural Research* 51: 97–106. https://doi.org/10.1071/AR99068
- Frutos: Spotts, R.A., Cervantes, L.A. (1991). *Plant Disease* 75: 1204–1207.
- Interrupções da molhagem reduzem as lesões: Villalta et al. (2000), *Australasian Plant Pathology*.
- Prática no Oeste: Sobreiro (Unirocha, 2001), repositório do IPCB.

### Fogo bacteriano (*Erwinia amylovora*) — confirmado
- Maryblyt (Steiner, 1990; Lightner & Steiner, 1992). Com flores abertas, há infeção quando se juntam as seguintes condições:
  - EIP ≥ 100, isto é, 198 graus-hora acima de 65 °F, o que dá 110 graus-hora acima de 18,3 °C (o valor de `P.fogo.eip`);
  - molhagem: chuva ≥ 0,25 mm ou orvalho, ou chuva ≥ 2,5 mm na véspera;
  - temperatura média ≥ 15,6 °C.
- Fontes:
  - MSU Extension, *Understanding the fire blight model on the Enviro-weather web site*: https://www.canr.msu.edu/news/understanding_the_fire_blight_model_on_the_enviro_weather_web_site
  - UC IPM, Fire blight: https://ipm.ucanr.edu/DISEASE/DATABASE/fireblight.html
- Nota: no Maryblyt 4.x a janela do EIP conta-se em graus-dia (80 GD > 4,4 °C na macieira; 120 na pereira, segundo a UC IPM). A app usa os últimos 4 dias, como a versão de Enviro-weather.
- Guia «Medidas para o controlo do Fogo Bacteriano» (DGAV, COTHN, ANP, INIAV, 2025): janela para cortes e produtos.

#### As quatro fases do Maryblyt e porque é que o modelo corre o ano todo
O Maryblyt não é só o modelo da floração: prevê quatro tipos de fogo bacteriano, cada um com o seu
contador de graus-dia (os valores originais são em °F; entre parênteses a conversão usada na app).

| Fase | O que prevê | Acumulado |
|---|---|---|
| *Blossom blight* | infeção das flores abertas | EIP ≥ 100 (110 GH > 18,3 °C em 4 dias) + molhagem + T média ≥ 15,6 °C |
| *Canker blight* | sintomas nos cancros do ano anterior | atividade a 130 GD > 55 °F (72 GD > 12,7 °C); sintomas a 220 GD > 55 °F (122 GD > 12,7 °C), contados da ponta verde |
| *Shoot blight* | sintomas nos rebentos depois de uma infeção | 90 GD > 55 °F (50 GD > 12,7 °C) |
| *Trauma blight* | infeção por feridas (granizo, vento forte, geada tardia) | só conta depois de 300 GH > 18,3 °C acumulados; sintomas 103 GD > 55 °F (57 GD > 12,7 °C) depois da infeção |

Fontes das fases: Steiner & Lightner, *Maryblyt 4.3 user manual*; NC State Extension, *Fire blight of apple and pear*;
Turechek & Biggs (2015), *Maryblyt revisited*; Acta Horticulturae 273 (1990).

Em Portugal a bactéria **não desaparece no inverno**: o Boletim Técnico INIAV 02/2024 (*Fogo bacteriano
das rosáceas*) diz textualmente que «a bactéria mantém-se ativa nos ramos dos hospedeiros infetados ao
longo do ano em Portugal» e que os cancros são a principal fonte de inóculo das infeções secundárias da
primavera. O ciclo descrito é: inverno — os cancros evoluem; primavera — exsudado e aborto floral;
verão — novo exsudado; outono — cancros e necrose dos rebentos. A entrada faz-se pelos gomos, estomas,
lentículas, hidátodos e feridas pequenas, levada pela chuva, pelos insetos e pelo vento. A 'Rocha' é
mais suscetível do que as outras variedades portuguesas. Os antibióticos não são permitidos; a poda
faz-se 50 cm abaixo dos sintomas, com desinfeção dos cortes a cobre e das ferramentas com hipoclorito
de sódio a 10 %, e as operações culturais só com tempo seco.

Por isso o modelo da app corre **todo o ano**, em três fases (`faseFogo`):
- **floração** (de 3 dias antes do início da floração a 14 dias depois do fim): as 3 condições do
  Maryblyt com flor aberta — 3 condições = infeção, 2 = atenção;
- **rebentos e feridas** (da ponta verde a 30 de novembro): sem flor o Maryblyt não prevê infeções novas
  por si, é preciso uma ferida. As condições favoráveis sozinhas **não dão alerta**, só informam (na
  prática juntavam-se em 56 % dos dias de abril a novembro em Lamas, o que tornaria o aviso inútil).
  O alerta vem do acidente: granizo ou vento forte (risco alto) ou feridas frescas dos trabalhos
  registados no caderno de campo — poda, monda, enxertia, colheita — nos 3 dias anteriores (atenção);
- **cancros (repouso)**: sem infeções novas, mas com a bactéria ativa nos cancros; é a altura das podas
  sanitárias, com a janela de tempo seco que a app calcula (`janelaCorte`).

Limiares do vento: o Maryblyt conta como trauma o granizo e o vento acima de ~30 mph (50 km/h). A app usa
50 km/h nas rajadas previstas e nas medidas (campo `g`, agora gravado pelo `sync.py` da WU
`windgustHigh` e da Ecowitt `wind_gust`). Nas estações que só guardaram a **média horária** usa-se
25 km/h, porque a média de uma hora fica muito abaixo da rajada: em Lamas, em 713 dias, a mediana do
máximo horário foi 4,8 km/h, o percentil 99 foi 20,9 km/h e o máximo absoluto 32,2 km/h — com o limiar de
50 km/h nunca haveria trauma nos dados antigos.

#### Validação no pomar: a duração da floração é que manda (2025 vs 2026)
Observação do produtor: **2025 foi a pior floração de sempre**, sobretudo nas últimas flores, com uma
floração de mais de um mês; **2026 teve uma floração de cerca de uma semana e muito menos infeções**,
embora ainda com estragos.

Só com o tempo, o modelo diz o contrário: entre 15/03 e 15/05 houve **4 dias com as 3 condições do
Maryblyt em 2025 e 7 em 2026**. Com a duração real da floração a conta inverte-se e passa a bater
certo com o que se viu:

| Ano | Floração | Duração | Dias de infeção com flor aberta |
|---|---|---|---|
| 2025 | 28/03 a 02/05 | 36 dias | **4** (10, 11 e 12/04 e **29/04**) |
| 2026 | 02/04 a 09/04 | 8 dias | **1** (06/04) |

Os cinco dias de infeção de 19 a 28/04 de 2026 caíram fora da floração e não deram infeção floral. E o
dia 29/04 de 2025 é precisamente o caso das «últimas flores»: já com o inóculo dos dias 10 a 12 ao
lado. É o mesmo mecanismo descrito por Ahn & Yun (2021), citados no Fire4CAST: floradas longas ou
desencontradas aumentam muito o número de dias com flor aberta, e as primeiras flores infetadas servem
de fonte de inóculo às últimas.

Por isso a app passou a aceitar as **datas fenológicas observadas ano a ano** (`fen_<estado>_<ano>`, em
Definições), que mandam sobre as médias do INIAV, e mostra na página Modelos o cartão «Floração e fogo
bacteriano, ano a ano», com a duração e os dias de infeção que calharam dentro dela. Durante a
floração, a partir dos 21 dias, o texto do modelo avisa que a floração se está a arrastar.

- Ahn, M., Yun, S. (2021). Application of the Maryblyt model for the infection of fire blight on apple
  trees at Chungju, Jecheon, and Eumsung during 2015–2020. *Plant Pathology Journal* 37(6): 543–554.

#### Fire4CAST — implementado, com limiar calibrado ao pomar
McGuire, D., Pinto, F., Costa, T., Cruz, J., Sousa, R., Leão de Sousa, M., Martins, C.,
Gama-Carvalho, M., Tenreiro, A., Tenreiro, R., Cruz, L. (2024). *Fire4CAST – a new integrative
epidemiological forecasting model for the accurate prediction of infection risk and effective control
of fire blight in* Pyrus *orchards*. *Journal of Plant Pathology* 106: 953–966.
https://doi.org/10.1007/s42161-024-01622-2 · Código: https://github.com/GamaPintoLab/fire4cast

Modelo português do INIAV/BioISI/COTHN, treinado em dois pomares de 'Rocha' em Alcobaça (Quinta Nova e
Vieira Natividade) entre 2019 e 2022, com 440 amostras de 11 árvores por pomar, de fevereiro a junho.
As amostras foram analisadas por isolamento, PCR, qPCR e citometria de fluxo imuno-marcada (IFCM), que
distingue células vivas, viáveis não cultiváveis e mortas. Pontos que interessam à app:

- A bactéria está **ativa no inverno**: as populações viáveis foram detetadas de fevereiro em diante e
  tiveram o máximo em **abril**, à saída da dormência, muito antes do período de floração.
- O **estado fenológico não foi selecionado** como variável preditiva: dos 40 agregados, só 2 e 4
  caíram no início e no fim da floração, e o modelo funciona sem ele. É o argumento mais forte para o
  modelo da app correr o ano todo.
- Desempenho nos mesmos pomares: Fire4CAST precisão 0,70 e sensibilidade 0,78; **Cougarblight 0,40 e
  0,67; BIS98 0,43 e 0,33**. Os modelos convencionais, que o COTHN corre desde 2013, têm pouca
  exatidão para a realidade portuguesa.
- Com 2 ou mais regras positivas a precisão sobe para 0,82 mas a sensibilidade cai para 0,50; os
  autores preferiram 1 regra, porque o modelo é de prevenção.
- O alarme é de **transmissão da bactéria** (mais árvores positivas do que na colheita anterior), não
  de sintomas.

Regras (`rulemat4.csv`), com as variáveis somadas em 4 dias (o próprio e os 3 anteriores); temperaturas
em °C, humidade em %, vento em m/s, chuva em mm e radiação em W/m², todas médias diárias exceto a chuva:

| Regra | Limiares | Precisão |
|---|---|---|
| tmed + hr | 48,19 e 335,13 | 0,75 |
| tmed + chuva | 68,33 e 0,2 | 0,83 |
| hr + chuva | 292,31 e 25,9 | 0,75 |
| hr + vento | 331,25 e 3,2 | 0,80 |
| hr + rad | 321,38 e 570,84 | 0,75 |
| vento + chuva | 5,56 e 4,0 | 0,75 |
| chuva + rad | 3,0 e 550,84 | 0,75 |
| tmin + tmax | 38,31 e 78,05 | 0,83 |

As três regras que ficaram com precisão 0 no treino (tmed+vento, tmed+rad, vento+rad) são descartadas,
como no código dos autores.

**Porque é que o limiar dos autores não serve aqui.** Com 1 regra positiva o alarme dispararia em
**97 % dos dias de fevereiro a junho em 2025 e 91 % em 2026** — o mesmo problema da estenfiliose. Duas
razões: este sítio é mais húmido do que Alcobaça (as regras com `hr` são as que mais disparam), e a
radiação que as estações guardam é o **máximo de cada hora** (WU `solarRadiationHigh`) e não a média do
dia, o que inflaciona as duas regras com `rad`. Por isso a app usa o **número de regras positivas como
índice de 0 a 8**. Em 709 dias deste pomar: p50 = 2, p75 = 3, p90 = 4, p95 = 5, máximo 7. Os limiares
são **4 (atenção)** e 5, e no repouso o nível fica sempre em atenção, nunca em risco alto — não há
tratamento a fazer no inverno, há vigilância e poda sanitária. Em dezembro o índice é tipicamente 0 ou 1
e em março-junho 3, com picos de 5 a 6, o que acompanha bem o ciclo descrito pelo INIAV.

Limitação conhecida: nos dias de previsão não há vento nem radiação, por isso só podem disparar as
regras de temperatura, humidade e chuva.

### Estenfiliose (*Stemphylium vesicarium*) — por validar
- A app usa um índice simplificado com a estrutura do BSPcast:
  - risco diário a partir das horas de molhagem e da temperatura média nesse período;
  - acumulado de 3 dias.
  Os coeficientes da equação original não foram usados.
- BSPcast:
  - Montesinos, E., Moragrega, C., Llorente, I., Vilardell, P., Bonaterra, A., Ponti, I., Bugiani, R., Cavanni, P., Brunelli, A. (1995). Development and evaluation of an infection model for *Stemphylium vesicarium* on pear based on temperature and wetness duration. *Phytopathology* 85: 586–592.
  - Ensaios com temperaturas de 5 a 30 °C e 0 a 24 h de molhagem. O ótimo é cerca de 21 °C nas folhas e 22,6 °C nos frutos, com mais de 24 h de molhagem.
- Limiar de tratamento: risco acumulado de 3 dias **CR ≥ 0,4** (Llorente et al., 2000, *Plant Disease*), com 25–50 % menos tratamentos. Na versão revista usa-se o risco diário Rm ≥ 0,2 e conta-se a humidade relativa nas interrupções da molhagem, mas não melhorou o controlo (Llorente et al., 2011).
- Molhagem interrompida ≥ 3 h com humidade baixa corta a infeção: Llorente & Montesinos (2002).
- Falsos alarmes quando há pouco inóculo: modelo de esporos BSPspor (Rossi et al., 2005/2006).
- Revisão: Llorente, I. et al. (2012). An update on control of brown spot of pear. *Trees* 26: 239–245. https://link.springer.com/article/10.1007/s00468-011-0607-1
- Clima e epidemiologia: *European Journal of Plant Pathology* (2026). https://link.springer.com/article/10.1007/s10658-026-03336-w
- Oeste:
  - Pereira, C.R. (2022). *Doença das manchas castanhas da pereira 'Rocha': resultados parciais obtidos no âmbito do Grupo Operacional Protecestenfilio e ensaios de patogenicidade com Stemphylium vesicarium e Alternaria sp.* Dissertação de mestrado, ISA/ULisboa (orientação: Cecília Rego). https://repositorio.ulisboa.pt/handle/10400.5/29554 — lida na íntegra a 16-12-2026.
    - Confirma os parâmetros da app: infeção entre 20 e 25 °C com 6 h de molhagem (Llorente & Montesinos, 2006); ótimo de 22,6 °C nos frutos e 21,1 °C nas folhas; conídios germinam entre 15 e 32 °C. Sousa et al. (2004) indicam 4 h, valor mais exigente que o da app.
    - Pseudotecas: maturação e libertação dos ascósporos com ótimo de 10 a 15 °C e HR acima de 96 %; a chuva desencadeia a esporulação e o vento dispersa. Conídios de abril a novembro, máximo de julho a setembro.
    - **Ensaios de campo (6 pomares do Oeste, 4 anos):** nem a remoção do material vegetal do solo, nem os agentes de controlo biológico (Micoplas+VIT-ORG, MyrN, Condor Shield), nem os biocidas no solo (FRUITCARE, fosfato de amónio+ureia, lixívia) reduziram de forma clara o inóculo ou a incidência. Resultados muito variáveis entre anos e pomares; a idade do pomar, o histórico e o tempo pesaram mais.
    - **A doença é provavelmente um complexo com *Alternaria* sp.:** em peras Rocha destacadas, isolados dos dois géneros deram sintomas iguais e característicos. Espera-se que a *Alternaria* ganhe peso com o aumento da temperatura, pelo que os produtos devem ter eficácia nos dois.
    - Na app: ficha da doença matizada (a luta biológica do boletim INIAV não teve confirmação em campo no Oeste) e nota sobre o complexo com *Alternaria*.
    - Não traz as equações do BSPcast.
  - Santos (2019, ISA): https://repositorio.ulisboa.pt/handle/10400.5/18392
  - Diogo, E., Leão, M., Sánchez, C., Sousa, R. (2024). *Estenfiliose da pereira*. Boletim Técnico INIAV n.º 03/2024 (outubro). https://iniav.pt/images/Noticias/2024-BT-03-Estenfiliose.pdf
    - Confirma os parâmetros da app: ótimo de 20–25 °C e **mínimo de 6 h de molhagem** (`P.stemph`). A Rocha é medianamente sensível.
    - Ciclo: ascósporos de fevereiro a junho (infeções primárias); conídios de abril a setembro, sobretudo em julho–setembro, a principal fonte de inóculo.
    - Perdas médias de 15 % da produção nacional, que no pomar podem passar dos 90 % (Azevedo, 2024).
    - Não há fungicidas curativos: tratar preventivamente, quando o BSPcast indicar, e alternar modos de ação. O BSPcast reduz tratamentos sem perder eficácia, exceto em pomares com histórico de incidência alta.
    - Medidas culturais: drenagem, poda em verde, adubação equilibrada, pH 6–7 e MO 2–3 %, estrumes só até ao fim de dezembro, corte da erva a 5–10 cm logo após os tratamentos, enrelvamento com leguminosas.
    - Luta biológica: *Trichoderma* ou *Bacillus* no solo, de dezembro a fevereiro.
    - Na app: alargada a ficha da doença e criado o comentário de inverno `cInoculo` (comentarios.js).
    - Não traz as equações do BSPcast.
  - Azevedo (2024). *Estenfiliose – a estratégia de luta*. COTHN. https://www.cothn.pt/
- Llorente, I., Moragrega, C., Ruz, L., Montesinos, E. (2012). An update on control of brown spot of pear. *Trees* 26: 239–245. https://doi.org/10.1007/s00468-011-0607-1 — lido a 16-12-2026. Dá a **estrutura** do BSPcast, não os coeficientes:
  - condições ótimas: **mais de 24 h de molhagem contínua a 22,5 °C**;
  - a duração diária da molhagem e a temperatura média durante a molhagem dão uma severidade diária, convertida num **risco diário relativo R (0 a 1)**;
  - **CR = soma de R dos últimos 3 dias**, calculado de 24 em 24 h, e é o CR que serve de limiar de tratamento;
  - **CR = 0,4 ou 0,5** é o limiar usado em Espanha e Itália, em pomares de pressão moderada; dá 30–40 % menos tratamentos com a mesma eficácia, mas não chega sob pressão alta;
  - um período de molhagem considera-se interrompido se a interrupção durar **3 h ou mais com humidade baixa** (Llorente & Montesinos, 2002);
  - a versão revista (R diário em vez de CR) não melhorou o controlo (Llorente et al., 2011);
  - não há fungicidas curativos: depois de os conídios germinarem, as SV-toxinas já foram libertadas;
  - PAMcast: maturação das pseudotecas por graus-dia de base 0 °C com humidade alta; quase todas maduras aos **750 graus-dia**; a libertação liga-se à chuva ou orvalho forte. **Ainda não implementado** — falta saber a data de início da acumulação.
- **Implementado na app a 16-12-2026:** `stemHoras` (molhagem contínua que atravessa a meia-noite, cortada por 3 h secas com HR < 80 %), `stemR` (R de 0 a 1, ótimo 24 h a 22,5 °C, mínimo 6 h) e CR de 3 dias.
- **Calibração local.** No histórico da ILAMAS7, estimar a molhagem com HR ≥ 90 % deu 11 a 14 h por dia em média e um CR acima de 0,4 em cerca de 3 dias em cada 4 entre abril e agosto. Quando a cobertura do sensor é insuficiente, `stemLim()` usa os percentis 75 e 90 do pomar nos últimos 400 dias (abril a agosto, mínimo de 60 dias, nunca abaixo de 0,4 e 0,8). Com pouco histórico, os valores de referência são provisórios.
- **Sensor Ecowitt.** Há deteção por estação do canal de humectação. O cartão mostra o valor instantâneo e assinala como antigas as leituras com mais de 90 minutos. A série horária guarda o máximo observado em cada hora de Lisboa. Uma hora conta como molhada com leitura ≥ 15 % ou precipitação ≥ 0,2 mm. Na falta de leitura, usa-se a HR ≥ 90 % ou a precipitação. Uma leitura de 0 % é válida.
- **Cobertura.** O sensor contribui desde a primeira hora medida, mas os limiares de referência de 0,4 e 0,8 só passam a valer quando **um único canal cobrir 90 % das horas dos últimos 400 dias** — a mesma série de onde saem os percentis locais. Setenta e duas horas de sensor não tornam medida a série toda: o gráfico mostra 14 dias passados e 7 de previsão, e os outros 398 dias continuam contados pela HR ≥ 90 %, onde o 0,4 dispara em 3 dias de cada 4. A previsão, os exemplos e o CSV genérico não contam para a cobertura, e exige-se **um canal só** porque duas sondas em sítios diferentes do pomar não se comparam ao mesmo limiar. Os 15 % e a fração de cobertura precisam de verificação em campo; **a fração é uma decisão do produtor**, não um valor da bibliografia.
- **Para validar.** Comparar as leituras com as observações da folha e obter as equações de Montesinos et al. (1995) junto do INIAV ou do COTHN para substituir a aproximação de R.
- **API V3 da Ecowitt.** [Tempo atual](https://doc.ecowitt.net/device-data-api/getting-device-real-time-data.html), [grupos disponíveis](https://doc.ecowitt.net/device-data-api/get-available-device-history-data-groups.html) e [histórico](https://doc.ecowitt.net/device-data-api/getting-device-history-data.html).
- A indicação de colocação anterior aponta para o interior da copa, à altura dos frutos, virado a norte e inclinado 30–45°. Confirmar com o manual do sensor.

## Pragas

### Bichado (*Cydia pomonella*) — corrigido
- Graus-dia com limiares de 10 °C e 31,1 °C, corte horizontal, contados a partir do biofix (1.ª captura continuada na armadilha sexual).
  - UC IPM, Codling moth: https://ipm.ucanr.edu/weather/phenology-models-description/codling-moth/
  - WSU, modelos preditivos: https://treefruit.wsu.edu/predictive-models/
- Fases (tabela da MSU em graus-dia °F, base 50 °F, convertida para °C, ×5/9):

  | Fase | °F | °C |
  |---|---|---|
  | Início da eclosão, 1.ª geração | 250 | 139 |
  | 20 % da eclosão | 350 | 194 |
  | Pico da eclosão | 500–650 | 278–361 |
  | Início do 2.º voo | 1060 | 589 |
  | Início da eclosão, 2.ª geração | 1250 | 694 |
  | Pico do 2.º voo | 1600 | 889 |

  Fonte: MSU Extension, *Codling moths: thinking about Enviro-weather model…*: https://www.canr.msu.edu/news/codling_moths_thinking_about_enviro_weather_model_and_hot_and_cold_temperat
- **Correções desta revisão:**
  - o 2.º voo passou de 556 para 589 GD;
  - o limiar superior passou de 31 para 31,1 °C;
  - saíram o «3.º voo» (1111 GD) e a «eclosão da 3.ª geração» (1250 GD), que não tinham fonte. A 3.ª geração depende do ano e do local.
- O biofix também pode ser dispensado e contar-se desde 1 de janeiro (Jones et al., 2008, *J. Econ. Entomol.* 101: 1651; biofix médio aos 96 GD). Fica como alternativa a estudar.

### Psila (*Cacopsylla pyri*) — por validar
- A app mostra os graus-dia desde 1 de janeiro com base 5,5 °C. Não encontrámos fonte para os 5,5 °C.
- Valores publicados para *C. pyri*, muito variáveis:
  - ovo com 4,1 °C e 164 GD, e ninfa com 4,3 °C, em estudo de campo;
  - 3,5 °C no modelo do FruitWeb (baseado em Schaub et al., 2005);
  - 11,3–12,4 °C em estudos de laboratório.
- Modelo fenológico: Schaub, L., Graf, B., Butturini, A. (2005). Phenological model of pear psylla *Cacopsylla pyri*. *Entomologia Experimentalis et Applicata* 117: 105–111. Resumo em francês: https://www.revuevitiarbohorti.ch/wp-content/uploads/2008_02_f_955.pdf
- Avaliação recente: Reeves et al. (2025), *Journal of Pest Science*: https://centaur.reading.ac.uk/120944/2/Reeves%20et%20al.%202025%20J.%20Pest%20Sc..pdf
- **Para validar:** usar o modelo de Schaub et al. (2005), com os seus limiares e somas por estado. Até lá, o valor serve só para comparar anos e deve ser sempre lido com as observações de posturas e ninfas.

## Rega

### ET₀ — corrigido
- Antes: Hargreaves-Samani, que usa só temperaturas. Em Portugal funciona bem quando calibrado localmente (Andrade & Ventura, 2024, *Finisterra*: https://revistas.rcaap.pt/finisterra/article/view/33850), mas subestima no litoral.
- Agora: o balanço hídrico de 7 dias usa a ET₀ de **Penman-Monteith (FAO-56)** calculada pela Open-Meteo com temperatura, vento, humidade e radiação (`sync/forecast.py`, `config/previsao.e0p`). O Hargreaves fica só como recurso. https://openmeteo.substack.com/p/reference-evapotranspiration-for
- Allen, R.G., Pereira, L.S., Raes, D., Smith, M. (1998). *Crop evapotranspiration*, FAO Irrigation and Drainage Paper 56. https://www.fao.org/4/x0490e/x0490e00.htm

### Kc da pereira — por validar
- A app usa Kc mensais de 0,45 (março) a 1,10 (julho e agosto).
- O FAO-56 dá valores para «Apples, Cherries, Pears»: Kcb, no Quadro 17, entre 0,90 e 1,15 a meio do ciclo, conforme o enrelvamento. Falta conferir o Quadro 12 com o documento original.
- **Para validar:** curva do Kc com as datas da fenologia da Rocha e o enrelvamento do pomar.

## Frio e fenologia

### Necessidade de frio — confirmado
- Três modelos:
  - horas entre 0 e 7,2 °C: 500–550 h (Couto, 1979; Caderno de Especificações da Pera Rocha do Oeste);
  - Utah (Richardson et al., 1974);
  - Dinâmico (Fishman & Erez, 1987), com 30 porções por omissão: a mediana para pereira (Fernandez et al., 2021, *Agricultural and Forest Meteorology*).
- Na região da Rocha o frio é muitas vezes insuficiente, e os modelos Utah e de horas de frio ajustam-se mal ao clima mediterrânico (ISHS, *Acta Horticulturae* 671). Por isso o Modelo Dinâmico é a referência do Painel.
- Projeções para Portugal: Fraga & Santos (2021), *Frontiers in Plant Science* 12: 689121. https://www.frontiersin.org/articles/10.3389/fpls.2021.689121
- Outro estudo indica 43,9–49,2 porções para pereira, sem dizer a cultivar (*Agronomy* 13: 518, 2023). Se a floração vier antes do que a app prevê, baixar a necessidade em Definições.

### Fenologia — confirmado (dados locais)
- Datas médias de 1995–2018 do INIAV (Quinta Nova, Alcobaça): início da floração ≈ 30/03, plena floração ≈ 10/04. Podem ser ajustadas em Definições.

### Calibre — por validar
- A taxa de 0,053/dia (média de 12 pomares do Oeste) precisa da referência exata. Ganha precisão com as medições do próprio pomar.

## Confirmação no pomar (lembretes de observação)

O modelo diz onde houve condições de infeção; só a observação diz se a infeção aconteceu.
A app passa a pedir essa confirmação no dia em que os sintomas deviam ver-se, e guarda a
resposta — incluindo o "não vi nada", que é o que permite perceber se os limiares estão
a dar alarmes a mais.

| Doença | Janela usada (dias após a infeção) | Base |
|---|---|---|
| Pedrado | 8 a 18 | Incubação da *Venturia* depende muito da temperatura (na *V. inaequalis*, cerca de 9–17 dias aos 10 °C e 8–10 dias aos 20 °C). Usa-se um intervalo largo e o limite de cima leva folga. **A afinar com as observações deste pomar.** |
| Estenfiliose | 5 a 14 | As lesões da *S. vesicarium* aparecem poucos dias depois da infeção, mais depressa do que no pedrado (literatura do BSPcast, Llorente & Montesinos). **A afinar.** |
| Fogo bacteriano | data calculada | O próprio Maryblyt prevê os sintomas com 103 graus-dia acima de 55 °F (57 GD acima de 12,7 °C) desde a infeção — é a data que a app usa (`dataSint`), com 10 dias de margem. |

Notas de implementação (`episodios`, `lembretes`, `confObs` em `js/modelos.js`):
- Dias de infeção seguidos juntam-se num episódio (intervalo ≤ 2 dias, máximo 5 dias), para
  não haver um lembrete por cada dia de chuvada.
- O lembrete desaparece quando há uma observação dessa doença dentro da janela, quando é
  dispensado (fica em `config.lembVisto`) ou passados 7 dias de folga.
- `confObs` conta, por doença e por ano, as infeções com janela já fechada e o que se
  observou: com sintomas, sem sintomas, ou por ver. É esse quadro (página Modelos) que
  há de justificar mexer nos limiares — como já se fez com o `stemLim` e o Fire4CAST.

As janelas de incubação do pedrado e da estenfiliose são, para já, intervalos práticos e
largos: valem como lembrete, não como previsão. Devem ser estreitadas (ou corrigidas) com
dois ou três anos de observações registadas, e a referência exata para a *V. pirina* e para
a *S. vesicarium* fica por confirmar.

## O que falta e ideias úteis com base científica
1. BSPcast com as equações originais (Montesinos et al., 1995) e o limiar CR ≥ 0,4.
2. Modelo da psila de Schaub et al. (2005), com a distribuição dos estados das 1.ª e 2.ª gerações.
3. Bichado sem biofix, desde 1 de janeiro (Jones et al., 2008), para quem não tem armadilha.
4. Calibrar o Hargreaves com a Penman-Monteith dos dias com os dois valores, para os anos antigos do histórico.
5. Comparar os alertas da app com as circulares da Estação de Avisos (DRAP LVT/Centro) de cada campanha.
6. Referência exata da incubação do pedrado na *V. pirina* e da estenfiliose, para estreitar as janelas dos lembretes de observação.
