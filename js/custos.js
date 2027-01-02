// Quanto custou cada parcela numa campanha, e cada quilo. A campanha de 2027 vai do fim da de 2026 até uma semana depois da última apanha
// de 2027 (campStart). Só soma o que está registado e diz sempre o que ficou de fora:
// um total com registos sem preço é «pelo menos», nunca o custo todo. As compras do Stock não entram: conta o que se aplicou.
import {det,esc,fdate,feito,fn,num,sum,today,year} from './util.js';
import {S,all,flt} from './dados.js';
import {precoEm} from './precos.js';
import {FN,campLimites,campNow,custos,fertCusto,insLib,fold,tratAll} from './tratamentos.js';
import {aReal} from './parcelas.js';
import {quantidade,unidadeEfetiva} from './unidades.js';
import {contadorRever,parcsDe,parteDe} from './partilha.js';
import {diasApanha} from './colheita.js';
import {anoColhido} from './balancos.js';
import {receitaDe as receita} from './pagamentos.js';
const area=id=>aReal(S.parcelas.get(id));
export function custoAdubacao(x){
 const l=insLib().find(i=>fold(i.nome)===fold(x.adubo)),t=quantidade(x.qtd,unidadeEfetiva(x).un),a=area(x.parcela);
 if(!l||t.motivo||t.ha&&!a)return null;
 const p=precoEm('insumos:'+l.id,l,x.data||'',t.g==='volume'?'L':'kg'),q=t.ha?t.v*a:t.v;
 return p?{v:q*p.v,est:p.est?q*p.v:0}:null}
export const GR=[['trat','Tratamentos'],['adubo','Adubos'],['trab','Trabalhos'],['desp','Despesas e máquinas']];
export function custosAno(ano){
 const P=all('parcelas').map(p=>p.id),R=new Map(P.map(p=>[p,{trat:0,adubo:0,trab:0,desp:0}])),tot={trat:0,adubo:0,trab:0,desp:0},falta={trat:0,adubo:0,trab:0,desp:0},est={trat:0,adubo:0};let porRepartir=0;
 // v: custo do registo todo; reparte-se pela área das parcelas a que pertence
 const junta=(g,x,v)=>{if(v==null){falta[g]++;return}tot[g]+=v;const ids=(parcsDe(x).length?parcsDe(x):P).filter(p=>R.has(p)),o={parcelas:ids,v},q=ids.map(p=>parteDe(o,'v',p,area));
  if(!ids.length||q.some(y=>y==null)){porRepartir+=v;return}ids.forEach((p,i)=>R.get(p)[g]+=q[i])};
 const[ini,fim]=campLimites(ano),doAno=x=>x.data>=ini&&x.data<=fim&&!(x.data>today());   // o que ainda não chegou não é custo
 for(const x of tratAll())if(x.estado==='Realizado'&&doAno(x)){const c=custos(x);if(c.certo==null){falta.trat++;continue}
  if(x.produtos.some(p=>{const k=custos({...x,produtos:[p]});return k.certo==null}))falta.trat++;
  tot.trat+=c.certo;est.trat+=c.est;let s=0;for(const p of x.parcelas)if(R.has(p)){const v=custos(x,p).certo;if(v!=null){R.get(p).trat+=v;s+=v}}if(c.certo-s>.01)porRepartir+=c.certo-s}
 for(const x of all('fertirrega').map(FN))if(x.estado==='Realizado'&&doAno(x)){const c=fertCusto(x);if(c&&x.adubos.some(a=>fertCusto({...x,adubos:[a]})==null))falta.adubo++;if(c)est.adubo+=c.est;junta('adubo',x,c?.v)}
 for(const x of all('adubacoes'))if(doAno(x)){const c=custoAdubacao(x);if(c)est.adubo+=c.est;junta('adubo',x,c?.v)}
 for(const x of all('trabalhos'))if(x.estado!=='Planeado'&&doAno(x))junta('trab',x,num(x.custo));
 for(const x of all('despesas'))if(feito(x)&&doAno(x))junta('desp',x,num(x.valor));
 // só quando tem custo: uma leitura do contador não é uma despesa por confirmar
 for(const x of all('maquinas'))if(doAno(x)&&num(x.custo)!=null)junta('desp',x,num(x.custo));
 // quilos: só valem para o €/kg se não faltar o peso de nenhuma entrega
 const kg=new Map(),sem=new Set();let K=0,semK=false;
 for(const y of all('producoes'))if(String(anoColhido(y))===String(ano)){const v=num(y.kg);if(v==null){sem.add(y.parcela);semK=true}else{kg.set(y.parcela,(kg.get(y.parcela)||0)+v);K+=v}}
 return {ano,R,tot,falta,est,porRepartir,total:sum(Object.values(tot)),nFalta:sum(Object.values(falta)),kg:p=>p==null?(semK?null:K||null):sem.has(p)?null:kg.get(p)||null}}
