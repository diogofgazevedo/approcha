// Colheita, entrega e recibo. Por norma entrega-se no dia em que se colhe; o que não enche a carrada fica para o dia seguinte; ao sábado vai
// tudo, porque ao domingo não há entregas. O que ficou é um registo à parte (`porEntregar`), com a sua data de apanha. `colh` junta os registos
// que foram na mesma carrada, para o recibo se escrever uma vez. Os pagamentos são da campanha: ver `pagamentos.js`.
import {$,esc,fdate,fn,num,sum,today,uid,vir} from './util.js';
import {S,all,putTodos} from './dados.js';
import {render,toast} from './main.js';
import {alertas} from './conformidade.js';
import {anoColhido,ehTotal} from './balancos.js';
import {dividir} from './partilha.js';
import {aReal} from './parcelas.js';
const nomeP=id=>S.parcelas.get(id)?.nome||'parcela por confirmar',onde=L=>[...new Set(L.map(x=>nomeP(x.parcela)))].join(', '),pn=n=>fn(n,1)+(n===1?' palote':' palotes');
const palDe=L=>{const V=L.map(x=>num(x.palotes)),s=sum(V.filter(v=>v!=null)),f=V.some(v=>v==null);return s?pn(s)+(f?' e mais por contar':''):'palotes por contar'};
export function lotes(){const m=new Map();for(const x of all('producoes'))if(!ehTotal(x)&&!x.hist){const k=x.colh||x.id;m.has(k)?m.get(k).push(x):m.set(k,[x])}
 return[...m].map(([k,L])=>({k,L,data:L.map(x=>x.data||'').sort().at(-1)})).sort((a,b)=>b.data.localeCompare(a.data))}
export const porEntregar=()=>all('producoes').filter(x=>x.porEntregar&&!x.semDado).sort((a,b)=>(a.apanha||a.data||'').localeCompare(b.apanha||b.data||''));
// entregues a que falta o recibo, desta colheita e da anterior
export const semRecibo=()=>lotes().filter(g=>g.L.some(x=>!x.porEntregar&&num(x.kg)==null&&!x.semDado)&&+(anoColhido(g.L[0])||today().slice(0,4))>=+today().slice(0,4)-1);
const sabado=d=>new Date(d+'T12:00:00Z').getUTCDay()===6;
const avisoSab=()=>sabado(today())?'Hoje é sábado: amanhã não há entregas.':'';
const diasDe=W=>[...new Set(W.map(x=>fdate(x.apanha||x.data)))].join(', ');
export function cartaoEntrega(tit='h3'){const W=porEntregar();if(!W.length)return'';const s=avisoSab();
 return `<section class="diSec" id="entC"><${tit}>Por entregar</${tit}><div class="steps" style="margin-top:12px"><div class="step lotC"><span><b>${esc(palDe(W))}</b><br><span class="note" style="margin:0">${esc(onde(W))} · apanha de ${esc(diasDe(W))}</span></span><button type="button" class="btn p" data-entregar>Entreguei</button></div></div>${s?`<p class="note lotS"><b>${s}</b></p>`:''}</section>`}
export function vLotes(){const G=semRecibo(),e=cartaoEntrega(),linha=g=>`<div class="step lotC"><button type="button" class="diN" data-lote="${esc(g.k)}"><b>${esc(onde(g.L))}</b><span class="note">entregue a ${fdate(g.data)} · ${esc(palDe(g.L))}${g.L[0].destino?' · '+esc(g.L[0].destino):''}</span></button><button type="button" class="btn" data-lote="${esc(g.k)}">Pôr recibo</button></div>`;
 return e||G.length?`<div class="card sec" id="lotes"><h2>Entregas</h2>${e}${G.length?`<section class="diSec"><h3>Falta o recibo</h3><div class="steps" style="margin-top:12px">${G.slice(0,4).map(linha).join('')}</div>${G.length>4?`<details class="diMais"><summary>Mais ${G.length-4}</summary><div class="steps">${G.slice(4).map(linha).join('')}</div></details>`:''}</section>`:''}</div>`:''}
