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
const UNRE=/(\d+(?:[.,]\d+)?)\s*(toneladas?|tons?|litros?|lts?|lt|l|kgs?|kg|ks?|quilos?|quilo|gramas?|grs?|g|ml|cc|unidades?|unid|uni|un|doses?|sacos?|saco|bid(?:ao|ão|oes|ões)|garrafas?|cx|caixas?|big ?bags?|bb)\b/gi;
const unBase=u=>{u=fold(u).replace(/s$/,'');
 return /^(ton|tonelada)$/.test(u)?'ton':/^(l|lt|litro)$/.test(u)?'L':/^(kg|quilo|k)$/.test(u)?'kg':/^(ml|cc)$/.test(u)?'mL':/^(g|gr|grama)$/.test(u)?'g':'un'};
// tudo para litros ou quilos
const emBase=(v,u)=>u==='mL'?[v/1000,'L']:u==='g'?[v/1000,'kg']:u==='ton'?[v*1000,'kg']:[v,u];
// preços: "45€", "€45", "45,50 eur", e o preço já por unidade ("45 o litro", "12,5 €/kg")
const PRECO=/(?:€|eur\w*)\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(?:€|eur\w*)/gi;
const PORUN=/(?:€|eur\w*)?\s*\/\s*(tonelada|ton|litro|lt?|kgs?|kg|quilo|un\w*|ha)\b|\b(?:o|a|por|cada)\s+(tonelada|ton|litro|kilo|quilo|kg|lt|l|unidade|saco|dose)\b|(?:€|eur\w*)\s*(?:\/\s*)?(tonelada|ton|litro|lt|l|kg|k|quilo)\b/i;
// "745€ ton" -> 745 € por tonelada: diz a unidade em que o preço já vem
const unPorUn=t=>{const m=t.match(PORUN);if(!m)return null;const u=(m[1]||m[2]||m[3]||'').toLowerCase();
 return /^(tonelada|ton)$/.test(u)?'ton':/^(litro|lt?|l)$/.test(u)?'L':/^(kg|k|quilo|kilo)$/.test(u)?'kg':null};
const NAO=/\b(bom dia|boa tarde|boa noite|obrigad|cumpriment|at[ée] (?:j[áa]|logo)|ok|certo|combinad|whatsapp|imagem|v[íi]deo|ficheiro|chamada|mensagem apagada|encriptad)\b/i;
const IVAS=t=>/(?:mais|\+|s\s*\/|sem)\s*iva\b|\biva\s*(?:n[ãa]o|por)\s*inclu/i.test(t)?'sem'
 :/(?:c\s*\/|com)\s*iva\b|\biva\s*inclu/i.test(t)?'com':'';

const limpaNome=x=>String(x||'').replace(UNRE,' ').replace(PRECO,' ')
 .replace(/(?:€|eur\w*)/gi,' ')
 .replace(/\b(bb|big ?bags?|ton|tonelada|saco|sacos|cx|caixa|emb)\b/gi,' ')
 .replace(/\s{2,}/g,' ').replace(/^[\s,:;–—\-\/]+|[\s,:;–—\-\/]+$/g,'').trim();
