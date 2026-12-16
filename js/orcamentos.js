// Orçamentos: preços pedidos aos fornecedores (quase sempre pelo WhatsApp) juntos num sítio só,
// para comparar o que é comparável. Sem IA e sem rede: o texto é lido por regras, como o registo
// por frase e as faturas do Stock. O que a app não perceber corrige-se à mão antes de guardar.
//
// O que é a mesma coisa fica junto — o mesmo produto noutro fornecedor, a mesma substância
// com outro nome comercial, o mesmo adubo com outra marca — e de cada preço mostra-se só o
// que decide a compra: a embalagem, quanto custa e quanto custa a unidade (€/kg ou €/L).
// A dose, o intervalo de segurança e o custo por hectare são questões da altura de tratar,
// não da altura de comprar, e só atrapalhavam a leitura. Os preços dos fornecedores vêm
// sempre sem IVA: só se marca a linha quando algum vier com IVA incluído.
import {$,esc,fdate,fn,num,today,uid} from './util.js';
import {S,all,cfg,del,put} from './dados.js';
import {CAT,fold,insLib,loadCat,prodLib} from './tratamentos.js';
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
 :/(?:c\s*\/|com)\s*iva\b|\biva\s*inclu/i.test(t)?'com':'sem';// nada dito: por cá os preços dos fornecedores vêm sempre sem IVA

const limpaNome=x=>String(x||'').replace(UNRE,' ').replace(PRECO,' ')
 .replace(/(?:€|eur\w*)/gi,' ')
 .replace(/\b(bb|big ?bags?|ton|tonelada|saco|sacos|cx|caixa|emb)\b/gi,' ')
 .replace(/\s{2,}/g,' ').replace(/^[\s,:;–—\-\/]+|[\s,:;–—\-\/]+$/g,'').trim();
// Uma linha de uma lista de preços -> um item, um cabeçalho, ou nada.
// As listas que chegam vêm quase sempre assim:
//   "- Oxicloreto de cobre – 50 kg"            (cabeçalho: o que se pediu e quanto)
//   "Curenox 25KG = 192.50€"                   (o produto, a embalagem e o preço)
//   "- Patentkali – 1.500 kg // 25KG = 17.85€" (tudo na mesma linha: o pedido antes do //, a oferta depois)
// Um palpite do catálogo só se aceita se o nome do produto estiver mesmo escrito na linha.
// Sem isto, "Oxicloreto de Cobre" casava com "COPREN 25%" por duas letras de diferença, e a
// linha ficava com a substância, o teor e o APV de um produto que o fornecedor não cotou.
function aceita(pr,nome,linha){
 if(!pr)return null;
 const a=canon(pr.nome),b=' '+canon(nome)+' ',c=' '+canon(linha)+' ';
 if(!a)return null;
 if(b.includes(' '+a+' ')||c.includes(' '+a+' '))return pr;
 const gr=a.split(' ').filter(w=>w.length>=5),ws=c.trim().split(' ');
 return gr.length&&gr.some(w=>ws.some(y=>y===w||(y.length>=6&&w.length>=6&&dist(w,y)<=1)))?pr:null;
}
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
 const prod=aceita(procura(nome,C)||procura(t,C),nome,t);
 // "Fuego (Oxifluorfena)": o que vem entre parênteses costuma ser a substância ativa
 const par=t.match(/\(([^)]{3,40})\)/);
 const sub0=par&&!/\d\s*-\s*\d/.test(par[1])&&/[a-zà-ú]{4}/i.test(par[1])?par[1].trim():'';
 const pedido=ped&&bar>=0?{v:emBase(ped.v,ped.u)[0],u:emBase(ped.v,ped.u)[1]}:(ctx&&ctx.pedido)||null;
 const cat=(bar>=0||!ctx||!ctx.cat?nome:ctx.cat).slice(0,60);
 // o nome que fica é o que o fornecedor escreveu; o do catálogo serve para identificar,
 // não para rebatizar a linha — "Oxicloreto de Cobre" não se transforma em "COPREN 25% HiBio"
 return {nome:nome.slice(0,60),ofic:prod?prod.nome:'',ref:prod?prod.v:'',cat,sub0,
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
// nome legível de uma referência ('produtos:id', 'insumos:id', 'cat:id', 'trat:produtos:Nome')
const refNome=ref=>{const P=String(ref||'').split(':');
 if(P[0]==='cat')return CAT?.by.get(P[1])?.nome||'';
 if(P[0]==='trat')return P.slice(2).join(':');
 return keyNome(ref)||''};
// do teor do catálogo fica a parte que distingue dois produtos da mesma substância
const teorDe=c=>{const m=String(c?.teor||'').match(/(\d+(?:[.,]\d+)?)\s*(g\s*\/\s*[lL]|g\s*\/\s*kg|%|mg\s*\/\s*[lL])/);
 return m?m[1].replace('.',',')+' '+m[2].replace(/\s+/g,''):''};
const curta=s=>String(s||'').replace(/\([^)]*\)/g,'').replace(/\s{2,}/g,' ').trim();
const substDe=it=>{const c=catDe(it.ref);if(c&&c.subst)return c.subst;return it.sub0||insDe(it.ref)?.npk||''};
// Quando o catálogo não aponta para um produto certo — o fornecedor escreveu "Montana" e lá
// estão "MONTANA ASCENZA" e "MONTANA SUPRA 450" — ainda assim se sabe do que se trata, desde
// que todos os produtos com aquele nome tenham a mesma substância. Fica a substância, e o teor
// só se for igual em todos; o n.º de autorização não, porque esse não se adivinha.
let IDXc=null,IDX=null;
function idx(){if(IDX&&IDXc===CAT)return IDX;IDXc=CAT;IDX=new Map();
 // o índice (blocos `x`) traz todos os produtos autorizados no país, não só os da pereira:
 // é o que permite identificar um herbicida que o fornecedor cota e que aqui não se pode usar
 for(const c of [...(CAT?.list||[]),...(CAT?.idx||[])])for(const w of new Set(canon(c.nome).split(' ').filter(w=>w.length>=5))){
  if(!IDX.has(w))IDX.set(w,[]);IDX.get(w).push(c)}
 return IDX}
