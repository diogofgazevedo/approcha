// Catálogo de fertilizantes na base de dados: coleção `catfert` (uma fonte documental por documento,
// separada dos produtos de «Adubos e adjuvantes», que nunca são criados nem alterados daqui).
// A importação mostra primeiro o plano, é idempotente, guarda a versão anterior e pode ser desfeita.
// Sem ligação à base de dados, as sugestões usam o ficheiro dados/catalogo_fertilizantes.json.
import {$,esc,today} from './util.js';
import {DB} from './dados.js';
import {toast} from './main.js';
import {preparar,planear,aplicar,reverterDocs,ultimoLote,aplicarAcao,enriquecer,equivalentes,fichaParaFonte,alvoDeFicha,estadoValidacao,teoresAtivos,valoresNutriente,NUT_FICHA,NUTRIENTES,normalizar} from './catalogo.js';
import {all} from './dados.js';

const FICHEIRO='dados/catalogo_fertilizantes.json';
const docs=new Map();let sub=null,pronto=null,estatico=null;

function ligar(){
 if(pronto)return pronto;
 pronto=new Promise(res=>{
  if(!DB){res();return}
  const t=setTimeout(res,6000);
  try{sub=DB.collection('catfert').onSnapshot(s=>{docs.clear();s.docs.forEach(d=>docs.set(d.id,d.data()));clearTimeout(t);res()},()=>{clearTimeout(t);res()})}catch(e){clearTimeout(t);res()}
 });
 return pronto;
}
async function doFicheiro(){
 if(!estatico){const r=await fetch(FICHEIRO);if(!r.ok)throw Error('catálogo indisponível');estatico=await r.json()}
 return estatico;
}
// Fontes para sugerir: as da base de dados, ou o ficheiro enquanto ainda não foram importadas.
// Com `rejeitadas` incluem-se as fontes que o utilizador rejeitou (só a gestão as mostra).
export async function fontesCatalogo({rejeitadas=false}={}){
 await ligar();
 try{
  if(!docs.size)return preparar(await doFicheiro());
  return [...docs.values()].flatMap(d=>{try{return preparar({fontes:[d]})}catch(e){return []}}).filter(f=>rejeitadas||f.revisao!=='rejeitada');
 }catch(e){return []}
}
export const catalogoImportado=()=>docs.size>0;
export const gravarFonte=async d=>{await escrever([d]);return d};
// Rótulo confirmado → catálogo (sem fotografias). Devolve {doc,...contagens}; só escreve se `gravar`.
export async function enriquecerCatalogo(dados,{gravar=true}={}){
 await ligar();
 const r=enriquecer(docs,dados);
 if(gravar&&r.alterado)await escrever([r.doc]);
 return r;
}
const escrever=async l=>{
 if(!DB?.importar)throw Error('Entre com a sua conta para gravar');
 await DB.importar(l.map(d=>({colecao:'catfert',id:d.id,dados:d})));for(const d of l)docs.set(d.id,d);
};
const apagar=async id=>{await DB.collection('catfert').doc(id).delete();docs.delete(id)};