// Uma linha de uma lista de preços -> um item, um cabeçalho, ou nada.
// As listas que chegam vêm quase sempre assim:
//   "- Oxicloreto de cobre – 50 kg"            (cabeçalho: o que se pediu e quanto)
//   "Curenox 25KG = 192.50€"                   (o produto, a embalagem e o preço)
//   "- Patentkali – 1.500 kg // 25KG = 17.85€" (tudo na mesma linha: o pedido antes do //, a oferta depois)
function lerLinhaOrc(t,C,ctx){
 if(NAO.test(t)&&!/\d/.test(t))return null;
 const cab=/^\s*[-–—•*]\s+/.test(t);
 let desc=t.replace(/^\s*[-–—•*]\s+/,'').trim(),ofe=desc;
 const bar=desc.search(/\/\/|\|\|/);
 if(bar>=0){ofe=desc.slice(bar+2).trim();desc=desc.slice(0,bar).trim()}
 // de um lado a embalagem, do outro o preço ("25KG = 19.20€")
 const ig=ofe.lastIndexOf('=');
 const embP=ig>=0?ofe.slice(0,ig):ofe,preP=ig>=0?ofe.slice(ig+1):ofe;
 const medidas=x=>[...String(x).matchAll(UNRE)].map(m=>({v:numPT(m[1]),u:unBase(m[2]),i:m.index,s:m[0]})).filter(x=>x.v!=null);
 const pre=[...preP.matchAll(PRECO)].map(m=>({v:numPT(m[1]||m[2]),i:m.index}));
 let precos=pre;
 if(!precos.length){// sem o símbolo: vale o último número com cêntimos, que é como se escrevem os preços
  const un=medidas(preP);
  precos=[...preP.matchAll(/(?<![\d,.])(\d{1,5}[.,]\d{1,2})(?![\d])/g)].map(m=>({v:numPT(m[1]),i:m.index}))
   .filter(x=>!un.some(u=>u.i===x.i)).slice(-1)}
 const preco=precos.length?precos[precos.length-1].v:null;
 // quanto foi pedido (fica do lado esquerdo do //, ou é o do cabeçalho anterior)
 const med=medidas(desc),ped=bar>=0&&med.length?med[med.length-1]:(cab&&med.length?med[med.length-1]:null);
 const nomeDesc=(ped&&bar>=0?desc.slice(0,ped.i):desc);
 if(preco==null||preco<=0||preco>1e6){
  // sem preço: é um cabeçalho, e o que traz (categoria e quantidade pedida) serve as linhas seguintes
  const curto=t.trim().length<=40&&t.trim().split(/\s+/).length<=5;
  return cab||(!/\d/.test(t)&&curto)?{kind:'cab',cat:limpaNome(nomeDesc).slice(0,60),pedido:ped?{v:emBase(ped.v,ped.u)[0],u:emBase(ped.v,ped.u)[1]}:null}:null}
 // embalagem: a medida do lado da oferta
 const emb=medidas(embP).find(x=>x.u!=='un'&&x.v>0)||null;
 let q=emb?emb.v:null,u=emb?emb.u:'un';
 if(q!=null)[q,u]=emBase(q,u);
 // o preço pode já vir por unidade ("745€ ton", "12,50 €/kg")
 const pun=unPorUn(ofe);
 let pu;
 if(pun){const[f,uu]=emBase(1,pun);pu=preco/f;u=uu;q=null}
 else pu=q?preco/q:preco;
 // o nome é a linha sem as medidas, sem os preços e sem as palavras de embalagem
 let nome=limpaNome(bar>=0?nomeDesc:embP)
  .replace(/^[^A-Za-zÀ-ÿ0-9]+/,'')
  .replace(/^(bom dia|boa tarde|boa noite|ol[áa]|viva)[!,.\s]*/i,'')
  .replace(/^(tenho|temos|tem|fica|sai|custa|[ée]|preço|pre[cç]o|o|a)\s+/i,'')
  .replace(/\s+(de|do|da|por|a|o|cada|custa|fica|sai|[ée]|pre[cç]o|embalagem|bid[ãa]o|garrafa|saco|caixa|cx|emb)\s*$/i,'')
  .replace(/[\s,:;–—-]+$/,'').trim();
 if(nome.length<3)nome=(bar>=0?desc:t).slice(0,60);
 const prod=procura(nome,C)||procura(t,C);
 // "Fuego (Oxifluorfena)": o que vem entre parênteses costuma ser a substância ativa
 const par=t.match(/\(([^)]{3,40})\)/);
 const sub0=par&&!/\d\s*-\s*\d/.test(par[1])&&/[a-zà-ú]{4}/i.test(par[1])?par[1].trim():'';
 const pedido=ped&&bar>=0?{v:emBase(ped.v,ped.u)[0],u:emBase(ped.v,ped.u)[1]}:(ctx&&ctx.pedido)||null;
 const cat=(bar>=0||!ctx||!ctx.cat?nome:ctx.cat).slice(0,60);
 return {nome:prod?prod.nome:nome.slice(0,60),ref:prod?prod.v:'',cat,sub0,
  q:q!=null?Math.round(q*1000)/1000:null,u,preco:Math.round(preco*100)/100,
  pu:pu!=null?Math.round(pu*1e4)/1e4:null,pedido,iva:IVAS(t),linha:t.slice(0,160),ok:!!prod};
}
// Texto colado -> um orçamento por fornecedor. Uma conversa (ou uma colagem de várias)
// pode trazer vários: quando não há cabeçalhos do WhatsApp, uma linha curta sem preços
// começa um fornecedor novo ("Mundagro", "Rodrigues e Lourenço").
const EUS=/^(eu|me|you|tu|n[óo]s)$/i;
const GEN=/^(cota[cç][aã]o|pre[cç]os?|or[cç]amento|proposta|lista|tabela|valores|preçario|pre[cç]ario)\b/i;
function nomeSeccao(l){
 const t=String(l||'').trim();
 if(!t||/\d/.test(t)||t.length>40)return null;
 if(/^[-–—•*]/.test(t))return null;// é um cabeçalho da lista, não um fornecedor
 if(t.split(/\s+/).filter(Boolean).length>4)return null;// uma frase, não um nome
 if(/[.!?]$/.test(t))return null;
 return GEN.test(t)?'':t;// "Cotação" não é nome de ninguém: fica por dizer
}
function lerWhats(txt){
 loadCat();const C=candidatos(),M=mensagens(txt);
 const semCab=!M.some(m=>m.quem),G=[],porNome=new Map();
 let ctx={cat:'',pedido:null},cur=null;
 const novo=nome=>{cur={fornecedor:nome||'',itens:[],datas:[],notas:[]};G.push(cur);return cur};
 const daMensagem=m=>{const k=m.quem||'';
  if(!porNome.has(k))porNome.set(k,novo(EUS.test(k)?'':k));
  return porNome.get(k)};
 for(const m of M)for(const l of m.linhas){
  if(semCab){const nm=nomeSeccao(l);
   if(nm!==null){novo(nm);ctx={cat:'',pedido:null};continue}}
  const g=semCab?(cur||novo('')):daMensagem(m);
  const it=lerLinhaOrc(l,C,ctx);
  if(!it){if(/[A-Za-zÀ-ÿ]{4,}/.test(l)&&g.notas.length<8)g.notas.push(l.slice(0,120));continue}
  if(it.kind==='cab'){ctx={cat:it.cat,pedido:it.pedido};continue}
  g.itens.push(it);if(m.data)g.datas.push(m.data)}
 return G.filter(g=>g.itens.length).map(g=>({fornecedor:g.fornecedor,data:g.datas.sort().pop()||today(),
  iva:g.itens.map(i=>i.iva).find(Boolean)||'',notas:g.notas.join(' · ').slice(0,300),itens:g.itens}))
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
const substDe=it=>{const c=catDe(it.ref);if(c&&c.subst)return c.subst;return it.sub0||insDe(it.ref)?.npk||''};
// todas as linhas de todos os orçamentos, já com as contas feitas
function linhas(alvo){
 const out=[];
 // a quantidade que se pediu costuma vir só na lista de um fornecedor: vale para os outros
 // que cotaram a mesma coisa, senão não se compara o custo do fornecimento
 const PED=new Map();
 for(const o of all('orcamentos'))for(const it of o.itens||[])
  if(it.pedido){for(const k of [fold(it.cat||''),fold(it.nome||'')])if(k&&!PED.has(k))PED.set(k,it.pedido)}
 for(const o of all('orcamentos'))for(const it of o.itens||[]){
  const x={...it,oid:o.id,fornecedor:o.fornecedor||it.quem||'(sem fornecedor)',data:o.data,validade:o.validade,
   iva:it.iva||o.iva||'',subst:substDe(it)};
  x.ha=custoHa(x,alvo);x.npk=custoNPK(x);
  // quanto custaria a quantidade que se pediu
  if(!x.pedido)x.pedido=PED.get(fold(x.cat||''))||PED.get(fold(x.nome||''))||null;
  x.total=x.pedido&&x.pedido.u===x.u&&x.pu!=null?x.pedido.v*x.pu:null;
  out.push(x)}
 return out;
}
const valido=x=>!x.validade||x.validade>=today();
// preços que não estão todos na mesma base de IVA não se comparam de ânimo leve
// ---- juntar o que é a mesma coisa ----------------------------------------
// Os fornecedores escrevem o mesmo produto de maneiras diferentes ("Fuego", "Fuego
// (Oxifluorfena)", "Montana Supra 450 SL") e às vezes com gralhas ("Patenkali").
// Normaliza-se o nome, tiram-se os códigos de formulação e o NPK, e juntam-se as linhas
// que partilham a substância, a categoria da lista ou o nome.
const FORM=/\b(ec|wg|sc|sl|wp|od|cs|se|ew|ze|me|wdg|dc|sg|ulv|flow|big|bags?|bb|pellets?|granulad[oa]s?|micro)\b/g;
const canon=n=>fold(String(n||'')).replace(/\([^)]*\)/g,' ')
 .replace(/\b\d+\s*-\s*\d+\s*-\s*\d+\b/g,' ').replace(FORM,' ')
 .replace(/[^a-z0-9]+/g,' ').replace(/\s{2,}/g,' ').trim();
