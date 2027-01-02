# Decisões a respeitar

Só o que o utilizador decidiu ou o que custou a aprender. Detalhe de implementação: `docs/REFERENCIA.md`.

## Dados e registos
- **As verificações agronómicas e legais informam, nunca impedem de registar** (1-1-2027). Regra completa em `CLAUDE.md`, «Conformidade». Substitui a confirmação obrigatória das diferenças do catálogo ao repetir um tratamento. A última apanha pode ser anterior à última entrega.
- **O que está registado é o que se fez e nunca se altera sozinho** (tratamentos: nome, dose, IS, APV). Catálogo/histórico só preenchem campos vazios; a dose da DGAV entra só por botão.
- **Um trabalho ou uma despesa em várias parcelas é um só registo** (1-1-2027, `parcelas:[…]`); a parte de cada parcela calcula-se pela área e nunca se grava. Quilos, palotes, m³ e adubo escritos no total repartem-se pela área ao guardar; sem área não se reparte, avisa-se. Os registos antigos não se alteram.
- **Uma frase no futuro nunca fica como feita**: trabalhos e tratamentos ficam Planeados; o resto fica como trabalho planeado. Um nome de produto que sirva a vários não escolhe nenhum.
- Importações são por diferença, repetíveis, nunca apagam o que o utilizador escreveu à mão (`hist:1` marca o que veio do ficheiro).
- Produções: só a fruta conta (vasilhame fora). **Montes Claros = Barroncão** (1,15 ha, uma parcela). Onde duas folhas se contradizem fica o **maior**. Total de 2024 = soma das parcelas (83 904 kg).
- Fertirrega de 2023 confirmada pelo produtor (o ano não vem na folha).
- Preços de orçamentos sem IVA por omissão; a DGAV manda na identidade do produto.

- **`historico.json` é privado** (22-12-2026): nem no site nem no repositório. Fica no computador do dono e o que já foi importado no Supabase; a importação lê-o do aparelho. `.gitignore` e `testes/privacidade.mjs` recusam dados privados. As versões antigas do git ainda o têm: só o repositório privado as fecha (`docs/PRIVADO.md`).
- **Parcelas por confirmar não protegem nem pedem repetição** (22-12-2026): «Proteção por confirmar» nos alertas e no calendário, esclarecida pelo utilizador (`openConfirmar`).
- **Informar sem impedir, na prática** (1-1-2027, pedido do dono): `js/conformidade.js` calcula os alertas a partir do registo (vale para o escrito à mão, importado, ditado, repetido e sem rede), em três níveis: incumprimento, por confirmar, aviso. Ficam gravados em `alertas` com a data e a edição do catálogo; num tratamento feito e não alterado, essa verificação não é reescrita por uma edição nova. O catálogo de hoje só prova um incumprimento em tratamentos planeados ou feitos a partir dessa edição; para trás, fica por confirmar. «Pode colher» passou a «IS cumprido», e só é verde sem mais nada em aberto.
- **Fim da campanha (2-1-2027, dono):** uma semana depois da última apanha conhecida, para tudo: voltas e máximos dos tratamentos, custos (deixaram de ser por ano civil) e época do fruto nos modelos. Sem apanha conhecida, 1 de setembro (fruto: 15 de setembro), como data provisória.
- **Campanha = dia da apanha, não da entrega** (1-1-2027; o início mudou, ver a linha acima): começava no dia a seguir à última apanha conhecida (`colhida`, `apanha`, ou uma entrega antiga com peso de junho a agosto) ou, sem nenhuma, a 1 de setembro. Uma entrega sem data de apanha nunca muda a campanha. A produção também conta no ano da apanha; sem ela, uma entrega até junho é da colheita anterior.
- **Desconhecido nunca é zero** (1-1-2027): entrega sem peso → ano «parcial», sem t/ha nem comparação; produto com parcelas por confirmar → não desconta no stock nem conta no custo, aparece como «até X por confirmar»; fatura sem quantidade → a linha guarda-se e não mexe no stock até se completar. Uma contagem guarda o valor contado e fixa o stock nesse dia: nada anterior lhe volta a mexer. Só a data da apanha prova um incumprimento do IS; a da entrega deixa-o por confirmar.
- **Calda: regista-se o total gasto** (22-12-2026); L/ha é calculado. Um tratamento novo nunca assume um volume: sem litros, as doses por 100 L não dão quantidades nem descontam stock, e a app avisa. Os avisos informam, nunca impedem de guardar.

- **Passagem leve ou completa decide-se uma só vez**, ao descarregar (22-12-2026), e o `hora.py` obedece: sem isso o histórico podia correr sem os dados e ser refeito do vazio.
- A vigia não dá por resolvido o que uma passagem leve não verificou.

