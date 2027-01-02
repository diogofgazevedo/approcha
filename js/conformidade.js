// Alertas de conformidade: informam, nunca impedem de registar (CLAUDE.md, «Conformidade»). Calculam-se a partir do que está
// no registo, por isso valem por igual para o que foi escrito à mão, importado, ditado, repetido ou feito sem rede.
// Cada alerta: {n, k, t, m, o, p, em}
//  n  'inc' incumprimento confirmado · 'conf' informação por confirmar · 'info' aviso informativo
//  k  assunto · t o que se passa · m porquê (o que diz a regra) · o origem · p produto · em data da verificação
import {contadorRever} from './partilha.js';
import {ALVOS,addD,esc,fdate,fn,num,today} from './util.js';
import {S,all} from './dados.js';
import {ambito} from './aplicacoes.js';
import {isLinha,isParcela,isProdutos,isRelevante,isColhida,lerUsos} from './intervalo.js';
import {serve} from './culturas.js';
import {concluidas} from './colheita.js';
import {pname} from './main.js';
import {CAT,TN,alvoMatch,catHist,dgavDe,doseOfU,fold,foraDe,intOfU,maxOf,nrm,prodKey,prodOrd,sidDe,tratAll,usosPorAlvo,variasTxt,mesmoNome} from './tratamentos.js';

export const NIV={inc:['t2','Incumprimento','incumprimento','incumprimentos'],conf:['t1','Por confirmar','por confirmar','por confirmar'],info:['t9','Aviso','aviso','avisos']};
const ORDEM=['inc','conf','info'];
const edicao=()=>CAT?String(CAT.meta?.ed||CAT.meta?.atualizado||'').slice(0,10):'';
const dias=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);
// nomes de inimigos que se reconhecem: os da app e todos os do catálogo. Um nome desconhecido não prova um incumprimento.
let IC=null,IN=new Set();
const inimigoConhecido=ini=>{if(IC!==CAT){IC=CAT;IN=new Set([...ALVOS.filter(a=>a!=='Outro'),...(CAT?.list||[]).flatMap(c=>c.usos.map(u=>u.i))].map(s=>nrm(s).join(' ')))}return IN.has(nrm(ini).join(' '))};

// ---- o que a DGAV diz de um produto, à data do tratamento ----
const maxData=L=>L.filter(Boolean).sort().pop()||'';
// prazo de utilização: o do produto ou, se todos os usos tiverem um, o do último; vale o que acabar primeiro
const prazo=(lu,us)=>[lu,us.length&&us.every(u=>u.lu)?maxData(us.map(u=>u.lu)):''].filter(Boolean).sort()[0]||'';
const G=u=>{const m=String(u||'').match(/^(mL|L|g|kg)\/(hL|ha)$/i);return m?{f:/^(mL|g)$/.test(m[1])?.001:1,g:/l$/i.test(m[1])?'L':'kg',b:m[2].toLowerCase()}:null};
// a mesma dose noutra unidade: mL e L, g e kg; entre hL e ha só com o volume de calda por hectare. null = não se compara
function emUnidade(v,de,para,calda){const a=G(de),b=G(para);if(de===para)return v;if(!a||!b||a.g!==b.g)return null;
 let x=v*a.f/b.f;if(a.b!==b.b){if(!(calda>0))return null;x=a.b==='hl'?x*calda/100:x*100/calda}return x}
