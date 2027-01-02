// Começar, pausar e acabar uma rega, um trabalho ou um tratamento com o relógio. Começar guarda já o registo, com a hora de início e a duração por saber;
// acabar faz a conta. `curso`: quando começou; `desde`: começo do troço que está a correr; `acum`: ms já feitos antes da pausa; `pausa`: desde quando está parado.
// Um tratamento conta como feito desde que começa (o intervalo de segurança não espera pelo fim) e é sempre um só registo; uma rega ou um trabalho que
// continua noutro dia fica num registo por dia. Vai para a base como qualquer registo: pode começar-se num telemóvel e acabar-se noutro, com ou sem rede.
import {$,TRAB,esc,num,pad,today,uid,ds} from './util.js';
import {S,all,putTodos} from './dados.js';
import {render,toast} from './main.js';
import {atualizaMaquina,ondeTxt,regaDe} from './registos.js';
import {openTrat,tratAll} from './tratamentos.js';
import {carimbar} from './conformidade.js';
import {ativar,ativas,ativasNoTopo,notaAtivas} from './memoria.js';
const hm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())};
export const tempo=ms=>{const m=Math.max(0,Math.round(ms/6e4)),h=Math.floor(m/60);return h?h+' h'+(m%60?' '+pad(m%60)+' min':''):m+' min'};
// depois disto é mais certo ter-se esquecido de tocar em «Terminar»: pergunta a hora
const LONGO={regas:14,trabalhos:10,tratamentos:10};
const troco=g=>g.pausa?0:g.desde,feitoMs=(g,ate=Date.now())=>g.acum+(g.pausa?0:Math.max(0,ate-g.desde));
// um cartão por cada vez que se carregou em «Começar», mesmo que a rega valha para várias parcelas
export function emCurso(){const m=new Map();for(const mid of['regas','trabalhos','tratamentos'])for(const x of all(mid))if(num(x.curso)){const k=x.lote||x.id;m.has(k)?m.get(k).L.push(x):m.set(k,{mid,k,ini:num(x.curso),desde:num(x.desde)||num(x.curso),acum:num(x.acum)||0,pausa:num(x.pausa)||0,L:[x]})}
 return[...m.values()].sort((a,b)=>a.ini-b.ini)}
const nome=g=>g.mid==='regas'?'Rega':g.mid==='tratamentos'?g.L[0].produto||'Tratamento':g.L[0].tipo||'Trabalho',onde=g=>[...new Set(g.L.map(ondeTxt))].filter(Boolean).join(', ')||'sem parcela';
export function cursoCard(){const G=emCurso();if(!G.length)return'';
 return `<section class="diSec" id="cursoCard"><h3>A decorrer</h3><div class="steps" style="margin-top:12px">${G.map(g=>`<div class="step"><span><b>${esc(nome(g))}</b><br><span class="note" style="margin:0">${esc(onde(g))} · desde as ${hm(g.ini)}${ds(new Date(g.ini))!==today()?' de '+ds(new Date(g.ini)).slice(5).split('-').reverse().join('/'):''} · ${g.pausa?`<b>em pausa</b>, com ${tempo(g.acum)} feitos`:g.acum?tempo(feitoMs(g))+' feitos':'há '+tempo(feitoMs(g))}</span></span><span class="row diDois"><button type="button" class="btn" data-pausa="${esc(g.k)}">${g.pausa?'Continuar':'Pausa'}</button><button type="button" class="btn p" data-fimc="${esc(g.k)}">Terminar</button></span></div>`).join('')}</div></section>`}
