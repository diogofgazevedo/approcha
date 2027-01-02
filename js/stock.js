// Stock de fitofármacos, adubos e material.
// Entradas: faturas (PDF, foto lida no telemóvel com Tesseract, ou texto colado) ou à mão; contagens acertam o stock.
// Saídas: calculadas dos tratamentos, fertirregas e adubações realizados, a partir da primeira entrada de cada produto.
import {mais,$,esc,fdate,fn,num,today,uid,vir} from './util.js';
import {quantidade,unidadeEfetiva} from './unidades.js';
import {S,all,put,putTodos,del} from './dados.js';
import {areaProduto,porApurar,TN,FN,libOf,insOf,qtyOf,fertTot,fold,campOf,campLbl,campNow,CAT,loadCat,libFromCat,catByName,libFito,prodLib,insLib} from './tratamentos.js';
import {aReal,pdfLines,loadJs,numPT} from './parcelas.js';
import {render,toast,emptyBox} from './main.js';
import {setCurMod} from './registos.js';
import {blocoFotos,limparFotos} from './fotos.js';
import {MOD} from './util.js';

const UNS=['L','kg','un'];
const TIPN={produtos:'Fitofármaco',insumos:'Adubo / adjuvante',mat:'Material'};
const baseU=u=>/^(l|lt|lts|litros?)$/i.test(u)?'L':/^(kg|kgs|k)$/i.test(u)?'kg':/^(ml|cc)$/i.test(u)?'mL':/^(g|gr|grs)$/i.test(u)?'g':'un';
const keyNome=k=>{const[t,id]=k.split(':');if(t==='produtos')return S.produtos.get(id)?.nome;if(t==='insumos')return S.insumos.get(id)?.nome;return id};
const libDe=k=>{const[t,id]=k.split(':');return t==='produtos'?S.produtos.get(id):t==='insumos'?S.insumos.get(id):null};
// converter entre L e kg com a densidade do produto (se houver)
// Sem densidade na ficha não se passa de L a kg (nem ao contrário): devolve null, nunca assume 1 kg/L.
function conv(v,de,para,k){if(de===para||!para)return v;const d=num(libDe(k)?.dens);if(!(d>0)){return (de==='L'&&para==='kg')||(de==='kg'&&para==='L')?null:v}if(de==='L'&&para==='kg')return v*d;if(de==='kg'&&para==='L')return v/d;return v}

// Autorização de venda já escrita noutra fatura do mesmo fornecedor; e onde se comprou um produto antes de o aplicar.
export const autDe=f=>f?all('entradas').filter(e=>e.autForn&&fold(e.fornecedor)===fold(f)).sort((a,b)=>String(b.data).localeCompare(String(a.data)))[0]?.autForn||'':'';
export function compraDe(ref,ate){const L=all('entradas').filter(e=>e.tipo!=='acerto'&&e.fornecedor&&e.data<=ate&&(e.linhas||[]).some(l=>l.ref===ref)).sort((a,b)=>b.data.localeCompare(a.data));
 return L.length?{venda:L[0].fornecedor,aut:L[0].autForn||autDe(L[0].fornecedor)}:null}
/* ---------- movimentos ---------- */
function movimentos(){
 const M=[];
 for(const e of all('entradas'))for(const l of e.linhas||[])if(l.ref){const q=num(l.q),b={k:l.ref,d:e.data,u:l.u||'un',id:e.id,hora:e.hora||'',upd:+e._upd||0};
  // sem quantidade não mexe no stock: fica à espera de ser completada na mesma linha
  if(e.tipo==='acerto'&&num(l.contado)!=null){M.push({...b,tipo:'acerto',contado:num(l.contado),vistos:e.vistos||[]});continue}
  M.push(q==null?{...b,tipo:'falta'}:{...b,q,tipo:e.tipo==='acerto'?'acerto':'entrada',preco:num(l.preco)})}
 for(const x0 of all('tratamentos')){const x=TN(x0);if(x.estado!=='Realizado')continue;const calda=+x.calda||0;
  for(const p of x.produtos){const l=libOf(p);if(!l)continue;const q=qtyOf(p,areaProduto(x,p),calda),k=(p.tp?'insumos:':'produtos:')+l.id;
   // com parcelas por confirmar, a quantidade para a área toda é só o máximo que se pode ter gasto
   const b={k,d:x.data,id:x.id,hora:x.hora||'',upd:+x0._upd||0,src:'Tratamento'};
   M.push(q?{...b,q:-q.v,u:q.u,tipo:porApurar(x,p)?'pendente':'saida'}:{...b,tipo:'sem'})}}
 for(const x0 of all('fertirrega')){const x=FN(x0);if(x.estado!=='Realizado')continue;
  for(const a of x.adubos){const l=insOf(a),t=fertTot(a,+x.area||0);if(l&&t)M.push({k:'insumos:'+l.id,d:x.data,id:x.id,hora:x.hora||'',upd:+x0._upd||0,q:-t.v,u:t.u,tipo:'saida',src:'Fertirrega'})}}
 for(const x of all('adubacoes')){const l=insLib().find(i=>fold(i.nome)===fold(x.adubo));const a=aReal(S.parcelas.get(x.parcela)),t=l&&quantidade(x.qtd,unidadeEfetiva(x).un);
  // a unidade é a da própria aplicação; um total não se multiplica pela área
  if(t&&!t.motivo&&(!t.ha||a))M.push({k:'insumos:'+l.id,d:x.data,id:x.id,hora:x.hora||'',upd:+x._upd||0,q:-(t.ha?t.v*a:t.v),u:t.g==='volume'?'L':'kg',tipo:'saida',src:'Adubação'})}
 return M;
}
// stock de cada produto seguido (com pelo menos uma entrada ou contagem)
// Uma contagem é o que estava no armazém: fixa o stock nesse dia, e nada anterior lhe volta a mexer, nem que se complete depois.
// No próprio dia decide a hora, se as duas se souberem; senão, conta como anterior o que já estava registado quando se contou.
const antesDe=(m,c)=>m.hora&&c.hora?m.hora<=c.hora:c.vistos?c.vistos.includes(m.id):true;
function porOrdem(M){
 const C=new Map();for(const m of M)if(m.tipo==='acerto'){const k=m.k+'|'+m.d;C.has(k)?C.get(k).push(m):C.set(k,[m])}
 for(const L of C.values()){L.sort((a,b)=>(a.hora||'').localeCompare(b.hora||'')||a.upd-b.upd);L.forEach((c,i)=>c.pos=2*i+1)}
 for(const m of M)if(m.tipo!=='acerto')m.pos=2*(C.get(m.k+'|'+m.d)||[]).filter(c=>!antesDe(m,c)).length;
 return M.sort((a,b)=>a.d.localeCompare(b.d)||a.pos-b.pos||(a.tipo==='saida')-(b.tipo==='saida'))}