function catalogo(x,p,A){
 const nome=p.nome,add=(n,k,t,m='')=>A.push({n,k,t,m,o:'DGAV',p:nome}),plano=x.estado==='Planeado',d=x.data||today(),ed=edicao();
 const foto=!plano&&p.dgav?.usos?(p.dgav.usos||[]).filter(serve):[],c=CAT?catHist(nome,sidDe(p)):null;
 if(!CAT&&!foto.length)return;
 // o catálogo de hoje só prova um incumprimento em tratamentos planeados ou feitos depois dessa edição; para trás, fica a dúvida
 const certo=plano||!ed||d>=ed,prova=certo?'inc':'conf',ressalva=certo?'':`O catálogo é de ${fdate(ed)}, posterior ao tratamento: confirme o que valia nessa data.`;
 const fora=foraDe(c);
 if(!foto.length){
  if(!c){if(!p.sid&&mesmoNome(nome).length>1)return add('conf','aut',`${nome}: ${variasTxt(nome)}`,'O nome não chega para saber qual é a autorização.');
   return add('conf','aut',`${nome}: não consta do catálogo DGAV para pereira — confirme se está autorizado`,ressalva)}
  if(fora)return add(prova,'aut',`${nome}: sem uso autorizado em pereira (na DGAV só em ${fora})`,ressalva)}
 // prazo e validade contam à data do tratamento, não à data em que se consulta
 const naFoto=foto.length&&p.dgav&&'lu' in p.dgav,usH=c&&!fora?(p.ini?usosPorAlvo(c,p.ini):c.usos):[];
 const lu=naFoto?prazo(p.dgav.lu,foto):prazo(c?.lu,usH)||prazo('',foto),val=naFoto?p.dgav.val||'':c?.val||'',ret=c?.retirado||'';
 const quando=plano?'data planeada':'data do tratamento';
 if(lu&&lu<d)add('inc','prazo',`${nome}: prazo de utilização terminado em ${fdate(lu)}, antes da ${quando} (${fdate(d)})`,'Depois do prazo de utilização, o produto já não pode ser aplicado.');
 else if(ret&&!lu&&d>=ret&&!naFoto)add('conf','retirado',`${nome}: retirado do catálogo DGAV para pereira (desde a edição de ${fdate(ret)}) — confirme se ainda o podia usar`,'A DGAV não indica até quando se podia utilizar.');
 else if(ret)add('info','retirado',`${nome}: retirado do catálogo DGAV para pereira desde a edição de ${fdate(ret)}${d<ret?', depois deste tratamento':lu?`, com utilização permitida até ${fdate(lu)}`:''}`);
 else if(!lu&&val&&val<d)add('conf','validade',`${nome}: autorização válida até ${fdate(val)}, antes da ${quando} — confirme se foi renovada`,'O produto continua no catálogo e a DGAV não indica prazo de utilização.');
 // uso autorizado para o inimigo
 const alvo=p.ini||x.alvo||'',us=foto.length?foto:p.ini?usH:(c?.usos||[]).filter(u=>x.alvo&&x.alvo!=='Outro'&&alvoMatch(x.alvo,u.i,c.func));
 if(!us.length){
  if(!alvo||alvo==='Outro')return add('conf','uso',`${nome}: inimigo por indicar, não dá para confirmar o uso autorizado`);
  const lista=[...new Set((c?.usos||[]).map(u=>u.i))].slice(0,6).join(', '),sabe=inimigoConhecido(alvo);
  return add(sabe&&!ret?prova:'conf','uso',`${nome}: sem uso autorizado em pereira para ${alvo.split(' (')[0]} (autorizado para: ${lista})`,sabe?ressalva:`O catálogo não reconhece «${alvo}».`)}
 if(p.tp)return;
 const dv=num(p.dose),ds=us.map(doseOfU).filter(Boolean);
 if(dv!=null&&ds.length){
  const L=ds.map(o=>({o,v:emUnidade(dv,p.un,o.un,num(x.calda))})),max=L.filter(l=>l.v!=null);
  if(!max.length)add('conf','dose',`${nome}: a dose (${fn(dv,3).replace(/,?0+$/,'')} ${p.un||'sem unidade'}) não se consegue comparar com a da DGAV (${ds.map(o=>o.dose+' '+o.un).join('; ')})`,'Falta a unidade ou o volume de calda por hectare.');
  else if(max.every(l=>l.v>l.o.dose*1.0001)){const o=max.reduce((a,b)=>b.o.dose>a.o.dose?b:a).o;
   add('inc','dose',`${nome}: a dose indicada (${dv.toLocaleString('pt-PT')} ${p.un}) é superior à máxima autorizada para ${us[0].i||alvo} (${o.dose.toLocaleString('pt-PT')} ${o.un})`)}
  else if(max.some(l=>l.v>l.o.dose*1.0001))add('conf','dose',`${nome}: a dose só cabe num dos usos autorizados`,'A DGAV tem doses diferentes conforme o uso.')}
}

