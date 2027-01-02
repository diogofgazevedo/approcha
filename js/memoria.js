// O que fica só neste aparelho: as parcelas em que se está a trabalhar hoje e as fichas deixadas a meio.
import {esc,today,uid} from './util.js';
import {S} from './dados.js';
const le=(k,v)=>{try{return JSON.parse(localStorage.getItem(k))??v}catch(e){return v}},poe=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
// ---- parcela ativa: as do último registo de hoje; amanhã começa vazio ----
export const ativas=()=>{const a=le('ar_parc',null);return a?.d===today()&&Array.isArray(a.ids)?a.ids.filter(id=>S.parcelas.has(id)):[]};
// mao: escolhida por vontade própria (aí «nenhuma» também vale)
export const ativar=(ids,mao)=>{ids=(ids||[]).filter(Boolean);if(!ids.length&&!mao)return;const a=le('ar_parc',null),h=a?.d===today()&&String(a.ids)===String(ids)&&a.h||new Date().toTimeString().slice(0,5);poe('ar_parc',{d:today(),ids,h})};
export const ativaDesde=()=>{const a=le('ar_parc',null);return a?.d===today()&&a.h||''};
export const nomesDe=ids=>ids.length>1&&ids.length>=S.parcelas.size?'todas as parcelas':ids.map(i=>S.parcelas.get(i)?.nome||'parcela removida').join(', ');
export const notaAtivas=()=>`<p class="note ativasN" aria-live="polite"><span>A trabalhar em <b>${esc(nomesDe(ativas()))}</b></span> <button type="button" class="btn sm" data-mudarp>Mudar</button></p>`;
// no topo da ficha, à vista enquanto se preenche
export const ativasNoTopo=()=>{const F=document.querySelector('#frm'),n=F?.querySelector('.ativasN');if(n)F.firstElementChild.after(n)};
// ---- rascunhos: o que se escreveu e ainda não se guardou. Saem ao guardar ou ao fechar por vontade própria ----
const CH='ar_rasc';let A=null,prox=null,tm=null;
export const rascunhos=()=>le(CH,[]).filter(r=>r&&r.k&&r.mid&&r.k!==A?.k);
export const tirar=k=>poe(CH,le(CH,[]).filter(r=>r.k!==k));
export const limpar=()=>{A=null;clearTimeout(tm);try{for(const k of[CH,'ar_parc'])localStorage.removeItem(k)}catch(e){}};
// cada ficha diz como se lê (`ler`) ao abrir; `prox` é o rascunho que se está a retomar
export const acompanhar=(mid,id,t,ler)=>{clearTimeout(tm);A={k:prox||uid(),mid,id:id||'',t,ler,ret:!!prox};prox=null};
export const retomado=()=>!!A?.ret;
export const retomar=k=>{prox=k};
const escrever=()=>{clearTimeout(tm);tm=null;if(!A)return;let d;try{d=A.ler()}catch(e){return}if(d==null)return;
 poe(CH,[...le(CH,[]).filter(r=>r.k!==A.k),{k:A.k,mid:A.mid,id:A.id,t:A.t,em:Date.now(),d}].slice(-5))};
export const mexeu=()=>{if(A){clearTimeout(tm);tm=setTimeout(escrever,400)}};
export const jaEscrever=()=>{if(tm)escrever()};
export const largar=()=>{clearTimeout(tm);tm=null;if(A)tirar(A.k);A=null};
