// Leitura do texto de um rótulo de fertilizante (sem DOM, sem rede, sem IA). Recebe o texto que o OCR
// reconheceu e devolve o que lá está escrito, com o trecho original e um estado por campo:
//   ok · duvidoso (a confirmar) · contraditorio (valores que não batem certo) — e o que falta fica de fora.
// Regras: nunca se assume densidade, base do teor (m/m ou m/v) nem que um elemento é o seu óxido; as frações
// (azoto nítrico, fósforo solúvel…) ficam à parte e nunca se somam ao total; só se muda a escala das
// unidades (g/L → % m/v), nunca de massa para volume. O texto não sai do aparelho.
import {teorEmPercentagem} from './unidades.js';

export const fold=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const SUB={'₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5'};
const prep=t=>fold(String(t||'').replace(/[₀-₅]/g,c=>SUB[c]).replace(/[–—‑−]/g,'-').replace(/[\u00a0\u2009]/g,' ').replace(/\r/g,''));
const num=s=>{const v=parseFloat(String(s).replace(',','.'));return Number.isFinite(v)?v:null};
const igual=(a,b)=>typeof a==='number'&&typeof b==='number'?Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a)):a===b;
const arred=v=>Math.round(v*1e9)/1e9;


// ---- coordenadas: linhas reconstruídas a partir das caixas das palavras ------------------------------------
// O OCR separa por vezes a coluna dos nomes da dos valores. Agrupam-se as palavras pela posição vertical (mesma
// linha de tabela) e juntam-se da esquerda para a direita. Palavras: {t,x0,y0,x1,y1,c}. Só devolve linhas que
// juntam palavras de mais de um bloco do texto simples; a associação por posição fica sempre «a confirmar».
export function reconstruirLinhas(palavras,{confMin=25}={}){
 const P=(palavras||[]).filter(w=>w&&String(w.t||'').trim()&&(w.c==null||w.c>=confMin)&&w.x1>w.x0&&w.y1>w.y0);
 if(P.length<4)return [];
 const alt=P.map(w=>w.y1-w.y0).sort((a,b)=>a-b),h=alt[Math.floor(alt.length/2)]||10;
 const cy=w=>(w.y0+w.y1)/2,linhas=[];
 for(const w of [...P].sort((a,b)=>cy(a)-cy(b))){
  const l=linhas.find(l=>Math.abs(l.cy-cy(w))<=.55*Math.max(h,w.y1-w.y0)*(w.y1-w.y0>2.2*h?2:1));
  if(l){l.p.push(w);l.cy=l.p.reduce((t,x)=>t+cy(x),0)/l.p.length}else linhas.push({cy:cy(w),p:[w]});
 }
 return linhas.map(l=>{const p=l.p.sort((a,b)=>a.x0-b.x0);let t='';p.forEach((w,i)=>{t+=(i?(w.x0-p[i-1].x1>2.5*h?'   ':' '):'')+w.t});return t.trim()})
  .filter(t=>(t.match(/\d+(?:[.,]\d+)?\s*%/g)||[]).length===1&&/[a-zà-ÿ]{3}/i.test(t));   // uma linha de tabela = um valor
}
const RXTESTE=/\d+(?:[.,]\d+)?\s*%/;

// ---- nutrientes -------------------------------------------------------------
const OXIDOS=[['p',/\bp\s*[2,]\s?(?:o|0)\s?[5,]|pentoxido de fosforo|anidrido fosforico/],['k',/\bk\s*[2,]\s?(?:o|0(?![\d.,]))|oxido de potassio/],
 ['ca',/\bca\s*(?:o|0(?![\d.,]))(?![a-z])|oxido de calcio/],['mg',/\bmg\s*(?:o|0(?![\d.,]))(?![a-z])|oxido de magnesio/],
 ['so3',/\bs\s*(?:o|0)\s*3\b|\bs\s*o\s*,(?=\s*\))|trioxido de enxofre|anidrido sulfurico/]];