// Passagens anteriores do mesmo produto na mesma parcela, para o intervalo entre aplicações
// `g`: o que ficou verificado ao guardar. As outras aplicações contam sempre como estão hoje (pode ter-se metido uma com data
// anterior); a regra é a da ficha e, sem ela, a do catálogo: se for de outra edição, não prova nada.
function intervalo(x,p,A,g=null){
 const daFicha=!!p.dgav?.usos?.length;if(!daFicha&&!CAT){A.push(...(g?.L||[]).filter(a=>a.k==='intervalo'&&a.p===p.nome).map(a=>({...a,em:g.em})));return}
 const us=(p.dgav?.usos?.length?p.dgav.usos:(c=>c&&p.ini?usosPorAlvo(c,p.ini):[])(CAT&&catHist(p.nome,sidDe(p)))),mins=us.map(u=>+((intOfU(u).match(/^(?:mín\. )?(\d+)/)||[])[1]||0));
 const min=mins.length?Math.min(...mins):0;if(!min||!x.data)return;
 const k=prodKey(p),a=ambito(x,p);let pior=null;
 for(const y of anterioresDe(k)){if(y.x.id===x.id||y.x.data>x.data||(y.x.data===x.data&&(y.x.hora||'')>=(x.hora||'')))continue;
  const b=ambito(y.x,y.p),comuns=a.ids.filter(i=>b.ids.includes(i));if(!comuns.length)continue;
  const n=dias(y.x.data,x.data);if(n>=min)continue;
  const certo=!a.pendente&&!b.pendente&&(daFicha||!g||g.ed===edicao());if(!pior||certo&&!pior.certo||n<pior.n)pior={n,certo,comuns,data:y.x.data,pend:b.pendente}}
 if(pior)A.push({n:pior.certo?'inc':'conf',k:'intervalo',t:`${p.nome}: ${pior.n} ${pior.n===1?'dia':'dias'} depois da aplicação anterior (${fdate(pior.data)}), quando o mínimo são ${min}`,m:`Em ${pior.comuns.map(pname).join(', ')}${pior.certo?'':a.pendente||pior.pend?', com parcelas por confirmar':'. O catálogo mudou desde o registo: confirme o intervalo que valia'}.`,o:'DGAV',p:p.nome})}

// assinatura do que foi verificado: se a ficha mudar por outro lado, o que estava guardado deixa de valer
const assina=x=>{let h=5381;for(const c of JSON.stringify([x.data,x.estado,num(x.calda),(x.produtos||[]).filter(p=>p.nome).map(p=>[p.nome,p.sid||'',p.ini||'',num(p.dose),p.un||''])]))h=(h*33^c.charCodeAt(0))>>>0;return h.toString(36)};

// contas que servem a todos os registos de um ecrã: fazem-se uma vez e deitam-se fora a seguir
let ORD=null,ANT=null;const largar=()=>setTimeout(()=>{ORD=ANT=null},0);
const ordem=()=>{if(!ORD){ORD=prodOrd('');largar()}return ORD};
function anterioresDe(k){if(!ANT){ANT=new Map();largar();for(const x of tratAll())if(x.estado==='Realizado'&&x.data)for(const p of x.produtos)if(!p.tp&&p.nome){const q=prodKey(p);ANT.has(q)?ANT.get(q).push({x,p}):ANT.set(q,[{x,p}])}}return ANT.get(k)||[]}