// `sem`: id de uma entrada ou contagem a deixar de fora (a que se está a editar)
function stockTudo(ate,sem){
 const M=movimentos().filter(m=>!sem||m.id!==sem),R=new Map(),c0=campNow?campNow():campOf(today());
 for(const m of M.filter(m=>m.tipo==='entrada'||m.tipo==='acerto').sort((a,b)=>a.d.localeCompare(b.d))){
  if(!R.has(m.k))R.set(m.k,{k:m.k,ini:m.d,u:baseU(m.u)==='mL'?'L':baseU(m.u)==='g'?'kg':baseU(m.u),q:0,ent:0,gasto:0,ult:null,preco:null,ultEnt:null,pend:0,nPend:0,semQ:0,entFalta:0,mexido:0,cont:{}})}
 for(const m of porOrdem(M)){
  const r=R.get(m.k);if(!r||m.d<r.ini&&m.tipo!=='falta'||(ate&&m.d>ate))continue;
  if(m.tipo==='acerto'){
   // as contagens antigas só guardaram a diferença para o que a app dizia, com o que estava por confirmar já descontado
   const v=m.contado!=null?conv(m.contado,m.u,r.u,m.k):(q=>q==null?null:r.q-r.pend+q)(conv(m.q,m.u,r.u,m.k));
   if(v==null){r.semConv=(r.semConv||0)+1;continue}
   r.contRever=m.contado==null&&r.mexido>m.upd?m.d:'';
   r.q=v;r.cont[m.id]=Math.round(v*1000)/1000;r.pend=r.nPend=r.semQ=r.entFalta=r.semConv=0;continue}
  r.mexido=Math.max(r.mexido,m.upd);
  if(m.tipo==='falta'){r.entFalta++;continue}if(m.tipo==='sem'){r.semQ++;continue}
  const v=conv(m.q,m.u,r.u,m.k);if(v==null){r.semConv=(r.semConv||0)+1;continue}
  if(m.tipo==='pendente'){r.pend-=v;r.nPend++;continue}
  r.q+=v;
  if(m.tipo==='entrada'){r.ent+=v;if(m.preco!=null)r.preco=m.preco;r.ultEnt=m.d}
  if(m.tipo==='saida'){if(campOf(m.d)===c0)r.gasto-=v;r.ult=-v}}
 for(const r of R.values()){r.nome=keyNome(r.k)||'(produto removido)';r.tipo=r.k.split(':')[0];r.q=Math.round(r.q*1000)/1000;r.pend=Math.round(r.pend*1000)/1000;
  // o que está por confirmar: nunca se dá o stock por certo com isto em aberto
  r.duvida=!!(r.contRever||r.nPend||r.semQ||r.entFalta||r.semConv);
  r.estado=r.q<=0.0005?2:r.ult&&r.q<r.ult?1:0}
 return [...R.values()].sort((a,b)=>b.estado-a.estado||a.nome.localeCompare(b.nome,'pt'));
}
const stockBaixo=()=>{try{return stockTudo().filter(r=>r.estado>0)}catch(e){return []}};

// O que os tratamentos e fertirregas planeados vão gastar, face ao que há. Só diz que falta quando sabe as duas coisas; o resto vai em `n`.
export function faltaPlaneado(){
 const P=new Map(),junta=(k,nome,q)=>{const r=P.get(k)||{k,nome,L:[],n:0};q?r.L.push(q):r.n++;P.set(k,r)};
 for(const x0 of all('tratamentos')){const x=TN(x0);if(x.estado==='Planeado')for(const p of x.produtos){if(!p.nome)continue;const l=libOf(p);junta(l?(p.tp?'insumos:':'produtos:')+l.id:'nome:'+fold(p.nome),p.nome,qtyOf(p,areaProduto(x,p),+x.calda||0))}}
 for(const x0 of all('fertirrega')){const x=FN(x0);if(x.estado==='Planeado')for(const a of x.adubos){if(!a.nome)continue;const l=insOf(a);junta(l?'insumos:'+l.id:'nome:'+fold(a.nome),a.nome,fertTot(a,+x.area||0))}}
 if(!P.size)return [];const R=stockTudo();
 return [...P.values()].map(r=>{const s=R.find(s=>s.k===r.k);if(!s)return{...r,sem:true};const V=r.L.map(q=>conv(q.v,q.u,s.u,r.k));r.n+=V.filter(v=>v==null).length;const pede=V.reduce((a,v)=>a+(v||0),0),ha=Math.max(0,s.q);return{...r,u:s.u,pede,ha,falta:pede-ha>.0005?pede-ha:0,duvida:s.duvida}})}
/* ---------- página ---------- */
const fq=(v,u)=>fn(v,Math.abs(v)<10?2:1)+' '+u;
function vFalta(){const L=faltaPlaneado();if(!L.length)return'';const F=L.filter(r=>r.falta),I=L.filter(r=>!r.falta&&(r.sem||r.n||r.duvida));
 return `<div class="card sec" id="stFalta"><h2>Para o que está planeado</h2>${F.length?`<div class="stki">${F.map(r=>`<div class="stkr e2"><div><b>${esc(r.nome)}</b></div><div class="stkq">faltam ${fq(r.falta,r.u)}</div><div class="stkm">precisa de ${fq(r.pede,r.u)}, há ${fq(r.ha,r.u)}${r.n?' · e há uma dose por confirmar':''}${r.duvida?' · stock por confirmar':''}</div><div><span class="tag t2">Comprar</span></div></div>`).join('')}</div>`:''}
 ${I.length?`<p class="note">Não sei se chega: ${esc(I.map(r=>r.nome+(r.sem?' (sem entradas no stock)':r.n?' (quantidade por confirmar)':' (stock por confirmar)')).join(', '))}.</p>`:F.length?'':'<p class="note">O que há chega para tudo.</p>'}</div>`}
