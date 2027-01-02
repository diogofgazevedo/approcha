// Intervalo de segurança (IS): ler o que a DGAV escreve, o que ficou em cada registo e o que isso diz da colheita.
// Módulo puro (sem ecrã nem base de dados). Quatro casos, e um asterisco nunca vale zero dias:
//  dias         número de dias, sem mais
//  condicionado depende do que a DGAV escreveu: com dias (ex.: 2 dias para consumo em fresco) ou só válido na época
//               autorizada (`epoca`), que só quem aplicou pode confirmar
//  dispensado   a DGAV diz por extenso que não é preciso, ou o utilizador confirmou-o no rótulo
//  desconhecido tudo o resto
import {abrange,ambito} from './aplicacoes.js';

const limpo=t=>String(t??'').replace(/\s+/g,' ').trim();
const corrido=t=>limpo(t).replace(/\bI\s?\.\s?S\b\.?/gi,'IS').replace(/\bInt\.\s?(?:de\s)?Segurança/gi,'intervalo de segurança');
// sem \b: em JavaScript as letras com acento não contam como letras, e «aerossóis» acabava em «is»
const IS='(?:(?<!\\p{L})IS(?!\\p{L})|intervalo de segurança)',NAO='(?:não (?:é |foi |será |se )?(?:necess|exig|aplic|estabelec)|(?<!\\p{L})dispensad[oa](?!\\p{L}))';
const SEM=new RegExp(`${NAO}[^.|]{0,60}${IS}|${IS}[^.|]{0,40}${NAO}`,'iu'),COBERTO=new RegExp(`${IS}[^.|]{0,40}cobert|coberto pela época`,'iu');
const EPOCA=/época de aplica|face à época|atendendo à época/i,DIAS=/(\d+)\s*(?:\(\w+\)\s*)?dias?\b/gi;
const frases=t=>corrido(t).split(/\.(?=\s*(?:[A-ZÁÂÃÀÉÊÍÓÔÕÚÇ*(|]|$))|\s*\|\s*/).map(limpo).filter(Boolean);
const daNota=n=>{
 if(COBERTO.test(n)||EPOCA.test(n))return {tipo:'condicionado',dias:null,epoca:true};
 if(SEM.test(n)||new RegExp('^'+NAO,'iu').test(n))return {tipo:'dispensado',dias:null};
 // na nota do próprio IS, um limite de época («aplicar até ao final da floração») é a condição
 if(/^aplicar (?:só |apenas )?(?:até|antes)/i.test(n)&&!/dias?\b/i.test(n))return {tipo:'condicionado',dias:null,epoca:true};
 const d=/colheita|segurança|(?<!\p{L})IS(?!\p{L})/iu.test(n)&&!/reentrada/i.test(n)?[...n.matchAll(DIAS)].map(m=>+m[1]):[];
 return d.length?{tipo:'condicionado',dias:Math.max(...d)}:null};
// as notas com a mesma marca (*, **) que está no campo do IS
function notas(txt,marca){
 const t=corrido(txt),out=[],re=/\(?(\*+)\)?/g;let m;
 while((m=re.exec(t)))if(m[1]===marca)out.push(limpo(t.slice(re.lastIndex).replace(/^[\s\-–:.=]+/,'').split(/\*/)[0].replace(/[\s(]+$/,'')));
 return out.filter(Boolean)}

// O campo da DGAV é «IS / reentrada». Devolve {tipo,dias,epoca,txt,nota}: `txt` é o campo como veio, `nota` a frase que o explica.
export function lerIS(u){
 const txt=limpo(u?.is),a=corrido(txt).split('/').slice(0,/^\s*n\/a/i.test(txt)?2:1).join('/').trim(),cond=[u?.cond,u?.ep].filter(Boolean).join(' | ');
 const r=(o,nota='')=>({tipo:o.tipo,dias:o.dias??null,epoca:!!o.epoca,txt,nota});
 const marca=(a.match(/\*+/)||[])[0],n=(a.match(/\d+(?:[.,]\d+)?/g)||[]).map(v=>Math.ceil(+v.replace(',','.')));
 if(!marca){
  if(/^\d+$/.test(a))return r({tipo:'dias',dias:+a});
  const h=a.match(/^(\d+)\s*h(?:oras?)?$/i);if(h)return r({tipo:'dias',dias:Math.ceil(h[1]/24)},h[1]+' horas');
  if(/^(?:n\.?\/?a\.?|não aplicável\.?)$/i.test(a))return r({tipo:'dispensado'},'Não aplicável');
  if(n.length)return r({tipo:'condicionado',dias:Math.max(...n)},a);
  // sem valor: só conta o que estiver escrito por extenso sobre o IS
  const f=frases(cond).find(x=>SEM.test(x)||COBERTO.test(x)),o=f&&daNota(f);
  return o?r(o,f):r({tipo:'desconhecido'})}
 let alguma='';
 for(const bloco of notas(cond,marca))for(const f of frases(bloco)){
  const o=daNota(f);if(o)return r(n.length?{tipo:'condicionado',dias:Math.max(...n,o.dias||0)}:o,f);alguma=alguma||f}
 return r({tipo:'desconhecido'},alguma)}

// Vários usos para o mesmo inimigo: vale o mais exigente, e um que não se saiba deixa tudo por saber.
const PESO=o=>o.tipo==='desconhecido'?4:o.epoca?3:o.dias!=null?2:1;
export function lerUsos(us){
 const L=(us||[]).map(lerIS);if(!L.length)return {tipo:'desconhecido',dias:null,epoca:false,txt:'',nota:''};
 const o=L.reduce((a,b)=>PESO(b)>PESO(a)||(PESO(b)===PESO(a)&&(b.dias||0)>(a.dias||0))?b:a);
 const r=new Set(L.map(x=>x.tipo+x.dias+x.epoca)).size>1&&o.tipo==='dias'?{...o,tipo:'condicionado',nota:'A DGAV tem valores diferentes conforme o uso: '+[...new Set(L.map(x=>x.txt))].join('; ')}:o;
 // o resumo serve para mostrar; para validar contam todos os valores
 return L.length>1?{...r,todos:L}:r}

const numero=v=>{if(v==null||String(v).trim()==='')return null;const n=Number(String(v).replace(',','.'));return Number.isFinite(n)&&n>=0?Math.ceil(n):null};
// O IS que ficou escrito num produto de um registo. `certo` = pode servir para dizer quando se colhe.
// Registos antigos só têm o número; sem ele, não se vai buscar ao catálogo de hoje: fica por confirmar.
export function isLinha(p){
 const dias=numero(p?.is),nota=p?.isNota||'',txt=p?.isTxt||'',t=p?.isTipo||'';
 if(dias!=null)return {tipo:t==='condicionado'?t:'dias',dias,certo:true,nota,txt};
 if(t==='dispensado')return {tipo:t,dias:null,certo:true,nota,txt};
 if(t==='condicionado')return {tipo:t,dias:null,epoca:true,certo:!!p.isOk,nota,txt};
 return {tipo:'desconhecido',dias:null,certo:false,nota,txt}}
const nd=n=>n===1?'1 dia':n+' dias';
export const isTexto=e=>e.dias!=null?nd(e.dias)+(e.tipo==='condicionado'?', com condições':''):e.tipo==='dispensado'?'não exigido':e.epoca?e.certo?'não exigido na época em que foi aplicado':'só dispensado na época autorizada':'por confirmar';

const mais=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
// A colheita a que um tratamento diz respeito: a desse ano, ou a do ano seguinte a partir de novembro.
const colheitaDe=data=>{const y=+data.slice(0,4);return data<y+'-11-01'?y:y+1};
// Até 31 de outubro desse ano o assunto é da época e dá aviso. Depois cala-se o aviso, mas o IS continua por confirmar.
export const isRelevante=(data,hoje)=>!data||hoje<colheitaDe(data)+'-11-01';
// A fruta que apanhou o produto já foi toda colhida? Só quando o utilizador disse que a colheita dessa parcela acabou, num dia
// posterior ao do tratamento. Nem a data, nem uma entrega, nem os quilos chegam: pode haver fruta por apanhar.
export const isColhida=(data,hoje,concluidas)=>!!data&&(concluidas||[]).some(c=>c.data>data&&c.data<=hoje&&+c.ano>=colheitaDe(data));
// O que está dito na parcela ({ano: dia}). Não vale um dia futuro ou de outro ano, nem se houver apanhas depois dele. Uma entrega
// posterior não a desfaz: a fruta pode ter ficado guardada.
export const conclusoes=(colhida,apanhas,hoje)=>Object.entries(colhida||{}).map(([ano,data])=>({ano:+ano,data:String(data),
 vale:/^\d{4}-\d\d-\d\d$/.test(data)&&data.startsWith(ano+'-')&&data<=hoje&&!(apanhas||[]).some(d=>d>data&&d.startsWith(ano+'-'))}));

// O que ficou escrito contraria o que a DGAV manda? `d` é o que ela diz desse uso (lerUsos, com todos os usos possíveis em
// `todos`); 'sem' se o catálogo ainda não está disponível; 'nada' se está, mas o produto não se encontra; ou null se não há
// com que comparar. Basta um dos usos possíveis para contrariar. Devolve {t,dias} (dias: null se o tempo não resolve) ou null.
export function contra(p,d){
 const e=isLinha(p);if(!e.certo||!d)return null;
 if(d==='sem')return e.dias!=null?{t:'falta o catálogo da DGAV para validar o IS',dias:null}:null;
 if(d==='nada')return e.dias!=null&&!p.isOk?{t:`registado ${nd(e.dias)}, mas este produto não se encontra no catálogo da DGAV: confirme no rótulo`,dias:null}:null;
 const L=(d.todos||[d]).map(u=>contraUso(e,u)).filter(Boolean);if(!L.length)return null;
 const pior=L.reduce((a,b)=>a.dias==null?a:b.dias==null||b.dias>a.dias?b:a);
 return {t:pior.t+(d.incerto?`. ${d.incerto}: vale o uso mais exigente`:''),dias:pior.dias,min:Math.max(0,...L.map(x=>x.dias||0))}}
export const contraria=(p,d)=>contra(p,d)?.t||'';
function contraUso(e,d){
 const diz=`a DGAV diz «${d.txt||'sem valor'}»${d.nota?' ('+d.nota+')':''}`,esc=e.dias!=null?nd(e.dias):'sem IS';
 if(d.dias!=null)return d.dias>(e.dias||0)?{t:`registado ${esc}, mas são ${nd(d.dias)}: ${diz}`,dias:d.dias}:null;
 if(d.epoca)return e.epoca||e.dias>0?null:{t:`registado ${esc}, mas só está dispensado na época autorizada: ${diz}`,dias:null};
 // um asterisco ou uma sigla que a DGAV não explica não passa a zero por se escrever zero
 return d.tipo==='desconhecido'&&e.dias===0&&!/^[-–\s|]*$/.test(String(d.txt||'').split('/')[0])?{t:`registado ${esc}, mas ${diz}, sem explicar`,dias:null}:null}

// Cada fitofármaco de um tratamento, com as parcelas que o levaram (todas as da passagem, se ainda não estiver confirmado).
//  falta: impede de dizer «Intervalo cumprido» · motivo: o registo contraria a DGAV · sazonal: é desta época e dá aviso
export function isProdutos(x,hoje,parcela='',dgav=()=>null){
 const ps=(x.produtos||[]).filter(p=>!p.tp&&p.nome),sabe=Math.max(0,...ps.map(p=>isLinha(p).dias||0)),geral=numero(x.is)||0;
 return ps.filter(p=>abrange(x,p,parcela)).map(p=>{
  let e=isLinha(p);
  // registos antigos com o IS só no tratamento: um valor acima do de cada produto é o da calda e vale para todos
  const q=geral>sabe?{...p,is:geral}:p;if(geral>sabe)e={...e,tipo:'dias',dias:geral,certo:true};
  const sazonal=isRelevante(x.data,hoje),k=contra(q,dgav(p)),motivo=k?.t||'';
  // com um IS abaixo do da DGAV, a parcela espera pelos dias dela
  const dias=Math.max(e.dias||0,k?.min||0),fim=dias&&x.data?mais(x.data,dias):'',aDecorrer=!!fim&&fim>=hoje;
  return {x,p,e,ids:parcela?[parcela]:ambito(x,p).ids,fim,corre:aDecorrer,sazonal,motivo,grave:!!k&&k.dias!=null,falta:!e.certo||!!k&&(k.dias==null||!x.data||aDecorrer)}})}
// Resumo de uma passagem ou de uma parcela: o último dia de IS e o que está por confirmar
export const isResumo=L=>({fim:L.map(l=>l.fim).filter(Boolean).sort().pop()||'',falta:L.filter(l=>l.falta),corre:L.filter(l=>l.corre),contra:L.filter(l=>l.motivo)});
// O que já foi aplicado numa parcela. Uma passagem sem parcelas escritas pode ter sido em qualquer uma.
// `antigas`: por confirmar, mas de uma colheita dada por concluída (ver isColhida); não prendem a colheita seguinte.
export function isParcela(T,id,hoje,{dgav,concluidas=[]}={}){
 const r=isResumo(T.filter(x=>x.estado==='Realizado'&&(!x.data||x.data<=hoje)&&(!x.parcelas.length||x.parcelas.includes(id))).flatMap(x=>isProdutos(x,hoje,id,dgav)));
 const colhida=l=>isColhida(l.x.data,hoje,concluidas);
 return {...r,falta:r.falta.filter(l=>!colhida(l)).sort((a,b)=>(a.x.data||'9')<(b.x.data||'9')?1:-1),antigas:r.falta.filter(colhida)}}

// ---- repetir uma ficha antiga com o catálogo de hoje ----
const CAMPOS=['c','is','dose','conc','n','vol','ep','cond','lu'];
// cópia do que a DGAV dizia quando se guardou: é o que permite saber, mais tarde, o que mudou
export const copiaUsos=us=>us.map(u=>Object.fromEntries(CAMPOS.filter(k=>u[k]).map(k=>[k,u[k]])));
const junta=(us,ks)=>[...new Set((us||[]).map(u=>ks.map(k=>limpo(u[k])).filter(Boolean).join(' · ')))].sort().join('; ');
const igualIS=(a,b)=>a.dias===b.dias&&(a.dias!=null||a.tipo===b.tipo);
// `o`: {c, us, retirado, dose:{dose,un}|null, hoje: a data do tratamento}. Devolve [{k,t}] com o que mudou; vazio = nada que se veja.
export function mudancas(p,{c,us=[],retirado='',fora='',dose=null,hoje=''}){
 if(!c)return [{k:'autorizacao',t:fora?'sem uso autorizado em pereira (só em '+fora+')':retirado?'retirado do catálogo da DGAV para pereira':'não consta do catálogo da DGAV para pereira'}];
 const out=[];
 if(p.ini&&!us.length)return [{k:'autorizacao',t:'já não tem uso autorizado em pereira para '+p.ini}];
 const fimU=us.length&&us.every(u=>u.lu&&u.lu<hoje),fim=c.lu&&c.lu<hoje?c.lu:fimU?us.map(u=>u.lu).sort().pop():'';
 if(fim)out.push({k:'autorizacao',t:'prazo de utilização terminado em '+fim.split('-').reverse().join('-')+', antes da data do tratamento'});
 if(!us.length)return out;
 const v=p.dgav?.usos,antes=isLinha(p),agora=lerUsos(us);
 if(!igualIS(antes,agora)||(v&&junta(v,['is'])!==junta(us,['is'])))out.push({k:'is',t:`IS: na ficha antiga ${isTexto(antes)}; agora ${isTexto(agora)}${agora.txt?'. A DGAV escreve «'+agora.txt+'»'+(agora.nota?': '+agora.nota:''):''}`});
 const d=numeroDose(p.dose);
 if(dose&&d!=null&&p.un===dose.un&&d>dose.dose*1.0001)out.push({k:'dose',t:`dose: na ficha antiga ${p.dose} ${p.un}, acima do máximo atual (${dose.dose} ${dose.un})`});
 else if(v&&junta(v,['dose','conc'])!==junta(us,['dose','conc']))out.push({k:'dose',t:`dose autorizada: era ${junta(v,['dose','conc'])||'sem valor'}; agora ${junta(us,['dose','conc'])||'sem valor'}`});
 if(v&&junta(v,['n'])!==junta(us,['n']))out.push({k:'n',t:`número de aplicações: era ${junta(v,['n'])||'sem valor'}; agora ${junta(us,['n'])||'sem valor'}`});
 if(v&&junta(v,['vol','ep','cond','lu'])!==junta(us,['vol','ep','cond','lu']))out.push({k:'condicoes',t:'época ou condições de utilização alteradas'});
 return out}
const numeroDose=v=>{const n=v==null||v===''?NaN:Number(String(v).replace(',','.'));return Number.isFinite(n)?n:null};