// `conta(p)` → {n,rever,mx}: a quantas aplicações vai, com esta. Na ficha aberta vem de lá; senão, do que está registado.
export function alertasTrat(x0,{conta}={}){
 const x=TN(x0),A=[],hoje=today(),plano=x.estado==='Planeado',ps=x.produtos.filter(p=>p.nome),parcs=(x.parcelas||[]).filter(Boolean);
 const add=(n,k,t,m='',p='')=>A.push({n,k,t,m,o:'Registo',p});
 if(num(x0.curso))add('conf','curso','Ainda a decorrer: falta terminar','Toque em «Terminar» no ecrã Hoje.');
 comuns(x,A);if(!ps.length)add('conf','produto','Nenhum produto indicado');
 if(!parcs.length)add('conf','parcelas','Parcelas por confirmar','Sem parcelas não há área, contagens nem intervalo de segurança por parcela.');
 for(const p of ps)if(parcs.length&&ambito(x,p).pendente)add('conf','parcelas',`${p.nome} · parcelas por confirmar`,'O consumo, o custo e a proteção ficam por apurar.',p.nome),A.at(-1).q=[ps.indexOf(p)];
 const nuas=ps.length&&!ps.some(p=>ambito(x,p).pendente)?parcs.filter(id=>!ps.some(p=>ambito(x,p).ids.includes(id))):[];
 if(nuas.length)add('conf','parcelas',`${nuas.map(id=>pname(id)).join(', ')}: nenhum produto atribuído`,'Não conta como tratada nem como protegida.');
 const total=num(x.caldaTotal);
 if((total>0||num(x.calda)>0)&&!(num(x.area)>0))add('conf','area','Falta a área tratada. O volume será guardado, mas o cálculo por hectare fica por apurar.');
 if(!plano&&!(total>0)&&!(num(x.calda)>0))add('conf','volume','Volume total por confirmar.');
 const v=num(x.meteo?.v);if(v!=null&&v>=19)A.push({n:'info',k:'vento',t:'Vento forte para pulverizar ('+fn(v,0)+' km/h)',m:'A partir de 19 km/h há risco de arrastamento.',o:'Meteorologia',p:''});
 const eq=String(x.equip||x.condicoes||'').trim()&&all('equipamentos').find(q=>q.nome&&/pulveriz|atomiz|turbin/i.test([q.tipo,q.nome].join(' '))&&fold(x.equip||x.condicoes).includes(fold(q.nome)));
 if(eq&&x.data){if(!eq.ipp)A.push({n:'conf',k:'inspecao',t:`${eq.nome}: data da inspeção por indicar`,m:'O pulverizador tem de ter a inspeção em dia.',o:'Equipamentos',p:''});
  else if(eq.ipp<x.data)A.push({n:'inc',k:'inspecao',t:`${eq.nome}: inspeção válida só até ${fdate(eq.ipp)}`,m:`O tratamento é de ${fdate(x.data)}.`,o:'Equipamentos',p:''})}
 const fito=ps.filter(p=>!p.tp),isP=isProdutos(x,hoje,'',dgavDe),O=conta?null:ordem();
 // de que linha é cada alerta: dois produtos podem ter o mesmo nome e autorizações diferentes
 const marca=(p,f)=>{const n=A.length;f();const dup=parcs.length>1&&ps.some(q=>q!==p&&q.nome===p.nome);for(const a of A.slice(n)){a.q=[ps.indexOf(p)];if(dup&&!/^Em /.test(a.m))a.m=[`Em ${ambito(x,p).ids.map(pname).join(', ')}.`,a.m].filter(Boolean).join(' ')}};
 for(const p of fito)marca(p,()=>{
  const mx=maxOf(p),c=conta?conta(p):(o=>o?{n:o.n,rever:o.pendente,certas:o.certas}:null)(O[x.id+'|'+prodKey(p)]);
  if(!mx)add('conf','maximo',`${p.nome} · máximo de aplicações por confirmar`,'',p.nome);
  else if(c){if(c.n===mx)A.push({n:'info',k:'maximo',t:`${p.nome} · ${c.rever?'confirmar parcelas · ':''}limite atingido · ${c.n} de ${mx}`,m:'Mais nenhuma aplicação nesta campanha.',o:'Limite de aplicações',p:p.nome});
   // um excesso já provado numa parcela não desce a dúvida por haver outras aplicações por confirmar
   else if(c.rever&&c.certas>mx)A.push({n:'inc',k:'maximo',t:`${p.nome} · limite ultrapassado · ${c.certas} de ${mx} na campanha`,m:`Contagem por parcela e campanha. Podem ser ${c.n}, com as aplicações que têm parcelas por confirmar.`,o:'Limite de aplicações',p:p.nome});
   else if(c.n>mx)A.push({n:c.rever?'conf':'inc',k:'maximo',t:`${p.nome} · ${c.rever?'possível excesso, confirmar as parcelas':'limite ultrapassado'} · ${c.n} de ${mx} na campanha`,m:'Contagem por parcela e campanha.',o:'Limite de aplicações',p:p.nome})}
  const e=isLinha(p),lp=isP.find(l=>l.p===p);
  if(num(p.dose)==null)add('conf','dose',`${p.nome}: dose por confirmar${p.dose?` («${p.dose}»)`:''}`,'Sem dose não se apura o consumo nem se compara com o máximo autorizado.',p.nome);
  if(!e.certo)add('conf','is',p.nome+' · intervalo de segurança por confirmar'+(e.epoca?' (só dispensado na época autorizada)':''),'',p.nome);
  if(lp?.motivo&&CAT)A.push({n:lp.grave?'inc':'conf',k:'is',t:`${p.nome} · Intervalo por validar: ${lp.motivo}`,m:'Fica registado como escreveu, mas a parcela não aparece com o intervalo cumprido.',o:'DGAV',p:p.nome})});
 if(fito.length&&!CAT)A.push({n:'conf',k:'catalogo',t:'Catálogo da DGAV não disponível: não foi possível ver se a dose, o IS ou a autorização mudaram.',m:'Verifica-se sozinho quando houver catálogo.',o:'DGAV',p:''});
 const g=x0.alertas,vale=!conta&&g&&g.s===assina(x);
 // num tratamento feito ficam as condições da DGAV verificadas quando se guardou; o catálogo de hoje não as reescreve
 if(vale&&g.ed&&!plano){A.push(...g.L.filter(a=>a.o==='DGAV'&&!['is','catalogo','intervalo'].includes(a.k)).map(a=>({...a,em:g.em})));for(const p of fito)marca(p,()=>intervalo(x,p,A,g))}
 else{for(const p of fito)marca(p,()=>{catalogo(x,p,A);intervalo(x,p,A)});if(vale)A.push(...g.L.filter(a=>a.k==='mudou').map(a=>({...a,em:g.em})))}
 return arruma(A)}