- **O Worker do tempo atual não toca na produção sem aprovação** (22-12-2026): em sombra não tem chave do Supabase. `worker-tempo/tempo.mjs` e `sync/agora.py` têm de dar o mesmo.
- A vigia de fora só avisa às 3 h sem atualizações: o agendamento do GitHub já teve intervalos normais de 146 min.

## Estações e meteorologia
- **Horas em falta: própria estação > vizinha > ERA5** (22-12-2026). A própria manda sempre, mesmo que chegue depois; só as horas próprias dão um dia por completo. A humectação foliar não se empresta. O histórico anterior a 19-12-2026 não se mexe.
- **A chuva acumulada no regresso não se atribui a nenhuma hora**: usa-se a da vizinha e o valor do contador fica em `pac`.
- **Estação base dos modelos: MeteoPóvoa II (ILAMAS22)**, por ter o sensor de folha molhada (WN35, canal 1). MeteoPóvoa (ILAMAS7) é plano B. **A troca é sempre à mão** pelo utilizador; a app só avisa (`estAviso`), nunca troca sozinha.
- Fonte do histórico por idade: hoje + 7 dias Ecowitt; mais antigo WU; horas em falta ERA5. Anos 2016+ reconstruídos com ERA5 **só temperatura, humidade e chuva**, nas duas estações, **uma por passagem** (alternar por hora; as duas juntas deram HTTP 429 na previsão).
- Calibração ERA5 por estação (`ERA5_CAL`: chuva ×1,75/×1,57; humidade +3/+6). Fatores medem-se em **anos**, não em dois anos. Mudar constantes exige subir `ERA5_VER`. Vento e radiação ficam de fora até se medir o desvio.
- Dias ERA5 dentro do período da estação não contam como dia completo: manda a WU quando chegar.
- Molhagem foliar: `w` e `wCh` por hora; um zero medido é leitura; chuva ≥ 0,2 mm conta sempre; `WMIN`=15 %. Um só canal. `juntar()` (sync/folha.py) é o único sítio que mistura molhagem com o resto do dia.
- **Limiares da estenfiliose (`stemLim`)**: valem os do BSPcast (0,4/0,8) só com **um canal a cobrir ≥ 90 % das horas dos últimos 400 dias** (não 72 h); senão percentis 75/90 do pomar (≥ 60 dias de abril a agosto); senão BSPcast marcados como provisórios. A fração 90 % é decisão do produtor, por validar em campo.
- Vigia: percorre as estações da lista (uma que desapareça do `agora.json` também avisa); só ao 2.º falhanço, 1×/dia, das 7h às 22h.

## Interface
- Microfone (22-12-2026): `microphone=(self)`, só por toque do utilizador e com indicação visível; escrever à mão cala o ditado.
- **Menu simplificado** (31-12-2026): 26 ecrãs em 19 separadores. Os parecidos partilham um separador com filtro por tipo (`HUBS` e `.tipos`, main.js); as rotas antigas continuam todas a abrir.
- **Painel** (31-12-2026): à vista só alertas, tempo, próximos dias e previsão; o resto em «Ver mais» (`aVista`, epocas.js). Um risco em atenção ou alto fica sempre à vista.
- **Mapa das parcelas** (31-12-2026): na pré-visualização, botões por cima do mapa e nomes compostos em duas linhas; no mapa completo e no editor fica tudo como estava. Em Produtos, os três tipos cabem sempre no ecrã.
- Barra do telemóvel = Hoje, Pomares, Registar, Caderno, Mais (22-12-2026).
- Limpar informação repetida: gráfico à vista, tabelas atrás de um clique. Comentários automáticos desligados (16-12-2026).
- Lista de tratamentos = um cartão por tratamento; adubos e adjuvantes com o mesmo peso dos fitofármacos.
- Escala fenológica = APAS (A…K), não a lista antiga.
- Definições: botão de guardar colado ao fundo com «Por guardar» (o formulário tem ~3000 px).
- **Sem ntfy** (1-1-2027, pedido do dono: não funcionava em condições). As falhas da sincronização ficam em Estado do sistema (`config/vigia`) e as que o Worker vê, no relatório dele. Alertas de doença só de 1/3 a 31/8.
- **Notificações da própria app (Web Push)** (1-1-2027, pedido do dono): por aparelho, só se ele as ativar; enviadas pelo GitHub (`sync/push.mjs`), nunca pelo Worker em sombra. A app diz sempre se o último envio foi aceite. `docs/NOTIFICACOES.md`.
- Unidades dos fertilizantes (21-12-2026): cada aplicação guarda a unidade original; nunca se assume 1 L = 1 kg nem a base do teor. m/v: kg = L × teor/100; m/m: kg = kg × teor/100; a densidade só é exigida ao passar entre massa e volume. Um total nunca se multiplica pela área. Conversões impossíveis ficam fora dos balanços, com o motivo. Histórico preservado: `qtd` nunca se altera, só se acrescenta `un`. O N-P-K do rótulo não implica m/m: a base confirma-se na ficha.
- Leitor de rótulos (21-12-2026): Tesseract.js no aparelho, sem API externa nem custo; fotografias só em memória; revisão obrigatória antes de gravar. Nunca se assume densidade, base do teor nem óxido; a ficha lida só preenche o vazio e substitui com autorização. Fertilizantes primeiro; fitofármacos reutilizam a mesma janela com outros grupos de campos.
- Catálogo de fertilizantes (21-12-2026): fontes documentais ≠ produtos (coleção `catfert`); teores como observações por rever, sem somar nem escolher; sugestões só pelo nome do rótulo, nunca pelos nutrientes; nada se grava sem confirmação.