export async function openCatFert(){
 const frm=$('#frm'),dlg=$('#dlg');
 await ligar();
 let fonte;try{fonte=await doFicheiro()}catch(e){toast('Não consegui ler o catálogo');return}
 const pintar=(msg='')=>{
  const p=planear(fonte.fontes,docs,{lote:'simulacao',quando:today()}),ult=ultimoLote([...docs.values()]);
  const linha=(r,n,d)=>`<tr><td>${r}</td><td class="n"><b>${n}</b></td><td class="note">${d}</td></tr>`;
  const podeGravar=!!DB?.importar,fazer=p.novos.length+p.atualizar.length;
  frm.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Catálogo de fertilizantes</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
  <p class="note">${esc(fonte.nota||'')} São <b>fontes documentais</b> (fichas técnicas de COMPO EXPERT, TIMAC AGRO, Fertinagro e Asfertglobal), não produtos: ficam separadas de «Adubos e adjuvantes», que não se alteram. Os teores ficam como observações por rever, com a linha e o texto da fonte. O mercado (ES/PT) é o da edição consultada: não indica que o produto se venda em Portugal.</p>
  <table class="tb"><tbody>${linha('Novas',p.novos.length,'a criar')}${linha('Já na base (ignoradas)',p.iguais.length,'mesmo conteúdo')}${linha('A atualizar',p.atualizar.length,'conteúdo diferente: a versão anterior fica guardada')}${linha('Preservadas',p.preservados.length,'validadas por si')}${linha('Repetidas',p.repetidos.length,'mesma ligação (URL) com outro identificador')}${linha('Inválidas',p.invalidos.length,'faltam dados obrigatórios')}${linha('Pendentes de revisão',p.pendentes,'incluindo as já na base')}</tbody></table>
  ${msg?`<p class="note" role="status">${esc(msg)}</p>`:''}${podeGravar?'':'<p class="note">Só se importa no site, depois de entrar na conta. Até lá as sugestões usam o ficheiro do catálogo.</p>'}
  <div class="row qbt"><button type="button" class="btn" id="fc">Fechar</button>${ult?'<button type="button" class="btn" id="ccDes">Desfazer o último lote</button>':''}<button type="button" class="btn p" id="ccImp" ${podeGravar&&fazer?'':'disabled'}>Importar ${fazer||''}</button></div>`;
  $('#fx').onclick=$('#fc').onclick=()=>dlg.close();
  $('#ccImp').onclick=async()=>{
   const q=planear(fonte.fontes,docs,{lote:'cf-'+Date.now().toString(36),quando:new Date().toISOString()});
   $('#ccImp').disabled=true;
   try{const n=await aplicar(q,{escrever,apagar});pintar(n+' fontes gravadas.')}
   catch(e){pintar('Não foi possível importar ('+(e?.message||'erro')+'): o que já tinha sido gravado foi desfeito.')}
  };
  $('#ccDes')&&($('#ccDes').onclick=async()=>{
   const lote=ultimoLote([...docs.values()]),d=[...docs.values()].filter(x=>x.lote===lote);
   try{const r=await reverterDocs(d,{escrever,apagar});pintar(`Lote desfeito: ${r.apagados} removidas, ${r.repostos} repostas à versão anterior.`)}
   catch(e){pintar('Não foi possível desfazer: '+(e?.message||'erro'))}
  });
 };
 pintar();dlg.showModal();
}

// ---------------------------------------------------------------------------
// Gestão do catálogo: pesquisa, filtros, validar/corrigir/rejeitar com histórico, e equivalentes.
// ---------------------------------------------------------------------------
const COMP=['N','P2O5','K2O','CaO','MgO','SO3','B','Cu','Fe','Mn','Mo','Zn'];
const ROT_VAL={pendente:'por rever','em revisão':'em revisão',validada:'validada',rejeitada:'rejeitada'};
const COR_VAL={pendente:'rt-duv','em revisão':'rt-duv',validada:'rt-ok',rejeitada:'rt-con'};
const COR_TEOR={validado:'rt-ok',corrigido:'rt-ok',rejeitado:'rt-con'};
const pt=v=>v==null?'—':String(v).replace('.',',');
const num2=v=>{const n=parseFloat(String(v).replace(',','.'));return Number.isFinite(n)?n:null};

export async function openGestao(){
 const frm=$('#frm'),dlg=$('#dlg');
 await ligar();
 const gravavel=catalogoImportado()&&!!DB?.importar;
 let lista=await fontesCatalogo({rejeitadas:true});
 const F={q:'',marca:'',mercado:'',val:'',nut:'',min:'',max:'',rever:false,n:25},aberta={id:null,eq:false};
 let eq={res:null,alvo:{},proprio:''};
 const marcas=()=>[...new Set(lista.map(f=>f.marca))].sort((a,b)=>a.localeCompare(b,'pt'));
 const filtrar=()=>{
  const q=normalizar(F.q),min=num2(F.min),max=num2(F.max);
  return lista.filter(f=>{
   if(F.marca&&f.marca!==F.marca||F.mercado&&f.mercado!==F.mercado||F.val&&estadoValidacao(f)!==F.val)return false;
   if(F.rever&&!(f.rever||[]).length)return false;
   if(q&&!normalizar([f.referencia,f.marca,f.tipo,f.via_indicada,...teoresAtivos(f).map(t=>t.indicacao)].join(' ')).includes(q))return false;
   if(F.nut){const v=valoresNutriente(f,F.nut).valores;if(!v.length)return false;
    if(min!=null&&!v.some(x=>x>=min)||max!=null&&!v.some(x=>x<=max))return false}
   return true;
  });
 };
 const selNut=(id,v)=>`<select id="${id}"><option value="">Nutriente</option>${COMP.map(n=>`<option ${n===v?'selected':''}>${n}</option>`).join('')}</select>`;
 const guardar=async(id,acao)=>{
  if(!gravavel){toast('Importe primeiro o catálogo (e entre na conta) para o poder editar');return}
  const i=lista.findIndex(f=>f.id===id),orig=docs.get(id);if(!orig)return;
  try{const novo=aplicarAcao(orig,acao);await escrever([novo]);lista[i]=preparar({fontes:[novo]})[0]}
  catch(e){toast('Não foi possível: '+(e?.message||'erro'))}
  pintar();
 };
 const detalhe=f=>{
  const d=docs.get(f.id)||f,ro=!gravavel?' disabled':'';
  const teores=(f.teores||[]).map((t,i)=>{const e=t.estado||'';return `<tr class="${e==='rejeitado'?'rt-riscado':''}"><td>${esc(t.nutriente)}</td>
   <td><input data-tv="${i}" value="${esc(pt(t.percentagem))}" inputmode="decimal" size="6"${ro}>${t.percentagemOriginal!==undefined?`<span class="note"> era ${pt(t.percentagemOriginal)}</span>`:''}</td>
   <td>${e?`<span class="rt-b ${COR_TEOR[e]||'rt-duv'}">${e}</span>`:'<span class="note">por rever</span>'}</td>
   <td class="note">${esc(t.localizacao||'')} ${esc(t.indicacao||'')}</td>
   <td class="rt-acoes"><button type="button" class="btn sm" data-ta="validar:${i}"${ro} title="Validar este teor">✓</button><button type="button" class="btn sm" data-ta="corrigir:${i}"${ro} title="Guardar o valor corrigido">✎</button><button type="button" class="btn sm" data-ta="rejeitar:${i}"${ro} title="Rejeitar este teor">✗</button></td></tr>`}).join('');
  const hist=(d.historico||[]).slice().reverse().map(h=>`<li>${esc(String(h.quando).slice(0,16).replace('T',' '))} · <b>${esc(h.acao)}</b> ${esc(h.campo)}${h.de!=null||h.para!=null?` (${esc(pt(h.de))} → ${esc(pt(h.para))})`:''}${h.nota?' · '+esc(h.nota):''}</li>`).join('');
  return `<div class="rt-det"><div class="row" style="gap:8px;flex-wrap:wrap">
   <label>Nome<input data-fc="referencia" value="${esc(f.referencia)}"${ro}></label><label>Fabricante<input data-fc="marca" value="${esc(f.marca)}"${ro}></label>
   <label>Mercado<select data-fc="mercado"${ro}>${['PT','ES'].map(m=>`<option ${m===f.mercado?'selected':''}>${m}</option>`).join('')}</select></label></div>
   <p class="note">${f.url?`<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">Ficha técnica ↗</a> · `:'Fonte criada a partir de um rótulo fotografado · '}consultada em ${esc(f.consulta||'?')} · ${esc(f.estado||'')}${f.via_indicada?' · via: '+esc(f.via_indicada):''}. O mercado é o da edição consultada.</p>
   <div class="row" style="gap:6px;flex-wrap:wrap"><button type="button" class="btn sm" data-fa="corrigir"${ro}>Guardar correção do nome/fabricante/mercado</button><button type="button" class="btn sm" data-fa="validar"${ro}>Validar fonte</button><button type="button" class="btn sm" data-fa="rejeitar"${ro}>Rejeitar fonte</button>${f.revisao?`<button type="button" class="btn sm" data-fa="reabrir"${ro}>Voltar a por rever</button>`:''}<button type="button" class="btn sm" data-eqf="${esc(f.id)}">Equivalentes</button></div>
   <table class="tb rt-cmp"><thead><tr><th>Nutriente</th><th>%</th><th>Estado</th><th>Fonte</th><th></th></tr></thead><tbody>${teores||'<tr><td colspan="5" class="note">Sem teores.</td></tr>'}</tbody></table>
   <details><summary>Histórico (${(d.historico||[]).length})</summary><ul class="note">${hist||'<li>Sem alterações.</li>'}</ul></details></div>`;
 };
 const painelEq=()=>{
  const proprios=all('insumos').filter(i=>Object.keys(alvoDeFicha(i)).length);
  const r=eq.res;
  return `<div class="rt-det"><h3 class="rt-g">Equivalentes pela composição</h3>
   <p class="note">Compare uma composição (% em peso) com o catálogo e com os seus adubos. A semelhança vai de 0 a 100 % e a cobertura diz quantos nutrientes pedidos a fonte tem; um nutriente em falta não é zero. A base (m/m ou m/v) não vem indicada no catálogo.</p>
   <div class="row" style="gap:6px;flex-wrap:wrap">${COMP.map(n=>`<label class="rt-eqn">${n}<input data-ea="${n}" size="4" inputmode="decimal" value="${esc(eq.alvo[n]!=null?pt(eq.alvo[n]):'')}"></label>`).join('')}</div>
   <div class="row" style="gap:6px;flex-wrap:wrap"><label>Ou um dos seus adubos<select id="gEqP"><option value="">—</option>${proprios.map(i=>`<option value="${esc(i.id)}" ${i.id===eq.proprio?'selected':''}>${esc(i.nome)}</option>`).join('')}</select></label><button type="button" class="btn p sm" id="gEqGo">Procurar</button></div>
   ${r?(r.length?r.map(x=>`<div class="rt-eqr"><b>${esc(x.fonte.referencia)}</b> · ${esc(x.fonte.marca)} <span class="rt-b ${x.fonte.propria?'rt-ok':'rt-duv'}">${x.fonte.propria?'na sua base':'edição '+esc(x.fonte.mercado)}</span> <span class="rt-b ${x.similaridade>=.9?'rt-ok':'rt-duv'}">${Math.round(x.similaridade*100)} % semelhante</span> <span class="note">cobertura ${Math.round(x.cobertura*100)} %</span>
    <table class="tb rt-cmp"><tbody>${x.diferencas.map(d=>`<tr><td>${esc(d.nutriente)}</td><td>${pt(d.alvo)}</td><td>${d.estado==='ambiguo'?'vários valores: '+d.valores.map(pt).join(' / '):pt(d.fonte)}</td><td class="note">${{igual:'igual',maior:'+'+pt(d.delta),menor:pt(d.delta),so_alvo:'sem dado na fonte',so_fonte:'só na fonte',ambiguo:'por rever'}[d.estado]}</td></tr>`).join('')}</tbody></table>${x.aviso?`<p class="note">${esc(x.aviso)}</p>`:''}</div>`).join(''):'<p class="note">Sem equivalentes com estes nutrientes.</p>'):''}</div>`;
 };
 function pintar(){
  const L=filtrar(),vis=L.slice(0,F.n);
  const cont={};lista.forEach(f=>{const e=estadoValidacao(f);cont[e]=(cont[e]||0)+1});
  frm.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Gerir o catálogo de fertilizantes</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
  ${gravavel?'':`<p class="note rt-aviso">⚠ ${catalogoImportado()?'Sem sessão para gravar: só consulta.':'O catálogo ainda não foi importado para a base de dados: só consulta (Definições › Catálogo de fertilizantes › Importar).'}</p>`}
  <div class="row" style="gap:6px;flex-wrap:wrap"><input id="gQ" type="search" placeholder="Pesquisar nome, fabricante ou texto da fonte" value="${esc(F.q)}" style="flex:1 1 220px">
   <select id="gMarca"><option value="">Todos os fabricantes</option>${marcas().map(m=>`<option ${m===F.marca?'selected':''}>${esc(m)}</option>`).join('')}</select>
   <select id="gMerc"><option value="">ES e PT</option>${['PT','ES'].map(m=>`<option ${m===F.mercado?'selected':''}>${m}</option>`).join('')}</select>
   <select id="gVal"><option value="">Qualquer validação</option>${Object.entries(ROT_VAL).map(([k,v])=>`<option value="${k}" ${k===F.val?'selected':''}>${v}${cont[k]?' ('+cont[k]+')':''}</option>`).join('')}</select>
   ${selNut('gNut',F.nut)}<input id="gMin" size="4" placeholder="mín. %" inputmode="decimal" value="${esc(F.min)}"><input id="gMax" size="4" placeholder="máx. %" inputmode="decimal" value="${esc(F.max)}">
   <label><input type="checkbox" id="gRev" ${F.rever?'checked':''}> com valores a rever</label></div>
  <p class="note" id="gCont">${L.length} de ${lista.length} fontes${L.length>vis.length?' · a mostrar '+vis.length:''}. <button type="button" class="btn sm" id="gEq">Equivalentes pela composição</button></p>
  ${aberta.eq?painelEq():''}
  ${vis.map(f=>{const e=estadoValidacao(f);return `<div class="rt-fonte ${aberta.id===f.id?'aberta':''}"><button type="button" class="rt-linha" data-ab="${esc(f.id)}"><b>${esc(f.referencia)}</b> · ${esc(f.marca)} <span class="rt-b ${f.mercado==='PT'?'rt-ok':'rt-duv'}">${f.mercado}</span> <span class="rt-b ${COR_VAL[e]}">${ROT_VAL[e]}</span>${(f.rever||[]).length?' <span class="rt-b rt-duv">rever '+f.rever.join(', ')+'</span>':''}<span class="note"> ${esc(resumo(f))}</span></button>${aberta.id===f.id?detalhe(f):''}</div>`}).join('')}
  ${L.length>vis.length?'<div class="row qbt"><button type="button" class="btn" id="gMais">Mostrar mais</button></div>':''}`;
  ligarEventos();
 }
 const resumo=f=>COMP.map(n=>{const v=valoresNutriente(f,n).valores;return v.length?n+' '+v.map(pt).join('/'):null}).filter(Boolean).join(' · ');
 function ligarEventos(){
  $('#fx').onclick=()=>dlg.close();
  const ev=(id,ev,fn)=>{const e=$('#'+id);if(e)e[ev]=fn};
  ev('gQ','oninput',e=>{F.q=e.target.value;F.n=25;const p=e.target.selectionStart;pintar();const n=$('#gQ');n.focus();n.setSelectionRange(p,p)});
  ev('gMarca','onchange',e=>{F.marca=e.target.value;F.n=25;pintar()});ev('gMerc','onchange',e=>{F.mercado=e.target.value;F.n=25;pintar()});
  ev('gVal','onchange',e=>{F.val=e.target.value;F.n=25;pintar()});ev('gNut','onchange',e=>{F.nut=e.target.value;F.n=25;pintar()});
  ev('gMin','onchange',e=>{F.min=e.target.value;F.n=25;pintar()});ev('gMax','onchange',e=>{F.max=e.target.value;F.n=25;pintar()});
  ev('gRev','onchange',e=>{F.rever=e.target.checked;F.n=25;pintar()});ev('gMais','onclick',()=>{F.n+=25;pintar()});
  ev('gEq','onclick',()=>{aberta.eq=!aberta.eq;pintar()});
  frm.querySelectorAll('[data-ab]').forEach(b=>b.onclick=()=>{aberta.id=aberta.id===b.dataset.ab?null:b.dataset.ab;pintar()});
  frm.querySelectorAll('[data-fa]').forEach(b=>b.onclick=()=>{
   const op=b.dataset.fa,id=aberta.id;
   if(op!=='corrigir')return guardar(id,{tipo:'fonte',op});
   const d=docs.get(id),campos=[...frm.querySelectorAll('[data-fc]')].filter(i=>i.value.trim()!==String(d[i.dataset.fc]));
   (async()=>{for(const i of campos)await guardar(id,{tipo:'fonte',op:'corrigir',campo:i.dataset.fc,valor:i.value})})();
  });
  frm.querySelectorAll('[data-ta]').forEach(b=>b.onclick=()=>{
   const [op,i]=b.dataset.ta.split(':'),inp=frm.querySelector(`[data-tv="${i}"]`);
   guardar(aberta.id,{tipo:'teor',op,idx:+i,valor:inp?.value});
  });
  frm.querySelectorAll('[data-eqf]').forEach(b=>b.onclick=()=>{const f=lista.find(x=>x.id===b.dataset.eqf);
   const alvo=Object.fromEntries(COMP.map(n=>[n,valoresNutriente(f,n)]).filter(([,v])=>v.valores.length===1).map(([n,v])=>[n,v.valores[0]]));
   eq={alvo,proprio:'',res:equivalentes(lista.concat(all('insumos').map(fichaParaFonte)),alvo,{soAlvo:false,excluir:f.id})};aberta.eq=true;pintar()});
  frm.querySelectorAll('[data-ea]').forEach(i=>i.oninput=()=>{const v=num2(i.value);if(v==null)delete eq.alvo[i.dataset.ea];else eq.alvo[i.dataset.ea]=v;eq.proprio=''});
  ev('gEqP','onchange',e=>{eq.proprio=e.target.value;const ins=all('insumos').find(i=>i.id===eq.proprio);eq.alvo=ins?alvoDeFicha(ins):{};pintar()});
  ev('gEqGo','onclick',()=>{
   const ins=all('insumos').find(i=>i.id===eq.proprio);
   eq.res=equivalentes(lista.concat(all('insumos').map(fichaParaFonte)),eq.alvo,{soAlvo:!ins,base:ins?.teor,dens:ins?.dens,excluir:ins?'ins:'+ins.id:undefined});pintar();
  });
 }
 pintar();dlg.showModal();
}