// Os alertas de uma linha do tratamento. Dois produtos podem ter o mesmo nome e autorizações diferentes: manda a linha, não o nome.
export const alertasDe=(L,x,p)=>{const i=x.produtos.filter(q=>q.nome).indexOf(p);return L.filter(a=>a.q&&i>=0?a.q.includes(i):!a.p||a.p===p.nome)};
// servem a qualquer registo
function comuns(x,A){
 for(const[,c,v]of x.porLer||[])A.push({n:'conf',k:'porler',t:`${c}: «${v}» por confirmar`,m:'Não se consegue ler como um número. Está guardado como foi escrito.',o:'Registo',p:''});
 if(x.conflito?.length)A.push({n:'conf',k:'conflito',t:'Mudado em dois aparelhos ao mesmo tempo',m:'Escolha o valor certo em Definições › Estado do sistema.',o:'Sincronização',p:''})}
const arruma=A=>{const v=new Map();return A.filter(a=>{const k=a.t+'|'+(a.q?a.m:''),b=v.get(k);if(!b){v.set(k,a);return true}if(a.q&&b.q)b.q=[...new Set([...b.q,...a.q])];return false}).map(a=>({em:today(),...a})).sort((a,b)=>ORDEM.indexOf(a.n)-ORDEM.indexOf(b.n))};

// Para guardar com o registo: o que se verificou, quando, e com que edição do catálogo. Guardar outra vez uma ficha feita que
// não mudou mantém a verificação da altura.
export function carimbar(x,{L=null,antes=null}={}){
 const t=TN(x),s=assina(t),g=antes?.alertas;
 const base=g&&g.ed&&g.s===s&&t.estado!=='Planeado'?{...x,alertas:g}:{...x,alertas:undefined};
 const A=base.alertas?alertasTrat(base):L||alertasTrat(base);
 return {...x,alertas:{em:base.alertas?g.em:today(),ed:base.alertas?g.ed:edicao(),s,L:A.map(({em,...a})=>a)},avisos:A.map(a=>a.t)}}

// ---- colheitas, observações e restantes registos ----
function alertasColheita(x){
 const A=[],add=(n,k,t,m='',o='Registo')=>A.push({n,k,t,m,o,p:''});
 if(num(x.kg)==null)add('conf','kg','Quilos por confirmar','Esta entrega não entra nos totais, na produtividade nem na receita.');
 if(x.tot||!x.data)return A;
 if(x.apanha&&x.apanha>x.data)add('conf','apanha',`Data da apanha (${fdate(x.apanha)}) depois da entrega (${fdate(x.data)})`);
 const d=x.apanha&&x.apanha<=x.data?x.apanha:x.data;
 if(Object.hasOwn(x,'apanha')&&!x.apanha)add('conf','apanha','Data da apanha por confirmar','Sem ela não se confirma o intervalo de segurança; viu-se só pela data da entrega.');
 if(x.kgTot!=null&&num(x.kg)!=null)add('conf','kg',`Quilos repartidos ${x.kgRep||'pela área'}: ${fn(x.kgTot,0)} kg no total`,'Corrija se souber o que deu cada parcela.');
 if(!x.parcela)return A;
 const r=isParcela(tratAll().filter(t=>!t.data||t.data>=addD(d,-400)),x.parcela,d,{dgav:dgavDe,concluidas:concluidas(x.parcela).filter(c=>c.data<d)});
 // só o dia da apanha prova um incumprimento: a fruta entregue podia já estar colhida antes do tratamento
 const certa=!!x.apanha&&x.apanha<=x.data;
 for(const l of r.corre)add(certa&&l.x.data<d&&!ambito(l.x,l.p).pendente&&l.x.parcelas.length?'inc':'conf','is',`${l.p.nome}: ${certa?'colheita':'entrega'} antes de acabar o intervalo de segurança (${fdate(l.fim)})${certa?'':', com a data da apanha por confirmar'}`,`Aplicado a ${fdate(l.x.data)}; ${certa?'apanha':'entrega'} a ${fdate(d)}.`,'Intervalo de segurança');
 for(const l of r.falta.filter(l=>!l.corre&&isRelevante(l.x.data,d)))add('conf','is',`${l.p.nome}: intervalo de segurança por confirmar`,`Aplicado a ${fdate(l.x.data)}.`,'Intervalo de segurança');
 return A}