const ELEM=[['p_el',/\(\s*p\s*\)/],['k_el',/\(\s*k\s*\)/],['ca_el',/\(\s*ca\s*\)|\bca\b/],['mg_el',/\(\s*mg\s*\)|\bmg\b(?!\s*\/)/],['s_el',/\(\s*s\s*\)/]];
const NOMES=[['p','fosforo'],['k','potassio'],['ca','calcio'],['mg','magnesio'],['so3','enxofre']];
const MICRO=[['cu',/\bcobre\b|\bcu\b/],['fe',/\bferro\b|\bfe\b/],['mn',/\bmanganes\b|\bmn\b/],['mo',/\bmolibdenio\b|\bmo\b/],['zn',/\bzinco\b|\bzn\b/],['b',/\bboro\b|\(\s*b\s*\)/]];
const AZOTO=/azoto|nitrogenio|\bn\b/;
const ORGANICO=[['morg',/materia organica/],['corg',/carbono organico|\bc\s+organico|\bcorg\b/],['aa',/aminoacidos?/]];
const FORMA_N=[['nit',/nitric|\bno3|nitrato/],['amon',/amoniac|amonio|nh4/],['ureico',/ureic|ureia/],['org',/organic/]];
const FORMA_X=[['cit',/citrato/],['quel',/quelat|edta|dtpa|eddha|hbed|eddhsa/],['compl',/complexad/],['sa',/soluve[li]|hidrosoluvel/]];
export const ROTULOS={n:'Azoto (N)',p:'Fósforo (P₂O₅)',k:'Potássio (K₂O)',ca:'Cálcio (CaO)',mg:'Magnésio (MgO)',so3:'Enxofre (SO₃)',b:'Boro (B)',cu:'Cobre (Cu)',fe:'Ferro (Fe)',mn:'Manganês (Mn)',mo:'Molibdénio (Mo)',zn:'Zinco (Zn)',morg:'Matéria orgânica',corg:'Carbono orgânico',aa:'Aminoácidos'};
export const FORMAS={nit:'nítrico',amon:'amoniacal',ureico:'ureico',org:'orgânico',sa:'solúvel em água',cit:'solúvel em citrato',quel:'quelatado',compl:'complexado',livre:'livres'};

const detMateria=t=>/\bs\.?\s?m\.?\s?s\b|materia seca|base seca|sobre seco|sobre materia seca/.test(t)?'seca':/\bs\.?\s?m\.?\s?o\b|materia original|produto original|tal qual/.test(t)?'original':'';
const RX=/(\d+(?:[.,]\d+)?)\s*(%\s*(?:\(\s*)?(?:(?:p|m|w)\s*\/\s*(?:p|m|v|w))?(?:\s*\))?|g\s*\/\s*100\s*(?:ml|g)|(?:mg|g)\s*\/\s*(?:kg|l)\b)/g;
const unCanon=u=>{const s=u.replace(/\s+/g,'');if(s[0]==='%'){const m=s.match(/(p|m|w)\/(p|m|v|w)/);return m?'% '+(m[2]==='v'?'m/v':'m/m'):'%'}
 return s.replace('g/100ml','g/100 mL').replace('g/100g','g/100 g').replace(/\/l$/,'/L')};

