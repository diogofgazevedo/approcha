// Pagamentos da campanha. A fruta entrega-se em agosto e paga-se depois: de dezembro em diante, tranches de alguns cêntimos por cada quilo
// entregue no ano; em julho ou agosto seguintes, a liquidação, com o que falta até ao preço médio do produtor. Por isso o pagamento é da campanha
// e não de cada entrega. Coleção `pagamentos`: {ano, data, tipo:'Tranche'|'Liquidação', cent, kg, valor, calc (o valor é cent × kg), precoFinal, destino}.
import {$,det,esc,fdate,fn,num,sum,today,vir} from './util.js';
import {S,all,del,flt,put} from './dados.js';
import {render,toast} from './main.js';
import {anoColhido,receita} from './balancos.js';
const nk=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim(),eur=v=>fn(v,2)+' €',cts=v=>fn(v,2)+' cênt./kg';
// de janeiro a setembro, o que se recebe é da colheita do ano anterior
export const campanhaDe=d=>String(+d.slice(0,4)-(d.slice(5,7)<'10'?1:0));
const pags=ano=>all('pagamentos').filter(p=>String(p.ano)===String(ano)).sort((a,b)=>(a.data||'').localeCompare(b.data||''));
const entregues=(ano,dest)=>all('producoes').filter(x=>String(anoColhido(x))===String(ano)&&!x.porEntregar&&(!dest||nk(x.destino)===nk(dest)));
const kgDe=L=>{const K=L.map(x=>num(x.kg));return{kg:sum(K.filter(v=>v!=null)),sem:K.filter(v=>v==null).length}};
const fechada=P=>P.some(p=>p.tipo==='Liquidação');
// Receita de um conjunto de entregas. Numa campanha com pagamentos contam os pagamentos (a parte de cada entrega é pelos quilos); nas outras,
// quilos × preço, como dantes. `porLiq`: campanhas ainda sem liquidação, em que o total é só o que já entrou.
export function receitaDe(lotes){
 const r={total:null,previsto:0,comPreco:0,kgSemPreco:0,emFalta:0,porLiq:[]},G=new Map(),livres=[];
 for(const x of lotes){const a=String(anoColhido(x)),P=pags(a).filter(p=>!p.destino||nk(p.destino)===nk(x.destino));if(!P.length)livres.push(x);else{if(!G.has(a))G.set(a,new Set());G.get(a).add(x)}}
 if(livres.length){const q=receita(livres);Object.assign(r,{previsto:q.total||0,total:q.total,comPreco:q.comPreco,kgSemPreco:q.kgSemPreco,emFalta:q.emFalta})}
 for(const[a,L]of G){const P=pags(a);let semParte=new Set();
  for(const p of P){const base=entregues(a,p.destino),meus=base.filter(x=>L.has(x)),v=num(p.valor);if(!meus.length)continue;if(v==null){r.emFalta++;continue}
   if(meus.length===base.length){r.total=(r.total||0)+v;continue}
   const b=kgDe(base),m=kgDe(meus);if(b.sem||!b.kg){meus.forEach(x=>semParte.add(x));continue}r.total=(r.total||0)+v*m.kg/b.kg}
  r.emFalta+=semParte.size;r.comPreco+=L.size-semParte.size;if(!fechada(P))r.porLiq.push(a)}
 return r}
export function resumoPag(ano){const P=pags(ano),b=kgDe(entregues(ano)),V=P.map(p=>num(p.valor)),rec=sum(V.filter(v=>v!=null));return{P,...b,rec,semValor:V.filter(v=>v==null).length,fim:fechada(P),porKg:b.kg&&!b.sem?rec/b.kg:null}}
const MES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
// meses já acabados sem pagamento, desde o primeiro que se apontou
function semPagamento(P){if(!P.length||fechada(P))return[];const tem=new Set(P.map(p=>(p.data||'').slice(0,7))),L=[];let[a,m]=[...tem].sort()[0].split('-').map(Number);if(!a)return[];
 for(let i=0;i<24;i++){const k=a+'-'+String(m).padStart(2,'0');if(k>=today().slice(0,7))break;if(!tem.has(k))L.push(MES[m-1]);if(++m>12){m=1;a++}}return L}
