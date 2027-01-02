import {all,S} from './dados.js';
import {MOD,esc,fn,fdate,today} from './util.js';
import {aReal} from './parcelas.js';
import {anoColhido} from './balancos.js';
import {alertas,contaTags} from './conformidade.js';
import {isDe,isFalta,isNomes} from './tratamentos.js';

const tipos={tratamentos:'Tratamento',trabalhos:'Trabalho',registos:'Observação',regas:'Rega',fertirrega:'Fertirrega',adubacoes:'Adubação',calibres:'Calibre',producoes:'Colheita',despesas:'Despesa',ocorrencias:'Ocorrência',maquinas:'Máquina'};
const parcs=x=>x.parcelas?.length&&Array.isArray(x.parcelas)?x.parcelas:x.parcela?[x.parcela]:[];
const nomes=x=>parcs(x).length>1&&parcs(x).length>=S.parcelas.size?'Todo o pomar':parcs(x).map(k=>S.parcelas.get(k)?.nome||'Parcela removida').join(' · ')||(x.valor!==undefined?'Toda a exploração':x.maquina&&x.litros!==undefined?x.maquina:'');
const numero=(n,u)=>n!=null&&n!==''?fn(+n,2).replace(/,00$/,'')+' '+u:'';
const isNota=x=>{const r=isDe(x),on=r.fim&&r.fim>=today();const s=r.falta.filter(l=>l.sazonal);return [s.length?isFalta(s)+': '+isNomes(s):r.falta.length?isFalta(r.falta):'',on?'Não colher até '+fdate(r.fim):''].filter(Boolean).join(' · ')};
function detalhe(k,x){
 const medidas={ocorrencias:[x.tipo,numero(x.estragos,'% de estragos'),x.fotos?.length?x.fotos.length+(x.fotos.length>1?' fotografias':' fotografia'):''],maquinas:[x.tipo,x.maquina,numero(x.horas,'h no contador'),numero(x.litros,'L'),numero(x.custo,'€')],regas:[numero(x.horas,'h'),numero(x.mm,'mm'),numero(x.m3,'m³')],producoes:[numero(x.palotes,'palotes'),numero(x.kg,'kg')||'quilos por confirmar'],despesas:[x.tipo,numero(x.valor,'€')||'valor por confirmar',x.fornecedor],
  tratamentos:[x.produtos?.length?x.produtos.length+' prod.':x.produto,numero(x.caldaTotal,'L'),x.alvo,k==='tratamentos'&&x.estado!=='Planeado'?isNota(x):''],
  adubacoes:[x.adubo,numero(x.qtd,x.un||'')],registos:[x.alvo==='—'?'':x.alvo,x.sintomas,x.armadilha!=null&&x.armadilha!==''?numero(x.armadilha,+x.armadilha===1?'captura':'capturas').replace(/,\d+/,''):'',x.fotos?.length?x.fotos.length+(x.fotos.length>1?' fotografias':' fotografia'):''],trabalhos:[x.tipo,x.quem,numero(x.horas,'h')],calibres:[x.diam],fertirrega:[x.adubo]};
 return [...medidas[k]||[],x.notas].filter(Boolean).join(' · ');
}
function operacoes(){
 return Object.keys(tipos).flatMap(k=>all(k).map(x=>({k,x}))).sort((a,b)=>
  [b.x.data||'',b.x.hora||''].join(' ').localeCompare([a.x.data||'',a.x.hora||''].join(' ')));
}
function linha({k,x},curta=false){
 const nota=detalhe(k,x),al=contaTags(alertas(k,x));
 return `<button class="diLinha" data-ficha="${k}" data-chave="${esc(x.id)}">
 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${MOD[k].ic}"/></svg>
 <span><b>${tipos[k]}</b>${x.estado==='Planeado'?' <em>Planeado</em>':x.curso?' <em>A decorrer</em>':''} ${esc(nomes(x))}
 ${nota?'<small>'+esc(nota)+'</small>':''}${al?'<small>'+al+'</small>':''}</span>
 <time>${esc(curta&&x.data?fdate(x.data):x.hora||'')}</time><span aria-hidden="true">›</span></button>`;
}
const dia=t=>{const d=new Date(t);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`},apontadas=()=>operacoes().filter(({x})=>x._upd&&!x.hist&&dia(x._upd)===today());
export const contaHoje=()=>({apontadas:apontadas().length,feitas:operacoes().filter(({x})=>x.data===today()&&x.estado!=='Planeado'&&!x.curso).length});
export const feitasHoje=()=>operacoes().filter(({x})=>x.data===today()&&x.estado!=='Planeado'&&!x.curso).map(z=>linha(z)).join('');
export function hoje(){
 // o que se apontou hoje, seja de que dia for: serve para rever à noite e corrigir o que ficou mal
 const H=apontadas().sort((a,b)=>b.x._upd-a.x._upd);
 if(H.length)return `<section class="card diRec" id="diHoje"><div class="diHead"><h2>Apontou hoje (${H.length})</h2><a href="#caderno">Ver caderno ↗</a></div><p class="note">Confirme antes de fechar o dia. Toque para corrigir.</p>${H.slice(0,12).map(z=>linha(z,true)).join('')}${H.length>12?`<p class="note">E mais ${H.length-12} no caderno.</p>`:''}</section>`;
 return '';
}
export function recentes(){
 const itens=operacoes().filter(({x})=>x.estado!=='Planeado'&&x.data&&x.data<=today()).slice(0,4);
 return itens.length?`<section class="card diRec"><div class="diHead"><h2>Últimos registos</h2><a href="#caderno">Ver caderno ↗</a></div>${itens.map(z=>linha(z,true)).join('')}</section>`:'';
}
const filtros={parcela:'',tipo:'',mes:'',limite:40};
const op=(id,t,val)=>`<option value="${esc(id)}" ${val===id?'selected':''}>${esc(t)}</option>`;
export function caderno(){
 return `<div class="top"><div><h1>Caderno de campo</h1><p>Todas as operações por dia e por pomar</p></div><button class="btn p" data-voz>Ditar ou escrever</button></div>
 <section class="card"><div class="diFiltros">
 <select aria-label="Pomar" data-filtro="parcela"><option value="">Pomar: todos</option>${all('parcelas').map(p=>op(p.id,p.nome,filtros.parcela)).join('')}</select>
 <select aria-label="Operação" data-filtro="tipo"><option value="">Tipo: todos</option>${Object.entries(tipos).map(([k,t])=>op(k,t,filtros.tipo)).join('')}</select>
 <select aria-label="Mês" data-filtro="mes"><option value="">Mês: todos</option>${[...new Set(operacoes().map(({x})=>(x.data||'').slice(0,7)).filter(Boolean))].map(k=>op(k,new Date(k+'-15T12:00').toLocaleDateString('pt-PT',{month:'short',year:'numeric'}).replace('.','').replace(' de ',' '),filtros.mes)).join('')}</select>
 <button class="btn" id="diLimpar">Limpar</button></div><div id="diLista"></div></section>`;
}
export function ligarCaderno(m,abrir){
 m.onclick=e=>{
  const b=e.target.closest('[data-ficha]');
  if(b){const k=b.dataset.ficha,x=S[k]?.get(b.dataset.chave);if(x)abrir(k,x)}
 };
 const lista=m.querySelector('#diLista');if(!lista)return;
 const itens=operacoes(),campos=[...m.querySelectorAll('[data-filtro]')];
 function mostrar(){
  const {tipo,parcela,mes,limite}=filtros;
  const r=itens.filter(({k,x})=>(!tipo||tipo===k)&&(!parcela||parcs(x).includes(parcela))&&(!mes||x.data?.startsWith(mes)));
  let dia,html='';
  for(const z of r.slice(0,limite)){
   const d=z.x.data||'';
   if(d!==dia){dia=d;html+='<h3 class="diDia">'+(d?esc(fdate(d)):'Sem data')+'</h3>'}
   html+=linha(z);
  }
  lista.innerHTML=(html||'<p>Sem registos para esta seleção.</p>')+(r.length>limite?'<button class="btn" id="diMais">Ver mais registos</button>':'');
  const mais=lista.querySelector('#diMais');if(mais)mais.onclick=()=>{filtros.limite+=40;mostrar()};
 }
 const atualizar=()=>{for(const c of campos)filtros[c.dataset.filtro]=c.value;filtros.limite=40;mostrar()};
 for(const c of campos)c.onchange=atualizar;
 m.querySelector('#diLimpar').onclick=()=>{for(const c of campos)c.value='';atualizar()};
 mostrar();
}
export function pomares(){
 const ops=operacoes().filter(({x})=>x.estado!=='Planeado'&&x.data&&x.data<=today());
 const ano=today().slice(0,4);
 return '<div class="diPomares">'+all('parcelas').map(p=>{
  const hist=ops.filter(z=>parcs(z.x).includes(p.id));
  const prod=hist.filter(z=>z.k==='producoes'&&anoColhido(z.x)===ano),com=prod.filter(z=>z.x.kg!=null&&z.x.kg!=='');
  const kg=com.reduce((s,z)=>s+(+z.x.kg||0),0);
  return `<article class="card diPomar"><div class="diHead"><h2>${esc(p.nome)}</h2><button class="btn sm" data-ficha="parcelas" data-chave="${esc(p.id)}">Ficha</button></div>
  <p>${esc([p.variedade,numero(aReal(p),'ha'),p.arvores?p.arvores+' árvores':''].filter(Boolean).join(' · '))}</p>
  <small>Última operação</small><strong>${hist.length?tipos[hist[0].k]+' · '+esc(fdate(hist[0].x.data)):'Sem registos'}</strong>
  <small>Colheita de ${ano}</small><strong>${!prod.length?'Sem registos':!com.length?'Quilos por confirmar':fn(kg,0)+' kg'+(com.length<prod.length?' · parcial':'')}</strong>
  <a href="#caderno" data-historia="${esc(p.id)}">Ver caderno deste pomar →</a></article>`;
 }).join('')+'</div>';
}
export function selecionarPomar(id){Object.assign(filtros,{parcela:id,tipo:'',mes:'',limite:40})}
