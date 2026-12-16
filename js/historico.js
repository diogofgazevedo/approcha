// Histórico do caderno de campo: os Excel de 2016 a 2026 lidos de uma vez.
//
// O ficheiro `dados/historico.json` traz os tratamentos já limpos (parcelas pelo nome, doses
// por hectolitro, estados fenológicos na escala da APAS) mas nada entra na base de dados sem
// o utilizador ver primeiro o que vai ser criado. A importação corre no aparelho, com a sessão
// de quem está a usar a app — daqui não se escreve na base de dados de outra maneira.
//
// O que já lá estiver não se repete: um tratamento é o mesmo quando tem a mesma data e os
// mesmos produtos. Os adubos e adjuvantes que faltarem ficam criados em "Adubos e adjuvantes",
// e os fitofármacos são ligados ao catálogo da DGAV pelo APV sempre que o nome o permite —
// os que já não estão autorizados ficam na mesma, com o nome como foi escrito no caderno.
import {$,esc,fdate,fn,uid} from './util.js';
import {DB,all,del,putMany} from './dados.js';
import {catByName,loadCat} from './tratamentos.js';
import {toast} from './main.js';

const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
const chave=t=>t.data+'|'+(t.produtos||[]).map(p=>fold(p.nome)).sort().join('+');

let H=null;
async function carregar(){
 if(H)return H;
 const r=await fetch('dados/historico.json',{cache:'no-store'});
 if(!r.ok)throw new Error('ficheiro não encontrado ('+r.status+')');
 H=await r.json();
 if(H._formato!=='approcha-historico')throw new Error('ficheiro com outro formato');
 return H;
}

// o que falta criar, parcela a parcela e produto a produto
function plano(H){
 const PM=new Map(all('parcelas').map(p=>[fold(p.nome),p]));
 const IM=new Map(all('insumos').map(p=>[fold(p.nome),p]));
 // o que já foi importado antes é substituído, por isso só conta como repetido o que foi escrito à mão
 const jaT=new Set(all('tratamentos').filter(x=>!x.hist).map(chave));
 const jaC=new Set(all('calibres').filter(c=>!c.hist).map(c=>c.data+'|'+c.parcela));
 const semP=new Map(),novos=[],repet=[];
 for(const t of H.tratamentos){
  const ids=[];
  for(const n of t.parcelas){const p=PM.get(fold(n));if(p)ids.push(p.id);else semP.set(n,(semP.get(n)||0)+1)}
  if(jaT.has(chave(t))){repet.push(t);continue}
  if(ids.length)novos.push({...t,ids});
 }
 const adu=H.adubos.filter(a=>!IM.has(fold(a.nome)));
 const cal=[];
 for(const c of H.calibres){
  for(const n of c.parcelas){const p=PM.get(fold(n));
   if(p&&!jaC.has(c.data+'|'+p.id))cal.push({...c,pid:p.id})}
 }
 const fito=new Set(),hist=new Set();
 for(const t of novos)for(const p of t.produtos){
  if(p.tipo!=='fito')continue;(p.hist?hist:fito).add(p.nome)}
 const antes={t:all('tratamentos').filter(x=>x.hist).length,c:all('calibres').filter(x=>x.hist).length};
 return {novos,repet,adu,cal,semP,fito:[...fito],hist:[...hist],PM,IM,antes};
}

function recTrat(t,PM,IM){
 const area=+t.ids.reduce((s,id)=>{const p=[...PM.values()].find(x=>x.id===id);return s+(+(p?.area||0)||0)},0).toFixed(2);
 const ps=t.produtos.map(p=>{
  const o={nome:p.nome,dose:p.dose,un:p.un};
  if(p.tipo==='fito'){
   const c=catByName(p.nome,p.sid);
   if(c){o.sid=c.id;if(c.subst)o.subst=c.subst}
   else if(p.subst)o.subst=p.subst;
   if(p.hist)o.hist=1;
  }else{
   o.tp='adubo';const i=IM.get(fold(p.nome));if(i)o.pid=i.id;
  }
  if(p.orig)o.nota=p.orig;
  else if(p.nota)o.nota=p.nota;
  return o;
 });
 const n=[];
 if(t.num)n.push('Tratamento n.º '+t.num);
 if(t.notas)n.push(t.notas);
 n.push('Importado do caderno de campo · '+t.fonte);
 return {id:uid(),data:t.data,parcela:t.ids[0],parcelas:t.ids,
  produto:ps.map(p=>p.nome).join(' + ').slice(0,160),produtos:ps,
  alvo:'',calda:t.calda||null,area:area||null,estado:'Realizado',
  estadoFen:t.estadoFen||'',hora:'',operador:'',equip:'',is:null,
  notas:n.join(' · ').slice(0,900),hist:1,_upd:Date.now()};
}

// Gravar em lote: no site vai pela importação do bd.js (upsert de 20 em 20, dá erro se falhar),
// que é bem mais rápida e mais segura do que gravar documento a documento.
async function gravar(c,recs,prog){
 if(!recs.length)return;
 if(DB?.importar)await DB.importar(recs.map(d=>({colecao:c,id:d.id,dados:d})),prog);
 else await putMany(c,recs);
}

