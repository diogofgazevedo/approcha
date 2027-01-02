import {abrange,ambito,anteriores,aplicacoes} from './aplicacoes.js';
import {mais,$,ADJ_FIN,ADU_FIN,ALVOS,BBCH,fenNorm,MOD,addD,det,esc,fdate,fn,insAdj,num,pad,porLer,sum,today,uid,unTxt,vir,year} from './util.js';
import {DB,S,all,cfg,flt,put,putMany,putTodos,stationOf} from './dados.js';
import {eqList,ligarApagar,setCurMod,uniAdu} from './registos.js';
import {acompanhar,ativar,ativas,ativasNoTopo,notaAtivas,retomado} from './memoria.js';
import {aOfT,aReal} from './parcelas.js';
import {catalogoInteiro} from './copia.js';
import {serve,soPereira} from './culturas.js';
import {colheitaLinha,concluidas,diasApanha} from './colheita.js';
import {alertas,alertasDe,alertasParcela,alertasTrat,alertasTxt,caixa,carimbar,contaTags} from './conformidade.js';
import {copiaUsos,isColhida,isLinha,isParcela,isProdutos,isResumo,isTexto,lerUsos,mudancas} from './intervalo.js';
import {baseTeor,nutriente,porHectare} from './unidades.js';
import {livroDgav} from './dgav.js';
import {compraDe} from './stock.js';
import {precoEm} from './precos.js';
import {contaRega} from './partilha.js';
import {PV,prevAnalysis} from './meteo.js';
import {emptyBox,pname,render,renderCalmo,route,saveFile,toast} from './main.js';
/* ---------- Tratamentos: caderno fitossanitário ---------- */
const UNID=['L/ha','kg/ha','mL/ha','g/ha','mL/hL','g/hL','L/hL','kg/hL'];
const JUST=['Modelo de risco','Aviso agrícola','Observação de campo / NEA','Preventivo','Calendário'];
const TEST=['Realizado','Planeado'];
const tf=flt; // filtros partilhados
function TN(x){
 const parcelas=Array.isArray(x.parcelas)&&x.parcelas.length?x.parcelas:(x.parcela?[x.parcela]:[]);
 const produtos=Array.isArray(x.produtos)&&x.produtos.length?x.produtos:(x.produto?[{nome:x.produto,subst:x.substancia||'',dose:x.dose??'',un:'',is:x.is}]:[]);
 return{...x,parcelas,produtos,estado:x.estado==='Planeado'?'Planeado':'Realizado'};
}
const tratAll=()=>all('tratamentos').map(TN);
const prodLib=()=>all('produtos').sort((a,b)=>String(a.nome).localeCompare(String(b.nome),'pt'));
const insLib=()=>all('insumos').sort((a,b)=>String(a.nome).localeCompare(String(b.nome),'pt'));
// ficha da minha lista. Ligação explícita primeiro; depois pela autorização (sid); só pelo nome quando não há duas autorizações diferentes.
const libFito=(nome,sid)=>{const n=String(nome||'').toLowerCase(),L=prodLib();return (sid&&L.find(l=>l.sid===sid))||L.find(l=>String(l.nome).toLowerCase()===n&&!(sid&&l.sid))||null};
const libOf=p=>p.tp?((p.pid&&S.insumos.get(p.pid))||insLib().find(l=>fold(l.nome)===fold(p.nome))||null):((p.pid&&S.produtos.get(p.pid))||libFito(p.nome,p.sid));
const TPN={'':'Fitofármaco',fito:'Fitofármaco',adubo:'Adubo',adj:'Adjuvante'};
const tpTag=p=>p.tp?` <span class="tag ${p.tp==='adj'?'t9':'t0'}" style="font-size:10px">${TPN[p.tp]}</span>`:'';
const isFito=p=>!p.tp;
// IS de uma passagem, produto a produto (js/intervalo.js): {fim, falta:[por confirmar], corre:[a decorrer]}
const isDe=(x,parcela='')=>isResumo(isProdutos(TN(x),today(),parcela,dgavDe));
// O que a DGAV diz do uso de uma linha registada: a cópia da altura, se ficou guardada; senão o catálogo de hoje
let DGc=null,DGm=new WeakMap();
function dgavDe(p){
 if(DGc!==CAT){DGc=CAT;DGm=new WeakMap()}
 if(DGm.has(p))return DGm.get(p);
 const r=(()=>{const v=(p.dgav?.usos||[]).filter(serve);if(v.length)return lerUsos(v);
  if(!CAT)return DB?'sem':null;
  // não se saber qual é o produto, ou o uso, nunca deixa passar: contam todos os que podem ser, e vale o mais exigente
  const sid=sidDe(p),c=catHist(p.nome,sid),C=c?[c]:sid?[]:mesmoNome(p.nome),certos=p.ini?C.map(c=>usosPorAlvo(c,p.ini)):[],alvo=certos.length&&certos.every(L=>L.length);
  const us=alvo?certos.flat():C.flatMap(c=>usosDe(c,''));if(!us.length)return 'nada';
  const incerto=[c?'':'há várias autorizações com este nome',alvo?'':p.ini?`a DGAV não tem «${p.ini}» neste produto`:'falta o inimigo neste registo'].filter(Boolean).join(' e ');
  return {...lerUsos(us),incerto}})();
 DGm.set(p,r);return r}
// há tratamentos da época que só se validam com o catálogo? Serve ao Painel e ao Caderno, para dizerem o mesmo que Tratamentos
const precisaCat=(tudo=false)=>!CAT&&tratAll().some(x=>x.estado==='Realizado'&&isProdutos(x,today()).some(l=>(tudo||l.sazonal)&&!l.p.dgav&&l.e.dias!=null));
const isFalta=L=>L.some(l=>!l.e.certo)?'Intervalo por confirmar':'Intervalo por validar';
const isEnd=(x,parcela='')=>isDe(x,parcela).fim;
// duas autorizações com o mesmo nome distinguem-se pelo número
const isNomes=L=>{const s=new Map();for(const {p} of L)s.set(p.nome,(s.get(p.nome)||new Set()).add(p.sid||''));return [...new Set(L.map(({p})=>p.nome+(s.get(p.nome).size>1&&p.sid?' ('+p.sid.replace('-',' ')+')':'')))].join(', ')};
// etiquetas de uma passagem: o IS que falta confirmar nunca fica tapado pelo que se conhece
const isTags=(x,parcela='')=>{const r=isDe(x,parcela),real=TN(x).estado==='Realizado',ver=CAT?r:{falta:r.falta.filter(l=>l.sazonal||!l.motivo),contra:r.contra.filter(l=>l.sazonal)};   // sem catálogo, não se enche a lista de épocas antigas
 return (ver.falta.length||ver.contra.length?(L=>`<span class="tag ${L.some(l=>l.sazonal)?real?'t2':'t1':'t0'}" title="${esc(isNomes(L))}">${isFalta(L)}</span>`)(ver.falta.length?ver.falta:ver.contra):'')+(r.fim?`<span class="tag ${r.fim>=today()&&real?'t2':'t0'}">${r.fim>=today()?'Não colher até ':'Intervalo acabou a '}${fdate(r.fim)}</span>`:'')};
// para o Caderno e para a exportação: IS e fim do IS só deste produto
const isCelula=(x,p)=>{const l=isProdutos(TN(x),today(),'',dgavDe).find(l=>l.p===p);return l?{t:(l.e.dias!=null?String(l.e.dias):isTexto(l.e))+(l.motivo?' (por validar)':''),fim:l.fim,nota:[l.motivo,l.e.nota||l.e.txt].filter(Boolean).join('. ')}:{t:'',fim:'',nota:''}};
// o que impede ou pode impedir a colheita hoje, para o Painel: um por produto e passagem
const isAtivos=()=>tratAll().filter(x=>x.estado==='Realizado'&&(!x.data||x.data<=today())).flatMap(x=>isProdutos(x,today(),'',dgavDe)).filter(l=>l.corre||l.falta&&l.sazonal&&!(l.ids.length&&l.ids.every(id=>isColhida(l.x.data,today(),concluidas(id))))).sort((a,b)=>(b.falta-a.falta)||(a.fim<b.fim?1:-1));
// condições do IS de um produto registado: as da altura, se ficaram guardadas; senão as do catálogo de hoje, dito como tal
function isCondicoes({p,motivo}){
 if(motivo)return esc(p.nome)+': '+esc(motivo)+'.';
 const L=isLinha(p),v=p.dgav?.usos,c=CAT&&catHist(p.nome,sidDe(p)),us=v||(c?usosPorAlvo(c,p.ini):[]),u=lerUsos(us),c0=[...new Set(us.flatMap(x=>[x.cond,x.ep]).filter(Boolean))].join(' · ');
 return `${esc(p.nome)}: IS ${esc(isTexto(L))}. ${us.length?`${v?'A DGAV dizia':'O catálogo atual da DGAV diz'} «${esc(u.txt||'sem valor')}»${u.nota?': '+esc(u.nota):''}.${c0?' <span>'+esc(c0)+'</span>':''}`:'Sem condições no catálogo; veja o rótulo.'}`}
const substs=s=>String(s||'').split(/[+;,/]| e /).map(v=>v.trim().toLowerCase()).filter(Boolean);
function qtyOf(p,area,calda){
 const d=num(p.dose),u=p.un||'';if(d==null||!area)return null;
 if(u==='L/ha'||u==='kg/ha')return{v:d*area,u:u[0]==='L'?'L':'kg'};
 if(u==='mL/ha'||u==='g/ha')return{v:d*area/1000,u:u[0]==='m'?'L':'kg'};
 if(/\/hL$/.test(u)){if(!calda)return null;const hl=calda*area/100;const v=d*hl;return u[0]==='m'?{v:v/1000,u:'L'}:u[0]==='g'?{v:v/1000,u:'kg'}:{v,u:u[0]==='L'?'L':'kg'}}
 return null;
}
const fdz=v=>typeof v==='number'?v.toLocaleString('pt-PT',{maximumFractionDigits:3}):(v??'');
const fq_=q=>q?fn(q.v,q.v<10?2:1)+' '+q.u:'–';
function areaProduto(x,p,parcela=''){
 const ids=ambito(x,p).ids;
 const total=aOfT(x)||0;
 if(!ids.length)return total;
 const alvo=parcela?ids.filter(id=>id===parcela):ids;
 if(alvo.length===x.parcelas.length)return total;
 const areas=x.parcelas.map(id=>aReal(S.parcelas.get(id)));
 if(areas.some(a=>!a))return null;
 return total*sum(alvo.map(id=>aReal(S.parcelas.get(id))))/sum(areas);
}
// Não se sabe em que parcelas ficou, e por isso também não a área nem o que se gastou. Sem parcelas escritas, serve a área que se
// tenha indicado; senão, a quantidade calculada sobre a área toda é só um máximo.
const porApurar=(x,p)=>ambito(x,p).pendente&&!(!(x.parcelas||[]).filter(Boolean).length&&!p.porConfirmar&&num(x.area)>0);
// preço de um produto no dia do tratamento; planeado: o de hoje
const precoT=(x,p,l,u)=>precoEm((p.tp?'insumos:':'produtos:')+l.id,l,x.estado==='Planeado'?null:x.data||'',u);
// est: a parte do `certo` contada com o preço de hoje, por não haver compra até esse dia
// {certo, ate}: o que se sabe ter custado, e o máximo do que está por confirmar. null = nada que se possa calcular
function custos(x,parcela=''){
 const t=TN(x),r={certo:null,ate:null,est:0};
 for(const p of t.produtos){
  if(!abrange(t,p,parcela))continue;
  const l=libOf(p),q=qtyOf(p,areaProduto(t,p,parcela),+t.calda||0);
  const c=l&&q&&precoT(t,p,l,q.u);
  if(c){const k=porApurar(t,p)?'ate':'certo';r[k]=(r[k]||0)+q.v*c.v;if(c.est&&k==='certo')r.est+=q.v*c.v}
 }
 return r;
}
const custoOf=(x,parcela='')=>custos(x,parcela).certo;
/* campanha: acaba uma semana depois do último dia de apanha que se conhece (diasApanha); a seguinte começa no outro dia. Sem nenhum dia
   conhecido, começa a 1 de setembro. Uma entrega tardia, ou sem quilos, não a muda. */
function campStart(y){const h=diasApanha(+y).pop();return h?addD(h,8):+y+'-09-01'}
function campOf(d){if(!d)return null;const y=+year(d);return d>=campStart(y)?y:y-1}
// primeiro e último dia da campanha que dá a colheita de um ano
function campLimites(ano){return[campStart(+ano-1),addD(campStart(+ano),-1)]}
const campLbl=y=>y==null?'':`${y}/${String(y+1).slice(2)}`;
const campNow=()=>campOf(today());
// O número do tratamento conta-se por parcela, porque o que interessa é quantas voltas levou cada
// pomar. Quando um tratamento não apanha o pomar todo, pode ser a 3.ª volta numa parcela e a 2.ª
// noutra: aí mostra-se o intervalo (2–3) e o detalhe fica no cartão "Voltas por parcela".
function tratNums(pid){const by={},out={};
 for(const x of tratAll().sort((a,b)=>((a.data+(a.hora||''))+a.id<(b.data+(b.hora||''))+b.id?-1:1))){
  const c=campOf(x.data),ps=comProduto(x).length?comProduto(x):(x.parcelas||[]).length?x.parcelas:['—'];
  const ns=ps.map(p=>{const k=c+'|'+p;return (by[k]=(by[k]||0)+1)});
  if(pid){const i=ps.indexOf(pid);out[x.id]=i<0?'':String(ns[i]);continue}
  const lo=Math.min(...ns),hi=Math.max(...ns);out[x.id]=lo===hi?String(lo):lo+'–'+hi}
 return out}
// as parcelas da passagem que levaram mesmo algum produto
const comProduto=x=>{const ps=(x.produtos||[]).filter(p=>p.nome);return ps.length?(x.parcelas||[]).filter(id=>ps.some(p=>abrange(x,p,id))):x.parcelas||[]};
// quantas voltas levou cada parcela na campanha (só os realizados)
function voltas(camp){const m=new Map();
 for(const x of tratAll())if(campOf(x.data)===+camp&&x.estado==='Realizado')
  for(const p of comProduto(x))m.set(p,(m.get(p)||0)+1);
 return m}