function chave(esq,dir,fim){ // que nutriente é: o último nome à esquerda do número, senão o primeiro à direita
 const tenta=(ctx,ult)=>{
  const c=[];const reg=(k,re,extra)=>{const m=ult?[...ctx.matchAll(new RegExp(re.source,'g'))].pop():ctx.match(re);if(m)c.push({k,i:m.index,...extra})};
  for(const [k,re] of OXIDOS)reg(k,re);
  for(const [k,re] of ELEM)reg(k,re);
  for(const [k,re] of MICRO)reg(k,re);
  for(const [k,re] of ORGANICO)reg(k,re);
  reg('n',AZOTO);
  for(const [k,n] of NOMES)reg('nome:'+k,new RegExp(n));
  if(ult&&/(?:^|[\s(;,])b$/.test(ctx.replace(/[\s:=.\-]+$/,'')))c.push({k:'b',i:ctx.length});
  if(!c.length)return null;
  c.sort((a,b)=>ult?b.i-a.i:a.i-b.i);
  // «óxido de cálcio (CaO)»: o nome do elemento sem fórmula cede ao óxido ou ao símbolo do mesmo elemento
  const b=c[0];
  if(b.k.startsWith('nome:')){const el=b.k.slice(5),f=c.find(x=>x.k===el||x.k===el+'_el'||(el==='so3'&&x.k==='s_el'));if(f)return f}
  return b;
 };
 const e=tenta(esq,true);if(e)return {...e,lado:'e'};
 const d=tenta(dir.slice(0,32),false);return d?{...d,lado:'d'}:null;
}

function forma(k,janela){
 const j=janela;
 if(k==='aa')return /livre/.test(j)?'livre':'total';
 if(/\btotal\b|\btotais\b/.test(j))return 'total';
 const lista=k==='n'?FORMA_N:FORMA_X;
 const f=lista.filter(([,re])=>re.test(j)).map(([f])=>f);
 if(k!=='n'&&f.length>1)return f[0];
 return f.length===1?f[0]:f.length>1?'mista':'total';
}

// ---- um texto → achados -----------------------------------------------------
export function lerTexto(texto,{insumos=[],foto=0,extra=[],origem=''}={}){
 const bruto=String(texto||'').split('\n'),L=bruto.map(prep),T=L.join('\n');
 const achados=[],add=a=>achados.push({foto,...a});
 const marcas=new Set([...T.matchAll(/(?:p|m|w)\s*\/\s*(p|m|v|w)\b/g)].map(m=>m[1]==='v'?'m/v':'m/m'));
 const herdada=marcas.size===1?[...marcas][0]:null;
 for(let i=0;i<L.length;i++){
  const ms=[...L[i].matchAll(RX)];
  let ant=0;
  ms.forEach((m,j)=>{
   const fimM=m.index+m[0].length,prox=j+1<ms.length?ms[j+1].index:Math.min(L[i].length,fimM+40);
   let esq=L[i].slice(ant,m.index);
   const dir=L[i].slice(fimM,prox);ant=fimM;
   let id=chave(esq,dir,fimM);
   if(!id&&!j&&i&&!new RegExp(RX.source).test(L[i-1])&&L[i-1].length<70){esq=L[i-1]+' '+esq;id=chave(esq,dir,fimM)}
   if(!id)return;
   const un=unCanon(m[2]),conv=teorEmPercentagem(m[1],un);if(conv.motivo)return;
   const janela=id.lado==='e'?esq+' '+(dir.match(/^\s*\(([^)]{0,40})\)/)?.[1]||''):dir;
   const orig=bruto[i].trim().slice(0,100);
   const materia=detMateria(dir.slice(0,16).split(/\d/)[0])||detMateria(esq.slice(-40)),equiv=/equiv/.test(esq.slice(-25));
   let base=conv.base,nota='',estado='ok';
   if(!base&&herdada){base=herdada;nota='base herdada do cabeçalho «% '+herdada+'» do rótulo'}
   if(id.k.startsWith('nome:')){add({k:'amb:'+id.k.slice(5),v0:m[1],un0:un,valor:conv.pct,base,estado:'duvidoso',orig,nota:'«'+id.k.slice(5).toUpperCase()+'» sem fórmula: indique se é o elemento ou o óxido'});return}
   if(id.k.endsWith('_el')){add({k:id.k,forma:'total',v0:m[1],un0:un,valor:conv.pct,base,estado:'ok',orig,nota:'elemento, não é o óxido: só fica no registo do rótulo'});return}
   if(equiv){add({k:id.k+'_eq',forma:'total',v0:m[1],un0:un,valor:conv.pct,base,estado:'ok',orig,nota:'equivalente indicado no rótulo: não é o teor declarado'});return}
   const k=id.k,f=forma(k,janela);
   if(f==='mista'){estado='duvidoso';nota='várias formas na mesma linha'}
   if(conv.pct>100){estado='duvidoso';nota='valor acima de 100 %: confirme a leitura'}
   if(materia==='seca')nota=(nota?nota+' · ':'')+'sobre matéria seca';else if(materia==='original')nota=(nota?nota+' · ':'')+'sobre matéria original';
   add({k,forma:f==='mista'?'total':f,v0:m[1],un0:un,valor:conv.pct,base,estado,orig,nota,fonte:'tabela',materia});
  });
 }
 // título N-P-K (6-3-10): a base não vem indicada, por isso é só uma pista a confirmar
 for(const m of T.matchAll(/(?<![\d.,\-/])(\d{1,2}(?:[.,]\d)?)\s*-\s*(\d{1,2}(?:[.,]\d)?)\s*-\s*(\d{1,2}(?:[.,]\d)?)(?![\d\-/]|[.,]\d)/g)){
  if([1,2,3].some(i=>num(m[i])>60))continue;
  const orig=m[0];
  [['n',1],['p',2],['k',3]].forEach(([k,i])=>add({k,forma:'total',v0:m[i],un0:'%',valor:num(m[i]),base:null,estado:'duvidoso',orig,nota:'deduzido da fórmula comercial (arredondada): confirme com a tabela de composição',fonte:'titulo',deduzido:true}));
 }
 // pH, densidade, estado físico, embalagem
 const ph=T.match(/\bph\s*(?:\([^)]*\))?\s*[:=]?\s*(\d+(?:[.,]\d+)?)(?:\s*(?:-|a|ate)\s*(\d+(?:[.,]\d+)?))?/);
 if(ph&&num(ph[1])<=14&&(ph[2]==null||num(ph[2])<=14))add({k:'ph',valor:ph[2]!=null?ph[1].replace('.',',')+'-'+ph[2].replace('.',','):ph[1].replace('.',','),estado:'ok',orig:ph[0].trim()});
 const d=T.match(/(?:densidade|massa volumica|massa especifica|peso especifico|density)[^\d\n]{0,25}(\d+[.,]\d+)\s*(kg\s*\/\s*l|g\s*\/\s*ml|g\s*\/\s*cm\s*3|kg\s*\/\s*dm\s*3|g\s*\/\s*cc)?/);
 if(d){const v=num(d[1]),ok=!!d[2]&&v>=.5&&v<=2.5;add({k:'dens',valor:v,v0:d[1],un0:d[2]?d[2].replace(/\s+/g,''):'',estado:ok?'ok':'duvidoso',orig:d[0].trim(),nota:ok?'':d[2]?'valor fora do esperado':'sem unidade no rótulo'})}
 const T2=T.replace(/(?:conteudo|peso|volume|cont\.?|quantidade)\s*(?:liquido|liq\.?|net\w*)/g,' ');
 const liq=/\bliquid[oa]\b|solucao|suspensao|\bfluid[oa]\b|\bsl\b|\bsc\b/.test(T2),sol=/granulad|\bpo\b|cristal|microgranul|\bsolid[oa]\b|\bwg\b|\bsg\b|\bwp\b|pellet/.test(T2);
 if(liq!==sol)add({k:'estado',valor:liq?'líquido':'sólido',estado:'ok',orig:(T2.match(liq?/\bliquid[oa]\b|solucao|suspensao|\bfluid[oa]\b|\bsl\b|\bsc\b/:/granulad|\bpo\b|cristal|microgranul|\bsolid[oa]\b|\bwg\b|\bsg\b|\bwp\b|pellet/)||[''])[0]});
 else if(liq&&sol)add({k:'estado',valor:'',estado:'contraditorio',nota:'o texto fala em líquido e em sólido',orig:''});
 const e=T.match(/(?:conteudo|peso|volume|cont\.?|net|embalagem|capacidade|quantidade)\s*(?:liquido|liq\.?|net\w*|total)?\s*[:.]?\s*(\d+(?:[.,]\d+)?)\s*(kg|litros?|l|ml|g)\b|℮\s*(\d+(?:[.,]\d+)?)\s*(kg|litros?|l|ml|g)\b/);
 if(e){const v=e[1]||e[3],u=(e[2]||e[4]).toLowerCase();add({k:'emb',valor:v.replace('.',',')+' '+(u==='ml'?'mL':/^l/.test(u)?'L':u),estado:'ok',orig:e[0].trim()})}
 // linhas reconstruídas por coordenadas: só entram valores novos ou iguais; vêm sempre a confirmar
 if(extra?.length){const ja=new Set(achados.map(a=>a.k+'|'+(a.forma||'')+'|'+a.valor)),pk=new Set(achados.filter(a=>a.fonte==='tabela').map(a=>a.k));
  const lx=lerTexto(extra.join('\n'),{foto}).achados.filter(a=>a.fonte==='tabela'&&!ja.has(a.k+'|'+(a.forma||'')+'|'+a.valor)&&!pk.has(a.k));
  for(const a of lx)achados.push({...a,estado:a.estado==='contraditorio'?a.estado:'duvidoso',layout:true,nota:(a.nota?a.nota+' · ':'')+'associado pela posição na mesma linha da tabela'});
 }
 // texto vindo de IA: nunca «certo» por si só; só passa a ok se outra leitura (OCR) coincidir
 if(origem==='ia')achados.forEach(a=>{if(a.estado==='ok')a.estado='duvidoso';a.nota=(a.nota?a.nota+' · ':'')+'lido por IA: confirme';a.ia=true});
 return {achados,nomes:nomeComercial(texto,{insumos}),...encontrar(texto,insumos)};
}