function alertasObs(x){
 const A=[],s=x.sintomas,n=num(x.nivel),add=(t,m='')=>A.push({n:'conf',k:'observacao',t,m,o:'Registo',p:''});
 if((s==='Vi sintomas'||s==='Não vi sintomas')&&(!x.alvo||x.alvo==='—'))add('Falta indicar o que observou');
 if(s==='Não observado'&&(n!=null||x.limiar==='Sim')||s==='Não vi sintomas'&&(n>0||x.limiar==='Sim')||s==='Vi sintomas'&&n===0)
  add('A observação, o nível e o limiar não batem certo',`«${s}»${n!=null?', nível '+fn(n,1).replace(/,0$/,''):''}${x.limiar?', limiar atingido: '+x.limiar:''}. Não conta como observação limpa.`);
 return A}
// Trabalhos antigos feitos em várias parcelas: ficava um registo por parcela, cada um com as horas e o custo todos.
let REP=null;const chRep=x=>[x.data,x.tipo,x.estado||'',num(x.horas)??'',num(x.custo)??'',num(x.pessoas)??'',x.notas||''].join('|');
function repetidos(x){
 if(x.parcelas||!x.parcela||num(x.horas)==null&&num(x.custo)==null)return 0;
 if(!REP){REP=new Map();setTimeout(()=>REP=null,0);for(const y of all('trabalhos'))if(!y.parcelas&&y.parcela){const k=chRep(y);REP.set(k,(REP.get(k)||new Set()).add(y.parcela))}}
 return REP.get(chRep(x))?.size||0}
// Dois registos com os mesmos valores, no mesmo dia e nas mesmas parcelas: pode ter-se guardado duas vezes.
const IGC={regas:['horas','hora','mm','m3'],adubacoes:['adubo','qtd','un','tipo'],producoes:['kg','palotes','rec','apanha'],calibres:['diam','und'],despesas:['tipo','valor','fornecedor','fatura'],trabalhos:['tipo','estado','horas','custo','quem'],fertirrega:['adubo','horas','agua','estado'],maquinas:['tipo','maquina','horas','litros','custo'],ocorrencias:['tipo','estragos','notas']};
let IGU={};const chIg=(mid,x)=>{const v=IGC[mid].map(k=>x[k]??'');return v.some(y=>y!=='')&&x.data&&!x.hist&&!x.tot?[x.data,(x.parcelas?.length?[...x.parcelas].sort():[x.parcela||'']).join(),...v].join('|'):''};
function iguais(mid,x){
 if(!IGC[mid])return 0;const k=chIg(mid,x);if(!k)return 0;
 if(!IGU[mid]){const m=IGU[mid]=new Map();setTimeout(()=>{delete IGU[mid]},0);for(const y of all(mid)){const c=chIg(mid,y);if(c)m.set(c,(m.get(c)||0)+1)}}
 return IGU[mid].get(k)||0}
