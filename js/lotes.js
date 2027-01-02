// Colheita por lote: a apanha, a entrega, o recibo, o preço e o pagamento seguidos, na mesma ficha, cada um quando se souber. Cada parcela tem
// o seu registo de colheita; `colh` junta os que foram apanhados e entregues juntos. Não se adivinha nada: o que falta fica em falta.
import {$,esc,fdate,fn,num,sum,today,uid,vir} from './util.js';
import {S,all,putTodos} from './dados.js';
import {render,toast} from './main.js';
import {alertas} from './conformidade.js';
import {anoColhido,ehTotal} from './balancos.js';
import {dividir} from './partilha.js';
import {aReal} from './parcelas.js';
import {ativar,ativas} from './memoria.js';
const nomeP=id=>S.parcelas.get(id)?.nome||'parcela por confirmar';
const PASSOS=[['Apanha',x=>!!x.apanha],['Entrega',x=>!x.porEntregar],['Recibo',x=>num(x.kg)!=null],['Preço',x=>num(x.preco)!=null],['Pagamento',x=>!!x.pago||num(x.recebido)!=null]];
const passos=L=>PASSOS.map(([t,f])=>{const n=L.filter(f).length;return{t,ok:n===L.length,parte:n>0&&n<L.length}});
export function lotes(){const m=new Map();for(const x of all('producoes'))if(!ehTotal(x)&&!x.hist){const k=x.colh||x.id;m.has(k)?m.get(k).push(x):m.set(k,[x])}
 return[...m].map(([k,L])=>({k,L,P:passos(L),data:L.map(x=>x.data||'').sort().at(-1)})).sort((a,b)=>b.data.localeCompare(a.data))}
// por fechar: os desta colheita e da anterior a que ainda falta algum passo
export const porFechar=()=>lotes().filter(g=>!g.P.every(p=>p.ok)&&g.L.some(x=>!x.semDado)&&+(anoColhido(g.L[0])||today().slice(0,4))>=+today().slice(0,4)-1);
const tira=P=>{const i=P.findIndex(p=>!p.ok);return `<ol class="lotP">${P.map((p,j)=>`<li class="${p.ok?'ok':p.parte?'meio':j===i?'ja':''}">${p.t}<span class="soLeitor">${p.ok?': feito':p.parte?': falta em parte':': por saber'}</span></li>`).join('')}</ol>`};
const cartao=g=>{const pal=g.L.map(x=>num(x.palotes)).filter(v=>v!=null),kg=g.L.map(x=>num(x.kg));
 return `<div class="step lotC"><button type="button" class="diN" data-lote="${esc(g.k)}"><b>${esc([...new Set(g.L.map(x=>nomeP(x.parcela)))].join(', '))}</b><span class="note">${g.L[0].porEntregar?'apanhada a '+fdate(g.L[0].apanha)+' · por entregar':'entregue a '+fdate(g.data)}${g.L[0].destino?' · '+esc(g.L[0].destino):''}${pal.length?' · '+fn(sum(pal),pal.every(Number.isInteger)?0:1)+' palotes':''}${kg.every(v=>v!=null)?' · '+fn(sum(kg),0)+' kg':''}</span>${tira(g.P)}</button><button type="button" class="btn sm" data-lote="${esc(g.k)}">Completar</button></div>`};
export function vLotes(){const G=porFechar();
 return `<div class="card sec" id="lotes"><div class="row" style="justify-content:space-between"><h2>Lotes por fechar</h2><button type="button" class="btn" data-lotenovo>Apanhei, ainda não entreguei</button></div>
 ${G.length?`<div class="steps" style="margin-top:12px">${G.slice(0,4).map(cartao).join('')}</div>${G.length>4?`<details class="diMais"><summary>Mais ${G.length-4}</summary><div class="steps">${G.slice(4).map(cartao).join('')}</div></details>`:''}`:'<p class="note">Nenhum: todos têm apanha, entrega, recibo, preço e pagamento.</p>'}</div>`}