export function vPagamentos(){
 const ano=flt.ano||campanhaDe(today()),R=resumoPag(ano),falta=semPagamento(R.P);if(!R.P.length&&!entregues(ano).length)return '';
 return `<div class="card sec" id="pagC"><div class="row" style="justify-content:space-between"><h2>Pagamentos da colheita de ${esc(ano)}</h2><button type="button" class="btn p" data-pag="novo:${esc(ano)}">+ Pagamento</button></div>
 <p>${R.kg?`<b>${fn(R.kg,0)} kg</b> entregues${R.sem?` (e ${R.sem===1?'1 entrega':R.sem+' entregas'} sem peso)`:''}. `:'Quilos entregues por saber. '}${R.P.length?`Recebido${R.fim?'':' até agora'}: <b>${eur(R.rec)}</b>${R.porKg!=null?` · ${cts(R.porKg*100)}`:''}${R.semValor?` · ${R.semValor===1?'1 pagamento':R.semValor+' pagamentos'} sem valor`:''}.`:'Ainda sem pagamentos apontados.'}</p>
 ${R.P.length?`<p>${R.fim?`<span class="tag t0">Liquidada</span>${R.porKg!=null&&!R.semValor?` Preço médio final: <b>${fn(R.porKg,4)} €/kg</b>`:''}`:'<span class="tag t1">Falta a liquidação final</span> A receita desta colheita ainda não está fechada.'}</p>`:''}
 ${falta.length?`<p class="note">Sem pagamento apontado em ${esc(falta.join(', '))}.</p>`:''}
 ${R.P.length?det('tbPag','Ver os pagamentos',`<div class="steps">${R.P.map(p=>`<div class="step"><button type="button" class="diN" data-pag="${esc(p.id)}"><b>${num(p.valor)!=null?eur(num(p.valor)):'Valor por confirmar'}</b><span class="note">${p.tipo==='Liquidação'?'Liquidação final':'Tranche'} · ${fdate(p.data)}${num(p.cent)!=null?' · '+cts(num(p.cent)):''}${num(p.kg)!=null?' × '+fn(num(p.kg),0)+' kg':''}${p.calc?' · calculado':''}${p.destino?' · '+esc(p.destino):''}</span></button><button type="button" class="btn sm" data-pag="${esc(p.id)}">Editar</button></div>`).join('')}</div>`,R.P.length+(R.P.length===1?' pagamento':' pagamentos')):''}</div>`}
