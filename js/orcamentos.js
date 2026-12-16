// Orçamentos: preços pedidos aos fornecedores (quase sempre pelo WhatsApp) juntos num sítio só,
// para comparar o que é comparável. Sem IA e sem rede: o texto é lido por regras, como o registo
// por frase e as faturas do Stock. O que a app não perceber corrige-se à mão antes de guardar.
//
// A comparação faz-se a três níveis, que é o que o catálogo DGAV/SIFITO permite:
//   1) o mesmo produto em fornecedores diferentes;
//   2) a mesma substância ativa com nomes comerciais diferentes (marca vs genérico);
//   3) produtos diferentes autorizados para o mesmo inimigo (mesma função, outra substância).
// E o que conta não é o preço da embalagem, é o custo por hectare tratado: dose × preço por litro.
// Nos adubos a conta é a mesma, mas por kg de nutriente (NPK).
import {$,ALVOS,esc,fdate,fn,num,today,uid} from './util.js';
import {S,all,cfg,del,put} from './dados.js';
import {CAT,alvoMatch,doseOfU,fold,insLib,isOfU,loadCat,nOfU,parseNPK,prodLib} from './tratamentos.js';
import {candidatos,keyNome,nomeDe,procura} from './stock.js';
import {numPT} from './parcelas.js';
import {emptyBox,render,toast} from './main.js';

const UNS=['L','kg','un'];
const IVAT={sem:'sem IVA',com:'com IVA',' ':'IVA não dito'};

/* ---------- ler o que vem do WhatsApp ---------- */
// cabeçalho das mensagens exportadas: "[12/03/2026, 14:32:10] Agro Oeste: ..." (iPhone)
// ou "12/03/2026, 14:32 - Agro Oeste: ..." (Android). Linhas sem cabeçalho continuam a anterior.
const CAB=/^\[?\s*(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})[,]?\s+(\d{1,2}:\d{2})(?::\d{2})?\s*(?:[AaPp]\.?[Mm]\.?)?\s*\]?\s*(?:-\s*)?([^:]{1,40}?)\s*:\s*(.*)$/;
const ymd=(y,m,d)=>{y=+y;if(y<100)y+=2000;const dt=new Date(Date.UTC(y,+m-1,+d));return isNaN(dt)?null:dt.toISOString().slice(0,10)};
function mensagens(txt){
 const out=[];let cur=null;
 for(const raw of String(txt||'').split(/\r?\n/)){
  const l=raw.replace(/[‎‏  ]/g,' ').trim();
  if(!l)continue;
  const m=l.match(CAB);
  if(m){cur={data:ymd(m[3],m[2],m[1]),quem:m[5].trim(),linhas:[]};if(m[6])cur.linhas.push(m[6]);out.push(cur)}
  else{if(!cur){cur={data:null,quem:'',linhas:[]};out.push(cur)}cur.linhas.push(l)}}
 return out.filter(m=>m.linhas.length);
}
// embalagens e unidades ditas na linha
const UNRE=/(\d+(?:[.,]\d+)?)\s*(litros?|lts?|lt|l|kgs?|kg|quilos?|quilo|gramas?|grs?|g|ml|cc|unidades?|unid|uni|un|doses?|sacos?|saco|bid(?:ao|ão|oes|ões)|garrafas?|cx|caixas?)\b/gi;
const unBase=u=>{u=fold(u).replace(/s$/,'');
 return /^(l|lt|litro)$/.test(u)?'L':/^(kg|quilo|k)$/.test(u)?'kg':/^(ml|cc)$/.test(u)?'mL':/^(g|gr|grama)$/.test(u)?'g':'un'};
