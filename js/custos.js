// Quanto custou cada parcela num ano civil, e cada quilo. Só soma o que está registado e diz sempre o que ficou de fora:
// um total com registos sem preço é «pelo menos», nunca o custo todo. As compras do Stock não entram: conta o que se aplicou.
import {det,esc,fn,num,sum,today,year} from './util.js';
import {S,all,flt} from './dados.js';
import {FN,custos,fertCost,insLib,fold,tratAll} from './tratamentos.js';
import {aReal} from './parcelas.js';
import {quantidade,unidadeEfetiva} from './unidades.js';
import {parcsDe,parteDe} from './partilha.js';
import {anoColhido} from './balancos.js';
const area=id=>aReal(S.parcelas.get(id));
export function custoAdubacao(x){
 const l=insLib().find(i=>fold(i.nome)===fold(x.adubo)),t=quantidade(x.qtd,unidadeEfetiva(x).un),a=area(x.parcela);
 if(!l||num(l.preco)==null||t.motivo||t.ha&&!a)return null;
 return (t.ha?t.v*a:t.v)*num(l.preco)}
export const GR=[['trat','Tratamentos'],['adubo','Adubos'],['trab','Trabalhos'],['desp','Despesas']];
export function custosAno(ano){
 const P=all('parcelas').map(p=>p.id),R=new Map(P.map(p=>[p,{trat:0,adubo:0,trab:0,desp:0}])),tot={trat:0,adubo:0,trab:0,desp:0},falta={trat:0,adubo:0,trab:0,desp:0};let porRepartir=0;
 // v: custo do registo todo; reparte-se pela área das parcelas a que pertence
 const junta=(g,x,v)=>{if(v==null){falta[g]++;return}tot[g]+=v;const ids=(parcsDe(x).length?parcsDe(x):P).filter(p=>R.has(p)),o={parcelas:ids,v},q=ids.map(p=>parteDe(o,'v',p,area));
  if(!ids.length||q.some(y=>y==null)){porRepartir+=v;return}ids.forEach((p,i)=>R.get(p)[g]+=q[i])};
 const doAno=x=>year(x.data)===String(ano);
 for(const x of tratAll())if(x.estado==='Realizado'&&doAno(x)){const c=custos(x);if(c.certo==null){falta.trat++;continue}
  if(x.produtos.some(p=>{const k=custos({...x,produtos:[p]});return k.certo==null}))falta.trat++;
  tot.trat+=c.certo;let s=0;for(const p of x.parcelas)if(R.has(p)){const v=custos(x,p).certo;if(v!=null){R.get(p).trat+=v;s+=v}}if(c.certo-s>.01)porRepartir+=c.certo-s}
 for(const x of all('fertirrega').map(FN))if(x.estado==='Realizado'&&doAno(x)){if(x.adubos.some(a=>fertCost({...x,adubos:[a]})==null)&&fertCost(x)!=null)falta.adubo++;junta('adubo',x,fertCost(x))}
 for(const x of all('adubacoes'))if(doAno(x))junta('adubo',x,custoAdubacao(x));
 for(const x of all('trabalhos'))if(x.estado!=='Planeado'&&doAno(x))junta('trab',x,num(x.custo));
 for(const x of all('despesas'))if(doAno(x))junta('desp',x,num(x.valor));
 // quilos: só valem para o €/kg se não faltar o peso de nenhuma entrega
 const kg=new Map(),sem=new Set();let K=0,semK=false;
 for(const y of all('producoes'))if(String(anoColhido(y))===String(ano)){const v=num(y.kg);if(v==null){sem.add(y.parcela);semK=true}else{kg.set(y.parcela,(kg.get(y.parcela)||0)+v);K+=v}}
 return {ano,R,tot,falta,porRepartir,total:sum(Object.values(tot)),nFalta:sum(Object.values(falta)),kg:p=>p==null?(semK?null:K||null):sem.has(p)?null:kg.get(p)||null}}
const eur=v=>fn(v,2)+' €';
export function vCustos(){
 const ano=flt.ano||year(today()),C=custosAno(ano);
 if(!C.total&&!C.nFalta)return '';
 const mais=C.nFalta?'pelo menos ':'',K=C.kg(null),ps=all('parcelas').map(p=>({p,c:C.R.get(p.id),t:sum(Object.values(C.R.get(p.id))),k:C.kg(p.id)})).sort((a,b)=>b.t-a.t);
 return `<div class="card" style="margin-bottom:16px"><h2>Custo do pomar em ${esc(ano)}</h2>
  <div class="grid k4" style="margin:10px 0">${GR.map(([k,t])=>`<div class="kpi"><div class="l">${t}</div><div class="v" style="font-size:22px">${eur(C.tot[k])}</div>${C.falta[k]?`<div class="s">${C.falta[k]} sem preço completo</div>`:''}</div>`).join('')}</div>
  <p>Total: <b>${mais}${eur(C.total)}</b>${K?` · <b>${mais}${fn(C.total/K,3)} €/kg</b> em ${fn(K,0)} kg`:C.kg(null)==null&&all('producoes').some(y=>String(anoColhido(y))===String(ano))?' · €/kg por confirmar: há entregas sem peso':''}</p>
  ${C.nFalta?`<p class="note">${C.nFalta} ${C.nFalta===1?'registo não tem':'registos não têm'} preço ou custo e por isso o total está incompleto. Os preços dos produtos põem-se em Produtos e em Adubos, ou ao dar entrada de uma fatura.</p>`:''}
  ${C.porRepartir>.005?`<p class="note">${eur(C.porRepartir)} não se repartem por parcela: falta a área ou a parcela.</p>`:''}
  ${det('tbCustos','Ver por parcela',`<div class="scroll"><table><thead><tr><th>Parcela</th>${GR.map(g=>`<th class="n">${g[1]}</th>`).join('')}<th class="n">Total</th><th class="n">€/ha</th><th class="n">€/kg</th></tr></thead><tbody>${ps.map(({p,c,t,k})=>`<tr><td>${esc(p.nome)}</td>${GR.map(g=>`<td class="n">${eur(c[g[0]])}</td>`).join('')}<td class="n"><b>${eur(t)}</b></td><td class="n">${area(p.id)?eur(t/area(p.id)):'—'}</td><td class="n">${k?fn(t/k,3)+' €':'—'}</td></tr>`).join('')}</tbody></table></div>`,ps.length+' parcelas')}
  <p class="note">Ano civil. O que é de várias parcelas divide-se pela área. Não ponha o mesmo gasto em Trabalhos e em Despesas, senão conta duas vezes.</p></div>`}
