// A parcela em que se está a trabalhar: escolhe-se uma vez, vê-se no Hoje, em «Registar» e no topo das fichas, e vale até ao fim do dia.
// Registar noutra parcela muda-a também: fica sempre a última em que se mexeu, à vista.
import {$,esc} from './util.js';
import {all} from './dados.js';
import {render,toast} from './main.js';
import {ativar,ativas,ativaDesde,nomesDe} from './memoria.js';
export const barraAtiva=()=>{const A=ativas(),h=ativaDesde();return `<button type="button" class="parcAt${A.length?' tem':''}" data-parcat><span>${A.length?`A trabalhar em <b>${esc(nomesDe(A))}</b>${h?`<small>desde as ${esc(h)}</small>`:''}`:'Em que parcela está? <small>Fica escolhida nas fichas de hoje</small>'}</span><em>${A.length?'Mudar':'Escolher'}</em></button>`};
export function openAtiva(depois){
 const A=ativas(),D=$('#dlg');
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Onde está a trabalhar?</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">Fica escolhida nas fichas até ao fim do dia. Em cada ficha pode sempre mudar.</p>
 <div class="chips parcGr">${all('parcelas').map(p=>`<label class="chip"><input type="checkbox" name="parcela" value="${esc(p.id)}" ${A.includes(p.id)?'checked':''}>${esc(p.nome)}</label>`).join('')}<button type="button" class="chip qall">Todas</button></div>
 <div class="row qbt">${A.length?'<button type="button" class="btn" id="fn">Nenhuma</button>':''}<button class="btn p" id="fs">Escolher</button></div>`;
 const F=$('#frm'),fim=()=>{D.close();depois?setTimeout(depois,40):render()};
 $('#fx').onclick=fim;if($('#fn'))$('#fn').onclick=()=>{ativar([],true);fim()};
 F.querySelector('.qall').onclick=()=>{const cb=[...F.querySelectorAll('[name=parcela]')],t=!cb.every(x=>x.checked);cb.forEach(x=>x.checked=t)};
 F.onsubmit=e=>{e.preventDefault();const ids=[...F.querySelectorAll('[name=parcela]:checked')].map(x=>x.value);ativar(ids,true);fim();if(ids.length)toast('A trabalhar em '+nomesDe(ids))};
 D.showModal()}
