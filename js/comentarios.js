// Comentários automáticos por regras: frases geradas pela própria app a partir do tempo, da previsão,
// do frio, da fase do pomar, dos modelos de risco e dos tratamentos. Sem serviços externos.
import {addD,esc,fdate,fn,pd,sum,today} from './util.js';
import {S,days,lastDay,stationOf} from './dados.js';
import {P,models,alertsFor,EPOCA,FEN,fen} from './modelos.js';
import {PV,prevAnalysis,frioData,necOf,fcTxt} from './meteo.js';
import {treatAlerts} from './alertas.js';
import {tratAll} from './tratamentos.js';
import {ambito} from './aplicacoes.js';

const nDias=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
const dnome=(d,t0)=>d===t0?'hoje':d===addD(t0,1)?'amanhã':pd(d).toLocaleDateString('pt-PT',{weekday:'long'});
const ep=n=>n===1?'da época anterior':`da média de ${n} épocas`;
const lista=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' e '+a[a.length-1];
const prods=x=>(x.produtos||[]).map(q=>q.nome).filter(Boolean).join(' + ')||'tratamento';
const anoHid=d=>{const x=pd(d);return x.getMonth()>=9?x.getFullYear():x.getFullYear()-1};

/* ---------- cada tema devolve {ic, n (0 normal, 1 atenção, 2 alerta), t (html)} ou null ---------- */
function cFase(t0){
 const y=t0.slice(0,4),F=FEN.map(([k,nome])=>({k,nome,d:fen(k,y)}));
 const col=F.find(f=>f.k==='col').d,prox=F.find(f=>f.d>t0);
 let agora;
 if(t0<F[0].d||t0>col)agora='repouso vegetativo';
 else{const a=[...F].reverse().find(f=>f.d<=t0);agora=a.k==='pv'?'abrolhamento (depois da ponta verde)':a.k==='fi'||a.k==='pf'?'floração':a.k==='ff'?'vingamento e crescimento dos frutos':'colheita'}
 const nx=prox||{nome:F[0].nome,d:fen('pv',String(+y+1))};
 const fl=t0>=addD(F.find(f=>f.k==='fi').d,-3)&&t0<=addD(F.find(f=>f.k==='ff').d,14);
 return {ic:'🌱',n:0,t:`O pomar está em <b>${agora}</b>. ${nx.nome.split(' (')[0]} prevista para ${fdate(nx.d).slice(0,5)} (${nDias(t0,nx.d)} dias)${fl?'; período sensível ao fogo bacteriano':''}.`};
}
function cFrio(est){
 const F=frioData(est.id);if(!F)return null;const v=F.now.dyn,nec=necOf('dyn'),pc=Math.min(100,v/nec*100);
 if(pc>=100){const r=F.fc('dyn');return {ic:'❄️',n:0,t:`Necessidade de frio <b>satisfeita</b>${r?.d?' a '+fdate(r.d):''} (${fn(v,1)} porções). A partir daqui conta o calor até à floração.`}}
 const a=F.avgAt('dyn');let cmp='';
 if(a&&a.v>0){const r=v/a.v;cmp=r>=1.1?`, <b>acima</b> ${ep(a.n)} à mesma data (${fn(a.v,1)})`:r<=0.9?`, <b>abaixo</b> ${ep(a.n)} à mesma data (${fn(a.v,1)})`:`, em linha ${ep(a.n).replace(/^da/,'com a')} (${fn(a.v,1)})`}
 const f=F.fc('dyn');
 return {ic:'❄️',n:a&&v<a.v*0.8?1:0,t:`Frio acumulado: <b>${fn(pc,0)} %</b> do necessário (${fn(v,1)} de ${fn(nec,0)} porções)${cmp}. ${fcTxt(f)}.`};
}
function cTempoRecente(est,t0){
 const l=lastDay(est.id);if(!l)return null;const d=days(est.id,addD(l,-6),l);if(!d.length)return null;
 const ch=sum(d.map(x=>x.chuva||0)),tmin=Math.min(...d.map(x=>x.tmin)),tmax=Math.max(...d.map(x=>x.tmax)),molh=sum(d.map(x=>x.molh||0));
 const atraso=nDias(l,t0);
 return {ic:'🌡️',n:atraso>1?1:0,t:`Últimos 7 dias em ${esc(est.nome)}: ${ch>=1?`<b>${fn(ch,0)} mm</b> de chuva`:'sem chuva'}, temperaturas de ${fn(tmin,0)} a ${fn(tmax,0)} °C e ${fn(molh,0)} h de folha molhada.${atraso>1?` Atenção: a última leitura é de ${fdate(l)}.`:''}`};
}
function cAnoHid(est,t0){
 const y=anoHid(t0),ini=`${y}-10-01`,iniA=`${y-1}-10-01`,ateA=addD(t0,-365);
 const cur=days(est.id,ini,t0),ant=days(est.id,iniA,ateA);if(!cur.length)return null;
 const a=sum(cur.map(x=>x.chuva||0)),b=sum(ant.map(x=>x.chuva||0));
 const cmp=ant.length>20&&b>0?(a>=b*1.15?`, mais ${fn((a/b-1)*100,0)} % do que no ano anterior à mesma data (${fn(b,0)} mm)`:a<=b*0.85?`, menos ${fn((1-a/b)*100,0)} % do que no ano anterior à mesma data (${fn(b,0)} mm)`:`, perto do ano anterior à mesma data (${fn(b,0)} mm)`):'';
 return {ic:'💧',n:0,t:`Ano hidrológico ${y}/${String(y+1).slice(2)}: <b>${fn(a,0)} mm</b> desde 1 de outubro${cmp}.`};
}
function cPrevisao(t0,comJanela){
 const p=PV();if(!p)return null;const A=prevAnalysis(p),dd=p.d.time;
 const fut=dd.map((d,i)=>({d,i})).filter(x=>x.d>=t0);if(!fut.length)return null;
 const mm=sum(fut.map(x=>p.d.p[x.i]||0)),chuvosos=fut.filter(x=>(p.d.p[x.i]||0)>=1).map(x=>dnome(x.d,t0));
 const geada=fut.filter(x=>A[x.i]?.geada>0).map(x=>dnome(x.d,t0));
 const tmin=Math.min(...fut.map(x=>p.d.tmin[x.i])),tmax=Math.max(...fut.map(x=>p.d.tmax[x.i]));
 let s=`Próximos ${fut.length} dias: ${mm>=1?`<b>${fn(mm,0)} mm</b> previstos (${lista(chuvosos.slice(0,3))}${chuvosos.length>3?'…':''})`:'<b>sem chuva</b> prevista'}, entre ${fn(tmin,0)} e ${fn(tmax,0)} °C.`;
 if(geada.length)s+=` <b>Geada</b> possível ${lista(geada.slice(0,2))}.`;
 if(comJanela){const j=fut.find(x=>A[x.i]?.blocos?.some(b=>b[1]-b[0]>=2));
  if(j){const b=A[j.i].blocos.reduce((m,b)=>b[1]-b[0]>m[1]-m[0]?b:m);s+=` Melhor janela para tratar: <b>${dnome(j.d,t0)}, ${b[0]}–${b[1]+1} h</b> (sem chuva nas 4 h seguintes e vento fraco).`}
  else s+=' Sem boas janelas de tratamento à vista (chuva ou vento).'}
 return {ic:'🌦️',n:geada.length?1:0,t:s};
}
function cRiscos(est){
 const M=models(est);if(!M.ok)return null;const al=alertsFor(M).filter(a=>['Pedrado','Estenfiliose','Fogo bacteriano'].includes(a.t));
 const ativos=al.filter(a=>a.n!==9);
 if(!ativos.length)return {ic:'🛡️',n:0,t:'Fora da época das doenças principais (pedrado, estenfiliose, fogo bacteriano): os modelos voltam a contar a partir da ponta verde.'};
 const alto=ativos.filter(a=>a.n>=1);
 if(!alto.length)return {ic:'🛡️',n:0,t:`Risco baixo nas doenças em época (${lista(ativos.map(a=>a.t.toLowerCase()))}).`};
 return {ic:'🛡️',n:Math.max(...alto.map(a=>a.n)),t:alto.map(a=>`<b>${a.t}</b>: ${a.s.replace(/^Fora de época[^.]*\. /,'')}`).join(' · ')};
}
function cTratamentos(est,t0){
 const T=tratAll(),feitos=T.filter(x=>x.estado==='Realizado'&&x.data<=t0).sort((a,b)=>a.data<b.data?1:-1);
 const plan=T.filter(x=>x.estado==='Planeado'&&x.data>=addD(t0,-7)).sort((a,b)=>a.data<b.data?-1:1);
 const out=[];
 if(feitos.length){const x=feitos[0],dias=nDias(x.data,t0),mm=est?sum(days(est.id,addD(x.data,1),t0).map(d=>d.chuva||0)):0;
  const lav=mm>=P.trat.lavagem,prot=dias<P.trat.prot&&!lav,conf=x.parcelas.length>1&&x.produtos.some(p=>!p.tp&&ambito(x,p).pendente);
  out.push({ic:'🧪',n:lav&&dias<=P.trat.janela?1:0,t:`Último tratamento há <b>${dias} ${dias===1?'dia':'dias'}</b> (${fdate(x.data)}, ${esc(prods(x))}${x.alvo?' contra '+esc(x.alvo.split(' (')[0].toLowerCase()):''}); desde então ${mm>=1?fn(mm,0)+' mm de chuva':'sem chuva'}${lav?' — <b>provavelmente lavado</b>':prot?conf?', com <b>proteção por confirmar</b>: falta indicar as parcelas de cada produto':', ainda dentro do período de proteção':''}.`})}
 else out.push({ic:'🧪',n:0,t:'Ainda não há tratamentos realizados registados.'});
 if(plan.length){const x=plan[0],at=x.data<t0;
  out.push({ic:'📅',n:at?2:x.data<=addD(t0,1)?1:0,t:`${at?'<b>Em atraso</b>: ':'Próximo planeado: '}${esc(prods(x))}${x.alvo?' contra '+esc(x.alvo.split(' (')[0].toLowerCase()):''}, ${at?'marcado para '+fdate(x.data):dnome(x.data,t0)+(x.data>addD(t0,1)?' ('+fdate(x.data).slice(0,5)+')':'')}.${plan.length>1?` Há mais ${plan.length-1} planeado${plan.length>2?'s':''}.`:''}`})}
 return out;
}
function cAlertas(){let L=[];try{L=treatAlerts()}catch(_){}
 if(!L.length)return null;const g=L.filter(a=>a.n>=2).length;
 return {ic:'⚠️',n:g?2:1,t:`${L.length===1?'Há <b>1 alerta</b>':'Há <b>'+L.length+' alertas</b>'} de tratamento${g?` (${g} urgente${g>1?'s':''})`:''}: ${esc(lista(L.slice(0,3).map(a=>a.t)))}. Detalhe no cartão de alertas.`};
}