## Processo
- A passagem de documentos do ChatGPT (blocos A, B, C) integra-se por blocos, com testes; o bloco C foi o primeiro. Não importar `resultadoObservado` enquanto o B não estiver aplicado.
- Gestão do catálogo (21-12-2026): toda a validação/correção/rejeição fica no `historico` do documento e preserva-o na reimportação; composição nutricional só desempata (nunca identifica sozinha); enriquecimento por rótulo só com confirmação, sem fotografias e sem duplicar; equivalentes são sugestões, não substituições.
- Leitura de rótulos, orientação e validação (21-12-2026): a orientação deteta-se com uma leitura preliminar reduzida (pontuação por palavras reais de rótulo e teores) e só se roda a imagem quando a posição inicial lê mal; rotação manual, recorte e «Ler de novo» disponíveis. Nome comercial lido do texto (título, «é um produto», fórmula, repetição) sem depender do catálogo; candidato do catálogo só se todas as palavras do nome estiverem no rótulo, nunca pela composição, com «Produto não encontrado». Valores deduzidos só da fórmula comercial ficam como sugestão (campo vazio); frações nunca viram total (só P/K/Ca qualificados como «solúvel» ficam a confirmar); máximos habituais por nutriente (sem limite universal) e soma >100 % retiram o «certo»; casas decimais ambíguas não se corrigem; matéria seca/original distinguem-se.
- Serviço central de IA (21-12-2026): um só serviço modular (`js/ia.js` + `worker/ia.mjs`, ver `docs/IA.md`) para todos os módulos; autenticação Supabase por JWKS ou servidor Auth (nunca o segredo de assinatura); modelo escolhido pelo servidor por tarefa; consumo central com limite abaixo da quota gratuita; a IA nunca acede à base de dados (só leitura via app, escritas como propostas confirmadas); alternativa local sempre; desligada por omissão. Nada publicado.
- Coordenadas do Tesseract (21-12-2026): reconstrução de linhas por posição fica experimental e desligada (`localStorage.rotulo_layout`), sem ganho medido nas 19 fotografias. Validação: N total sozinho é válido; frações só têm de somar ≤ total; a soma entre nutrientes só se compara entre totais da mesma base, sem frações nem orgânicos, e o aviso recai no maior valor.
- **Custo dos produtos (2-1-2027, dono):** preço da última compra com data até ao dia da aplicação; sem compra, o preço atual da ficha marcado como estimado; sem preço, desconhecido. É uma conta (`js/precos.js`), nunca se grava nos registos nem se reescrevem os antigos. O planeado usa o preço de hoje.
- **Colheita e pagamento (2-1-2027, dono):** entrega-se no dia em que se colhe; o que não enche a carrada vai no dia seguinte; ao sábado entrega-se tudo (domingo não há colheita nem entregas): avisar, nunca impedir. O pagamento é da campanha, não da entrega: de dezembro em diante, tranches mensais (4 ou 6 cêntimos) sobre todos os quilos entregues; em julho ou agosto, a liquidação até ao preço médio do produtor. Sem liquidação, a receita é «até agora» e a margem fica por apurar.
- **Worker do tempo atual em modo definitivo (2-1-2027, dono):** grava só `config/agora` e lança a `hora.yml` em atraso; modelos, alertas, histórico e notificações continuam no GitHub, que o substitui ao fim de 30 min sem leituras.
- **Sem Virgulino, com ditado (2-1-2027, dono):** sai o botão do topo e o nome; «Ditar ou escrever» é importante e fica. O dono quer um assistente de IA a sério, ainda por definir.