const PNc=new Map();
function porNome(nome){const k=canon(nome);if(PNc.has(k))return PNc.get(k);
 const ws=[...new Set(k.split(' ').filter(w=>w.length>=5))];let r=null;
 if(ws.length){const I=idx();let hit=null;
  for(const w of ws){const L=I.get(w);if(!L){hit=null;break}hit=hit?hit.filter(c=>L.includes(c)):L}
  if(hit&&hit.length&&hit.length<=12){
   const S=[...new Set(hit.map(c=>canon(c.subst)).filter(Boolean))];
   if(S.length===1){const T=hit.map(teorDe);
    // o teor só se diz se for o mesmo em todos — um teor em branco não é acordo nenhum
    // sem nenhum destes produtos no catálogo da pereira, é coisa que aqui não se pode aplicar
    r={subst:hit[0].subst,teor:T.every(Boolean)&&new Set(T).size===1?T[0]:'',fora:!hit.some(c=>c.usos)}}}}
 PNc.set(k,r);return r}
// todas as linhas de todos os orçamentos, já com as contas feitas
function linhas(){
 const out=[];
 // a quantidade que se pediu costuma vir só na lista de um fornecedor: vale para os outros
 // que cotaram a mesma coisa, senão não se compara o custo do fornecimento
 const PED=new Map();
 for(const o of all('orcamentos'))for(const it of o.itens||[])
  if(it.pedido){for(const k of [fold(it.cat||''),fold(it.nome||'')])if(k&&!PED.has(k))PED.set(k,it.pedido)}
 for(const o of all('orcamentos'))for(const it of o.itens||[]){
  // o n.º de autorização e o teor só se assumem quando o nome bate certo com o do catálogo:
  // "Curenox" sozinho pode ser o CURENOX 50 ou o CURENOX 52 FLOW, e não se inventa qual
  const c0=catDe(it.ref),c=c0&&canon(c0.nome)===canon(it.nome)?c0:null;
  const x={...it,oid:o.id,fornecedor:o.fornecedor||it.quem||'(sem fornecedor)',data:o.data,validade:o.validade,
   iva:it.iva||o.iva||'',subst:c&&c.subst?c.subst:(it.sub0||insDe(it.ref)?.npk||''),
   apv:c?.apv||'',teor:teorDe(c),dgav:c?c.nome:''};
  // sem produto certo, vale o que é comum a todos os que se chamam assim
  const g=porNome(it.nome);
  if(g){if(!x.subst)x.subst=g.subst;if(!x.teor)x.teor=g.teor;if(!c0)x.fora=g.fora}
  // um teor em g/L numa embalagem de kg (ou ao contrário) é de outro produto: não se mostra
  if(x.teor&&/\/(L|kg)$/.test(x.teor)&&(x.u==='L'||x.u==='kg')&&!x.teor.endsWith('/'+x.u))x.teor='';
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
// Quando o catálogo não conhece o produto, o nome ainda diz de que se trata: um óleo é um
// óleo, chame-se "Summer OIL", "Plantoil" ou "Óleo de verão". Estas famílias juntam o que faz
// o mesmo serviço, que é o que interessa na hora de pedir preço.
const FAM=[
 [/oil\b|\boleo|parafin|vaselin/,'Óleo'],
 [/\borgan|materia organica|humifuerza|humic|estrume|compost/,'Matéria orgânica'],
 [/cobre|cupr|oxicloreto|curenox/,'Cobre'],
 [/enxofre|sulfur(?!ato)/,'Enxofre'],
 [/glifosat|glyph|roundup/,'Glifosato'],
 [/patent?kali|sulfato de potassio/,'Patentkali'],
 [/ureia|nitromagnesio|nitrato de amonio/,'Azoto']];
const famDe=n=>{const c=canon(n);for(const[re,t]of FAM)if(re.test(c))return t;return ''};
// O que o utilizador juntou (ou separou) à mão manda sobre tudo isto: config.ocJunta guarda
// conjuntos de nomes já normalizados. Um nome que esteja num conjunto só se junta a esse.
const juntas=()=>(cfg().ocJunta||[]).filter(j=>j&&j.t&&Array.isArray(j.n)&&j.n.length);
const juntaDe=nome=>{const c=canon(nome);return juntas().find(j=>j.n.includes(c))||null};
function agrupar(L){
 const pai=L.map((_,i)=>i),ach=i=>pai[i]===i?i:(pai[i]=ach(pai[i])),jun=(a,b)=>{a=ach(a);b=ach(b);if(a!==b)pai[b]=a};
 const MAN=L.map(x=>juntaDe(x.nome));
 const SB=L.map(x=>canon(x.subst));                    // a substância oficial, quando se sabe
 const FM=L.map(x=>canon(famDe(x.subst||x.nome)));     // a família vem da substância, não do nome
 const ch=new Map();
 L.forEach((x,i)=>{
  // quem está num conjunto à mão junta-se só a esse conjunto; quem tem substância da DGAV
  // junta-se por ela e mais nada — a categoria que o fornecedor pôs no cabeçalho não manda
  // num óleo parafínico contra um glifosato
  const ks=MAN[i]?['mao:'+fold(MAN[i].t)]:SB[i]?[SB[i],FM[i]]:[canon(x.cat),FM[i]];
  for(const k of ks.filter(Boolean)){if(ch.has(k))jun(ch.get(k),i);else ch.set(k,i)}});
 for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++)
  if(!MAN[i]&&!MAN[j]&&ach(i)!==ach(j)&&mesmoNome(L[i].nome,L[j].nome)
   // duas autorizações diferentes são dois produtos diferentes, e duas substâncias diferentes
   // são duas coisas diferentes, por muito parecidos que sejam os nomes
   &&!(L[i].apv&&L[j].apv&&L[i].apv!==L[j].apv)&&!(SB[i]&&SB[j]&&SB[i]!==SB[j]))jun(i,j);
 const G=new Map();L.forEach((x,i)=>{const r=ach(i);if(!G.has(r))G.set(r,[]);G.get(r).push(x)});
 for(const g of G.values())g.sort((a,b)=>(a.total??(a.pu!=null?a.pu*1e6:9e9))-(b.total??(b.pu!=null?b.pu*1e6:9e9)));
 return [...G.values()].map(g=>[rotulo(g),g]).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0],'pt'))}