const sig=n=>canon(n).split(' ').filter(w=>w.length>=3);
function dist(a,b){if(Math.abs(a.length-b.length)>2)return 9;const d=[...Array(b.length+1).keys()];
 for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;
  for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}
 return d[b.length]}
function mesmoNome(a,b){const ca=canon(a),cb=canon(b);if(!ca||!cb)return false;
 if(ca===cb)return true;
 const sa=sig(a),sb=sig(b),int=sa.filter(w=>sb.includes(w));
 if(int.length>=2)return true;
 return sa.length===1&&sb.length===1&&dist(sa[0],sb[0])<=1}
function agrupar(L){
 const pai=L.map((_,i)=>i),ach=i=>pai[i]===i?i:(pai[i]=ach(pai[i])),jun=(a,b)=>{a=ach(a);b=ach(b);if(a!==b)pai[b]=a};
 const ch=new Map();
 L.forEach((x,i)=>{for(const k of [canon(x.subst),canon(x.cat)]){if(!k)continue;
  if(ch.has(k))jun(ch.get(k),i);else ch.set(k,i)}});
 for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++)
  if(ach(i)!==ach(j)&&mesmoNome(L[i].nome,L[j].nome))jun(i,j);
 const G=new Map();L.forEach((x,i)=>{const r=ach(i);if(!G.has(r))G.set(r,[]);G.get(r).push(x)});
 for(const g of G.values())g.sort((a,b)=>(a.total??(a.pu!=null?a.pu*1e6:9e9))-(b.total??(b.pu!=null?b.pu*1e6:9e9)));
 return [...G.values()].map(g=>[rotulo(g),g]).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0],'pt'))}
// o nome do grupo: a substância ou a categoria que mais se repete, senão o nome mais curto
function rotulo(G){const c={};
 for(const x of G){const k=String(x.subst||x.cat||'').trim();if(!k)continue;
  const f=fold(k);(c[f]=c[f]||{n:0,t:k}).n++}
 const b=Object.values(c).sort((a,b)=>b.n-a.n||b.t.length-a.t.length)[0];
 return b&&(b.n>1||G.length===1)?b.t:[...G].map(x=>x.nome).sort((a,b)=>a.length-b.length)[0]||''}