const tfCamp=()=>tf.camp==='all'?null:(tf.camp!=null&&tf.camp!==''?+tf.camp:campNow());
const cronologia=(a,b)=>[a.data,a.hora||'',a.id].join('|').localeCompare([b.data,b.hora||'',b.id].join('|'));
function tratStats(camp,parcela='',ignorar=''){
 const R=tratAll().filter(x=>x.estado==='Realizado'&&(!ignorar||x.id!==ignorar)&&campOf(x.data)===+camp)
  .filter(x=>!parcela||!x.parcelas.length||x.parcelas.includes(parcela))
  .map(x=>({...x,produtos:x.produtos.filter(p=>abrange(x,p,parcela))})).sort(cronologia);
 const prod=Object.create(null),sub=Object.create(null);
 const contas=aplicacoes(R,prodKey,parcela,all('parcelas').map(p=>p.id));
 for(const [k,item] of contas.produtos){
  const p=item.p;
  prod[k]={...item,nome:libOf(p)?.nome||p.nome,max:maxOf(p)};
 }
 for(const x of R)for(const p of x.produtos){
  if(p.tp||!p.nome)continue;
  const l=libOf(p),item=prod[prodKey(p)],max=maxOf(p);
  if(item&&max)item.max=item.max?Math.min(item.max,max):max;
  for(const s of substs(p.subst||l?.subst))(sub[s]=sub[s]||{n:0,g:l?.grupo||p.grupo||''}).n++;
 }
 // resistência: aplicações seguidas com o mesmo grupo (FRAC/IRAC) contra o mesmo inimigo
 const byAlvo={};for(const x of R)(byAlvo[x.alvo||'—']=byAlvo[x.alvo||'—']||[]).push(x);
 const res=[];for(const[al,xs]of Object.entries(byAlvo)){const run={};for(const x of xs){const gs=new Set(x.produtos.map(p=>String(libOf(p)?.grupo||p.grupo||'').trim()).filter(Boolean));
  for(const g of Object.keys(run))if(!gs.has(g))run[g]=0;for(const g of gs){run[g]=(run[g]||0)+1;if(run[g]===3)res.push({alvo:al,g})}}}
 return{R,prod,sub,res};
}
function parcIS(){
 const out=[],T=tratAll();
 for(const p of all('parcelas').sort((a,b)=>String(a.nome).localeCompare(String(b.nome),'pt'))){
  const xs=T.filter(x=>x.estado==='Realizado'&&x.parcelas.includes(p.id)&&x.data<=today()).sort((a,b)=>a.data<b.data?1:-1);
  out.push({p,ult:xs[0]||null,...isParcela(T,p.id,today(),{dgav:dgavDe,concluidas:concluidas(p.id)}),outros:alertasParcela(p.id)})}
 return out;
}
function tratRows(){
 let r=tratAll();
 if(tf.q){const q=tf.q.toLowerCase();r=r.filter(x=>[x.alvo,x.notas,x.operador,...x.produtos.filter(p=>abrange(x,p,tf.parcela)).map(p=>p.nome+' '+(p.subst||'')),...x.parcelas.map(pname)].join(' ').toLowerCase().includes(q))}
 if(tf.parcela)r=r.filter(x=>x.parcelas.includes(tf.parcela));
 const cp=tfCamp();if(cp!=null)r=r.filter(x=>campOf(x.data)===cp);
 if(tf.estado)r=r.filter(x=>x.estado===tf.estado);
 return r.sort((a,b)=>((a.data+(a.hora||''))+a.id<(b.data+(b.hora||''))+b.id?1:-1));
}
function avisoProduto(p,ano){
 const incerto=p.pendentes>0;
 const onde=[...p.porParcela].filter(([,v])=>v.n>=p.max).map(([id])=>pname(id)||'parcela por identificar');
 const situacao=p.confirmadas>p.max?'limite ultrapassado':p.n>p.max?'possível excesso':p.confirmadas===p.max?'limite atingido':'possível limite atingido';
 return [p.n>p.max?2:1,`${p.nome} · ${incerto?'até ':''}${p.n} de ${p.max} por parcela em ${ano} · ${situacao}${incerto?' · confirmar parcelas dos produtos':''} · ${onde.join(', ')}`];
}
const LIM={n:10,f:''};   // a lista abre com os 10 mais recentes
function vTrat(){
 {const f=[tf.q,tf.parcela,tf.camp,tf.estado].join('|');if(f!==LIM.f){LIM.f=f;LIM.n=10}}
 setCurMod(MOD.tratamentos);const ORD=prodOrd(tf.parcela),cN=tfCamp()??campNow(),ano=campLbl(cN),st=tratStats(cN,tf.parcela),r=tratRows(),T=tratAll(),NUMS=tratNums(tf.parcela||'');
 const camps=[...new Set([...T.map(x=>campOf(x.data)),campNow()])].filter(v=>v!=null).sort((a,b)=>b-a);
 const plan=T.filter(x=>x.estado==='Planeado').sort((a,b)=>a.data<b.data?-1:1);
 const pis=parcIS(),ativos=pis.filter(x=>x.fim&&x.fim>=today()),porC=pis.filter(x=>x.falta.length);
 const gastos=st.R.map(x=>custos(x,tf.parcela)),certo=gastos.map(c=>c.certo).filter(v=>v!=null),ate=sum(gastos.map(c=>c.ate)),est=sum(gastos.map(c=>c.est));
 const alertas=[...Object.values(st.prod).filter(p=>p.max&&p.n>=p.max).map(p=>avisoProduto(p,ano)),
  ...st.res.map(x=>[1,`${x.alvo.split(' (')[0]}: 3 tratamentos seguidos com o grupo ${x.g} — rode o modo de ação`])];
 const kp=[['Realizados na campanha '+ano,st.R.length],['Planeados',plan.length],['Custo em produtos'+(tf.parcela?' · parcela':'')+(ate?' · parcial':''),[certo.length?fn(sum(certo),0)+' €':ate?'':'–',est>.5?fn(est,0)+' € com preço estimado':'',ate?'até '+fn(ate,0)+' € por confirmar':''].filter(Boolean).join(' · ')],['Parcelas em IS',[ativos.length?ativos.length+' de '+pis.length:porC.length?'':'Nenhuma',porC.length?porC.length+' por confirmar':''].filter(Boolean).join(' · ')]];
 const VP=voltas(cN),vmax=Math.max(0,...VP.values());
 const nParc=all('parcelas').length;
 const SA=semAlvo(),nSA=SA.reduce((k,o)=>k+o.n,0),tSA=T.filter(x=>!x.alvo&&(x.produtos||[]).some(p=>!p.tp&&p.nome&&!p.ini)).length;
 const alvoCard=SA.length?`<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between;align-items:flex-start">
  <div><h2 style="margin-bottom:4px">Completar o inimigo dos tratamentos</h2>
   <p class="note" style="margin:0"><b>${nSA} ${nSA===1?'linha de produto':'linhas de produto'}</b> em ${tSA} ${tSA===1?'tratamento':'tratamentos'} ainda não dizem contra o que foram — o caderno de campo em Excel não tinha essa coluna. São ${SA.length} produtos diferentes: o que a DGAV autoriza já vem escolhido, o resto diz-se uma vez por produto.</p></div>
  <button class="btn p" id="tAlvo">Completar</button></div></div>`:'';
 const voltasCard=VP.size?`<details class="card diVoltas" style="margin-bottom:16px"><summary>Voltas por parcela · ${ano}</summary>
  <p class="note" style="margin:0 0 10px">Quantas vezes se passou em cada pomar nesta campanha. Um tratamento que não apanhe tudo conta só nas parcelas tratadas.</p>
  <div class="scroll"><table><thead><tr><th>Parcela</th><th class="n">Voltas</th><th class="n">Área</th><th></th></tr></thead><tbody>
  ${all('parcelas').filter(p=>VP.has(p.id)).sort((x,y)=>(VP.get(y.id)||0)-(VP.get(x.id)||0)).map(p=>`<tr>
   <td>${esc(p.nome)}</td><td class="n"><b>${VP.get(p.id)}</b></td><td class="n">${p.area?fn(p.area,2)+' ha':''}</td>
   <td style="min-width:90px"><span class="bar"><i style="width:${vmax?Math.round(VP.get(p.id)/vmax*100):0}%"></i></span></td></tr>`).join('')}
  </tbody></table></div></details>`:'';
 return `<div class="top"><div><h1>Tratamentos</h1><p>Caderno de campo fitossanitário: misturas, calda, intervalos de segurança e limites de aplicação</p></div>
 </div>
 <button class="btn p bignew" data-new="tratamentos">+ Novo tratamento</button>
 <div class="row" style="margin-bottom:16px"><button type="button" class="btn" data-comecar="tratamentos">Começar agora</button></div>
 ${alvoCard}${voltasCard}
 <div class="card" style="margin-bottom:16px">
  <h2 style="margin-bottom:4px">Tratamentos da campanha ${tfCamp()!=null?campLbl(tfCamp()):'(todas)'}</h2><details class="diComo"><summary>Como são contadas as voltas?</summary><p class="note">Numerados por parcela: o n.º é a volta que esse pomar levou na campanha${tf.parcela?' em '+esc(pname(tf.parcela)):', e aparece como intervalo quando os pomares não vão a par — escolha uma parcela para ver a numeração dela'}${tfCamp()!=null?' (campanha de '+campLimites(tfCamp()+1).map(fdate).join(' a ')+')':''}. A campanha acaba uma semana depois da última apanha. Conta a data da apanha (Produções) ou a «Colheita concluída»; uma entrega tardia não a muda. Sem data da apanha, conta a partir de 1 de setembro.</p></details>
  <div class="row" style="margin-bottom:10px"><input id="fq" type="search" placeholder="Pesquisar produto, inimigo, parcela…" value="${esc(tf.q)}" style="flex:2 1 200px">
  <select id="fp" style="flex:1 1 150px"><option value="">Parcela: todas</option>${all('parcelas').map(p=>`<option value="${esc(p.id)}" ${p.id===tf.parcela?'selected':''}>${esc(p.nome)}</option>`).join('')}</select>
  <select id="fcamp" aria-label="Campanha" style="flex:1 1 140px"><option value="all" ${tf.camp==='all'?'selected':''}>Todas as campanhas</option>${camps.map(a=>`<option value="${a}" ${a===tfCamp()?'selected':''}>${campLbl(a)}</option>`).join('')}</select>
  <select id="fe" style="flex:1 1 120px"><option value="">Realizados e planeados</option>${TEST.map(a=>`<option ${a===tf.estado?'selected':''}>${a}</option>`).join('')}</select></div>
  ${r.length?`<p class="lgd note">${[['zf','Fitofármaco'],['za','Adubo'],['zj','Adjuvante']].map(([k,t])=>`<span class="pz ${k}">${t}</span>`).join('')}</p>
  <div class="trl">${r.slice(0,LIM.n).map(x=>{const tod=nParc&&x.parcelas.length>=nParc;
   const produtos=x.produtos.filter(p=>p.nome&&abrange(x,p,tf.parcela));
   const inis=[...new Set(produtos.filter(p=>!p.tp&&p.ini).map(p=>p.ini))];
   const chip=p=>{const o=p.tp?null:ORD[x.id+'|'+prodKey(p)],mx=p.tp?null:maxOf(p);
    const a=ambito(x,p),onde=a.pendente?'Parcelas por confirmar':a.ids.length<x.parcelas.length?a.ids.map(pname).join(', '):'';
    return `<span class="pz ${p.tp==='adj'?'zj':p.tp?'za':'zf'}" title="${esc(p.tp?TPN[p.tp]:'Fitofármaco')}${p.ini?' · '+esc(p.ini):''}${p.subst?' · '+esc(p.subst):''}"><b>${esc(p.nome)}</b>${p.dose!==''&&p.dose!=null?` <span class="d">${esc(fdz(p.dose))} ${esc((p.un||'').replace(/\/hL$/,'/100 L'))}</span>`:''}${!p.tp&&p.ini&&inis.length>1?` <span class="i">${esc(p.ini.split(' (')[0])}</span>`:''}${o?` <i class="tag ${mx&&o.n>mx?'t2':'t9'}" title="Maior contagem nas parcelas desta passagem">${o.pendente?'até ':''}${o.n}.ª${mx?' de '+mx:''}</i>`:''}${onde?` <small>${esc(onde)}</small>`:''}</span>`};
   const pe=[x.caldaTotal?fdz(x.caldaTotal)+' L no total'+(x.calda?' ('+fn(x.calda,0)+' L/ha)':''):x.calda?fn(x.calda,0)+' L/ha de calda':'',x.estadoFen?x.estadoFen.split(' (')[0]:'',x.just||'',x.notas||''].filter(Boolean);
   return `<article class="trc${x.estado==='Planeado'?' pln':''}">
    <div class="trh"><span class="tnum">${NUMS[x.id]}</span>
     <div class="trq"><b>${fdate(x.data)}</b>${x.hora?' <span class="note">'+esc(x.hora)+'</span>':''}
      <div class="note">${tod?'Todo o pomar':esc(x.parcelas.map(pname).join(', '))}${x.area?' · '+fn(x.area,2)+' ha':''}</div></div>
     <div class="trt">${x.estado==='Planeado'?'<span class="tag t1">Planeado</span>':''}${x.alvo?`<span class="tag t9">${esc(x.alvo.split(' (')[0])}</span>`:''}${isTags(x,tf.parcela)}</div></div>
    ${produtos.length?`<details class="diMix" ${produtos.length<=3||produtos.some(p=>!p.tp&&maxOf(p)&&ORD[x.id+'|'+prodKey(p)]?.n>=maxOf(p))?'open':''}><summary>${produtos.length} ${produtos.length===1?'produto':'produtos'} · doses${produtos.some(p=>{const a=ambito(x,p);return a.pendente||a.ids.length<x.parcelas.length})?' · verificar parcelas':''}</summary><div class="trp">${produtos.map(chip).join('')}</div></details>`:'<div class="trp">Sem produtos atribuídos a esta parcela</div>'}
    ${pe.length?`<div class="trf note">${esc(pe.join(' · '))}</div>`:''}
    ${caixa(alertasTrat(x))}${!x.alertas&&Array.isArray(x.avisos)&&x.avisos.length?`<details class="arHist"><summary>${x.avisos.length===1?'1 aviso escrito':x.avisos.length+' avisos escritos'} ao guardar</summary>${x.avisos.map(a=>`<p>${esc(a)}</p>`).join('')}</details>`:''}
    <div class="tra"><button class="btn sm" data-edit="${esc(x.id)}">Editar</button><button class="btn sm" data-copy="${esc(x.id)}">Repetir</button><button class="btn sm x" data-del="${esc(x.id)}" title="Apagar" aria-label="Apagar tratamento">✕</button></div>
   </article>`}).join('')}</div>${r.length>LIM.n?`<button type="button" class="btn" id="trMais" style="margin-top:12px">Ver mais ${Math.min(10,r.length-LIM.n)} de ${r.length-LIM.n}</button>`:''}`
  :`<div class="empty"><h3>${T.length?'Nenhum resultado com estes filtros':'Ainda não há tratamentos'}</h3><p>${T.length?'Altere a pesquisa ou os filtros.':'Comece por registar os produtos que usa em «Produtos» e depois clique em «+ Novo tratamento».'}</p></div>`}

 <details class="expo"><summary>Exportar e imprimir</summary><div class="row"><button class="btn sm" id="bDgav">Modelo da DGAV (Excel)</button><button class="btn sm" id="bCad">Caderno para imprimir</button><button class="btn sm" id="bCsv">Tabela para Excel (CSV)</button></div></details>
 <h2 class="sec-h">Estatísticas da campanha ${ano}${tf.parcela?' · '+esc(pname(tf.parcela)):''}</h2>
 <div class="grid k4" style="margin-bottom:16px">${kp.map(([l,v])=>`<div class="card kpi"><div class="l">${l}</div><div class="v">${esc(v)}</div></div>`).join('')}</div>
 ${alertas.length?`<div class="card" style="margin-bottom:16px;border-color:var(--amber)"><h2>Avisos</h2>${alertas.map(([n,t])=>`<p style="margin:8px 0"><span class="tag t${n}">${n>1?'Atenção':'Aviso'}</span> ${esc(t)}</p>`).join('')}</div>`:''}
 <div class="grid c2e" style="margin-bottom:16px">
  <div class="card"><h2>Intervalo de segurança por parcela</h2><p class="note">Conta cada produto nas parcelas que o levaram. «Intervalo cumprido» só diz isso: os dias passaram. As doses, as autorizações e os limites por resolver aparecem ao lado.</p>
   ${pis.length?`<div class="steps" style="margin-top:10px">${pis.map(x=>`<div class="step isP"><span><b>${esc(x.p.nome)}</b><br><span class="note" style="margin:0">${x.ult?fdate(x.ult.data)+' · '+esc(x.ult.produtos.filter(p=>abrange(x.ult,p,x.p.id)).map(p=>p.nome).join(' + ')):'Sem tratamentos'}</span></span>
    <span>${x.falta.length?`<span class="tag ${x.falta.some(l=>l.sazonal)?'t2':'t1'}">${isFalta(x.falta)}</span> `:''}${x.fim&&x.fim>=today()?`<span class="tag t2">Não colher até ${fdate(x.fim)}</span>`:x.falta.length?'':`<span class="tag ${x.ult&&!x.outros.length?'t0':'t9'}">${x.ult?'Intervalo cumprido':'Sem intervalo a decorrer'}</span>${x.antigas.length?`<br><span class="note" style="margin:0">${x.antigas.length===1?'1 produto':x.antigas.length+' produtos'} de épocas já colhidas sem IS confirmado</span>`:''}`}${x.outros.length?` ${contaTags(x.outros)}`:''}</span>${x.falta.length?`<details><summary>${esc(isNomes(x.falta.slice(0,4)))}${x.falta.length>4?' e outros':''}: ver condições</summary>${x.falta.slice(0,8).map(l=>`<p class="note" style="margin:6px 0">${l.x.data?fdate(l.x.data)+' · ':''}${isCondicoes(l)}<br><button type="button" class="btn sm" data-edit="${esc(l.x.id)}">Abrir e confirmar</button></p>`).join('')}${x.falta.length>8?`<p class="note">Mais ${x.falta.length-8} tratamentos na mesma situação, na lista de cima.</p>`:''}${colheitaLinha(x.p.id)}</details>`:''}</div>`).join('')}</div>`:'<p class="note">Registe as parcelas para ver o IS de cada uma.</p>'}</div>
  <div class="card"><h2>Próximos tratamentos</h2>
   ${plan.length?`<div class="steps" style="margin-top:10px">${plan.slice(0,6).map(x=>`<div class="step" data-edit="${esc(x.id)}" style="cursor:pointer"><span><b>${fdate(x.data)}${x.hora?' · '+esc(x.hora):''}</b> · ${esc((x.alvo||'').split(' (')[0])}<br><span class="note" style="margin:0">${esc(x.produtos.map(p=>p.nome).join(' + ')||'—')} · ${esc(x.parcelas.map(pname).join(', ')||'—')}</span></span>${janTag(x.data)}</div>`).join('')}</div>`:'<p class="note">Sem tratamentos planeados. Ao criar um tratamento escolha «Planeado» para o ver aqui com a janela meteorológica prevista.</p>'}</div>
 </div>
 <div class="card" style="margin-bottom:16px"><h2>Aplicações por produto na campanha ${ano}</h2>
  ${Object.keys(st.prod).length?`<p class="note">${tf.parcela?'Contagens em '+esc(pname(tf.parcela))+'.':'A coluna por parcela mostra a maior contagem individual, mesmo quando as passagens abrangem pomares diferentes.'} Até à confirmação, contam-se todas as parcelas da passagem para os avisos, o custo e o stock.</p>
  ${det('trProd','Ver as aplicações por produto',`<div class="scroll"><table class="stack"><thead><tr><th>Produto</th><th>Passagens</th><th>Por parcela</th><th>Limite indicado</th><th>Estado</th><th>Última</th></tr></thead><tbody>
  ${Object.values(st.prod).sort((a,b)=>b.n-a.n).map(p=>`<tr><td>${esc(p.nome)}</td><td>${p.passagens}</td>
   <td>${p.pendentes?'Até ':''}${p.n}</td><td>${p.max||'—'}</td>
   <td>${p.pendentes?'Confirmar parcelas':!p.max?'Sem limite indicado':p.n>p.max?'Limite ultrapassado':p.n===p.max?'Limite atingido':p.max-p.n===1?'Resta 1':'Restam '+(p.max-p.n)}</td>
   <td>${fdate(p.last)}</td></tr>`).join('')}</tbody></table></div>`,`${Object.keys(st.prod).length} produtos`)}
  <p class="note">Substâncias ativas: ${Object.entries(st.sub).sort((a,b)=>b[1].n-a[1].n).map(([s,v])=>esc(s)+' ('+v.n+(v.g?' · '+esc(v.g):'')+')').join(' · ')||'–'}</p>`:'<p class="note">Ainda sem tratamentos realizados neste ano.</p>'}</div>
 `;
}
function janTag(d){const p=PV();if(!p)return '';const k=p.d.time.indexOf(d);if(k<0)return '';const D=prevAnalysis(p)[k];const b=D.blocos.filter(b=>b[1]-b[0]>=1);
 return b.length?`<span class="tag t0" title="Janela prevista">${b.map(b=>pad(b[0])+'–'+pad(b[1]+1)+' h').join(', ')}</span>`:`<span class="tag t1">Sem janela prevista</span>`}
function meteoAt(d,hora){
 const hh=+(String(hora||'10').slice(0,2))||0,est=stationOf();
 if(est){const day=S.meteo.get(est.id+'_'+d);const x=day?.h?.[hh];if(x&&x.t!=null)return{t:x.t,hr:x.hr,v:x.v,src:'estação '+est.id}}
 const p=PV();if(p){const i=p.h.time.indexOf(`${d}T${pad(hh)}:00`);if(i>=0)return{t:p.h.t[i],hr:p.h.hr[i],v:p.h.w[i],src:'previsão'}}
 return null;
}
// O identificador da autorização (sid) manda sempre: com ele nunca se procura pelo nome, porque o mesmo nome comercial pode ter
// outra autorização, com outros limites. Só pelo nome, vale apenas quando não há dúvida sobre qual é.
const nk=nm=>String(nm||'').trim().toLowerCase();
const catByName=(nm,sid)=>{if(!CAT)return null;if(sid)return CAT.by.get(sid)||null;const L=CAT.nomes.get(nk(nm))||[];if(L.length===1)return L[0];
 // várias: só se a minha lista já disser qual é
 const l=prodLib().filter(x=>nk(x.nome)===nk(nm));return l.length===1&&l[0].sid?CAT.by.get(l[0].sid)||null:null};
// todas as autorizações, atuais e retiradas, com este nome
const mesmoNome=nm=>CAT?[...(CAT.nomes.get(nk(nm))||[]),...(CAT.oldNomes.get(nk(nm))||[]),...(CAT.foraNomes.get(nk(nm))||[])]:[];
// um produto que a DGAV só autoriza noutras culturas: reconhece-se para ler o que está registado, mas não serve em pereira
const foraDe=c=>c&&!c.usos.length?(c.oc||[]).join(', ')||'outras culturas':'';
// o mesmo que catByName, mas também com os produtos retirados: para o que já está registado
const catHist=(nm,sid)=>{if(!CAT)return null;if(sid)return CAT.by.get(sid)||CAT.old.get(sid)||CAT.fora.get(sid)||null;const L=mesmoNome(nm);return L.length>1?null:L[0]||catByName(nm,'')};
const variasTxt=nm=>{const L=mesmoNome(nm);return `há ${L.length} autorizações com este nome (${L.map(c=>(c.apv||c.id)+(foraDe(c)?', sem uso em pereira':c.retirado?', retirada':'')).join('; ')}). Confirme no rótulo e escolha a certa no catálogo`};
const foiRetirado=l=>!!(CAT&&l?.sid&&CAT.old.has(l.sid)&&!CAT.by.has(l.sid));
// a ficha da lista é da mesma autorização? Uma ficha sem identificador só serve se não houver várias com o nome
const mesmaAut=(l,p)=>!!l&&(!p.sid||(l.sid?l.sid===p.sid:mesmoNome(p.nome).length<2));
// a autorização de um produto registado: a dele; senão a da ficha a que está ligado; pelo nome, só sem dúvida
const sidDe=p=>p.sid||((p.pid||mesmoNome(p.nome).length<2)&&libOf(p)?.sid)||'';
const prodKey=p=>{const l=libOf(p);return mesmaAut(l,p)?l.id:p.sid?'c:'+p.sid:String(p.nome||'').toLowerCase()};
// sem identificador e com várias autorizações possíveis, conta o limite mais baixo
function maxOf(p){if(p.tp)return null;const l=libOf(p),n=!p.sid&&!p.pid?prodLib().filter(x=>nk(x.nome)===nk(p.nome)):mesmaAut(l,p)?[l]:[],m=n.map(x=>num(x.maxap)).filter(Boolean);if(m.length)return Math.min(...m);
 const c=catHist(p.nome,sidDe(p)),us=(c?[c]:p.sid?[]:mesmoNome(p.nome)).flatMap(c=>c.usos).filter(u=>!p.ini||u.i===p.ini).map(nOfU).filter(v=>v!=null);return us.length?Math.min(...us):null}
const splitSA=s=>String(s||'').split(/\s*\+\s*/).map(x=>x.trim()).filter(Boolean);
function subsList(){if(!CAT)return[];if(CAT.subs)return CAT.subs;const m=new Map();for(const c of CAT.list)for(const x of splitSA(c.subst)){const k=x.toLowerCase();const o=m.get(k)||{s:x,n:0};o.n++;m.set(k,o)}
 return CAT.subs=[...m.values()].sort((a,b)=>a.s.localeCompare(b.s,'pt'))}
const prodsOfSA=sa=>CAT?CAT.list.filter(c=>splitSA(c.subst).some(x=>x.toLowerCase()===String(sa).toLowerCase())).sort((a,b)=>(splitSA(a.subst).length-splitSA(b.subst).length)||a.nome.localeCompare(b.nome,'pt')):[];
const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const temLib=c=>prodLib().some(l=>l.sid?l.sid===c.id:fold(l.nome)===fold(c.nome)),apvDup=c=>(CAT.nomes.get(nk(c.nome))||[]).length>1||prodLib().some(l=>l.sid&&fold(l.nome)===fold(c.nome))?c.apv+' · ':'';
const infoLib=l=>'A minha lista'+(CAT?.fora.has(l.sid)?' · sem uso autorizado em pereira':foiRetirado(l)?' · retirado do catálogo DGAV':'');
function prodSearch(q,alvo){
 q=fold(q);const out=[];
 if(!q){const A=alvo&&alvo!=='Outro'?alvo:null;
  for(const l of prodLib())if(!A||!l.sid||CAT?.by.get(l.sid)?.usos.some(u=>alvoMatch(A,u.i)))out.push({k:'lib:'+l.id,nome:l.nome,sub:l.subst||'',info:infoLib(l),v:0});
  if(A&&CAT)for(const c of CAT.list){if(temLib(c))continue;const us=c.usos.filter(u=>alvoMatch(A,u.i,c.func));if(!us.length)continue;
   out.push({k:'cat:'+c.id,nome:c.nome,sub:c.subst,info:apvDup(c)+c.func+' · IS '+isTexto(lerUsos(us)),v:1})}
  return out.sort((a,b)=>a.v-b.v||a.nome.localeCompare(b.nome,'pt'))}
 const sc=(nome,sub)=>{const n=fold(nome),s_=fold(sub);if(n===q)return 0;if(n.startsWith(q))return 1;if(n.split(/[^a-z0-9]+/).some(w=>w.startsWith(q)))return 2;if(n.includes(q))return 3;if(s_.includes(q))return 4;return 9};
 for(const l of prodLib()){const v=sc(l.nome,l.subst);if(v<9){out.push({k:'lib:'+l.id,nome:l.nome,sub:l.subst||'',info:infoLib(l),v:v-0.5})}}
 if(CAT)for(const c of CAT.list){if(temLib(c))continue;const v=sc(c.nome,c.subst);if(v>=9)continue;
  const ok=alvo&&alvo!=='Outro'?c.usos.some(u=>alvoMatch(alvo,u.i,c.func)):null;
  out.push({k:'cat:'+c.id,nome:c.nome,sub:c.subst,info:apvDup(c)+c.func+' · '+[...new Set(c.usos.map(u=>u.i))].slice(0,3).join(', ')+(new Set(c.usos.map(u=>u.i)).size>3?'…':''),v:v+(ok===false?5:0),off:ok===false})}
 return out.sort((a,b)=>a.v-b.v||a.nome.localeCompare(b.nome,'pt')).slice(0,40);
}
function prodOpts(){const lib=prodLib(),seen=new Set(lib.map(l=>String(l.nome).toLowerCase()));
 return lib.map(l=>`<option value="${esc(l.nome)}">A minha lista${l.subst?' · '+esc(l.subst):''}</option>`).join('')+(CAT?CAT.list.filter(c=>!seen.has(c.nome.toLowerCase())).map(c=>`<option value="${esc(c.nome)}">${esc(c.subst)} · ${esc(c.func)}</option>`).join(''):'')}