// o nome do grupo: a substância ou a categoria que mais se repete, senão o nome mais curto
function rotulo(G){
 const m=juntaDe(G[0].nome);if(m)return m.t;
 const c={};
 for(const x of G){const k=curta(x.subst)||String(x.cat||'').trim();if(!k)continue;
  const f=fold(k);(c[f]=c[f]||{n:0,t:k}).n++}
 const b=Object.values(c).sort((a,b)=>b.n-a.n||b.t.length-a.t.length)[0];
 if(b&&(b.n>1||G.length===1))return b.t;
 const f=[...new Set(G.map(x=>famDe(x.nome)).filter(Boolean))];
 if(f.length===1)return f[0];
 return [...G].map(x=>x.nome).sort((a,b)=>a.length-b.length)[0]||''}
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
  G.sort((a,b)=>(a.total??(a.pu!=null?a.pu*1e6:9e9))-(b.total??(b.pu!=null?b.pu*1e6:9e9)))}
 return gs}
// Quanto fica cada orçamento para as quantidades pedidas, contando a opção mais barata
// de cada necessidade — e em quantas necessidades esse fornecedor deu preço.
function totais(){const T=new Map();
 for(const[,G]of herda(agrupar(linhas()))){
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
 for(const[lb,G]of herda(agrupar(linhas().filter(valido)))){
  const ped=G.map(x=>x.pedido).find(Boolean);if(!ped)continue;
  const ops=G.map(x=>({x,f:fornecer(x,ped)})).filter(o=>o.f).sort((a,b)=>a.f.custo-b.f.custo);
  if(!ops.length)continue;
  const vis=new Set(),porF=[];
  for(const o of ops){const k=fold(o.x.fornecedor);if(vis.has(k))continue;vis.add(k);porF.push(o)}
  const k=escKey(lb),sel=porF.find(o=>o.x.oid===pin[k])||porF[0];
  out.push({lb,k,ped,ops:porF,sel,manual:sel!==porF[0],caro:porF[porF.length-1],
   teores:[...new Set(G.map(x=>x.teor).filter(Boolean))]})}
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
let F={so:true};
function vOrc(){
 loadCat();
 const O=all('orcamentos').sort((a,b)=>String(b.data||'').localeCompare(String(a.data||'')));
 let TT=new Map();try{TT=totais()}catch(e){console.error(e)}
 let E=[];try{E=escolha()}catch(e){console.error(e)}
 const EF=new Map();for(const e of E){const r=EF.get(e.sel.x.fornecedor)||[];r.push(e);EF.set(e.sel.x.fornecedor,r)}
 const Etot=E.reduce((a,e)=>a+e.sel.f.custo,0),Ecaro=E.reduce((a,e)=>a+e.caro.f.custo,0),US=umSo(E);
 let L=linhas();
 if(F.so)L=L.filter(valido);
 // os preços são sempre sem IVA: só se marca quando um vem com IVA incluído
 // um grupo = a mesma coisa em fornecedores diferentes; os que só têm um preço vão todos
 // para uma tabela no fim, senão a página enche-se de tabelas de uma linha
 const GR=herda(agrupar(L)).sort((a,b)=>(b[1][0].pedido?1:0)-(a[1][0].pedido?1:0)||b[1].length-a[1].length||a[0].localeCompare(b[0],'pt'));
 const cheio=g=>g[1].length>1||!!g[1][0].pedido;// com quantidade pedida vale a pena ver sozinho
 const muitos=GR.filter(cheio),uns=GR.filter(g=>!cheio(g)).flatMap(g=>g[1]).sort((a,b)=>(a.pu??9e9)-(b.pu??9e9));
 const ivaT=x=>x.iva==='com'?' <span class="tag t0">c/ IVA</span>':'';
 // a lista dos preços: embalagem, quanto custa e quanto custa a unidade. Mais nada —
 // numa tabela normal cada preço ocupava seis linhas no telemóvel.
 const tab=(R,ped,marcar)=>`<div class="prcs">${R.map((x,i)=>`<div class="prc${i===0&&marcar?' best':''}">
   <div><b>${esc(x.nome)}</b><br><span class="note" style="margin:0">${esc(x.fornecedor)}${x.subst?' · '+esc(curta(x.subst).slice(0,30)):''}${x.teor?' '+esc(x.teor):''}${x.fora?'<br><span style="color:var(--amber)">sem uso autorizado em pereira</span>':''}</span></div>
   <div class="pe">${x.q!=null?fn(x.q,2)+' '+esc(x.u):'–'}<br><span class="note" style="margin:0">${fn(x.preco,2)} €${ivaT(x)}</span></div>
   <div class="pe"><b>${x.pu!=null?fn(x.pu,x.pu<1?3:2)+' €/'+esc(x.u):'–'}</b>${ped&&x.total?`<br><span class="note" style="margin:0">${fn(x.total,0)} € o pedido</span>`:''}</div>
  </div>`).join('')}</div>`;
 return `<div class="top"><div><h1>Orçamentos</h1><p>Cole aqui os preços que recebe pelo WhatsApp. A app junta tudo, põe lado a lado o que é a mesma coisa e diz o preço por kg ou por litro.</p></div></div>
 <div class="card sec"><h2>Colar preços do WhatsApp</h2>
  <textarea id="ocTxt" rows="4" placeholder="Cole a mensagem (ou a conversa exportada). Ex.: Score 250 EC 1L 45€ · Captan 80 WG 5kg 62,50 + iva" style="width:100%"></textarea>
  <div class="row" style="gap:6px;margin-top:8px"><button type="button" class="btn p" id="ocLer">Ler preços</button><button type="button" class="btn" id="ocMao">Escrever à mão</button></div>
  <p class="note" style="margin:8px 0 0">Nada sai do telemóvel: a leitura é feita aqui. O que a app não perceber mostra-se para corrigir antes de guardar.</p></div>
 <div class="card sec"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">O que preciso comprar</h2><button type="button" class="btn sm" id="ocNec">${necs().length?'Alterar':'Dizer as quantidades'}</button></div>
  ${necs().length?`<div class="steps" style="margin-top:10px">${necs().map(n=>`<div class="step"><span><b>${esc(n.q)}</b></span><span class="tag t1">${fn(+n.v,0)} ${esc(n.u)}</span></div>`).join('')}</div>`
   :'<p class="note">Diga aqui de quanto precisa de cada coisa ("matéria orgânica, 6.000 kg") e os preços passam todos a mostrar quanto fica o fornecimento, mesmo quando o fornecedor não repetiu a quantidade na lista.</p>'}</div>
 ${E.length?`<div class="card sec"><h2>A melhor compra</h2>
  <p class="note" style="margin:0 0 10px">De cada coisa que precisa, a app fica com o preço mais baixo e conta as embalagens inteiras (50 kg em sacos de 20 kg são 3 sacos). Dá <b>${fn(Etot,0)} €</b> em ${EF.size} ${EF.size===1?'fornecedor':'fornecedores'}${Ecaro>Etot+1?`, menos <b>${fn(Ecaro-Etot,0)} €</b> do que comprar tudo ao mais caro`:''}.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Preciso</th><th>A quem comprar</th><th>Quanto</th><th>Custo</th></tr></thead><tbody>
  ${E.map(e=>`<tr><td><b>${esc(e.lb)}</b><br><span class="note" style="margin:0">${fn(e.ped.v,0)} ${esc(e.ped.u)}${e.teores.length>1?' · <span style="color:var(--amber)">teores diferentes</span>':e.sel.x.teor?' · '+esc(e.sel.x.teor):''}</span></td>
   <td><select data-ock="${esc(e.k)}" aria-label="A quem comprar ${esc(e.lb)}">${e.ops.map((o,i)=>`<option value="${esc(o.x.oid)}"${o===e.sel?' selected':''}>${esc(o.x.fornecedor)} · ${fn(o.f.custo,0)} €${i===0?' ★':''}</option>`).join('')}</select>${e.manual?'<br><span class="note" style="margin:0">escolha sua</span>':''}</td>
   <td>${e.sel.f.n?`${e.sel.f.n} × ${fn(e.sel.x.q,2)} ${esc(e.sel.x.u)}`:`${fn(e.ped.v,0)} ${esc(e.ped.u)}`}${e.sel.f.qtd>e.ped.v+1e-6?`<br><span class="note" style="margin:0">dá ${fn(e.sel.f.qtd,0)} ${esc(e.ped.u)}</span>`:''}</td>
   <td><b>${fn(e.sel.f.custo,2)} €</b>${ivaT(e.sel.x)}${e.sel.x.pu!=null?`<br><span class="note" style="margin:0">${fn(e.sel.x.pu,e.sel.x.pu<1?3:2)} €/${esc(e.sel.x.u)}</span>`:''}</td></tr>`).join('')}
  </tbody></table></div>
  <p class="note" style="margin:6px 0 0">★ é o mais barato. Troque o fornecedor na lista se quiser comprar a outro — a app refaz as contas e a encomenda.</p>
  <div class="steps" style="margin-top:12px">${[...EF].map(([f,G])=>`<div class="step"><span><b>${esc(f)}</b><br><span class="note" style="margin:0">${esc(G.map(e=>e.sel.x.nome).join(', '))}</span></span>
   <span class="albt"><b>${fn(G.reduce((a,e)=>a+e.sel.f.custo,0),0)} €</b><button type="button" class="btn sm" data-occopy="${esc(f)}">Copiar encomenda</button></span></div>`).join('')}</div>
  ${US.length?`<p class="note" style="margin:10px 0 0">Tudo a um fornecedor só: <b>${esc(US[0].f)}</b> por ${fn(US[0].t,0)} €${US[0].t>Etot+1?` — mais ${fn(US[0].t-Etot,0)} € do que repartir, mas é uma encomenda em vez de ${EF.size}`:''}.</p>`:''}
  ${mistura(E.map(e=>e.sel.x))?`<p class="note" style="margin:6px 0 0;color:var(--amber)">Atenção: esta conta mistura preços com IVA e sem IVA.</p>`:'<p class="note" style="margin:6px 0 0">Preços sem IVA.</p>'}
 </div>`:''}
 <div class="card sec"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h2 style="margin:0">Comparar</h2>
  <div class="row" style="gap:6px;align-items:center"><label class="row" style="gap:4px;align-items:center;margin:0"><input type="checkbox" id="ocSo"${F.so?' checked':''}> <span class="note" style="margin:0">só válidos</span></label><button type="button" class="btn sm" id="ocJun">Juntar produtos</button></div></div>
  ${!L.length?emptyBox('Ainda não há preços','Cole aí em cima a mensagem de um fornecedor e os preços aparecem aqui, prontos a comparar.'):''}
  ${L.length?`<p class="note" style="margin:10px 0 4px">O que é a mesma coisa aparece junto, do mais barato para o mais caro. De cada preço: a embalagem e quanto custa, e à direita o que decide — o <b>preço por kg ou por litro</b>.</p>
  ${muitos.map(([lb,g])=>{const T=[...new Set(g.map(x=>x.teor).filter(Boolean))];
   return `<p class="note" style="margin:14px 0 2px"><b>${esc(lb)}</b>${g[0].pedido?` · precisa de ${fn(g[0].pedido.v,0)} ${esc(g[0].pedido.u)}`:''}${T.length>1?` <span class="tag t9">${esc(T.join(' / '))}</span>`:''}</p>
  ${T.length>1?`<p class="note" style="margin:0 0 4px;color:var(--amber)">São produtos da mesma substância mas com teores diferentes: a dose não é a mesma, por isso o preço por litro não se compara directamente.</p>`:''}
  ${tab(g,g.some(x=>x.total),true)}`}).join('')}
  ${uns.length?`<p class="note" style="margin:16px 0 2px"><b>Só um preço</b> — ninguém mais cotou estes</p>${tab(uns,uns.some(x=>x.total),false)}`:''}
  ${(()=>{const n=new Set(L.filter(x=>!x.ref&&!x.subst).map(x=>fold(x.nome))).size;return n?`<p class="note" style="margin:12px 0 0">${n===1?'1 artigo está':n+' artigos estão'} sem ficha. Os adubos e correctivos não estão no catálogo DGAV, que só tem fitofarmacêuticos; mas se algum destes for um fitofarmacêutico, abra o orçamento e escolha-o na lista — é daí que vêm a substância, o teor e o n.º de autorização, e é isso que distingue o Montana do Montana Supra.</p>`:''})()}
  ${mistura(L)?`<p class="note" style="margin:8px 0 0;color:var(--amber)">Atenção: há preços com IVA e outros sem. Antes de decidir, ponha-os todos na mesma base.</p>`:''}`:''}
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
 $('#ocSo').onchange=e=>{F.so=e.target.checked;render()};
 $('#ocJun').onclick=openJunta;
 document.querySelectorAll('[data-ock]').forEach(se=>se.onchange=async()=>{const c=cfg();
  await put('config',{...c,id:'geral',ocEsc:{...(c.ocEsc||{}),[se.dataset.ock]:se.value}})});
 document.querySelectorAll('[data-occopy]').forEach(b=>b.onclick=()=>copiar(textoEnc(b.dataset.occopy,escolha())));
 document.querySelectorAll('[data-oced]').forEach(b=>b.onclick=()=>openOrc(S.orcamentos.get(b.dataset.oced)));
 document.querySelectorAll('[data-ocdel]').forEach(b=>b.onclick=()=>del('orcamentos',b.dataset.ocdel));
}

// Juntar à mão o que a app não percebeu ser a mesma coisa — e separar o que juntou a mais.
// Há nomes que não dizem nada a ninguém ("Karda", "Plutinius"): só quem compra sabe o que são.
function openJunta(){
 const GS=agrupar(linhas());
 const sel=new Set();
 const bloco=([lb,g],i)=>{const m=juntaDe(g[0].nome),ns=[...new Set(g.map(x=>x.nome))];
  return `<div class="step">
   <span><label class="row" style="gap:8px;align-items:center;margin:0"><input type="checkbox" data-gsel="${i}"${sel.has(i)?' checked':''}> <b>${esc(lb)}</b></label>
    <span class="note" style="margin:2px 0 0;display:block">${ns.map(n=>esc(n)+(ns.length>1?` <button type="button" class="lnk" data-gout="${esc(n)}">separar</button>`:'')).join(' · ')}</span></span>
   ${m?`<span class="albt"><span class="tag t1">à mão</span><button type="button" class="btn sm x" data-gund="${esc(m.t)}" aria-label="Desfazer">✕</button></span>`:''}</div>`};
 const grava=async J=>{await put('config',{...cfg(),id:'geral',ocJunta:J});$('#dlg').close();render();openJunta()};
 const pintar=()=>{
  $('#ocJunL').innerHTML=GS.map(bloco).join('');
  $('#ocJunN').value=sel.size?GS[[...sel][0]][0]:'';
  document.querySelectorAll('[data-gsel]').forEach(c=>c.onchange=()=>{const i=+c.dataset.gsel;
   c.checked?sel.add(i):sel.delete(i);$('#ocJunN').value=sel.size?GS[[...sel][0]][0]:'';
   $('#ocJunB').disabled=sel.size<2});
  document.querySelectorAll('[data-gout]').forEach(b=>b.onclick=()=>{const n=b.dataset.gout,c=canon(n);
   // tirar de onde está: fica sozinho, num conjunto só dele
   const J=juntas().map(j=>({...j,n:j.n.filter(x=>x!==c)})).filter(j=>j.n.length);
   grava([...J,{t:n,n:[c]}])});
  document.querySelectorAll('[data-gund]').forEach(b=>b.onclick=()=>grava(juntas().filter(j=>j.t!==b.dataset.gund)));
  $('#ocJunB').disabled=sel.size<2};
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Juntar produtos</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">A app junta sozinha o que reconhece: o mesmo produto, a mesma substância, nomes parecidos e famílias (óleos, matéria orgânica, cobre). O que ficar de fora junta-se aqui: marque dois ou mais, dê-lhes um nome e passam a comparar-se lado a lado.</p>
 <div class="steps" id="ocJunL"></div>
 <div class="row" style="gap:6px;margin-top:10px;align-items:flex-end"><label class="f" style="flex:1 1 160px"><span>Nome do conjunto</span><input id="ocJunN" placeholder="Óleo"></label>
  <button type="button" class="btn p" id="ocJunB">Juntar os marcados</button></div>
 <div class="row qbt" style="margin-top:12px"><button type="button" class="btn" id="fc">Fechar</button></div>`;
 const close=()=>{$('#dlg').close();render()};
 $('#fx').onclick=close;$('#fc').onclick=close;
 $('#frm').onsubmit=e=>e.preventDefault();
 $('#ocJunB').onclick=()=>{const t=$('#ocJunN').value.trim()||GS[[...sel][0]][0];
  const nomes=[...sel].flatMap(i=>GS[i][1].map(x=>canon(x.nome)));
  const n=[...new Set(nomes)];
  const J=juntas().map(j=>({...j,n:j.n.filter(x=>!n.includes(x))})).filter(j=>j.n.length&&j.t!==t);
  grava([...J,{t,n}])};
 pintar();
 $('#dlg').showModal();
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
  <p class="note ocn">${it.ref?'Reconhecido: <b>'+esc(refNome(it.ref)||it.nome)+'</b>'+(()=>{const c=catDe(it.ref);return c?` · ${esc(c.subst||'')}${teorDe(c)?' '+esc(teorDe(c)):''}${c.apv?' · APV '+esc(c.apv):''}`:''})():'Não reconhecido — escreva o nome como está na sua lista de produtos para a app o ligar ao catálogo.'}${it.linha?'<br><i>'+esc(it.linha)+'</i>':''}</p></div>`;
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
export {vOrc,afterOrc,openNec,openJunta,openVarios,lerWhats,lerLinhaOrc,mensagens,linhas,openOrc,escolha,fornecer,umSo,textoEnc};