// preços: "45€", "€45", "45,50 eur", e o preço já por unidade ("45 o litro", "12,5 €/kg")
const PRECO=/(?:€|eur\w*)\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(?:€|eur\w*)/gi;
const PORUN=/(?:€|eur\w*)?\s*\/\s*(litro|lt?|kgs?|kg|quilo|un\w*|ha)\b|\b(?:o|a|por|cada)\s+(litro|kilo|quilo|kg|lt|l|unidade|saco|dose)\b/i;
const NAO=/\b(bom dia|boa tarde|boa noite|obrigad|cumpriment|at[ée] (?:j[áa]|logo)|ok|certo|combinad|whatsapp|imagem|v[íi]deo|ficheiro|chamada|mensagem apagada|encriptad)\b/i;
const IVAS=t=>/(?:mais|\+|s\s*\/|sem)\s*iva\b|\biva\s*(?:n[ãa]o|por)\s*inclu/i.test(t)?'sem'
 :/(?:c\s*\/|com)\s*iva\b|\biva\s*inclu/i.test(t)?'com':'';

// Uma linha de mensagem -> um item de orçamento, ou null se não houver preço nenhum.
function lerLinhaOrc(t,C){
 if(NAO.test(t)&&!/\d/.test(t))return null;
 const uns=[...t.matchAll(UNRE)].map(m=>({v:numPT(m[1]),u:unBase(m[2]),i:m.index}));
 const pre=[...t.matchAll(PRECO)].map(m=>({v:numPT(m[1]||m[2]),i:m.index,exp:true}));
 let precos=pre;
 if(!precos.length){// sem símbolo: fica o último número com casas decimais, que é como se escrevem os preços
  const dec=[...t.matchAll(/(?<![\d,.])(\d{1,4}[.,]\d{1,2})(?![\d])/g)].map(m=>({v:numPT(m[1]),i:m.index,exp:false}))
   .filter(x=>!uns.some(u=>u.i===x.i));
  precos=dec.slice(-1)}
 if(!precos.length)return null;
 const preco=precos[precos.length-1].v;
 if(preco==null||preco<=0||preco>1e5)return null;
 // embalagem: a primeira medida que não seja "unidades"
 const emb=uns.find(x=>x.u!=='un'&&x.v>0)||null;
 let q=emb?emb.v:null,u=emb?emb.u:'un';
 if(u==='mL'){q=q/1000;u='L'}else if(u==='g'){q=q/1000;u='kg'}
 const porUn=PORUN.test(t);
 const pu=porUn?preco:(q?preco/q:preco);
 // o nome é o que vem antes da embalagem ou do preço ("Score 250 EC 1L - 45€" -> "Score 250 EC")
 const corte=Math.min(emb?emb.i:1e9,precos[0]?precos[0].i:1e9);
 let nome=(corte<1e9?t.slice(0,corte):t)
  .replace(/^[^A-Za-zÀ-ÿ0-9]+/,'')
  .replace(/^(bom dia|boa tarde|boa noite|ol[áa]|viva)[!,.\s]*/i,'')
  .replace(/^(tenho|temos|tem|fica|sai|custa|[ée]|preço|pre[cç]o|o|a)\s+/i,'')
  .replace(/\s+(de|do|da|por|a|o|cada|custa|fica|sai|[ée]|pre[cç]o|embalagem|bid[ãa]o|garrafa|saco|caixa|cx|emb)\s*$/i,'')
  .replace(/[\s,:;–—-]+$/,'').trim();
 if(nome.length<3)nome=t.slice(0,60);
 const prod=procura(t,C)||procura(nome,C);
 return {nome:prod?prod.nome:nome.slice(0,60),ref:prod?prod.v:'',
  q:q!=null?Math.round(q*1000)/1000:null,u,preco:Math.round(preco*100)/100,
  pu:pu!=null?Math.round(pu*1e4)/1e4:null,iva:IVAS(t),linha:t.slice(0,160),ok:!!prod};
}
// Texto colado -> um orçamento por fornecedor (uma conversa pode trazer preços de vários).
const EUS=/^(eu|me|you|tu|n[óo]s)$/i;
function lerWhats(txt){
 loadCat();const C=candidatos(),M=mensagens(txt),G=new Map();
 for(const m of M)for(const l of m.linhas){
  const it=lerLinhaOrc(l,C);if(!it)continue;
  const k=m.quem||'';
  if(!G.has(k))G.set(k,{fornecedor:EUS.test(k)?'':k,itens:[],datas:[]});
  const g=G.get(k);g.itens.push(it);if(m.data)g.datas.push(m.data)}
 return [...G.values()].map(g=>({fornecedor:g.fornecedor,data:g.datas.sort().pop()||today(),
  iva:g.itens.map(i=>i.iva).find(Boolean)||'',itens:g.itens}))
  .sort((a,b)=>b.itens.length-a.itens.length);
}