// produto já conhecido, fabricante e possíveis nomes (as primeiras linhas com letras)
const FABS=['compo expert','timac','fertinagro','oro agri','daymsa','isagro','cosmocel','sapec','ferticentro','bayer','basf','syngenta'];
export function encontrar(texto,insumos=[]){
 const alfa=s=>fold(s).replace(/[^a-z0-9]+/g,' ').trim(),T=' '+alfa(texto)+' ';
 const candidatos=insumos.filter(i=>i.nome&&alfa(i.nome).length>=4&&T.includes(' '+alfa(i.nome)+' ')).sort((a,b)=>alfa(b.nome).length-alfa(a.nome).length);
 const fabs=[...new Set([...insumos.map(i=>i.fab),...FABS].filter(Boolean))];
 const fab=fabs.find(f=>alfa(f).length>=4&&T.includes(' '+alfa(f)+' '));
 const lixo=/composicao|fertilizante|adubo|ce\b|conteudo|peso|instrucoes|cuidado|armazen|lote|fabricado|distribuido|embalagem|importado|validade|modo de|dose|aplicacao|www|tel|http/;
 const sugestoes=String(texto||'').split('\n').map(l=>l.trim()).filter(l=>l.length>=3&&l.length<=40&&!/\d/.test(l)&&(l.match(/[A-Za-zÀ-ÿ]/g)||[]).length>=l.length*.7&&!lixo.test(fold(l))).slice(0,4);
 return {candidatos:candidatos.map(i=>i.id??i.nome),fab:fab&&(insumos.find(i=>i.fab&&alfa(i.fab)===alfa(fab))?.fab||fab.replace(/\b\w/g,c=>c.toUpperCase())),sugestoes};
}