// ---- na ficha da colheita: foi tudo, ficou uma parte, ou ainda não foi nada ----
export function blocoEntrega(){const W=porEntregar();
 return{html:`<div class="qf" id="entB"><div class="tl">Foi entregue?</div><div class="chips">${[['tudo','Toda, no dia em que se colheu'],['parte','Ficou uma parte'],['nada','Ainda não foi']].map(([v,t])=>`<label class="chip"><input type="radio" name="_ent" value="${v}">${t}</label>`).join('')}</div><div id="entP"></div>${W.length?`<label class="chip" id="entW"><input type="checkbox" name="_entW"> Foi também o que estava por entregar: ${esc(palDe(W))} (apanha de ${esc(diasDe(W))})</label>`:''}<p class="note" id="entN" aria-live="polite"></p></div>`,
 ligar(F){const V={},ver=()=>{$('#entP').querySelectorAll('input').forEach(i=>V[i.name]=i.value);const m=F.elements._ent.value,I=[...F.querySelectorAll('[name=parcela]:checked')].map(c=>c.value);
   $('#entP').innerHTML=m==='parte'?`<div class="fg">${(I.length?I:['']).map(p=>`<label>Palotes que ficaram${p?' · '+esc(nomeP(p)):''}<input name="_fic_${esc(p)}" inputmode="decimal" autocomplete="off" value="${esc(V['_fic_'+p]||'')}"></label>`).join('')}</div>`:'';
   if($('#entW'))$('#entW').hidden=m==='nada';
   $('#entN').textContent=[m==='parte'?'Em «Palotes» escreva todos os que colheu; os que ficaram são descontados.':'',m==='parte'||m==='nada'?avisoSab():''].filter(Boolean).join(' ')};
  // nos próprios campos: o formulário é o mesmo para todas as fichas
  F.querySelectorAll('[name=_ent],[name=parcela]').forEach(c=>c.addEventListener('change',ver));F.querySelector('.qall')?.addEventListener('click',()=>setTimeout(ver,0))},
 // recebe os registos da ficha e devolve o que há a gravar: o que foi, o que ficou e o que estava à espera e seguiu agora
 separar(F,R){const m=F.elements._ent.value,leva=!!F.elements._entW?.checked&&m!=='nada';if(!m&&!leva)return R;
  const fica=[];let vai=[];const espera=(x,p)=>{const y={...x,palotes:p,kg:null,porEntregar:1,data:x.apanha};for(const k of['id','colh','kgTot','palotesTot','rec'])delete y[k];return y};
  for(const x0 of R){const x={...x0};if(m&&!x.apanha)x.apanha=x.data;
   if(m==='nada'){fica.push(espera(x,num(x.palotes)));continue}
   const f=m==='parte'?num(F.elements['_fic_'+(x.parcela||'')]?.value):null,t=num(x.palotes);
   if(f>0){if(t!=null&&f>=t&&num(x.kg)==null){fica.push(espera(x,t));continue}fica.push(espera(x,f));if(t!=null)x.palotes=Math.max(0,Math.round((t-f)*100)/100)}vai.push(x)}
  // disse que ficou uma parte, mas não quantos: fica à espera na mesma, com isso por completar
  if(m==='parte'&&!fica.length)fica.push({...espera(R.length===1?vai[0]:{...vai[0],parcela:''},null),rev:1,faltam:R.length===1?['palotes que ficaram']:['parcela','palotes que ficaram']});
  const W=leva?porEntregar().map(x=>{const y={...x,data:vai[0]?.data||R[0].data};delete y.porEntregar;if(!y.destino&&R[0].destino)y.destino=R[0].destino;return y}):[];
  for(const L of[[...vai,...W],fica])if(L.length>1){const c=uid();for(const x of L)x.colh=c}
  return[...vai,...fica,...W]}}}
