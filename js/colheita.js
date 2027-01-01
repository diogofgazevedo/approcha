// «Colheita concluída nesta parcela»: só quem apanhou pode dizer que já não há fruta. Nem a data, nem uma entrega, nem os
// quilos o dizem. Fica na parcela (`colhida`: {ano: último dia da apanha}), sem mexer nas entregas nem nos tratamentos.
import {S,all,put} from './dados.js';
import {esc,fdate,today} from './util.js';
import {conclusoes} from './intervalo.js';
import {toast} from './main.js';
// até junho, a última colheita é a do ano anterior
export const anoColheita=(hoje=today())=>+hoje.slice(0,4)-(hoje.slice(5,7)<'07'?1:0);
// dias de entrega com fruta; um total do ano não é uma entrega
const entregas=pid=>all('producoes').filter(y=>y.parcela===pid&&y.data&&!y.tot&&+y.kg>0).map(y=>y.data);
export const concluidas=pid=>conclusoes(S.parcelas.get(pid)?.colhida,entregas(pid),today()).filter(c=>c.vale);
// o último dia da apanha vem da última entrega; sem entregas, hoje, se ainda se está no tempo dela
const proposta=(pid,ano)=>entregas(pid).filter(d=>d.startsWith(ano+'-')&&d<=today()).sort().pop()||(today().startsWith(ano+'-')&&today()<ano+'-11-01'?today():'');
export function colheitaLinha(pid){
 const ano=anoColheita(),c=conclusoes(S.parcelas.get(pid)?.colhida,entregas(pid),today()).find(c=>c.ano===ano);
 if(c?.vale)return `<span class="ccl"><span class="tag t0">Colheita de ${ano} concluída a ${fdate(c.data)}</span> <button type="button" class="btn sm" data-reabrir="${esc(pid)}">Reabrir</button></span>`;
 const max=today()<ano+'-12-31'?today():ano+'-12-31';
 return `<span class="ccl">${c?`<span class="note" style="margin:0">Há uma entrega depois de ${fdate(c.data)}: confirme outra vez quando acabar.</span>`:''}<label class="note" style="margin:0">Último dia da apanha de ${ano} <input type="date" data-colhida-dia value="${esc(proposta(pid,ano))}" min="${ano}-07-01" max="${max}"></label> <button type="button" class="btn sm" data-colhida="${esc(pid)}">Colheita concluída nesta parcela</button></span>`}
export function vColheita(){
 const P=all('parcelas').sort((a,b)=>String(a.nome).localeCompare(String(b.nome),'pt'));if(!P.length)return '';
 return `<div class="card" style="margin-bottom:16px"><h2>Colheita concluída</h2><p class="note">Quando já não houver fruta numa parcela, diga-o aqui. Os intervalos de segurança por confirmar de tratamentos anteriores a esse dia deixam de prender a colheita seguinte.</p>
  <div class="steps">${P.map(p=>`<div class="step isP"><span><b>${esc(p.nome)}</b></span>${colheitaLinha(p.id)}</div>`).join('')}</div></div>`}
const gravar=async(p,ano,data)=>{const v={...(p.colhida||{})};if(data)v[ano]=data;else delete v[ano];const n={...p,colhida:v};if(!Object.keys(v).length)delete n.colhida;await put('parcelas',n)};
document.addEventListener('click',async e=>{
 const b=e.target.closest?.('[data-colhida],[data-reabrir]');if(!b)return;
 const p=S.parcelas.get(b.dataset.colhida||b.dataset.reabrir),ano=anoColheita();if(!p)return;
 if(b.dataset.reabrir){await gravar(p,ano,'');toast(`${p.nome}: colheita de ${ano} reaberta`);return}
 const d=b.closest('.ccl').querySelector('[data-colhida-dia]').value,ult=entregas(p.id).filter(x=>x.startsWith(ano+'-')&&x<=today()).sort().pop();
 if(!d||d<ano+'-07-01'||d>ano+'-12-31'||d>today()){toast('Indique o último dia da apanha de '+ano);return}
 if(ult&&d<ult){toast('Há uma entrega de '+fdate(ult)+', depois desse dia');return}
 await gravar(p,ano,d);toast(`${p.nome}: colheita de ${ano} concluída`,'Anular',()=>gravar(S.parcelas.get(p.id)||p,ano,p.colhida?.[ano]||''));
});
