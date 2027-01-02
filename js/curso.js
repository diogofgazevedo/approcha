// Começar e acabar uma rega ou um trabalho com o relógio. Começar guarda já o registo, com a hora de início e a duração por saber;
// acabar faz a conta. Vai para a base como qualquer registo: pode começar-se num telemóvel e acabar-se noutro, com ou sem rede.
import {$,TRAB,esc,num,pad,today,uid,ds} from './util.js';
import {all,putTodos} from './dados.js';
import {render,toast} from './main.js';
import {ondeTxt,regaDe} from './registos.js';
import {ativar,ativas,ativasNoTopo,notaAtivas} from './memoria.js';
const hm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())};
export const tempo=ms=>{const m=Math.max(0,Math.round(ms/6e4)),h=Math.floor(m/60);return h?h+' h'+(m%60?' '+pad(m%60)+' min':''):m+' min'};
// depois disto é mais certo ter-se esquecido de tocar em «Terminar»: pergunta a hora
const LONGO={regas:14,trabalhos:10};
// um cartão por cada vez que se carregou em «Começar», mesmo que a rega valha para várias parcelas
export function emCurso(){const m=new Map();for(const mid of['regas','trabalhos'])for(const x of all(mid))if(num(x.curso)){const k=x.lote||x.id;m.has(k)?m.get(k).L.push(x):m.set(k,{mid,k,ini:num(x.curso),L:[x]})}
 return[...m.values()].sort((a,b)=>a.ini-b.ini)}
const nome=g=>g.mid==='regas'?'Rega':g.L[0].tipo||'Trabalho',onde=g=>[...new Set(g.L.map(ondeTxt))].filter(Boolean).join(', ')||'sem parcela';
export function cursoCard(){const G=emCurso();if(!G.length)return'';
 return `<section class="diSec" id="cursoCard"><h3>A decorrer</h3><div class="steps" style="margin-top:12px">${G.map(g=>`<div class="step"><span><b>${esc(nome(g))}</b><br><span class="note" style="margin:0">${esc(onde(g))} · desde as ${hm(g.ini)}${ds(new Date(g.ini))!==today()?' de '+ds(new Date(g.ini)).slice(5).split('-').reverse().join('/'):''} · há ${tempo(Date.now()-g.ini)}</span></span><button type="button" class="btn p" data-fimc="${esc(g.k)}">Terminar</button></div>`).join('')}</div></section>`}
export function openComecar(mid){
 const A=ativas(),rega=mid==='regas';
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Começar ${rega?'rega':'trabalho'}</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <div class="tq1"><div class="tl">Onde?</div>${A.length?notaAtivas():''}<div class="chips">${all('parcelas').map(p=>`<label class="chip"><input type="checkbox" name="parcela" value="${esc(p.id)}" ${A.includes(p.id)?'checked':''}>${esc(p.nome)}</label>`).join('')}<button type="button" class="chip qall">Todas</button></div></div>
 <div class="fg">${rega?'':`<label>Trabalho<select name="tipo"><option value=""></option>${TRAB.map(t=>`<option>${esc(t)}</option>`).join('')}</select></label>`}<label>Começou às<input type="time" name="hora" value="${hm(Date.now())}" required></label></div>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Começar</button></div>`;
 const F=$('#frm'),fim=()=>{$('#dlg').close();render()};ativasNoTopo();$('#fx').onclick=fim;$('#fc').onclick=fim;
 F.querySelector('.qall').onclick=()=>{const cb=[...F.querySelectorAll('[name=parcela]')],t=!cb.every(x=>x.checked);cb.forEach(x=>x.checked=t)};
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;
  const ids=[...F.querySelectorAll('[name=parcela]:checked')].map(x=>x.value),[h,m]=F.elements.hora.value.split(':').map(Number),t=new Date();t.setHours(h,m,0,0);
  if(t.getTime()>Date.now()+6e4)t.setDate(t.getDate()-1);   // uma hora que ainda não chegou foi a de ontem
  const b={data:ds(t),hora:F.elements.hora.value,horas:null,curso:t.getTime(),lote:uid(),rev:1,faltam:['duração']};ativar(ids);
  const R=rega?(ids.length?ids:['']).map(parcela=>({...b,parcela})):[{...b,parcelas:ids,parcela:ids.length===1?ids[0]:'',tipo:F.elements.tipo.value,estado:'Feito'}];
  $('#dlg').close();await putTodos(R.map(x=>[mid,x]));toast((rega?'Rega começada':'Trabalho começado')+' às '+b.hora+(ids.length?'':' · parcela por confirmar'))};
 $('#dlg').showModal()}
async function acabar(g,ate,pessoas){
 const h=Math.max(.01,Math.round((ate-g.ini)/36e3)/100);
 const P=[];for(const x0 of g.L){const x={...x0};delete x.curso;delete x.lote;x.faltam=(x.faltam||[]).filter(f=>f!=='duração');if(!x.faltam.length){delete x.faltam;delete x.rev}
  if(g.mid==='regas'){x.horas=h;P.push(['regas',regaDe(x)])}else{x.pessoas=pessoas??x.pessoas??null;x.horas=Math.round(h*(num(x.pessoas)||1)*100)/100;P.push(['trabalhos',x])}}
 await putTodos(P);
 toast(`${nome(g)}: ${tempo(ate-g.ini)}`,'Corrigir',()=>openAcabar(g,ate))}
function openAcabar(g,ate=null){
 const loc=t=>ds(new Date(t))+'T'+hm(t);
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Terminar</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note" style="margin:0 0 10px"><b>${esc(nome(g))}</b> · ${esc(onde(g))} · começou às ${hm(g.ini)} de ${ds(new Date(g.ini)).split('-').reverse().join('/')}${ate?'':'. Já passou muito tempo: a que horas acabou?'}</p>
 <div class="fg"><label>Acabou<input type="datetime-local" name="fim" value="${loc(ate??Date.now())}" min="${loc(g.ini)}" required></label>${g.mid==='trabalhos'?`<label>N.º de pessoas<input type="number" name="pessoas" min="1" step="1" inputmode="numeric" value="${g.L[0].pessoas??''}"></label>`:''}</div>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar</button></div>`;
 const F=$('#frm'),fim=()=>{$('#dlg').close();render()};$('#fx').onclick=fim;$('#fc').onclick=fim;
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;const t=new Date(F.elements.fim.value).getTime(),n=num(F.elements.pessoas?.value);$('#dlg').close();await acabar(g,Math.max(g.ini,t),n)};
 $('#dlg').showModal()}
document.addEventListener('click',e=>{const c=e.target.closest?.('[data-comecar]');if(c){if($('#dlg').open)$('#dlg').close();setTimeout(()=>openComecar(c.dataset.comecar),40);return}
 const f=e.target.closest?.('[data-fimc]');if(!f)return;const g=emCurso().find(g=>g.k===f.dataset.fimc);if(!g)return;
 if(Date.now()-g.ini>LONGO[g.mid]*36e5)openAcabar(g);else{f.disabled=true;acabar(g,Date.now())}});
