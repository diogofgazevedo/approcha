// ENSAIO, sem nenhum ecrã que o use (docs/IA.md). Perguntas sobre o pomar: a IA só transforma a pergunta num plano (JSON); as contas e a
// resposta são da app, com os registos de onde saíram. À IA vai a pergunta, a data e os nomes de parcelas e produtos; nunca os registos.
import {TRAB,addD,fdate,fn,num,pd,sum,today} from './util.js';
import {S,all} from './dados.js';
import {FN,campLimites,campNow,fold,parcIS,tratAll} from './tratamentos.js';
import {custosAno,margem,porTipo} from './custos.js';
import {receitaDe} from './pagamentos.js';
import {anoColhido,resumoRegas} from './balancos.js';
import {parcsDe} from './partilha.js';
import {aReal} from './parcelas.js';
import {stockTudo} from './stock.js';
const CONS=['ultimo','lista','contar','soma_agua','soma_horas','custos','receita','producao','intervalo','stock','planeado','conselho','ordem','nao_sei'];
const TIPOS=['tratamentos','regas','fertirrega','adubacoes','trabalhos','ocorrencias','registos','despesas','maquinas','producoes'];
const GRUPOS={tratamentos:'trat',adubos:'adubo',trabalhos:'trab',despesas:'desp'};
const nomeP=id=>S.parcelas.get(id)?.nome||'parcela por confirmar',eur=v=>fn(v,2)+' €',ult=(a,n)=>[...new Set(a.filter(Boolean))].slice(0,n);
export function contexto(){const T=tratAll(),seg=addD(today(),-((pd(today()).getDay()+6)%7));return{hoje:today(),semana:seg,passada:[addD(seg,-7),addD(seg,-1)],despesas:ult(all('despesas').map(x=>x.tipo),30),campanha:campNow()+1,parcelas:all('parcelas').map(p=>p.nome),
 produtos:ult([...T.flatMap(x=>(x.produtos||[]).map(p=>p.nome)),...all('adubacoes').map(x=>x.adubo),...all('fertirrega').flatMap(x=>FN(x).adubos.map(a=>a.nome)),...all('insumos').map(x=>x.nome),...all('produtos').map(x=>x.nome)],80)}}