const eur=v=>fn(v,2)+' €';
// sem nada somado e com preços em falta, não é zero: não se sabe
const eurF=(v,falta)=>falta&&!(v>0)?'por apurar':eur(v);
const campTxt=a=>{const[i,f]=campLimites(a);return `De ${fdate(i)} a ${fdate(f)}${diasApanha(+a).length?', uma semana depois da última apanha':' (fim provisório: ainda não há apanha registada)'}.`};
export function vCustos(){
 let ano=flt.ano||String(campNow()+1),C=custosAno(ano);
 // acabada a colheita, enquanto a campanha nova não tem nada, mostra-se a que acabou
 if(!flt.ano&&!C.total&&!C.nFalta){ano=String(ano-1);C=custosAno(ano)}
 if(!C.total&&!C.nFalta)return '';
 const mais=C.nFalta?'pelo menos ':'',K=C.kg(null),ps=all('parcelas').map(p=>({p,c:C.R.get(p.id),t:sum(Object.values(C.R.get(p.id))),k:C.kg(p.id)})).sort((a,b)=>b.t-a.t);
 return `<div class="card" style="margin-bottom:16px"><h2>Custo da campanha de ${esc(ano)}</h2><p class="note">${campTxt(ano)}</p>
  <div class="grid k4" style="margin:10px 0">${GR.map(([k,t])=>`<div class="kpi"><div class="l">${t}</div><div class="v" style="font-size:22px">${eurF(C.tot[k],C.falta[k])}</div>${C.falta[k]?`<div class="s">${C.falta[k]} sem preço completo</div>`:''}${C.est[k]>.005?`<div class="s">${eur(C.est[k])} com preço estimado</div>`:''}</div>`).join('')}</div>
  <p>Total: <b>${C.total>0?mais:''}${eurF(C.total,C.nFalta)}</b>${K?` · <b>${mais}${fn(C.total/K,3)} €/kg</b> em ${fn(K,0)} kg`:C.kg(null)==null&&all('producoes').some(y=>String(anoColhido(y))===String(ano))?' · €/kg por confirmar: há entregas sem peso':''}</p>
  ${C.nFalta?`<p class="note">${C.nFalta} ${C.nFalta===1?'registo não tem':'registos não têm'} preço ou custo e por isso o total está incompleto. Os preços dos produtos põem-se em Produtos e em Adubos, ou ao dar entrada de uma fatura.</p>`:''}
  ${C.porRepartir>.005?`<p class="note">${eur(C.porRepartir)} não se repartem por parcela: falta a área ou a parcela.</p>`:''}
  ${vResultado(ano,C,ps)}
  ${det('tbTipos','Ver por tipo de gasto',tabTipos(ano))}
  ${det('tbCustos','Ver por parcela',`<div class="scroll"><table><thead><tr><th>Parcela</th>${GR.map(g=>`<th class="n">${g[1]}</th>`).join('')}<th class="n">Total</th><th class="n">€/ha</th><th class="n">€/kg</th></tr></thead><tbody>${ps.map(({p,c,t,k})=>`<tr><td>${esc(p.nome)}</td>${GR.map(g=>`<td class="n">${eurF(c[g[0]],C.falta[g[0]])}</td>`).join('')}<td class="n"><b>${eurF(t,C.nFalta)}</b></td><td class="n">${area(p.id)?eurF(t/area(p.id),C.nFalta):'—'}</td><td class="n">${k?fn(t/k,3)+' €':'—'}</td></tr>`).join('')}</tbody></table></div>`,ps.length+' parcelas')}
  ${C.est.trat+C.est.adubo>.005?'<p class="note">«Estimado»: não há compra registada até ao dia da aplicação, por isso conta o preço que está hoje na ficha. Para acertar, dê entrada da fatura antiga no Stock.</p>':''}
  <p class="note">Cada produto conta ao preço da última compra feita até ao dia em que se aplicou. O que se fez depois do fim da campanha já conta para a colheita seguinte. O que é de várias parcelas divide-se pela área. Não ponha o mesmo gasto em dois sítios (Trabalhos, Despesas ou Máquinas), senão conta duas vezes.</p></div>`}