// ---- nome comercial -----------------------------------------------------------
// Independente do catálogo: título (primeiras linhas, maiúsculas), «X é um produto…», nome repetido no texto e
// vizinhança do fabricante. Devolve candidatos com pontuação e razões; ≥3 é fiável o bastante para propor (a confirmar).
const PARADA=new Set(('composicao fertilizante fertilizantes adubo adubos produto produtos fabricado fabricante distribuido azoto fosforo potassio calcio magnesio enxofre boro cobre ferro manganes zinco molibdenio '+
 'solucao liquido liquida solido granulado organico organica mineral instrucoes conteudo peso lote validade agricultura biologica biologico uso europa portugal espana total oxido pentoxido trioxido materia extrato humico '+
 'densidade aplicacao doses dose cultura culturas caracteristicas cuidados armazenamento solubilidade solubilizado agua soluvel foliar radicular fertirrega solo planta plantas importado importador embalagem '+
 'tipo denominacao grupo analise garantida garantido composition information instructions attention warning keep fertilizer organic content net weight made product contents nutritional recomendado recomendada '+
 'este esta para como com sem por mais entre sobre ainda forma formas cada pode podem deve devem quando onde').split(' '));
export function nomeComercial(texto,{insumos=[]}={}){
 const bruto=String(texto||''),linhas=bruto.split('\n').map(l=>l.trim()).filter(Boolean);
 const alfa=x=>fold(x).replace(/[^a-z0-9]+/g,' ').trim(),T=' '+alfa(bruto)+' ';
 const cand=new Map(),add=(nome,pts,razao)=>{
  nome=nome.replace(/^[^A-Za-zÀ-ÿ0-9]+|[^A-Za-zÀ-ÿ0-9%®™]+$/g,'').replace(/[®™]/g,'').replace(/^[A-Za-z]\s?-\s?(?=[A-Za-zÀ-ÿ]{4,})/,'').trim();
  const pal=nome.split(/\s+/),f=alfa(nome);if(!f||f.length<4||pal.length>4)return;
  if(pal.every(w=>PARADA.has(alfa(w)))||/^\d/.test(f))return;
  const letras=(nome.match(/[A-Za-zÀ-ÿ]/g)||[]).length;if(letras<nome.replace(/\s/g,'').length*.75)return;
  const c=cand.get(f)||{nome,pontos:0,razoes:[]};c.pontos+=pts;if(!c.razoes.includes(razao))c.razoes.push(razao);cand.set(f,c)};
 // 1. «X é um produto/fertilizante/adubo…»
 for(const m of bruto.matchAll(/(?:^|[\s.])(?:[OoAa]\s+)?((?:[A-ZÀ-Ý][A-Za-zÀ-ÿ0-9®]+)(?:\s+[A-ZÀ-Ý][A-Za-zÀ-ÿ0-9®]+){0,2})\s+(?:é|e|is)\s+(?:um|uma|a|an)\s+(?:produto|fertilizante|adubo|bioestimulante|corretor|concentrado|solu[cç][aã]o|product|fertili[sz]er)/g))add(m[1],3,'definido no texto («… é um produto»)');
 // 2. título: primeiras linhas quase só em maiúsculas
 linhas.slice(0,12).forEach((l,i)=>{
  const m=l.match(/^[^A-Za-zÀ-ÿ0-9]*((?:[A-ZÀ-Ý][A-ZÀ-Ý0-9®-]{2,}\s?){1,3})(?:\s+\d+(?:[.,]\d)?-\d+(?:[.,]\d)?-\d+(?:[.,]\d)?)?\s*[^a-z]*$/);
  if(m&&l.length<=44)add(m[1].replace(/\s+$/,''),i<6?2:1,'título nas primeiras linhas');
 });
 // 2b. nome colado à fórmula comercial («NOME 6-12-12»)
 for(const m of bruto.matchAll(/\b((?:[A-ZÀ-Ý][A-ZÀ-Ý0-9®]{2,}\s){0,3}[A-ZÀ-Ý][A-ZÀ-Ý0-9®]{3,})\s+\d{1,2}(?:[.,]\d)?\s?-\s?\d{1,2}(?:[.,]\d)?\s?-\s?\d{1,2}(?:[.,]\d)?\b/g))add(m[1],3,'junto à fórmula comercial');
 // 3. repetição de palavras com maiúscula inicial fora das listas de nutrientes
 const cont=new Map();for(const m of bruto.matchAll(/\b([A-ZÀ-Ý][a-zà-ÿA-ZÀ-Ý]{3,})\b/g)){const w=alfa(m[1]);if(!PARADA.has(w))cont.set(w,(cont.get(w)||[0,m[1]]).map((v,j)=>j?v:v+1))}
 for(const [w,[n,orig]] of cont)if(n>=3)add(orig,1,'repetido '+n+' vezes');
 // 4. nomes já na base de dados
 for(const i of insumos)if(i.nome&&alfa(i.nome).length>=4&&T.includes(' '+alfa(i.nome)+' '))add(i.nome,4,'já existe na lista de adubos');
 const out=[...cand.values()].map(c=>{const f=alfa(c.nome),n=(T.split(' '+f+' ').length-1);return {...c,pontos:c.pontos+(n>=2?1:0),ocorrencias:n}}).sort((a,b)=>b.pontos-a.pontos||b.ocorrencias-a.ocorrencias);
 return out.slice(0,5);
}

