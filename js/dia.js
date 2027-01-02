// O dia a dia no Painel: o que está planeado passa a feito com um toque («Já fiz»), e o que ficou por completar abre logo a ficha.
import {$,MOD,addD,esc,fdate,fn,num,porLer,today,vir} from './util.js';
import {S,all,cfg,put} from './dados.js';
import {REDE,render,sujar,toast} from './main.js';
import {TN,areaProduto,fq_,meteoAt,openFert,openTrat,qtyOf,tratAll} from './tratamentos.js';
import {abrirFicha,ondeTxt,openForm,repor} from './registos.js';
import {aOfT} from './parcelas.js';
import {carimbar} from './conformidade.js';
import {openEntrada} from './stock.js';
import {cartaoEntrega,porEntregar} from './lotes.js';
import {rascunhos,retomar,tirar} from './memoria.js';
import {cursoCard,emCurso} from './curso.js';
import {contaHoje,feitasHoje} from './caderno.js';
const onde=x=>x.linhas?x.fatura||'por ler':ondeTxt(x)||'sem parcela';
// por fazer: o que já devia estar feito e os próximos 7 dias
// registos guardados com alguma coisa por completar
function porCompletar(){const out=[];for(const mid of['tratamentos','trabalhos','registos','regas','adubacoes','fertirrega','producoes','despesas','ocorrencias','maquinas','calibres'])for(const x of all(mid))if(x.rev)out.push([mid,x]);
 return out.sort((a,b)=>(b[1].data||'').localeCompare(a[1].data||''))}
export const porFazer=()=>[...tratAll().filter(x=>x.estado==='Planeado').map(x=>['tratamentos',x]),...['trabalhos','fertirrega','despesas'].flatMap(m=>all(m).filter(x=>x.estado==='Planeado').map(x=>[m,x]))]
 .filter(([,x])=>!x.data||x.data<=addD(today(),7)).sort((a,b)=>(a[1].data||'').localeCompare(b[1].data||''));
// por completar: o que entrou por frase com algo em falta, e a fruta entregue há pouco ainda sem os quilos do recibo
export function aCompletar(){
 const L=porCompletar().filter(([,x])=>!num(x.curso)).map(([mid,x])=>[mid,x,(x.faltam||[]).join(', ')||'dados']),ja=new Set(L.map(l=>l[1].id)),d=addD(today(),-60);
 for(const x of all('producoes'))if(!ja.has(x.id)&&!x.tot&&!x.porEntregar&&num(x.kg)==null&&x.data>=d)L.push(['producoes',x,'quilos do recibo']);
 for(const x of all('entradas'))if(x.rev)L.push(['entradas',x,(x.faltam||[]).join(', ')]);
 for(const x of all('despesas'))if(!ja.has(x.id)&&!x.hist&&x.estado!=='Planeado'&&num(x.valor)==null&&x.data>=d)L.push(['despesas',x,'valor']);
 for(const x of all('regas'))if(!ja.has(x.id)&&!x.hist&&!num(x.curso)&&[x.horas,x.mm,x.m3].every(v=>num(v)==null)&&x.data>=d)L.push(['regas',x,'duração ou volume']);
 return L.filter(l=>!l[1].semDado).sort((a,b)=>(b[1].data||'').localeCompare(a[1].data||''))}
const nome=(mid,x)=>mid==='entradas'?'Fatura'+(x.fornecedor?' · '+x.fornecedor:''):mid==='tratamentos'?x.produto||'Tratamento':mid==='fertirrega'?x.adubo||'Fertirrega':['trabalhos','despesas','ocorrencias','maquinas'].includes(mid)?x.tipo||MOD[mid].sing:mid==='producoes'?'Colheita'+(num(x.palotes)!=null?' · '+fn(x.palotes,Number.isInteger(num(x.palotes))?0:1)+' palotes':''):MOD[mid].sing[0].toUpperCase()+MOD[mid].sing.slice(1);
const lista=(L,f)=>L.slice(0,3).map(f).join('')+(L.length>3?`<details class="diMais"><summary>Mais ${L.length-3}</summary><div class="steps">${L.slice(3).map(f).join('')}</div></details>`:'');
// fichas que ficaram a meio (a app fechou-se, o telemóvel desligou-se): continuar ou deitar fora
function rascCard(){const R=rascunhos();if(!R.length)return'';const q=r=>{const d=new Date(r.em),h=d.toTimeString().slice(0,5);return d.toDateString()===new Date().toDateString()?'às '+h:fdate(new Date(r.em-d.getTimezoneOffset()*6e4).toISOString().slice(0,10))+' às '+h};
 return `<section class="diSec rascC"><h3>Ficou por guardar</h3><div class="steps" style="margin-top:12px">${R.map(r=>`<div class="step"><span><b>${esc(r.t[0].toUpperCase()+r.t.slice(1))}</b><br><span class="note" style="margin:0">${r.mid==='frase'?'«'+esc(String(r.d))+'» · ':''}a meio, ${q(r)}</span></span><span class="row" style="gap:6px">${r.mid==='frase'?'':`<button type="button" class="btn sm p" data-retoma="${esc(r.k)}">Continuar</button>`}<button type="button" class="btn sm" data-deita="${esc(r.k)}">Deitar fora</button></span></div>`).join('')}</div></section>`}