// Receita e margem. A margem só se diz quando se sabe a receita toda; se ao custo ainda falta alguma coisa, é «no máximo».
export function margem(custo,falta,r,n){if(!n)return{txt:'—'};if(r.porLiq?.length)return{txt:'por apurar até à liquidação'};if(r.total==null||r.emFalta)return{txt:'por apurar'};const v=r.total-custo;return{v,max:falta>0,txt:(falta?'no máximo ':'')+eur(v)}}
const lotesDe=(ano,pid)=>all('producoes').filter(y=>String(anoColhido(y))===String(ano)&&(!pid||y.parcela===pid)),recTxt=(r,n)=>!n?'—':r.total==null?'por apurar':r.porLiq?.length?eur(r.total)+' até agora':(r.emFalta?'pelo menos ':'')+eur(r.total);
function vResultado(ano,C,ps){
 const L=lotesDe(ano),r=receita(L),m=margem(C.total,C.nFalta,r,L.length);
 // anos com custos ou colheita, no máximo os seis últimos
 const inis=new Map(),campAno=d=>{const y=+year(d);if(!inis.has(y))inis.set(y,campLimites(y)[1]);return String(d<=inis.get(y)?y:y+1)};
 const A=[...new Set([...['tratamentos','fertirrega','adubacoes','trabalhos','despesas','maquinas'].flatMap(c=>all(c).map(x=>x.data?campAno(x.data):'')),...all('producoes').map(x=>String(anoColhido(x)||''))])].filter(a=>/^\d{4}$/.test(a)&&+a<=campNow()+1).sort().reverse().slice(0,6);
 const lin=A.map(a=>{const c=a===String(ano)?C:custosAno(a),l=lotesDe(a),q=receita(l),k=c.kg(null);return{a,c,q,n:l.length,k,m:margem(c.total,c.nFalta,q,l.length)}}),pm=c=>c.nFalta?'pelo menos ':'',e=c=>c.est.trat+c.est.adubo;
 return `${L.length?`<p>Receita da colheita de ${esc(ano)}: <b>${recTxt(r,L.length)}</b>${r.previsto>.005?` <span class="note">(${eur(r.previsto)} pelos quilos e pelo preço, sem pagamentos apontados)</span>`:''} · margem: <b>${m.txt}</b></p>`:`<p class="note">Ainda sem colheita de ${esc(ano)}: não há receita nem margem para dizer.</p>`}
 ${lin.length>1?det('tbCamp','Comparar campanhas',`<div class="scroll"><table><thead><tr><th>Ano</th><th class="n">Custo</th><th class="n">Com preço estimado</th><th class="n">Quilos</th><th class="n">€/kg</th><th class="n">Receita</th><th class="n">Margem</th></tr></thead><tbody>${lin.map(({a,c,q,n,k,m})=>`<tr><td><b>${a}</b></td><td class="n">${c.total||!c.nFalta?pm(c)+eur(c.total):'por apurar'}</td><td class="n">${e(c)>.005?eur(e(c)):'—'}</td><td class="n">${k?fn(k,0):n?'por apurar':'—'}</td><td class="n">${k&&c.total?pm(c)+fn(c.total/k,3)+' €':'—'}</td><td class="n">${recTxt(q,n)}</td><td class="n">${m.txt}</td></tr>`).join('')}</tbody></table></div><p class="note">Custos da campanha, que acaba uma semana depois da última apanha; quilos e receita da colheita desse ano, mesmo que entregue no seguinte. «Pelo menos» e «no máximo»: faltam preços ou custos. Um ano com poucos registos parece mais barato do que foi.</p>`,lin.length+' anos'):''}
 ${L.length?det('tbMarg','Receita e margem por parcela',`<div class="scroll"><table><thead><tr><th>Parcela</th><th class="n">Custo</th><th class="n">Receita</th><th class="n">Margem</th><th class="n">Por hectare</th></tr></thead><tbody>${ps.map(({p,t})=>{const l=lotesDe(ano,p.id),q=receita(l),g=margem(t,C.nFalta+(C.porRepartir>.005?1:0),q,l.length);return `<tr><td>${esc(p.nome)}</td><td class="n">${t>0&&(C.nFalta||C.porRepartir>.005)?'pelo menos ':''}${eurF(t,C.nFalta)}</td><td class="n">${recTxt(q,l.length)}</td><td class="n">${g.txt}</td><td class="n">${g.v!=null&&area(p.id)?(g.max?'no máximo ':'')+eur(g.v/area(p.id)):'—'}</td></tr>`}).join('')}</tbody></table></div>`,ps.length+' parcelas'):''}`}
