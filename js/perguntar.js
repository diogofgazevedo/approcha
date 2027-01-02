// Ecrã «Perguntar»: pergunta escrita ou ditada, resposta e os registos de onde saiu. Só lê: não há aqui nada que grave.
// A IA (worker/ia.mjs, agro.perguntar) devolve um plano; perguntas.js faz as contas. Sem autorização dada aqui, não sai nada do telemóvel.
import {$,det,esc} from './util.js';
import {S} from './dados.js';
import {executar,iaLigada,TAREFAS} from './ia.js';
import {contexto,registo,responder,validar} from './perguntas.js';
import {ligarVoz,MIC,temVoz} from './frase.js';
import {abrirFicha} from './registos.js';
const T='agro.perguntar',EX=['Quando tratei pela última vez cada parcela?','Quanta água gastei este ano?','Quanto gastei em tratamentos nesta campanha?','O que fiz na semana passada?'];
// as respostas desta vez que a app está aberta: abre-se um registo e volta-se sem as perder. Não se guardam no aparelho.
let H=[],N=0;
const ERRO={desligada:'Sem rede não dá para perguntar. Os registos estão no Caderno.',rede:'Sem ligação ao serviço de IA. Tente outra vez daqui a pouco.',sem_sessao:'Entre na sua conta para poder perguntar.',sem_permissao:'A sua conta ainda não está autorizada a usar a IA. Falta criar essa autorização na Cloudflare.',configuracao:'O serviço de IA ainda não está ligado.',quota:'Chegou ao limite gratuito de hoje. Amanhã já pode perguntar outra vez.',tamanho:'A pergunta é comprida demais. Tente numa frase.',modelo:'A IA não respondeu. Tente outra vez.'};
function cartao(h){
 if(h.espera)return`<article class="card pgR" aria-busy="true"><h3>${esc(h.q)}</h3><p class="note">A procurar nos seus registos…</p></article>`;
 if(h.erro)return`<article class="card pgR"><h3>${esc(h.q)}</h3><p>${esc(h.erro)}</p><button type="button" class="btn sm" data-outra="${h.n}">Tentar outra vez</button></article>`;
 const r=h.r,F=r.fontes.map(f=>({f,o:registo(f)})).filter(z=>z.o);
 return`<article class="card pgR"><h3>${esc(h.q)}</h3><p class="pgT">${esc(r.texto)}</p>${r.linhas.length?`<ul>${r.linhas.map(l=>`<li>${esc(l)}</li>`).join('')}</ul>`:''}
 ${r.avisos.map(a=>`<p class="note">⚠ ${esc(a)}</p>`).join('')}
 ${r.percebi?`<p class="note">Percebi: ${esc(r.percebi)}.</p>`:''}
 ${F.length?det('pg'+h.n,F.length===1?'Ver o registo de onde saiu':`Ver os ${F.length} registos de onde saiu`,`<div class="steps">${F.slice(0,30).map(z=>`<button type="button" class="diN pgF" data-fonte="${esc(z.f)}">${esc(z.o.txt)}</button>`).join('')}${F.length>30?`<p class="note">Mostro 30 de ${F.length}.</p>`:''}</div>`):r.percebi&&r.linhas.length?'<p class="note">Contas feitas com os registos todos do período.</p>':''}</article>`}
const ver=()=>{const c=$('#pgL');if(c)c.innerHTML=H.map(cartao).join('')};
export function openPerguntar(){
 const ligada=iaLigada(T);
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Perguntar</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 ${ligada?`<textarea id="pgQ" rows="2" maxlength="300" aria-label="A sua pergunta" placeholder="Quando tratei a última vez?" style="width:100%"></textarea>
 <div class="row" style="gap:8px;margin:8px 0;align-items:center">${temVoz()?MIC:''}<button type="button" class="btn p" id="pgV" disabled>Perguntar</button><span id="fzvs" class="note" role="status" style="margin:0">${temVoz()?'':'Para ditar, use o microfone do teclado.'}</span></div>
 <div id="pgE" class="pgE"${H.length?' hidden':''}>${EX.map((e,i)=>`<button type="button" class="btn sm" data-ex="${i}">${esc(e)}</button>`).join('')}</div>
 <div id="pgL" aria-live="polite"></div>
 <p class="note">Cada pergunta é à parte. Não dá conselhos de produtos nem de doses, e não altera registos. <button type="button" class="btn sm" id="pgD">Desligar</button></p>`
 :`<p>Pergunte sobre os seus registos, por exemplo «Quando tratei a última vez?». A resposta sai das contas da app e mostra de onde veio.</p>
 <p class="note">Para perceber a pergunta, usa um serviço de IA da Cloudflare. <b>Enviam-se:</b> a pergunta, a data e os nomes das parcelas, dos produtos e dos tipos de trabalho e de despesa. <b>Não se enviam:</b> os registos, as quantidades e os valores.</p>
 <button type="button" class="btn p" id="pgOn">Ligar as perguntas</button>`}`;
 const F=$('#frm'),dlg=$('#dlg'),fim=new AbortController(),lig=v=>{try{localStorage.setItem(TAREFAS[T].chave,v)}catch{}};let parar=()=>{};
 F.onsubmit=e=>e.preventDefault();
 $('#fx').onclick=()=>{parar();dlg.close()};
 if(!ligada)$('#pgOn').onclick=()=>{lig('1');fim.abort();openPerguntar()};
 else{const q=$('#pgQ'),b=$('#pgV'),L=$('#pgL'),mexe=()=>{b.disabled=!q.value.trim()||H.some(h=>h.espera)};
  parar=ligarVoz(q,mexe,'faça a pergunta');q.oninput=()=>{parar();mexe()};
  const faz=async t=>{t=t.trim();if(!t||H.some(h=>h.espera))return;parar();const h={q:t,n:++N,espera:true};H=[h,...H].slice(0,10);q.value='';$('#pgE').hidden=true;mexe();ver();
   try{const r=await executar(T,{texto:t,contexto:contexto()});if(r.ok)h.r=responder(validar(r.texto,t));else h.erro=ERRO[r.codigo]||'A IA não respondeu. Tente outra vez.'}catch{h.erro='Não consegui fazer esta conta. Tente perguntar de outra maneira.'}
   h.espera=false;ver();if($('#pgV'))$('#pgV').disabled=!$('#pgQ').value.trim()};
  b.onclick=()=>faz(q.value);q.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();faz(q.value)}};
  F.querySelectorAll('[data-ex]').forEach(x=>x.onclick=()=>faz(EX[+x.dataset.ex]));
  L.onclick=e=>{const a=e.target.closest('[data-fonte]'),o=e.target.closest('[data-outra]');
   if(a){const r=registo(a.dataset.fonte);if(!r||!S[r.t].get(r.id))return;parar();dlg.close();setTimeout(()=>abrirFicha(r.t,r.id),60)}
   else if(o){const h=H.find(x=>x.n===+o.dataset.outra);H=H.filter(x=>x!==h);if(h)faz(h.q)}};
  $('#pgD').onclick=()=>{parar();lig('0');H=[];fim.abort();openPerguntar()};ver();
  document.addEventListener('visibilitychange',()=>{if(document.hidden)parar()},{signal:fim.signal});window.addEventListener('pagehide',()=>parar(),{signal:fim.signal})}
 dlg.addEventListener('close',()=>{if(!dlg.open||!$('#pgQ')){parar();fim.abort()}},{signal:fim.signal});
 if(!dlg.open)dlg.showModal();setTimeout(()=>$('#pgQ')?.focus(),60)}
