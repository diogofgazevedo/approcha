# Histórico do caderno de campo (2016–2026)

O `historico.json` (privado, no computador do dono; fora do repositório desde 22-12-2026) vem dos 12 ficheiros Excel do caderno de campo — `Tratamentos2016.xlsx`
a `Tratamentos2026.xlsx`, mais `Tratamentos2024.2.xlsx`. Este documento diz o que foi feito a esses
dados, porque a conversão não é óbvia e um dia alguém vai querer conferir.

## O que entrou

| | |
|---|---|
| Tratamentos | 455, de 17-04-2016 a 20-07-2026 |
| Linhas de produto | 2623 |
| Medições de calibre | 99 (uma por parcela à importação) |
| Adubos e adjuvantes criados | 94 |

Ficaram de fora, por decisão do produtor: as folhas `Vinha` (não é pereira) e, para já, as folhas
`Fertirrega*` (só cobrem 2017–2021), `Adubação` (só 2020) e `Produção` (sem datas, só totais por parcela).

## Regras da conversão

**Datas.** Além das datas normais, o caderno tem datas escritas à mão: `27-28/03/2018` (dois dias),
`19/03/2019 (Terça-Feira)`, `24/04/2024 - 7/5/2024`, `20-01/01-03-2019`. Fica a primeira data e o
intervalo vai para as notas. Sem isto perdiam-se 73 tratamentos — a campanha de 2018/19 ficava com 5.

**Um tratamento por conjunto de parcelas.** No caderno, a data escreve-se uma vez e por baixo podem vir
dois tratamentos do mesmo dia em pomares diferentes, com misturas e caldas diferentes — a 6-02-2025 o
Casal Velho, o Tanoeiro, a Terra do Vale, o Pomar, o Américo e o Torneiro levaram óleo, cobre e TDZ, e a
Água Tinta e os Montes Claros levaram só óleo e cobre. Cada um é um tratamento: 92 datas têm mais do que
um. Sem isto ficavam fundidos num só, com os produtos repetidos e as voltas por parcela erradas.

**Ficheiros repetidos.** Os cadernos antigos foram arrastados para os novos: 2024 está inteiro em dois
ficheiros, 2022 em quatro. Fica a versão com mais informação; o resto é saltado (mesma data, mesmas
parcelas e mesmos produtos).

**Parcelas.** Os nomes do caderno não são os da app:

| No caderno | Na app |
|---|---|
| Montes Claros | Barroncão |
| Casal Novo | Terra do Poço |
| Casal Velho | Casal |
| Água Tinta | Agua Tinta |
| Américo, Pomar Américo | Pomar do Américo |

«Todos» são as parcelas que já existiam naquela data: a Terra do Poço entra a 07-03-2022 e o Pomar do
Américo a 18-01-2022, que é quando aparecem pela primeira vez. «Todos excepto o Casal Velho» tira o Casal.

**Doses.** Quase tudo vem por 100 L. Onde o caderno escreve o volume do depósito (`450 mL/350 L`) a dose
é convertida para hectolitro e a forma original fica na nota da linha. As doses por hectare ficam por hectare.

**Volume de calda.** 1000 L/ha quando o caderno nada diz, que é o que se pratica no pomar; onde está
escrito outro valor fica esse. Nos herbicidas, 300 L/ha.

**Estados fenológicos.** A escala do caderno é a da APAS (MOD208) para pereiras, a mesma que a app passou
a usar. Letras compostas («D3-E-F1», «F2/G/H») ficam pela primeira, com o texto todo nas notas. Nos
cadernos de 2016 a 2018 o estado vinha nas observações («Abrolhamento (C3)») e é lido de lá.