function retoma(k){const r=rascunhos().find(r=>r.k===k);if(!r)return;const x=r.id?S[r.mid]?.get(r.id):null;
 if(r.id&&!x){tirar(k);render();toast('Esse registo já não existe');return}
 retomar(k);
 if(r.mid==='tratamentos')openTrat({...x,...r.d});
 else if(r.mid==='fertirrega')openFert({...x,...r.d});
 else{openForm(r.mid,x||{_novo:1});repor(r.d)}}
// o dia num relance: cada número leva à lista respetiva
// Um só cartão: o que está a decorrer, o que ficou a meio, o que há para fazer e o que falta completar. Em baixo, fechar o dia.
export function resumoDia(porEnviar=0,alertas=0){const h=contaHoje(),C=aCompletar().length,f=fechado(),T=[[h.feitas,'feito hoje','#diHoje'],[h.apontadas,'apontado hoje','#diHoje'],[C,'por completar','#diComp'],[porEnviar,'por enviar','']];
 return `<div class="card diRes" id="diRes"><h2>O meu dia</h2>${alertas?`<button type="button" class="diAl" data-ir="#alCard">${alertas===1?'1 alerta de tratamento':alertas+' alertas de tratamento'} <span aria-hidden="true">›</span></button>`:''}${T.some(t=>t[0])?`<div class="diResG">${T.map(([n,t,i])=>`<button type="button" ${i&&n?`data-ir="${i}"`:'disabled'}${t==='por enviar'?' id="diFila"':''} class="${n&&t.startsWith('por')?'ha':''}"><b>${n}</b><span>${t}</span></button>`).join('')}</div>`:''}${h.feitas||h.apontadas?'':'<p class="note" style="margin:8px 0 0">Hoje ainda não apontou nada.</p>'}${cursoCard()}${cartaoEntrega()}${rascCard()}${diaCard()}<div class="diFim"><button type="button" class="btn" data-fecho>${f?'Rever o dia':'Fechar o dia'}</button>${f?`<span class="note">Fechado às ${esc(f)}</span>`:''}</div></div>`}
export function diaCard(){
 const F=porFazer(),C=aCompletar();if(!F.length&&!C.length)return '';
 return `<section class="diSec" id="diaCard">${F.length?`<h3>Por fazer</h3><div class="steps" style="margin-top:12px">${lista(F,([mid,x])=>`<div class="step"><button type="button" class="diN" data-abrir="${mid}:${esc(x.id)}"><b>${esc(nome(mid,x))}</b><span class="note">${esc(onde(x))} · ${x.data?fdate(x.data):'sem data'}${x.data&&x.data<today()?' · em atraso':''}</span></button><button type="button" class="btn sm p" data-feito="${mid}:${esc(x.id)}">Já fiz</button></div>`)}</div>`:''}
  ${C.length?`<h3 id="diComp"${F.length?' style="margin-top:18px"':''}>Falta completar</h3><div class="steps" style="margin-top:12px">${lista(C,([mid,x,q])=>`<div class="step"><button type="button" class="diN" data-abrir="${mid}:${esc(x.id)}"><b>${esc(nome(mid,x))}</b><span class="note">${esc(onde(x))} · ${fdate(x.data)} · falta ${esc(q)}</span></button><button type="button" class="btn sm" data-abrir="${mid}:${esc(x.id)}">Completar</button><button type="button" class="btn sm" data-naosei="${mid}:${esc(x.id)}" title="Não sei nem vou saber: sai desta lista e fica com o alerta">Não sei</button></div>`)}</div>`:''}</section>`}