// O que o utilizador precisa de comprar, dito por ele ("matéria orgânica, 6.000 kg").
// Serve para dar o custo do fornecimento mesmo quando nenhum fornecedor repetiu a quantidade.
const necs=()=>(cfg().nec||[]).filter(x=>x&&x.q&&+x.v>0);
// a necessidade que corresponde a um grupo de preços (pelo texto, com as mesmas regras dos nomes)
function necDe(lb,G){
 for(const n of necs()){
  if(mesmoNome(n.q,lb)||canon(n.q)&&canon(lb).includes(canon(n.q)))return n;
  if(G.some(x=>mesmoNome(n.q,x.nome)||mesmoNome(n.q,x.cat||'')))return n}
 return null}
// o que um fornecedor diz vale para o grupo todo: a quantidade pedida e o título do adubo
function herda(gs){for(const[lb,G]of gs){
  const N=necDe(lb,G);
  const p=G.map(x=>x.pedido).find(Boolean)||(N?{v:+N.v,u:N.u,meu:true}:null);
  if(p)for(const x of G)if((!x.pedido||p.meu)&&x.u===p.u){x.pedido=p;x.total=x.pu!=null?p.v*x.pu:null}
  const np=G.map(x=>x.npk).find(Boolean);
  if(np)for(const x of G)if(!x.npk&&x.pu!=null)x.npk={npk:np.npk,nut:np.nut.map(([k,v])=>[k,v*(x.pu/G.find(y=>y.npk===np).pu)])};
  G.sort((a,b)=>(a.total??(a.pu!=null?a.pu*1e6:9e9))-(b.total??(b.pu!=null?b.pu*1e6:9e9)))}
 return gs}
// Quanto fica cada orçamento para as quantidades pedidas, contando a opção mais barata
// de cada necessidade — e em quantas necessidades esse fornecedor deu preço.
function totais(){const T=new Map();
 for(const[,G]of herda(agrupar(linhas('')))){
  if(!G.some(x=>x.total!=null))continue;
  const best=new Map();
  for(const x of G){if(x.total==null)continue;
   if(!best.has(x.oid)||x.total<best.get(x.oid))best.set(x.oid,x.total)}
  for(const[oid,v]of best){const o=T.get(oid)||{t:0,n:0};o.t+=v;o.n++;T.set(oid,o)}}
 return T}
// quanto fica o orçamento todo, para as quantidades que se pediram
/* ---------- a escolha: o que comprar e a quem ----------------------------
   Comparar preços é meio caminho; o que falta é a decisão. Para cada coisa de
   que se precisa, a app escolhe a opção mais barata e arruma a compra por
   fornecedor, com o texto da encomenda pronto a enviar. O que se paga são
   embalagens inteiras (50 kg em sacos de 20 kg são 3 sacos), por isso a conta
   da escolha é essa e não a regra de três. A escolha muda-se à mão
   (`config.ocEsc`, por grupo): nem sempre se compra ao mais barato. */
// quanto custa de facto a quantidade de que preciso, neste fornecedor
function fornecer(x,ped){
 if(x.pu==null||!ped||ped.u!==x.u||!(ped.v>0))return null;
 const lin=ped.v*x.pu;
 if(!(x.q>0)||x.preco==null)return {custo:lin,qtd:ped.v,n:null,lin};
 const n=Math.max(1,Math.ceil(ped.v/x.q-1e-9));
 return {custo:Math.round(n*x.preco*100)/100,qtd:Math.round(n*x.q*1000)/1000,n,lin};
}
const escKey=lb=>fold(lb).slice(0,40);
// uma linha de decisão por necessidade: as opções (a melhor de cada fornecedor) e a escolhida
function escolha(){
 const pin=cfg().ocEsc||{};const out=[];
 for(const[lb,G]of herda(agrupar(linhas('').filter(valido)))){
  const ped=G.map(x=>x.pedido).find(Boolean);if(!ped)continue;
  const ops=G.map(x=>({x,f:fornecer(x,ped)})).filter(o=>o.f).sort((a,b)=>a.f.custo-b.f.custo);
  if(!ops.length)continue;
  const vis=new Set(),porF=[];
  for(const o of ops){const k=fold(o.x.fornecedor);if(vis.has(k))continue;vis.add(k);porF.push(o)}
  const k=escKey(lb),sel=porF.find(o=>o.x.oid===pin[k])||porF[0];
  out.push({lb,k,ped,ops:porF,sel,manual:sel!==porF[0],caro:porF[porF.length-1]})}
 return out.sort((a,b)=>b.sel.f.custo-a.sel.f.custo);
}
// os fornecedores que cotaram tudo — às vezes compensa perder uns euros e fazer uma encomenda só
function umSo(E){
 if(!E.length)return [];
 const M=new Map();
 for(const e of E)for(const o of e.ops){const r=M.get(o.x.fornecedor)||{n:0,t:0};r.n++;r.t+=o.f.custo;M.set(o.x.fornecedor,r)}
 return [...M].filter(([,r])=>r.n===E.length).map(([f,r])=>({f,t:r.t})).sort((a,b)=>a.t-b.t);
}
// a encomenda escrita, para colar no WhatsApp
function textoEnc(forn,E){
 const L=E.filter(e=>e.sel.x.fornecedor===forn);
 return `Bom dia. Queria encomendar:\n`+L.map(e=>{const x=e.sel.x,f=e.sel.f;
  return `- ${x.nome}: ${f.n?`${f.n} × ${fn(x.q,2)} ${x.u}`:`${fn(e.ped.v,0)} ${e.ped.u}`}`+
   (x.preco!=null?` (a ${fn(x.preco,2)} €)`:'')}).join('\n')+
  `\n\nTotal: ${fn(L.reduce((a,e)=>a+e.sel.f.custo,0),2)} €\nObrigado.`;
}
const copiar=async t=>{try{await navigator.clipboard.writeText(t)}
 catch(e){const ta=document.createElement('textarea');ta.value=t;ta.style.position='fixed';ta.style.opacity='0';
  document.body.appendChild(ta);ta.select();try{document.execCommand('copy')}catch(_){}ta.remove()}
 toast('Encomenda copiada')};