**Calibres.** Os milímetros que aparecem na coluna do estado fenológico («20-25mm», «40-45mm») são o
calibre do fruto à data do tratamento, e vão para «Calibre dos frutos». Às 54 lidas dos Excel
juntaram-se, em dezembro de 2026, as **séries de frutos marcados** dadas pelo produtor: **39 medições
de 2023** (cinco frutos por parcela na Água Tinta, nos Montes Claros e no Casal, de 1 de junho a 31 de
julho) e **6 medições da Terra do Vale de 2024** (seis frutos, de 24 de junho a 24 de julho). Um
registo por data e por parcela, os diâmetros separados por espaços no campo «Diâmetros dos frutos».
São as únicas séries finas que existem — as outras são os intervalos do caderno, para o pomar todo —
e serviram para confirmar a curva de crescimento da app (`CAL.r`); a leitura está em
`docs/ANALISE.md`, pontos 5.1 e 5.2. Três apontamentos da folha de 2023 ficaram nas notas do registo:
a medição de 27 de junho não diz a parcela (os valores e a ordem dos frutos são os do Casal), o fruto
2 da Água Tinta de 17 de julho está marcado com «???» na própria folha, e o fruto 3 do Casal caiu a 24
de julho. Os valores ficam como foram escritos.

**Fertirrega de 2023.** O ficheiro passou a ter `adubacoes`: as **178 aplicações** da folha do
produtor, de 8 de maio a 3 de agosto, em seis parcelas (Montes Claros/Barroncão, Torneiro, Água
Tinta, Tanoeiro, Casal e Terra do Vale). A folha dá o **total aplicado em cada parcela**; no ficheiro
fica a quantidade **por hectare**, com o total e a área nas notas, porque é esse o campo da app. As
aplicações que a folha diz serem «total com o Torneiro» ou «total com os Montes Claros» são repartidas
pelas duas parcelas na proporção da área (1,15 e 0,68 ha) — é assim que os 5 kg de Co-actyl de 8 e 11
de maio dão os 5,46 kg/ha que a própria folha escreve. O Tanoeiro e o Casal regam por setores: cada
aplicação de setor fica com a dose calculada sobre a área toda da parcela, para que a soma do ano
feche. **O ano não vem escrito na folha**: é de 2023, confirmado pelo produtor a 17-12-2026. Duas datas estavam fora de ordem e
ficaram apontadas nas notas: 24/06 no Torneiro entre 21/07 e 25/07, e 30/07 na Terra do Vale entre
27/06 e 05/07. A composição não vem na folha e foi procurada nas fichas dos
fabricantes (17-12-2026): **Novatec Solub BS 21** é 21 % de N (todo amoniacal) + 60 % de SO₃, com DMPP
e um consórcio de *Bacillus* (COMPO EXPERT); **Excelis 6-3-10** é o RHIZOVIT EXCELIS III 6-3-10 da
Timac Agro Portugal, 6 % N + 3 % P₂O₅ + 10 % K₂O; o **sulfato de amónio** é o corrente, 21 % N + 60 %
SO₃. Os outros seis ficaram identificados sem números — o **Sulfacid** é o corretor acidificante da
Timac e o **Co-actyl** é o CO-ACTYL H, de base orgânica, nenhum com composição publicada; do
**Azuflow**, **Nitroshot**, **Rotex** e do ferro quelatado não há ficha na net. Os nove ficam criados
em «Adubos e adjuvantes» com o que se sabe nas notas, e a app calcula as unidades fertilizantes a
partir da composição (`uniAdu`). **Atenção às unidades**: a Timac vende a gama Excelis ao quilo e as
folhas da Água Tinta, do Tanoeiro, do Casal e da Terra do Vale apontam-na em litros — nessas parcelas
as unidades ficam por baixo do real enquanto faltar a densidade do rótulo.

**Produtos.** 265 nomes escritos passam a 186 depois de juntar maiúsculas, acentos e gralhas do mesmo
produto (`Paclote`/`Paclot`/`PACLOTE`, `RAAN`/`RA AN`/`RaaN`, `Microquel Cuaje`/`Cuage`, os quatro modos
de escrever «óleo parafínico»). Nomes diferentes ficam diferentes — a tabela está em
`scratchpad/canon.py` do trabalho de conversão e as regras são as mesmas dos orçamentos: só se junta o
que é claramente o mesmo.