export function alertas(mid,x){
 if(mid==='tratamentos')return alertasTrat(x);
 const A=mid==='producoes'?alertasColheita(x):mid==='registos'?alertasObs(x):[];
 if(['producoes','registos','regas','adubacoes','trabalhos','calibres','fertirrega'].includes(mid)&&!x.parcela&&!x.parcelas?.length&&!(mid==='trabalhos'&&['Reparações','Manutenção da rega','Outro'].includes(x.tipo)))A.push({n:'conf',k:'parcelas',t:'Parcela por confirmar',m:'',o:'Registo',p:''});
 comuns(x,A);
 if(mid==='trabalhos'){const n=repetidos(x);if(n>1)A.push({n:'conf',k:'repetido',t:`${n} registos iguais no mesmo dia, um por parcela`,m:'Se as horas ou o custo eram o total, estão contados '+n+' vezes. Junte as parcelas num só registo e apague os outros.',o:'Registo',p:''})}
 {const n=iguais(mid,x);if(n>1)A.push({n:'conf',k:'igual',t:`${n} registos iguais no mesmo dia`,m:'Se guardou duas vezes, apague um. Se foram mesmo '+n+', fica como está.',o:'Registo',p:''})}
 if(['trabalhos','ocorrencias','maquinas'].includes(mid)&&!x.tipo)A.push({n:'conf',k:'tipo',t:mid==='trabalhos'?'Tipo de trabalho por confirmar':'Falta dizer o que foi',m:'',o:'Registo',p:''});
 if(mid==='maquinas'&&!x.maquina)A.push({n:'conf',k:'maquina',t:'Máquina por confirmar',m:'',o:'Registo',p:''});
 if(mid==='maquinas'&&x.maquina&&num(x.horas)!=null&&contadorRever(all('maquinas').filter(y=>y.maquina===x.maquina)).some(y=>y.id===x.id))A.push({n:'conf',k:'contador',t:'Contador abaixo de uma leitura anterior',m:'Reveja as horas ou diga nas notas se o contador foi trocado. Até lá não se calculam os litros por hora.',o:'Registo',p:''});
 if(num(x.curso))A.push({n:'conf',k:'curso',t:'Ainda a decorrer: falta terminar',m:'Toque em «Terminar» no ecrã Hoje, ou escreva a duração.',o:'Registo',p:''});
 if(mid==='regas'&&!x.hist&&!num(x.curso)&&[x.horas,x.mm,x.m3,x.m3Tot].every(v=>num(v)==null))A.push({n:'conf',k:'quantidade',t:'Duração ou volume por confirmar',m:'',o:'Registo',p:''});
 if(mid==='regas'&&num(x.m3Tot)!=null&&num(x.m3)==null)A.push({n:'conf',k:'quantidade',t:`${fn(num(x.m3Tot),1)} m³ no total, por repartir`,m:'Falta a área de alguma parcela. O total conta inteiro, uma vez.',o:'Registo',p:''});
 if(mid==='regas'&&!x.hist&&num(x.mm)>0&&num(x.m3)>0){const ha=num(S.parcelas.get(x.parcela)?.area),reg=num(x.m3)/(num(x.mm)*10);if(ha&&Math.abs(reg/ha-1)>.1)A.push({n:'conf',k:'area',t:`${fn(num(x.m3),1)} m³ e ${fn(num(x.mm),1)} mm dão ${fn(reg,2)} ha regados; a parcela tem ${fn(ha,2)}`,m:reg<ha?'Está certo se só regou uma parte. Senão, corrija um dos valores.':'Corrija um dos valores.',o:'Registo',p:''})}
 {const d=mid==='calibres'&&!x.und&&!x.hist&&(String(x.diam||'').match(/\d+(?:[.,]\d+)?/g)||[]).map(num);if(d?.length&&Math.max(...d)<15)A.push({n:'conf',k:'unidade',t:'Diâmetros em milímetros ou em centímetros?',m:'Contam como milímetros até o dizer na ficha.',o:'Registo',p:''})}
 // enganos de escrita: guardam-se, mas dizem-se
 if(!x.hist&&x.data>today()&&x.estado!=='Planeado')A.push({n:'conf',k:'data',t:`Data no futuro (${fdate(x.data)})`,m:'Está dado como feito. Confirme o dia, ou marque como planeado.',o:'Registo',p:''});
 for(const[k,t]of[['horas','Horas'],['mm','Água'],['m3','Volume'],['kg','Quilos'],['palotes','Palotes'],['litros','Litros'],['qtd','Quantidade'],['pessoas','Pessoas']])if(num(x[k])<0)A.push({n:'conf',k:'negativo',t:`${t} abaixo de zero`,m:'Confirme o número.',o:'Registo',p:''});
 // valores que só costumam aparecer quando falta uma vírgula ou há um zero a mais: não dizem nada sobre o pomar, pedem só para rever
 {const d=(t,m='Veja se falta uma vírgula ou se há um zero a mais.')=>A.push({n:'conf',k:'exagero',t,m,o:'Registo',p:''}),v=k=>num(x[k])||0;
  if(!x.hist&&!x.tot){
   if(mid==='regas'&&v('horas')>48)d(`${fn(v('horas'),0)} horas de rega seguidas`);
   if(mid==='regas'&&v('mm')>100)d(`${fn(v('mm'),0)} mm numa só rega`);
   if(mid==='trabalhos'&&v('horas')>100*Math.max(1,v('pessoas'))&&(v('pessoas')||v('horas')>500))d(`${fn(v('horas'),0)} horas de trabalho num só registo`);
   if(mid==='producoes'&&v('kg')&&v('palotes')&&v('kg')/v('palotes')>1000)d(`${fn(v('kg')/v('palotes'),0)} kg por palote`);
   else if(mid==='producoes'&&v('kg')>300000)d(`${fn(v('kg'),0)} kg numa só entrega`);
   if(mid==='maquinas'&&v('litros')>1000)d(`${fn(v('litros'),0)} litros de combustível de uma vez`)}}
 for(const[k,t]of[['nivel','Nível de ataque'],['estragos','Estragos']])if(num(x[k])>100)A.push({n:'conf',k:'percentagem',t:`${t} acima de 100 %`,m:'Confirme o número.',o:'Registo',p:''});
 if(mid==='adubacoes'&&num(x.qtd)!=null&&!x.un)A.push({n:'conf',k:'unidade',t:'Unidade da quantidade por confirmar',m:'Sem saber se são kg por hectare ou no total, não desconta no stock.',o:'Registo',p:''});
 if(mid==='adubacoes'&&!x.adubo)A.push({n:'conf',k:'adubo',t:'Adubo por confirmar',m:'Não desconta no stock nem entra no custo.',o:'Registo',p:''});
 if(mid==='despesas'&&!x.tipo)A.push({n:'conf',k:'tipo',t:'Tipo de despesa por confirmar',m:'',o:'Registo',p:''});
 if(mid==='despesas'&&num(x.valor)==null)A.push({n:'conf',k:'valor',t:'Valor por confirmar',m:'Não entra nos custos.',o:'Registo',p:''});
 if(mid==='fertirrega'&&!(x.adubos||[]).some(a=>a.nome)&&!x.adubo)A.push({n:'conf',k:'adubo',t:'Adubo por confirmar',m:'Não desconta no stock nem entra no custo.',o:'Registo',p:''});
 if(mid==='fertirrega')for(const a of x.adubos||[])if(a.nome&&num(a.q)==null)A.push({n:'conf',k:'quantidade',t:`${a.nome}: quantidade por confirmar`,m:'Não desconta no stock.',o:'Registo',p:a.nome});
 return arruma(A)}