const feitosOk=x=>!/Ainda não há/.test(x.t);
/* ---------- conjuntos por ecrã ---------- */
// estenfiliose: reduzir o inóculo no inverno (Boletim Técnico INIAV 03/2024; GO ProtecEstenfilio)
function cInoculo(t0){const y=t0.slice(0,4),m=+t0.slice(5,7),col=fen('col',y);
 const L=[];if(t0>=col&&m<=12)L.push('retirar ou triturar as folhas e os frutos caídos (e a lenha de poda)');
 if(m===12||m<=2)L.push('se usar um produto homologado de controlo biológico no solo (<i>Trichoderma</i>, <i>Bacillus</i>), aplicá-lo agora, no início da maturação das pseudotecas (dezembro a fevereiro)');
 if(!L.length)return null;
 return {ic:'🍂',n:0,t:`<b>Estenfiliose:</b> o fungo passa o inverno nos restos do pomar e liberta ascósporos de fevereiro a junho. Agora é altura de ${L.join('; e de ')}.${t0>=col&&m<=12?' Estrumes, se forem precisos, só até ao fim de dezembro. No Oeste, quatro anos de ensaios do GO ProtecEstenfilio não mostraram ganhos claros destes produtos; a limpeza dos restos é a medida mais segura.':''}`}}
