// O que, no que é meu (lista habitual, stock e tratamentos planeados), deixou de bater certo com o catálogo da DGAV. Só lê.
import {det,esc,fdate,fn,num,today} from './util.js';
import {stockTudo} from './stock.js';
import {CAT,catByName,catHist,doseDe,doseOfU,foraDe,libOf,nOfU,prodLib,tratAll,usosDe,usosPorAlvo} from './tratamentos.js';
import {isTexto,lerUsos,mudancas} from './intervalo.js';

// Um produto da lista (sem praga escolhida) compara-se com todos os usos de pereira: só é diferença o que já não cabe em nenhum.
function daLista(l){
 const c=catByName(l.nome,l.sid),v=c?null:catHist(l.nome,l.sid);
 if(!c)return v&&!v.usos.length?['sem uso autorizado em pereira (só em '+v.oc.join(', ')+')']:v?.retirado?[`retirado do catálogo de pereira desde a edição de ${fdate(v.retirado)}`]:l.sid||l.apv?['não consta do catálogo de pereira']:[];
 const us=usosDe(c,''),out=[],is=us.map(u=>lerUsos([u])),d=num(l.is),esp=[...new Map(is.filter(o=>o.tipo!=='dias'&&o.txt.split('/')[0].trim()!=='-').map(o=>[o.txt+o.nota,o])).values()];
 if(c.lu&&c.lu<today())out.push('prazo de utilização terminado em '+fdate(c.lu));
 if(d!=null&&!is.some(o=>o.dias===d))out.push(`IS: na lista ${d} dias; agora ${[...new Set(is.map(isTexto))].join(' ou ')}`);
 for(const o of esp)out.push(`IS especial «${o.txt}»: ${o.nota||isTexto(o)}`);
 const ds=us.map(doseOfU).filter(x=>x&&x.un===l.un),mx=Math.max(...ds.map(x=>x.dose));
 if(ds.length&&num(l.dose)>mx*1.0001)out.push(`dose: na lista ${l.dose} ${l.un}; máximo atual ${mx} ${l.un}`);
 const ns=us.map(nOfU).filter(x=>x!=null);
 if(ns.length&&num(l.maxap)>Math.max(...ns))out.push(`número de aplicações: na lista ${l.maxap}; máximo atual ${Math.max(...ns)}`);
 return out}

export function revisaoCatalogo(){
 if(!CAT)return [];
 const out=[],st=new Map(stockTudo().filter(r=>r.q>0).map(r=>[r.k,r]));
 for(const l of prodLib()){const L=daLista(l),r=st.get('produtos:'+l.id);if(L.length)out.push({nome:l.nome,onde:['lista habitual',r?`em stock (${fn(r.q,1)} ${r.u})`:''].filter(Boolean),L})}
 for(const x of tratAll().filter(x=>x.estado==='Planeado'))for(const p of x.produtos){
  if(p.tp||!p.nome)continue;const sid=p.sid||libOf(p)?.sid||'',c=catByName(p.nome,sid),us=c&&p.ini?usosPorAlvo(c,p.ini):[];
  const v=c?null:catHist(p.nome,sid),L=mudancas(p,{c,us,retirado:v?.retirado||'',fora:foraDe(v),dose:doseDe(us,p.ini),hoje:x.data||today()});
  if(L.length)out.push({nome:p.nome,onde:['planeado para '+fdate(x.data)],L:L.map(l=>l.t)})}
 return out}

export function vRevisao(){
 const R=revisaoCatalogo();if(!R.length)return '';
 return `<div class="card" style="margin-bottom:16px">${det('catRever','Produtos meus a rever',`<div class="steps">${R.map(r=>`<div class="step"><span><b>${esc(r.nome)}</b> <span class="note" style="margin:0">${esc(r.onde.join(' · '))}</span>${r.L.map(t=>`<br>${esc(t)}`).join('')}</span></div>`).join('')}</div>`,R.length===1?'1 produto retirado, alterado ou com IS especial':R.length+' produtos retirados, alterados ou com IS especial')}</div>`}