function vStock(){
 setCurMod(MOD.entradas);loadCat();
 const R=stockTudo(),E=all('entradas').sort((a,b)=>(b.data||'').localeCompare(a.data||''));
 const tag=r=>r.estado===2?'<span class="tag t2">Acabou</span>':r.estado===1?'<span class="tag t1">Baixo</span>':r.duvida?'<span class="tag t1">Por confirmar</span>':'<span class="tag t0">OK</span>';
 const duv=r=>[r.contRever?`contagem de ${fdate(r.contRever)} por rever: houve registos anteriores a ela gravados depois. Abra-a e guarde o valor contado`:'',r.nPend?`até ${fq(r.pend,r.u)} por confirmar (${r.nPend===1?'1 aplicação':r.nPend+' aplicações'} sem parcelas confirmadas)`:'',r.semQ?(r.semQ===1?'1 aplicação':r.semQ+' aplicações')+' sem quantidade apurada':'',r.entFalta?(r.entFalta===1?'1 entrada':r.entFalta+' entradas')+' com a quantidade por confirmar':'',r.semConv?(r.semConv===1?'1 movimento':r.semConv+' movimentos')+' sem densidade para converter':''].filter(Boolean).join(' · ');
 const tot=e=>(e.linhas||[]).reduce((s,l)=>s+(num(l.q)!=null&&num(l.preco)!=null?num(l.q)*num(l.preco):0),0);
 return `<div class="top"><div><h1>Stock</h1><p>As faturas dão entrada; os tratamentos, fertirregas e adubações realizados descontam sozinhos.</p></div></div>
 <div class="card sec stk0"><h2>Dar entrada de uma fatura</h2>
  <div class="qgrid stkb">
   <label class="qbtn"><input type="file" accept="image/*" capture="environment" id="stFoto" hidden><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><span>Tirar foto</span></label>
   <label class="qbtn"><input type="file" accept="application/pdf,image/*" id="stFich" hidden><svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6"/></svg><span>PDF ou imagem</span></label>
   <button type="button" class="qbtn" id="stCola"><svg viewBox="0 0 24 24"><path d="M9 4h6v3H9zM7 5H5v16h14V5h-2M8 12h8M8 16h5"/></svg><span>Colar texto</span></button>
   <button type="button" class="qbtn" id="stSoFoto"><svg viewBox="0 0 24 24"><path d="M5 4h14v16H5zM8 8h8M8 12h5M14 17l2 2 4-4"/></svg><span>Só guardar a foto</span></button>
   <button type="button" class="qbtn" id="stMao"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>À mão</span></button>
  </div>
  <div class="note" style="margin:10px 0 0">${mais('A fatura é lida no próprio telemóvel e nada é enviado para fora.','Antes de dar entrada vê e corrige as linhas. Fotos: fatura direita, bem iluminada e a ocupar o ecrã. Também pode copiar o texto com o «Texto ao vivo» (iPhone) ou o Google Lens e escolher «Colar texto».')}</div></div>
 ${vFalta()}
 <div class="card sec"><div class="row" style="justify-content:space-between"><h2>Em stock</h2><button type="button" class="btn sm" id="stCont">Contagem / acertar</button></div>
  ${R.length?`<div class="stki">${R.map(r=>`<div class="stkr e${r.estado}"><div><b>${esc(r.nome)}</b> <span class="note" style="margin:0">${TIPN[r.tipo]||''}</span></div><div class="stkq">${fq(r.q,r.u)}</div>
   <div class="stkm">${r.gasto?'gasto na campanha '+fq(r.gasto,r.u):'sem gastos na campanha'}${r.preco!=null?' · '+fn(r.preco,2)+' €/'+r.u:''}${r.duvida?'<br>'+esc(duv(r)):''}</div><div>${tag(r)}</div></div>`).join('')}</div>
  <p class="note">Cada produto conta a partir da primeira entrada ou contagem. «Baixo»: o que resta não chega para repetir a última aplicação.</p>`
  :'<p class="note">Ainda não há entradas. Dê entrada da primeira fatura ou faça uma contagem do que tem no armazém.</p>'}</div>
 <div class="card sec"><h2>Entradas e contagens</h2>${E.length?`<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Tipo</th><th>Fornecedor</th><th>Fatura</th><th>Produtos</th><th>Total</th><th></th></tr></thead><tbody>
  ${E.map(e=>`<tr><td>${fdate(e.data)}</td><td>${e.tipo==='acerto'?'Contagem':'Entrada'}</td><td>${esc(e.fornecedor||'')}</td><td>${esc(e.fatura||'')}${e.rev?' <span class="tag t1">por completar</span>':''}${mesmaFatura(e).length?' <span class="tag t1">repetida?</span>':''}</td><td>${(e.linhas||[]).map(l=>esc(keyNome(l.ref)||l.nome||'?')+' '+(num(l.contado)!=null?'contado '+fq(num(l.contado),l.u||''):num(l.q)!=null?(e.tipo==='acerto'&&num(l.q)>0?'+':'')+fq(num(l.q),l.u||''):(l.qTxt?'«'+esc(l.qTxt)+'» ':'')+'<span class="tag t1">quantidade por confirmar</span>')).join('<br>')}</td><td>${tot(e)?fn(tot(e),2)+' €'+((e.linhas||[]).some(l=>num(l.q)==null||num(l.preco)==null)?' · parcial':''):'–'}</td>
   <td class="act"><button class="btn sm" data-sted="${esc(e.id)}">Editar</button><button class="btn sm x" data-stdel="${esc(e.id)}" aria-label="Apagar">✕</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="note">Nenhuma ainda.</p>'}</div>`;
}
function afterStock(){
 const ler=async f=>{if(!f)return;await lerFicheiro(f)};
 $('#stFoto').onchange=e=>ler(e.target.files[0]);$('#stFich').onchange=e=>ler(e.target.files[0]);
 $('#stCola').onclick=abrirColar;$('#stSoFoto').onclick=openFatFoto;$('#stMao').onclick=()=>openEntrada({});$('#stCont').onclick=openContagem;
 document.querySelectorAll('[data-sted]').forEach(b=>b.onclick=()=>{const e=S.entradas.get(b.dataset.sted);e.tipo==='acerto'?openContagem(e):openEntrada(e)});
 document.querySelectorAll('[data-stdel]').forEach(b=>b.onclick=()=>{const x=S.entradas.get(b.dataset.stdel);del('entradas',b.dataset.stdel);limparFotos('entradas',x)});
}

/* ---------- ler a fatura ---------- */
async function lerFicheiro(f){
 let txt='';
 try{
  if(/pdf/i.test(f.type)||/\.pdf$/i.test(f.name)){toast('A ler o PDF…');const pages=await pdfLines(f);txt=pages.flat().join('\n');
   if(txt.replace(/\s/g,'').length<40){toast('O PDF não tem texto (é uma imagem): a ler como foto…');txt=await ocr(await pdfImagem(f))}}
  else txt=await ocr(f);
 }catch(e){console.error(e);toast('Não foi possível ler a fatura ('+(e.message||e)+'). Experimente «Colar texto».');return}
 const r=lerTexto(txt);
 if(!r.linhas.length)toast('Não encontrei produtos na fatura: escolha-os à mão');
 openEntrada({data:r.data,fornecedor:r.fornecedor,fatura:r.fatura,linhas:r.linhas},txt);
}
// primeira página do PDF como imagem (PDF digitalizado)
async function pdfImagem(f){
 const lib=window.pdfjsLib,doc=await lib.getDocument({data:new Uint8Array(await f.arrayBuffer())}).promise,pg=await doc.getPage(1),vp=pg.getViewport({scale:2.5});
 const c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;return c;
}
const TESS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let tWorker=null,ocrEtq='a fatura',ocrSay=null;
// img: ficheiro/imagem; etq: o que se está a ler (texto do progresso); pre: prefixo, p. ex. «Foto 2 de 3 · ».
async function ocrMotor(etq='a fatura',pre='',prog=null){
 ocrSay=prog||((t)=>aviso(t));ocrSay(pre+'A preparar a leitura (só da primeira vez demora, descarrega ~5 MB)…');
 await loadJs(TESS);ocrEtq=pre+'A ler '+etq;
 if(!tWorker)tWorker=await window.Tesseract.createWorker('por',1,{logger:m=>{if(m.status==='recognizing text')ocrSay(ocrEtq+'… '+Math.round(m.progress*100)+' %',Math.round(m.progress*100))}});
 return tWorker;
}
const ocrEtiqueta=t=>{ocrEtq=t};
async function ocr(img,etq='a fatura',pre='',prog=null){
 await ocrMotor(etq,pre,prog);
 const src=await prepara(img);
 const {data}=await tWorker.recognize(src);ocrSay('');src.width=src.height=0;return data.text||'';
}
// liberta a memória do motor (no iPhone convém depois de várias fotografias)
async function ocrLibertar(){if(tWorker){const w=tWorker;tWorker=null;try{await w.terminate()}catch{}}}
function aviso(t){let a=document.getElementById('stAv');if(!a){a=document.createElement('div');a.id='stAv';a.className='stav';a.setAttribute('role','status');document.body.appendChild(a)}a.textContent=t;a.hidden=!t}
// ajustar o tamanho (capturas de ecrã ampliadas ~2,5×, fotos grandes reduzidas), cinzento e um pouco mais de contraste (contraste forte troca 5 por S)
async function prepara(img){
 let bmp=img;if(img instanceof Blob)bmp=await createImageBitmap(img);
 const W=bmp.width,H=bmp.height,s=Math.min(2.5,Math.max(2200/Math.max(W,H),2300/W)),c=document.createElement('canvas');c.width=Math.round(W*s);c.height=Math.round(H*s);
 const x=c.getContext('2d');x.drawImage(bmp,0,0,c.width,c.height);const d=x.getImageData(0,0,c.width,c.height),p=d.data;
 for(let i=0;i<p.length;i+=4){let g=.299*p[i]+.587*p[i+1]+.114*p[i+2];g=Math.max(0,Math.min(255,(g-128)*1.15+135));p[i]=p[i+1]=p[i+2]=g}
 x.putImageData(d,0,0);return c;
}

/* ---------- interpretar o texto ---------- */
const N=s=>fold(String(s||'')).toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
function lev(a,b){if(Math.abs(a.length-b.length)>2)return 9;const d=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}return d[b.length]}
function candidatos(){
 const L=[],vistos=new Set();
 for(const p of prodLib()){L.push({v:'produtos:'+p.id,nome:p.nome});vistos.add(N(p.nome))}
 for(const p of insLib()){L.push({v:'insumos:'+p.id,nome:p.nome});vistos.add(N(p.nome))}
 for(const m of materiais()){L.push({v:'mat:'+m,nome:m});vistos.add(N(m))}
 // nomes já usados nos tratamentos e fertirregas, mesmo sem ficha na lista de produtos
 for(const x of all('tratamentos'))for(const p of TN(x).produtos)if(p.nome&&!vistos.has(N(p.nome))){vistos.add(N(p.nome));L.push({v:'trat:'+(p.tp?'insumos':'produtos')+':'+p.nome,nome:p.nome})}
 for(const x of all('fertirrega'))for(const a of FN(x).adubos)if(a.nome&&!vistos.has(N(a.nome))){vistos.add(N(a.nome));L.push({v:'trat:insumos:'+a.nome,nome:a.nome})}
 for(const c of CAT?.list||[])if(!vistos.has(N(c.nome)))L.push({v:'cat:'+c.id,nome:c.nome});
 return L.map(c=>({...c,n:N(c.nome)})).filter(c=>c.n.length>=3);
}
const materiais=()=>[...new Set(all('entradas').flatMap(e=>(e.linhas||[]).filter(l=>l.ref?.startsWith('mat:')).map(l=>l.ref.slice(4))))].sort((a,b)=>a.localeCompare(b,'pt'));
// procura um produto conhecido na linha (aceita 1 letra trocada nas palavras grandes, erro típico das fotos)
function procura(linha,C){
 const av=linha.match(/\b(?:AV|APV|ACP)\s?0*(\d{2,5})\b/i);
 if(av){const d=av[1],ok=x=>String(x||'').replace(/\D/g,'').replace(/^0+/,'')===d;
  const lp=prodLib().find(p=>ok(p.apv)||(p.sid&&ok(CAT?.by.get(p.sid)?.apv)));if(lp)return {v:'produtos:'+lp.id,nome:lp.nome,n:N(lp.nome),sc:99};
  const c=CAT?.list.find(c=>ok(c.apv));if(c)return {v:'cat:'+c.id,nome:c.nome,n:N(c.nome),sc:99}}
 const ln=' '+N(linha)+' ',W=ln.trim().split(' ');let best=null;
 const lc=ln.replace(/ /g,'');
 for(const c of C){let sc=0;
  if(ln.includes(' '+c.n+' '))sc=c.n.length*2;
  else if(c.n.length>=5&&lc.includes(c.n.replace(/ /g,'')))sc=c.n.length*1.5;
  else{const cw=c.n.split(' '),k=Math.min(cw.length,2),alvo=cw.slice(0,k).join(' ');if(alvo.length<5)continue;
   for(let i=0;i+k<=W.length;i++){const w=W.slice(i,i+k).join(' ');if(lev(w,alvo)<=(alvo.length>=9?2:1)){sc=alvo.length;break}}}
  if(sc&&(!best||sc>best.sc))best={...c,sc}}
 return best;
}
const NUMRE=/(\d{1,3}(?:\.\d{3})+,\d+|\d+,\d+|\d+(?:\.\d+)?)(\s*%)?/g;
const UNRE=/(\d+(?:[.,]\d+)?)\s*(LITROS?|LTS?|L|KGS?|K|GRS?|G|ML|CC|UNID|UND|UNI|UN|U|EMB|CX|SACOS?|BIDOES?|BID)\b/gi;
const NAOITEM=/\b(TOTAL|SUBTOTAL|IVA|INCID|BASE|DESCONTO|NIF|CONTRIB|TELEF|TLM|MORADA|PAGAMENTO|ATCUD|CAPITAL|SOCIAL|IBAN|BIC|SWIFT|EMAIL|WWW|VENCIMENTO|PROCESSADO|PROGRAMA|CERTIFICADO|REGIME|ISENTO|SALDO|PORTES|TRANSPORTE|CARGA|DESCARGA|MATRICULA)\b/;
function lerLinha(t,c){
 const up=t.toUpperCase();
 const nums=[...t.matchAll(NUMRE)].filter(m=>!m[2]).map(m=>({v:numPT(m[1]),i:m.index,s:m[1]})).filter(x=>x.v!=null&&!/^\d{6,}$/.test(x.s)&&!/^0\d/.test(x.s));
 const uns=[...t.matchAll(UNRE)].map(m=>({v:numPT(m[1]),u:baseU(m[2].replace(/S$/i,'')),i:m.index,s:m[1]})).filter(x=>!/^\d{6,}$/.test(x.s)&&!/^0\d/.test(x.s));
 // unidade antes da quantidade («UNI 6,000») e «Quant: 6» na descrição
 for(const m of t.matchAll(/\b(UNI|UND|UN|KG|LT|L)\s+(\d+(?:,\d+)?)\b/gi))if(!/\d\s*$/.test(t.slice(0,m.index))&&!uns.some(x=>x.i===m.index+m[0].length-m[2].length)&&!/^\d{6,}$/.test(m[2]))uns.push({v:numPT(m[2]),u:baseU(m[1]),i:m.index+m[0].length-m[2].length,s:m[2]});
 const qt=t.match(/\bQUANT\w*\.?[:\s]*(\d+(?:[.,]\d+)?)/i);if(qt&&!uns.some(x=>x.u==='un'))uns.push({v:numPT(qt[1]),u:'un',i:qt.index+qt[0].length-qt[1].length,s:qt[1]});
 uns.sort((a,b)=>a.i-b.i);
 const mon=nums.filter(x=>/,\d{2}$/.test(x.s)||/\.\d{2}$/.test(x.s));
 const total=mon.length?mon[mon.length-1].v:null;
 const pack=uns.find(x=>x.u!=='un'&&(c?x.i<(up.indexOf(c.n.split(' ')[0])+c.n.length+25):true));
 const qun=uns.filter(x=>x!==pack).pop();
 let q=null,u=null,preco=null;
 // quantidade × preço ≈ total (com ou sem desconto)
 let pk=pack;
 const par=L=>{if(!total)return null;for(const d of[0,1])for(let a=0;a<L.length;a++)for(let b=a+1;b<L.length;b++){const p=L[a].v*L[b].v;if(d?(p>total&&p*.7<=total&&b===a+1&&/[.,]\d{2}$/.test(L[b].s)):Math.abs(p-total)<=Math.max(.02,total*.01))return [L[a],L[b]]}return null};
 const tI=mon.length?mon[mon.length-1].i:-1,cand=nums.filter(x=>x.v>0&&x.i!==tI);
 // 1.º: quantidade × preço = total, contando também o número junto da unidade (ex.: «20 L 5,10 102,00»)
 let pr=par(cand);
 if(pr&&pk&&pr[0].i===pk.i&&!qun){q=pr[0].v;u=pk.u;preco=pr[1].v;pk=null}
 else{if(!pr||pk&&pr[1].i===pk.i)pr=par(cand.filter(x=>!pk||x.i!==pk.i));if(pr){q=pr[0].v;preco=pr[1].v}}
 if(!pk&&pack&&q==null)pk=pack;
 if(qun&&(q==null||Math.abs(qun.v-q)<1e-9)){q=qun.v;u=qun.u}
 if(q==null&&qun){q=qun.v;u=qun.u}
 if(q==null&&cand.length)q=cand.filter(x=>!pk||x.i!==pk.i)[0]?.v??null;
 if(q==null)return null;
 // embalagens: 4 un × 5 L = 20 L
 let qb=q,ub=u||'un';
 if(pk&&(ub==='un'||!u)){const pv=pk.u==='mL'||pk.u==='g'?pk.v/1000:pk.v,pu=pk.u==='mL'?'L':pk.u==='g'?'kg':pk.u;qb=q*pv;ub=pu}
 else if(ub==='mL'){qb=q/1000;ub='L'}else if(ub==='g'){qb=q/1000;ub='kg'}
 const pb=total&&qb?total/qb:preco;
 return {q:Math.round(qb*1000)/1000,u:ub,preco:pb!=null?Math.round(pb*100)/100:null,total};
}
// nome de um produto desconhecido: a descrição, sem o código inicial e sem as colunas de quantidade e preço
function nomeDe(t){let s=t.replace(/^.{0,4}?(?=\b[A-Z]{0,4}\s?\d{5,}\b)/i,'').replace(/^\s*[A-Z]{0,4}\s?\d{3,}[A-Z0-9.-]*\s*[—–-]?\s*/i,'').replace(/\b(QUANT|LOTE?)\b.*$/i,'');const m=s.match(/\s\d+(?:[.,]\d{2,3})\b/);if(m)s=s.slice(0,m.index);return s.replace(/\s+/g,' ').trim().slice(0,60)}
function lerTexto(txt){
 const L0=String(txt||'').split(/\r?\n/).map(s=>s.replace(/[|]/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean);
 const L=L0.map(s=>s.replace(/([A-Za-zÀ-ÿ]{2,})(\d)/g,'$1 $2').replace(/(\d)(L|LT|LTS|KG|KGS|G|GR|ML|CC|UN|SC|WG|EC)\b/gi,'$1 $2').replace(/\s+/g,' ').trim()),C=candidatos(),linhas=[];
 const dm=txt.match(/\b(\d{4})-(\d{2})-(\d{2})\b/)||txt.match(/\b(\d{2})[-/.](\d{2})[-/.](\d{4})\b/);
 const data=dm?(dm[1].length===4?`${dm[1]}-${dm[2]}-${dm[3]}`:`${dm[3]}-${dm[2]}-${dm[1]}`):today();
 const fm=txt.match(/\b(FT|FR|FS|FAC|VD|ORC|GR|GT|NC|ND)\s+[A-Z0-9.-]*\s*[A-Z0-9.-]*\/\s?\d+/i);
 let forn=L.slice(0,12).find(s=>/\b(LDA|S\.?A\.?|UNIPESSOAL|AGRO|AGR[ÍI]COLA|COOP|COMERCIO|COM[ÉE]RCIO)\b/i.test(s))||'';
 {const m=forn.match(/^.*?\b(LDA|S\.?A|UNIPESSOAL)\b\.?/i);if(m)forn=m[0];
  // nome da empresa pelo site ou email (o logótipo nem sempre se lê)
  const D={};for(const x of txt.matchAll(/([a-zA-Z][a-zA-Z0-9-]{2,})\s?[.\s]\s?(?:pt|com|net)\b/g)){const w=x[1].replace(/^(www|w+n?w)/i,'').replace(/^(geral|info|comercial|vendas|loja)/i,'').replace(/^[OQ@](?=[a-z]{3})/,'').toLowerCase();if(w.length>=3&&!/^(email|gmail|hotmail|sapo|outlook|mail)$/.test(w))D[w]=(D[w]||0)+1}
  const dom=Object.entries(D).sort((a,b)=>b[1]-a[1])[0]?.[0];if(dom&&!fold(forn).toLowerCase().includes(dom))forn=dom[0].toUpperCase()+dom.slice(1)+(forn?' — '+forn:'')}
 for(let i=0;i<L.length;i++){const t=L[i];if(NAOITEM.test(N(t))&&!/\d+\s*(L|KG)\b/i.test(t))continue;
  const c=procura(L0[i],C)||procura(t,C);
  if(!c&&!(/[A-Za-zÀ-ÿ]{4,}/.test(t)&&new RegExp(UNRE.source,'i').test(t)&&(t.match(NUMRE)||[]).length>=3))continue;
  let t2=t;const i0=i;
  // linha partida: o produto numa linha, as quantidades e o valor na(s) seguinte(s)
  {let k=0;for(let j=1;j<=2&&i+j<L.length;j++){if(/\d,\d{2}\s*\S?\s*$/.test(t2))break;const nx=L[i+j];if(procura(L0[i+j],C)||NAOITEM.test(N(nx))||!/\d/.test(nx))break;t2+=' '+nx;k=j}i+=k}
  const r=lerLinha(t2,c);if(!r)continue;
  const lote=(L0[i0].match(/\bLOTE[:\s.]*([A-Z0-9][A-Z0-9-]{2,})/i)||t2.match(/\bLOTE[:\s.]*([A-Z0-9][A-Z0-9-]{2,})/i)||L[i+1]?.match(/^\s*LOTE[:\s.]*([A-Z0-9][A-Z0-9-]{2,})/i)||[])[1]||'';
  linhas.push({ref:c?c.v:'',nome:c?c.nome:nomeDe(t),q:r.q,u:r.u,preco:r.preco,lote,raw:t2})}
 return {data,fatura:fm?fm[0].replace(/\s+/g,' '):'',fornecedor:forn.replace(/\s{2,}/g,' ').slice(0,80),linhas};
}

// a mesma fatura já entrou? Informa, não impede: pode ser uma segunda via ou uma fatura em duas partes
export const mesmaFatura=e=>{const n=s=>fold(s||'').replace(/[^a-z0-9]/gi,''),f=n(e.fatura);return f?all('entradas').filter(x=>x.id!==e.id&&x.tipo!=='acerto'&&n(x.fatura)===f&&(!x.fornecedor||!e.fornecedor||n(x.fornecedor)===n(e.fornecedor))):[]};
// no campo basta a fotografia: fica por completar, e as linhas escrevem-se (ou leem-se) em casa
function openFatFoto(){
 const r={},fotos=blocoFotos(r,true,true),N=[...new Set(all('entradas').map(e=>e.fornecedor).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt'));
 if(!fotos){toast('Sem ligação à base de dados não se guardam fotografias');return}
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Guardar a foto da fatura</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 ${fotos.html}<div class="fg"><label>Data<input type="date" name="data" value="${today()}" required></label><label>Fornecedor<input name="fornecedor" list="stForn" autocomplete="off"></label></div><datalist id="stForn">${N.map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
 <p class="note">Só entra no stock quando completar os produtos. Até lá aparece em «Falta completar».</p>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar</button></div>`;
 const F=$('#frm');$('#fx').onclick=$('#fc').onclick=()=>$('#dlg').close();fotos.ligar(F);
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;const o={id:uid(),data:F.elements.data.value,fornecedor:F.elements.fornecedor.value.trim(),fatura:'',linhas:[],tipo:'entrada',rev:1,faltam:['produtos da fatura']},I=fotos.guardar(o);$('#dlg').close();await putTodos([...I,['entradas',o]]);toast(o.fotos?'Fotografia guardada: complete a fatura quando puder':'Guardado sem fotografia: complete a fatura quando puder')};
 $('#dlg').showModal()}
/* ---------- formulário de entrada ---------- */
function abrirColar(){
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Colar o texto da fatura</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">Tire uma foto à fatura com a câmara, toque em «Texto ao vivo» (iPhone) ou no Google Lens (Android), copie todo o texto e cole aqui.</p>
 <textarea id="stTxt" style="min-height:220px;width:100%" placeholder="Cole aqui o texto da fatura…"></textarea>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Ler linhas</button></div>`;
 const F=$('#frm');$('#fx').onclick=$('#fc').onclick=()=>$('#dlg').close();
 F.onsubmit=e=>{e.preventDefault();const t=$('#stTxt').value;const r=lerTexto(t);$('#dlg').close();if(!r.linhas.length)toast('Não encontrei produtos: escolha-os à mão');setTimeout(()=>openEntrada(r,t),40)};
 $('#dlg').showModal();setTimeout(()=>$('#stTxt').focus(),50);
}
// produto que a app não conhece: fitofármaco se o nome tiver uma formulação (SC, WG, EC…), adubo se vier em L ou kg, senão material
const palpite=l=>/\b(AV|APV)\s?\d{3,4}\b/.test(l.raw||l.nome||'')||/\b(SC|WG|EC|WP|SL|SE|EW|OD|CS|SG|DG|ME)\b/i.test(l.nome||'')?'novo:produtos':l.u==='L'||l.u==='kg'?'novo:insumos':'novo:mat';
function opcoes(cur,extra){
 const g=(t,L)=>L.length?`<optgroup label="${t}">${L.join('')}</optgroup>`:'';const o=(v,n)=>`<option value="${esc(v)}" ${v===cur?'selected':''}>${esc(n)}</option>`;
 return `<option value="">— escolher produto —</option>`+(extra?g(extra.v.startsWith('cat:')?'Catálogo DGAV (novo na lista)':'Usado nos tratamentos (novo na lista)',[o(extra.v,extra.nome)]):'')
  +g('Fitofármacos',prodLib().map(p=>o('produtos:'+p.id,p.nome)))+g('Adubos e adjuvantes',insLib().map(p=>o('insumos:'+p.id,p.nome)))+g('Material',materiais().map(m=>o('mat:'+m,m)))
  +g('Novo',[o('novo:produtos','+ Novo fitofármaco'),o('novo:insumos','+ Novo adubo / adjuvante'),o('novo:mat','+ Novo material')]);
}
function openEntrada(rec,txt){
 rec={...rec};let Ls=(rec.linhas&&rec.linhas.length?rec.linhas:[{}]).map(l=>({...l}));
 const linha=(l,i)=>{const ex=/^(cat|trat):/.test(l.ref||'')?{v:l.ref,nome:l.nome}:null,novo=/^novo:/.test(l.ref||'')||(!l.ref&&l.nome);
  return `<div class="stl" data-i="${i}"><label class="stp">Produto<select data-k="ref">${opcoes(novo&&!l.ref?palpite(l):l.ref,ex)}</select>
   <input data-k="nome" placeholder="Nome do produto novo" value="${esc(novo?l.nome||'':'')}" ${novo?'':'hidden'}>${l.raw?`<span class="note stx">Lido: ${esc(l.raw)}</span>`:''}</label>
   <label>Quantidade<span class="du"><input data-k="q" inputmode="decimal" value="${esc(l.q!=null&&l.q!==''?vir(l.q):l.qTxt||'')}"><select data-k="u">${UNS.map(u=>`<option ${u===(l.u||'un')?'selected':''}>${u}</option>`).join('')}</select></span></label>
   <label>Preço (€/unid.)<input data-k="preco" inputmode="decimal" value="${esc(vir(l.preco))}"${l.autoP?` data-auto="${esc(l.autoP)}"`:''}></label>
   <label>Lote<input data-k="lote" value="${esc(l.lote||'')}"></label>
   <button type="button" class="btn sm x" data-rml="${i}" aria-label="Tirar linha">✕</button></div>`};
 const fotos=blocoFotos(rec,false,true);
 const desenha=()=>{$('#stls').innerHTML=Ls.map(linha).join('')};
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>${rec.id?'Editar entrada':'Dar entrada no stock'}</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <div class="fg"><label>Data<input type="date" name="data" value="${esc(rec.data||today())}" required></label><label>Fornecedor<input name="fornecedor" value="${esc(rec.fornecedor||'')}"></label><label>N.º da fatura<input name="fatura" value="${esc(rec.fatura||'')}"></label><label>N.º de autorização do vendedor<input name="autForn" value="${esc(rec.autForn||autDe(rec.fornecedor))}"></label></div>
 <p class="note">O número de autorização de quem vende fitofármacos vem na fatura ou na loja. Serve para o registo da DGAV e a app lembra-se dele.</p>
 <p class="note" id="stRep" aria-live="polite"></p>${fotos?fotos.html:''}${fotos&&rec.fotos?.length?'<button type="button" class="btn" id="stLer">Ler a fotografia</button>':''}
 <div class="tq1"><div class="tl">Produtos ${txt?'<span class="note" style="margin:0">— confirme o que foi lido</span>':''}</div><div id="stls"></div>
  <button type="button" class="btn sm" id="stAdd" style="margin-top:8px">+ Linha</button></div>
 <label class="chip" style="margin-top:12px"><input type="checkbox" name="atPreco" checked>Atualizar o preço dos produtos com os desta fatura</label>
 ${txt?`<details class="tmore"><summary>Texto lido da fatura</summary><pre class="sttxt">${esc(txt)}</pre></details>`:''}
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Dar entrada</button></div>`;
 desenha();
 if(fotos)fotos.ligar($('#frm'));
 if($('#stLer'))$('#stLer').onclick=async e=>{const b=e.target,I=fotos.imagens();if(!I.length){toast('A fotografia ainda não chegou');return}b.disabled=true;let t='';try{for(const u of I)t+=await ocr(await(await fetch(u)).blob())+'\n'}catch(x){toast('Não foi possível ler: escreva os produtos à mão')}b.disabled=false;if(!t||!$('#stLer'))return;
  const r=lerTexto(t);ler();Ls=[...Ls.filter(l=>l.ref||l.nome),...r.linhas];if(!Ls.length)Ls=[{}];if(!F.elements.fatura.value)F.elements.fatura.value=r.fatura;if(!F.elements.fornecedor.value)F.elements.fornecedor.value=r.fornecedor;desenha();repete();toast(r.linhas.length?'Confirme o que foi lido':'Não encontrei produtos: escreva-os à mão')};
 const repete=()=>{const M=mesmaFatura({id:rec.id,fatura:F.elements.fatura.value,fornecedor:F.elements.fornecedor.value}),el=$('#stRep');if(el)el.textContent=M.length?`Atenção: esta fatura já teve entrada a ${M.map(m=>fdate(m.data)).join(', ')}. Se for a mesma, não a guarde outra vez, senão o stock conta a dobrar.`:''};
 setTimeout(()=>{repete();F.elements.fatura.oninput=F.elements.fornecedor.oninput=repete},0);
 const F=$('#frm'),ler=()=>{Ls=[...F.querySelectorAll('.stl')].map(r=>{const o={};r.querySelectorAll('[data-k]').forEach(e=>{o[e.dataset.k]=e.value.trim();if(e.dataset.auto===e.value.trim()&&e.value)o.autoP=e.value.trim()});const old=Ls[+r.dataset.i]||{};if(old.raw)o.raw=old.raw;if(/^(cat|trat):/.test(o.ref||''))o.nome=old.nome;return o})};
 $('#fx').onclick=$('#fc').onclick=()=>$('#dlg').close();
 F.elements.fornecedor.onchange=e=>{const a=F.elements.autForn;if(!a.value)a.value=autDe(e.target.value)};
 $('#stAdd').onclick=()=>{ler();Ls.push({});desenha()};
 F.addEventListener('click',e=>{const b=e.target.closest('[data-rml]');if(b){ler();Ls.splice(+b.dataset.rml,1);if(!Ls.length)Ls.push({});desenha()}});
 F.addEventListener('change',e=>{if(e.target.dataset.k==='ref'){const r=e.target.closest('.stl'),n=r.querySelector('[data-k=nome]');n.hidden=!e.target.value.startsWith('novo:');if(!n.hidden)n.focus();
  // o preço da ficha acompanha o produto; o que se escreveu à mão (ou se leu da fatura) fica
  const l=libDe(e.target.value),p=r.querySelector('[data-k=preco]');if(!p.value||p.value===p.dataset.auto){p.value=l&&num(l.preco)!=null?vir(num(l.preco)):'';p.dataset.auto=p.value}}});
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;ler();
  // tudo se prepara primeiro e grava-se junto, no fim: a mesma fatura não entra duas vezes nem fica a meio
  const out=[],novos=[],cria=(t,r)=>{const k=fold(r.nome),e=novos.find(n=>n[0]===t&&fold(n[1].nome)===k);if(e)return e[1].id;r={...r,id:uid()};novos.push([t,r]);return r.id};
  for(const l of Ls){if(!l.ref&&!l.nome)continue;let ref=l.ref;
   if(ref.startsWith('cat:')){const c=CAT?.by.get(ref.slice(4));if(c){const ex=libFito(c.nome,c.id);ref='produtos:'+(ex?ex.id:cria('produtos',libFromCat(c)))}}
   else if(ref.startsWith('trat:')){const[,t,...nn]=ref.split(':'),nome=nn.join(':'),L=t==='produtos'?prodLib():insLib(),ex=L.find(p=>fold(p.nome)===fold(nome)),c=t==='produtos'&&catByName(nome,'');
    ref=t+':'+(ex?ex.id:cria(t,c?libFromCat(c):t==='produtos'?{nome}:{nome,cat:'Outro'}))}
   else if(ref.startsWith('novo:')||!ref){const t=ref?ref.slice(5):'mat';if(!l.nome){toast('Escreva o nome do produto novo');return}
    if(t==='mat')ref='mat:'+l.nome;else{const L=t==='produtos'?prodLib():insLib(),ex=L.find(p=>fold(p.nome)===fold(l.nome));ref=t+':'+(ex?ex.id:cria(t,t==='produtos'?{nome:l.nome}:{nome:l.nome,cat:'Outro'}))}}
   out.push({ref,q:num(l.q),...(l.q&&num(l.q)==null?{qTxt:l.q}:{}),u:l.u,preco:num(l.preco),lote:l.lote||''})}
  // com a fotografia guardada pode ficar para depois; sem nada, não há o que gravar
  const temF=!!fotos?.imagens().length||!!rec.fotos?.length;if(!out.length&&!temF){toast('Indique pelo menos um produto');return}
  const o={...rec,data:F.elements.data.value,fornecedor:F.elements.fornecedor.value.trim(),fatura:F.elements.fatura.value.trim(),autForn:F.elements.autForn.value.trim(),linhas:out,tipo:'entrada'};o.id=o.id||uid();if(out.length){delete o.rev;delete o.faltam}else{o.rev=1;o.faltam=['produtos da fatura']}
  const FI=fotos?fotos.guardar(o):[];
  // o preço da ficha é o da compra mais recente: uma fatura antiga, passada agora, não o substitui
  const pr=new Map();let antigos=0;if(F.elements.atPreco.checked)for(const l of out){const[t,id]=l.ref.split(':'),lib=novos.find(n=>n[1].id===id)?.[1]||pr.get(id)?.[1]||libDe(l.ref);if(!lib||l.preco==null||num(lib.preco)===l.preco)continue;
   if(all('entradas').some(e=>e.id!==o.id&&e.tipo!=='acerto'&&e.data>o.data&&(e.linhas||[]).some(x=>x.ref===l.ref&&num(x.preco)!=null))){antigos++;continue}
   const n=novos.find(n=>n[1].id===id);if(n)n[1].preco=l.preco;else pr.set(id,[t,{...lib,preco:l.preco}])}
  $('#dlg').close();await putTodos([...FI,...novos,...pr.values(),['entradas',o]]);if(!out.length){toast('Guardado: faltam os produtos da fatura');return}{const f=out.filter(l=>l.q==null);toast(f.length?'Guardado. Quantidade por confirmar: '+f.map(l=>keyNome(l.ref)||'produto').join(', '):out.length+(out.length>1?' produtos':' produto')+' com entrada no stock'+(antigos?'. Ficou o preço da compra mais recente':''))}
  if(location.hash!=='#stock')location.hash='stock'};
 $('#dlg').showModal();
}
// contagem: indica o que há de facto; a app guarda a diferença
function openContagem(rec){
 const ed=rec?.id?rec:null,R=stockTudo(ultDia(rec),ed?.id),RC=ed?stockTudo(ed.data):[],era=k=>RC.find(r=>r.k===k)?.cont[ed.id];
 const itens=[...prodLib().map(p=>['produtos:'+p.id,p.nome]),...insLib().map(p=>['insumos:'+p.id,p.nome]),...materiais().map(m=>['mat:'+m,m])];
 const cur=k=>R.find(r=>r.k===k);
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Contagem do armazém</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">Escreva só o que contou. A app acerta o stock para esse valor (e começa a seguir os produtos que ainda não tinham entradas).</p>
 <div class="fg"><label>Data<input type="date" name="data" value="${esc(ed?.data||today())}" required></label></div>
 <div class="stc">${itens.map(([k,n])=>{const r=cur(k),l0=ed?.linhas?.find(l=>l.ref===k);return `<label class="stcr"><span><b>${esc(n)}</b><i>${r?'na app: '+fq(r.q,r.u):'ainda sem stock'}</i></span>
  <span class="du"><input data-k="${esc(k)}" inputmode="decimal" placeholder="contado" value="${l0?.contado!=null?esc(vir(l0.contado)):l0&&era(k)!=null?esc(era(k)):''}"><select data-u="${esc(k)}">${UNS.map(u=>`<option ${u===((l0?.contado!=null&&l0.u)||RC.find(r=>r.k===k)?.u||r?.u||(/^L/.test(libDe(k)?.un||'')?'L':k.startsWith('mat:')?'un':'kg'))?'selected':''}>${u}</option>`).join('')}</select></span></label>`}).join('')}</div>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar contagem</button></div>`;
 const F=$('#frm');$('#fx').onclick=$('#fc').onclick=()=>$('#dlg').close();
 F.onsubmit=async e=>{e.preventDefault();const d=F.elements.data.value,R2=stockTudo(d,ed?.id),L=[];let semD=0;
  F.querySelectorAll('input[data-k]').forEach(i=>{const v=num(i.value);if(v==null)return;const k=i.dataset.k,u=F.querySelector(`select[data-u="${CSS.escape(k)}"]`).value,r=R2.find(x=>x.k===k);
   const agora=r?conv(r.q,r.u,u,k):0;if(agora==null){semD++;L.push({ref:k,q:null,contado:v,u});return}L.push({ref:k,q:Math.round((v-agora)*1000)/1000,contado:v,u})});
  if(!L.length){toast('Escreva pelo menos uma quantidade');return}
  // a hora só se sabe quando se conta no próprio dia; de resto, vale o que já estava registado nesse dia
  const mesma=ed?.data===d,hora=mesma?ed.hora||'':d===today()?new Date().toTimeString().slice(0,5):'',vistos=mesma&&ed.vistos||[...new Set(movimentos().filter(m=>m.d===d&&m.id!==ed?.id).map(m=>m.id))];
  $('#dlg').close();await put('entradas',{...(ed||{}),tipo:'acerto',data:d,hora,vistos,fornecedor:'',fatura:'',linhas:L});toast(semD?'Contagem guardada. '+(semD===1?'1 produto fica':semD+' produtos ficam')+' por confirmar: falta a densidade para passar entre L e kg':'Contagem guardada')};
 $('#dlg').showModal();
}
const ultDia=r=>r?.data||null;

export {vStock,afterStock,stockTudo,stockBaixo,lerTexto,lerLinha,lerFicheiro,abrirColar,openEntrada,candidatos,procura,baseU,keyNome,nomeDe,ocr,ocrLibertar,ocrMotor,ocrEtiqueta};
