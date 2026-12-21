// Leitor de rótulos de fertilizantes por fotografia. Tesseract.js no próprio aparelho (o mesmo das faturas),
// sem API externa e sem custos. As fotografias ficam só em memória enquanto a janela está aberta: não se
// guardam nem se enviam. O texto é interpretado por js/rotulo_ler.js e passa sempre por uma ficha editável.
import {$,MOD,esc,num,today} from './util.js';
import {S,all,put} from './dados.js';
import {ocr,ocrLibertar} from './stock.js';
import {render,toast} from './main.js';
import {lerTexto,consolidar,montarFicha,decidir,fold,ROTULOS,FORMAS} from './rotulo_ler.js';

// Grupos da ficha. Os campos são os da ficha do adubo (Adubos e adjuvantes); um futuro leitor de
// fitofármacos acrescenta os seus grupos e a sua função de montar a ficha sem mexer no resto.
const GRUPOS=[
 ['Produto',[['nome','Nome comercial','t'],['fab','Fabricante','t'],['cat','Tipo','cat'],['estado','Estado físico','s',['','sólido','líquido']],['emb','Embalagem (capacidade)','t'],['ph','pH','t']]],
 ['Teor, base e densidade',[['teor','Base do teor','s',['','m/m','m/v']],['dens','Densidade (kg/L) — só se estiver escrita','n']]],
 ['Nutrientes totais',[['n','N (%)','n'],['p','P₂O₅ (%)','n'],['k','K₂O (%)','n'],['ca','CaO (%)','n'],['mg','MgO (%)','n'],['so3','SO₃ (%)','n']]],
 ['Frações do azoto (não se somam ao total)',[['n_nit','N nítrico (%)','n'],['n_amon','N amoniacal (%)','n'],['n_ureico','N ureico (%)','n'],['n_org','N orgânico (%)','n']]],
 ['Micronutrientes',[['b','B (%)','n'],['cu','Cu (%)','n'],['fe','Fe (%)','n'],['mn','Mn (%)','n'],['mo','Mo (%)','n'],['zn','Zn (%)','n']]],
 ['Orgânicos',[['morg','Matéria orgânica (%)','n'],['corg','Carbono orgânico (%)','n'],['aa','Aminoácidos (%)','n']]],
 ['Composição',[['comp','Como no rótulo (valores e unidades originais)','t']]]];
const BADGE={ok:['rt-ok','lido'],duvidoso:['rt-duv','confirmar'],contraditorio:['rt-con','contraditório'],falta:['rt-fal','em falta']};
const OX={p:'P₂O₅',k:'K₂O',ca:'CaO',mg:'MgO',so3:'SO₃'};
const txt=v=>v==null||v===''?'':String(v).replace('.',',');