export const avisoFicou=R=>R.some(x=>x.porEntregar)?' · '+palDe(R.filter(x=>x.porEntregar))+' por entregar'+(sabado(today())?'. Hoje é sábado: amanhã não há entregas':''):'';
// ---- entregar o que estava à espera: tudo, ou só uma parte ----
export function openEntregar(){const W=porEntregar();if(!W.length){toast('Não há nada por entregar');return}
 const ult=all('producoes').filter(x=>x.destino&&!x.porEntregar).sort((a,b)=>(b.data||'').localeCompare(a.data||''))[0]?.destino||'';
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Entreguei</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <div class="fg"><label>Dia da entrega<input type="date" name="data" value="${today()}" required></label><label>A quem<input name="destino" value="${esc(W[0].destino||ult)}"></label></div>
 <div class="lotL">${W.map(x=>`<div class="colP"><b>${esc(nomeP(x.parcela))} · apanha de ${fdate(x.apanha||x.data)}</b><label>Palotes que foram<input name="pal_${esc(x.id)}" inputmode="decimal" autocomplete="off" value="${esc(vir(x.palotes))}"></label></div>`).join('')}</div>
 <p class="note">Se não foi tudo, mude o número: o resto continua por entregar. Com 0, não foi nada dessa parcela.</p>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar</button></div>`;
 const F=$('#frm'),E=F.elements,fim=()=>{$('#dlg').close();render()};F.oninput=null;$('#fx').onclick=$('#fc').onclick=fim;
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;const vai=[],fica=[];
  for(const x of W){const q=num(E['pal_'+x.id].value),t=num(x.palotes);if(q===0){fica.push(x);continue}
   const y={...x,data:E.data.value,destino:E.destino.value.trim(),palotes:q??t};delete y.porEntregar;if(y.faltam){y.faltam=y.faltam.filter(f=>!(y.palotes!=null&&f==='palotes que ficaram'));if(!y.faltam.length){delete y.faltam;delete y.rev}}
   if(q!=null&&t!=null&&q<t){const z={...x,palotes:Math.round((t-q)*100)/100};delete z.id;delete z.colh;fica.push(z)}vai.push(y)}
  if(!vai.length){fim();toast('Continua tudo por entregar');return}
  const c=uid();for(const y of vai)if(vai.length>1)y.colh=c;else delete y.colh;
  $('#dlg').close();await putTodos([...vai,...fica.filter(x=>!x.id)].map(x=>['producoes',x]));toast('Entrega guardada. Falta o recibo'+avisoFicou(fica))};
 $('#dlg').showModal()}
// ---- o recibo de uma carrada ----
export function openLote(k){
 const g=lotes().find(g=>g.k===k);if(!g){toast('Essa entrega já não existe');return}
 const L=g.L,um=c=>{const V=[...new Set(L.map(x=>x[c]??''))];return V.length===1?{v:V[0]}:{v:'',m:1}},dv=c=>{const u=um(c);return`value="${esc(vir(u.v))}"${u.m?' placeholder="vários"':''}`};
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Recibo da entrega</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <div class="fg"><label>N.º do recibo<input name="rec" ${dv('rec')}></label><label>Quilos no total<input name="kgT" inputmode="decimal" autocomplete="off"></label><label>Dia da entrega<input type="date" name="data" value="${esc(um('data').v)}"></label><label>A quem<input name="destino" ${dv('destino')}></label></div>
 <div class="lotL">${L.map(x=>`<div class="colP"><b>${esc(nomeP(x.parcela))}${x.apanha?' · apanha de '+fdate(x.apanha):''}</b><label>Palotes<input name="pal_${esc(x.id)}" inputmode="decimal" autocomplete="off" value="${esc(vir(x.palotes))}"></label><label>Quilos<input name="kg_${esc(x.id)}" inputmode="decimal" autocomplete="off" value="${esc(vir(x.kg))}"></label><label>Categoria<select name="cat_${esc(x.id)}"><option value=""></option>${['Extra','I','II','Indústria'].map(c=>`<option ${c===x.categoria?'selected':''}>${c}</option>`).join('')}</select></label></div>`).join('')}</div>
 <p class="note" id="loC" aria-live="polite"></p>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar</button></div>`;
 const F=$('#frm'),E=F.elements,fim=()=>{$('#dlg').close();render()};$('#fx').onclick=fim;$('#fc').onclick=fim;let rep='';
 const mont=()=>{const R=L.map(x0=>{const x={...x0};for(const c of['destino','rec'])if(E[c].value.trim()||!um(c).m)x[c]=E[c].value.trim();if(E.data.value)x.data=E.data.value;
   x.kg=num(E['kg_'+x.id].value);x.palotes=num(E['pal_'+x.id].value);x.categoria=E['cat_'+x.id].value;if(x.kg!==num(x0.kg)){delete x.kgTot;delete x.kgRep}return x});
  // o recibo traz um só peso: o que falta escrever por parcela reparte-se pelos palotes (ou pela área), e fica dito no registo
  const T=num(E.kgT.value),B=R.filter(x=>x.kg==null),resto=T==null?null:T-sum(R.map(x=>x.kg||0));rep='';
  if(B.length&&resto>0){if(B.length===1){B[0].kg=Math.round(resto*100)/100}else for(const[t,f]of[['pelos palotes',i=>B[i].palotes],['pela área',i=>aReal(S.parcelas.get(B[i].parcela))]]){const q=dividir(resto,B.map((_,i)=>i),f,Number.isInteger(resto)?0:2);if(q){B.forEach((x,i)=>{x.kg=q[i];x.kgTot=T;x.kgRep=t});rep=t;break}}}
  for(const x of R){const x0=S.producoes.get(x.id)||{};if(x.kg!=null||x.data!==x0.data)delete x.porEntregar;
   if(x.faltam){x.faltam=x.faltam.filter(f=>!(x.kg!=null&&/^(quilos|quantidade)/i.test(f)));if(!x.faltam.length){delete x.faltam;delete x.rev}}
   for(const c of['destino','rec','categoria'])if(!x[c]&&!Object.hasOwn(x0,c))delete x[c]}
  return R};
 const conta=()=>{const R=mont(),T=num(E.kgT.value),s=sum(R.map(x=>x.kg||0));$('#loC').textContent=T==null?(L.length>1?'Pode escrever só o total: reparte-se pelos palotes de cada parcela.':''):rep?'Repartido '+rep+': '+R.map(x=>`${nomeP(x.parcela)} ${fn(x.kg,0)} kg`).join(', ')+'.':R.some(x=>x.kg==null)?'Faltam os palotes ou a área para repartir: escreva os quilos de cada parcela.':Math.abs(s-T)>=.01?`As parcelas somam ${fn(s,0)} kg, e o total diz ${fn(T,0)} kg: fica o que está em cada parcela.`:''};
 F.oninput=conta;conta();
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;F.oninput=null;const T=num(E.kgT.value),R=mont();
  // não se conseguiu repartir: o total não se perde
  if(T!=null&&R.some(x=>x.kg==null))R[0].notas=[R[0].notas,`${fn(T,0)} kg no total do recibo, por repartir`].filter(Boolean).join(' · ');
  $('#dlg').close();await putTodos(R.map(x=>['producoes',x]));const al=alertas('producoes',R[0]).filter(a=>a.n==='inc');
  toast((R.some(x=>x.kg==null)?'Guardado. Ainda faltam quilos':'Recibo guardado')+(al.length?' · '+al[0].t:''))};
 $('#dlg').showModal()}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-lote],[data-entregar]');if(!b)return;if($('#dlg').open)$('#dlg').close();setTimeout(()=>b.dataset.lote?openLote(b.dataset.lote):openEntregar(),40)});
