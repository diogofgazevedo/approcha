# Estado do projeto — 31-12-2026

**Ramo `claude/ecra-perguntas` (por cima de `claude/sem-virgulino`), por publicar:** ecrã «Perguntar» (IA percebe a pergunta, a app faz as contas; `docs/IA.md`). Para funcionar, o dono cria `IA_UTILIZADORES` na Cloudflare.

**Por publicar (ramo `claude/sem-virgulino`, cache `approcha-v19`): sai o Virgulino** (botão do topo e nome). «Ditar ou escrever» fica no Hoje, em Registar e no Caderno. Por decidir com o dono: o que deve fazer o assistente de IA.

**Publicado a 2-1-2027 (cache `approcha-v18`): a campanha acaba uma semana depois da última apanha**, em tratamentos, custos e época do fruto. Só muda contas; nenhum registo muda. Testes K01 e K02 em `testes/fase6.mjs`.

**Publicado a 2-1-2027 (cache `approcha-v17`): preço pela data, dia mais simples e resto da fase 6.** Fase 6 (4 a 13): pausa e continuação de regas, trabalhos e tratamentos; «Repetir o último» e depósitos; «Levou adubo?» na rega; fotografia primeiro nas observações; colheita com o que fica por entregar para o dia seguinte (aviso ao sábado), recibo por carrada e pagamentos da campanha em tranches e liquidação; fatura só com fotografia e falta para o planeado; etiquetas do tempo; receita, margem e anos comparados; contador ao terminar e revisão por horas. Testes: `testes/fase6.mjs`. Por experimentar num telemóvel real. Antes, na mesma versão: T01 decidido pelo dono: cada produto conta ao preço da última compra até ao dia da aplicação; sem ela, o preço de hoje marcado «estimado»; sem preço, desconhecido. Só muda a conta. No Hoje, um só cartão com o que decorre, ficou a meio, está por fazer e por completar, e «Fechar o dia». Parcela ativa à vista. Seis registos grandes e valores «do costume». Testes: `testes/simples.mjs`.

**Publicado a 2-1-2027 (cache `approcha-v15`): acerto.** Na v14, guardar com rede mostrava «Registos feitos sem rede já foram enviados» e tapava o «Anular». Teste R11.

**Publicado a 2-1-2027 (cache `approcha-v14`): casos extremos do Codex.** Versão anterior, para reverter: `4f3b436`. Na v13 falhavam 39 dos 61 testes escritos para a lista do Codex (um, o F15, só por o teste escrever com vírgula); passam todos, mais seis sobre fechar e reabrir a meio de um envio. A fila de envio passou a guardar cada versão: uma resposta antiga já não apaga uma correção mais nova, um registo recusado pelo servidor fica no aparelho, e o mesmo registo mudado em dois aparelhos junta-se ou fica por escolher (Definições › Estado do sistema). Números à portuguesa em toda a app, valores ilegíveis guardados como foram escritos, frases com datas, horas, m³ e nomes parecidos. Testes: `testes/extremos-*.mjs`.

**Publicado a 2-1-2027 (cache `approcha-v13`): simplificação para o dia a dia.** Versão anterior, para reverter: `803f3f9`. Parcelas lembradas no mesmo dia, rascunhos «Ficou por guardar», começar/terminar regas e trabalhos, «O meu dia», apagar na ficha, doses com total, alertas em palavras simples, letras maiores, listas do mais recente para o mais antigo. Testes em `testes/dia-a-dia.mjs`. Por confirmar num telemóvel real.

**Na mesma publicação: os 35 casos do Codex.** Na v12 falhavam 22. O mais grave: uma observação em várias parcelas ficava só numa (v11 e v12; `fotos.guardar` dava o mesmo identificador a todas). Testes em `testes/diario-35.mjs`.

**Publicado a 2-1-2027 (cache `approcha-v12`): segunda revisão do registo.** Versão anterior, para reverter: `0421b3e`. Cada quantidade fica com a sua parcela, «menos na…» exclui, nada do que se dita se perde (nota), Ocorrências e Máquinas, colheita por linhas, aviso ao fechar sem guardar, registos iguais, «Apontou hoje» no Painel.

**Publicado a 1-1-2027 (cache `approcha-v11`): registo do dia a dia.** Versão anterior, para reverter: `ef7386c`. Frases corrigidas, um só registo para várias parcelas, rega pelo débito, «Já fiz» e «Falta completar», modelo DGAV em Excel, custos e fotografias. Detalhe em `docs/REFERENCIA.md`. Os trabalhos antigos repetidos por parcela só levam um alerta: corrigi-los na base real precisa de autorização.