/* ---------- pôr tudo na mesma medida ---------- */
const catDe=ref=>{if(!CAT||!ref)return null;const[t,id]=ref.split(':');
 if(t==='cat')return CAT.by.get(id)||null;
 if(t==='produtos'){const l=S.produtos.get(id);return (l?.sid&&CAT.by.get(l.sid))||CAT.byName.get(String(l?.nome||'').toLowerCase())||null}
 return null};
const insDe=ref=>{const[t,id]=String(ref||'').split(':');return t==='insumos'?S.insumos.get(id):null};
// custo por hectare: dose do catálogo × preço por litro/kg. Em dose por hL usa-se a calda das Definições.
function custoHa(it,alvo){
 const c=catDe(it.ref);if(!c||it.pu==null)return null;
 const us=c.usos.filter(u=>!alvo||alvoMatch(alvo,u.i,c.func));
 const U=us.length?us:(alvo?[]:c.usos);if(!U.length)return null;
 const d=U.map(doseOfU).find(Boolean);if(!d)return null;
 const calda=+cfg().caldaDef||1000;
 const [qu,per]=d.un.split('/');
 let v=d.dose;if(qu==='mL'||qu==='g')v/=1000;
 if(per==='hL')v=v*calda/100;
 const is=U.map(isOfU).filter(x=>x!=null),n=U.map(nOfU).filter(x=>x!=null);
 return {ha:v*it.pu,q:v,un:(qu==='mL'||qu==='L'?'L':'kg')+'/ha',dose:d,
  is:is.length?Math.max(...is):null,n:n.length?Math.min(...n):null,
  subst:c.subst||'',nome:c.nome,func:c.func||''};
}
// adubos: o que interessa é o preço do nutriente, não o do saco
function custoNPK(it){
 if(it.pu==null)return null;
 const l=insDe(it.ref);
 // os adubos da lista já trazem as percentagens; senão tenta-se ler o NPK do nome ou da composição
 let npk=l&&(+l.n||+l.p||+l.k)?{n:+l.n||0,p:+l.p||0,k:+l.k||0}:null;
 if(!npk)npk=parseNPK(l?.comp||'')||parseNPK(l?.nome||it.nome);
 if(!npk)return null;
 const out=[];for(const[k,et]of[['n','N'],['p','P₂O₅'],['k','K₂O']]){const v=+npk[k];if(v>0)out.push([et,it.pu/(v/100)])}
 return out.length?{nut:out,npk}:null;
}
// nome legível de uma referência ('produtos:id', 'insumos:id', 'cat:id', 'trat:produtos:Nome')
const refNome=ref=>{const P=String(ref||'').split(':');
 if(P[0]==='cat')return CAT?.by.get(P[1])?.nome||'';
 if(P[0]==='trat')return P.slice(2).join(':');
 return keyNome(ref)||''};
const substDe=it=>{const c=catDe(it.ref);if(c&&c.subst)return c.subst;const l=insDe(it.ref);return l?.npk||''};
// todas as linhas de todos os orçamentos, já com as contas feitas
function linhas(alvo){
 const out=[];
 for(const o of all('orcamentos'))for(const it of o.itens||[]){
  const x={...it,oid:o.id,fornecedor:o.fornecedor||it.quem||'(sem fornecedor)',data:o.data,validade:o.validade,
   iva:it.iva||o.iva||'',subst:substDe(it)};
  x.ha=custoHa(x,alvo);x.npk=custoNPK(x);
  out.push(x)}
 return out;
}
const valido=x=>!x.validade||x.validade>=today();
// preços que não estão todos na mesma base de IVA não se comparam de ânimo leve
const mistura=L=>new Set(L.map(x=>x.iva||'')).size>1;
// chave de agrupamento: mesma substância (ou, sem catálogo, o nome)
const grpKey=x=>fold(x.subst||'')||'nome:'+fold(x.nome||'');

