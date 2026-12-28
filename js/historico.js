// Histórico do caderno de campo: os Excel de 2016 a 2026 lidos de uma vez.
//
// Trabalho feito: os 455 tratamentos entraram na app a 16-12-2026, as produções a seguir e, a
// 17-12-2026, as séries de calibre de frutos marcados e a fertirrega de 2023. O botão «Ver o que
// há para importar» está nas Definições (`#bHist` no main.js) e pode-se carregar as vezes que for
// preciso. O que esta importação criou fica marcado com `hist:1`.
//
// O ficheiro `historico.json` (privado: nem no site nem no repositório; escolhe-se no aparelho) traz os tratamentos já limpos (parcelas pelo nome, doses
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
import {catHist,loadCat} from './tratamentos.js';
import {toast} from './main.js';
import {unidadeDaNota} from './unidades.js';

const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
// O mesmo pomar tem mais do que um nome: o do caderno e o que está na app, que pode ter sido
// mudado depois. Procura-se pelo nome, pelos nomes antigos e, em último caso, por um nome
// parecido (uma ou duas letras de diferença, e só se não houver dúvida sobre qual é).
const APELIDOS=[['barroncao','montes claros','barrancao'],['terra do poco','casal novo'],
 ['casal','casal velho'],['pomar do americo','pomar americo','americo'],['agua tinta']];