**Publicadas a 1-1-2027 (cache `approcha-v10`): notificações da própria app** (`docs/NOTIFICACOES.md`). Desligadas até o dono criar o segredo `PUSH_SEGREDO`; falta depois provar a entrega no telemóvel dele.

**31-12: publicada a renovação visual** com as nove fotografias, o menu em 19 separadores, o Painel reduzido, a cronologia do caderno e o painel `#estado` (cache `approcha-v9`). Versão anterior, para reverter: `7ba4dc5`. Worker `approcha-tempo` em modo sombra, com verificação das credenciais e avisos de validade. Primeira cópia cifrada guardada e recuperada (`docs/COPIAS.md`).

Publicado a 22-12 (cache da PWA `approcha-v8`): nova navegação, ficha de tratamento com volume total e site sem o histórico do pomar.

## Tráfego e executores (22-12, fase 1)
- `supabase.py` pede respostas comprimidas e `baixar-hora` decide a passagem (`passagem.py`): leve = só `config` e `estacoes`; completa = tudo. Medido na placa de rede: 14,1 MB → 1,8 MB (completa) e 16 KB (leve), ficheiros iguais. O registo de cada execução mostra «tráfego do Supabase».
- App (`bd.js`): compara `versao` com a cópia do aparelho e pede só os documentos que mudaram (`testes/sincronizar-app.cjs`).
- `ubuntu-slim` em hora, testes, sensores e vies; DGAV continua em `ubuntu-latest`. Agendamento de 15 min igual (o GitHub salta a maioria: ~27/dia).
- Fase 2 (`docs/FASE2.md`): Worker `worker-tempo/` em **modo definitivo** desde 2-1-2027: grava o tempo atual de 15 em 15 min e lança a `hora.yml` se o histórico se atrasar. Reverter: `MODO` a `sombra`. Falta: uma semana estável, ver a CPU no painel e desligar `/relatorio`. Os dois tokens do GitHub acabam a 22-3 e 30-3-2027.
- **Repositório fica público** (decisão do dono, 22-12; plano em `docs/PRIVADO.md` suspenso). `historico.json` já saiu da `main`; continua nas versões antigas do Git (limpar o histórico só com autorização).
- **Cópia manual** (`js/copia.js`): leva todos os documentos, com os 14 da DGAV; restaura sem duplicar. **Na versão publicada, «Restaurar cópia» desfaz a meteorologia em dias soltos: não usar.** Testado com os 1621 documentos reais em base simulada.
- **Solução mista**: pronta e desligada no ramo `claude/gifted-hawking-cmf58s` (`docs/FASE2.md`, `docs/CONSUMO.md` nesse ramo).
- **Cópias**: ensaio com os dados reais feito a 22 e 23-12 (1620 documentos repostos e iguais). O repositório privado `approcha-copias` existe e corre às 03:17 UTC, preso à versão testada (046e484); faltam lá os segredos `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `COPIA_CHAVE`. Publicação só depois de o dono confirmar que descarregou e abriu a primeira cópia; a seguir, apontar o `approcha-copias` para `@main`.
- **Por fazer**: fim das 48 h a 24-12 antes de ativar o Worker; consumo da Cloudflare no painel (chave só de leitura). Custo zero; nada pago sem autorização.
- **Open-Meteo**: o plano gratuito é só para uso não comercial e o autor inclui operações internas de um negócio no uso comercial. Por resolver com o dono (pedir isenção ou mudar de fonte: MET Norway, Copernicus).

## Renovação visual (publicada a 31-12)
- `css/pomar.css` por cima de `estilo.css`; `js/caderno.js` (cronologia, cartões dos pomares, últimos registos); `fotoPainel` (epocas.js) escolhe a capa pela fenologia.
- Revisão de 22-12 (antes de publicar): alertas de lavagem e calendário de riscos por **alvo e parcela** (`parcelasTratadas` e `lavados` em aplicacoes.js, com `produtos[].ini`); limiares iguais. Regas: dotação média ponderada pela área regada (`resumoRegas` em balancos.js), m³ somados. Importação do histórico: sem o ficheiro no site, aceita o `historico.json` escolhido no aparelho. Testes: `testes/alertas-regas.mjs`, `testes/alertas-app.cjs`.
- «Proteção por confirmar»: `parcelasTratadas` devolve `{certas,duvida}`; alerta `conf:<id>`, calendário tracejado e `openConfirmar` (tratamentos.js). Testes: `testes/parcelas-pendentes.mjs`.
- Privacidade: `historico.json` fora do repositório; plano para o tornar privado em `docs/PRIVADO.md`, **por aprovar**.
- Nove fotografias em `img/ciclo/` (sem metadados, 1,4 MB), públicas com autorização do dono (31-12).
- Listas no telemóvel: duas linhas por registo e seta para o resto (`RES`, `cel` em registos.js); explicações longas em `mais()` (util.js).
- `inverno.webp` é um recorte da original (só pereiras: sem pessoa, casas nem trator).
- `PRIORIDADES` (epocas.js): ordem dos blocos do Painel e atalhos de registo em cada época. Alertas ativos e lembretes sempre primeiro; não toca em limiares nem modelos.
- Desenhos automáticos passam por `renderCalmo` (main.js): esperam enquanto se usa um campo ou há um toque a decorrer; o eco das próprias gravações já não refaz a página (`DES` em dados.js). Teste: `testes/troca-app.cjs`.
- Faixa «Sem rede» do telemóvel passou para baixo: tapava o botão de ditar. `testes/offline-app.cjs` percorre os ecrãs sem rede, grava, reabre e envia; `ANTES=pasta` prova a atualização da versão publicada.
- Pré-visualizar: `testes/demo.mjs` (dados inventados) e `node testes/ecras.cjs PASTA`; sem rede: `testes/offline-app.cjs`.

## Horas em falta e paragem da ILAMAS7 (22-12)
- `sync.py` (`vizinha_fill`): própria estação > vizinha > ERA5, nas duas estações, de 19-12-2026 em diante. Cada hora diz a origem (`viz`, `e`), o dia conta-as (`viz`, `era5`) e o mês guarda em `auditoria` o registo anterior.
- ILAMAS7 parada de 19-12 06:45 a 22-12 09:40: 47 h da ILAMAS22. As 7h–9h de 19-12 faltam nas duas e vêm do ERA5 a partir de 25-12.
- Os 12,0 mm do regresso ficaram fora da chuva (`pac` na hora 9 de 22-12). Contador anual: +28,7 mm na paragem (ILAMAS22: 32,1), não distribuídos.
- O histórico não guarda pressão em nenhuma estação (só o tempo atual).

## Navegação e ficha de tratamento (22-12, patch do Codex sobre `f7ba53a`, com correções)
- Barra do telemóvel: Hoje, Pomares, Registar, Caderno, Mais (Previsão, Riscos e Tratamentos dentro de «Mais», com o contador de alertas). Painel com atalhos «Ditar ou escrever», «Tratamento», «Ler rótulo».
- Ficha: pede a **calda total em litros** (`caldaTotal`); `calda` (L/ha) = total ÷ área e continua a ser a base das quantidades e do stock. Registo antigo ou frase ditada com L/ha: calcula-se o total. «3.200» = 3200. Os avisos à data ficam em `avisos`.
- Testes em `testes/revisao-app.cjs`.
- Ditado: `_headers` passou a `microphone=(self)`; só ouve com um toque, botão vermelho a pulsar enquanto ouve, para ao terminar, cancelar, escrever, fechar ou sair da página (`testes/ditado-app.cjs`, voz simulada). Na app instalada no iPhone não há botão: usa-se o microfone do teclado. Falta confirmar num iPhone e num Chrome verdadeiros.

## Implementado (resumo; detalhe em `docs/REFERENCIA.md`)
- Meteorologia: 2 estações Ecowitt (WU + Ecowitt + ERA5), dia hora a hora, previsão com acerto, horas de frio, comparar anos. Histórico desde 2016 (ILAMAS7 completo; ILAMAS22 2016-2018 e 2023-2026).
- Modelos: pedrado, estenfiliose (BSPcast), fogo bacteriano (Maryblyt + Fire4CAST), bichado, lembretes de observação, acerto dos modelos, calendário de risco.
- Tratamentos (455 do caderno 2016-2026 importados), adubos, catálogo DGAV, stock com faturas, orçamentos por WhatsApp, produções 2016-2026 ligadas às parcelas, calibres, fertirrega 2023, registo por frase/voz, offline.
- Humectação foliar (WN35 na MeteoPóvoa II desde 19-12): canais, cartão em Meteorologia, `stemLim` por cobertura. Estação base dos modelos trocada para a MeteoPóvoa II (confirmado no Supabase).
- Painel avisa quando a estação ativa não responde.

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
3. ~~Leitor de rótulos por foto~~ **feito para fertilizantes e publicado (21-12)**: `js/rotulo.js` (janela) + `js/rotulo_ler.js` (interpretação), botão «Ler rótulo» em Adubos e adjuvantes. Falta o de fitofármacos (acrescentar grupos de campos e a função de montar a ficha; o APV cruza com o catálogo DGAV) e experimentar com rótulos reais no iPhone.
4. Cartão «Frio e colheita» calibrado a 300-350 h (não 550 h); outros cartões de análise.
5. Calibrar vento/rajada/radiação do ERA5.
6. Rótulos de adubos em falta: gama Promi, Cytolan Algas, Eckosil, FitoAlgas Green, Calboron, Sulfacid, Co-actyl, Azuflow, Nitroshot, Rotex, ferro quelatado.

## Unidades dos fertilizantes (21-12, integrado na `main`)
- `js/unidades.js` é o único sítio de conversão. Cada adubação guarda `un` (kg/ha, L/ha, g/ha, mL/ha, kg, L); a ficha tem `teor` (m/m ou m/v) e `dens`. Balanço, stock e tratamentos usam-no; o que não se calcula fica fora, com o motivo.
- Sem `un` no registo, lê-se da nota da importação (só leitura) se `qtd` já for por hectare: as 178 adubações de 2023 confirmam-se (110 kg/ha, 68 L/ha). `frase.js` guarda a unidade ditada e pede confirmação se for ambígua.
- Fichas sem `teor` ficam excluídas (Excelis incluído, sem densidade nem base documentadas). Novatec e sulfato de amónio levam `teor:'m/m'` em `dados/historico.json`: **falta correr a importação** («Adubos a completar») para chegar à base, mas desde 22-12 o ficheiro não vai para o site: escrever o `teor` na ficha de cada um, ou correr a app a partir do repositório. Fichas e fertirregas só com N-P-K precisam de o confirmar na ficha.
- Migração das 178 adubações: `sync/migrar_unidades.mjs` (simulação por omissão, cópia em `sync/copias/`, `--reverter`). **Não executada em produção.**

## Leitor de rótulos (21-12, publicado)
- Várias fotografias (câmara ou galeria) lidas **uma de cada vez** com o Tesseract das faturas (`ocr()` em stock.js, com progresso «Foto 2 de 3» e motor libertado no fim); nada é guardado nem enviado. Texto → `rotulo_ler.js` (sem DOM) → ficha editável com estados lido / confirmar / contraditório / em falta, texto OCR consultável e trecho original por campo.
- Reconhece N, P₂O₅, K₂O, CaO, MgO, SO₃, B, Cu, Fe, Mn, Mo, Zn, matéria orgânica, carbono orgânico, aminoácidos, formas do azoto, pH, estado físico, embalagem, densidade, fabricante; unidades % m/m, % m/v, g/L, g/kg, mg/L, mg/kg (`teorEmPercentagem` em unidades.js: só muda a escala, o original fica em `rot`).
- Totais e frações separados (nunca somados); elemento ≠ óxido («Cálcio» sem fórmula fica por classificar); base do teor e densidade só se escritas; título N-P-K só como pista.
- Produto existente detetado pelo nome: preenche o que está vazio e só substitui o que o utilizador autorizar.
- Testes: `testes/rotulo.mjs` (texto) e `testes/rotulo-app.cjs` (app).

## Catálogo de fertilizantes (21-12, publicado)
- `dados/catalogo_fertilizantes.json`: 357 fontes documentais (COMPO EXPERT 182, Fertinagro 89, TIMAC AGRO 69, Asfertglobal 17; 240 ES e 117 PT) com 1295 observações de teores. **Fontes, não produtos**: coleção própria `catfert`, nunca mexe em «Adubos e adjuvantes».
- Importação (Definições › Catálogo de fertilizantes, `js/catfert.js`): simulação com contagens (novas, ignoradas, a atualizar, preservadas, repetidas por URL, inválidas, pendentes), idempotente por `id` + `hash`, versão anterior guardada, reversão automática se falhar a meio e «Desfazer o último lote». Validadas pelo utilizador (`revisao`) nunca se alteram. **Ainda não importada em produção** (escrita na base real é sua).
- Leitor de rótulos: depois do OCR sugere até 5 fontes pelo **nome** (nunca pelos nutrientes; 213, 213-S e 213 Leñosos distinguem-se), compara teores (rótulo vs catálogo), pré-preenche só campos vazios como «confirmar» (um valor; vários valores ficam por escolher; Mg≠MgO, S≠SO₃; zero explícito ≠ ausente), liga a ficha à fonte (`catalogo`) e só grava ao confirmar. Edição ES/PT = edição consultada, não disponibilidade em Portugal.
- Gestão (Definições › Gerir o catálogo, `openGestao`): pesquisa; filtros por fabricante, mercado, validação e composição (mín./máx. por nutriente); validar/corrigir/rejeitar fontes e teores com histórico (`historico`, `revisao`); rejeitados saem das sugestões e comparações. Composição = critério secundário (respeita unidades, m/v com densidade, formulação). Enriquecimento ao guardar uma ficha lida por foto (caixa «Guardar no catálogo…», sem fotografias, sem duplicados, `origem:'rotulo'`). Equivalentes por composição com diferenças por nutriente.
- **Ensaio de campo com 19 fotografias reais** (21-12, Tesseract real, fora do repositório; `testes/avaliar-fotos.cjs` + `testes/avaliar-metricas.cjs` + `testes/referencias-fotos.json`, só para avaliar): antes → depois das melhorias de orientação/nome/validação: precisão 65 → 100 %, cobertura 28 → 36 % (17/47 teores de referência), errados 7 → 0, errados aceites como certos 4 → 0, nomes certos 0 → 3/13, candidatos incorretos 35 → 0, tempo médio 5,5 → 9,4 s. Fica por resolver: tabelas em embalagens curvas/sacos (05, 06, 08, 10, 14–16), tabelas com nomes e números separados (03, 11), N total da 07, fitofármacos sem percurso.
- **Comparação nas 19 fotografias (mesmas referências)**: Tesseract (base) precisão 100 %, cobertura 36 %, nomes 3/13, 9,4 s; Tesseract + coordenadas igual (36 %, sem ganho; fica experimental); PaddleOCR (PP-OCR ONNX, só ensaio em Python) cobertura 34 %, precisão 70 %, 2 errados aceites, nomes 7/13, 4,4 s (lê 04, 07, 13 melhor, falha 03, 11, 18); Moondream/Cloudflare: script pronto (`testes/ensaios/cloudflare-moondream.mjs`, credenciais por variáveis de ambiente), por correr; texto colado do iPhone: botão feito, por testar no aparelho. Serviço de IA: ver `docs/IA.md` (nada publicado).
- **Mistral Small 3.1 24B (Workers AI), 19 fotografias, mesmas referências** (`testes/ensaios/cloudflare-mistral.mjs`): cobertura 68 %, precisão 82 %, 7 errados (5 aceites como certos), nomes 6/13 (3 errados), 10,8 s, ~106 Neurons/foto. Os 7 errados são de transcrição. **Inventa composições** quando o texto não se lê (03, 06, 08, 11), que o interpretador aceita como certas: não usar sem confirmação ou cruzamento com o Tesseract. Moondream suspenso (respostas vazias).
- **Estratégia 2 implementada (21-12), fase do leitor concluída** (melhorias ficam para versão futura): «Ler no aparelho», «Ler com IA + aparelho», texto colado ou à mão; `js/cruzar.js` junta os dois (certo só se coincidirem valor, base e forma); origem e estado em cada campo; confirmação individual e resolução de divergências antes de guardar; nada da ficha se substitui sem caixa própria; consumo em Neurons. Transcrição é o método principal, JSON experimental (12/27 teores, 1 errado, contra 15/27 e 5 em 6 fotografias; também inventa). Testes: `testes/cruzar.mjs`, `testes/ia.mjs`, `testes/rotulo-app.cjs`. **Por fazer:** experimentar no iPhone; criar o segredo `IA_UTILIZADORES` para ligar a IA (`docs/IA.md`: `wrangler.jsonc` já preparado no ramo, contador atómico em Durable Object, pré-visualizações sem o Supabase de produção).
- Testado com simulação (Supabase falso) e com o **Tesseract real** sobre imagens de rótulo desenhadas (`testes/tesseract-real.cjs`, fora do CI): 8 de 9 campos certos; «7,2» lido como «17,2» ficou marcado contraditório (comparação com o título 6-3-10). **Falta**: rótulos reais fotografados, iPhone/PWA, importação na base real, 39 fontes (63 pares nutriente) com valores distintos por rever.

## Ações do utilizador
- Pôr o `teor` (m/m) nas fichas do Novatec e do sulfato de amónio (a importação já não corre no site) e decidir quando executar `sync/migrar_unidades.mjs --aplicar --confirmo`.
- Documentar densidade e base do teor do Excelis (rótulo da Timac) na ficha.
- Inspecionar a MeteoPóvoa; quando voltar, a troca de estação continua manual.
- Rodar a chave secreta do Supabase colada no chat numa sessão antiga (nunca foi usada nem guardada).