/* ---------- página ---------- */
let F={alvo:'',so:true};
function vOrc(){
 loadCat();
 const O=all('orcamentos').sort((a,b)=>String(b.data||'').localeCompare(String(a.data||'')));
 let L=linhas(F.alvo);
 if(F.so)L=L.filter(valido);
 if(F.alvo)L=L.filter(x=>x.ha||!x.ref);
 const comHa=L.filter(x=>x.ha).sort((a,b)=>a.ha.ha-b.ha.ha);
 const adub=L.filter(x=>!x.ha&&x.npk).sort((a,b)=>a.npk.nut[0][1]-b.npk.nut[0][1]);
 const resto=L.filter(x=>!x.ha&&!x.npk).sort((a,b)=>(a.pu??9e9)-(b.pu??9e9));
 const ivaT=x=>x.iva==='sem'?'<span class="tag t1">s/ IVA</span>':x.iva==='com'?'<span class="tag t0">c/ IVA</span>':'<span class="tag t9">IVA?</span>';
 // agrupar por substância para se ver o mesmo produto com outro nome
 const grupos=new Map();
 for(const x of comHa){const k=grpKey(x);if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(x)}
 const melhor=comHa[0]||null;
 return `<div class="top"><div><h1>Orçamentos</h1><p>Cole aqui os preços que recebe pelo WhatsApp. A app junta tudo e compara pelo que interessa: o custo por hectare tratado.</p></div></div>
 <div class="card sec"><h2>Colar preços do WhatsApp</h2>
  <textarea id="ocTxt" rows="4" placeholder="Cole a mensagem (ou a conversa exportada). Ex.: Score 250 EC 1L 45€ · Captan 80 WG 5kg 62,50 + iva" style="width:100%"></textarea>
  <div class="row" style="gap:6px;margin-top:8px"><button type="button" class="btn p" id="ocLer">Ler preços</button><button type="button" class="btn" id="ocMao">Escrever à mão</button></div>
  <p class="note" style="margin:8px 0 0">Nada sai do telemóvel: a leitura é feita aqui. O que a app não perceber mostra-se para corrigir antes de guardar.</p></div>
 <div class="card sec"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h2 style="margin:0">Comparar</h2>
  <div class="row" style="gap:6px;align-items:center"><select id="ocAlvo" aria-label="Para que inimigo"><option value="">Todos os produtos</option>${ALVOS.map(a=>`<option value="${esc(a)}"${F.alvo===a?' selected':''}>${esc(a)}</option>`).join('')}</select>
  <label class="row" style="gap:4px;align-items:center;margin:0"><input type="checkbox" id="ocSo"${F.so?' checked':''}> <span class="note" style="margin:0">só válidos</span></label></div></div>
  ${!L.length?emptyBox('Ainda não há preços','Cole aí em cima a mensagem de um fornecedor e os preços aparecem aqui, prontos a comparar.'):''}
  ${comHa.length?`<p class="note" style="margin:10px 0 4px">${F.alvo?`Para <b>${esc(F.alvo)}</b>: dose autorizada × preço, por hectare.`:'Custo por hectare com a dose autorizada de cada produto.'} ${melhor?`O mais barato é <b>${esc(melhor.nome)}</b> de ${esc(melhor.fornecedor)}, a ${fn(melhor.ha.ha,2)} €/ha.`:''}</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Produto</th><th>Fornecedor</th><th>Embalagem</th><th>Preço</th><th>Dose</th><th>€/ha</th><th>IS</th><th></th></tr></thead><tbody>
  ${[...grupos.values()].map(g=>g.map((x,i)=>`<tr${x===melhor?' class="best"':''}>
   <td>${esc(x.nome)}${i===0&&x.subst?`<br><span class="note" style="margin:0">${esc(x.subst)}</span>`:''}${g.length>1&&i>0?'<br><span class="note" style="margin:0">mesma substância</span>':''}</td>
   <td>${esc(x.fornecedor)}<br><span class="note" style="margin:0">${x.data?fdate(x.data):''}</span></td>
   <td>${x.q!=null?fn(x.q,2)+' '+x.u:'–'}</td>
   <td>${fn(x.preco,2)} €<br><span class="note" style="margin:0">${x.pu!=null?fn(x.pu,2)+' €/'+x.u:''}</span></td>
   <td>${fn(x.ha.q,x.ha.q<1?3:2)} ${esc(x.ha.un)}</td>
   <td><b>${fn(x.ha.ha,2)} €</b>${x.u!==(x.ha.un[0]==='L'?'L':'kg')?'<span title="O preço veio em '+x.u+' e a dose é em '+esc(x.ha.un)+': confirme a embalagem." style="color:var(--amber)"> ?</span>':''}</td>
   <td>${x.ha.is!=null?x.ha.is+' d':'–'}${x.ha.n!=null?`<br><span class="note" style="margin:0">máx. ${x.ha.n}×</span>`:''}</td>
   <td>${ivaT(x)}</td></tr>`).join('')).join('')}
  </tbody></table></div>
  ${comHa.length>1&&grupos.size>1?`<p class="note" style="margin:8px 0 0">Produtos de substâncias diferentes fazem o mesmo serviço mas não são iguais: veja o intervalo de segurança e o número de aplicações, e não repita o mesmo modo de ação seguido.</p>`:''}
  ${mistura(comHa)?`<p class="note" style="margin:4px 0 0;color:var(--amber)">Atenção: há preços com IVA e outros sem (ou por dizer). Antes de decidir, ponha-os todos na mesma base.</p>`:''}`:''}
  ${adub.length?`<h3 style="margin:18px 0 4px">Adubos — preço do nutriente</h3>
  <div class="scroll"><table class="stack"><thead><tr><th>Adubo</th><th>Fornecedor</th><th>Embalagem</th><th>€/${'kg'}</th><th>Por nutriente</th><th></th></tr></thead><tbody>
  ${adub.map((x,i)=>`<tr${i===0?' class="best"':''}><td>${esc(x.nome)}</td><td>${esc(x.fornecedor)}</td><td>${x.q!=null?fn(x.q,2)+' '+x.u:'–'}</td>
   <td>${x.pu!=null?fn(x.pu,2)+' €/'+x.u:'–'}</td><td>${x.npk.nut.map(([k,v])=>`${k}: <b>${fn(v,2)} €/kg</b>`).join(' · ')}</td><td>${ivaT(x)}</td></tr>`).join('')}
  </tbody></table></div>`:''}
  ${resto.length?`<h3 style="margin:18px 0 4px">Outros preços</h3>
  <div class="scroll"><table class="stack"><thead><tr><th>Artigo</th><th>Fornecedor</th><th>Embalagem</th><th>Preço</th><th>Por unidade</th><th></th></tr></thead><tbody>
  ${resto.map(x=>`<tr><td>${esc(x.nome)}</td><td>${esc(x.fornecedor)}</td><td>${x.q!=null?fn(x.q,2)+' '+x.u:'–'}</td><td>${fn(x.preco,2)} €</td><td>${x.pu!=null?fn(x.pu,2)+' €/'+x.u:'–'}</td><td>${ivaT(x)}</td></tr>`).join('')}
  </tbody></table></div>
  <p class="note" style="margin:8px 0 0">Estes não têm dose no catálogo (ou não foram reconhecidos), por isso só se comparam à unidade. Abra o orçamento para dizer qual é o produto.</p>`:''}
 </div>
 <div class="card sec"><h2>Orçamentos recebidos</h2>
  ${O.length?`<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Fornecedor</th><th>Artigos</th><th>IVA</th><th>Validade</th><th></th></tr></thead><tbody>
  ${O.map(o=>`<tr><td>${fdate(o.data)}</td><td>${esc(o.fornecedor||'')}</td><td>${(o.itens||[]).length}<br><span class="note" style="margin:0">${esc((o.itens||[]).slice(0,3).map(i=>i.nome).join(', '))}${(o.itens||[]).length>3?'…':''}</span></td>
   <td>${o.iva==='sem'?'sem IVA':o.iva==='com'?'com IVA':'–'}</td><td>${o.validade?`${fdate(o.validade)} ${o.validade<today()?'<span class="tag t2">expirou</span>':''}`:'–'}</td>
   <td class="act"><button class="btn sm" data-oced="${esc(o.id)}">Abrir</button><button class="btn sm x" data-ocdel="${esc(o.id)}" aria-label="Apagar">✕</button></td></tr>`).join('')}
  </tbody></table></div>`:'<p class="note">Nenhum ainda.</p>'}</div>`;
}
function afterOrc(){
 $('#ocLer').onclick=()=>{const t=$('#ocTxt').value;if(!t.trim()){toast('Cole primeiro a mensagem');return}
  const R=lerWhats(t);
  if(!R.length){toast('Não encontrei preços nessa mensagem');return}
  R.length===1?openOrc(R[0]):openVarios(R)};
 $('#ocMao').onclick=()=>openOrc({data:today(),itens:[]});
 $('#ocAlvo').onchange=e=>{F.alvo=e.target.value;render()};
 $('#ocSo').onchange=e=>{F.so=e.target.checked;render()};
 document.querySelectorAll('[data-oced]').forEach(b=>b.onclick=()=>openOrc(S.orcamentos.get(b.dataset.oced)));
 document.querySelectorAll('[data-ocdel]').forEach(b=>b.onclick=()=>del('orcamentos',b.dataset.ocdel));
}