export function instrucoes(c){return `Transforma a pergunta de um agricultor (pomar de pera) num plano de consulta. Responde SÓ com um objeto JSON, sem mais texto. Não respondas à pergunta.
Hoje é ${c.hoje}. A campanha tem o ano da colheita; a atual é ${c.campanha}. «Este ano» e «esta campanha» = ${c.campanha}; «o ano passado» e «a campanha passada» = ${c.campanha-1}.
Esta semana começou a ${c.semana}. A semana passada foi de ${c.passada[0]} a ${c.passada[1]}.
Parcelas: ${c.parcelas.join(', ')}.
Produtos conhecidos: ${c.produtos.join(', ')||'nenhum'}.
Tipos de trabalho: ${TRAB.join('; ')}.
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
const ehAno=v=>/^20\d\d$/.test(String(v)),ehDia=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&!isNaN(pd(v));
// só passa o que a app conhece; o que não conhece fica dito em `avisos`, e nada se adivinha
export function validar(txt){
 let j=txt;if(typeof txt==='string'){const m=txt.match(/\{[\s\S]*\}/);try{j=JSON.parse(m?m[0]:'')}catch{return{consulta:'nao_sei',avisos:[]}}}
 if(!j||typeof j!=='object'||!CONS.includes(j.consulta))return{consulta:'nao_sei',avisos:[]};
 const avisos=[],s=v=>typeof v==='string'&&v.trim()&&v.trim().toLowerCase()!=='null'?v.trim():null,ps=[];let fora=false;
 for(const n of Array.isArray(j.parcelas)?j.parcelas.map(String):[]){const p=all('parcelas').find(p=>fold(p.nome)===fold(n));p?ps.push(p.id):(fora=true,avisos.push(`Não conheço a parcela «${n}».`))}
 const r={consulta:j.consulta,tipo:TIPOS.includes(j.tipo)?j.tipo:null,parcelas:[...new Set(ps)],fora,produto:s(j.produto),alvo:s(j.alvo),trabalho:s(j.trabalho),grupo:GRUPOS[j.grupo]?j.grupo:null,
  campanha:ehAno(j.campanha)?+j.campanha:null,comparar:ehAno(j.comparar)?+j.comparar:null,de:ehDia(j.de)?j.de:null,ate:ehDia(j.ate)?j.ate:null,porParcela:j.por_parcela===true,ordem:['maior','menor'].includes(j.ordem)?j.ordem:null,porHa:j.por_hectare===true,avisos};
 // a IA junta a campanha atual por sua conta: a última vez pode ter sido noutra, e a data vai na resposta
 if(r.consulta==='ultimo'&&r.campanha===campNow()+1)r.campanha=null;
 if(r.de&&r.ate&&r.de>r.ate)[r.de,r.ate]=[r.ate,r.de];return r}
const periodo=(q,vazio)=>{if(q.de||q.ate)return{de:q.de||'0000',ate:q.ate||today(),t:q.de&&q.ate?`de ${fdate(q.de)} a ${fdate(q.ate)}`:q.de?'desde '+fdate(q.de):'até '+fdate(q.ate)};
 const c=q.campanha||(vazio?null:campNow()+1);if(!c)return{de:'0000',ate:'9999',t:''};const[de,ate]=campLimites(c);return{de,ate,t:`na campanha de ${c} (${fdate(de)} a ${fdate(ate)})`}};
const NT={tratamentos:['tratamento','tratamentos'],regas:['rega','regas'],fertirrega:['fertirrega','fertirregas'],adubacoes:['adubação','adubações'],trabalhos:['trabalho','trabalhos'],ocorrencias:['ocorrência','ocorrências'],registos:['observação','observações'],despesas:['despesa','despesas'],maquinas:['registo de máquina','registos de máquinas'],producoes:['entrega','entregas']};
const casa=(a,b)=>{a=fold(a||'');b=fold(b||'');return !!a&&!!b&&(a.includes(b)||b.includes(a)&&a.length>3)};
// nos trabalhos e nas despesas, «cortar a erva» é «Corte de erva»: basta o começo de cada palavra
const radical=(a,b)=>{const w=s=>fold(s||'').split(/[^a-z]+/).filter(x=>x.length>3).map(x=>x.slice(0,4)),A=w(a),B=w(b);return casa(a,b)||B.length>0&&B.every(x=>A.includes(x))};
const prods=x=>[...(x.produtos||[]).map(p=>p.nome),...(x.adubos||[]).map(a=>a.nome),x.adubo].filter(Boolean),alvos=x=>[...(x.produtos||[]).flatMap(p=>[p.ini,p.alvo,...(p.alvos||[])]),x.alvo].filter(v=>typeof v==='string');
const desc=(t,x)=>[prods(x).join(' + ')||x.tipo||x.sintomas||x.estado||NT[t][0],t==='tratamentos'&&x.alvo&&x.alvo!=='—'?x.alvo.split(' (')[0]:'',num(x.horas)!=null?fn(num(x.horas),1)+' h':'',num(x.m3)!=null?fn(num(x.m3),1)+' m³':'',num(x.valor)!=null?eur(num(x.valor)):''].filter(Boolean).join(' · ');
function procura(q,vazio,planeado){const T=q.tipo?[q.tipo]:q.produto?['tratamentos','fertirrega','adubacoes']:q.alvo?['tratamentos']:q.trabalho?['trabalhos']:planeado?['tratamentos','fertirrega','trabalhos','regas']:['tratamentos','regas','fertirrega','adubacoes','trabalhos'],P=periodo(q,vazio),out=[];
 for(const t of T)for(const x of t==='tratamentos'?tratAll():t==='fertirrega'?all(t).map(FN):all(t)){const pl=x.estado==='Planeado';if(pl!==!!planeado||x.tot)continue;
  if(planeado?(q.de&&x.data<q.de||q.ate&&x.data>q.ate):!(x.data>=P.de&&x.data<=P.ate))continue;
  if(q.parcelas.length&&!parcsDe(x).some(p=>q.parcelas.includes(p)))continue;
  if(q.produto&&!prods(x).some(n=>casa(n,q.produto)))continue;
  if(q.alvo&&!alvos(x).some(n=>casa(n,q.alvo)))continue;
  if(q.trabalho&&!radical(x.tipo,q.trabalho))continue;out.push({t,x})}
 return{P,L:out.sort((a,b)=>(b.x.data+(b.x.hora||'')).localeCompare(a.x.data+(a.x.hora||'')))}}
const linha=({t,x})=>`${fdate(x.data)}: ${desc(t,x)}${parcsDe(x).length?' · '+(parcsDe(x).length===S.parcelas.size&&S.parcelas.size>1?'todo o pomar':parcsDe(x).map(nomeP).join(', ')):''}`;
const fontes=L=>L.map(({t,x})=>t+':'+x.id);
// «percebi»: a pergunta como a app a entendeu, para se ver logo se entendeu mal
export function percebi(q){const o={ultimo:'a última vez',lista:'os registos',contar:'quantas vezes',soma_agua:'água de rega',soma_horas:'horas',custos:'custos'+(q.grupo?' de '+q.grupo:''),receita:'receita e margem',producao:'produção',intervalo:'intervalo de segurança',stock:'stock',planeado:'o que está por fazer'}[q.consulta];
 return o?[o,q.tipo&&!['custos','receita','producao','intervalo','stock'].includes(q.consulta)?NT[q.tipo][1]:'',q.produto,q.alvo,q.trabalho,q.parcelas.map(nomeP).join(', '),q.porParcela?'por parcela':'',q.de||q.ate?periodo(q).t:q.campanha?'campanha de '+q.campanha:'',q.comparar?'comparado com '+q.comparar:''].filter(Boolean).join(' · '):''}
export function responder(q){const r=responde(q);return{...r,linhas:r.linhas||[],fontes:r.fontes||[],percebi:percebi(q),avisos:[...q.avisos,...(r.avisos||[])]}}
function responde(q){
 // dois anos lado a lado: a mesma pergunta, uma vez para cada um
 if(q.comparar&&(['contar','lista','soma_agua','soma_horas'].includes(q.consulta)||q.consulta==='custos'&&(q.produto||q.alvo||q.trabalho))){const a=q.campanha||campNow()+1,R=[a,q.comparar].map(c=>({c,...responde({...q,consulta:q.consulta==='lista'?'contar':q.consulta,campanha:c,comparar:null,de:null,ate:null})}));
  return{texto:'Comparação:',linhas:R.map(r=>r.texto),avisos:[...R.flatMap(r=>(r.avisos||[]).filter(v=>!/^Mostro/.test(v)).map(v=>r.c+': '+v)),a===campNow()+1?`A campanha de ${a} ainda vai a meio.`:''].filter(Boolean),fontes:R.flatMap(r=>r.fontes||[])}}
 if(q.consulta==='conselho')return{texto:'Isso não lhe digo: produtos, doses e a decisão de tratar ficam no rótulo, na DGAV e consigo. Os riscos de hoje estão em Riscos.'};
 if(q.consulta==='ordem')return{texto:'Só respondo a perguntas: não apago, não mudo nem registo nada. Para isso use «Registar» ou a própria ficha.'};
 if(q.consulta==='nao_sei')return{texto:'Ainda não sei responder a isso.'};
 if(q.fora&&!q.parcelas.length)return{texto:'Não respondi, para não falar de outra parcela.'};
 const ids=q.parcelas.length?q.parcelas:all('parcelas').map(p=>p.id),area=id=>aReal(S.parcelas.get(id)),que=q.produto||q.alvo||q.trabalho||'';
 if(q.consulta==='ultimo'){const{L,P}=procura(q,true);if(q.porParcela||q.parcelas.length>1){const F=[],linhas=ids.map(id=>{const z=L.find(({x})=>parcsDe(x).includes(id));if(z)F.push(z);return nomeP(id)+': '+(z?linha(z):'nada registado')});return{texto:'Última vez em cada parcela:',linhas,fontes:[...new Set(fontes(F))]}}
  return L.length?{texto:`A última vez foi a ${fdate(L[0].x.data)}.`,linhas:L.filter(z=>z.x.data===L[0].x.data).map(linha),fontes:fontes(L.filter(z=>z.x.data===L[0].x.data))}:{texto:`Não há nada registado${que?' de '+que:''} ${P.t}`.trim()+'.'}}
 if(q.consulta==='lista'||q.consulta==='contar'||q.consulta==='planeado'){const pl=q.consulta==='planeado',{L,P}=procura(q,false,pl),n=q.tipo?NT[q.tipo]:pl?['coisa por fazer','coisas por fazer']:['registo','registos'];
  const t=L.length?`${L.length} ${n[L.length>1?1:0]}${que?' de '+que:''}${pl?'':' '+P.t}.`:`${pl?'Nada marcado':'Nada registado'}${que?' de '+que:''}${pl?'':' '+P.t}.`;
  if(q.porParcela&&q.consulta==='contar'&&q.parcelas.length!==1)return{texto:t,linhas:ids.map(id=>[id,L.filter(({x})=>parcsDe(x).includes(id)).length]).sort((a,b)=>b[1]-a[1]).map(([id,k])=>`${nomeP(id)}: ${k}`),fontes:fontes(L)};
  return{texto:t,linhas:(pl?[...L].reverse():L).slice(0,10).map(linha),avisos:L.length>10?[`Mostro 10 de ${L.length}.`]:[],fontes:fontes(L)}}
 if(q.consulta==='soma_horas'){const{L,P}=procura({...q,tipo:q.tipo||'trabalhos'}),t=q.tipo||'trabalhos',h=L.map(({x})=>num(x.horas)),sem=h.filter(v=>v==null).length;
  // nos trabalhos, as horas do registo já são o total de toda a gente
  return L.length?{texto:`${sem?'Pelo menos ':''}${fn(sum(h.filter(v=>v!=null)),1)} horas em ${L.length} ${NT[t][L.length>1?1:0]} ${P.t}.`,avisos:sem?[`${sem} sem horas apontadas.`]:[],linhas:L.slice(0,10).map(linha),fontes:fontes(L)}:{texto:`Nada registado ${P.t}.`}}
 if(q.consulta==='soma_agua'){const{L,P}=procura({...q,tipo:'regas'}),de=id=>resumoRegas(L.filter(({x})=>x.parcela===id).map(z=>z.x),area),R=resumoRegas(L.map(z=>z.x),area);if(!L.length)return{texto:`Não há regas registadas ${P.t}.`};
  let X=ids.map(id=>({id,r:de(id)})).filter(o=>o.r.n);if(q.ordem)X.sort((a,b)=>(q.ordem==='maior'?-1:1)*((a.r[q.porHa?'mm':'m3']??-1)-(b.r[q.porHa?'mm':'m3']??-1)));
  return{texto:`${R.semDados?'Pelo menos ':''}${R.m3==null?'água por apurar':fn(R.m3,1)+' m³'} em ${R.n} ${R.n>1?'regas':'rega'} ${P.t}.`,linhas:X.map(({id,r})=>`${nomeP(id)}: ${r.m3==null?'por apurar':fn(r.m3,1)+' m³'}${r.mm!=null?' · '+fn(r.mm,1)+' mm':''} em ${r.n}`),avisos:[R.semDados?`${R.semDados} sem duração nem volume.`:'',R.calculados?'Parte do volume foi calculada.':''].filter(Boolean),fontes:fontes(L)}}
 const anos=[q.campanha||campNow()+1,...(q.comparar&&q.comparar!==q.campanha?[q.comparar]:[])],datas=a=>{const[i,f]=campLimites(a);return `${fdate(i)} a ${fdate(f)}`};
 if(q.consulta==='custos'){const g=q.grupo?GRUPOS[q.grupo]:null,um=a=>{const C=custosAno(String(a)),v=q.parcelas.length?sum(q.parcelas.map(p=>g?C.R.get(p)[g]:sum(Object.values(C.R.get(p))))):g?C.tot[g]:C.total,f=g?C.falta[g]:C.nFalta;return{a,C,v,f}},txt=(v,f)=>f&&!(v>0)?'por apurar':(f?'pelo menos ':'')+eur(v),K=anos.map(um);
  const avisos=[q.de||q.ate?'Os custos são por campanha inteira, não por dias.':'',que?`Não sei separar o custo só de ${que}.`:'',...K.filter(k=>k.f).map(k=>`${k.a}: ${k.f} sem preço ou custo completo.`),q.parcelas.length&&K.some(k=>k.C.porRepartir>.005)?'Há custos que não se conseguem repartir por parcela.':''].filter(Boolean);
  // um tipo de despesa (gasóleo, seguro…) soma-se pelos próprios registos
  const dt=que&&all('despesas').some(x=>radical(x.tipo,que));
  if(dt){const{L,P}=procura({...q,tipo:'despesas',produto:null,alvo:null,trabalho:null}),M=L.filter(({x})=>radical(x.tipo,que)),sem=M.filter(({x})=>num(x.valor)==null).length;return{texto:M.length?`Em ${que}, ${sem?'pelo menos ':''}${eur(sum(M.map(({x})=>num(x.valor)||0)))} ${P.t}.`:`Nenhuma despesa de ${que} ${P.t}.`,linhas:M.slice(0,10).map(linha),avisos:sem?[`${sem} sem valor.`]:[],fontes:fontes(M)}}
  const tt=q.trabalho&&all('trabalhos').some(x=>radical(x.tipo,q.trabalho));
  if(tt){const{L,P}=procura({...q,tipo:'trabalhos',produto:null,alvo:null}),sem=L.filter(({x})=>num(x.custo)==null).length,v=sum(L.map(({x})=>num(x.custo)||0)),todo=!q.parcelas.length||L.every(({x})=>parcsDe(x).every(p=>q.parcelas.includes(p)));return{texto:L.length?`Em ${q.trabalho}, ${sem===L.length?'custo por apurar':(sem?'pelo menos ':'')+eur(v)} ${P.t}.`:`Nada registado de ${q.trabalho} ${P.t}.`,linhas:L.slice(0,10).map(z=>linha(z)+(num(z.x.custo)!=null?' · '+eur(num(z.x.custo)):' · sem custo')),avisos:[sem?`${sem} sem custo.`:'',todo?'':'Há trabalhos feitos também noutras parcelas: o custo é o total deles.'].filter(Boolean),fontes:fontes(L)}}
  if(que)return{texto:'Não respondi, para não dar um total que não é o que perguntou.',avisos};
  const onde=q.parcelas.length?' em '+q.parcelas.map(nomeP).join(', '):'',oq=q.grupo?'Em '+q.grupo+', ':'';
  let linhas=[];if(q.porParcela||q.ordem){linhas=ids.map(id=>{const c=K[0].C.R.get(id),v=g?c[g]:sum(Object.values(c));return{id,v,h:area(id)?v/area(id):null}}).sort((a,b)=>(q.ordem==='menor'?1:-1)*((q.porHa?a.h-b.h:a.v-b.v))).map(o=>`${nomeP(o.id)}: ${txt(o.v,K[0].f)}${o.h!=null?' · '+eur(o.h)+'/ha':''}`)}
  else if(!g&&!q.parcelas.length&&K.length===1)linhas=porTipo(String(anos[0])).map(x=>`${x.t}: ${x.v||!x.falta?eur(x.v):'por apurar'}`);
  return{texto:K.length>1?`${oq}${K.map(k=>`campanha de ${k.a}: ${txt(k.v,k.f)}`).join('; ')}${onde}.${K.every(k=>!k.f)?` Diferença: ${K[0].v>=K[1].v?'mais':'menos'} ${eur(Math.abs(K[0].v-K[1].v))}.`:''}`:`${oq}${txt(K[0].v,K[0].f)}${onde} na campanha de ${anos[0]} (${datas(anos[0])}).`,linhas,avisos}}
 const colh=(a,id)=>all('producoes').filter(x=>String(anoColhido(x))===String(a)&&(!id||x.parcela===id)&&(id||!q.parcelas.length||q.parcelas.includes(x.parcela)));
 // sem ano dito, ou com a desta campanha por começar, a última colheita que houve, e diz-se
 let nota='';if((!q.campanha||q.campanha>=campNow()+1)&&!q.comparar&&!colh(anos[0]).length){const u=[...new Set(all('producoes').map(anoColhido))].filter(Boolean).sort().pop();if(u&&+u!==anos[0]){nota=`Ainda não há colheita de ${anos[0]}: isto é da de ${u}.`;anos[0]=+u}}
 if(q.consulta==='producao'){const K=anos.map(a=>{const L=colh(a),sem=L.filter(x=>num(x.kg)==null).length;return{a,L,sem,kg:sum(L.map(x=>num(x.kg)||0))}}),tx=k=>!k.L.length?'sem colheita registada':k.sem&&!k.kg?'por apurar':(k.sem?'pelo menos ':'')+fn(k.kg,0)+' kg';
  let linhas=[];if(q.porParcela||q.ordem){linhas=ids.map(id=>{const L=colh(anos[0],id),sem=L.some(x=>num(x.kg)==null),kg=sum(L.map(x=>num(x.kg)||0));return{id,L,sem,kg,h:area(id)?kg/area(id)/1000:null}}).filter(o=>o.L.length).sort((a,b)=>(q.ordem==='menor'?1:-1)*(q.porHa?(a.h??0)-(b.h??0):a.kg-b.kg)).map(o=>`${nomeP(o.id)}: ${o.sem?'pelo menos ':''}${fn(o.kg,0)} kg${o.h!=null&&!o.sem?' · '+fn(o.h,1)+' t/ha':''}`)}
  return{texto:K.map(k=>`Colheita de ${k.a}: ${tx(k)}`).join('; ')+'.',linhas,avisos:[nota,...K.filter(k=>k.sem).map(k=>`${k.a}: ${k.sem} ${k.sem>1?'entregas':'entrega'} sem peso.`)].filter(Boolean),fontes:K.flatMap(k=>k.L.map(x=>'producoes:'+x.id))}}
 if(q.consulta==='receita'){const linhas=anos.map(a=>{const L=colh(a),r=receitaDe(L),C=custosAno(String(a)),c=q.parcelas.length?sum(q.parcelas.map(p=>sum(Object.values(C.R.get(p))))):C.total,m=margem(c,C.nFalta,r,L.length);return `${a}: recebido ${!L.length?'—':r.total==null?'por apurar':(r.emFalta&&!r.porLiq.length?'pelo menos ':'')+eur(r.total)+(r.porLiq.length?' até agora, falta a liquidação':'')}${r.previsto>.005?' (pelos quilos e pelo preço, sem pagamentos apontados)':''} · margem ${m.txt}`});return{texto:`Receita${anos.length>1?' de cada campanha':' da colheita de '+anos[0]}:`,linhas,avisos:nota?[nota]:[]}}
 if(q.consulta==='intervalo'){const I=parcIS().filter(o=>ids.includes(o.p.id));return{texto:'Pelo que está registado:',linhas:I.map(o=>`${o.p.nome}: ${o.fim&&o.fim>=today()?'não colher até '+fdate(o.fim)+(o.falta.length?', e há outro intervalo por confirmar':''):o.falta.length?'intervalo por confirmar':o.ult?'sem intervalo a decorrer':'sem tratamentos registados'}`),avisos:['Confirme sempre no rótulo.'],fontes:I.filter(o=>o.ult).map(o=>'tratamentos:'+o.ult.id)}}
 if(q.consulta==='stock'){const nm=r=>r.nome,L=stockTudo().filter(r=>!q.produto||casa(nm(r),q.produto));return L.length?{texto:q.produto?'Em stock, pelas entradas e pelo que se aplicou:':`${L.length} produtos com stock registado:`,linhas:L.slice(0,15).map(r=>`${nm(r)}: ${fn(r.q,2)} ${r.u}${r.q<0?' (confira: saiu mais do que entrou)':''}`),avisos:L.some(r=>r.semQ||r.nPend)?['Há aplicações sem quantidade certa: conte antes de contar com isto.']:[]}:{texto:q.produto?`Não há entradas de ${q.produto} no stock: não sei quanto tem.`:'Não há stock registado.'}}
 return{texto:'Ainda não sei responder a isso.'}}
