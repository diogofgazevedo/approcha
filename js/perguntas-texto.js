// O que se diz à IA para transformar a pergunta num plano. Sem dependências: usa-o o Worker (o telemóvel não escolhe as instruções).
const LIM={parcelas:60,produtos:80,trabalhos:40,despesas:30},DIA=/^20\d\d-\d\d-\d\d$/;
// do telemóvel só se aceitam datas e listas de nomes curtos; devolve null se faltar alguma coisa
export function limpar(c){if(!c||typeof c!=='object')return null;const p=c.passada;
 if(!DIA.test(c.hoje)||!DIA.test(c.semana)||!Array.isArray(p)||p.length!==2||!p.every(d=>DIA.test(d))||!Number.isInteger(c.campanha)||c.campanha<2000||c.campanha>2100)return null;
 const o={hoje:c.hoje,semana:c.semana,passada:p,campanha:c.campanha};
 for(const[k,n]of Object.entries(LIM)){if(!Array.isArray(c[k]))return null;o[k]=c[k].filter(x=>typeof x==='string').map(x=>x.replace(/\s+/g,' ').trim().slice(0,80)).filter(Boolean).slice(0,n)}
 return o}
export function instrucoes(c){return `Transforma a pergunta de um agricultor (pomar de pera) num plano de consulta. Responde SÓ com um objeto JSON, sem mais texto. Não respondas à pergunta.
Hoje é ${c.hoje}. A campanha tem o ano da colheita; a atual é ${c.campanha}. «Este ano» e «esta campanha» = ${c.campanha}; «o ano passado» e «a campanha passada» = ${c.campanha-1}.
Esta semana começou a ${c.semana}. A semana passada foi de ${c.passada[0]} a ${c.passada[1]}.
Parcelas: ${c.parcelas.join(', ')}.
Produtos conhecidos: ${c.produtos.join(', ')||'nenhum'}.
Tipos de trabalho: ${c.trabalhos.join('; ')}.
Tipos de despesa: ${c.despesas.join('; ')||'nenhum'}.
Chaves:
"consulta": uma de
 ultimo (quando foi a última vez; o que se fez por último), lista (quais, mostra, o que fiz), contar (quantas vezes),
 soma_agua (quanta água, quanto reguei), soma_horas (quantas horas de trabalho ou de rega),
 custos (quanto gastei, quanto custou), receita (quanto recebi, margem, lucro; nunca o preço de mercado, que é nao_sei), producao (quilos, toneladas, o que deu),
 intervalo (posso colher, intervalo de segurança), stock (quanto tenho de um produto, o que há em armazém), planeado (o que falta fazer, o que está marcado),
 conselho (pede que se lhe diga o que aplicar, que dose, se deve tratar, ou uma opinião técnica), nao_sei (qualquer outra coisa, incluindo tempo, chuva e previsão), ordem (manda apagar, mudar, registar ou marcar alguma coisa).
"tipo": tratamentos | regas | fertirrega | adubacoes | trabalhos | ocorrencias | registos | despesas | maquinas | producoes | null. Poda, monda, gradar e cortar erva são trabalhos. «Apliquei», «dei», «pulverizei» ou «com que foi» são tratamentos. Ver pragas ou sintomas são registos. Granizo e geada são ocorrencias.
"parcelas": lista de nomes, copiados da lista de parcelas; [] se não disser nenhuma. Se disser uma que não está na lista, copia-a como foi dita.
"produto": nome do produto dito, ou null. Em custos e despesas, também o tipo de despesa dito (gasóleo, seguro…).
"alvo": praga, doença ou finalidade dita (pedrado, psila, bichado, herbicida…), ou null.
"trabalho": o tipo de trabalho dito, copiado da lista dos tipos de trabalho; senão null.
"grupo": só em custos: tratamentos | adubos | trabalhos | despesas | null (tudo).
"campanha": ano, ou null se não disser período nenhum. "comparar": o outro ano, se comparar dois anos («mais este ano ou no ano passado?»); senão null.
"de" e "ate": datas AAAA-MM-DD, só se disser um mês, uma semana ou dias; senão null.
"por_parcela": true se pedir por parcela, em cada parcela, ou qual das parcelas. "ordem": "maior" ou "menor" se perguntar qual deu ou gastou mais ou menos; senão null. "por_hectare": true se disser por hectare.
Nunca inventes: o que não foi dito fica null.`}