export function openPagamento(rec={},ano0=''){
 const novo=!rec.id,ano=String(rec.ano||ano0||campanhaDe(today())),ult=pags(ano).filter(p=>p.tipo!=='Liquidação'&&num(p.cent)!=null).at(-1)||all('pagamentos').filter(p=>p.tipo!=='Liquidação'&&num(p.cent)!=null).sort((a,b)=>(a.data||'').localeCompare(b.data||'')).at(-1),C=[...new Set([num(ult?.cent),4,6].filter(v=>v!=null))];
 const A=[...new Set([ano,campanhaDe(today()),...all('producoes').map(x=>String(anoColhido(x)||''))])].filter(a=>/^\d{4}$/.test(a)).sort().reverse().slice(0,5),D=[...new Set(entregues(ano).map(x=>String(x.destino||'').trim()).filter(Boolean))];if(!A.includes(ano))A.push(ano);if(rec.destino&&!D.some(d=>nk(d)===nk(rec.destino)))D.push(rec.destino);
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>${novo?'Novo pagamento':'Editar pagamento'}</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <div class="chips" style="margin:12px 0">${[['Tranche','Tranche mensal'],['Liquidação','Liquidação final']].map(([v,t])=>`<label class="chip"><input type="radio" name="tipo" value="${v}" ${v===(rec.tipo||'Tranche')?'checked':''}>${t}</label>`).join('')}</div>
 <div class="fg"><label>Dia em que recebeu<input type="date" name="data" value="${esc(rec.data||today())}" required></label><label>Colheita de<select name="ano">${A.map(a=>`<option ${a===ano?'selected':''}>${a}</option>`).join('')}</select></label>${D.length>1||rec.destino?`<label>De quem<select name="destino"><option value="">Toda a fruta entregue</option>${D.map(d=>`<option ${nk(d)===nk(rec.destino)?'selected':''}>${esc(d)}</option>`).join('')}</select></label>`:''}</div>
 <div class="fg"><label id="pgF" hidden>Preço médio final (€/kg)<input name="precoFinal" inputmode="decimal" autocomplete="off" value="${esc(vir(rec.precoFinal??null))}"></label><label>Cêntimos por quilo<input name="cent" inputmode="decimal" autocomplete="off" value="${esc(rec.precoFinal?'':vir(rec.cent??null))}"></label><label>Quilos pagos<input name="kg" inputmode="decimal" autocomplete="off" value="${esc(vir(rec.kg??null))}"></label><label>Valor recebido (€)<input name="valor" inputmode="decimal" autocomplete="off" value="${esc(rec.calc?'':vir(rec.valor??null))}"></label></div>
 <div class="chips" id="pgC">${C.map(c=>`<button type="button" class="chip" data-cent="${vir(c)}">${vir(c)} cêntimos${c===num(ult?.cent)?' (como o último)':''}</button>`).join('')}</div>
 <p class="note" id="pgN" aria-live="polite"></p><label class="w" style="display:block">Notas<textarea name="notas">${esc(rec.notas||'')}</textarea></label>
 ${novo?'':'<div class="row apagaF"><button type="button" class="btn sm x" id="pgX">Apagar este pagamento</button></div>'}
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar</button></div>`;
 const F=$('#frm'),E=F.elements,fim=()=>{F.oninput=null;$('#dlg').close();render()};$('#fx').onclick=$('#fc').onclick=fim;
 // o que se escreve manda; o que fica em branco calcula-se, à vista
 const conta=()=>{const a=E.ano.value,dest=E.destino?.value||'',liq=E.tipo.value==='Liquidação',b=kgDe(entregues(a,dest)),kg=num(E.kg.value)??(b.kg||null),pf=liq?num(E.precoFinal.value):null,ja=sum(pags(a).filter(p=>p.id!==rec.id&&(!dest||!p.destino||nk(p.destino)===nk(dest))).map(p=>num(p.valor)||0));
  let cent=num(E.cent.value),cc=false;if(cent==null&&pf!=null&&kg){cent=Math.round((pf-ja/kg)*1e6)/1e4;cc=true}
  const v=num(E.valor.value),c=cent!=null&&kg?Math.round(cent*kg)/100:null;return{a,dest,liq,b,kg,pf,ja,cent,cc,v,c,valor:v??c}};
 const ver=()=>{const q=conta();$('#pgF').hidden=!q.liq;$('#pgC').hidden=q.liq;E.kg.placeholder=q.b.kg?vir(q.b.kg):'';E.valor.placeholder=q.c!=null?vir(q.c):'';E.cent.placeholder=q.cc?vir(q.cent):'';
  $('#pgN').textContent=[q.kg&&num(E.kg.value)==null?`Conta com os ${fn(q.kg,0)} kg entregues em ${q.a}${q.b.sem?`; há ${q.b.sem===1?'1 entrega':q.b.sem+' entregas'} sem peso, por isso pode faltar`:''}.`:'',q.cc?`Já recebeu ${eur(q.ja)}: faltam ${cts(q.cent)}.`:'',q.c!=null?`${cts(q.cent)} × ${fn(q.kg,0)} kg = ${eur(q.c)}${q.v==null?' (calculado). Se recebeu outro valor, escreva-o.':''}`:'',q.v!=null&&q.c!=null&&Math.abs(q.v-q.c)>=.01?`Recebeu ${eur(Math.abs(q.v-q.c))} ${q.v>q.c?'a mais':'a menos'} do que a conta: fica o que escreveu.`:''].filter(Boolean).join(' ')};
 F.oninput=ver;ver();F.querySelectorAll('[data-cent]').forEach(x=>x.onclick=()=>{E.cent.value=x.dataset.cent;ver()});
 if($('#pgX'))$('#pgX').onclick=()=>{fim();del('pagamentos',rec.id)};
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;const q=conta(),o={...rec,ano:q.a,data:E.data.value,tipo:E.tipo.value,cent:q.cent,kg:q.kg,valor:q.valor,notas:E.notas.value.trim()};
  for(const[k,v]of[['calc',q.v==null&&q.c!=null?1:null],['precoFinal',q.pf],['destino',q.dest]])if(v)o[k]=v;else delete o[k];
  F.oninput=null;$('#dlg').close();await put('pagamentos',o);toast(o.valor==null?'Guardado: falta o valor':`${o.tipo==='Liquidação'?'Liquidação':'Pagamento'} de ${eur(o.valor)} guardado`)};
 $('#dlg').showModal()}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-pag]');if(!b)return;const[k,a]=b.dataset.pag.split(':'),x=k==='novo'?{}:S.pagamentos.get(k);if(x)openPagamento(x,a)});