/* lista com pesquisa: transforma um <select> numa caixa onde se pode escrever, mantendo o select escondido */
function cbSync(sel){const i=sel._cb;if(!i||document.activeElement===i)return;const o=sel.selectedOptions[0];i.value=o&&o.value?o.text:'';i.placeholder=(sel.options[0]&&!sel.options[0].value?sel.options[0].text:'Escrever para procurar…').replace(/^—\s*|\s*—$/g,'');i.disabled=sel.options.length<=1&&!sel.options[0]?.value}
function combo(sel){if(sel._cb)return cbSync(sel);
 const i=document.createElement('input');i.className='cbi';i.type='text';i.autocomplete='off';i.setAttribute('role','combobox');i.setAttribute('aria-expanded','false');
 const L=document.createElement('div');L.className='cbl';L.setAttribute('role','listbox');L.hidden=true;sel.hidden=true;sel.after(i,L);sel._cb=i;
 let it=[],hi=-1;
 const show=()=>{const q=fold(i.value).trim(),cur=sel.selectedOptions[0];const all_=q&&!(cur&&cur.value&&fold(cur.text)===q);const ws=q.split(/\s+/).filter(Boolean);
  it=[...sel.options].filter(o=>o.value&&(!all_||ws.every(w=>fold(o.text).includes(w))));hi=it.length?0:-1;
  L.innerHTML=it.length?it.slice(0,1000).map((o,k)=>`<div class="cbo${k===hi?' on':''}${o.value===sel.value?' sel':''}" data-n="${k}" role="option">${esc(o.text)}</div>`).join(''):'<div class="cbn">Nada encontrado</div>';L.hidden=false;i.setAttribute('aria-expanded','true')};
 const hide=()=>{L.hidden=true;i.setAttribute('aria-expanded','false')};
 const pick=o=>{if(!o)return;sel.value=o.value;i.value=o.text;hide();sel.dispatchEvent(new Event('change',{bubbles:true}))};
 const mv=d=>{if(!it.length)return;hi=(hi+d+it.length)%it.length;L.querySelectorAll('.cbo').forEach((e,k)=>e.classList.toggle('on',k===hi));L.querySelector('.cbo.on')?.scrollIntoView({block:'nearest'})};
 i.addEventListener('focus',()=>{i.select();show();if(innerWidth<700)setTimeout(()=>i.scrollIntoView({block:'start',behavior:'smooth'}),60)});i.addEventListener('click',show);i.addEventListener('input',show);
 i.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();L.hidden?show():mv(1)}else if(e.key==='ArrowUp'){e.preventDefault();mv(-1)}
  else if(e.key==='Enter'){e.preventDefault();if(!L.hidden)pick(it[hi])}else if(e.key==='Escape'&&!L.hidden){e.preventDefault();e.stopPropagation();hide();cbSync(sel)}});
 L.addEventListener('mousedown',e=>{e.preventDefault();const d=e.target.closest('.cbo');if(d)pick(it[+d.dataset.n])});
 i.addEventListener('blur',()=>{setTimeout(()=>{hide();const q=fold(i.value).trim();if(q&&it.length===1&&fold(it[0].text)!==fold(sel.selectedOptions[0]?.text||''))pick(it[0]);else{const t=i.value;i.value='';cbSync(sel);if(!t)i.value=sel.value?sel.selectedOptions[0].text:''}},120)});
 cbSync(sel)}
const cbAll=root=>root.querySelectorAll('select[data-k=sa],select[data-k=prod],select[data-k=ini]').forEach(combo);
// Completar os produtos dos tratamentos com o catálogo da DGAV: ao nome escrito junta-se a parte que
// falta (a formulação ou a dose: "Score" → "SCORE 250 EC"), a substância ativa com o teor e, quem tem
// uso autorizado em pereira, o APV (`sid`) — e aí a app passa a saber o intervalo de segurança e o
// limite de aplicações. Nomes que são substâncias ou coisas genéricas ("cobre", "captana", "aderente")
// não se ligam a produto nenhum: dariam um palpite a fingir que é uma identificação.
const GENERICOS=new Set(['cobre','captana','abamectina','glifosato','pirimetanil','mancozebe',
 'iprodiona','diquato','ureia','enxofre','oleo parafinico','oleo de verao','fosetil de aluminio',
 'amonio','aderente','molhante','detergente','algas','micros','aminoacidos','boro','tdz','lixivia']);
const cnm=s=>nrm(s).join(' ');
// "Score" é o SCORE 250 EC — o mesmo produto com a formulação no nome. Mas o "Fox" não é o FOX PLUS
// nem o "Montana" é o MONTANA SUPRA: esses são produtos diferentes, com outro APV. Por isso só se
// completa o nome quando o que sobra é formulação ou dose.
const FORMUL=/^(wg|wp|wdg|sc|ec|sl|se|ew|od|cs|df|dc|dp|gr|me|fl|flow|sg|zc|zw|f|g|l)$/;
const soFormul=r=>{const w=r.split(' ').filter(Boolean);
 return w.length>0&&w.every(t=>/^\d/.test(t)||FORMUL.test(t))};
function catAchar(nome){
 if(!CAT)return null;
 const f=cnm(nome);if(!f||GENERICOS.has(f))return null;
 // com os retirados: um nome antigo não passa para uma autorização nova só por ser igual
 const todos=CAT.list.concat(CAT.idx||[],[...CAT.old.values()].filter(c=>!CAT.idxBy.has(c.id)));
 const hits=todos.filter(c=>{const a=cnm(c.nome);
  return a&&(a===f||(' '+f+' ').includes(' '+a+' ')||(a.startsWith(f+' ')&&soFormul(a.slice(f.length+1))))});
 if(!hits.length)return null;
 if(hits.length===1)return {c:hits[0],uni:true};
 // vários produtos com este nome: fica só a substância, e só se for a mesma em todos
 const ss=[...new Set(hits.map(c=>c.subst).filter(Boolean))];
 return ss.length===1?{c:{subst:ss[0]},uni:false}:null;
}
// tratamentos com produtos que o catálogo de hoje identifica e que ainda estão por completar
function porLigar(){
 if(!CAT)return [];
 const out=[];
 for(const x of tratAll()){
  let n=0;
  const ps=(x.produtos||[]).map(p=>{
   if(p.tp)return p;                              // adubo ou adjuvante: não é do catálogo
   if(p.sid){                                     // já ligado pelo APV: o nome certo é o do catálogo
    const c=CAT.by.get(p.sid)||CAT.idxBy?.get(p.sid);if(!c)return p;
    const q={...p,nome:c.nome};
    if(c.subst)q.subst=c.subst+(c.teor?' ('+c.teor+')':'');
    if(q.nome===p.nome&&q.subst===p.subst)return p;
    n++;return q}
   const h=catAchar(p.nome);if(!h)return p;
   const q={...p};
   if(h.uni){const c=h.c;
    q.nome=c.nome;
    if(c.subst)q.subst=c.subst+(c.teor?' ('+c.teor+')':'');
    if(CAT.by.get(c.id))q.sid=c.id;               // só quem tem uso em pereira é que liga pelo APV
   }else{if(p.subst)return p;q.subst=h.c.subst}
   if(q.nome===p.nome&&q.subst===p.subst&&q.sid===p.sid)return p;
   n++;return q;
  });
  if(n)out.push({...x,produtos:ps,_n:n});
 }
 return out;
}

// ── Completar o inimigo dos tratamentos ────────────────────────────────────────
// Os 455 tratamentos do caderno de campo vieram sem o inimigo (os Excel não tinham
// essa coluna). O que se sabe de cada produto vem da DGAV; o que a DGAV de hoje já
// não conhece (produtos retirados do mercado, reguladores, adjuvantes) é o utilizador
// que diz, uma vez por nome, no cartão «Completar o inimigo».
// Épocas típicas no pomar, só para desempatar quando o produto tem mais do que um uso
// autorizado (mês de início e de fim; o cancro atravessa o ano).
const ALVO_EP={'Pedrado (Venturia pirina)':[2,6],'Estenfiliose (Stemphylium vesicarium)':[5,9],
 'Fogo bacteriano (Erwinia amylovora)':[3,7],'Psila (Cacopsylla pyri)':[1,9],
 'Bichado (Cydia pomonella)':[5,8],'Aranhiço vermelho':[6,9],'Afídeos':[3,6],
 'Cochonilha de S. José':[2,4],'Zeuzera':[6,8],'Hoplocampa':[3,5],
 'Mosca do Mediterrâneo':[7,9],'Lepidópteros desfolhadores':[4,8],'Cancro / Nectria':[10,3],
 'Monda química':[3,5],'Regulador de crescimento':[3,7],'Herbicida':[1,12]};
const alvoDe=(ini,func)=>ALVOS.find(a=>a!=='Outro'&&alvoMatch(a,ini,func))||'';
const naEpoca=(ini,mes,func)=>{const ep=ALVO_EP[alvoDe(ini,func)];if(!ep)return true;
 const[a,b]=ep;return a<=b?mes>=a&&mes<=b:mes>=a||mes<=b};
// substância ativa → produtos com uso autorizado em pereira
let SUBI=null,SUBIc=null;
function subIdx(){if(SUBI&&SUBIc===CAT)return SUBI;const m=new Map();
 for(const c of (CAT?.list||[]))for(const s of String(c.subst||'').split(/\s*\+\s*/)){const k=cnm(s);
  if(!k)continue;if(!m.has(k))m.set(k,[]);m.get(k).push(c)}
 SUBI=m;SUBIc=CAT;return m}
// os inimigos que a DGAV autoriza para este produto: pelo próprio produto, pela substância do
// índice nacional (produtos já retirados) ou porque o nome escrito é o de uma substância
function usosPara(nome,sid){
 if(!CAT)return {u:[],via:'',c:null};
 const c=catHist(nome,sid);
 if(c?.usos.length)return {u:[...new Set(c.usos.map(x=>x.i))],via:c.retirado?'uso que esteve autorizado em pereira':'uso autorizado em pereira',c};
 const h=catAchar(nome);
 if(!sid&&h?.uni){const k=CAT.by.get(h.c.id)||CAT.old.get(h.c.id);if(k)return {u:[...new Set(k.usos.map(x=>x.i))],via:k.retirado?'uso que esteve autorizado em pereira':'uso autorizado em pereira',c:k}}
 const SI=subIdx();
 const subs=h?.c?.subst?[h.c.subst]:[];
 for(const s of subs){const ps=[].concat(...String(s).split(/\s*\+\s*/).map(t=>SI.get(cnm(t))||[]));
  const u=[...new Set([].concat(...ps.map(c=>c.usos.map(x=>x.i))))];
  if(u.length)return {u,via:'pela substância '+s,c:null}}
 const ps=SI.get(cnm(nome))||[];
 if(ps.length)return {u:[...new Set([].concat(...ps.map(c=>c.usos.map(x=>x.i))))],via:'é o nome de uma substância ativa',c:null};
 return {u:[],via:'',c:null}}
// os nomes de fitofármaco que aparecem nos tratamentos sem inimigo
// a mesma marca com autorizações diferentes são linhas diferentes
const chA=p=>fold(p.nome)+(p.sid?'|'+p.sid:'');
function semAlvo(){
 const m=new Map();
 for(const x of tratAll())for(const p of (x.produtos||[])){
  if(p.tp||!p.nome||p.ini)continue;
  const k=chA(p);let o=m.get(k);
  if(!o)m.set(k,o={nome:p.nome,sid:p.sid||'',n:0,anos:new Set(),meses:new Set()});
  o.n++;
  if(x.data){o.anos.add(+x.data.slice(0,4));o.meses.add(+x.data.slice(5,7))}}
 return [...m.values()].map(o=>{const r=usosPara(o.nome,o.sid);
  return {...o,cands:r.u,via:r.via,func:r.c?.func||''}}).sort((a,b)=>b.n-a.n)}
const ordA=a=>{const i=ALVOS.indexOf(a);return i<0?99:i};
// escolha para uma linha: o que o utilizador marcou para este nome ('__ep' = pela altura do ano).
// Com mais do que um candidato na época, fica o que estiver mais perto do meio da sua época.
function iniPara(esc_,o,data){
 if(!esc_)return '';
 if(esc_!=='__ep')return esc_;
 const mes=+String(data||'').slice(5,7)||0;if(!mes)return '';
 const bons=o.cands.filter(i=>naEpoca(i,mes,o.func));
 if(bons.length<2)return bons[0]||'';
 const dist=i=>{const ep=ALVO_EP[alvoDe(i,o.func)];if(!ep)return 6;
  const[a,b]=ep,c=a+((b-a+12)%12)/2;let x=Math.abs(mes-c);if(x>6)x=12-x;return x};
 return bons.slice().sort((x,y)=>dist(x)-dist(y)||ordA(alvoDe(x,o.func))-ordA(alvoDe(y,o.func)))[0]}
// o inimigo do tratamento: o que mais produtos tratam; empate, pela ordem de ALVOS
function alvoDoTrat(ps){
 const c={};for(const p of ps){if(p.tp||!p.ini)continue;const a=alvoDe(p.ini)||p.ini;c[a]=(c[a]||0)+1}
 const E=Object.entries(c);if(!E.length)return '';
 E.sort((a,b)=>b[1]-a[1]||ordA(a[0])-ordA(b[0]));
 return E[0][0]}