function comentarios(onde){
 const t0=today(),est=S.estacoes.get(S.config.get('geral')?.estacao)||stationOf();const out=[];
 const add=x=>{if(Array.isArray(x))out.push(...x.filter(Boolean));else if(x)out.push(x)};
 const seguro=f=>{try{return f()}catch(e){console.warn('comentário',e);return null}};
 if(onde==='painel'){add(seguro(()=>cFase(t0)));add(seguro(cAlertas));if(est){add(seguro(()=>cTempoRecente(est,t0)));add(seguro(()=>cPrevisao(t0,false)));if(+t0.slice(5,7)>=10||+t0.slice(5,7)<=4)add(seguro(()=>cFrio(est)));add(seguro(()=>cInoculo(t0)));add(seguro(()=>cAnoHid(est,t0)))}add(seguro(()=>{const L=cTratamentos(est,t0)||[];return L.filter((x,i)=>x.ic==='📅'?x.n>=1:feitosOk(x))}))}
 if(onde==='modelos'){add(seguro(()=>cFase(t0)));add(seguro(()=>cInoculo(t0)));if(est){add(seguro(()=>cRiscos(est)));add(seguro(()=>cTempoRecente(est,t0)));add(seguro(()=>cPrevisao(t0,false)))}}
 if(onde==='tratamentos'){add(seguro(cAlertas));add(seguro(()=>cTratamentos(est,t0)));add(seguro(()=>cPrevisao(t0,true)));if(est)add(seguro(()=>cRiscos(est)))}
 return out;
}
function comentCard(onde,titulo='Comentário do dia'){
 const L=comentarios(onde);if(!L.length)return '';
 const n=Math.max(...L.map(x=>x.n));
 return `<div class="card sec coment${n>=2?' c2':n?' c1':''}"><div class="row" style="justify-content:space-between;align-items:baseline"><h2 style="margin:0">${titulo}</h2><span class="note" style="margin:0">gerado pela app a partir dos dados de ${fdate(today()).slice(0,5)}</span></div>
  <ul class="clist">${L.map(x=>`<li class="${x.n>=2?'c2':x.n?'c1':''}"><span class="cic" aria-hidden="true">${x.ic}</span><span>${x.t}</span></li>`).join('')}</ul></div>`;
}
export {comentarios,comentCard};