// Substituir: só se apaga o que esta importação criou (hist:1), nunca um registo escrito à mão.
async function apagar(P){
 const T=all('tratamentos').filter(x=>x.hist),C=all('calibres').filter(x=>x.hist);
 let i=0;
 for(const x of T.concat(C)){const c=x.diam!==undefined?'calibres':'tratamentos';
  await del(c,x.id);if(++i%25===0)toast('A apagar o que estava… '+i+' de '+(T.length+C.length))}
 return T.length+C.length;
}

async function importar(P,comCal,subst){
 if(subst)await apagar(P);
 const ins=P.adu.map(a=>{const o={id:uid(),nome:a.nome,cat:a.cat||'Outro',
   notas:'Criado na importação do histórico do caderno de campo'+(a.comp?'':' — falta a composição do rótulo'),_upd:Date.now()};
  for(const k of ['comp','n','p','k','ca','mg','b'])if(a[k]!==undefined)o[k]=a[k];
  return o});
 if(ins.length){await gravar('insumos',ins);for(const i of ins)P.IM.set(fold(i.nome),i)}
 const T=P.novos.map(t=>recTrat(t,P.PM,P.IM));
 await gravar('tratamentos',T,(i,n)=>toast('A importar… '+i+' de '+n));
 let nc=0;
 if(comCal&&P.cal.length){
  const C=P.cal.map(c=>({id:uid(),data:c.data,parcela:c.pid,diam:c.diam,notas:c.notas,hist:1,_upd:Date.now()}));
  await gravar('calibres',C);nc=C.length;
 }
 return {t:T.length,i:ins.length,c:nc};
}

async function openHist(){
 $('#frm').innerHTML='<h2>Importar histórico do caderno</h2><p class="note">A ler o ficheiro…</p>';
 $('#dlg').showModal();
 let P;
 try{await loadCat();await carregar();P=plano(H)}
 catch(e){$('#frm').innerHTML=`<h2>Importar histórico do caderno</h2>
  <p class="note">Não consegui ler <code>dados/historico.json</code>: ${esc(e.message||'erro')}.</p>
  <div class="row qbt"><button type="button" class="btn" id="fc">Fechar</button></div>`;
  $('#fc').onclick=()=>$('#dlg').close();return}
 const ds=P.novos.map(t=>t.data).sort();
 const linha=(a,b)=>`<tr><td>${a}</td><td class="n">${b}</td></tr>`;
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Importar histórico do caderno</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">Os cadernos de campo de 2016 a 2026, lidos dos ficheiros Excel. Nada é gravado sem carregar em Importar, e o que já estiver na app não se repete.</p>
 <table><tbody>
 ${linha('Tratamentos a criar','<b>'+P.novos.length+'</b>')}
 ${ds.length?linha('Período',fdate(ds[0])+' a '+fdate(ds[ds.length-1])):''}
 ${linha('Linhas de produto',P.novos.reduce((s,t)=>s+t.produtos.length,0))}
 ${linha('Fitofármacos reconhecidos na DGAV',P.fito.length)}
 ${linha('Produtos que já não constam da DGAV',P.hist.length)}
 ${linha('Adubos e adjuvantes a criar',P.adu.length)}
 ${P.repet.length?linha('Já existiam na app (saltados)',P.repet.length):''}
 </tbody></table>
 ${P.hist.length?`<p class="note" style="margin-top:8px">Sem ficha na DGAV de hoje, ficam com o nome como foi escrito: ${esc(P.hist.slice(0,14).join(', '))}${P.hist.length>14?'…':''}</p>`:''}
 ${P.semP.size?`<p class="note" style="color:var(--warn)">Parcelas que não encontrei na app: ${esc([...P.semP.keys()].join(', '))}. Esses tratamentos ficam de fora.</p>`:''}
 ${P.cal.length?`<label class="row" style="gap:8px;align-items:center;margin:10px 0"><input type="checkbox" id="hcCal" checked style="min-height:0;width:auto"> Criar também as ${P.cal.length} medições de calibre anotadas nos tratamentos</label>`:''}
 ${P.antes.t?`<p class="note" style="margin-top:8px"><b>${P.antes.t} tratamentos${P.antes.c?' e '+P.antes.c+' calibres':''}</b> já tinham sido importados e vão ser substituídos por esta leitura. Os registos escritos à mão não se tocam.</p>`:''}
 <div class="row qbt" style="margin-top:12px"><button type="button" class="btn" id="fc">Cancelar</button><button type="button" class="btn p" id="fs"${P.novos.length?'':' disabled'}>Importar</button></div>`;
 const close=()=>$('#dlg').close();
 $('#fx').onclick=close;$('#fc').onclick=close;
 $('#fs').onclick=async()=>{
  $('#fs').disabled=true;$('#fs').textContent='A importar…';
  try{const r=await importar(P,$('#hcCal')?.checked,P.antes.t>0);
   close();toast(r.t+' tratamentos, '+r.i+' adubos e '+r.c+' calibres importados');
   location.hash='#tratamentos';
  }catch(e){console.error(e);toast('Erro ao importar: '+(e?.message||e?.code||'erro'))}
 };
}
export {openHist,carregar,plano};