export function openApanha(){const A=ativas();
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Apanha por entregar</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <div class="tq1"><div class="tl">De onde?</div><div class="chips">${all('parcelas').map(p=>`<label class="chip"><input type="checkbox" name="parcela" value="${esc(p.id)}" ${A.includes(p.id)?'checked':''}>${esc(p.nome)}</label>`).join('')}</div></div>
 <div class="fg"><label>Dia da apanha<input type="date" name="apanha" value="${today()}" required></label></div><div id="loPal"></div>
 <p class="note">A entrega, os quilos, o preço e o pagamento escrevem-se depois, neste mesmo lote.</p>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar</button></div>`;
 const F=$('#frm'),fim=()=>{$('#dlg').close();render()},ids=()=>[...F.querySelectorAll('[name=parcela]:checked')].map(c=>c.value),V={};
 const ver=()=>{$('#loPal').querySelectorAll('input').forEach(i=>V[i.name]=i.value);const I=ids();$('#loPal').innerHTML=(I.length?I:['']).map(p=>`<label>Palotes${p?' · '+esc(nomeP(p)):''}<input name="pal_${esc(p)}" inputmode="decimal" autocomplete="off" value="${esc(V['pal_'+p]||'')}"></label>`).join('')};
 F.querySelectorAll('[name=parcela]').forEach(c=>c.onchange=ver);ver();$('#fx').onclick=fim;$('#fc').onclick=fim;
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;const I=ids(),d=F.elements.apanha.value,colh=uid();ativar(I);
  const R=(I.length?I:['']).map(p=>({data:d,apanha:d,porEntregar:1,parcela:p,palotes:num(F.elements['pal_'+p]?.value),kg:null,...(I.length>1?{colh}:{})}));
  $('#dlg').close();await putTodos(R.map(x=>['producoes',x]));const al=alertas('producoes',R[0]);toast('Apanha guardada'+(al.length?' · '+al[0].t:''))};
 $('#dlg').showModal()}
export function openLote(k){
 const g=lotes().find(g=>g.k===k);if(!g){toast('Esse lote já não existe');return}
 const L=g.L,um=c=>{const V=[...new Set(L.map(x=>x[c]??''))];return V.length===1?{v:V[0]}:{v:'',m:1}},dv=c=>{const u=um(c);return`value="${esc(vir(u.v))}"${u.m?' placeholder="vários"':''}`};
 const rec=L.map(x=>num(x.recebido)).filter(v=>v!=null),recT=rec.length?Math.round(sum(rec)*100)/100:null,porE=L.every(x=>x.porEntregar);
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Lote de colheita</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 ${tira(g.P)}<p class="note">Escreva o que já souber. O resto pode ficar para depois.</p>
 <div class="fg"><label>1. Dia da apanha<input type="date" name="apanha" ${dv('apanha')}></label><label>2. Dia da entrega<input type="date" name="data" value="${porE?'':esc(um('data').v)}"></label><label>A quem<input name="destino" ${dv('destino')}></label><label>3. N.º do recibo<input name="rec" ${dv('rec')}></label></div>
 <div class="lotL">${L.map(x=>`<div class="colP"><b>${esc(nomeP(x.parcela))}</b><label>Palotes<input name="pal_${esc(x.id)}" inputmode="decimal" autocomplete="off" value="${esc(vir(x.palotes))}"></label><label>Quilos do recibo<input name="kg_${esc(x.id)}" inputmode="decimal" autocomplete="off" value="${esc(vir(x.kg))}"></label><label>Categoria<select name="cat_${esc(x.id)}"><option value=""></option>${['Extra','I','II','Indústria'].map(c=>`<option ${c===x.categoria?'selected':''}>${c}</option>`).join('')}</select></label></div>`).join('')}</div>
 <div class="fg"><label>4. Preço (€/kg)<input name="preco" inputmode="decimal" autocomplete="off" ${dv('preco')}></label><label>5. Valor recebido (€)<input name="recebido" inputmode="decimal" autocomplete="off" value="${esc(vir(recT))}"></label><label>Dia do pagamento<input type="date" name="pago" ${dv('pago')}></label></div>
 <p class="note" id="loC" aria-live="polite"></p>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar</button></div>`;
 const F=$('#frm'),E=F.elements,fim=()=>{$('#dlg').close();render()};$('#fx').onclick=fim;$('#fc').onclick=fim;
 // o preço escrito aqui vale para o lote todo; em branco com «vários», cada parcela fica com o seu
 const mont=()=>{const R=L.map(x0=>{const x={...x0};for(const c of['apanha','destino','rec','pago'])if(E[c].value.trim()||!um(c).m)x[c]=E[c].value.trim();
   if(E.data.value){x.data=E.data.value;if(E.data.value!==x0.data||!porE||E.destino.value.trim()||E.rec.value.trim())delete x.porEntregar}else if(porE&&x.apanha)x.data=x.apanha;
   if(num(E.preco.value)!=null||!um('preco').m)x.preco=num(E.preco.value);
   x.kg=num(E['kg_'+x.id].value);x.palotes=num(E['pal_'+x.id].value);x.categoria=E['cat_'+x.id].value;if(x.kg!=null){if(x.kg!==num(x0.kg))delete x.kgTot;delete x.porEntregar}
   if(x.faltam){x.faltam=x.faltam.filter(f=>!(x.kg!=null&&/^(quilos|quantidade)/i.test(f)));if(!x.faltam.length){delete x.faltam;delete x.rev}}
   for(const c of['apanha','pago','destino','rec','categoria'])if(!x[c]&&!Object.hasOwn(x0,c))delete x[c];return x});
  const T=num(E.recebido.value);
  // o valor recebido é um só: reparte-se pelos quilos; sem eles, pelos palotes, pela área ou por igual, e fica dito
  if(T!==recT||R.length>1){for(const x of R){delete x.recebido;delete x.recRep}
   if(T!=null){if(R.length===1)R[0].recebido=T;else for(const[t,f]of[['quilos',i=>R[i].kg],['palotes',i=>R[i].palotes],['área',i=>aReal(S.parcelas.get(R[i].parcela))],['partes iguais',()=>1]]){const q=dividir(T,R.map((_,i)=>i),f);if(q){R.forEach((x,i)=>{x.recebido=q[i];x.recRep=t});break}}}}
  return R};
 const conta=()=>{const R=mont(),T=num(E.recebido.value),C=R.map(x=>num(x.kg)!=null&&num(x.preco)!=null?x.kg*x.preco:null),c=C.every(v=>v!=null)?sum(C):null;
  $('#loC').textContent=[c!=null?`Quilos × preço: ${fn(c,2)} € (calculado)`:'',T!=null&&c!=null&&Math.abs(T-c)>=.01?`recebeu ${T>c?'mais':'menos'} ${fn(Math.abs(T-c),2)} €`:'',T!=null&&R.length>1?`repartido por ${R[0].recRep}`:''].filter(Boolean).join(' · ')};
 F.oninput=conta;conta();
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;F.oninput=null;const R=mont();$('#dlg').close();await putTodos(R.map(x=>['producoes',x]));const P=passos(R),f=P.filter(p=>!p.ok).map(p=>p.t.toLowerCase()),al=alertas('producoes',R[0]).filter(a=>a.n==='inc');
  toast((f.length?'Guardado. Falta: '+f.join(', '):'Lote fechado')+(al.length?' · '+al[0].t:''))};
 $('#dlg').showModal()}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-lote],[data-lotenovo]');if(!b)return;if($('#dlg').open)$('#dlg').close();setTimeout(()=>b.dataset.lote?openLote(b.dataset.lote):openApanha(),40)});
