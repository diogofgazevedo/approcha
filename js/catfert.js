// Catálogo de fertilizantes na base de dados: coleção `catfert` (uma fonte documental por documento,
// separada dos produtos de «Adubos e adjuvantes», que nunca são criados nem alterados daqui).
// A importação mostra primeiro o plano, é idempotente, guarda a versão anterior e pode ser desfeita.
// Sem ligação à base de dados, as sugestões usam o ficheiro dados/catalogo_fertilizantes.json.
import {$,esc,today} from './util.js';
import {DB} from './dados.js';
import {toast} from './main.js';
import {preparar,planear,aplicar,reverterDocs,ultimoLote} from './catalogo.js';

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
export async function fontesCatalogo(){
 await ligar();
 try{return docs.size?preparar({fontes:[...docs.values()]}):preparar(await doFicheiro())}catch(e){return []}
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