// ---- várias fotografias → um resultado ------------------------------------
export function consolidar(leituras){
 const todos=leituras.flatMap(l=>l.achados),grupos=new Map();
 for(const a of todos){const g=(a.k.startsWith('amb:')?a.k:a.k+'|'+(a.forma||'')+'|'+(a.materia||''));(grupos.get(g)||grupos.set(g,[]).get(g)).push(a)}
 const dens=todos.find(a=>a.k==='dens'&&a.estado==='ok')?.valor;
 const out=[];
 for(const [g,L] of grupos){
  const tab=L.filter(a=>a.fonte!=='titulo'),tit=L.filter(a=>a.fonte==='titulo'),base=tab.length?tab:tit;
  const r={...base[0],vezes:L.length,alternativas:[]};if(base===tit)r.deduzido=true;
  const difs=base.filter(a=>!igual(a.valor,base[0].valor));
  if(difs.length){r.estado='contraditorio';r.nota='valores diferentes no rótulo: '+[...new Set(base.map(a=>a.orig))].slice(0,3).join(' · ');
   r.alternativas=base.map(a=>({valor:a.valor,orig:a.orig,foto:a.foto}))}
  else if(base.length>1&&base===tab&&r.estado==='duvidoso'&&!r.nota.includes('fórmula'))r.estado='ok';
  if(tab.length&&tit.length){ // título N-P-K contra a tabela: igual, ou coerente com a densidade escrita no rótulo
   const t=tit[0].valor,v=tab[0].valor,mv=tab[0].base==='m/v';
   if(igual(t,v)||tab.some(a=>igual(a.valor,t))){if(r.estado==='duvidoso')r.estado='ok';r.nota=(r.nota?r.nota+' · ':'')+'confirmado pelo título N-P-K'}
   else if(Math.abs(t-v)<=.5+1e-9&&Number.isInteger(t)){r.nota=(r.nota?r.nota+' · ':'')+'título N-P-K é a fórmula comercial arredondada ('+t+')'}
   else if(mv&&dens&&Math.abs(t*dens-v)<=.02*v+.05)r.nota=(r.nota?r.nota+' · ':'')+'título N-P-K em m/m: coerente com a densidade do rótulo';
   else{r.estado='contraditorio';r.nota='título N-P-K ('+t+') não bate com a tabela ('+v+')'}
  }
  out.push(r);
 }
 const nm=new Map();for(const l of leituras)for(const n of l.nomes||[]){const f=fold(n.nome).replace(/[^a-z0-9]+/g,' ').trim(),c=nm.get(f)||{...n,pontos:0};c.pontos=Math.max(c.pontos,n.pontos)+(nm.has(f)?1:0);nm.set(f,c)}
 const nomes=[...nm.values()].sort((a,b)=>b.pontos-a.pontos);
 return {itens:out,nomes,fotos:leituras.length,candidatos:[...new Set(leituras.flatMap(l=>l.candidatos))],
  fab:leituras.map(l=>l.fab).find(Boolean),sugestoes:[...new Set(leituras.flatMap(l=>l.sugestoes))].slice(0,5)};
}