const dist=(a,b)=>{if(a===b)return 0;const m=a.length,n=b.length;if(Math.abs(m-n)>2)return 9;
 let v=Array.from({length:n+1},(_,j)=>j);
 for(let i=1;i<=m;i++){let p=v[0];v[0]=i;
  for(let j=1;j<=n;j++){const t=v[j];v[j]=Math.min(v[j]+1,v[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}
 return v[n]};
function acharParc(nome,PL,aprox){
 const f=fold(nome);
 let p=PL.find(x=>fold(x.nome)===f);
 if(p)return p;
 const g=APELIDOS.find(l=>l.includes(f));
 if(g){p=PL.find(x=>g.includes(fold(x.nome)));
  if(p){aprox&&aprox.set(nome,p.nome);return p}}
 const c=PL.filter(x=>dist(fold(x.nome),f)<=2);
 if(c.length===1){aprox&&aprox.set(nome,c[0].nome);return c[0]}
 return null;
}
// A chave de um tratamento é a data, as parcelas e os produtos: o mesmo dia pode ter dois
// tratamentos, em pomares diferentes e com misturas diferentes.
const chave=(t,ids)=>t.data+'|'+[...(ids||t.parcelas||[])].sort().join(',')+'|'+
 (t.produtos||[]).map(p=>fold(p.nome)).sort().join('+');

// A chave de uma produção: uma entrega é a data, a parcela e o n.º do recibo (no mesmo dia
// pode haver duas entregas da mesma parcela); um total de ano é o ano e a parcela.
const chaveP=x=>x.data+'|'+x.parcela+'|'+(x.rec||'ano');
const chaveA=x=>x.data+'|'+x.parcela+'|'+fold(x.adubo||'');

let H=null;
async function carregar(){
 if(H)return H;
 const r=await fetch('dados/historico.json',{cache:'no-store'});
 if(r.status===404)throw new Error('deixou de ser publicado no site, por privacidade. O que já foi importado continua na app');
 if(!r.ok)throw new Error('erro '+r.status);
 return aceitar(await r.json());
}
// O mesmo ficheiro, escolhido no aparelho: lê-se aqui e não se envia para lado nenhum.
function aceitar(j){
 if(j?._formato!=='approcha-historico'||!['tratamentos','calibres','adubos'].every(k=>Array.isArray(j[k])))throw new Error('este ficheiro não é o histórico da AppRocha');
 return H=j;
}

// O que falta criar e o que sobra. A importação é feita por diferença, não por repetição:
// cria o que não está lá, apaga o que uma importação anterior criou e já não existe no ficheiro,
// e deixa em paz tudo o que foi escrito à mão. Assim pode-se carregar as vezes que for preciso.
function plano(H){
 const PL=all('parcelas'),aprox=new Map();
 const PM=new Map(PL.map(p=>[fold(p.nome),p]));
 const IM=new Map(all('insumos').map(p=>[fold(p.nome),p]));
 const TT=all('tratamentos'),CC=all('calibres'),PP=all('producoes');
 const jaT=new Map(TT.map(x=>[chave(x),x]));
 const jaC=new Map(CC.map(c=>[c.data+'|'+c.parcela,c]));
 const jaP=new Map(PP.map(x=>[chaveP(x),x]));
 const semP=new Map(),novos=[],repet=[],vivos=new Set(),vivosC=new Set();
 for(const t of H.tratamentos){
  const ids=[];
  for(const n of t.parcelas){const p=acharParc(n,PL,aprox);if(p)ids.push(p.id);else semP.set(n,(semP.get(n)||0)+1)}
  if(!ids.length)continue;
  const k=chave(t,ids);vivos.add(k);
  if(jaT.has(k)){repet.push(t);continue}
  novos.push({...t,ids});
 }
 const adu=H.adubos.filter(a=>!IM.has(fold(a.nome)));
 // Adubos que já estão na app mas sem composição: as fichas dos fabricantes chegaram depois da
 // primeira importação, por isso completa-se o que estiver **vazio** — nunca o que o utilizador
 // escreveu, que é o que ele viu no rótulo. Também é por diferença: repete-se à vontade.
 const aduU=[];
 for(const a of H.adubos){
  const i=IM.get(fold(a.nome));if(!i)continue;
  const pat={};
  for(const k of ['comp','fab','dens','teor','n','p','k','ca','mg','b'])
   if(a[k]!==undefined&&a[k]!==''&&(i[k]===undefined||i[k]===''||i[k]===null))pat[k]=a[k];
  // a nota automática da importação pode dar lugar à da ficha; uma nota escrita pelo utilizador não
  if(a.notas&&a.notas!==i.notas&&(!i.notas||/^Criado na importação do histórico/.test(i.notas)))pat.notas=a.notas;
  if(Object.keys(pat).length)aduU.push({id:i.id,nome:i.nome,pat});
 }
 const cal=[];
 for(const c of H.calibres){
  for(const n of c.parcelas){const p=acharParc(n,PL,aprox);if(!p)continue;
   const k=c.data+'|'+p.id;vivosC.add(k);
   if(!jaC.has(k))cal.push({...c,pid:p.id})}
 }
 // produções: as entregas de fruta de 2026 e os totais por ano dos mapas de produção
 const prod=[],vivosP=new Set();
 for(const x of (H.producoes||[])){
  const p=acharParc(x.parcela,PL,aprox);if(!p){semP.set(x.parcela,(semP.get(x.parcela)||0)+1);continue}
  const k=chaveP({...x,parcela:p.id});vivosP.add(k);
  if(!jaP.has(k))prod.push({...x,pid:p.id});
 }
 // fertirrega: uma adubação por data, parcela e produto
 const AA=all('adubacoes'),jaA=new Map(AA.map(x=>[chaveA(x),x])),adb=[],vivosA=new Set();
 for(const x of (H.adubacoes||[])){
  const p=acharParc(x.parcela,PL,aprox);if(!p){semP.set(x.parcela,(semP.get(x.parcela)||0)+1);continue}
  const k=chaveA({...x,parcela:p.id});vivosA.add(k);
  if(!jaA.has(k))adb.push({...x,pid:p.id});
 }
 // o que uma importação anterior criou e já não corresponde a nada no ficheiro
 const sobram=TT.filter(x=>x.hist&&!vivos.has(chave(x)))
  .concat(CC.filter(c=>c.hist&&!vivosC.has(c.data+'|'+c.parcela)))
  .concat(PP.filter(x=>x.hist&&!vivosP.has(chaveP(x))))
  .concat(AA.filter(x=>x.hist&&!vivosA.has(chaveA(x))));
 const fito=new Set(),hist=new Set();
 for(const t of novos)for(const p of t.produtos){
  if(p.tipo!=='fito')continue;(p.hist?hist:fito).add(p.nome)}
 const antes={t:TT.filter(x=>x.hist).length,c:CC.filter(x=>x.hist).length,p:PP.filter(x=>x.hist).length,a:AA.filter(x=>x.hist).length};
 return {novos,repet,adu,aduU,cal,prod,adb,sobram,semP,aprox,fito:[...fito],hist:[...hist],PM,IM,antes};
}

function recTrat(t,PM,IM){
 const area=+t.ids.reduce((s,id)=>{const p=[...PM.values()].find(x=>x.id===id);return s+(+(p?.area||0)||0)},0).toFixed(2);
 const ps=t.produtos.map(p=>{
  const o={nome:p.nome,dose:p.dose,un:p.un};
  if(p.tipo==='fito'){
   const c=catHist(p.nome,p.sid);
   if(p.sid)o.sid=p.sid;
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

// Gravar em lote, com nova tentativa: a ligação do telemóvel no pomar falha a meio, e um lote
// que se perca não pode levar o resto atrás — se falhar três vezes seguidas é que se desiste.
async function gravar(c,recs,prog){
 if(!recs.length)return 0;
 if(!DB?.importar){await putMany(c,recs);return recs.length}
 let n=0;
 for(let i=0;i<recs.length;i+=20){
  const lote=recs.slice(i,i+20).map(d=>({colecao:c,id:d.id,dados:d}));
  for(let tent=1;;tent++){
   try{await DB.importar(lote);break}
   catch(e){if(tent>=3)throw e;await new Promise(r=>setTimeout(r,700*tent))}
  }
  n+=lote.length;prog&&prog(n,recs.length);
 }
 return n;
}

// Apagar só o que uma importação anterior criou e já não existe nesta leitura do caderno.
// Um registo escrito à mão nunca é apagado, mesmo que o ficheiro não o tenha.
async function apagar(L){
 let i=0;
 for(const x of L){await del(x.adubo!==undefined?'adubacoes':x.diam!==undefined?'calibres':x.kg!==undefined?'producoes':'tratamentos',x.id);
  if(++i%20===0)toast('A limpar o que já não existe… '+i+' de '+L.length)}
 return L.length;
}

async function importar(P,comCal){
 const ins=P.adu.map(a=>{const o={id:uid(),nome:a.nome,cat:a.cat||'Outro',hist:1,
   notas:'Criado na importação do histórico do caderno de campo'+(a.comp?'':' — falta a composição do rótulo'),_upd:Date.now()};
  for(const k of ['comp','fab','dens','teor','n','p','k','ca','mg','b'])if(a[k]!==undefined)o[k]=a[k];
  if(a.notas)o.notas=a.notas;
  return o});
 if(ins.length){await gravar('insumos',ins);for(const i of ins)P.IM.set(fold(i.nome),i)}
 let nu=0;
 if(P.aduU?.length){
  const UP=P.aduU.map(u=>({...P.IM.get(fold(u.nome)),...u.pat,_upd:Date.now()}));
  nu=await gravar('insumos',UP,(i,n)=>toast('A completar os adubos… '+i+' de '+n));
  for(const o of UP)P.IM.set(fold(o.nome),o);
 }
 const T=P.novos.map(t=>recTrat(t,P.PM,P.IM));
 const nt=await gravar('tratamentos',T,(i,n)=>toast('A importar… '+i+' de '+n));
 let nc=0;
 if(comCal&&P.cal.length){
  const C=P.cal.map(c=>({id:uid(),data:c.data,parcela:c.pid,diam:c.diam,notas:c.notas,hist:1,_upd:Date.now()}));
  nc=await gravar('calibres',C);
 }
 let np=0;
 if(P.prod.length){
  const PR=P.prod.map(x=>({id:uid(),data:x.data,parcela:x.pid,kg:x.kg,
   ...(x.palotes?{palotes:x.palotes}:{}),...(x.rec?{rec:x.rec}:{}),...(x.tipo==='ano'?{tot:1}:{}),
   notas:x.tipo==='ano'?'Produção total de '+x.ano+' · mapa de produção':'Entrega de fruta'+(x.rec?' · recibo '+x.rec:''),
   hist:1,_upd:Date.now()}));
  np=await gravar('producoes',PR,(i,n)=>toast('A importar produções… '+i+' de '+n));
 }
 let na=0;
 if(P.adb.length){
  const AD=P.adb.map(x=>({id:uid(),data:x.data,parcela:x.pid,adubo:x.adubo,tipo:x.tipo||'Fertirrega',
   ...(x.qtd!==undefined?{qtd:x.qtd}:{}),...(unidadeDaNota(x)?{un:unidadeDaNota(x)}:{}),notas:x.notas||'',hist:1,_upd:Date.now()}));
  na=await gravar('adubacoes',AD,(i,n)=>toast('A importar a fertirrega… '+i+' de '+n));
 }
 const nf=P.sobram.length?await apagar(P.sobram):0;
 return {t:nt,i:ins.length,u:nu,c:nc,p:np,a:na,f:nf};
}

async function openHist(){
 $('#frm').innerHTML='<h2>Importar histórico do caderno</h2><p class="note">A ler o ficheiro…</p>';
 $('#dlg').showModal();
 let P;
 try{await loadCat();await carregar();P=plano(H)}
 catch(e){$('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Importar histórico do caderno</h2><button type="button" class="btn sm" id="fc">Fechar</button></div>
  <p>O ficheiro do histórico ${esc(e.message||'não se conseguiu ler')}.</p>
  <p class="note">Para importar outra vez, escolha o <code>historico.json</code> guardado no seu computador. É lido neste aparelho e mostra primeiro o que vai criar.</p>
  <label class="btn" style="display:inline-flex;align-items:center;cursor:pointer">Escolher ficheiro<input type="file" id="hFich" accept=".json,application/json" style="position:absolute;opacity:0;width:1px;height:1px"></label>
  <p class="note" id="hErro" role="alert"></p>`;
  $('#fc').onclick=()=>$('#dlg').close();
  $('#hFich').onchange=async ev=>{const f=ev.target.files[0];if(!f)return;
   try{aceitar(JSON.parse(await f.text()))}catch(x){H=null;$('#hErro').textContent='Não serve: '+(x instanceof SyntaxError?'o ficheiro não é um JSON válido':x.message)+'.';return}
   $('#dlg').close();openHist()};
  return}
 const ds=P.novos.map(t=>t.data).sort();
 const linha=(a,b)=>`<tr><td>${a}</td><td class="n">${b}</td></tr>`;
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Importar histórico do caderno</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">Os cadernos de campo de 2016 a 2026, lidos dos ficheiros Excel. Nada é gravado sem carregar em Importar, e o que já estiver na app não se repete.</p>
 <table><tbody>
 ${linha('No ficheiro do caderno',H.tratamentos.length+' tratamentos · '+(H.gerado||'')) }
 ${linha('Tratamentos a criar','<b>'+P.novos.length+'</b>')}
 ${P.sobram.length?linha('A apagar (de uma importação anterior)',P.sobram.length):''}
 ${ds.length?linha('Período',fdate(ds[0])+' a '+fdate(ds[ds.length-1])):''}
 ${linha('Linhas de produto',P.novos.reduce((s,t)=>s+t.produtos.length,0))}
 ${linha('Fitofármacos reconhecidos na DGAV',P.fito.length)}
 ${linha('Produtos que já não constam da DGAV',P.hist.length)}
 ${linha('Adubos e adjuvantes a criar',P.adu.length)}
 ${P.aduU.length?linha('Adubos a completar com a composição do rótulo',P.aduU.length):''}
 ${P.repet.length?linha('Já existiam na app (saltados)',P.repet.length):''}
 ${linha('Medições de calibre a criar',P.cal.length)}
 ${linha('Adubações de fertirrega a criar',P.adb.length)}
 ${linha('Produções a criar','<b>'+P.prod.length+'</b>'+(P.prod.length?' <span class="note">('+P.prod.filter(x=>x.tipo==='entrega').length+' entregas de fruta e '+P.prod.filter(x=>x.tipo==='ano').length+' totais por ano)</span>':''))}
 </tbody></table>
 ${P.hist.length?`<p class="note" style="margin-top:8px">Sem ficha na DGAV de hoje, ficam com o nome como foi escrito: ${esc(P.hist.slice(0,14).join(', '))}${P.hist.length>14?'…':''}</p>`:''}
 ${P.aprox.size?`<p class="note" style="margin-top:8px">Nomes do caderno ligados à parcela da app: ${esc([...P.aprox].map(([a,b])=>a+' → '+b).join(' · '))}.</p>`:''}
 ${P.semP.size?`<p class="note" style="color:var(--warn)">Parcelas que não encontrei na app: <b>${esc([...P.semP.keys()].join(', '))}</b> — ficam de fora ${[...P.semP.values()].reduce((x,y)=>x+y,0)} tratamentos, e os outros entram sem essa parcela. Na app estão: ${esc(all('parcelas').map(x=>x.nome).join(', '))}. Se for a mesma com outro nome, mude o nome na página das Parcelas e importe outra vez.</p>`:''}
 ${P.cal.length?`<label class="row" style="gap:8px;align-items:center;margin:10px 0"><input type="checkbox" id="hcCal" checked style="min-height:0;width:auto"> Criar também as ${P.cal.length} medições de calibre anotadas nos tratamentos</label>`:''}
 ${P.antes.t?`<p class="note" style="margin-top:8px">Já lá estão <b>${P.antes.t} tratamentos${P.antes.c?', '+P.antes.c+' calibres':''}${P.antes.p?', '+P.antes.p+' produções':''}${P.antes.a?' e '+P.antes.a+' adubações':''}</b> desta mesma origem: só se cria o que falta${P.sobram.length?` e apagam-se <b>${P.sobram.length}</b> que já não existem nesta leitura`:''}. Os registos escritos à mão não se tocam.</p>`:''}
 ${P.antes.t?`<p class="note" style="margin-top:10px">A app não vê o que se perdeu pelo caminho: se um documento ficou por gravar no servidor, ela continua a mostrá-lo aqui. <b>Gravar outra vez</b> volta a enviar os ${P.antes.t} tratamentos${P.antes.c?' e '+P.antes.c+' calibres':''} do caderno — grava por cima dos mesmos, não duplica nada.</p>`:''}
 <div class="row qbt" style="margin-top:12px"><button type="button" class="btn" id="fc">Cancelar</button>
 ${P.antes.t?`<button type="button" class="btn" id="fr">Gravar outra vez</button>`:''}
 <button type="button" class="btn p" id="fs"${P.novos.length||P.sobram.length||P.cal.length||P.adu.length||P.aduU.length||P.prod.length||P.adb.length?'':' disabled'}>Importar</button></div>`;
 const close=()=>$('#dlg').close();
 $('#fx').onclick=close;$('#fc').onclick=close;
 $('#fs').onclick=async()=>{
  $('#fs').disabled=true;$('#fs').textContent='A importar…';
  try{const r=await importar(P,$('#hcCal')?.checked);
   close();toast(r.t+' tratamentos, '+r.i+' adubos'+(r.u?' ('+r.u+' completados)':'')+', '+r.c+' calibres, '+r.p+' produções e '+r.a+' adubações importados'+(r.f?', '+r.f+' apagados':''));
   location.hash='#tratamentos';
  }catch(e){console.error(e);toast('Erro ao importar: '+(e?.message||e?.code||'erro'))}
 };
 // Reenviar tudo: a gravação é um upsert pelo id, por isso repeti-la é seguro e põe o servidor
 // a par do que a app mostra, seja qual for o documento que se perdeu.
 $('#fr')&&($('#fr').onclick=async()=>{
  const bt=$('#fr');bt.disabled=true;bt.textContent='A gravar…';
  const T=all('tratamentos').filter(x=>x.hist),C=all('calibres').filter(x=>x.hist),PR=all('producoes').filter(x=>x.hist);
  try{await gravar('tratamentos',T,(i,n)=>toast('A gravar… '+i+' de '+n));
   await gravar('calibres',C);await gravar('producoes',PR);
   close();toast(T.length+' tratamentos, '+C.length+' calibres e '+PR.length+' produções gravados outra vez');
  }catch(e){console.error(e);bt.disabled=false;bt.textContent='Gravar outra vez';
   toast('Erro ao gravar: '+(e?.message||e?.code||'erro'))}
 });
}
export {openHist,carregar,plano};