// O que pesa na próxima colheita de uma parcela, tirando o IS, que tem etiqueta própria
export function alertasParcela(id){
 const c=concluidas(id),h=today(),out=[];
 for(const x of tratAll())if(x.estado==='Realizado'&&x.data&&x.data<=h&&isRelevante(x.data,h)&&!isColhida(x.data,h,c)&&(!x.parcelas.length||x.parcelas.includes(id)))
  for(const a of alertasTrat(x)){if(a.k==='is'||a.n==='info')continue;const ps=x.produtos.filter(p=>p.nome),P=a.q?a.q.map(i=>ps[i]).filter(Boolean):a.p?ps.filter(p=>p.nome===a.p):[];if(P.length&&P.every(p=>ambito(x,p).ids.length&&!ambito(x,p).ids.includes(id)))continue;out.push({...a,x})}
 return out}

// ---- mostrar ----
export const contaTxt=L=>ORDEM.map(n=>{const k=L.filter(a=>a.n===n).length;return k?`${k} ${NIV[n][k===1?2:3]}`:''}).filter(Boolean).join(' · ');
export const contaTags=L=>ORDEM.map(n=>{const k=L.filter(a=>a.n===n).length;return k?`<span class="tag ${NIV[n][0]}">${k} ${NIV[n][k===1?2:3]}</span>`:''}).join(' ');
const linha=a=>`<li><b class="n${a.n}">${NIV[a.n][1]}</b> ${esc(a.t)}${a.m?` <span>${esc(a.m)}</span>`:''}<small>${esc(a.o)} · verificado a ${fdate(a.em)}</small></li>`;
// compacto: as contagens à vista, o resto atrás de um toque
export const caixa=(L,{aberta=false,cls=''}={})=>L.length?`<details class="alr ${cls}"${aberta?' open':''}><summary>${contaTags(L)}</summary><ul>${L.map(linha).join('')}</ul></details>`:'';
// uma linha de texto por nível, para as exportações
export const alertasTxt=(L,n)=>L.filter(a=>!n||a.n===n).map(a=>(n?'':NIV[a.n][1]+': ')+a.t).join(' | ');