const mistura=L=>new Set(L.map(x=>x.iva||'')).size>1;
// chave de agrupamento: mesma substância (ou, sem catálogo, o nome)
const grpKey=x=>fold(x.subst||'')||'nome:'+fold(x.nome||'');

/* ---------- página ---------- */
let F={alvo:'',so:true};
function vOrc(){
 loadCat();
 const O=all('orcamentos').sort((a,b)=>String(b.data||'').localeCompare(String(a.data||'')));
 let TT=new Map();try{TT=totais()}catch(e){console.error(e)}
 let E=[];try{E=escolha()}catch(e){console.error(e)}
 const EF=new Map();for(const e of E){const r=EF.get(e.sel.x.fornecedor)||[];r.push(e);EF.set(e.sel.x.fornecedor,r)}
 const Etot=E.reduce((a,e)=>a+e.sel.f.custo,0),Ecaro=E.reduce((a,e)=>a+e.caro.f.custo,0),US=umSo(E);
 let L=linhas(F.alvo);
 if(F.so)L=L.filter(valido);
 if(F.alvo)L=L.filter(x=>x.ha||!x.ref);
 const comHa=L.filter(x=>x.ha).sort((a,b)=>a.ha.ha-b.ha.ha);
 const adub=L.filter(x=>!x.ha&&x.npk).sort((a,b)=>a.npk.nut[0][1]-b.npk.nut[0][1]);
 const resto=L.filter(x=>!x.ha&&!x.npk).sort((a,b)=>(a.pu??9e9)-(b.pu??9e9));
 const ivaT=x=>x.iva==='sem'?'<span class="tag t1">s/ IVA</span>':x.iva==='com'?'<span class="tag t0">c/ IVA</span>':'<span class="tag t9">IVA?</span>';
 const gHa=herda(agrupar(comHa)),gAd=herda(agrupar(adub)),gOut=herda(agrupar(resto));
 const melhor=comHa.slice().sort((a,b)=>a.ha.ha-b.ha.ha)[0]||null;
 return `<div class="top"><div><h1>Orçamentos</h1><p>Cole aqui os preços que recebe pelo WhatsApp. A app junta tudo e compara pelo que interessa: o custo por hectare tratado.</p></div></div>
 <div class="card sec"><h2>Colar preços do WhatsApp</h2>
  <textarea id="ocTxt" rows="4" placeholder="Cole a mensagem (ou a conversa exportada). Ex.: Score 250 EC 1L 45€ · Captan 80 WG 5kg 62,50 + iva" style="width:100%"></textarea>
  <div class="row" style="gap:6px;margin-top:8px"><button type="button" class="btn p" id="ocLer">Ler preços</button><button type="button" class="btn" id="ocMao">Escrever à mão</button></div>
  <p class="note" style="margin:8px 0 0">Nada sai do telemóvel: a leitura é feita aqui. O que a app não perceber mostra-se para corrigir antes de guardar.</p></div>
 <div class="card sec"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">O que preciso comprar</h2><button type="button" class="btn sm" id="ocNec">${necs().length?'Alterar':'Dizer as quantidades'}</button></div>
  ${necs().length?`<div class="steps" style="margin-top:10px">${necs().map(n=>`<div class="step"><span><b>${esc(n.q)}</b></span><span class="tag t1">${fn(+n.v,0)} ${esc(n.u)}</span></div>`).join('')}</div>`
   :'<p class="note">Diga aqui de quanto precisa de cada coisa ("matéria orgânica, 6.000 kg") e os preços passam todos a mostrar quanto fica o fornecimento, mesmo quando o fornecedor não repetiu a quantidade na lista.</p>'}</div>
 ${E.length?`<div class="card sec"><h2>A melhor compra</h2>
  <p class="note" style="margin:0 0 10px">De cada coisa que precisa, a app fica com o preço mais baixo e conta as embalagens inteiras (50 kg em sacos de 20 kg são 3 sacos). Dá <b>${fn(Etot,0)} €</b> em ${EF.size} ${EF.size===1?'fornecedor':'fornecedores'}${Ecaro>Etot+1?`, menos <b>${fn(Ecaro-Etot,0)} €</b> do que comprar tudo ao mais caro`:''}.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Preciso</th><th>A quem comprar</th><th>Quanto</th><th>Custo</th><th></th></tr></thead><tbody>
  ${E.map(e=>`<tr><td><b>${esc(e.lb)}</b><br><span class="note" style="margin:0">${fn(e.ped.v,0)} ${esc(e.ped.u)}</span></td>
   <td><select data-ock="${esc(e.k)}" aria-label="A quem comprar ${esc(e.lb)}">${e.ops.map((o,i)=>`<option value="${esc(o.x.oid)}"${o===e.sel?' selected':''}>${esc(o.x.fornecedor)} · ${fn(o.f.custo,0)} €${i===0?' ★':''}</option>`).join('')}</select>${e.manual?'<br><span class="note" style="margin:0">escolha sua</span>':''}</td>
   <td>${e.sel.f.n?`${e.sel.f.n} × ${fn(e.sel.x.q,2)} ${esc(e.sel.x.u)}`:`${fn(e.ped.v,0)} ${esc(e.ped.u)}`}${e.sel.f.qtd>e.ped.v+1e-6?`<br><span class="note" style="margin:0">dá ${fn(e.sel.f.qtd,0)} ${esc(e.ped.u)}</span>`:''}</td>
   <td><b>${fn(e.sel.f.custo,2)} €</b>${e.sel.x.pu!=null?`<br><span class="note" style="margin:0">${fn(e.sel.x.pu,e.sel.x.pu<1?3:2)} €/${esc(e.sel.x.u)}</span>`:''}</td>
   <td>${ivaT(e.sel.x)}</td></tr>`).join('')}
  </tbody></table></div>
  <p class="note" style="margin:6px 0 0">★ é o mais barato. Troque o fornecedor na lista se quiser comprar a outro — a app refaz as contas e a encomenda.</p>
  <div class="steps" style="margin-top:12px">${[...EF].map(([f,G])=>`<div class="step"><span><b>${esc(f)}</b><br><span class="note" style="margin:0">${esc(G.map(e=>e.sel.x.nome).join(', '))}</span></span>
   <span class="albt"><b>${fn(G.reduce((a,e)=>a+e.sel.f.custo,0),0)} €</b><button type="button" class="btn sm" data-occopy="${esc(f)}">Copiar encomenda</button></span></div>`).join('')}</div>
  ${US.length?`<p class="note" style="margin:10px 0 0">Tudo a um fornecedor só: <b>${esc(US[0].f)}</b> por ${fn(US[0].t,0)} €${US[0].t>Etot+1?` — mais ${fn(US[0].t-Etot,0)} € do que repartir, mas é uma encomenda em vez de ${EF.size}`:''}.</p>`:''}
  ${mistura(E.map(e=>e.sel.x))?`<p class="note" style="margin:6px 0 0;color:var(--amber)">Atenção: esta conta mistura preços com IVA e sem IVA.</p>`:''}
 </div>`:''}
 <div class="card sec"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h2 style="margin:0">Comparar</h2>
  <div class="row" style="gap:6px;align-items:center"><select id="ocAlvo" aria-label="Para que inimigo"><option value="">Todos os produtos</option>${ALVOS.map(a=>`<option value="${esc(a)}"${F.alvo===a?' selected':''}>${esc(a)}</option>`).join('')}</select>
  <label class="row" style="gap:4px;align-items:center;margin:0"><input type="checkbox" id="ocSo"${F.so?' checked':''}> <span class="note" style="margin:0">só válidos</span></label></div></div>
  ${!L.length?emptyBox('Ainda não há preços','Cole aí em cima a mensagem de um fornecedor e os preços aparecem aqui, prontos a comparar.'):''}
  ${comHa.length?`<p class="note" style="margin:10px 0 4px">${F.alvo?`Para <b>${esc(F.alvo)}</b>: dose autorizada × preço, por hectare.`:'Custo por hectare com a dose autorizada de cada produto.'} ${melhor?`O mais barato é <b>${esc(melhor.nome)}</b> de ${esc(melhor.fornecedor)}, a ${fn(melhor.ha.ha,2)} €/ha.`:''}</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Produto</th><th>Fornecedor</th><th>Embalagem</th><th>Preço</th><th>Dose</th><th>€/ha</th><th>IS</th><th></th></tr></thead><tbody>
  ${gHa.map(([lb,g])=>g.map((x,i)=>`<tr${x===melhor?' class="best"':''}>
   <td>${esc(x.nome)}${i===0&&lb&&fold(lb)!==fold(x.nome)?`<br><span class="note" style="margin:0">${esc(lb)}</span>`:''}${g.length>1&&i>0?'<br><span class="note" style="margin:0">o mesmo que acima</span>':''}</td>
   <td>${esc(x.fornecedor)}<br><span class="note" style="margin:0">${x.data?fdate(x.data):''}</span></td>
   <td>${x.q!=null?fn(x.q,2)+' '+x.u:'–'}</td>
   <td>${fn(x.preco,2)} €<br><span class="note" style="margin:0">${x.pu!=null?fn(x.pu,2)+' €/'+x.u:''}</span></td>
   <td>${fn(x.ha.q,x.ha.q<1?3:2)} ${esc(x.ha.un)}</td>
   <td><b>${fn(x.ha.ha,2)} €</b>${x.u!==(x.ha.un[0]==='L'?'L':'kg')?'<span title="O preço veio em '+x.u+' e a dose é em '+esc(x.ha.un)+': confirme a embalagem." style="color:var(--amber)"> ?</span>':''}</td>
   <td>${x.ha.is!=null?x.ha.is+' d':'–'}${x.ha.n!=null?`<br><span class="note" style="margin:0">máx. ${x.ha.n}×</span>`:''}</td>
   <td>${ivaT(x)}</td></tr>`).join('')).join('')}
  </tbody></table></div>
  ${comHa.length>1&&gHa.length>1?`<p class="note" style="margin:8px 0 0">Produtos de substâncias diferentes fazem o mesmo serviço mas não são iguais: veja o intervalo de segurança e o número de aplicações, e não repita o mesmo modo de ação seguido.</p>`:''}
  ${mistura(comHa)?`<p class="note" style="margin:4px 0 0;color:var(--amber)">Atenção: há preços com IVA e outros sem (ou por dizer). Antes de decidir, ponha-os todos na mesma base.</p>`:''}`:''}
  ${adub.length?`<h3 style="margin:18px 0 4px">Adubos — preço do nutriente</h3>
  <div class="scroll"><table class="stack"><thead><tr><th>Adubo</th><th>Fornecedor</th><th>Embalagem</th><th>Por unidade</th><th>Por nutriente</th>${adub.some(x=>x.total)?'<th>Para o pedido</th>':''}<th></th></tr></thead><tbody>
  ${gAd.flatMap(([,g])=>g).map((x,i)=>`<tr${i===0&&adub.length>1?' class="best"':''}><td>${esc(x.nome)}</td><td>${esc(x.fornecedor)}</td><td>${x.q!=null?fn(x.q,2)+' '+x.u:'–'}</td>
   <td>${x.pu!=null?fn(x.pu,x.pu<1?3:2)+' €/'+x.u:'–'}</td><td>${x.npk.nut.map(([k,v])=>`${k}: <b>${fn(v,2)} €/kg</b>`).join(' · ')}</td>
   ${adub.some(y=>y.total)?`<td>${x.total?fn(x.total,0)+' €':'–'}${x.pedido?`<br><span class="note" style="margin:0">${fn(x.pedido.v,0)} ${x.pedido.u}</span>`:''}</td>`:''}<td>${ivaT(x)}</td></tr>`).join('')}
  </tbody></table></div>`:''}
  ${resto.length?`<h3 style="margin:18px 0 4px">Outros preços</h3>
  ${gOut.map(([c,G])=>`${c?`<p class="note" style="margin:10px 0 2px"><b>${esc(c)}</b>${G[0].pedido?` · pediu ${fn(G[0].pedido.v,0)} ${G[0].pedido.u}`:''}</p>`:''}
  <div class="scroll"><table class="stack"><thead><tr><th>Artigo</th><th>Fornecedor</th><th>Embalagem</th><th>Preço</th><th>Por unidade</th>${G.some(x=>x.total)?'<th>Para o pedido</th>':''}<th></th></tr></thead><tbody>
  ${G.map((x,i)=>`<tr${i===0&&G.length>1?' class="best"':''}><td>${esc(x.nome)}</td><td>${esc(x.fornecedor)}</td><td>${x.q!=null?fn(x.q,2)+' '+x.u:'–'}</td><td>${fn(x.preco,2)} €</td><td><b>${x.pu!=null?fn(x.pu,x.pu<1?3:2)+' €/'+x.u:'–'}</b></td>${G.some(y=>y.total)?`<td>${x.total?fn(x.total,0)+' €':'–'}</td>`:''}<td>${ivaT(x)}</td></tr>`).join('')}
  </tbody></table></div>`).join('')}
  <p class="note" style="margin:8px 0 0">Aqui a app não sabe a dose (o produto não está no catálogo ou não foi reconhecido), por isso compara à unidade — e, quando disse ao fornecedor a quantidade que queria, mostra quanto fica esse fornecimento.</p>`:''}
 </div>
 <div class="card sec"><h2>Orçamentos recebidos</h2>
  ${O.length?`<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Fornecedor</th><th>Artigos</th><th>Para o que pediu</th><th>IVA</th><th>Validade</th><th></th></tr></thead><tbody>
  ${O.map(o=>`<tr><td>${fdate(o.data)}</td><td>${o.fornecedor?esc(o.fornecedor):'<span class="tag t1">por dizer</span>'}</td><td>${(o.itens||[]).length}<br><span class="note" style="margin:0">${esc((o.itens||[]).slice(0,3).map(i=>i.nome).join(', '))}${(o.itens||[]).length>3?'…':''}</span></td>
   <td>${(()=>{const T=TT.get(o.id);return T?`<b>${fn(T.t,0)} €</b><br><span class="note" style="margin:0">${T.n} ${T.n===1?'necessidade':'necessidades'}</span>`:'–'})()}</td>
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
 $('#ocNec').onclick=openNec;
 $('#ocAlvo').onchange=e=>{F.alvo=e.target.value;render()};
 $('#ocSo').onchange=e=>{F.so=e.target.checked;render()};
 document.querySelectorAll('[data-ock]').forEach(se=>se.onchange=async()=>{const c=cfg();
  await put('config',{...c,id:'geral',ocEsc:{...(c.ocEsc||{}),[se.dataset.ock]:se.value}})});
 document.querySelectorAll('[data-occopy]').forEach(b=>b.onclick=()=>copiar(textoEnc(b.dataset.occopy,escolha())));
 document.querySelectorAll('[data-oced]').forEach(b=>b.onclick=()=>openOrc(S.orcamentos.get(b.dataset.oced)));
 document.querySelectorAll('[data-ocdel]').forEach(b=>b.onclick=()=>del('orcamentos',b.dataset.ocdel));
}

// O que é preciso comprar e quanto: serve para dar o custo do fornecimento a todos os preços.
function openNec(){
 let L=necs().map(x=>({...x}));if(!L.length)L=[{q:'',v:'',u:'kg'}];
 const linha=(x,i)=>`<div class="ocl" data-i="${i}">
  <label class="f"><span>O quê</span><input name="q" value="${esc(x.q||'')}" placeholder="matéria orgânica" list="ocNecL"></label>
  <label class="f q"><span>Quanto</span><input name="v" type="number" step="any" value="${x.v??''}"></label>
  <label class="f q"><span>Un.</span><select name="u">${UNS.map(u=>`<option${u===x.u?' selected':''}>${u}</option>`).join('')}</select></label>
  <button type="button" class="btn sm x" data-necrm="${i}" aria-label="Tirar">✕</button></div>`;
 // sugestões: as coisas que já apareceram nos orçamentos
 const sug=[...new Set(all('orcamentos').flatMap(o=>(o.itens||[]).map(i=>i.cat||i.nome)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt'));
 const ler=()=>{document.querySelectorAll('.ocl').forEach(d=>{const i=+d.dataset.i,g=n=>d.querySelector(`[name=${n}]`);
  if(L[i])L[i]={q:g('q').value.trim(),v:num(g('v').value),u:g('u').value}})};
 const pintar=()=>{$('#ocNecL2').innerHTML=L.map(linha).join('');
  document.querySelectorAll('[data-necrm]').forEach(b=>b.onclick=()=>{ler();L.splice(+b.dataset.necrm,1);if(!L.length)L=[{q:'',v:'',u:'kg'}];pintar()})};
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>O que preciso comprar</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">Uma linha por necessidade, com a quantidade para a campanha. A app liga cada uma aos preços pelo nome — "cobre" apanha o Curenox e o Cuprocaffaro, "matéria orgânica" apanha os granulados.</p>
 <datalist id="ocNecL">${sug.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
 <div id="ocNecL2"></div>
 <div class="row" style="gap:6px;margin-top:8px"><button type="button" class="btn sm" id="ocNecAdd">+ necessidade</button></div>
 <div class="row qbt" style="margin-top:12px"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar</button></div>`;
 const F2=$('#frm'),close=()=>{$('#dlg').close();render()};
 $('#fx').onclick=close;$('#fc').onclick=close;
 $('#ocNecAdd').onclick=()=>{ler();L.push({q:'',v:'',u:'kg'});pintar()};
 pintar();
 F2.onsubmit=async e=>{e.preventDefault();ler();
  const nec=L.filter(x=>x.q&&+x.v>0);
  $('#dlg').close();await put('config',{...cfg(),id:'geral',nec});
  toast(nec.length?'Quantidades guardadas':'Quantidades apagadas')};
 $('#dlg').showModal();
}
// Vários fornecedores na mesma conversa: diz-se o que se encontrou antes de guardar.
function openVarios(R){
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Preços de ${R.length} fornecedores</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">Nesta colagem vinham preços de mais do que um sítio. Confirme quem é cada um — o nome pode não vir escrito — e guarde todos de uma vez, ou reveja um a um.</p>
 <div class="steps">${R.map((g,i)=>`<div class="step"><span style="min-width:0">
  <input data-ocf="${i}" value="${esc(g.fornecedor||'')}" placeholder="Nome do fornecedor" style="width:100%;max-width:260px">
  <span class="note" style="margin:2px 0 0;display:block">${g.itens.length} ${g.itens.length===1?'artigo':'artigos'} · ${fdate(g.data)} · ${esc(g.itens.slice(0,4).map(x=>x.nome).join(', '))}${g.itens.length>4?'…':''}${g.notas?'<br>'+esc(g.notas):''}</span></span>
  <button type="button" class="btn sm" data-ocg="${i}">Rever</button></div>`).join('')}</div>
 <div class="row qbt" style="margin-top:12px"><button type="button" class="btn" id="fc">Cancelar</button><button type="button" class="btn p" id="ocTodos">Guardar todos</button></div>`;
 const close=()=>{$('#dlg').close();render()};
 $('#fx').onclick=close;$('#fc').onclick=close;
 const nomes=()=>document.querySelectorAll('[data-ocf]').forEach(i=>R[+i.dataset.ocf].fornecedor=i.value.trim());
 document.querySelectorAll('[data-ocg]').forEach(b=>b.onclick=()=>{nomes();openOrc(R[+b.dataset.ocg])});
 $('#ocTodos').onclick=async()=>{nomes();$('#dlg').close();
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
export {vOrc,afterOrc,openNec,openVarios,lerWhats,lerLinhaOrc,mensagens,custoHa,custoNPK,linhas,openOrc,escolha,fornecer,umSo,textoEnc};