// ---- resultado → campos da ficha do adubo -------------------------------------
export const CAMPOS_NUT=['n','p','k','ca','mg','so3','b','cu','fe','mn','mo','zn','morg','corg','aa'];
const FRAC_N={nit:'n_nit',amon:'n_amon',ureico:'n_ureico',org:'n_org'},FRAC_N_SET=Object.fromEntries(Object.values(FRAC_N).map(k=>[k,1]));
const SIMB={n:'N',p:'P₂O₅',k:'K₂O',ca:'CaO',mg:'MgO',so3:'SO₃',b:'B',cu:'Cu',fe:'Fe',mn:'Mn',mo:'Mo',zn:'Zn',morg:'matéria orgânica',corg:'carbono orgânico',aa:'aminoácidos'};
export function montarFicha(cons){
 const campos={},soltos=[],amb=[],avisos=[];
 const por=(k,f)=>cons.itens.find(i=>i.k===k&&i.forma===f&&i.materia!=='seca')||cons.itens.find(i=>i.k===k&&i.forma===f);
 const poe=(k,i,extra={})=>{campos[k]={valor:i.valor,estado:i.estado,nota:i.nota||'',orig:i.orig,v0:i.v0,un0:i.un0,base:i.base,deduzido:!!i.deduzido,materia:i.materia||'',...extra}};
 for(const k of CAMPOS_NUT){
  const tot=por(k,'total'),frac=cons.itens.filter(i=>i.k===k&&i.forma!=='total');
  if(tot)poe(k,tot);
  else if(frac.length&&k!=='n'){ // P, K, Ca…: «solúvel em água»/«em citrato» qualificam o teor declarado, mas a forma fica a confirmar
   campos[k]={valor:Math.max(...frac.map(i=>i.valor)),estado:'duvidoso',nota:'só indicado como '+frac.map(i=>FORMAS[i.forma]||i.forma).join(', ')+': confirme se é o teor total',orig:frac.map(i=>i.orig).join(' | '),v0:frac.length===1?frac[0].v0:null,un0:frac.length===1?frac[0].un0:null,base:frac[0].base,forma:frac.length===1?frac[0].forma:'',deduzido:false,materia:''};
  }
  else if(frac.length)avisos.push('Só foram lidas frações de '+SIMB[k]+' ('+frac.map(i=>FORMAS[i.forma]||i.forma).join(', ')+'): o total não vem lido e não se deduz das frações.');
  if(tot&&frac.length){ // frações contra o total: nunca se somam ao total
   const soma=frac.reduce((s,i)=>s+i.valor,0),exc=k==='n'?soma>tot.valor*1.02+.05:frac.some(i=>i.valor>tot.valor*1.02+.05);
   if(exc){campos[k].estado='contraditorio';campos[k].nota=(campos[k].nota?campos[k].nota+' · ':'')+'as frações somam mais do que o total'}
   else if(k==='n'&&Math.abs(soma-tot.valor)<=.02*tot.valor+.05)campos[k].nota=(campos[k].nota?campos[k].nota+' · ':'')+'as frações somam o total (coerente)';
  }
 }
 for(const [f,k] of Object.entries(FRAC_N)){const i=por('n',f);if(i)poe(k,i)}
 for(const i of cons.itens){
  if(i.k.endsWith('_el')||i.k.endsWith('_eq'))soltos.push(i);
  else if(i.k.startsWith('amb:'))amb.push({...i,k:i.k.slice(4)});
  else if(['ph','dens','estado','emb'].includes(i.k))poe(i.k,i);
  else if(CAMPOS_NUT.includes(i.k)&&i.forma!=='total'&&!FRAC_N[i.forma])soltos.push(i);   // frações que não têm campo próprio
 }

 // validação agronómica: nunca corrige valores; só retira o «certo» e explica
 const HAB={n:47,p:62,k:63,ca:60,mg:60,so3:60,b:21,cu:40,fe:25,mn:35,mo:55,zn:40};   // máximos habituais por nutriente (com os adubos comuns); acima disso confirma-se
 const duv=(c,n)=>{if(c.estado==='ok')c.estado='duvidoso';c.nota=(c.nota?c.nota+' · ':'')+n};
 for(const k of CAMPOS_NUT){const c=campos[k];if(!c||typeof c.valor!=='number')continue;
  if(HAB[k]&&c.valor>HAB[k])duv(c,'acima do habitual para '+SIMB[k]+' ('+HAB[k]+' %): confirme a leitura, a vírgula pode ter-se perdido (não corrigido)');
 }
 // soma entre nutrientes distintos: só limite de plausibilidade, e só entre componentes comparáveis (mesma base,
 // declarados como total, sem frações, matéria orgânica, equivalentes nem valores deduzidos da fórmula). Um N total
 // sozinho é válido. O aviso recai no maior valor, não em todos.
 const comp=['n','p','k','ca','mg','so3','b','cu','fe','mn','mo','zn'].map(k=>[k,campos[k]]).filter(([,c])=>c&&typeof c.valor==='number'&&!c.deduzido&&c.estado!=='contraditorio'&&!(c.forma&&c.forma!=='total'));
 const bs=new Set(comp.map(([,c])=>c.base||'m/m'));
 if(comp.length>1&&bs.size===1&&!bs.has('m/v')){const soma=comp.reduce((t,[,c])=>t+c.valor,0);
  if(soma>100){const [,mx]=comp.reduce((m,x)=>x[1].valor>m[1].valor?x:m);duv(mx,'os teores totais lidos somam '+arred(soma)+' % (>100 %): este é o maior; confirme a leitura')}}
 if(campos.n&&typeof campos.n.valor==='number'&&!campos.n.deduzido){const fr=Object.values(FRAC_N).map(k=>campos[k]).filter(c=>c&&typeof c.valor==='number');
  if(fr.length&&fr.some(c=>c.valor>campos.n.valor*1.02+.05))campos.n.estado='contraditorio'}
 // base do teor: só se estiver escrita (ou herdada de um cabeçalho do próprio rótulo) e for a mesma em todos os campos
 const usados=Object.entries(campos).filter(([k])=>(CAMPOS_NUT.includes(k)&&!['morg','corg','aa'].includes(k))||k in FRAC_N_SET).map(([,c])=>c);
 const bases=new Set(usados.map(c=>c.base||null));
 if(usados.length){
  if(bases.size===1&&[...bases][0])campos.teor={valor:[...bases][0],estado:usados.some(c=>c.estado==='duvidoso')?'duvidoso':'ok',nota:'escrita no rótulo'};
  else if(bases.size>1&&[...bases].filter(Boolean).length>1)campos.teor={valor:'',estado:'contraditorio',nota:'o rótulo mistura % m/m e m/v: não se escolhe sozinho'};
  else if(bases.has(null)&&!bases.has('m/m')&&!bases.has('m/v'))avisos.push('O rótulo não indica se os teores são m/m ou m/v: confirme na ficha.');
  else avisos.push('Alguns teores não indicam a base (m/m ou m/v): confirme na ficha.');
 }
 const dens=campos.dens;if(dens&&dens.estado!=='ok')avisos.push('Densidade: '+dens.nota+'.');
 const nm=cons.nomes?.[0];if(nm&&nm.pontos>=3)campos.nome={valor:nm.nome,estado:'duvidoso',nota:'lido do rótulo ('+nm.razoes.join(', ')+'): confirme',orig:nm.nome};
 if(cons.fab)campos.fab={valor:cons.fab,estado:'duvidoso',nota:'lido do rótulo',orig:cons.fab};
 // composição como vem no rótulo: valores e unidades originais
 const tot=CAMPOS_NUT.filter(k=>campos[k]?.v0!=null&&!campos[k].deduzido).map(k=>`${campos[k].v0} ${campos[k].un0} ${SIMB[k]}${campos[k].forma?' ('+(FORMAS[campos[k].forma]||campos[k].forma)+')':''}`);
 if(tot.length)campos.comp={valor:tot.join(' + '),estado:'ok',nota:'valores e unidades como no rótulo',orig:''};
 return {campos,soltos,amb,avisos};
}