Dos 186, 51 são reconhecidos no catálogo da DGAV e ficam ligados ao APV. 40 são fitofármacos que já não
constam do catálogo de hoje (Polyram, Fox, Insegar, Siroco, Fastac, Dimilin, Bravo, Alliete, Calypso,
Tirame, Delegate, Mancozebe, TOCSIN, Alsystin Max…) ou substâncias escritas como nome (Captana,
Abamectina, Glifosato, Pirimetanil): ficam registados com o nome como foi escrito e marcados `hist`,
para o caderno continuar verdadeiro sem os sugerir num tratamento novo. Os restantes 95 são adubos
foliares, bioestimulantes, correctores e adjuvantes, criados em «Adubos e adjuvantes».

**Inimigo.** O caderno não o escreve. Fica em branco de propósito, para não inventar o que não está lá.

## Produções (`Produção2026.xlsx`, dezembro de 2026)

Duas folhas interessam: **«Produção 2026»**, que tem as entregas de fruta uma a uma (nº, dia, nº do
recibo, parcela, quantidade, palotes) e um quadro «Produção por Pomar» com os totais de 2023 a 2026; e
**«Comparativo»**, com os totais de cada parcela desde 2016. A folha «Vasilhame2021» (guias de taras de
2022) ficou de fora — não é produção.

- **2026 entra só pelas entregas** (36 guias, 102 950 kg, 391 palotes, que batem certo com a coluna de
  2026 do quadro). O total do ano não se grava outra vez, para não contar a dobrar.
- **2016 a 2025 entram pelos totais de cada parcela**, datados de 31 de agosto (`tot:1` no registo).
- **Montes Claros é o Barroncão.** No Excel são duas parcelas (0,53 + 0,62 ha) e na app é uma só, de
  1,15 ha. O quadro «Produção por Pomar» tem, na linha do Montes Claros, uma coluna a mais com a soma
  das duas — é essa que a folha «Comparativo» usa na linha MONTES CLAROS, e é essa que vai para o
  Barroncão (confirmado em 2018: 15 345 + 15 510 = 30 855, e em 2024: 6 445 + 7 265 = 13 710). Em 2016
  e 2017 só existe o valor combinado.
- **Onde as duas folhas se contradizem, fica o maior** (decisão do produtor, 16-12-2026). São gralhas de
  transposição no Pomar Américo: 3 471/3 417 em 2024 e 1 843/1 834 em 2023. Daí 2024 ficar em 83 904 kg
  e 2023 em 75 210 kg.
- **Valores abaixo de 50 kg não criam registo**, como os anos sem produção: são marcas de «ainda não
  dava» (Pomar Américo 2021 e Terra do Poço 2023 estão a 1 kg no Excel) e, se entrassem, punham a
  parcela a contar para a área em produção do ano e baixavam o t/ha sem razão.
- **Por confirmar:** a célula TOTAL de 2024 da folha «Produção 2026» diz 85 850 kg, mais 1 946 kg do que
  a sua própria coluna (83 904). Não há parcela nenhuma por trás desses 1 946 kg, por isso ficou a soma
  das parcelas; o mais provável é ser um total antigo que não foi refeito quando a Terra do Poço passou
  a 1 000 kg (também um valor redondo de mais).

## Composição dos adubos (17-12-2026)

Os 103 adubos e adjuvantes do caderno de campo entraram na app só com o nome, a categoria e o número de
linhas em que aparecem. **O rótulo da embalagem manda sempre**; o que se procurou na net foram as fichas
técnicas dos fabricantes, para quem não tem o saco à mão. Doze produtos ficaram com a composição do
fabricante:

| Produto | Fabricante | Composição da ficha | Linhas no caderno |
|---|---|---|---|
| Microquel Cuaje | Fertinagro Biotech | 6 % N (amoniacal) + 30 % P₂O₅ + 8 % B + 2 % Mo + 2 % aminoácidos livres | 25 |
| Topcal (Microquel Amin Topcal) | Fertinagro Biotech | 10 % CaO + 2 % N (1,2 orgânico) + 6 % aminoácidos livres + 9 % matéria orgânica | 16 |
| Fetrilon Combi 1 | COMPO EXPERT | 3,3 % MgO + 0,5 % B + 1,5 % Cu + 4 % Fe + 4 % Mn + 0,1 % Mo + 1,5 % Zn (EDTA), sem azoto | 27 |
| Combi Stipp (Basfoliar CombiStipp) | COMPO EXPERT | 9 % N nítrico + 15 % CaO + 1 % MgO + 0,2 % B + 0,4 % Mn + 0,01 % Zn | 3 |
| Basfoliar Kelp SL | COMPO EXPERT | *Ecklonia maxima* 48,5 % p/v + 0,49 % N + 0,87 % P₂O₅ + 0,26 % K₂O | 5 |
| Fertileader Elite | Timac Agro | NK(Ca) 9-0-6 + 12 % CaO + 0,2 % B | 10 |
| Prev B2 | Oro Agri | 2,1 % B solúvel, em base de óleo de laranja | 19 |
| Siapton | Isagro / Gowan | 8,5 % N orgânico; aminoácidos totais 49 %, livres 24,4 % | 6 |
| Naturamin WSP | Daymsa | 80 % aminoácidos livres | 5 |
| Inex-A | Cosmocel | tensioativo não iónico (álcoois etoxilados) — molhante, sem valor fertilizante | 44 |
| Novatec Solub BS 21 | COMPO EXPERT | 21 % N amoniacal + 60 % SO₃ (+ DMPP e *Bacillus*) | fertirrega 2023 |
| Excelis 6-3-10 | Timac Agro | 6 % N + 3 % P₂O₅ + 10 % K₂O (Rhizovit Excelis III) | fertirrega 2023 |

Identificados mas sem a tabela de garantias publicada: Fetrilon 13 % (ferro EDTA, o 13 % é o Fe),
Basfoliar Calplus, Basfoliar Fruit e Basfoliar Laranja (gama Basfoliar da COMPO), Goemar BM86 e
BM Engorde (gama Goemar, hoje Timac), Boramin Ca Plus (Biolchim/Rovensa — a ficha que há é a do
Boramin Ca: ~8 % Ca + 0,21 % B) e Sulfacid e Co-actyl (Timac, da fertirrega de 2023).

**O que falta é o rótulo, não a pesquisa.** Três casos:

1. **Nomes que são abreviaturas do caderno** — PFB, RAAN, FW, H85, PEA 2. Sem o nome comercial não há
   ficha que se possa procurar.
2. **Nomes genéricos de função** — Boro, Amónio, Micros, Algas, Algas Frio, Aminoácidos, Molhante,
   Aderente, Detergente, Ácido fosfórico. O que são sabe-se (o ácido fosfórico a 75 % tem 54 % de
   P₂O₅, a 85 % tem 61 %); qual foi a embalagem é que não.
3. **Produtos reais sem ficha publicada** — a gama Promi (nove produtos; a gama parecida que existe
   publicada é a Promi-Fertil da Promisol, que não tem nenhum destes nomes), Cytolan Algas, Eckosil,
   FitoAlgas Green, Calboron, Calcigik, Kalzyo, Calphomyt, Aminovalle, MissValle, Folitop Aminokualium
   e os restantes de uma só aplicação.

Cada um ficou com uma nota a dizer em que caso está, para se saber o que procurar quando se for ao
armazém. Uma fotografia do rótulo resolve qualquer deles.