// o mesmo total, visto pelo que se pagou: produtos, mão de obra, água e energia, máquinas…
export function porTipo(ano){const M=new Map(),C=custosAno(ano),mete=(t,v)=>{const o=M.get(t)||{v:0,falta:0};v==null?o.falta++:o.v+=v;M.set(t,o)},[ini,fim]=campLimites(ano),doAno=x=>x.data>=ini&&x.data<=fim&&!(x.data>today());
 for(const[k,t]of[['trat','Fitofármacos e produtos dos tratamentos'],['adubo','Adubos']])if(C.tot[k]||C.falta[k])M.set(t,{v:C.tot[k],falta:C.falta[k]});
 for(const x of all('trabalhos'))if(x.estado!=='Planeado'&&doAno(x))mete('Mão de obra e trabalhos',num(x.custo));
 for(const x of all('despesas'))if(feito(x)&&doAno(x))mete(x.tipo==='Mão de obra'?'Mão de obra e trabalhos':x.tipo||'Por classificar',num(x.valor));
 for(const x of all('maquinas'))if(doAno(x)&&num(x.custo)!=null)mete(x.tipo==='Abastecimento'?'Combustível':'Máquinas: revisões e reparações',num(x.custo));
 return[...M].map(([t,o])=>({t,...o})).sort((a,b)=>b.v-a.v)}
function tabTipos(ano){const T=porTipo(ano),s=sum(T.map(x=>x.v));return `<div class="scroll"><table><thead><tr><th>Tipo</th><th class="n">Custo</th><th class="n">Parte do total conhecido</th><th class="n">Sem valor</th></tr></thead><tbody>${T.map(x=>`<tr><td>${esc(x.t)}</td><td class="n">${x.v||!x.falta?eur(x.v):'por apurar'}</td><td class="n">${s?fn(x.v/s*100,0)+' %':'—'}</td><td class="n">${x.falta||''}</td></tr>`).join('')}</tbody></table></div>`}
// Gasóleo por hora de cada máquina: o que se meteu depois da primeira leitura, a dividir pelas horas entre leituras.
// Só com duas leituras do contador em abastecimentos, e a subir; senão não se diz.
export function consumo(L){
 if(contadorRever(L).length)return null;
 const A=L.filter(x=>x.tipo==='Abastecimento'&&num(x.horas)!=null&&x.data).sort((a,b)=>a.data.localeCompare(b.data)||num(a.horas)-num(b.horas)),h=A.length>1?num(A.at(-1).horas)-num(A[0].horas):0;
 const ini=A[0]?.data,fim=A.at(-1)?.data,M=L.filter(x=>x.tipo==='Abastecimento'&&x.data>=ini&&x.data<=fim&&x!==A[0]);
 return h>0&&M.length&&M.every(x=>num(x.litros)!=null)?sum(M.map(x=>num(x.litros)))/h:null}
export function vMaquinas(){
 const M=new Map();for(const x of all('maquinas')){const k=x.maquina||'Por confirmar';M.has(k)?M.get(k).push(x):M.set(k,[x])}if(!M.size)return '';
 return `<div class="card" style="margin-bottom:16px"><h2>Por máquina</h2><div class="scroll"><table><thead><tr><th>Máquina</th><th class="n">Contador</th><th class="n">Gasóleo</th><th class="n">L por hora</th><th class="n">Custo</th></tr></thead><tbody>${[...M].map(([k,L])=>{const h=L.filter(x=>num(x.horas)!=null).sort((a,b)=>(a.data||'').localeCompare(b.data||'')||num(a.horas)-num(b.horas)).map(x=>num(x.horas)),c=consumo(L),mau=contadorRever(L);return `<tr><td>${esc(k)}</td><td class="n">${h.length?fn(h.at(-1),0)+' h':'—'}</td><td class="n">${fn(sum(L.map(x=>num(x.litros)||0)),0)} L</td><td class="n">${mau.length?'rever o contador':c==null?'—':fn(c,1)}</td><td class="n">${eur(sum(L.map(x=>num(x.custo)||0)))}</td></tr>`}).join('')}</tbody></table></div><p class="note">Os litros por hora aparecem com dois abastecimentos em que se apontou o contador, com o depósito cheio das duas vezes.</p></div>`}