function openAlvos(){
 const L=semAlvo();
 const ESC={};L.forEach(o=>{ESC[chA(o)]=o.cands.length===1?o.cands[0]:o.cands.length>1?'__ep':''});
 const anosT=o=>{const a=[...o.anos].sort((x,y)=>x-y);return a.length?a[0]+(a.length>1?'–'+a[a.length-1]:''):''};
 const MESES=['','jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
 const mesesT=o=>{const m=[...o.meses].sort((x,y)=>x-y);return m.length?MESES[m[0]]+(m.length>1?'–'+MESES[m[m.length-1]]:''):''};
 const opts=o=>{const k=ESC[chA(o)]||'';
  const fora=ALVOS.filter(a=>a!=='Outro'&&!o.cands.some(i=>alvoMatch(a,i,o.func)));
  return `<option value="">— deixar em branco —</option>`
   +(o.cands.length>1?`<option value="__ep" ${k==='__ep'?'selected':''}>Conforme a altura do ano</option>`:'')
   +(o.cands.length?`<optgroup label="Autorizados pela DGAV">${o.cands.map(i=>`<option value="${esc(i)}" ${k===i?'selected':''}>${esc(i)}</option>`).join('')}</optgroup>`:'')
   +`<optgroup label="${o.cands.length?'Outros':'Inimigos e finalidades'}">${fora.concat(['Adjuvante','Nutrição foliar']).map(a=>`<option value="${esc(a)}" ${k===a?'selected':''}>${esc(a)}</option>`).join('')}</optgroup>`};
 // quantas linhas de cada produto é que a escolha de agora preenche
 const porProd=()=>{const c={};
  for(const x of tratAll())for(const p of (x.produtos||[])){if(p.tp||!p.nome||p.ini)continue;
   const k=chA(p),o=L.find(o=>chA(o)===k);if(!o)continue;
   if(iniPara(ESC[k],o,x.data))c[k]=(c[k]||0)+1}
  return c};
 const conta=()=>{let lin=0,tr=0;
  for(const x of tratAll()){let n=0;
   for(const p of (x.produtos||[])){if(p.tp||!p.nome||p.ini)continue;
    const o=L.find(o=>chA(o)===chA(p));if(!o)continue;
    if(iniPara(ESC[chA(o)],o,x.data))n++}
   if(n){lin+=n;tr++}}
  return {lin,tr}};
 const pinta=()=>{const c=conta(),pp=porProd();
  document.querySelectorAll('[data-anq]').forEach(el=>{const k=el.dataset.anq,n=pp[k]||0,o=L.find(o=>chA(o)===k);
   el.innerHTML=n===o.n?'':n?`escreve em ${n} de ${o.n}`:'<span class="tag t1">por decidir</span>'});
  $('#taN').innerHTML=c.lin?`Vai escrever o inimigo em <b>${c.lin}</b> linhas de ${c.tr} tratamentos.`:'Nada marcado: escolha o inimigo de pelo menos um produto.';
  $('#taB').disabled=!c.lin};
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Completar o inimigo</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">Os tratamentos do caderno de campo vieram sem o inimigo. O que a DGAV autoriza já vem escolhido; o resto — produtos que saíram do mercado, reguladores, adjuvantes — diga-o aqui uma vez por produto e fica escrito em todas as aplicações dele. O que deixar em branco fica como está, e nada do que já estiver preenchido se altera.</p>
 <div class="scroll"><table class="stack"><thead><tr><th>Produto</th><th class="n">Linhas</th><th>Quando</th><th>Contra</th></tr></thead><tbody>
 ${L.map(o=>`<tr><td><b>${esc(o.nome)}</b>${o.sid&&L.some(x=>x!==o&&fold(x.nome)===fold(o.nome))?` <span class="note" style="margin:0">${esc(CAT?.by.get(o.sid)?.apv||CAT?.old.get(o.sid)?.apv||o.sid)}</span>`:''}${o.via?`<br><span class="note" style="margin:0">${esc(o.via)}</span>`:''}</td>
  <td class="n">${o.n}</td><td class="nw">${anosT(o)}<br><span class="note" style="margin:0">${esc(mesesT(o))}</span></td>
  <td><select data-an="${esc(chA(o))}" style="min-width:230px">${opts(o)}</select><div class="note" data-anq="${esc(chA(o))}" style="margin:2px 0 0"></div></td></tr>`).join('')}
 </tbody></table></div>
 <p class="note" id="taN" style="margin-top:10px"></p>
 <div class="row qbt"><button type="button" class="btn p" id="taB">Escrever nos tratamentos</button><button type="button" class="btn" id="fc">Fechar</button></div>`;
 const close=()=>{$('#dlg').close();render()};
 $('#fx').onclick=close;$('#fc').onclick=close;$('#frm').onsubmit=e=>e.preventDefault();
 document.querySelectorAll('[data-an]').forEach(s=>s.onchange=()=>{ESC[s.dataset.an]=s.value;pinta()});
 $('#taB').onclick=async()=>{
  const bt=$('#taB');bt.disabled=true;bt.textContent='A escrever…';
  const docs=[];let lin=0;
  for(const x of tratAll()){let mud=false;
   const ps=(x.produtos||[]).map(p=>{
    if(p.tp||!p.nome||p.ini)return p;
    const o=L.find(o=>chA(o)===chA(p));if(!o)return p;
    const i=iniPara(ESC[chA(o)],o,x.data);if(!i)return p;
    mud=true;lin++;return {...p,ini:i}});
   const d={...x,produtos:ps};
   if(!x.alvo){const a=alvoDoTrat(ps);if(a){d.alvo=a;mud=true}}
   if(mud)docs.push(d)}
  await putMany('tratamentos',docs);
  close();toast(lin+' linhas completadas em '+docs.length+' tratamentos')};
 pinta();
 $('#dlg').showModal();
}

// O que já foi usado no pomar: nome como foi escrito, quantas vezes, a última data e a dose mais
// repetida. É daqui que saem as sugestões do formulário — os produtos do caderno de campo, não só
// os do catálogo da DGAV.
// Com um nome e várias autorizações, a dose e o IS de uma não servem para sugerir na outra.
let HP=null,HPn=-1;
const resumoH=L=>{const ds=new Map(),r=L.reduce((a,o)=>({nome:o.ult>a.ult?o.nome:a.nome,tp:o.ult>a.ult?o.tp:a.tp,n:a.n+o.n,ult:o.ult>a.ult?o.ult:a.ult,sid:a.sid||o.sid,ini:a.ini||o.ini,semIs:a.semIs||o.semIs,is:a.semIs||o.semIs?'':Math.max(+a.is,+o.is)}));
 for(const o of L)for(const [d,n] of o.ds)ds.set(d,(ds.get(d)||0)+n);
 const varias=new Set(L.map(o=>o.sid).filter(Boolean)).size>1,[dose,un]=varias||!ds.size?['','']:[...ds].sort((a,b)=>b[1]-a[1])[0][0].split('|');
 return {...r,ds,dose,un,...(varias?{sid:'',ini:'',is:''}:{})}};
function histPor(){
 const T=tratAll();if(HP&&HPn===T.length)return HP;
 const m=new Map();
 for(const x of T)for(const p of (x.produtos||[])){
  if(!p.nome)continue;const k=fold(p.nome),s=p.sid||'',g=m.get(k)||m.set(k,new Map()).get(k);
  const o=g.get(s)||{nome:p.nome,tp:p.tp||'',n:0,ult:'',sid:s,ini:'',is:'',ds:new Map()};
  o.n++;if((x.data||'')>o.ult){o.ult=x.data||'';o.nome=p.nome;o.tp=p.tp||''}
  if(p.ini&&!o.ini)o.ini=p.ini;if(!o.semIs){if(isLinha(p).dias==null){o.semIs=true;o.is=''}else if(o.is==='')o.is=p.is;else if(+p.is>+o.is)o.is=p.is}
  if(p.dose!=null&&p.dose!==''){const d=p.dose+'|'+(p.un||'');o.ds.set(d,(o.ds.get(d)||0)+1)}
  g.set(s,o)}
 HP=m;HPn=T.length;return HP}
const histProds=()=>[...histPor().values()].map(g=>resumoH([...g.values()])).sort((a,b)=>b.n-a.n||String(a.nome).localeCompare(String(b.nome),'pt'));
// com autorização: só o que se usou dela, e o que ficou registado sem dizer qual, se não houver outra com o mesmo nome
const histDe=(nm,sid)=>{const g=histPor().get(fold(nm||''));if(!g)return null;let L=[...g.values()];
 if(sid)L=L.filter(o=>o.sid===sid||(!o.sid&&mesmoNome(nm).length<2&&[...g.keys()].every(s=>!s||s===sid)));return L.length?resumoH(L):null};
const histTxt=h=>`Já usado <b>${h.n}</b> ${h.n===1?'vez':'vezes'} no pomar${h.ult?' · última a '+fdate(h.ult):''}${h.dose?' · dose habitual '+esc(fdz(h.dose))+' '+esc(h.un||''):''}`;

function pinfo(p){if(!p.nome)return '';
 if(p.tp){const l=libOf(p);if(l)return `<span class="note">${esc(l.cat||'')}${l.comp?' · '+esc(l.comp):''}${l.fab?' · '+esc(l.fab):''}${l.notas?' · '+esc(l.notas):''}</span>`;
  const hi=histDe(p.nome);return `<span class="note">${hi?histTxt(hi):`Ainda não usou este ${p.tp==='adj'?'adjuvante':'adubo'}; ao guardar fica na lista para a próxima vez.`}</span>`}
 const c=catHist(p.nome,p.sid);
 const h=histDe(p.nome,p.sid);
 if(foraDe(c))return `<span class="note">${h?histTxt(h)+'. ':''}<b>Sem uso autorizado em pereira</b>: na DGAV só tem usos em ${esc(foraDe(c))}. O que está registado mantém-se.</span>`;
 if(c?.retirado)return `<span class="note">${h?histTxt(h)+'. ':''}<b>Retirado do catálogo DGAV de pereira</b> (desde a edição de ${fdate(c.retirado)}). O que está registado mantém-se.</span>`;
 if(!c&&!p.sid&&mesmoNome(p.nome).length>1)return `<span class="note">${h?histTxt(h)+'. ':''}Atenção: ${esc(variasTxt(p.nome))}.</span>`;
 if(!c)return CAT?`<span class="note">${h?histTxt(h)+'. ':''}Produto fora do catálogo DGAV de pereira — a dose e o IS são os do rótulo.</span>`:'';
 const us=usosDe(c,p.ini),u=us[0],iu=lerUsos(us);
 if(!u)return `<span class="note">${fold(c.nome)!==fold(p.nome)?esc(c.nome)+' · ':''}${esc(c.subst)}${c.teor?' · '+esc(c.teor):''} · ${esc(c.apv)} — escolha a doença ou praga (${new Set(c.usos.map(u=>u.i)).size} autorizadas em pereira).</span>`;
 return `<div class="pi"><span class="tag t0">DGAV</span>${fold(c.nome)!==fold(p.nome)?' <b>'+esc(c.nome)+'</b>':''} <b>${esc(u.i)}</b>: ${[u.dose&&'dose '+esc(u.dose),u.conc&&'concentração '+esc(u.conc),u.vol&&'calda '+esc(u.vol),].filter(Boolean).join(' · ')}${nOfU(u)!=null?`<br><span class="tag t1">Máx. ${nTxt(nOfU(u))}</span>${intOfU(u)?' <span class="note" style="margin:0">intervalo entre aplicações: '+intOfU(u)+'</span>':''}`:''} · <b>IS ${esc(isTexto(iu))}</b>${iu.tipo!=='dias'?` <span class="note" style="margin:0">DGAV: «${esc(iu.txt||'sem valor')}»${iu.nota?' — '+esc(iu.nota):''}</span>`:''}${u.lu?' · <b>uso autorizado até '+fdate(u.lu)+'</b>':''}
  ${h?`<p class="note" style="margin:6px 0 0">${histTxt(h)}</p>`:''}
  ${doseOfU(u)?'<p style="margin:6px 0 0"><button type="button" class="btn sm" data-usedose>Usar a dose da DGAV</button> <span class="note" style="margin:0">substitui a dose que está na linha</span></p>':''}
  ${us.some(u=>u.ep||u.cond)?`<details><summary>Época e condições de utilização</summary>${[...new Set(us.map(u=>`<p class="note" style="margin:4px 0 0">${esc(u.ep||'')}${u.cond?'<br>'+esc(u.cond):''}</p>`))].join('')}</details>`:''}</div>`}
// o que falta decidir sobre o IS de uma linha da ficha, com os botões que o resolvem
function isPedido(p){
 if(p.tp||!p.nome)return '';const L=isLinha(p),c=CAT&&catByName(p.nome,p.sid),us=c?usosPorAlvo(c,p.ini):[],d=us.length?lerUsos(us):null,b=(k,t)=>`<button type="button" class="btn sm" data-isx="${k}">${t}</button>`;
 if(L.epoca)return L.certo?`<p class="isx ok">IS: confirmou que foi aplicado na época autorizada. ${b('anular','Anular')}</p>`
  :`<p class="isx"><b>Intervalo por confirmar.</b> Só está dispensado se for aplicado na época autorizada${L.nota?': «'+esc(L.nota)+'»':''}. ${b('epoca','Foi aplicado nessa época')}</p>`;
 if(L.tipo==='dispensado')return `<p class="isx ok">IS não exigido${L.nota?': «'+esc(L.nota)+'»':''}. ${b('anular','Anular')}</p>`;
 const usar=d&&d.tipo!=='desconhecido'&&!(L.dias!=null&&L.dias===d.dias)?b('dgav','Usar o IS da DGAV: '+esc(isTexto(d))):'';
 if(L.dias!=null&&dgavDe(p)==='nada')return p.isOk?`<p class="isx ok">IS: confirmou ${esc(isTexto(L))} no rótulo. ${b('anular','Anular')}</p>`:`<p class="isx"><b>Intervalo por validar.</b> Este produto não se encontra no catálogo da DGAV. ${b('valor','O rótulo diz '+esc(isTexto(L)))}</p>`;
 if(L.dias!=null)return usar?`<p class="isx">O IS desta linha é ${esc(isTexto(L))}; o catálogo atual tem outro. ${usar}</p>`:'';
 return `<p class="isx"><b>Intervalo por confirmar.</b> ${usar?'':'Escreva os dias que estão no rótulo. '}${usar} ${b('rotulo','O rótulo não exige IS')}</p>`}
// O mesmo formulário serve várias fichas. Não voltar a calcular um
// tratamento ou uma fertirrega depois de fechar a respetiva ficha.
function eventosFicha(form){
 const controlo=new AbortController();
 // Um evento de fecho anterior pode chegar já com a ficha seguinte aberta.
 form._arControl?.abort();
 form._arControl=controlo;
 const dlg=$('#dlg');
 dlg.addEventListener('close',()=>{if(!dlg.open)controlo.abort()},{signal:controlo.signal});
 return (tipo,fn,capture=false)=>form.addEventListener(tipo,fn,{capture,signal:controlo.signal});
}
// Esclarecer que parcelas levou uma passagem. Uma escolha vale para todos os produtos por confirmar; se variar de
// produto para produto, ou se alguma parcela ficar sem nada (muda a área e o volume), é na ficha.
function openConfirmar(id){
 const orig=S.tratamentos.get(id);if(!orig)return toast('Este tratamento já não existe');
 const x=TN(orig),base=[...new Set(x.parcelas.filter(Boolean))],pend=x.produtos.filter(p=>p.nome&&ambito(x,p).pendente);
 const ficha=msg=>{if($('#dlg').open)$('#dlg').close();setTimeout(()=>{openTrat(orig);
  document.querySelectorAll('#frm .amb-prod[data-modo=rever]').forEach(b=>{b.open=true;const r=b.closest('.prow');if(!r.classList.contains('arOpen'))r.querySelector('.arMore')?.click()});if(msg)toast(msg)},40)};
 if(!base.length||!Array.isArray(orig.produtos)||!orig.produtos.length)return ficha('Escolha as parcelas tratadas');
 if(!pend.length)return toast('As parcelas deste tratamento já estão confirmadas');
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Confirmar parcelas</h2><button type="button" class="btn sm" id="cfX">Fechar</button></div>
 <p>${fdate(x.data)} · ${esc(pend.map(p=>p.nome).join(' + '))}</p>
 <p class="note">Marque as parcelas que levaram ${pend.length>1?'estes produtos':'este produto'}. As doses e o resto da ficha ficam como estão.</p>
 <div class="chips" id="cfP">${base.map(i=>`<label class="chip"><input type="checkbox" value="${esc(i)}">${esc(pname(i))}</label>`).join('')}</div>
 <p class="note" id="cfE" role="alert"></p>
 <div class="row qbt"><button type="button" class="btn" id="cfF">Abrir a ficha</button><button type="button" class="btn" id="cfT">Marcar todas</button><button type="button" class="btn p" id="cfG">Guardar</button></div>`;
 if(!$('#dlg').open)$('#dlg').showModal();
 const cx=[...document.querySelectorAll('#cfP input')];
 $('#cfX').onclick=()=>$('#dlg').close();$('#cfF').onclick=()=>ficha();$('#cfT').onclick=()=>cx.forEach(c=>c.checked=true);
 $('#cfG').onclick=async()=>{
  const ids=cx.filter(c=>c.checked).map(c=>c.value),atual=S.tratamentos.get(id);
  if(!ids.length){$('#dlg').close();toast('Ficam por confirmar');return}
  if(!atual||JSON.stringify([atual.parcelas,atual.produtos])!==JSON.stringify([orig.parcelas,orig.produtos])){$('#cfE').textContent='A ficha mudou entretanto. Feche e volte a abrir.';return}
  const produtos=orig.produtos.map(p=>{if(!p.nome||!ambito(x,p).pendente)return p;const n={...p,parcelas:ids};delete n.porConfirmar;return n});
  const vazias=base.filter(i=>!produtos.some(p=>p.nome&&ambito(x,p).ids.includes(i)));
  $('#cfG').disabled=true;try{await put('tratamentos',carimbar({...atual,produtos},{antes:atual}));$('#dlg').close();toast(vazias.length?'Guardado. Sem nenhum produto: '+vazias.map(pname).join(', '):'Parcelas confirmadas')}catch(e){$('#cfG').disabled=false;$('#cfE').textContent='Não ficou guardado: '+(e?.message||'erro')}
 };
}
function openTrat(rec={},copy=false){
 rec=rec.id||rec.produto||rec.produtos?TN(rec):{estado:'Realizado',parcelas:[],produtos:[{}]};
 if(copy){rec={...rec,produtos:rec.produtos.map(p=>({...p}))};delete rec.id;rec.data=today();rec.estado=copy==='hoje'?'Realizado':'Planeado';delete rec.meteo;delete rec.hora;for(const k of['curso','desde','acum','pausa','comecou','horaFim','horas'])delete rec[k]}
 let usouA=false;const novoT=!rec.id&&!copy;if(novoT&&!rec.parcelas.length){rec.parcelas=ativas();usouA=rec.parcelas.length>0}
 const repT=novoT?(()=>{const v=new Set();return tratRows().filter(x=>x.estado==='Realizado'&&x.produto).sort((a,b)=>(b.data||'').localeCompare(a.data||'')).filter(x=>!v.has(x.produto)&&v.add(x.produto)).slice(0,3)})():[];
 let P_=(rec.produtos.length?rec.produtos:[{}]).map((p,i)=>({...p,lin:String(i)}));   // `lin`: a linha de origem, que não muda quando se juntam ou tiram outras
 // repetir uma ficha, ou abrir uma planeada: compara com o catálogo à data do tratamento. Só informa
 const comparar=!!copy||rec.estado==='Planeado'&&!!rec.id,antigos=comparar?P_.map(p=>({...p})):[];let mudou=null;
 if(copy)for(const p of P_){delete p.isOk;delete p.dgav;if(p.isTipo==='dispensado'&&!p.isTxt){delete p.isTipo;delete p.isNota}}   // o que se confirmou no rótulo valeu para a outra vez
 // uma confirmação ou dispensa do IS só vale para o produto, a autorização e o inimigo com que foi dada (`isDe`; não se grava)
 const chIS=p=>[nk(p.nome),String(p.sid||'').trim(),String(p.ini||'').trim()].join('|');
 const lib=prodLib(),parc=all('parcelas'),c=cfg();
 const sel=(n,o,v,req)=>`<select name="${n}" id="t_${n}" ${req?'required':''}>${req?'':'<option value=""></option>'}${o.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}</select>`;
 const iniOpts=(p)=>{const c=catHist(p.nome,p.sid);if(!c)return p.ini?`<option selected>${esc(p.ini)}</option>`:'<option value="">— escolha primeiro o produto —</option>';
  const U=[...new Set([...c.usos.map(u=>u.i),...(p.ini?[p.ini]:[])])];return (U.length>1||!p.ini?`<option value="">— escolher (${U.length}) —</option>`:'')+U.map(x=>{const n=maxIni(c,x);return `<option value="${esc(x)}" ${x===p.ini?'selected':''}>${esc(x)}${n!=null?' · máx. '+n+'/campanha':''}</option>`}).join('')};
 const saOf=p=>{if(p.sa)return p.sa;const c=catHist(p.nome,p.sid);if(c)return splitSA(c.subst)[0]||'';return p.nome?'__outro':''};
 const saOpts=v=>`<option value="">— escolher substância ativa —</option>${subsList().map(x=>`<option value="${esc(x.s)}" ${x.s===v?'selected':''}>${esc(x.s)} (${x.n})</option>`).join('')}<option value="__outro" ${v==='__outro'?'selected':''}>Outra / produto fora do catálogo</option>`;
 const prodOptsSA=(sa,cur)=>{if(!sa){const L=CAT?[...CAT.list].sort((a,b)=>a.nome.localeCompare(b.nome,'pt')):[];return L.length?`<option value="">— escrever o nome comercial (${L.length}) —</option>`+L.map(c=>`<option value="${esc(c.id)}" ${c.id===cur?'selected':''}>${esc(c.nome)} — ${esc(c.subst)}</option>`).join(''):'<option value="">— a carregar o catálogo… —</option>'}if(sa==='__outro')return '<option value="__outro" selected>Escrever o nome…</option>';
  const ps=prodsOfSA(sa);return `<option value="">— escolher produto (${ps.length}) —</option>`+ps.map(c=>`<option value="${esc(c.id)}" ${c.id===cur?'selected':''}>${esc(c.nome)}${fold(c.subst)!==fold(sa)?' — '+esc(c.subst):''}</option>`).join('')};
 const insOpts=(tp,cur)=>{const L=insLib().filter(l=>tp==='adj'?insAdj(l.cat):!insAdj(l.cat));return `<option value="">— escolher ${tp==='adj'?'adjuvante':'adubo'} (${L.length}) —</option>`+L.map(l=>`<option value="${esc(l.id)}" ${l.id===cur?'selected':''}>${esc(l.nome)}${l.comp?' — '+esc(l.comp):''}</option>`).join('')};
 const unSel=u=>`<select data-k="un" aria-label="Unidade"><option value="">Unidade</option>${[...UNID].sort((a,b)=>Number(b.endsWith('/hL'))-Number(a.endsWith('/hL'))).map(x=>`<option value="${x}" ${x===u?'selected':''}>${unTxt(x)}</option>`).join('')}</select>`;
 const rmB=i=>`<button type="button" class="arMore" aria-label="Detalhes do produto ${i+1}" aria-expanded="false">•••</button><button type="button" class="btn sm x rmx" data-rm="${i}" aria-label="Remover produto ${i+1}" title="Remover" ${P_.length<2?'disabled':''}>×</button>`;
 const seletorAmbito=p=>{
  const modo=Array.isArray(p.parcelas)?'escolha':(rec.hist||p.porConfirmar)?'rever':'todas';
  return `<details class="amb-prod" data-modo="${modo}"><summary>Parcelas deste produto</summary>
   <div class="chips">${parc.map(a=>`<label class="chip"><input type="checkbox" data-amb value="${esc(a.id)}" ${p.parcelas?.includes(a.id)?'checked':''}>${esc(a.nome)}</label>`).join('')}</div>
   <button type="button" class="btn sm" data-todas-prod>Confirmar todas as selecionadas</button>
   <button type="button" class="btn sm" data-rever-prod>Deixar por confirmar</button>
  </details>`;
 };
 const irow=(p,i)=>{const l=libOf(p),F_=p.tp==='adj'?ADJ_FIN:ADU_FIN,nm=p.tp==='adj'?'Adjuvante':'Adubo';return `<div class="prow ins" data-i="${i}">
  <label class="pl2"><span class="lt">${nm}</span> Produto<input aria-label="Produto" data-k="nome" list="thist" autocomplete="off" placeholder="Nome, como vem no saco" value="${esc(p.nome||'')}"></label>
  <label class="pc1">Para quê<select data-k="ini"><option value="">—</option>${F_.map(a=>`<option ${a===p.ini?'selected':''}>${esc(a)}</option>`).join('')}</select></label>
  <div class="pcat"><span>Ou escolher dos que já usou</span><select data-k="lib" aria-label="${nm}s já usados">${insOpts(p.tp,l?.id||'')}</select></div>
  <label class="arDose">Dose<span class="du"><input aria-label="Dose" data-k="dose" placeholder="Dose" inputmode="decimal" value="${esc(p.dose??'')}">${unSel(p.un)}</span></label>
  <span></span>${rmB(i)}<div class="arTot" aria-live="polite"></div>
  <input type="hidden" data-k="is" value=""><input type="hidden" data-k="pid" value="${esc(l?.id||'')}"><input type="hidden" data-k="comp" value="${esc(l?.comp||p.comp||'')}"><input type="hidden" data-k="tp" value="${p.tp}">
  ${seletorAmbito(p)}<div class="pinfo" data-info="${i}">${pinfo(p)}</div></div>`};
 const prow=(p,i)=>{if(p.tp)return irow(p,i);const sa=saOf(p),c=rec.id&&!copy?catHist(p.nome,p.sid):catByName(p.nome,p.sid);return `<div class="prow" data-i="${i}">
  <label class="pl2"><span class="lt">Fitofármaco</span> Produto<input aria-label="Produto" data-k="nome" list="thist" autocomplete="off" placeholder="Nome, como vem no rótulo" value="${esc(p.nome||'')}"></label>
  <label class="pc1">Contra<select data-k="ini">${sa==='__outro'?`<option value="">—</option>${[...new Set([...ALVOS,...(p.ini?[p.ini]:[])])].map(a=>`<option ${a===p.ini?'selected':''}>${esc(a)}</option>`).join('')}`:iniOpts(p)}</select></label>
  <div class="pcat"><span>Ou procurar no catálogo da DGAV</span><select data-k="sa" aria-label="Substância ativa">${saOpts(sa)}</select><select data-k="prod" aria-label="Produto do catálogo">${prodOptsSA(sa,c?.id)}</select></div>
  <label class="arDose">Dose<span class="du"><input aria-label="Dose" data-k="dose" placeholder="Dose" inputmode="decimal" value="${esc(p.dose??'')}">${unSel(p.un)}</span></label>
  <label>Intervalo de segurança<span class="du"><input data-k="is" type="number" min="0" step="1" value="${esc(p.is??'')}" aria-label="Intervalo de segurança em dias"><i>dias</i></span></label>
  ${rmB(i)}<div class="arTot" aria-live="polite"></div>
  <input type="hidden" data-k="pid" value="${esc(p.pid||'')}"><input type="hidden" data-k="sid" value="${esc(p.sid||(rec.id&&!copy?'':c?.id)||'')}"><input type="hidden" data-k="subst" value="${esc(p.subst||'')}">${['lin','isTipo','isTxt','isNota','isOk'].map(k=>`<input type="hidden" data-k="${k}" value="${esc(p[k]??'')}">`).join('')}<input type="hidden" data-k="isDe" value="${esc(p.isDe||chIS(p))}">
  ${seletorAmbito(p)}<div class="pinfo" data-info="${i}">${pinfo(p)}</div></div>`};
 const m=rec.meteo||{};
 const plan0=rec.estado==='Planeado';
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>${rec.id?'Editar':'Novo'} tratamento</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 ${repT.length?`<button type="button" class="btn repU" data-rt="${esc(repT[0].id)}"><b>Repetir o último</b><span>${esc(repT[0].produto)} · ${fdate(repT[0].data)} · ${esc(repT[0].parcelas.map(pname).join(', ')||'sem parcela')}</span></button>`:''}${copy==='hoje'?'<p class="note repN">Igual ao anterior: confirme as <b>parcelas</b>, as <b>doses</b> e os <b>litros</b> antes de guardar.</p>':''}
 ${repT.length>1?`<details class="tq1 qrept"><summary>Repetir outra calda recente <span class="note" style="margin:0">— fica tudo preenchido com a data de hoje</span></summary><div class="qrep">${repT.slice(1).map(x=>`<button type="button" class="qr" data-rt="${esc(x.id)}"><b>${esc(x.produto)}</b><span>${fdate(x.data)} · ${esc(x.parcelas.map(pname).join(', ')||'—')}</span></button>`).join('')}</div></details>`:''}
 <div class="tq"><label>Quando?<input type="date" name="data" value="${esc(rec.data||today())}" required></label>
  <label class="chip" style="align-self:end"><input type="checkbox" name="plan" ${plan0?'checked':''}>Ainda por fazer (planeado)</label></div>
 <div class="tq1"><div class="tl">Onde? <span class="note" id="tarea" style="margin:0"></span></div>${parc.length?`<div class="chips">${parc.map(p=>`<label class="chip"><input type="checkbox" name="parc" value="${esc(p.id)}" ${rec.parcelas.includes(p.id)?'checked':''}>${esc(p.nome)}</label>`).join('')}${parc.length>1?'<button type="button" class="chip qall" id="tall">Todas</button>':''}</div>`:'<p class="note">Registe primeiro as parcelas.</p>'}</div>
 ${usouA?notaAtivas():''}<div id="tmud" aria-live="polite"></div>
 <label class="arVolume">Calda gasta no total<input name="totalL" inputmode="decimal" placeholder="Litros" autocomplete="off"><span>L</span></label>
 <div class="depL"><label>Ou diga quantos depósitos<input id="depN" inputmode="decimal" autocomplete="off" placeholder="Ex.: 2,5"></label><label>Litros de cada um<input id="depC" inputmode="decimal" autocomplete="off" value="${esc(vir(num(rec.cap??c.pulvCap)))}"></label><p class="note" id="depT" aria-live="polite"></p></div>
 <input type="hidden" name="alvo" value="${esc(rec.alvo||'')}">
 <div class="tq1"><div class="tl">Produtos <span class="tag t9" id="pcount">${P_.length}</span></div><div class="arCols"><span>Produto</span><span>Dose e unidade</span></div><div id="prows">${P_.map(prow).join('')}</div>
  <datalist id="thist">${histProds().map(h=>`<option value="${esc(h.nome)}">${esc([h.n+(h.n===1?' aplicação':' aplicações'),h.dose?fdz(h.dose)+' '+(h.un||''):'',h.ult?'última a '+fdate(h.ult):''].filter(Boolean).join(' · '))}</option>`).join('')}</datalist>
  <div class="row" style="margin-top:10px"><button type="button" class="btn sm" id="padd">+ Fitofármaco</button><button type="button" class="btn sm" data-addtp="adubo">+ Adubo</button><button type="button" class="btn sm" data-addtp="adj">+ Adjuvante</button></div></div>

 <details class="tmore" id="tmore"><summary>Ver detalhes</summary><div class="calc" id="tcalc"></div>
 <div class="fg">
  <label>Volume de calda (L/ha)<input name="calda" inputmode="decimal" value="${esc(rec.calda??c.caldaDef??1000)}"></label>
  <label>Área tratada (ha)<input name="area" inputmode="decimal" value="${esc(rec.area??'')}"></label>
  <label>Capacidade do pulverizador (L)<input name="cap" inputmode="decimal" value="${esc(rec.cap??c.pulvCap??'')}"></label>
  <label>Hora<input type="time" name="hora" value="${esc(rec.hora||'')}"></label>
  <label>Estado fenológico${sel('estadoFen',BBCH,fenNorm(rec.estadoFen||rec.estado_fen||''))}</label>
  <label>Porquê${sel('just',JUST,rec.just||'')}</label>
  <label>Aplicador<input name="operador" value="${esc(rec.operador||c.operador||'')}"></label>
  <label>N.º de habilitação<input name="habil" value="${esc(rec.habil||c.habil||'')}"></label>
  <label>Equipamento<input name="equip" list="eqlist" autocomplete="off" value="${esc(rec.equip||rec.condicoes||c.equip||'')}"></label>${eqList()}
  <label>Temperatura (°C)<input name="mt" inputmode="decimal" value="${esc(m.t??'')}"></label>
  <label>Humidade (%)<input name="mhr" inputmode="decimal" value="${esc(m.hr??'')}"></label>
  <label>Vento (km/h)<input name="mv" inputmode="decimal" value="${esc(m.v??'')}"></label></div>
  <div class="row"><button type="button" class="btn sm" id="tmet">Preencher tempo com a estação</button><span class="note" id="tmetn" style="margin:0"></span></div>
  <label class="w" style="margin-top:10px;display:block">Notas<textarea name="notas">${esc(rec.notas||'')}</textarea></label></details>
 ${rec.id&&!copy?'<div class="row apagaF"><button type="button" class="btn sm x" data-apaga>Apagar este registo</button></div>':''}
 <div class="arSave"><div id="arAvisos" aria-live="polite"></div><div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs" value="ok">Guardar</button></div></div>`;
 const F=$('#frm'),E=F.elements,escutar=eventosFicha(F);ativasNoTopo();setTimeout(()=>E.data?.addEventListener('change',()=>calc()),0);
 // As caixas de âmbito não têm atributo name. Se só estas mudarem,
 // preservar até os campos antigos que não existem na ficha atual.
 const original=rec.id&&S.tratamentos.get(rec.id);
 // Manda o total, salvo se o registo já traz o volume por hectare (registos antigos, frase ditada).
 let byTotal=rec.caldaTotal!=null||(novoT&&rec.calda==null);
 const virg=v=>v==null?'':String(v).replace('.',',');
 // depósitos × capacidade dá os litros; escrever os litros à mão volta a mandar
 const depos=e=>{const n=num($('#depN').value),k=num($('#depC').value);if(e.target.id==='depC'&&k>0)E.cap.value=virg(k);if(n>0&&k>0){byTotal=true;E.totalL.value=virg(Math.round(n*k*100)/100);$('#depT').textContent=`${virg(n)} × ${virg(k)} L = ${E.totalL.value} L (calculado)`;calc()}else if(n>0)$('#depT').textContent='Falta saber quantos litros leva o depósito'};
 for(const i of['#depN','#depC'])$(i).oninput=e=>{e.stopPropagation();depos(e)};E.totalL.addEventListener('input',()=>{$('#depN').value='';$('#depT').textContent=''});
 const initialVolume=rec.caldaTotal??(num(rec.area)&&num(rec.calda)?+(num(rec.area)*num(rec.calda)).toFixed(6):null);
 E.totalL.value=virg(initialVolume);
 // «3.200» e «3 200» são três mil e duzentos: o ponto seguido de três algarismos separa milhares
 const litros=()=>{let v=E.totalL.value.trim().replace(/\s/g,'');if(/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(v))v=v.replace(/\./g,'');return /^\d+(?:[.,]\d+)?$/.test(v)&&num(v)>0?num(v):null};
 const syncVolume=()=>{
  const area=num(E.area.value),total=litros(),rate=num(E.calda.value);
  if(byTotal)E.calda.value=area>0&&total>0?+(total/area).toFixed(2):'';
  else E.totalL.value=area>0&&rate>0?virg(+(area*rate).toFixed(2)):'';
 };
 const showInvalid=e=>{
  const row=e.target.closest('.prow');
  if(row&&!row.classList.contains('arOpen'))row.querySelector('.arMore')?.click();
  const details=e.target.closest('details');if(details)details.open=true;
 };
 escutar('invalid',showInvalid,true);
 escutar('click',e=>{
  const btn=e.target.closest('.arMore');
  if(btn)btn.setAttribute('aria-expanded',btn.closest('.prow').classList.toggle('arOpen'));
 });

 const estadoFicha=()=>JSON.stringify([[...new FormData(F)],Array.from(F.querySelectorAll('[data-k]'),e=>[e.dataset.k,e.value])]);
 const readP=()=>{
  const base=parcSel();
  F.querySelectorAll('.prow:not(.ins)').forEach(caducaIS);
  P_=[...F.querySelectorAll('.prow')].map(r=>{
   const o={},box=r.querySelector('.amb-prod'),modo=box.dataset.modo,ids=[];
   r.querySelectorAll('[data-k]').forEach(e=>o[e.dataset.k]=e.value.trim());
   const anterior=P_[r.dataset.i];
   if(!copy&&anterior?.nome===o.nome){
    if(anterior.nota!=null)o.nota=anterior.nota;
    if(anterior.hist)o.hist=anterior.hist;
   }
   if(anterior?.dgav&&anterior.nome===o.nome&&(anterior.sid||'')===(o.sid||'')&&(anterior.ini||'')===(o.ini||''))o.dgav=anterior.dgav;
   if(anterior?.grupo&&anterior.nome===o.nome&&(anterior.sid||'')===(o.sid||''))o.grupo=anterior.grupo;
   box.hidden=base.length<2&&modo!=='escolha';
   box.querySelectorAll('[data-amb]').forEach(e=>{
    const ativo=base.includes(e.value);
    e.closest('label').hidden=!ativo;
    if(modo!=='escolha')e.checked=ativo;
    if(ativo&&e.checked)ids.push(e.value);
   });
   if(modo==='escolha')o.parcelas=ids;
   if(modo==='rever')o.porConfirmar=true;
   const nota=modo==='rever'?'por confirmar':ids.length===base.length?'todas':ids.length?ids.map(pname).join(', '):'escolha pelo menos uma';
   box.querySelector('summary').textContent='Parcelas deste produto · '+nota;
   return o;
  });
 };
 const parcSel=()=>[...F.querySelectorAll('input[name=parc]:checked')].map(e=>e.value);
 let L_=[];   // os alertas da ficha como está
 const calc=()=>{syncVolume();readP();const area=num(E.area.value)||0,calda=num(E.calda.value)||0,cap=num(E.cap.value)||0;
  const tot=area&&calda?area*calda:null,dep=tot&&cap?Math.ceil(tot/cap-1e-9):null;
  const dt_=E.data.value,isP=isProdutos({data:dt_,parcelas:parcSel(),produtos:P_},today(),'',dgavDe),isF=isResumo(isP).fim;
  const ano=campLbl(campOf(dt_)),st=tratStats(campOf(dt_),'',rec.id);
  const atual={parcelas:parcSel(),area,hist:rec.hist};
  const previsao=p=>{
   const a=ambito(atual,p),antes=anteriores(st.prod[prodKey(p)],a.ids);
   return {n:antes.n+1,rever:!!(a.pendente||antes.pendente),certas:a.pendente?0:antes.certas+1,mx:maxOf(p)};
  };
  // os mesmos alertas que ficam no registo (conformidade.js). Informam; o botão de guardar funciona sempre
  L_=P_.some(p=>p.nome)?alertasTrat({id:rec.id,hist:rec.hist,data:dt_,hora:E.hora.value,estado:E.plan.checked?'Planeado':'Realizado',alvo:E.alvo.value,parcelas:parcSel(),area,calda,caldaTotal:litros(),meteo:{v:num(E.mv.value)},equip:E.equip.value,produtos:P_},{conta:previsao}):[];
  if(E.totalL.value&&!(litros()>0))L_.push({n:'conf',k:'volume',t:'Volume por confirmar: «'+E.totalL.value+'» não é um número de litros.',m:'',o:'Registo',p:'',em:today()});
  for(const m of mudou||[]){const p=P_.find(p=>daLinha(m,p));if(p)for(const l of m.L)if(l.k!=='autorizacao'&&!(l.k==='is'&&num(p.is)===lerUsos(m.us).dias))L_.push({n:'info',k:'mudou',t:`${p.nome}: mudou no catálogo desde a ficha anterior · ${l.t}`,m:'',o:'DGAV',p:p.nome,em:today()})}
  const aberta=!!$('#arAvisos details')?.open,inc=L_.filter(a=>a.n==='inc');
  $('#arAvisos').innerHTML=(aberta?'':inc.slice(0,2).map(a=>`<p>${esc(a.t)}</p>`).join(''))+caixa(L_,{aberta});
  $('#fs').textContent=L_.some(a=>a.n!=='info')?'Guardar mesmo assim':'Guardar tratamento';

  F.querySelectorAll('.prow').forEach(r=>{const p=P_[r.dataset.i],t=p?.nome&&qtyOf(p,areaProduto(atual,p),calda),d=t&&cap&&calda?qtyOf(p,cap/calda,calda):null;r.querySelector('.arTot').innerHTML=t?`Gasta <b>${porApurar(atual,p)?'até ':''}${fq_(t)}</b>${d&&tot>cap?` · ${fq_(d)} por depósito cheio`:''}`:p?.nome&&String(p.dose).trim()&&!p.un?'Falta a unidade da dose':''});
  cbAll(F);P_.forEach((p,i)=>{const el=F.querySelector(`[data-info="${i}"]`);if(!el)return;let h=pinfo(p);
   if(!p.tp&&p.nome){
    const {n,rever,mx}=previsao(p);
    h+=`<div class="pcnt">Campanha ${ano} · maior contagem com esta passagem · <b>${rever?'até ':''}${n}${mx?' de '+mx:''}</b>${rever?' · confirmar parcelas':''}</div>`;
   }
   el.innerHTML=h+isPedido(p)});const pc=$('#pcount');if(pc)pc.textContent=P_.filter(p=>p.nome).length||P_.length;
  let custo=0,hasC=false,ate=0;
  const ar=$('#tarea');if(ar)ar.textContent=area?fn(area,2)+' ha':'';
  const pl=P_.filter(p=>p.nome),rows=pl.map(p=>{const q=qtyOf(p,areaProduto(atual,p),calda),l=libOf(p);const qd=cap&&calda?qtyOf(p,cap/calda,calda):null;const pc_=q&&l?precoT({estado:F.querySelector('[name=estado]:checked')?.value||F.elements.estado?.value||atual.estado,data:F.elements.data?.value||atual.data},p,l,q.u):null,cc=pc_?q.v*pc_.v:null;const pa=porApurar(atual,p)?'até ':'';if(cc!=null){if(pa)ate+=cc;else{custo+=cc;hasC=true}}
    return `<tr><td>${esc(p.nome)}${tpTag(p)}</td><td>${q?pa:''}${fq_(q)}</td><td>${fq_(qd)}</td><td>${cc!=null?pa+fn(cc,2)+' €'+(pc_.est?' (estimado)':''):'–'}</td></tr>`}).join('');
  $('#tcalc').innerHTML=`<div class="tsum">${[tot?`<span><b>${fn(tot,0)} L</b> de calda${dep?` · <b>${dep}</b> depósito${dep>1?'s':''}`:''}</span>`:area?'':'<span class="note" style="margin:0">Escolha as parcelas para calcular as quantidades</span>',
    isF?`<span>Fim do maior IS conhecido em <b>${fdate(isF)}</b></span>`:'',isP.some(l=>l.falta)?`<span>${isFalta(isP.filter(l=>l.falta))}: <b>${esc(isNomes(isP.filter(l=>l.falta)))}</b></span>`:'',hasC?`<span>Custo <b>${fn(custo,0)} €</b></span>`:'',ate?`<span>Custo por confirmar: até <b>${fn(ate,0)} €</b></span>`:''].filter(Boolean).join('')}</div>
   ${pl.length&&area?`<details><summary>Quantidades a pôr no pulverizador</summary><div class="scroll"><table style="margin-top:6px"><thead><tr><th>Produto</th><th>Total</th><th>Por depósito cheio</th><th>Custo</th></tr></thead><tbody>${rows}</tbody></table></div></details>`:''}

`};
 window._tcalc=calc;loadCat();
 // a mesma linha, e ainda com o mesmo produto, autorização e inimigo: o nome só não chega
 const daLinha=(m,p)=>m.p.lin===p.lin&&m.p.nome===p.nome&&(m.p.ini||'')===(p.ini||'')&&(!p.sid||!m.sid||p.sid===m.sid);
 const verMudancas=()=>{
  if(!comparar||!CAT||mudou)return;
  mudou=antigos.map(p=>{if(p.tp||!p.nome)return null;
   const sid=sidDe(p),c=catByName(p.nome,sid),us=c&&p.ini?usosPorAlvo(c,p.ini):[],v=c?null:catHist(p.nome,sid);
   const L=mudancas(p,{c,us,retirado:v?.retirado||'',fora:foraDe(v),dose:doseDe(us,p.ini),hoje:E.data.value||today()});return L.length?{p,L,us,sid}:null}).filter(Boolean);
  if(!mudou.length)return;const temIS=mudou.some(m=>m.us.length&&m.L.some(l=>l.k==='is'));
  $('#tmud').innerHTML=`<div class="card isMud"><h3>O catálogo da DGAV não diz o mesmo que esta ficha</h3>${mudou.map(m=>`<p><b>${esc(m.p.nome)}</b>${m.sid?' <span class="note">'+esc(m.sid.replace('-',' '))+'</span>':''}</p><ul>${m.L.map(l=>`<li>${esc(l.t)}</li>`).join('')}</ul>`).join('')}
   <p class="note">${copy?'A ficha antiga fica como está. ':''}Pode guardar assim: as diferenças ficam como avisos no registo.</p>
   ${temIS?'<button type="button" class="btn sm" id="tmudOk">Usar o IS do catálogo atual</button>':''}</div>`;calc();
  if(temIS)$('#tmudOk').onclick=()=>{
   F.querySelectorAll('.prow:not(.ins)').forEach(r=>{const g=k=>r.querySelector(`[data-k=${k}]`),m=mudou.find(m=>daLinha(m,{lin:g('lin').value,nome:g('nome').value,ini:g('ini').value,sid:g('sid').value}));
    if(m&&m.us.length&&m.L.some(l=>l.k==='is'))porIS(r,lerUsos(m.us))});calc()}};
 window._tcat=()=>{readP();redraw();verMudancas()};
 // escolher um pulverizador registado preenche a capacidade do depósito
 E.equip.onchange=()=>{const v=E.equip.value.trim().toLowerCase(),q=all('equipamentos').find(x=>x.cap&&v.includes(String(x.nome||'').trim().toLowerCase())&&x.nome);if(q){E.cap.value=q.cap;calc()}};
 const sumArea=()=>{const a=sum(parcSel().map(id=>aReal(S.parcelas.get(id))));E.area.value=a&&parcSel().every(id=>aReal(S.parcelas.get(id))>0)?+a.toFixed(4):'';calc()};
 const setAlvo=()=>{const r0=F.querySelector('.prow:not(.ins)')||F.querySelector('.prow');if(!r0)return;if(r0.classList.contains('ins')){const v=r0.querySelector('[data-k=ini]').value;if(v)E.alvo.value=v;return}const ini=r0.querySelector('[data-k=ini]').value;const c=catHist('',r0.querySelector('[data-k=sid]').value);
  E.alvo.value=ini?(ALVOS.includes(ini)?ini:ALVOS.find(a=>a!=='Outro'&&alvoMatch(a,ini,c?.func))||ini):(E.alvo.value||'')};
 // A dose e o IS que estão na linha são o que foi aplicado: o catálogo só os preenche quando estão
 // vazios. Para trocar pela dose de referência da DGAV há o botão «usar esta dose» (forcar).
 const applyUse=(row,forcar,soIS)=>{const g=k=>row.querySelector(`[data-k=${k}]`);const c=catByName('',g('sid').value);if(!c)return;
  const us=usosDe(c,g('ini').value),u=g('ini').value&&us[0];if(!u)return;
  const d=doseOfU(u);
  if(d&&!soIS&&(forcar||!String(g('dose').value).trim())){g('dose').value=d.dose;g('un').value=d.un}
  // o que veio da DGAV para outro uso troca-se; o que foi escrito à mão fica
  if(forcar||g('isTxt').value||(!String(g('is').value).trim()&&!g('isTipo').value))porIS(row,lerUsos(us))};
 const porIS=(row,o)=>{const g=k=>row.querySelector(`[data-k=${k}]`);g('is').value=o.dias??'';g('isTipo').value=o.tipo==='dias'?'':o.tipo;g('isTxt').value=o.txt||'';g('isNota').value=o.nota||'';g('isOk').value='';carimba(row)};
 const carimba=row=>{const g=k=>row.querySelector(`[data-k=${k}]`);g('isDe').value=chIS({nome:g('nome').value,sid:g('sid').value,ini:g('ini').value})};
 // mudou o produto, a autorização ou o inimigo: cai a confirmação; os dias escritos ficam, para rever
 const caducaIS=row=>{const g=k=>row.querySelector(`[data-k=${k}]`),sim=g('isOk')?.value,disp=g('isTipo')?.value==='dispensado';
  if(!(sim||disp)||g('isDe').value===chIS({nome:g('nome').value,sid:g('sid').value,ini:g('ini').value}))return;
  if(disp)porIS(row,SEM_IS);else g('isOk').value=''};
 const SEM_IS={dias:null,tipo:'dias',txt:'',nota:''};
 // o nome da linha veio do catálogo (e portanto pode ser substituído) ou foi escrito à mão?
 const doCat=g=>{const c=g('sid').value&&CAT?.by.get(g('sid').value);return !!c&&fold(c.nome)===fold(g('nome').value||'')};
 // A substância ativa é só um filtro da lista de produtos: mexer nela não mexe no que está
 // registado na linha (nome, APV, dose, IS). Quem troca o produto é o campo «Produto».
 const onSA=row=>{const g=k=>row.querySelector(`[data-k=${k}]`);const sa=g('sa').value,ini0=g('ini').value;
  const vazia=!String(g('nome').value).trim();
  g('prod').innerHTML=prodOptsSA(sa,g('sid').value||'');
  if(sa==='__outro'&&vazia){g('sid').value='';g('pid').value=''}
  if(vazia)g('subst').value=sa==='__outro'?'':sa;
  if(sa==='__outro')g('ini').innerHTML=`<option value="">—</option>${ALVOS.map(a=>`<option ${a===ini0?'selected':''}>${esc(a)}</option>`).join('')}`;
  else if(vazia)g('ini').innerHTML='<option value="">— escolha primeiro o produto —</option>';
  const ps=sa&&sa!=='__outro'?prodsOfSA(sa):[];
  if(ps.length===1&&vazia){g('prod').value=ps[0].id;onProd(row)}else calc()};
 const onProd=row=>{const g=k=>row.querySelector(`[data-k=${k}]`);const id=g('prod').value;const c=CAT?.by.get(id);
  if(c&&!g('sa').value){const sa=splitSA(c.subst).find(x=>subsList().some(y=>y.s===x))||'';if(sa){g('sa').value=sa;g('prod').innerHTML=prodOptsSA(sa,c.id);if(g('prod').value!==c.id)g('prod').innerHTML=prodOptsSA('',c.id);if(g('sa')._cb)g('sa')._cb.value=g('sa').selectedOptions[0].text}}
  if(!c){if(doCat(g)){g('sid').value='';g('nome').value=''}calc();return}
  const l=libFito(c.nome,c.id),era0=g('sid').value;
  const subst=doCat(g)||!String(g('nome').value).trim();   // nome escrito à mão fica como está
  g('pid').value=l?.id||'';if(subst)g('nome').value=c.nome;
  g('sid').value=c.id;g('subst').value=c.subst+(c.teor?' ('+c.teor+')':'');
  const U=[...new Set(c.usos.map(u=>u.i))],ini0=g('ini').value;
  g('ini').innerHTML=iniOpts({nome:c.nome,sid:c.id,ini:U.includes(ini0)?ini0:''});
  if(era0!==c.id&&(g('isTxt').value||g('isTipo').value))porIS(row,SEM_IS);
  if(U.includes(ini0)){g('ini').value=ini0;applyUse(row)}
  if(U.length===1){g('ini').value=U[0];applyUse(row)}
  setAlvo();calc();if(U.length>1)setTimeout(()=>(g('ini')._cb||g('ini')).focus(),0)};
 // escrever (ou escolher na lista) um produto já usado no pomar: traz a dose habitual e o que se
 // sabe dele, mas só para os campos vazios — o que está escrito é o que foi aplicado
 const readRow=row=>{const o={};row.querySelectorAll('[data-k]').forEach(el=>o[el.dataset.k]=el.value);return o};
 const onNome=row=>{const g=k=>row.querySelector(`[data-k=${k}]`);const nm=String(g('nome').value||'').trim();
  const cc=nm?catByName(nm,''):null;                       // o nome bate certo com o catálogo?
  // com autorização já escolhida, só um nome que seja o de outro produto a troca
  const jaE=g('sid').value,era=jaE&&(CAT.by.get(jaE)||CAT.old.get(jaE)),troca=cc&&era&&cc.id!==jaE&&nk(era.nome)!==nk(nm);
  if((troca||!nm)&&(g('isTxt')?.value||g('isTipo')?.value))porIS(row,SEM_IS);
  if(cc&&(!jaE||troca)){if(troca)g('pid').value=libFito(cc.nome,cc.id)?.id||'';g('sid').value=cc.id;g('subst').value=cc.subst+(cc.teor?' ('+cc.teor+')':'');
   const ini0=g('ini').value;const U=[...new Set(cc.usos.map(u=>u.i))];g('ini').innerHTML=iniOpts({nome:cc.nome,sid:cc.id,ini:U.includes(ini0)?ini0:''});
   if(U.includes(ini0))g('ini').value=ini0;else if(U.length===1)g('ini').value=U[0]}
  const h=histDe(nm,g('sid').value);
  if(!h){if(!row.classList.contains('ins')&&g('ini')?.value)applyUse(row,false,true);const info=row.querySelector('.pinfo');if(info)info.innerHTML=pinfo(readRow(row));calc();return}
  if(!String(g('dose').value).trim()&&h.dose!==''){g('dose').value=h.dose;if(h.un)g('un').value=h.un}
  const is=g('is');if(is&&!String(is.value).trim()&&!g('isTipo')?.value&&h.is!==''&&!(CAT&&catByName(nm,g('sid')?.value)))is.value=h.is;   // com a ficha da DGAV, o IS vem dela
  const sid=g('sid');if(sid&&!sid.value&&h.sid)sid.value=h.sid;
  const ini=g('ini');if(ini&&!ini.value&&h.ini&&[...ini.options].some(o=>o.value===h.ini))ini.value=h.ini;
  if(!row.classList.contains('ins')&&ini?.value)applyUse(row,false,true);   // a dose é a que se aplicou: só o IS vem sozinho
  const info=row.querySelector('.pinfo');if(info)info.innerHTML=pinfo(readRow(row));
  setAlvo();calc()};
 const onLib=row=>{const g=k=>row.querySelector(`[data-k=${k}]`);const v=g('lib').value,l=S.insumos.get(v);
  g('pid').value=l?.id||'';if(l){g('nome').value=l.nome||'';g('comp').value=l.comp||''}
  if(l){if(l.dose!=null&&l.dose!==''&&!String(g('dose').value).trim()){g('dose').value=l.dose;g('un').value=l.un||''}const F_=row.querySelector('[data-k=ini]'),fi=insAdj(l.cat)?({'Adjuvante — molhante / espalhante':'Molhante / espalhante','Adjuvante — aderente':'Aderente','Adjuvante — penetrante / óleo':'Penetrante','Adjuvante — corretor de pH / água':'Corretor de pH / água dura','Antiespuma':'Antiespuma'})[l.cat]:(/Bioestim/.test(l.cat)?'Bioestimulação / stress':'');if(fi&&!F_.value)F_.value=fi}
  const info=row.querySelector('.pinfo');if(info)info.innerHTML=pinfo(readRow(row));
  setAlvo();calc()};
 let metAuto=!rec.meteo;const autoMet=()=>{if(!metAuto||E.plan.checked)return;const x=meteoAt(E.data.value,E.hora.value);if(!x)return;E.mt.value=x.t??'';E.mhr.value=x.hr??'';E.mv.value=x.v??'';$('#tmetn').textContent='Tempo de '+x.src+' às '+(E.hora.value||'10:00')};
 escutar('input',e=>{if(e.target.classList.contains('cbi'))return;
  if(e.target.dataset.k==='is'){const r=e.target.closest('.prow');for(const k of ['isTipo','isTxt','isNota','isOk']){const h=r.querySelector(`[data-k=${k}]`);if(h)h.value=''}}   // escrito à mão: é o que vale
  if(e.target.name==='totalL')byTotal=true;
  if(e.target.name==='calda')byTotal=false;
  if(e.target.matches('[data-amb]'))e.target.closest('.amb-prod').dataset.modo='escolha';
  if(e.target.name==='parc')sumArea();else{if(['mt','mhr','mv'].includes(e.target.name))metAuto=false;calc()}});
 escutar('change',e=>{if(e.target.name==='data'){E.plan.checked=E.data.value>today();autoMet();if(mudou){mudou=null;$('#tmud').innerHTML='';verMudancas()}calc()}if(e.target.name==='hora')autoMet()});
 escutar('change',e=>{const k=e.target.dataset.k,row=e.target.closest('.prow');
  if(k==='tp'){readP();const i=+row.dataset.i;P_[i]={tp:e.target.value};redraw();F.querySelector(`.prow[data-i="${i}"] [data-k=${e.target.value?'lib':'sa'}]`)?.focus();return}
  if(k==='lib')onLib(row);else if(k==='sa')onSA(row);else if(k==='prod')onProd(row);else if(k==='nome')onNome(row);
  else if(k==='ini'){if(!row.classList.contains('ins'))applyUse(row);setAlvo();calc()}
  if(e.target.name==='parc')sumArea()});
 escutar('click',e=>{
  if(e.target.matches('[data-todas-prod],[data-rever-prod]')){
   const box=e.target.closest('.amb-prod');
   const confirmar=e.target.hasAttribute('data-todas-prod');
   box.dataset.modo=confirmar?'escolha':'rever';
   if(confirmar)box.querySelectorAll('[data-amb]').forEach(cb=>cb.checked=parcSel().includes(cb.value));
   calc();box.open=false;return;
  }
  const ix=e.target.closest('[data-isx]');
  if(ix){const row=ix.closest('.prow'),g=k=>row.querySelector(`[data-k=${k}]`),k=ix.dataset.isx,c=catByName(g('nome').value,g('sid').value);
   if(k==='epoca'||k==='valor'){g('isOk').value='1';carimba(row)}
   else if(k==='rotulo')porIS(row,{dias:null,tipo:'dispensado',txt:'',nota:'confirmado no rótulo'});
   else if(k==='anular'){if(g('isOk').value)g('isOk').value='';else porIS(row,{...SEM_IS,tipo:'desconhecido'})}
   else if(k==='dgav'&&c)porIS(row,lerUsos(usosPorAlvo(c,g('ini').value)));
   calc();return}
  const ud=e.target.closest('[data-usedose]');
  if(ud){const row=ud.closest('.prow'),d=(c=>c&&doseOfU(usosDe(c,row.querySelector('[data-k=ini]').value)[0]||{}))(catByName('',row.querySelector('[data-k=sid]').value));if(d){row.querySelector('[data-k=dose]').value=d.dose;row.querySelector('[data-k=un]').value=d.un}calc();toast('Ficou a dose de referência da DGAV');return}
const rt=e.target.closest('[data-rt]');if(rt){const x=tratAll().find(t=>t.id===rt.dataset.rt);if(x){$('#dlg').close();setTimeout(()=>openTrat(x,'hoje'),40)}return}
  if(e.target.id==='tall'){const cb=[...F.querySelectorAll('input[name=parc]')],t=!cb.every(x=>x.checked);cb.forEach(x=>x.checked=t);sumArea();return}
  const rm=e.target.closest('[data-rm]');if(rm){readP();P_.splice(+rm.dataset.rm,1);redraw()}
  const at=e.target.closest('[data-addtp]');if(at){readP();P_.push({tp:at.dataset.addtp});redraw();const last=F.querySelector('.prow:last-child [data-k=nome]');last.scrollIntoView({block:'center',behavior:'smooth'});last.focus({preventScroll:true})}});
 const redraw=()=>{
  const idx=q=>new Set([...F.querySelectorAll(q)].map(x=>x.closest('.prow').dataset.i)),opened=idx('.arOpen'),parcAb=idx('.amb-prod[open]');
  $('#prows').innerHTML=P_.map(prow).join('');
  F.querySelectorAll('.prow').forEach(r=>{if(opened.has(r.dataset.i))r.querySelector('.arMore').click();const x=r.querySelector('.amb-prod');if(x&&parcAb.has(r.dataset.i))x.open=true});
  const n=$('#pcount');if(n)n.textContent=P_.filter(p=>p.nome).length||P_.length;calc()};
 $('#padd').onclick=()=>{readP();P_.push({});redraw();const ls=F.querySelector('.prow:last-child [data-k=nome]'),last=ls._cb||ls;last.scrollIntoView({block:'center',behavior:'smooth'});last.focus({preventScroll:true})};
 $('#tmet').onclick=()=>{const x=meteoAt(E.data.value,E.hora.value);if(!x){$('#tmetn').textContent='Sem dados para esta data e hora';return}
  E.mt.value=x.t??'';E.mhr.value=x.hr??'';E.mv.value=x.v??'';$('#tmetn').textContent='Valores de '+x.src+' às '+(E.hora.value||'10:00');calc()};
 const close=()=>{$('#dlg').close();render()};$('#fx').onclick=close;$('#fc').onclick=close;
 const montar=(ps,parcs)=>{
  const o={...(copy?{}:rec)};delete o.rev;delete o.faltam;delete o.substancia;delete o.dose;delete o.condicoes;
  Object.assign(o,{data:E.data.value,hora:E.hora.value,estado:E.plan.checked?'Planeado':'Realizado',alvo:E.alvo.value,estadoFen:E.estadoFen.value,just:E.just.value,
   parcelas:parcs,parcela:parcs[0]||'',area:num(E.area.value),calda:num(E.calda.value),caldaTotal:litros(),cap:num(E.cap.value),produtos:ps,
   produto:ps.map(p=>p.nome).join(' + '),is:Math.max(0,...ps.map(p=>+p.is||0))||null,
   operador:E.operador.value.trim(),habil:E.habil.value.trim(),equip:E.equip.value.trim(),notas:E.notas.value.trim()});
  const mt={t:num(E.mt.value),hr:num(E.mhr.value),v:num(E.mv.value)};o.meteo=Object.values(mt).some(v=>v!=null)?mt:null;
  return o};
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;calc();
  // nenhuma parcela marcada num produto: fica por confirmar, com alerta
  for(const p of P_)if(p.parcelas&&!p.parcelas.length){p.porConfirmar=true;if(parcSel().length>1)delete p.parcelas}
  if(original?.produtos?.length===P_.length&&estadoFicha()===inicial){
   const produtos=original.produtos.map((p,i)=>{
    const novo={...p},a=P_[i];
    if(a.parcelas?.length){novo.parcelas=a.parcelas;delete novo.porConfirmar}
    else if(a.porConfirmar){delete novo.parcelas;if(!original.hist)novo.porConfirmar=true}
    return novo;
   });
   if(JSON.stringify(produtos)!==JSON.stringify(original.produtos)){
    $('#dlg').close();await put('tratamentos',carimbar({...original,produtos},{antes:original}));toast('Parcelas dos produtos guardadas');return;
   }
  }
  const novos=[];for(const p of P_.filter(p=>p.tp&&p.nome&&!p.pid)){const ex=[...insLib(),...novos].find(l=>fold(l.nome)===fold(p.nome));if(ex){p.pid=ex.id;continue}
   const cat=p.tp==='adj'?({'Aderente':'Adjuvante — aderente','Penetrante':'Adjuvante — penetrante / óleo','Corretor de pH / água dura':'Adjuvante — corretor de pH / água','Antiespuma':'Antiespuma'})[p.ini]||'Adjuvante — molhante / espalhante':/Bioestim/.test(p.ini||'')?'Bioestimulante':'Adubo foliar';
   const n={id:uid(),nome:p.nome,cat,dose:num(p.dose),un:p.un||''};novos.push(n);p.pid=n.id}
  const ps=P_.filter(p=>p.nome).map(p=>{const o={nome:p.nome};
   if(p.hist)o.hist=p.hist;
   if(p.nota!=null)o.nota=p.nota;
   if(p.parcelas)o.parcelas=p.parcelas;
   if(p.porConfirmar)o.porConfirmar=true;
   if(p.tp){o.tp=p.tp;if(p.comp)o.comp=p.comp}if(p.pid)o.pid=p.pid;if(p.sid)o.sid=p.sid;if(p.ini)o.ini=p.ini;if(p.subst)o.subst=p.subst;if(p.dose!=='')o.dose=num(p.dose)??p.dose;if(p.un)o.un=p.un;if(p.is!=='')o.is=num(p.is);if(!p.tp){for(const k of ['isTipo','isTxt','isNota'])if(p[k])o[k]=p[k];if(p.isOk&&(p.isTipo==='condicionado'||num(p.is)!=null))o.isOk=1;const k=CAT&&catByName(p.nome,p.sid),us=k&&p.ini?usosDe(k,p.ini):[],mesma=rec.id&&rec.produtos.some(q=>q.nome===p.nome&&(q.ini||'')===(p.ini||'')&&(!q.sid||!p.sid||q.sid===p.sid)),feito=original?.estado!=='Planeado'&&mesma;/* num tratamento já feito, o catálogo de hoje não passa por ser o da altura */if(feito||!us.length){if(p.dgav&&mesma)o.dgav=p.dgav}else o.dgav={ed:CAT.meta?.ed||CAT.meta?.atualizado||'',lu:k.lu||'',val:k.val||'',usos:copiaUsos(us)}}const lg=p.tp?null:libOf(p),g=p.tp?'':p.grupo||(mesmaAut(lg,p)&&lg.grupo);if(g)o.grupo=g;return o});
  if(!E.alvo.value&&ps.length){   // sem produto guarda-se na mesma, com alerta: pode ainda não se saber o nome
   const p0=ps.find(isFito);if(p0){const c=catHist(p0.nome,p0.sid);E.alvo.value=p0.ini?ALVOS.find(a=>a!=='Outro'&&alvoMatch(a,p0.ini,c?.func))||'Outro':'Outro'}else E.alvo.value=ps[0].ini||(ps[0].tp==='adj'?'Adjuvante':'Nutrição foliar')}
  const parcs=parcSel();if(novoT||copy)ativar(parcs);
  const o=montar(ps,parcs);
  {const nc={...c,id:'geral'};let ch=false;for(const[k,v]of[['pulvCap',num(E.cap.value)],['caldaDef',byTotal?null:num(E.calda.value)],['operador',E.operador.value.trim()],['habil',E.habil.value.trim()],['equip',E.equip.value.trim()]])if(v!=null&&v!==''&&nc[k]!==v){nc[k]=v;ch=true}if(ch)put('config',nc)}
  {const m=porLer(F,copy?null:rec.porLer);if(m)o.porLer=m;else delete o.porLer}
  $('#dlg').close();await putTodos([...novos.map(n=>['insumos',n]),['tratamentos',carimbar(o,{L:L_,antes:copy?null:original})]]);toast('Tratamento guardado')};
 $('#dlg').showModal();if(rec.area==null)sumArea();autoMet();calc();verMudancas();ligarApagar(F,'tratamentos',rec.id);
 acompanhar('tratamentos',rec.id,(rec.id?'Editar ':'')+'tratamento',()=>{readP();return montar(P_.map(({lin,...p})=>p),parcSel())});
 // o que se retoma a meio já é uma alteração, mesmo que não se toque em mais nada
 const inicial=retomado()?null:estadoFicha();
}
function linhasCaderno(x){
 return x.produtos.filter(p=>abrange(x,p,tf.parcela)).map(p=>{
  const a=ambito(x,p),ids=tf.parcela?[tf.parcela]:a.ids;
  return {p,onde:ids.map(pname).join(', ')+(a.pendente?' (por confirmar)':''),area:areaProduto(x,p,tf.parcela),ate:porApurar(x,p)?'até ':''};
 });
}
function csvTrat(){
 const q=v=>{v=v==null?'':typeof v==='number'?String(v).replace('.',','):String(v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const H=['N.º','Campanha','Data','Hora','Estado','Parcelas','Área (ha)','Inimigo / finalidade','Estado fenológico','Justificação','Tipo','Produto','Substância ativa / composição','Finalidade do produto','Dose','Unidade','Quantidade total','IS (dias)','Fim do IS','Calda (L/ha)','Operador','Habilitação','Equipamento','Temp. (°C)','HR (%)','Vento (km/h)','Notas','Condições do IS','Incumprimentos','Por confirmar','Avisos','Verificado em'];
 const L=[H.join(';')];
 const NU=tratNums(tf.parcela||'');for(const x of tratRows().reverse()){const AL=alertasTrat(x);for(const {p,onde,area,ate} of linhasCaderno(x)){const al=alertasDe(AL,x,p),q_=qtyOf(p,area,+x.calda||0);L.push([NU[x.id],campLbl(campOf(x.data)),x.data,x.hora,x.estado,onde,area,x.alvo,x.estadoFen,x.just,TPN[p.tp||''],p.nome,p.tp?p.comp:p.subst,p.ini,p.dose,p.un,(q_?ate:'')+fq_(q_),isCelula(x,p).t,isCelula(x,p).fim,x.calda,x.operador,x.habil,x.equip||x.condicoes,x.meteo?.t,x.meteo?.hr,x.meteo?.v,x.notas,isCelula(x,p).nota,alertasTxt(al,'inc'),alertasTxt(al,'conf'),alertasTxt(al,'info'),[...new Set(al.map(a=>a.em))].join(' | ')].map(q).join(';'))}}
 return L.join('\n');
}
function cadernoHtml(){
 const c=cfg(),ano=tfCamp()!=null?'campanha '+campLbl(tfCamp()):'',r=tratRows().reverse().filter(x=>x.estado==='Realizado'),NU=tratNums(tf.parcela||'');
 const e=v=>esc(v??'');
 return `<!DOCTYPE html><html lang="pt-PT"><head><meta charset="utf-8"><title>Caderno de campo — tratamentos fitossanitários</title>
 <style>body{font:12px/1.4 Arial,sans-serif;margin:18mm 12mm;color:#111}h1{font-size:18px;margin:0}p{margin:4px 0}table{border-collapse:collapse;width:100%;margin-top:10px}th,td{border:1px solid #888;padding:4px 5px;vertical-align:top;text-align:left}th{background:#eef2e4}@page{size:A4 landscape;margin:12mm}.s{color:#555}</style></head><body>
 <h1>Caderno de campo — tratamentos fitossanitários${ano?' · '+e(ano):''}</h1>
 <p>${e(c.nome||'Exploração')} · Cultura: pereira (pera Rocha) · Emitido em ${fdate(today())}</p>
 <table><thead><tr><th>N.º</th><th>Data / hora</th><th>Parcela(s)</th><th>Área (ha)</th><th>Inimigo / finalidade</th><th>Estado fen.</th><th>Produto comercial</th><th>Substância ativa / composição</th><th>Dose</th><th>Qtd. total</th><th>Calda (L/ha)</th><th>IS (dias) / fim</th><th>Aplicador (n.º hab.)</th><th>Condições</th><th>Alertas</th></tr></thead><tbody>
 ${r.map(x=>{const AL=alertasTrat(x);return linhasCaderno(x).map(({p,onde,area,ate})=>`<tr>
  <td><b>${NU[x.id]}</b></td><td>${fdate(x.data)} ${e(x.hora)}</td><td>${e(onde)}</td><td>${area?fn(area,2):''}</td>
  <td>${e(x.alvo)}${x.just?'<br><span class="s">'+e(x.just)+'</span>':''}</td><td>${e((x.estadoFen||'').split(' (')[0])}</td>
  <td>${e(p.nome)}${p.tp?' <span class="s">('+(p.tp==='adj'?'adjuvante':'adubo')+')</span>':''}</td><td>${e(p.tp?p.comp:p.subst)}</td><td>${e(fdz(p.dose))} ${e(p.un)}</td><td>${qtyOf(p,area,+x.calda||0)?ate:''}${fq_(qtyOf(p,area,+x.calda||0))}</td>
  <td>${x.calda?fn(x.calda,0):''}</td><td>${(c=>e(c.t)+(c.fim?' / '+fdate(c.fim):'')+(c.nota?'<br><span class="s">'+e(c.nota)+'</span>':''))(isCelula(x,p))}</td><td>${e(x.operador)}${x.habil?' ('+e(x.habil)+')':''}</td><td>${x.meteo?[x.meteo.t!=null?fn(x.meteo.t)+' °C':'',x.meteo.hr!=null?fn(x.meteo.hr,0)+' %':'',x.meteo.v!=null?fn(x.meteo.v,0)+' km/h':''].filter(Boolean).join(' · '):''}${x.equip?'<br><span class="s">'+e(x.equip)+'</span>':''}</td><td>${[['inc','Incumprimento'],['conf','Por confirmar'],['info','Aviso']].map(([n,t])=>{const s=alertasDe(AL,x,p).filter(a=>a.n===n);return s.length?`<b>${t}:</b> ${e(s.map(a=>a.t).join('; '))}`:''}).filter(Boolean).join('<br>')}</td></tr>`).join('')}).join('')}
 </tbody></table><p class="s" style="margin-top:14px">Os alertas comparam cada registo com o catálogo da DGAV e com os outros registos. A falta de alertas não certifica a conformidade.</p><p class="s">Total: ${r.length} tratamentos. Abra este ficheiro no navegador e use Imprimir (ou Guardar como PDF).</p></body></html>`;
}
// Uma linha por fitofármaco, com os filtros da página. Adubos e adjuvantes não são fitofármacos: ficam no caderno e no CSV.
function linhasDgav(){
 return tratRows().filter(x=>x.estado==='Realizado').sort((a,b)=>(a.data+(a.hora||'')).localeCompare(b.data+(b.hora||''))).flatMap(x=>linhasCaderno(x).filter(l=>isFito(l.p)).map(({p,area,ate})=>{
  const a=ambito(x,p),ids=(tf.parcela?[tf.parcela]:a.ids).filter(Boolean),lib=libOf(p),sid=p.sid||lib?.sid,c=CAT&&(CAT.by.get(sid)||CAT.old.get(sid)||CAT.fora.get(sid)||(!sid&&catByName(p.nome,''))),q=qtyOf(p,area,num(x.calda)||0),v=lib&&compraDe('produtos:'+lib.id,x.data);
  const total=num(x.caldaTotal)??(num(x.calda)!=null&&num(x.area)?num(x.calda)*num(x.area):null),toda=aOfT(x),calda=area==null?null:toda&&total!=null&&area<toda?total*area/toda:total;
  return {data:x.data,hora:x.hora,onde:ids.map(i=>{const s=S.parcelas.get(i);return pname(i)+(s?.numParcelario?' ('+s.numParcelario+')':'')}).join(', '),fen:x.estadoFen?fenNorm(x.estadoFen):'',alvo:x.alvo&&x.alvo!=='Outro'?x.alvo:p.ini||'',area:area?Math.round(area*1e4)/1e4:null,
   aplicador:x.habil,nome:p.nome,aut:c?.apv||lib?.apv||'',venda:v?.venda,autVenda:v?.aut,quant:q?fq_(q):p.dose!==''&&p.dose!=null&&p.un?fdz(p.dose)+' '+p.un:'',calda:calda==null?null:Math.round(calda*10)/10,duvida:ate?'parcelas do produto por confirmar':''}}))}
async function exportarDgav(){
 const L=linhasDgav();if(!L.length){toast('Não há tratamentos realizados com estes filtros');return}
 const r=livroDgav(L,{nome:cfg().nome||'',hoje:today()}),n=new Map();for(const f of r.falta)for(const k of f.falta)n.set(k,(n.get(k)||0)+1);
 $('#frm').innerHTML=`<h2>Modelo DGAV</h2><p>${r.n} ${r.n===1?'linha':'linhas'}, uma por fitofármaco, nas colunas do modelo Excel da DGAV para tratamento de superfícies.</p>
 ${n.size?`<p><b>${r.falta.length} ${r.falta.length===1?'linha tem dados':'linhas têm dados'} em falta.</b> O ficheiro sai na mesma, com esses espaços em branco e uma segunda folha a dizer o que completar.</p><ul>${[...n].sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<li>${esc(k)}: ${v}</li>`).join('')}</ul>${CAT?'':'<p class="note">O catálogo da DGAV ainda não carregou: sem ele faltam números de autorização.</p>'}`:'<p>As colunas estão todas preenchidas. Isto não certifica que os tratamentos cumprem as regras: veja os alertas de cada um.</p>'}
 <div class="row qbt"><button type="button" class="btn" id="fc">Fechar</button><button class="btn p" id="fs">Exportar Excel</button></div>`;
 $('#fc').onclick=()=>$('#dlg').close();
 $('#frm').onsubmit=e=>{e.preventDefault();$('#dlg').close();saveFile('tratamentos-DGAV-'+today()+'.xlsx',r.bytes,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')};
 $('#dlg').showModal()}
/* ---------- Fertirrega ---------- */
const FUN=['kg/ha','L/ha','kg (total)','L (total)'];
const NUT=[['n','N'],['p','P₂O₅'],['k','K₂O'],['ca','CaO'],['mg','MgO']];
const aduLib=()=>insLib().filter(l=>!insAdj(l.cat));
const insOf=a=>(a.pid&&S.insumos.get(a.pid))||insLib().find(l=>fold(l.nome)===fold(a.nome))||null;
// kg (ou L) de produto por ha
// Quantidade de produto por hectare ({g:'massa'|'volume',v:kg ou L}); sem 1 L = 1 kg: a conversão é do nutriente.
const kgHa=(q,un,area)=>porHectare(q,un,area);
function nutAdd(acc,l,qh){if(!l||qh==null)return acc;for(const[k]of NUT){if(!num(l[k]))continue;const r=nutriente(qh,l,k);if(r.v!=null)acc[k]=(acc[k]||0)+r.v}return acc}
const FN=x=>({...x,parcelas:Array.isArray(x.parcelas)?x.parcelas:(x.parcela?[x.parcela]:[]),adubos:Array.isArray(x.adubos)?x.adubos:[],estado:x.estado==='Planeado'?'Planeado':'Realizado'});
function unidadesAdubacao(x){
 const pares=NUT.map(([k])=>[k,uniAdu(x,k)]);
 return Object.fromEntries(pares.filter(([,v])=>v!=null));
}
// Projeção só de leitura. As aplicações antigas mantêm-se em Adubações.
// O stock e o balanço continuam a ler cada coleção original uma única vez.
function fertConsulta(){
 const linhas=all('adubacoes').filter(x=>x.tipo==='Fertirrega').map(x=>{
  const l=insOf({nome:x.adubo});
  const un=/^(m?L)/i.test(x.un||l?.un||'')?'L/ha':'kg/ha';
  return {origemAdubacao:x,data:x.data,estado:'Realizado',notas:x.notas,
   parcelas:[x.parcela],area:aReal(S.parcelas.get(x.parcela)),
   adubos:[{nome:x.adubo,q:x.qtd,un}]};
 });
 return [...all('fertirrega').map(FN),...linhas];
}
function fertNut(x){if(x.origemAdubacao)return unidadesAdubacao(x.origemAdubacao);x=FN(x);const a={};for(const d of x.adubos)nutAdd(a,insOf(d),kgHa(d.q,d.un,+x.area||0));return a}
function fertTot(d,area){const q=num(d.q);if(q==null)return null;const u=String(d.un||'').startsWith('kg')?'kg':'L';if(/total/.test(d.un))return{v:q,u};return area?{v:q*area,u}:null}
const precoF=(x,l,u)=>precoEm('insumos:'+l.id,l,x.estado==='Planeado'?null:x.data||'',u);
function fertCusto(x){x=FN(x);let c=0,est=0,ok=false;for(const d of x.adubos){const l=insOf(d),t=fertTot(d,+x.area||0),p=l&&t&&precoF(x,l,t.u);if(p){c+=t.v*p.v;if(p.est)est+=t.v*p.v;ok=true}}return ok?{v:c,est}:null}
const fertCost=x=>fertCusto(x)?.v??null;
const parseNPK=t=>{const m=String(t||'').match(/(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)/);return m?{n:num(m[1]),p:num(m[2]),k:num(m[3])}:null};
const nutTxt=(a,d=1)=>NUT.filter(([k])=>a[k]!=null).map(([k,l])=>`${l} <b>${fn(a[k],d)}</b>`).join(' · ');
// unidades por parcela num ano: fertirrega + adubações + adubos foliares dos tratamentos
function nutParc(ano){const out={};const add=(pid,src,a)=>{const o=(out[pid]=out[pid]||{fr:{},ad:{},fo:{}});for(const k in a)o[src][k]=(o[src][k]||0)+a[k]};
 for(const x of all('fertirrega').map(FN))if(x.estado==='Realizado'&&year(x.data)===ano){const a=fertNut(x);for(const p of x.parcelas)add(p,'fr',a)}
 for(const x of all('adubacoes'))if(year(x.data)===ano&&x.parcela)add(x.parcela,x.tipo==='Fertirrega'?'fr':'ad',unidadesAdubacao(x));
 for(const x of tratAll())if(x.estado==='Realizado'&&year(x.data)===ano){
  for(const p of x.produtos.filter(p=>p.tp==='adubo')){const a={};const l=insOf(p);let kh=null;if(/\/ha$/.test(p.un||''))kh=kgHa(p.dose,p.un,0);else{const q=qtyOf(p,1,+x.calda||0);if(q)kh={g:q.u==='L'?'volume':'massa',v:q.v}}nutAdd(a,l,kh);if(!porApurar(x,p))for(const id of ambito(x,p).ids)add(id,'fo',a)}}
 return out}
function fertRows(todas=fertConsulta()){let r=todas;
 if(tf.q){const q=tf.q.toLowerCase();r=r.filter(x=>[x.notas,...x.adubos.map(a=>a.nome),...x.parcelas.map(pname)].join(' ').toLowerCase().includes(q))}
 if(tf.parcela)r=r.filter(x=>x.parcelas.includes(tf.parcela));if(tf.ano)r=r.filter(x=>year(x.data)===tf.ano);
 return r.sort((a,b)=>(a.data<b.data?1:-1)*(tf.dir<0?1:-1))}
function vFert(){
 setCurMod(MOD.fertirrega);
 const T=fertConsulta(),r=fertRows(T),hoje=today().slice(0,4);
 const anos=[...new Set([...T.map(x=>year(x.data)),hoje])].filter(Boolean).sort().reverse();
 const ano=tf.ano||r.map(x=>year(x.data)).filter(Boolean).sort().pop()||hoje;
 const feitos=r.filter(x=>x.estado==='Realizado'),plan=r.filter(x=>x.estado==='Planeado');
 const agua=sum(feitos.map(x=>x.agua)),custos=feitos.map(fertCusto).filter(v=>v!=null),est=sum(custos.map(c=>c.est));
 const np=nutParc(ano),ps=all('parcelas').sort((a,b)=>String(a.nome).localeCompare(String(b.nome),'pt'));
 const kp=[['Registos realizados'+(tf.ano?' · '+ano:''),feitos.length],['Planeados',plan.length],['Água registada',agua?fn(agua,0)+' m³':'–'],[custos.length&&custos.length<feitos.length?'Custo parcial':'Custo em adubos',custos.length?fn(sum(custos.map(c=>c.v)),2)+' €'+(est>.005?' · '+fn(est,2)+' € estimado':''):'–']];
 const importadas=r.filter(x=>x.origemAdubacao).length;
 const tot=o=>{const t={};for(const s of['fr','ad','fo'])for(const k in (o?.[s]||{}))t[k]=(t[k]||0)+o[s][k];return t};
 return `<div class="top"><div><h1>Fertirrega</h1><p>Adubos no sistema de rega: quantidades, unidades fertilizantes por hectare e custo</p></div>
 </div>
 <button class="btn p bignew" data-new="fertirrega">+ Nova fertirrega</button>
 <div class="row" style="margin-bottom:16px"><a class="btn sm" href="#insumos">Adubos (${aduLib().length})</a></div>
 <div class="grid k4" style="margin-bottom:16px">${kp.map(([l,v])=>`<div class="card kpi"><div class="l">${l}</div><div class="v">${esc(v)}</div></div>`).join('')}</div>
 <div class="card">
  <div class="row" style="margin-bottom:10px"><input id="fq" type="search" placeholder="Pesquisar adubo, parcela…" value="${esc(tf.q)}" style="flex:2 1 200px">
  <select id="fp" style="flex:1 1 150px"><option value="">Parcela: todas</option>${ps.map(p=>`<option value="${esc(p.id)}" ${p.id===tf.parcela?'selected':''}>${esc(p.nome)}</option>`).join('')}</select>
  <select id="fa" style="flex:1 1 110px"><option value="">Ano: todos</option>${anos.map(a=>`<option ${a===tf.ano?'selected':''}>${a}</option>`).join('')}</select></div>
  ${importadas?`<p class="note">${importadas} ${importadas===1?'linha de fertirrega registada':'linhas de fertirrega registadas'} em <a href="#adubacoes">Adubações</a>. Cada linha representa um produto numa parcela. A edição faz-se na origem.</p>`:''}
  ${r.length?`<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Parcelas</th><th>Adubos</th><th>Por hectare</th><th>Água</th><th></th></tr></thead><tbody>${r.map(x=>`<tr>
   <td>${fdate(x.data)}${x.estado==='Planeado'?' <span class="tag t1">Planeada</span>':''}</td>
   <td>${esc(x.parcelas.map(pname).join(', '))}${x.area?'<br><span class="note" style="margin:0">'+fn(x.area,2)+' ha</span>':''}</td>
   <td>${x.adubos.map(a=>`<b>${esc(a.nome)}</b> ${esc(fdz(a.q))} ${esc(a.un||'')}`).join('<br>')}</td>
   <td>${nutTxt(fertNut(x))||'–'}</td><td>${x.agua?fn(x.agua,1)+' m³'+(x.aguaDeb?' <span class="note" style="margin:0">calculado</span>':''):''}${x.horas?'<br><span class="note" style="margin:0">'+fn(x.horas,1)+' h</span>':''}</td>
   <td>${x.origemAdubacao?'<a href="#adubacoes" class="btn sm">Adubações</a>':`<button class="btn sm" data-edit="${esc(x.id)}">Editar</button> <button class="btn sm" data-copy="${esc(x.id)}">Repetir</button> <button class="btn sm x" data-del="${esc(x.id)}">Apagar</button>`}</td></tr>`).join('')}</tbody></table></div>`
  :`<div class="empty"><h3>${T.length?'Nenhum resultado com estes filtros':'Ainda não há fertirregas'}</h3><p>${T.length?'Altere a pesquisa ou os filtros.':'Clique em «+ Nova fertirrega». Os adubos que escrever ficam guardados para as próximas vezes.'}</p></div>`}</div>
 <div class="card" style="margin-bottom:16px"><h2>Unidades fertilizantes por parcela em ${ano} (kg/ha)</h2><div class="note">${mais('Fertirrega, adubações e adubos foliares. A composição em falta pode tornar o balanço parcial.','O quadro usa os registos do ano indicado, mesmo ao pesquisar a lista.')}</div>
  ${ps.length?`<div class="scroll"><table class="stack" style="margin-top:8px"><thead><tr><th>Parcela</th>${NUT.map(([,l])=>`<th>${l}</th>`).join('')}<th>Origem</th></tr></thead><tbody>${ps.filter(p=>(!tf.parcela||tf.parcela===p.id)&&np[p.id]).map(p=>{const o=np[p.id],t=tot(o);return `<tr><td>${esc(p.nome)}</td>${NUT.map(([k])=>`<td>${t[k]!=null?fn(t[k],1):'–'}</td>`).join('')}<td class="note" style="margin:0">${o?[['fr','fertirrega'],['ad','adubações'],['fo','foliar']].filter(([s])=>Object.keys(o[s]).length).map(([,l])=>l).join(' + ')||'–':'–'}</td></tr>`}).join('')}</tbody></table></div>`:'<p class="note">Registe as parcelas.</p>'}</div>
 <details class="expo"><summary>Exportar</summary><div class="row"><button class="btn sm" id="bCsv">Tabela para Excel (CSV)</button></div></details>`;
}
function csvFert(){const q=v=>{v=v==null?'':typeof v==='number'?String(v).replace('.',','):String(v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const L=[['Data','Estado','Parcelas','Área (ha)','Adubo','Quantidade','Unidade','Total','N (kg/ha)','P₂O₅ (kg/ha)','K₂O (kg/ha)','CaO (kg/ha)','MgO (kg/ha)','Água (m³)','Duração (h)','pH','CE (mS/cm)','Notas','Alertas'].join(';')];
 for(const x of fertRows())for(const d of (x.adubos.length?x.adubos:[{}])){const xa=aOfT(x)||0,l=insOf(d),a=x.origemAdubacao?fertNut(x):nutAdd({},l,kgHa(d.q,d.un,xa)),t=fertTot(d,xa);
  L.push([x.data,x.estado,x.parcelas.map(pname).join(', '),xa||'',d.nome,d.q,d.un,t?fn(t.v,2)+' '+t.u:'',...NUT.map(([k])=>a[k]!=null?+a[k].toFixed(2):''),x.agua,x.horas,x.ph,x.ce,x.notas,alertasTxt(alertas('fertirrega',x))].map(q).join(';'))}
 return L.join('\n')}
function afterFert(){$('#bCsv').onclick=()=>saveFile('fertirrega-'+today()+'.csv','﻿'+csvFert(),'text/csv')}
// `rega`: a rega já guardada que passa a fertirrega; sai ao guardar, para a água não contar duas vezes
function openFert(rec={},copy=false,rega=null){
 let usouA=false;if(!rec.id&&!rec.adubos){rega=null;rec={estado:'Realizado',parcelas:ativas(),adubos:[{}]};usouA=rec.parcelas.length>0}else rec=FN(rec);
 if(copy){rec={...rec,adubos:rec.adubos.map(a=>({...a}))};delete rec.id;rec.data=today();rec.estado='Realizado'}
 let A=rec.adubos.length?rec.adubos.map(a=>({...a})):[{}];const parc=all('parcelas'),c=cfg();
 const opts=cur=>{const L=aduLib();return `<option value="">— escolher adubo (${L.length}) —</option>`+L.map(l=>`<option value="${esc(l.id)}" ${l.id===cur?'selected':''}>${esc(l.nome)}${l.comp?' — '+esc(l.comp):(l.n!=null||l.k!=null?` — ${fn(l.n||0)}-${fn(l.p||0)}-${fn(l.k||0)}`:'')}</option>`).join('')+`<option value="__novo" ${cur==='__novo'?'selected':''}>+ Novo adubo (escrever o nome)</option>`};
 const info=(a)=>{const l=insOf(a);if(!a.nome&&!a.pid)return '';const area=num($('#frm [name=area]')?.value)||+rec.area||0;
  if(!l)return `<span class="note">Adubo novo: fica guardado na base de dados ao gravar.${a.npk&&parseNPK(a.npk)?'':' Indique o N-P-K para calcular as unidades.'}</span>`;
  const n=nutAdd({},l,kgHa(a.q,a.un,area)),t=fertTot(a,area);return `<span class="note">${esc(l.cat||'')}${l.comp?' · '+esc(l.comp):''}${t?' · total <b>'+fn(t.v,t.v<10?2:1)+' '+t.u+'</b>':''}${nutTxt(n)?' · por ha: '+nutTxt(n):''}${!NUT.some(([k])=>num(l[k])!=null)?' · <a href="#insumos">sem composição na base de dados</a>':!baseTeor(l)?' · <a href="#insumos">confirme na ficha se o teor é m/m ou m/v</a>':''}</span>`};
 const row=(a,i)=>{const l=insOf(a),cur=l?.id||(a.nome?'__novo':'');return `<div class="prow fr" data-i="${i}">
  <label class="pl2"><span class="lt">Adubo</span><select data-k="pid">${opts(cur)}</select>
   <span class="du" ${cur==='__novo'?'':'hidden'} style="margin-top:6px"><input data-k="nome" placeholder="Nome comercial" value="${esc(l?'':a.nome||'')}"><input data-k="npk" placeholder="N-P-K ex.: 15-5-30" value="${esc(a.npk||'')}" style="flex:0 1 150px"></span></label>
  <label>Quantidade<span class="du"><input data-k="q" inputmode="decimal" value="${esc(a.q!=null&&a.q!==''?vir(a.q):a.qTxt||'')}"><select data-k="un">${FUN.map(u=>`<option value="${u}" ${u===(a.un||c.fertUn||'kg/ha')?'selected':''}>${unTxt(u)}</option>`).join('')}</select></span></label>
  <button type="button" class="btn sm x rmx" data-rm="${i}" aria-label="Remover adubo ${i+1}" ${A.length<2?'disabled':''}>✕</button>
  <div class="pinfo" data-info="${i}">${info(a)}</div></div>`};
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>${rec.id?'Editar':'Nova'} fertirrega</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <div class="tq"><label>Quando?<input type="date" name="data" value="${esc(rec.data||today())}" required></label>
  <label class="chip" style="align-self:end"><input type="checkbox" name="plan" ${rec.estado==='Planeado'?'checked':''}>Ainda por fazer (planeada)</label></div>
 <div class="tq1"><div class="tl">Onde? <span class="note" id="tarea" style="margin:0"></span></div>${parc.length?`<div class="chips">${parc.map(p=>`<label class="chip"><input type="checkbox" name="parc" value="${esc(p.id)}" ${rec.parcelas.includes(p.id)?'checked':''}>${esc(p.nome)}</label>`).join('')}${parc.length>1?'<button type="button" class="chip qall" id="tall">Todas</button>':''}</div>`:'<p class="note">Registe primeiro as parcelas.</p>'}</div>
 ${usouA?notaAtivas():''}<div class="tq1"><div class="tl">Que adubos?</div><div id="prows">${A.map(row).join('')}</div>
  <div class="row" style="margin-top:10px"><button type="button" class="btn sm" id="padd">+ Adubo</button></div></div>
 <div class="calc" id="tcalc"></div>
 <details class="tmore"><summary>Mais detalhes <span class="note" style="margin:0">— área, água, duração, pH, CE, notas</span></summary>
 <div class="fg"><label>Área (ha)<input name="area" inputmode="decimal" value="${esc(rec.area??'')}"></label>
  <label>Água (m³)<input name="agua" inputmode="decimal" value="${esc(vir(rec.agua??null))}"></label>
  <label>Duração (h)<input name="horas" inputmode="decimal" value="${esc(vir(rec.horas??null))}"></label><p class="note" id="fAgua" aria-live="polite" style="grid-column:1/-1;margin:0"></p>
  <label>pH da solução<input name="ph" inputmode="decimal" value="${esc(rec.ph??'')}"></label>
  <label>CE (mS/cm)<input name="ce" inputmode="decimal" value="${esc(rec.ce??'')}"></label></div>
  <label class="w" style="display:block">Notas<textarea name="notas">${esc(rec.notas||'')}</textarea></label></details>
 ${rec.id&&!copy?'<div class="row apagaF"><button type="button" class="btn sm x" data-apaga>Apagar este registo</button></div>':''}
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs" value="ok">Guardar</button></div>`;
 const F=$('#frm'),E=F.elements,escutar=eventosFicha(F);ativasNoTopo();setTimeout(()=>E.data?.addEventListener('change',()=>calc()),0);
 // água pela duração e pelo débito das parcelas: só quando não foi escrita, e fica dito que é uma conta
 const aguaDe=()=>{const h=num(E.horas.value),T=parcSel().map(i=>contaRega(h,num(S.parcelas.get(i)?.debito),aReal(S.parcelas.get(i))||0)?.m3);return h>0&&T.length&&T.every(x=>x!=null)?Math.round(sum(T)*100)/100:null};
 // num registo antigo sem água não se inventa: só nos novos, ou onde já era uma conta
 const aguaQ=()=>{const a=num(E.agua.value),era=!!rec.aguaDeb&&a===num(rec.agua),d=a==null&&(!rec.id||rec.aguaDeb)||era?aguaDe():null;return d!=null?{v:d,c:1}:{v:a}};
 const verAgua=()=>{const el=$('#fAgua'),q=aguaQ();if(el)el.textContent=q.c?`Água: cerca de ${fn(q.v,1)} m³, pela duração e pelo débito das parcelas (calculado)`:''};
 const readA=()=>{A=[...F.querySelectorAll('.prow')].map(r=>{const o={};r.querySelectorAll('[data-k]').forEach(e=>o[e.dataset.k]=e.value.trim());const l=S.insumos.get(o.pid);if(l)o.nome=l.nome;else if(o.pid==='__novo')o.pid='';return o})};
 const parcSel=()=>[...F.querySelectorAll('input[name=parc]:checked')].map(e=>e.value);
 const calc=()=>{verAgua();readA();const area=num(E.area.value)||0;$('#tarea').textContent=area?fn(area,2)+' ha':'';
  A.forEach((a,i)=>{const el=F.querySelector(`[data-info="${i}"]`);if(el)el.innerHTML=info(a)});
  const tot={};let custo=0,hc=false;for(const a of A){let l=insOf(a);if(!l&&a.npk){const v=parseNPK(a.npk);if(v)l=v}nutAdd(tot,l,kgHa(a.q,a.un,area));const L=insOf(a),t=fertTot(a,area);const pr=L&&t?precoF({estado:F.querySelector('[name=estado]:checked')?.value||E.estado?.value||rec.estado,data:E.data?.value||rec.data},L,t.u):null;if(pr){custo+=t.v*pr.v;hc=true}}
  $('#tcalc').innerHTML=`<div class="tsum">${nutTxt(tot)?`<span>Por hectare: ${nutTxt(tot)}</span>`:`<span class="note" style="margin:0">${area?'Escolha os adubos e as quantidades':'Escolha as parcelas'}</span>`}${hc?`<span>Custo <b>${fn(custo,0)} €</b></span>`:''}</div>`};
 // a área sai das parcelas escolhidas. Sem nenhuma, ou faltando a área de uma, deixa de haver conta; a que se escreveu à mão fica
 let areaA=rec.area!=null&&Math.abs(num(rec.area)-sum(rec.parcelas.map(id=>aReal(S.parcelas.get(id)))))<.001?vir(num(rec.area)):'';
 const sumArea=()=>{if(E.area.value&&E.area.value!==areaA){calc();return}const a=parcSel().map(id=>num(aReal(S.parcelas.get(id)))||0),v=a.length&&a.every(x=>x>0)?vir(+sum(a).toFixed(4)):'';E.area.value=areaA=v;calc()};
 const redraw=()=>{$('#prows').innerHTML=A.map(row).join('');calc()};
 escutar('input',e=>{if(e.target.name==='parc')sumArea();else calc()});
 escutar('change',e=>{if(e.target.name==='data')E.plan.checked=E.data.value>today();
  if(e.target.dataset.k==='pid'){const r=e.target.closest('.prow'),v=e.target.value,l=S.insumos.get(v);const box=r.querySelector('[data-k=nome]').parentElement;box.hidden=v!=='__novo';
   if(l&&l.dose!=null&&l.dose!==''&&FUN.includes(l.un)){r.querySelector('[data-k=q]').value=l.dose;r.querySelector('[data-k=un]').value=l.un}
   if(v==='__novo')r.querySelector('[data-k=nome]').focus();else r.querySelector('[data-k=q]').focus();calc()}});
 escutar('click',e=>{const rt=e.target.closest('[data-rt]');if(rt){const x=tratAll().find(t=>t.id===rt.dataset.rt);if(x){$('#dlg').close();setTimeout(()=>openTrat(x,'hoje'),40)}return}
  if(e.target.id==='tall'){const cb=[...F.querySelectorAll('input[name=parc]')],t=!cb.every(x=>x.checked);cb.forEach(x=>x.checked=t);sumArea();return}
  const rm=e.target.closest('[data-rm]');if(rm){readA();A.splice(+rm.dataset.rm,1);redraw()}});
 $('#padd').onclick=()=>{readA();A.push({});redraw();F.querySelector('.prow:last-child [data-k=pid]').focus()};
 const close=()=>{$('#dlg').close();render()};$('#fx').onclick=close;$('#fc').onclick=close;
 const montar=ad=>{const parcs=parcSel(),o={...(copy?{}:rec)};
  Object.assign(o,{data:E.data.value,estado:E.plan.checked?'Planeado':'Realizado',parcelas:parcs,parcela:parcs[0]||'',area:num(E.area.value),adubos:ad,
   adubo:ad.map(a=>a.nome).join(' + '),agua:aguaQ().v,horas:num(E.horas.value),ph:num(E.ph.value),ce:num(E.ce.value),notas:E.notas.value.trim()});
  if(aguaQ().c)o.aguaDeb=1;else delete o.aguaDeb;
  {const m=porLer(F,copy?null:rec.porLer);if(m)o.porLer=m;else delete o.porLer}
  return o};
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;readA();const novos=[];
  for(const a of A.filter(a=>!a.pid&&a.nome)){const ex=[...insLib(),...novos].find(l=>fold(l.nome)===fold(a.nome));if(ex){a.pid=ex.id;continue}
   const v=parseNPK(a.npk)||{},n={id:uid(),nome:a.nome,cat:'Adubo de fertirrega',...(a.npk?{comp:a.npk}:{}),...v,un:FUN.slice(0,2).includes(a.un)?a.un:''};novos.push(n);a.pid=n.id}
  const ad=A.filter(a=>a.nome).map(a=>({pid:a.pid,nome:a.nome,q:num(a.q),...(a.q&&num(a.q)==null?{qTxt:a.q}:{}),un:a.un})),o=montar(ad);o.id=o.id||uid();if(!rec.id)ativar(o.parcelas);
  for(const n of novos)S.insumos.set(n.id,n);const nu=fertNut(o);for(const[k]of NUT)o[k]=nu[k]!=null?+nu[k].toFixed(2):null;
  const u=ad[0]?.un;if(u&&u!==c.fertUn)put('config',{...c,id:'geral',fertUn:u});
  $('#dlg').close();await putTodos([...novos.map(n=>['insumos',n]),['fertirrega',o],...(rega&&S.regas.has(rega.id)?[['regas',rega,true]]:[])]);rega?toast('A rega passou a fertirrega','Anular',()=>putTodos([['regas',rega],['fertirrega',{...o,id:o.id},true]])):toast('Fertirrega guardada')};
 $('#dlg').showModal();if(rec.area==null)sumArea();calc();ligarApagar(F,'fertirrega',rec.id);
 acompanhar('fertirrega',rec.id,(rec.id?'Editar ':'')+'fertirrega',()=>{readA();return montar(A.map(a=>({...a})))});
}
function afterTrat(){
 $('#trMais')&&($('#trMais').onclick=()=>{LIM.n+=10;render()});
 $('#fe')&&($('#fe').onchange=e=>{tf.estado=e.target.value;render()});
 $('#fcamp')&&($('#fcamp').onchange=e=>{tf.camp=e.target.value;render()});
 $('#bCsv').onclick=()=>saveFile('tratamentos-'+today()+'.csv','﻿'+csvTrat(),'text/csv');
 $('#bDgav').onclick=exportarDgav;
 $('#bCad').onclick=()=>saveFile('caderno-tratamentos-'+(tfCamp()!=null?campLbl(tfCamp()).replace('/','-'):today())+'.html',cadernoHtml(),'text/html');
 $('#tAlvo')&&($('#tAlvo').onclick=openAlvos);
}

/* ---------- Catálogo DGAV (SIFITO) ---------- */
const porNomeCom=L=>{const m=new Map();for(const x of L){const k=nk(x.nome);m.has(k)?m.get(k).push(x):m.set(k,[x])}return m};
let CAT=null,catSub=null,catFalta=false;const CF={q:'',i:'',f:'',bio:false,n:60};
function loadCat(){
 if(catSub||!DB)return;
 try{catSub=DB.collection('sifito').onSnapshot(s=>{const L=[];let meta=null;
  // blocos `p`: produtos autorizados em pereira, com os usos. blocos `x`: índice de todos os
  // produtos autorizados no país, sem usos — só para identificar nomes (orçamentos, faturas).
  // O índice NÃO entra em `list`, para não aparecer como opção de tratamento.
  // só conta uma edição inteira: com blocos a chegar um a um, ou por metade, fica a que já estava aberta
  const D=new Map(s.docs.map(d=>[d.id,d.data()]));if(!D.size)return;
  catFalta=!catalogoInteiro([...D].map(([id,dados])=>({colecao:'sifito',id,dados})));
  if(catFalta){if(!CAT&&route()==='catalogo')renderCalmo();return}
  // e só os blocos dessa edição: um que tenha sobrado de outra traria produtos já retirados
  const IX=[];meta=D.get('_meta');
  for(const id of meta.blocos||[...D.keys()]){const o=D.get(id);(o.p||[]).forEach(x=>L.push(x));(o.x||[]).forEach(x=>IX.push(x))}
  // retirados: a última ficha conhecida, só para ler os tratamentos antigos. Nunca entram nas escolhas nem na pesquisa.
  // as edições anteriores a 2027 traziam também os usos de nespereira e de nashi: saem na leitura, sem mexer no que está gravado
  const lidos=L.map(soPereira),antigos=(D.get('_retirados')?.r||[]).map(soPereira),fora=[...lidos,...antigos].filter(c=>!c.usos.length&&c.oc),R=antigos.filter(c=>!fora.includes(c));
  L.splice(0,L.length,...lidos.filter(c=>!fora.includes(c)));{const ja=new Set(IX.map(x=>x.id));for(const {usos,oc,...c} of fora)if(!ja.has(c.id))IX.push(c)}
  L.sort((a,b)=>a.nome.localeCompare(b.nome,'pt'));
  CAT={list:L,idx:IX,meta,by:new Map(L.map(x=>[x.id,x])),nomes:porNomeCom(L),
   idxBy:new Map(IX.map(x=>[x.id,x])),old:new Map(R.map(x=>[x.id,x])),oldNomes:porNomeCom(R),fora:new Map(fora.map(x=>[x.id,x])),foraNomes:porNomeCom(fora)};
  window.dispatchEvent(new Event('approcha-catalogo'));
  if(document.querySelector('dialog[open]')){const f=document.getElementById('prows');if(f&&window._tcat)window._tcat()}else if(['catalogo','tratamentos','produtos','painel','caderno'].includes(route()))renderCalmo()},()=>{catSub=null})}catch(e){catSub=null}
}
const nrm=s=>String(s||'').replace(/\(.*?\)/g,'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').split(/[^a-z0-9]+/).filter(Boolean);
function alvoMatch(alvo,ini,func){
 if(!alvo||alvo==='Outro')return true;
 if(alvo==='Herbicida')return /infestant/i.test(ini);
 if(alvo==='Monda química')return /monda|desbast|frutific/i.test(ini);
 if(alvo==='Regulador de crescimento')return /reg/i.test(func||'')||/crescim|ladr|vingament|frutific/i.test(ini);
 if(alvo.startsWith('Cancro'))return /cancro|nectria/i.test(ini);
 if(alvo.startsWith('Lepid'))return /lagarta|lepid|traca|tortric|pandemis|capua|eulia|zeuzera/i.test(nrm(ini).join(' '));
 const a=nrm(alvo),b=nrm(ini);if(!a.length||!b.length)return false;
 return a[0].slice(0,5)===b[0].slice(0,5)&&(a.length<2||b.length<2||a[1].slice(0,4)===b[1].slice(0,4));
}
const catOf=p=>CAT?catByName(p.nome||libOf(p)?.nome,sidDe(p)):null;
// usos autorizados em pereira para um inimigo; se só os houver noutra cultura, não há nenhum
const usosDe=(c,ini)=>c.usos.filter(u=>serve(u)&&(!ini||u.i===ini));
// o mesmo, mas reconhecendo os nomes que a app usa («Bichado (Cydia pomonella)» é «Bichado-da-fruta» na DGAV). Serve para o IS
// e para avisar, nunca para preencher doses. Um nome que não seja da app nem da DGAV não se adivinha: não devolve nada.
const usosPorAlvo=(c,ini)=>{const L=usosDe(c,ini);if(L.length||!ini)return L;
 const k=s=>nrm(s).join(' '),T=usosDe(c,''),E=T.filter(u=>k(u.i)===k(ini));if(E.length)return E;
 const a=ALVOS.find(a=>a!=='Outro'&&k(a)===k(ini));return a?T.filter(u=>alvoMatch(a,u.i,c.func)):[]};
// dose de referência só quando se sabe qual é o uso
const doseDe=(us,ini)=>us.length&&(us[0].i===ini||us.length===1)?doseOfU(us[0]):null;
const nums=s=>(String(s||'').match(/\d+(?:[.,]\d+)?/g)||[]).map(v=>+v.replace(',','.'));
const isOfU=u=>lerUsos([u]).dias;   // só os dias; o resto do que a DGAV diz está em lerUsos()
const nOfU=u=>{const v=String(u.n||'').split('/')[0];const n=nums(v);return n.length?n[0]:null};
const intOfU=u=>{const t=String(u.n||'').split('/')[1]||'';const m=t.match(/^\s*(\d+)?\s*-?\s*(\d+)?\s*$/);if(!m)return '';const[a,b]=[m[1],m[2]];return a&&b?a+' a '+b+' dias':a?'mín. '+a+' dias':b?'máx. '+b+' dias':''};
const nTxt=n=>n==null?'':n===1?'1 aplicação por campanha':n+' aplicações por campanha';
const maxIni=(c,i)=>{const v=c.usos.filter(u=>u.i===i).map(nOfU).filter(x=>x!=null);return v.length?Math.min(...v):null};
/* ordem de cada produto em cada tratamento, dentro da campanha (fitofármacos) */
function prodOrd(parcela=''){
 const campanhas=new Map(),out=Object.create(null);
 for(const x of tratAll().sort(cronologia)){
  const c=campOf(x.data);
  if(!campanhas.has(c))campanhas.set(c,[]);
  campanhas.get(c).push(x);
 }
 const ids=all('parcelas').map(p=>p.id);
 for(const rows of campanhas.values()){
  for(const [k,v] of aplicacoes(rows,prodKey,parcela,ids).ordem)out[k]=v;
 }
 return out;
}
function doseOfU(u){
 for(const s of [u.conc,u.dose]){if(!s)continue;const m=String(s).match(/(mL|L|g|kg)\s*\/\s*(hL|ha)/i);const n=nums(s);if(m&&n.length){const un=(m[1].toLowerCase()==='ml'?'mL':m[1].toLowerCase()==='l'?'L':m[1].toLowerCase())+'/'+m[2].replace(/^h(l)$/i,'hL').replace(/^ha$/i,'ha');return{dose:Math.max(...n),un}}}
 return null;
}
const usoTxt=u=>[u.dose&&'dose '+u.dose,u.conc&&'conc. '+u.conc,u.n&&u.n!=='- / -'&&'máx. '+u.n.replace(' / ',' aplic. (intervalo ')+(u.n.includes('/')&&!/\/\s*-\s*$/.test(u.n)?' dias)':')'),'IS '+isTexto(lerUsos([u]))].filter(Boolean).join(' · ').replace(' (intervalo -)','');
function libFromCat(c,alvo){
 const us=c.usos.filter(u=>!alvo||alvoMatch(alvo,u.i,c.func));const U=us.length?us:c.usos;
 const iu=lerUsos(U),nv=U.map(nOfU).filter(v=>v!=null),d=U.map(doseOfU).find(Boolean);
 const tipo=/herbic/i.test(c.func)?'Herbicida':/bacteric/i.test(c.func)?'Bactericida':/fungic/i.test(c.func)?'Fungicida':/acaric/i.test(c.func)&&!/insetic/i.test(c.func)?'Acaricida':/insetic/i.test(c.func)?'Inseticida':/reg/i.test(c.func)?'Regulador de crescimento':'Outro';
 return{nome:c.nome,subst:c.subst+(c.teor?' ('+c.teor+')':''),apv:c.apv,tipo,grupo:c.grupo||'',sid:c.id,dose:d?.dose??null,un:d?.un||'',is:iu.dias,...(iu.tipo!=='dias'?{isTipo:iu.tipo,isTxt:iu.txt,isNota:iu.nota}:{}),maxap:nv.length?Math.min(...nv):null,
  alvos:[...new Set(c.usos.map(u=>u.i))].join(', ').slice(0,400),notas:'Importado do catálogo DGAV (SIFITO) em '+fdate(today())+'. Dose máxima autorizada'+(alvo?' para '+alvo.split(' (')[0]:'')+'; confirme no rótulo.'};
}
function vCat(rever=()=>''){
 loadCat();
 const head=`<div class="top"><div><h1>Catálogo DGAV · pereira</h1><p>Produtos fitofarmacêuticos com usos autorizados em pereira, segundo o SIFITO da DGAV${CAT?.meta?' · atualizado em '+fdate(CAT.meta.atualizado.slice(0,10))+' · '+CAT.list.length+' produtos, '+CAT.list.reduce((n,c)=>n+c.usos.length,0)+' usos':''}</p></div><div class="row"><a class="btn" href="#produtos">A minha lista (${all('produtos').length})</a></div></div>`;
 if(!DB)return head+emptyBox('Catálogo indisponível neste modo','O catálogo vem da base de dados partilhada. Entre com a sua conta (ou abra a aplicação a partir do Claude) para o consultar.');
 if(!CAT)return head+`<div class="card"><p>${catFalta?'O catálogo guardado está incompleto. Fica disponível quando houver uma edição inteira; os tratamentos não são afetados.':'A carregar o catálogo…'}</p></div>`;
 const ini={};CAT.list.forEach(c=>c.usos.forEach(u=>ini[u.i]=(ini[u.i]||0)+1));
 const fun=[...new Set(CAT.list.map(c=>c.func))].sort();
 const q=CF.q.toLowerCase();
 let r=CAT.list.filter(c=>(!q||(c.nome+' '+c.subst+' '+c.apv+' '+(c.tit||'')).toLowerCase().includes(q))&&(!CF.f||c.func===CF.f)&&(!CF.bio||c.mpb)&&(!CF.i||c.usos.some(u=>u.i===CF.i)));
 const mine=new Set(all('produtos').map(p=>p.sid).filter(Boolean)),mineN=new Set(all('produtos').filter(p=>!p.sid).map(p=>String(p.nome).toLowerCase()));
 const PL=porLigar(),nL=PL.reduce((n,x)=>n+x._n,0);
 const ligaCard=nL?`<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between;align-items:flex-start">
  <div><h2 style="margin-bottom:4px">Identificar os produtos dos tratamentos</h2>
   <p class="note" style="margin:0">O catálogo de hoje reconhece <b>${nL} ${nL===1?'linha de produto':'linhas de produto'}</b> em ${PL.length} ${PL.length===1?'tratamento':'tratamentos'} que ainda não estão identificadas. O nome fica completo como está no catálogo (o "Score" passa a "SCORE 250 EC"), com a substância ativa e o teor, e quem tem uso em pereira fica ligado ao número de autorização — a app passa a saber o intervalo de segurança e o limite de aplicações.</p></div>
  <button class="btn p" id="cLig">Identificar</button></div></div>`:'';
 const lim=d=>d&&d<addD(today(),365);
 return head+rever()+ligaCard+`<div class="card" style="margin-bottom:16px"><div class="row">
  <input id="cq" type="search" placeholder="Produto, substância ativa, n.º de autorização…" value="${esc(CF.q)}" style="flex:2 1 220px">
  <select id="ci" style="flex:1 1 200px"><option value="">Todos os inimigos</option>${Object.entries(ini).sort((a,b)=>a[0].localeCompare(b[0],'pt')).map(([k,n])=>`<option value="${esc(k)}" ${k===CF.i?'selected':''}>${esc(k)} (${n})</option>`).join('')}</select>
  <select id="cf" style="flex:1 1 160px"><option value="">Todas as funções</option>${fun.map(k=>`<option ${k===CF.f?'selected':''}>${esc(k)}</option>`).join('')}</select>
  <label class="chip"><input type="checkbox" id="cb" ${CF.bio?'checked':''}>Modo de produção biológico</label></div>
  <p class="note">${r.length} produtos. Informação de apoio: confirme sempre o rótulo e as condições de utilização antes de aplicar.</p></div>
  ${r.slice(0,CF.n).map(c=>{const us=c.usos.filter(u=>!CF.i||u.i===CF.i);const has=mine.has(c.id)||mineN.has(c.nome.toLowerCase());
  return `<details class="card catp" style="margin-bottom:10px"><summary><div class="row" style="justify-content:space-between;align-items:flex-start;gap:10px"><div><b style="font-size:17px">${esc(c.nome)}</b> <span class="note" style="margin:0">${esc(c.apv)}</span><br><span>${esc(c.subst)}${c.teor?' · '+esc(c.teor):''}</span><br><span class="note" style="margin:0">${esc(c.func)}${c.form?' · '+esc(c.form):''}${c.tit?' · '+esc(c.tit):''}${c.grupo?' · grupo '+esc(c.grupo):''}${c.oc?.length?'<br>Os usos em '+esc(c.oc.join(', '))+' não contam para a pera Rocha':''}</span></div>
   <div class="row" style="gap:6px;justify-content:flex-end">${c.mpb?'<span class="tag t0">MPB</span>':''}${c.br?'<span class="tag t0">Baixo risco</span>':''}${lim(c.lu)?`<span class="tag t2">Usar até ${fdate(c.lu)}</span>`:''}<span class="tag t9">${c.usos.length} uso${c.usos.length>1?'s':''}</span></div></div></summary>
   <div class="scroll" style="margin-top:10px"><table class="stack"><thead><tr><th>Inimigo</th><th>Dose / concentração</th><th>Calda</th><th>N.º máx. / intervalo</th><th>IS</th><th>Época e condições</th></tr></thead><tbody>${us.map(u=>`<tr><td><b>${esc(u.i)}</b>${u.c?'<br><span class="note" style="margin:0">'+esc(u.c)+'</span>':''}</td><td>${esc(u.dose||'')}${u.conc?'<br>'+esc(u.conc):''}</td><td>${esc(u.vol||'')}</td><td>${esc(u.n||'')}</td><td>${(o=>esc(isTexto(o))+(o.tipo!=='dias'?`<br><span class="note" style="margin:0">DGAV: «${esc(o.txt||'sem valor')}»</span>`:''))(lerUsos([u]))}</td><td><span class="note" style="margin:0">${esc(u.ep||'')}${u.cond?'<br>'+esc(u.cond):''}${u.lu?'<br><b>Uso autorizado até '+fdate(u.lu)+'</b>':''}</span></td></tr>`).join('')}</tbody></table></div>
   <div class="row" style="margin-top:10px;justify-content:flex-end">${has?'<span class="tag t0">Na minha lista</span>':`<button class="btn sm p" data-catadd="${esc(c.id)}">Adicionar à minha lista</button>`}</div></details>`}).join('')}
  ${r.length>CF.n?`<div class="row" style="justify-content:center"><button class="btn" id="cmore">Mostrar mais (${r.length-CF.n})</button></div>`:''}`;
}
function afterCat(){
 const cq=$('#cq');if(cq)cq.oninput=()=>{CF.q=cq.value;CF.n=60;const p=cq.selectionStart;render();const n=$('#cq');n.focus();n.setSelectionRange(p,p)};
 $('#ci')&&($('#ci').onchange=e=>{CF.i=e.target.value;CF.n=60;render()});$('#cf')&&($('#cf').onchange=e=>{CF.f=e.target.value;CF.n=60;render()});
 $('#cb')&&($('#cb').onchange=e=>{CF.bio=e.target.checked;CF.n=60;render()});$('#cmore')&&($('#cmore').onclick=()=>{CF.n+=60;render()});
 $('#cLig')&&($('#cLig').onclick=async()=>{
  const bt=$('#cLig');bt.disabled=true;bt.textContent='A identificar…';
  const L=porLigar(),n=L.reduce((k,x)=>k+x._n,0);
  await putMany('tratamentos',L.map(({_n,...r})=>r));
  toast(n+' linhas de produto identificadas em '+L.length+' tratamentos')});
 document.querySelectorAll('[data-catadd]').forEach(b=>b.onclick=async()=>{const c=CAT.by.get(b.dataset.catadd);if(!c)return;
  const alvo=CF.i?ALVOS.find(a=>alvoMatch(a,CF.i))||'':'';await put('produtos',libFromCat(c,alvo));toast(c.nome+' adicionado à sua lista de produtos')});
}
export {alvoDe,openConfirmar,areaProduto,UNID,JUST,TEST,tf,TN,tratAll,prodLib,insLib,libOf,TPN,tpTag,isFito,isEnd,substs,qtyOf,fdz,fq_,custoOf,campStart,campLimites,campOf,campLbl,campNow,tratNums,tfCamp,tratStats,parcIS,tratRows,vTrat,janTag,meteoAt,catByName,catHist,libFito,prodKey,maxOf,splitSA,subsList,prodsOfSA,fold,prodSearch,prodOpts,cbSync,combo,cbAll,pinfo,openTrat,csvTrat,cadernoHtml,FUN,NUT,aduLib,insOf,kgHa,nutAdd,FN,fertNut,fertTot,fertCost,fertCusto,parseNPK,nutTxt,nutParc,fertRows,vFert,csvFert,afterFert,openFert,afterTrat,CAT,catSub,CF,loadCat,nrm,alvoMatch,catOf,isAtivos,isDe,isFalta,isTags,foraDe,dgavDe,doseDe,usosPorAlvo,precisaCat,isNomes,usosDe,nums,isOfU,porApurar,custos,sidDe,variasTxt,mesmoNome,nOfU,intOfU,nTxt,maxIni,prodOrd,doseOfU,usoTxt,libFromCat,vCat,afterCat};