export function openComecar(mid){
 const A=ativas(),rega=mid==='regas',trat=mid==='tratamentos',M=mid==='trabalhos'?all('equipamentos').filter(x=>x.nome):[];
 // a calda: uma que estava planeada, ou igual a uma recente; o que se escolher aqui revê-se ao terminar
 const P=trat?tratAll().filter(x=>x.estado==='Planeado').sort((a,b)=>(a.data||'').localeCompare(b.data||'')):[],vis=new Set(),U=trat?tratAll().filter(x=>x.estado==='Realizado'&&x.produto&&!num(x.curso)).sort((a,b)=>(b.data||'').localeCompare(a.data||'')).filter(x=>!vis.has(x.produto)&&vis.add(x.produto)).slice(0,5):[],dd=d=>(d||'').slice(5).split('-').reverse().join('/');
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Começar ${rega?'rega':trat?'tratamento':'trabalho'}</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <div class="tq1"><div class="tl">Onde?</div>${A.length?notaAtivas():''}<div class="chips">${all('parcelas').map(p=>`<label class="chip"><input type="checkbox" name="parcela" value="${esc(p.id)}" ${A.includes(p.id)?'checked':''}>${esc(p.nome)}</label>`).join('')}<button type="button" class="chip qall">Todas</button></div></div>
 <div class="fg">${trat?`<label>Calda<select name="calda"><option value="">Digo no fim</option>${P.length?`<optgroup label="Planeadas">${P.map(x=>`<option value="p:${esc(x.id)}">${esc(x.produto||'Sem produtos')} · ${esc(ondeTxt(x)||'sem parcela')}${x.data?' · '+dd(x.data):''}</option>`).join('')}</optgroup>`:''}${U.length?`<optgroup label="Igual a uma recente">${U.map(x=>`<option value="r:${esc(x.id)}">${esc(x.produto)} · ${dd(x.data)}</option>`).join('')}</optgroup>`:''}</select></label>`:rega?'':`<label>Trabalho<select name="tipo"><option value=""></option>${TRAB.map(t=>`<option>${esc(t)}</option>`).join('')}</select></label>${M.length?`<label>Máquina<select name="maquina"><option value="">Nenhuma</option>${M.map(x=>`<option>${esc(x.nome)}</option>`).join('')}</select></label>`:''}`}<label>Começou às<input type="time" name="hora" value="${hm(Date.now())}" required></label></div>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Começar</button></div>`;
 const F=$('#frm'),fim=()=>{$('#dlg').close();render()};ativasNoTopo();$('#fx').onclick=fim;$('#fc').onclick=fim;
 F.querySelector('.qall').onclick=()=>{const cb=[...F.querySelectorAll('[name=parcela]')],t=!cb.every(x=>x.checked);cb.forEach(x=>x.checked=t)};
 // uma calda planeada traz as suas parcelas
 if(trat)F.elements.calda.onchange=()=>{const[k,...i]=F.elements.calda.value.split(':'),x=k==='p'&&P.find(x=>x.id===i.join(':'));if(x?.parcelas.length)F.querySelectorAll('[name=parcela]').forEach(c=>c.checked=x.parcelas.includes(c.value))};
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;
  const ids=[...F.querySelectorAll('[name=parcela]:checked')].map(x=>x.value),[h,m]=F.elements.hora.value.split(':').map(Number),t=new Date();t.setHours(h,m,0,0);
  if(t.getTime()>Date.now()+6e4)t.setDate(t.getDate()-1);   // uma hora que ainda não chegou foi a de ontem
  if(trat)return comecarTrat(F.elements.calda.value,ids,t,F.elements.hora.value);
  const b={data:ds(t),hora:F.elements.hora.value,horas:null,curso:t.getTime(),lote:uid(),rev:1,faltam:['duração']};ativar(ids);
  const R=rega?(ids.length?ids:['']).map(parcela=>({...b,parcela})):[{...b,parcelas:ids,parcela:ids.length===1?ids[0]:'',tipo:F.elements.tipo.value,...(F.elements.maquina?.value?{maquina:F.elements.maquina.value}:{}),estado:'Feito'}];
  $('#dlg').close();await putTodos(R.map(x=>[mid,x]));toast((rega?'Rega começada':'Trabalho começado')+' às '+b.hora+(ids.length?'':' · parcela por confirmar'))};
 $('#dlg').showModal()}
async function comecarTrat(v,ids,t,hora){
 const[k,...i]=v.split(':'),x0=k?S.tratamentos.get(i.join(':')):null,b={data:ds(t),hora,estado:'Realizado',curso:t.getTime(),parcelas:ids,parcela:ids[0]||''};let o;
 const mesmas=x0&&String([...(tratAll().find(x=>x.id===x0.id)?.parcelas||[])].sort())===String([...ids].sort());
 if(k==='p'&&x0){o={...x0,...b};if(!mesmas)for(const q of['area','caldaTotal'])delete o[q]}
 // igual a uma recente: os produtos e as doses; litros, tempo e confirmações são desta vez
 else if(x0){const y=tratAll().find(x=>x.id===x0.id);o={...b,id:uid(),alvo:y.alvo||'',produto:y.produto,is:y.is??null,operador:y.operador||'',habil:y.habil||'',equip:y.equip||'',produtos:y.produtos.map(({isOk,dgav,parcelas,porConfirmar,hist,...p})=>p)}}
 else o={...b,id:uid(),produtos:[],produto:''};
 o.rev=1;o.faltam=k?['litros gastos']:['produtos'];delete o.meteo;ativar(ids);
 $('#dlg').close();await putTodos([['tratamentos',carimbar(o,{antes:k==='p'?x0:null})]]);
 toast('Tratamento começado às '+hora+(ids.length?'':' · parcela por confirmar'),'Anular',()=>putTodos([k==='p'?['tratamentos',x0]:['tratamentos',o,true]]))}
const limpo=x=>{const o={...x};for(const k of['curso','lote','desde','acum','pausa'])delete o[k];return o};
function fechado(g,h,pessoas){const P=[];for(const x0 of g.L){const x=limpo(x0);x.faltam=(x.faltam||[]).filter(f=>f!=='duração');if(!x.faltam.length){delete x.faltam;delete x.rev}
  if(g.mid==='regas'){x.horas=h;P.push(['regas',regaDe(x)])}else{x.pessoas=pessoas??x.pessoas??null;x.horas=Math.round(h*(num(x.pessoas)||1)*100)/100;P.push(['trabalhos',x])}}return P}
const hDe=ms=>Math.max(.01,Math.round(ms/36e3)/100);
async function acabar(g,ate,pessoas,cont){
 const ms=feitoMs(g,ate);
 if(g.mid==='tratamentos'){const x0=g.L[0],fim=ds(new Date(g.pausa||ate)),o={...limpo(x0),horas:hDe(ms),horaFim:hm(g.pausa||ate)};
  // o intervalo de segurança conta-se do último dia em que se aplicou
  if(fim>o.data){o.comecou=o.data;o.data=fim}
  await putTodos([['tratamentos',carimbar(o,{antes:x0})]]);
  toast('Tratamento: '+tempo(ms)+'. Confirme os litros, as doses e as parcelas'+(o.comecou?'. A data passou para o último dia, de onde se conta o intervalo de segurança':''));
  setTimeout(()=>openTrat(S.tratamentos.get(o.id)),40);return}
 const P=fechado(g,hDe(ms),pessoas);let m=null;
 if(num(cont)!=null&&g.L[0].maquina){m={id:uid(),data:ds(new Date(g.pausa||ate)),tipo:'Leitura do contador',maquina:g.L[0].maquina,horas:num(cont)};P.push(['maquinas',m])}
 await putTodos(P);if(m)await atualizaMaquina(m);
 toast(`${nome(g)}: ${tempo(ms)}`,'Corrigir',()=>openAcabar(g,ate,m))}
// pausa: pára o relógio. Continuar noutro dia fecha o registo desse dia e abre outro com a data de hoje (um tratamento continua o mesmo)
async function pausar(g){
 const t=Date.now();
 if(!g.pausa){await putTodos(g.L.map(x=>{const o={...x,acum:feitoMs(g,t),pausa:t};delete o.desde;return[g.mid,o]}));toast(nome(g)+' em pausa, com '+tempo(feitoMs(g,t))+' feitos');return}
 if(g.mid==='tratamentos'||ds(new Date(g.pausa))===today()){await putTodos(g.L.map(x=>{const o={...x,desde:t};delete o.pausa;return[g.mid,o]}));toast(nome(g)+': a contar outra vez');return}
 const lote=uid(),b={data:today(),hora:hm(t),horas:null,curso:t,lote,rev:1,faltam:['duração']};
 const N=g.L.map(x=>{const o={...limpo(x),...b,id:uid()};for(const k of['alertas','mm','m3','m3Tot','totId','deb','der','custo','fotos','notas','porLer','frase'])delete o[k];return[g.mid,o]});
 await putTodos([...fechado(g,hDe(g.acum)),...N]);toast(`${nome(g)}: ${tempo(g.acum)} ficaram no dia ${ds(new Date(g.pausa)).slice(5).split('-').reverse().join('/')}. Hoje conta à parte`)}
function openAcabar(g,ate=null,m0=null){
 const loc=t=>ds(new Date(t))+'T'+hm(t),trab=g.mid==='trabalhos',maq=trab&&g.L[0].maquina;
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Terminar</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note" style="margin:0 0 10px"><b>${esc(nome(g))}</b> · ${esc(onde(g))} · começou às ${hm(g.ini)} de ${ds(new Date(g.ini)).split('-').reverse().join('/')}${g.pausa?`. Em pausa desde as ${hm(g.pausa)}: contam ${tempo(g.acum)}`:(g.acum?`. Já tinha ${tempo(g.acum)} antes da pausa; recomeçou às ${hm(g.desde)}`:'')+(ate||Date.now()-troco(g)<=LONGO[g.mid]*36e5?'':'. Já passou muito tempo: a que horas acabou?')}</p>
 <div class="fg">${g.pausa?'':`<label>Acabou<input type="datetime-local" name="fim" value="${loc(ate??Date.now())}" min="${loc(g.desde)}" required></label>`}${trab?`<label>N.º de pessoas<input type="number" name="pessoas" min="1" step="1" inputmode="numeric" value="${g.L[0].pessoas??''}"></label>`:''}${maq?`<label>Contador de ${esc(maq)} (h)<input name="cont" inputmode="decimal" autocomplete="off" placeholder="se o viu" value="${m0?String(m0.horas).replace('.',','):''}"></label>`:''}</div>
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs">Guardar</button></div>`;
 const F=$('#frm'),fim=()=>{$('#dlg').close();render()};$('#fx').onclick=fim;$('#fc').onclick=fim;
 F.onsubmit=async e=>{e.preventDefault();if(!F.reportValidity())return;const t=g.pausa?g.pausa:new Date(F.elements.fim.value).getTime(),n=num(F.elements.pessoas?.value),c=F.elements.cont?.value;$('#dlg').close();
  if(m0&&S.maquinas.has(m0.id))await putTodos([['maquinas',m0,true]]);   // corrigir não deixa duas leituras
  await acabar(g,g.pausa?t:Math.max(g.desde,t),n,c)};
 $('#dlg').showModal()}
document.addEventListener('click',e=>{const c=e.target.closest?.('[data-comecar]');if(c){if($('#dlg').open)$('#dlg').close();setTimeout(()=>openComecar(c.dataset.comecar),40);return}
 const f=e.target.closest?.('[data-fimc],[data-pausa]');if(!f)return;const g=emCurso().find(g=>g.k===(f.dataset.fimc||f.dataset.pausa));if(!g)return;
 if(f.dataset.pausa){f.disabled=true;pausar(g);return}
 if(!g.pausa&&Date.now()-g.desde>LONGO[g.mid]*36e5||g.L[0].maquina&&g.mid==='trabalhos')openAcabar(g);else{f.disabled=true;acabar(g,Date.now())}});
