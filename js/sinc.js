// O que ficou por resolver entre aparelhos: registos que o servidor recusou e registos mudados em dois lados.
import {MOD,esc,fdate,fn} from './util.js';
import {DB,S,del,put,sincronizados} from './dados.js';
import {pname,render,toast} from './main.js';
import {alertas,carimbar} from './conformidade.js';
const campo=(mid,k)=>MOD[mid]?.f.find(f=>f[0]===k)?.[1].split(' (')[0]||({parcelas:'Parcelas',produtos:'Produtos',adubos:'Adubos',fotos:'Fotografias',caldaTotal:'Calda total',linhas:'Produtos da fatura',faltam:'Por completar',meteo:'Tempo'})[k]||k;
const mostra=(k,v)=>v==null||v===''?'vazio':k==='parcela'?pname(v):k==='parcelas'?v.map(pname).join(', ')||'nenhuma':Array.isArray(v)?v.map(x=>typeof x==='object'?[x.nome||x.ref,x.dose??x.q??'',x.un||x.u||''].filter(y=>y!=='').join(' '):x).join(', '):typeof v==='object'?Object.entries(v).map(([a,b])=>a+': '+(b??'—')).join(', '):typeof v==='number'?fn(v,2):/^\d{4}-\d\d-\d\d$/.test(v)?fdate(v):String(v);
const nome=(mid,x)=>(MOD[mid]?.sing||(mid.startsWith('foto:')?'fotografia':mid)).replace(/^./,c=>c.toUpperCase())+(x?.data?' · '+fdate(x.data):x?.nome?' · '+x.nome:'');
export const conflitos=()=>sincronizados().flatMap(c=>[...S[c].values()].filter(x=>x.conflito?.length).map(x=>[c,x]));
export function vSinc(){
 const E=DB?.recusados?.()||[],C=conflitos();if(!E.length&&!C.length)return '';
 return `<div class="card sec" id="sincC">${C.length?`<h2>Mudados em dois aparelhos</h2><p class="note">Nada se perdeu. Escolha o que vale em cada um.</p><div class="steps">${C.map(([c,x])=>x.conflito.map((f,i)=>`<div class="step sincS"><span><b>${esc(nome(c,x))}</b><br>${f.k==='_apagado'?'Foi apagado noutro aparelho depois de o mudar aqui.':`${esc(campo(c,f.k))}: está <b>${esc(mostra(f.k,f.aqui))}</b>; no outro aparelho <b>${esc(mostra(f.k,f.outro))}</b>.`}</span><span class="row" style="gap:6px"><button type="button" class="btn sm p" data-conf="${esc(c)}|${esc(x.id)}|${i}|aqui">${f.k==='_apagado'?'Manter':'Fica '+esc(mostra(f.k,f.aqui).slice(0,24))}</button><button type="button" class="btn sm" data-conf="${esc(c)}|${esc(x.id)}|${i}|outro">${f.k==='_apagado'?'Apagar':'Fica '+esc(mostra(f.k,f.outro).slice(0,24))}</button></span></div>`).join('')).join('')}</div>`:''}
 ${E.length?`<h2${C.length?' style="margin-top:18px"':''}>O servidor não aceitou</h2><p class="note">Estão guardados só neste aparelho. Não limpe os dados do navegador antes de os resolver.</p><div class="steps">${E.map(e=>`<div class="step sincS"><span><b>${esc(nome(e.c,e.dados))}</b>${e.dados===null?' · por apagar':''}<br><span class="note" style="margin:0">Motivo: ${esc(e.erro)}</span></span><span class="row" style="gap:6px"><button type="button" class="btn sm" data-copiaq="${esc(e.k)}">Copiar</button><button type="button" class="btn sm x" data-deitaq="${esc(e.k)}">Desistir</button></span></div>`).join('')}</div><div class="row" style="margin-top:10px"><button type="button" class="btn p" id="sincTenta">Tentar outra vez</button></div>`:''}</div>`}
document.addEventListener('click',async e=>{const b=e.target.closest?.('[data-conf],[data-copiaq],[data-deitaq],#sincTenta');if(!b)return;
 if(b.id==='sincTenta'){b.disabled=true;await DB?.enviar?.(true);render();if(!DB?.recusados?.().length)toast('Está tudo sincronizado');return}
 if(b.dataset.copiaq){const r=DB.recusados().find(x=>x.k===b.dataset.copiaq);try{await navigator.clipboard.writeText(JSON.stringify(r?.dados,null,1));toast('Copiado')}catch(x){toast('Não foi possível copiar')}return}
 if(b.dataset.deitaq){if(b.dataset.certo){await DB.desistir(b.dataset.deitaq);render()}else{b.dataset.certo=1;b.textContent='Perder este registo?'}return}
 const[c,id,i,qual]=b.dataset.conf.split('|'),x=S[c]?.get(id),f=x?.conflito?.[+i];if(!f){render();return}
 if(f.k==='_apagado'&&qual==='outro'){del(c,id);return}
 const y={...x,conflito:x.conflito.filter((_,j)=>j!==+i)};if(!y.conflito.length)delete y.conflito;
 if(f.k!=='_apagado'&&qual==='outro'){if(f.outro==null)delete y[f.k];else y[f.k]=f.outro}
 await put(c,c==='tratamentos'?carimbar(y):y);toast('Escolhido. Registo guardado');render()});