// Campos que a ficha já tem preenchidos mandam: só se substituem com autorização.
export function decidir(campos,existente){
 const r={};
 for(const [k,c] of Object.entries(campos)){
  const atual=existente?.[k];
  const vazio=atual===undefined||atual===null||atual==='';
  r[k]=vazio?'preencher':igual(Number.isNaN(+atual)||typeof c.valor==='string'?atual:+atual,c.valor)?'igual':'conflito';
 }
 return r;
}

// ---- pontuação de um texto OCR (para escolher orientação e modo): palavras reais de rótulos (PT/ES/FR/EN) + teores ----
// Texto de cabeça para baixo ou lixo também forma «palavras» com vogais; por isso só contam palavras conhecidas.
const LEX=new Set(('de da do dos das em com para por que uma um ao os as no na nos nas ou se sem sobre entre mais pode deve este esta como quando onde cada ser foi ' +
 'produto produtos fertilizante fertilizantes adubo adubos composicao composition composicion azoto fosforo potassio calcio magnesio enxofre boro ferro zinco cobre manganes molibdenio nitrogenio nitrogeno potasio azufre ' +
 'total solucao solucoes materia organica organico extrato humico humicos agua soluvel solubilidade nitrico nitrica amoniacal ureico ureia oxido pentoxido trioxido anidrido peso conteudo contenido net liquido liquida liquid granulado granular ' +
 'densidade aplicacao aplicar aplicacoes dose doses cultura culturas folhas foliar radicular solo solos nutricao planta plantas fruteiras fabricado fabricante distribuido lote validade armazenar armazenamento embalagem ' +
 'aminoacidos algas media aproximada tipo denominacao grupo caracteristicas instrucoes cuidados mantenha afastado criancas utilizar utilizacao recomendacoes recomendado fertirrega pulverizacao tratamento tratamentos ' +
 'abono engrais pour azote fertilizer organic content weight made product nutrients elementos micronutrientes macronutrientes quelatado complexado mineral organomineral cinzas carbono humidade ph kg ' +
 'floracao vingamento frutos fruto crescimento desenvolvimento producao qualidade fosfato sulfato nitrato cloreto ureia potassica fosforica').split(' '));
export function pontuar(texto){
 const pal=(fold(texto).match(/[a-z]{2,}/g)||[]).filter(w=>LEX.has(w)).length;
 let n=0;try{n=lerTexto(texto).achados.filter(a=>a.fonte==='tabela').length}catch{}
 return {palavras:pal,teores:n,pontos:pal+6*n};
}