// Vários fornecedores na mesma conversa: diz-se o que se encontrou antes de guardar.
function openVarios(R){
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Preços de ${R.length} fornecedores</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">Nesta conversa vinham preços de mais do que um sítio. Guarde todos de uma vez e corrija depois, ou reveja um a um.</p>
 <div class="steps">${R.map((g,i)=>`<div class="step"><span><b>${esc(g.fornecedor||'(sem nome)')}</b> · ${g.itens.length} ${g.itens.length===1?'artigo':'artigos'} · ${fdate(g.data)}<br><span class="note" style="margin:0">${esc(g.itens.slice(0,4).map(x=>x.nome).join(', '))}${g.itens.length>4?'…':''}</span></span><button type="button" class="btn sm" data-ocg="${i}">Rever</button></div>`).join('')}</div>
 <div class="row qbt" style="margin-top:12px"><button type="button" class="btn" id="fc">Cancelar</button><button type="button" class="btn p" id="ocTodos">Guardar todos</button></div>`;
 const close=()=>{$('#dlg').close();render()};
 $('#fx').onclick=close;$('#fc').onclick=close;
 document.querySelectorAll('[data-ocg]').forEach(b=>b.onclick=()=>openOrc(R[+b.dataset.ocg]));
 $('#ocTodos').onclick=async()=>{$('#dlg').close();
  for(const g of R)await put('orcamentos',{...g,id:uid(),itens:g.itens.filter(x=>x.preco!=null)});
  toast(R.length+' orçamentos guardados')};
 $('#dlg').showModal();
}
/* ---------- janela de um orçamento ---------- */
function linhaHtml(it,i){
 return `<div class="ocl" data-i="${i}">
  <label class="f"><span>Artigo</span><input name="nome" value="${esc(it.nome||'')}" list="ocNomes"></label>
  <label class="f q"><span>Embalagem</span><input name="q" type="number" step="0.001" value="${it.q??''}"></label>
  <label class="f q"><span>Un.</span><select name="u">${UNS.map(u=>`<option${u===it.u?' selected':''}>${u}</option>`).join('')}</select></label>
  <label class="f q"><span>Preço (€)</span><input name="preco" type="number" step="0.01" value="${it.preco??''}"></label>
  <label class="f q"><span>IVA</span><select name="iva"><option value=""${it.iva?'':' selected'}>?</option><option value="sem"${it.iva==='sem'?' selected':''}>sem</option><option value="com"${it.iva==='com'?' selected':''}>com</option></select></label>
  <button type="button" class="btn sm x" data-ocrm="${i}" aria-label="Tirar esta linha">✕</button>
  <p class="note ocn">${it.ref?'Reconhecido: <b>'+esc(refNome(it.ref)||it.nome)+'</b>':'Não reconhecido — escreva o nome como está na sua lista de produtos para a app o ligar ao catálogo.'}${it.linha?'<br><i>'+esc(it.linha)+'</i>':''}</p></div>`;
}
function openOrc(rec){
 rec={itens:[],...rec};let itens=(rec.itens||[]).map(x=>({...x}));
 const pintar=()=>{$('#ocLinhas').innerHTML=itens.map((it,i)=>linhaHtml(it,i)).join('')||'<p class="note">Sem artigos. Carregue em «+ artigo».</p>';
  document.querySelectorAll('[data-ocrm]').forEach(b=>b.onclick=()=>{ler();itens.splice(+b.dataset.ocrm,1);pintar()})};
 const ler=()=>{document.querySelectorAll('.ocl').forEach(d=>{const i=+d.dataset.i,g=n=>d.querySelector(`[name=${n}]`);
  if(!itens[i])return;
  itens[i]={...itens[i],nome:g('nome').value.trim(),q:num(g('q').value),u:g('u').value,preco:num(g('preco').value),iva:g('iva').value}})};
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>${rec.id?'Orçamento':'Novo orçamento'}</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <div class="fg">
  <label class="f"><span>Fornecedor</span><input name="fornecedor" value="${esc(rec.fornecedor||'')}" required></label>
  <label class="f"><span>Data</span><input name="data" type="date" value="${esc(rec.data||today())}" required></label>
  <label class="f"><span>Válido até</span><input name="validade" type="date" value="${esc(rec.validade||'')}"></label>
  <label class="f"><span>IVA (do orçamento)</span><select name="iva"><option value=""${rec.iva?'':' selected'}>não diz</option><option value="sem"${rec.iva==='sem'?' selected':''}>preços sem IVA</option><option value="com"${rec.iva==='com'?' selected':''}>preços com IVA</option></select></label>
 </div>
 <datalist id="ocNomes">${[...prodLib(),...insLib()].map(x=>`<option value="${esc(x.nome)}">`).join('')}</datalist>
 <h3 style="margin:14px 0 6px">Artigos</h3>
 <div id="ocLinhas"></div>
 <div class="row" style="gap:6px;margin-top:8px"><button type="button" class="btn sm" id="ocAdd">+ artigo</button></div>
 <div class="row qbt" style="margin-top:12px"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar orçamento</button></div>`;
 const F2=$('#frm'),close=()=>{$('#dlg').close();render()};
 $('#fx').onclick=close;$('#fc').onclick=close;
 $('#ocAdd').onclick=()=>{ler();itens.push({nome:'',q:null,u:'L',preco:null,iva:''});pintar()};
 pintar();
 F2.onsubmit=async e=>{e.preventDefault();if(!F2.reportValidity())return;
  ler();
  const C=candidatos();
  const its=itens.filter(x=>x.nome&&x.preco!=null).map(x=>{
   // o nome pode ter sido corrigido à mão: volta a procurar o produto
   const p=procura(x.nome,C);
   const pu=x.q?x.preco/x.q:x.preco;
   return {...x,ref:p?p.v:x.ref||'',pu:Math.round(pu*1e4)/1e4}});
  if(!its.length){toast('Falta pelo menos um artigo com preço');return}
  const o={...rec,id:rec.id||uid(),itens:its};
  for(const el of F2.elements)if(el.name&&!el.closest('.ocl'))o[el.name]=el.value;
  $('#dlg').close();await put('orcamentos',o);
  toast(its.length===1?'Orçamento guardado':'Orçamento guardado com '+its.length+' artigos')};
 $('#dlg').showModal();
}
export {vOrc,afterOrc,openVarios,lerWhats,lerLinhaOrc,mensagens,custoHa,custoNPK,linhas,openOrc};