// ---- fechar o dia: rever o que se fez e o que ficou aberto. Não obriga a nada e não muda registos: só marca, neste aparelho, que se reviu ----
const fechado=()=>{try{const a=JSON.parse(localStorage.getItem('ar_fecho'));return a?.d===today()?a.h:''}catch(e){return''}};
export function openFecho(){
 const A=porFazer().filter(([,x])=>!x.data||x.data<=today()),C=aCompletar(),cu=emCurso().length,ra=rascunhos().length,falta=A.length+C.length+cu+ra+(porEntregar().length?1:0);
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Fechar o dia</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">${falta?`${falta===1?'Ficou 1 coisa em aberto':'Ficaram '+falta+' coisas em aberto'}. Pode tratar agora ou deixar para depois.`:'Nada em aberto.'}</p>
 ${cursoCard()}${cartaoEntrega()}${rascCard()}
 ${A.length?`<section class="diSec"><h3>Era para fazer até hoje</h3><div class="steps">${lista(A,([mid,x])=>`<div class="step"><button type="button" class="diN" data-abrir="${mid}:${esc(x.id)}"><b>${esc(nome(mid,x))}</b><span class="note">${esc(onde(x))} · ${x.data?fdate(x.data):'sem data'}</span></button><span class="row diDois"><button type="button" class="btn sm p" data-feito="${mid}:${esc(x.id)}">Já fiz</button><button type="button" class="btn sm" data-adia="${mid}:${esc(x.id)}">Amanhã</button></span></div>`)}</div></section>`:''}
 ${C.length?`<section class="diSec"><h3>Falta completar</h3><div class="steps">${lista(C,([mid,x,q])=>`<div class="step"><button type="button" class="diN" data-abrir="${mid}:${esc(x.id)}"><b>${esc(nome(mid,x))}</b><span class="note">${esc(onde(x))} · ${fdate(x.data)} · falta ${esc(q)}</span></button><button type="button" class="btn sm" data-abrir="${mid}:${esc(x.id)}">Completar</button></div>`)}</div></section>`:''}
 <section class="diSec"><h3>Fez hoje</h3>${feitasHoje()||'<p class="note">Ainda não há nada apontado com a data de hoje. <button type="button" class="btn sm" data-apontar>Apontar agora</button></p>'}</section>
 ${REDE.n?`<p class="note">${REDE.n===1?'1 registo ainda por sincronizar':REDE.n+' registos ainda por sincronizar'}: ${REDE.n===1?'está guardado':'estão guardados'} neste aparelho.</p>`:''}
 <div class="row qbt"><button type="button" class="btn" id="fc">Ainda não</button><button class="btn p" id="fz2">${falta?'Fechar assim mesmo':'Dia fechado'}</button></div>`;
 const F=$('#frm'),D=$('#dlg'),fim=()=>{D.close();render()};$('#fx').onclick=fim;$('#fc').onclick=fim;
 // os botões daqui abrem outra ficha: primeiro fecha-se esta
 F.onsubmit=e=>{e.preventDefault();try{localStorage.setItem('ar_fecho',JSON.stringify({d:today(),h:new Date().toTimeString().slice(0,5)}))}catch(e){}fim();toast(falta?'Dia fechado, com o que ficou em aberto no Hoje':'Dia fechado. Bom descanso!')};
 D.showModal()}
document.querySelector('#frm')?.addEventListener('click',e=>{const b=e.target.closest('[data-feito],[data-abrir],[data-fimc],[data-retoma],[data-deita],[data-adia],[data-ficha],[data-apontar]');if(!b||!$('#fz2'))return;e.stopPropagation();e.preventDefault();
 $('#dlg').close();setTimeout(()=>{const{dataset:d}=b;if(d.apontar!=null)$('#diNovo')?.click();else if(d.ficha)ficha(d.ficha,d.chave);else{const c=b.cloneNode(true);c.hidden=true;document.body.append(c);c.click();c.remove();if(d.adia||d.deita)render()}},40)});
document.addEventListener('click',e=>{const f=e.target.closest?.('[data-fecho],[data-adia]');if(!f)return;if(f.dataset.fecho!=null)return openFecho();
 const[m,...i]=f.dataset.adia.split(':'),x=S[m]?.get(i.join(':'));if(x){put(m,{...x,data:addD(today(),1)});toast(nome(m,m==='tratamentos'?TN(x):x)+' passa para amanhã','Anular',()=>put(m,x))}});
// «Já fiz» pergunta só o que o plano não sabe. Nada é obrigatório além da data: o que faltar fica com alerta.
export function openFeito(mid,id){
 const x0=S[mid]?.get(id);if(!x0){toast('Esse registo já não existe');return}
 const trat=mid==='tratamentos',fert=mid==='fertirrega',desp=mid==='despesas',x=trat?TN(x0):x0,c=cfg(),agora=new Date().toTimeString().slice(0,5),ar=trat?num(x.area)||num(aOfT(x)):null;
 const litros=trat?num(x.caldaTotal)??(num(x.calda)!=null&&ar?Math.round(num(x.calda)*ar*100)/100:null):null;
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Já fiz</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note" style="margin:0 0 10px"><b>${esc(nome(mid,x))}</b> · ${esc(onde(x))}</p>
 <div class="fg"><label>Dia<input type="date" name="data" value="${today()}" max="${today()}" required></label>
 ${trat?`<label>Hora de início<input type="time" name="hora" value="${agora}"></label><label>Litros de calda gastos<input name="litros" inputmode="decimal" autocomplete="off" value="${vir(litros)}"></label>${x.operador?'':`<label>Quem aplicou<input name="operador" value="${esc(c.operador||'')}"></label>`}`
 :fert?`<label>Duração (h)<input name="horas" inputmode="decimal" autocomplete="off" value="${vir(x.horas)}"></label><label>Água gasta (m³)<input name="agua" inputmode="decimal" autocomplete="off" value="${vir(x.agua)}"></label>`
 :desp?`<label>Valor pago (€)<input name="valor" inputmode="decimal" value="${vir(x.valor)}"></label>`
 :`<label>Horas de trabalho (somadas de todos)<input name="horas" inputmode="decimal" value="${vir(x.horas)}"></label>`}</div>
 <p class="note" id="fQ" aria-live="polite"></p>
 <div class="row qbt"><button type="button" class="btn" id="fcomp">Abrir a ficha</button><button class="btn p" id="fs">Guardar</button></div>`;
 const F=$('#frm'),E=F.elements,fim=()=>{$('#dlg').close();render()};
 const calda=()=>{const l=num(E.litros.value);return l!=null&&ar?Math.round(l/ar*100)/100:null};
 const ver=()=>{if(!trat)return;const k=calda();$('#fQ').textContent=[k!=null?fn(k,0)+' L/ha':'',...x.produtos.map(p=>{const q=qtyOf(p,areaProduto(x,p),k||0);return q?p.nome+': '+fq_(q):''})].filter(Boolean).join(' · ')};
 F.oninput=ver;ver();$('#fx').onclick=fim;
 // «Abrir a ficha» leva o que já se escreveu aqui; só fica guardado ao guardar a ficha
 $('#fcomp').onclick=()=>{const o=monta();F.oninput=null;$('#dlg').close();setTimeout(()=>{trat?openTrat(o):openForm(mid,o);sujar()},40)};
 const monta=()=>{const o={...x0,data:E.data.value};{const m=porLer(F,x0.porLer);if(m)o.porLer=m;else delete o.porLer}
  if(trat){const l=num(E.litros.value);Object.assign(o,{estado:'Realizado',hora:E.hora.value,caldaTotal:l,calda:calda()});
   if(ar)o.area=ar;if(E.operador){o.operador=E.operador.value.trim();if(o.operador&&o.operador===c.operador&&!o.habil)o.habil=c.habil||''}
   if(!x0.meteo){const m=meteoAt(o.data,o.hora);if(m)o.meteo={t:m.t??null,hr:m.hr??null,v:m.v??null}}
   if(o.faltam){o.faltam=o.faltam.filter(f=>!(f==='litros gastos'&&l!=null)&&f!=='data');if(!o.faltam.length){delete o.rev;delete o.faltam}}
   if(l==null){o.rev=1;o.faltam=[...new Set([...(o.faltam||[]),'litros gastos'])]}}
  else if(fert)Object.assign(o,{estado:'Realizado',horas:num(E.horas.value),agua:num(E.agua.value)});
  else if(desp)Object.assign(o,{estado:'Paga',valor:num(E.valor.value)});
  else{o.estado='Feito';o.horas=num(E.horas.value)}
  return o};
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;const o=monta();
  F.oninput=null;$('#dlg').close();await put(mid,trat?carimbar(o,{antes:x0}):o);toast(trat?'Tratamento dado como feito':fert?'Fertirrega dada como feita':desp?'Despesa dada como paga':'Trabalho dado como feito')};
 $('#dlg').showModal()}
const ficha=(mid,id)=>mid==='entradas'?S[mid].get(id)&&openEntrada(S[mid].get(id)):mid==='tratamentos'?S[mid].get(id)&&openTrat(S[mid].get(id)):abrirFicha(mid,id);
document.addEventListener('click',e=>{const d=e.target.closest?.('[data-retoma],[data-deita],[data-ir],[data-naosei]');
 if(d?.dataset.naosei){const[m,...i]=d.dataset.naosei.split(':'),x=S[m]?.get(i.join(':'));if(x){put(m,{...x,semDado:1});toast('Fica como desconhecido, com o alerta no registo','Anular',()=>put(m,x))}return}
 if(d){if(d.dataset.retoma)retoma(d.dataset.retoma);else if(d.dataset.deita){tirar(d.dataset.deita);render()}else document.querySelector(d.dataset.ir)?.scrollIntoView({behavior:'smooth',block:'start'});return}
 const b=e.target.closest?.('[data-feito],[data-abrir]');if(!b)return;
 const[mid,...id]=(b.dataset.feito||b.dataset.abrir).split(':');b.dataset.feito?openFeito(mid,id.join(':')):ficha(mid,id.join(':'))});
