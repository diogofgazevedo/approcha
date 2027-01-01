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
// dias em que se sabe que houve apanha: uma entrega posterior pode ser de fruta guardada
const apanhas=pid=>all('producoes').filter(y=>y.parcela===pid&&y.apanha).map(y=>y.apanha);
const ditas=pid=>conclusoes(S.parcelas.get(pid)?.colhida,apanhas(pid),today());
export const concluidas=pid=>ditas(pid).filter(c=>c.vale);
// Os dias de apanha de um ano que dizem quando acaba a campanha (campStart). Contam a data da apanha e a «Colheita concluída».
// Uma entrega não diz quando se apanhou: só as antigas, de quando o registo tinha uma data única, com quilos e até 31 de agosto.
export function diasApanha(y){const out=[],fim=new Map(all('parcelas').map(p=>[p.id,concluidas(p.id).find(c=>c.ano===+y)?.data]));
 for(const d of fim.values())if(d)out.push(d);
 for(const x of all('producoes')){if(x.tot||fim.get(x.parcela))continue;
  if(x.apanha){if(x.apanha.startsWith(y+'-')&&x.apanha<=(x.data||x.apanha))out.push(x.apanha)}
  else if(!Object.hasOwn(x,'apanha')&&+x.kg>0&&x.data>=y+'-06-01'&&x.data<=y+'-08-31')out.push(x.data)}
 return out.sort()}
// o último dia da apanha vem da última entrega; sem entregas, hoje, se ainda se está no tempo dela
const proposta=(pid,ano)=>entregas(pid).filter(d=>d.startsWith(ano+'-')&&d<=today()).sort().pop()||(today().startsWith(ano+'-')&&today()<ano+'-11-01'?today():'');
export function colheitaLinha(pid){
 const ano=anoColheita(),c=ditas(pid).find(c=>c.ano===ano),tarde=c?.vale&&entregas(pid).filter(d=>d>c.data&&d.startsWith(ano+'-')).sort().pop();
 if(c?.vale)return `<span class="ccl"><span class="tag t0">Colheita de ${ano} concluída a ${fdate(c.data)}</span>${tarde?` <span class="note" style="margin:0">Última entrega a ${fdate(tarde)}. Se ainda houve apanha, reabra e corrija o dia.</span>`:''} <button type="button" class="btn sm" data-reabrir="${esc(pid)}">Reabrir</button></span>`;
 const max=today()<ano+'-12-31'?today():ano+'-12-31';
 return `<span class="ccl">${c?`<span class="note" style="margin:0">Há uma apanha registada depois de ${fdate(c.data)}: corrija o dia quando acabar.</span>`:''}<label class="note" style="margin:0">Último dia da apanha de ${ano} <input type="date" data-colhida-dia value="${esc(proposta(pid,ano))}" min="${ano}-01-01" max="${max}"></label> <button type="button" class="btn sm" data-colhida="${esc(pid)}">Colheita concluída nesta parcela</button></span>`}
export function vColheita(){
 const P=all('parcelas').sort((a,b)=>String(a.nome).localeCompare(String(b.nome),'pt'));if(!P.length)return '';
 return `<div class="card" style="margin-bottom:16px"><h2>Colheita concluída</h2><p class="note">Quando já não houver fruta numa parcela, diga-o aqui. Os intervalos de segurança por confirmar de tratamentos anteriores a esse dia deixam de prender a colheita seguinte.</p>
  <div class="steps">${P.map(p=>`<div class="step isP"><span><b>${esc(p.nome)}</b></span>${colheitaLinha(p.id)}</div>`).join('')}</div></div>`}
const gravar=async(p,ano,data)=>{const v={...(p.colhida||{})};if(data)v[ano]=data;else delete v[ano];const n={...p,colhida:v};if(!Object.keys(v).length)delete n.colhida;await put('parcelas',n)};
document.addEventListener('click',async e=>{
 const b=e.target.closest?.('[data-colhida],[data-reabrir]');if(!b)return;
 const p=S.parcelas.get(b.dataset.colhida||b.dataset.reabrir),ano=anoColheita();if(!p)return;
 if(b.dataset.reabrir){await gravar(p,ano,'');toast(`${p.nome}: colheita de ${ano} reaberta`);return}
 const d=b.closest('.ccl').querySelector('[data-colhida-dia]').value;
 // só técnico: sem um dia válido desse ano, e já passado, não há o que gravar
 if(!d||!d.startsWith(ano+'-')||d>today()){toast('Indique o último dia da apanha de '+ano);return}
 await gravar(p,ano,d);toast(`${p.nome}: colheita de ${ano} concluída`,'Anular',()=>gravar(S.parcelas.get(p.id)||p,ano,p.colhida?.[ano]||''));
});