export function openRotulo(){
 const fotos=[];let leit=[],cons=null,ficha=null,edit={},sel='',cat='Outro',atualEx=null;
 const urls=new Set(),frm=$('#frm'),dlg=$('#dlg');
 const fecha=()=>{urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();fotos.length=0;ocrLibertar()};
 dlg.addEventListener('close',fecha,{once:true});
 const catOpc=()=>MOD.insumos.f.find(f=>f[0]==='cat')[4];

 // ---- 1. fotografias ----
 function vFotos(){
  frm.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Ler rótulo de fertilizante</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
  <p class="note">Tire uma ou mais fotografias do mesmo produto (frente, tabela de composição, instruções) ou escolha-as da galeria. A leitura faz-se neste aparelho: as fotografias não são guardadas nem enviadas.</p>
  <div class="row" style="gap:8px;flex-wrap:wrap;margin:10px 0">
   <label class="btn p"><input type="file" accept="image/*" capture="environment" id="rtCam" hidden>Tirar fotografia</label>
   <label class="btn"><input type="file" accept="image/*" multiple id="rtGal" hidden>Escolher da galeria</label></div>
  <div class="rt-fotos">${fotos.map((f,i)=>`<figure><img src="${f.url}" alt="Fotografia ${i+1}"><button type="button" class="btn sm" data-rm="${i}" aria-label="Tirar a fotografia ${i+1}">✕</button>${f.texto!=null?'<span class="rt-b rt-ok">lida</span>':''}</figure>`).join('')}</div>
  <div id="rtProg" class="note" role="status" aria-live="polite"></div><progress id="rtBar" max="100" value="0" hidden></progress>
  <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button>${cons?'<button type="button" class="btn" id="rtVolta">Voltar à ficha</button>':''}<button class="btn p" id="rtLer" ${fotos.some(f=>f.texto==null)||(!cons&&fotos.length)?'':'disabled'}>Ler ${fotos.length>1?fotos.length+' fotografias':'fotografia'}</button></div>`;
  $('#fx').onclick=$('#fc').onclick=()=>dlg.close();
  const junta=l=>{for(const file of l){const url=URL.createObjectURL(file);urls.add(url);fotos.push({file,url,texto:null})}vFotos()};
  $('#rtCam').onchange=e=>junta([...e.target.files]);$('#rtGal').onchange=e=>junta([...e.target.files]);
  frm.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{const [f]=fotos.splice(+b.dataset.rm,1);URL.revokeObjectURL(f.url);urls.delete(f.url);cons=null;leit=[];vFotos()});
  $('#rtVolta')&&($('#rtVolta').onclick=vFicha);
  frm.onsubmit=e=>{e.preventDefault();ler()};
 }
 // Uma fotografia de cada vez (memória do iPhone): o motor lê, devolve o texto e a imagem fica para trás.
 async function ler(){
  const L=$('#rtLer');L.disabled=true;const prog=$('#rtProg'),bar=$('#rtBar');bar.hidden=false;
  try{
   for(const [i,f] of fotos.entries()){
    if(f.texto!=null)continue;
    f.texto=await ocr(f.file,'o rótulo','Foto '+(i+1)+' de '+fotos.length+' · ',(t,p)=>{prog.textContent=t;if(p!=null)bar.value=p});
    await new Promise(r=>setTimeout(r,30));
   }
  }catch(e){toast('Não consegui ler a fotografia: '+(e?.message||'erro'));vFotos();return}
  await ocrLibertar();
  const ins=all('insumos');
  leit=fotos.map((f,i)=>lerTexto(f.texto,{insumos:ins,foto:i}));
  cons=consolidar(leit);ficha=montarFicha(cons);edit={};
  sel=cons.candidatos[0]||'';atualEx=null;vFicha();
 }

 // ---- 2. ficha editável ----
 const existente=()=>sel?S.insumos.get(sel)||all('insumos').find(x=>x.id===sel):null;
 function colher(){frm.querySelectorAll('[data-c]').forEach(i=>{edit[i.dataset.c]=i.value});
  frm.querySelectorAll('[data-sub]').forEach(i=>{edit['sub:'+i.dataset.sub]=i.checked})}
 function linha([k,rot,t,opc],ex){
  const c=ficha.campos[k],prop=edit[k]!==undefined?edit[k]:txt(c?.valor??''),atual=ex?ex[k]:undefined;
  const vazio=atual===undefined||atual===null||atual==='';
  const igual=!vazio&&String(atual).replace(',','.')===String(c?.valor??'').replace(',','.');
  const conflito=!vazio&&c&&c.valor!==''&&!igual;
  const estado=c?c.estado:'falta',[cl,tx]=BADGE[estado]||BADGE.falta;
  const entrada=t==='s'?`<select data-c="${k}">${opc.map(o=>`<option ${o===prop?'selected':''}>${esc(o)}</option>`).join('')}</select>`
   :t==='cat'?`<select data-c="cat">${catOpc().map(o=>`<option ${o===(edit.cat||cat)?'selected':''}>${esc(o)}</option>`).join('')}</select>`
   :`<input data-c="${k}" inputmode="${t==='n'?'decimal':'text'}" value="${esc(prop)}" ${k==='nome'&&ex?'disabled':''}>`;
  const sub=conflito?`<label class="rt-sub"><input type="checkbox" data-sub="${k}" ${edit['sub:'+k]?'checked':''}> Substituir o valor da ficha (<b>${esc(txt(atual))}</b>)</label>`:!vazio&&!igual&&ex?`<span class="note">Ficha: <b>${esc(txt(atual))}</b> (mantém-se)</span>`:igual?'<span class="note">Já na ficha</span>':'';
  const origem=c?.orig?`<span class="note rt-orig">«${esc(c.orig)}»${c.nota?' · '+esc(c.nota):''}</span>`:c?.nota?`<span class="note">${esc(c.nota)}</span>`:'';
  return `<div class="rt-row ${cl}"><label>${esc(rot)}${entrada}</label><span class="rt-b ${cl}">${tx}</span>${origem}${sub}</div>`;
 }
 function vFicha(){
  const ex=existente(),cands=all('insumos');
  if(ex&&!edit.nome)edit.nome=ex.nome;
  if(!ex&&edit.nome===undefined)edit.nome=ficha.campos.nome?.valor||'';
  const sug=cons.sugestoes.map(s=>`<option value="${esc(s)}">`).join('');
  frm.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Ficha lida do rótulo</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
  <p class="note">${cons.fotos} fotografia${cons.fotos>1?'s':''} lida${cons.fotos>1?'s':''}. <span class="rt-b rt-ok">lido</span> reconhecido · <span class="rt-b rt-duv">confirmar</span> duvidoso · <span class="rt-b rt-con">contraditório</span> não bate certo · <span class="rt-b rt-fal">em falta</span> não encontrado. Confirme no rótulo; o que já está na ficha só muda se o autorizar.</p>
  ${ficha.avisos.map(a=>`<p class="note rt-aviso">⚠ ${esc(a)}</p>`).join('')}
  <label>Ficha do produto<select id="rtProd"><option value="">Novo produto</option>${cands.map(i=>`<option value="${esc(i.id)}" ${i.id===sel?'selected':''}>${esc(i.nome)}${cons.candidatos.includes(i.id)?' (reconhecido no rótulo)':''}</option>`).join('')}</select></label>
  <datalist id="rtSug">${sug}</datalist>
  ${GRUPOS.map(([g,L])=>`<h3 class="rt-g">${esc(g)}</h3>${L.filter(([k])=>!(k==='cat'&&ex)).map(f=>linha(f,ex)).join('')}`).join('')}
  ${ficha.amb.length?`<h3 class="rt-g">Por classificar</h3>${ficha.amb.map((a,i)=>`<div class="rt-row rt-duv"><label>${esc(a.orig)}<select data-amb="${i}"><option value="">Não aplicar</option>${OX[a.k]?`<option value="ox">É o óxido ${OX[a.k]}: aplicar ao campo</option>`:''}<option value="el">É o elemento: só fica no registo</option></select></label><span class="rt-b rt-duv">confirmar</span><span class="note">${esc(a.nota)}</span></div>`).join('')}`:''}
  ${ficha.soltos.length?`<h3 class="rt-g">Só no registo do rótulo (não entram nos balanços)</h3><p class="note">${ficha.soltos.map(i=>esc(i.v0+' '+i.un0+' '+(i.k.endsWith('_el')?'de '+i.k.slice(0,-3).toUpperCase()+' (elemento, não é o óxido)':(ROTULOS[i.k]||i.k)+' '+(FORMAS[i.forma]||i.forma)))).join(' · ')}</p>`:''}
  <h3 class="rt-g">Texto reconhecido</h3>${fotos.map((f,i)=>`<details><summary>Fotografia ${i+1}</summary><pre class="rt-txt">${esc(f.texto)}</pre></details>`).join('')}
  <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button type="button" class="btn" id="rtMais">Ler mais fotografias</button><button class="btn p" id="fs">Guardar ficha</button></div>`;
  const nome=frm.querySelector('[data-c=nome]');nome&&nome.setAttribute('list','rtSug');
  $('#fx').onclick=$('#fc').onclick=()=>dlg.close();
  $('#rtProd').onchange=e=>{colher();sel=e.target.value;edit.nome=undefined;vFicha()};
  $('#rtMais').onclick=()=>{colher();vFotos()};
  frm.querySelectorAll('[data-c]').forEach(i=>i.oninput=()=>{const s=frm.querySelector(`[data-sub="${i.dataset.c}"]`);if(s)s.checked=true});
  frm.querySelectorAll('[data-amb]').forEach(s=>s.onchange=()=>{const a=ficha.amb[+s.dataset.amb];if(s.value!=='ox')return;
   const inp=frm.querySelector(`[data-c="${a.k}"]`);if(inp&&!inp.value)inp.value=txt(a.valor);else toast('O campo já tem valor: confirme-o à mão')});
  frm.onsubmit=e=>{e.preventDefault();guardar()};
 }

 // ---- 3. guardar: só o que está vazio, ou o que o utilizador autorizou a substituir ----
 async function guardar(){
  colher();const ex=existente(),novo={};
  for(const [,L] of GRUPOS)for(const [k,,t] of L){
   if(k==='nome'||k==='cat')continue;
   const bruto=String(edit[k]??'').trim();if(bruto==='')continue;
   const v=t==='n'?num(bruto):bruto;if(t==='n'&&v==null)continue;
   const atual=ex?.[k];
   if(atual===undefined||atual===null||atual===''||edit['sub:'+k])novo[k]=v;
  }
  const nome=String(edit.nome||'').trim();
  if(!ex){
   if(!nome){toast('Escreva o nome comercial do produto');return}
   const igual=all('insumos').find(i=>fold(i.nome)===fold(nome));
   if(igual){toast('Já existe uma ficha com este nome: escolha-a em cima para a completar');return}
  }
  if(!Object.keys(novo).length&&ex){toast('Nada novo para guardar nesta ficha');return}
  const rot={itens:cons.itens.map(i=>({k:i.k,forma:i.forma||'',v0:i.v0??null,un0:i.un0??null,base:i.base??null,orig:i.orig||'',estado:i.estado})),fotos:cons.fotos,data:today()};
  const rec={...(ex||{nome,cat:edit.cat||cat}),...novo};
  if(!rec.rot)rec.rot=rot;   // o registo de uma leitura anterior não se substitui
  try{await put('insumos',rec)}catch(e){toast('Não foi possível guardar');return}
  toast(ex?'Ficha completada':'Ficha criada');dlg.close();render();
 }

 vFotos();dlg.showModal();
}
