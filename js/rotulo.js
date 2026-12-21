// Leitor de rótulos de fertilizantes por fotografia. Tesseract.js no próprio aparelho (o mesmo das faturas),
// sem API externa e sem custos. As fotografias ficam só em memória enquanto a janela está aberta: não se
// guardam nem se enviam. O texto é interpretado por js/rotulo_ler.js e passa sempre por uma ficha editável.
import {$,MOD,esc,num,today} from './util.js';
import {S,all,put} from './dados.js';
import {ocrLibertar} from './stock.js';
import {lerFoto} from './rotulo_ocr.js';
import {iaAtiva,iaDisponivel,executar as iaExecutar} from './ia.js';
import {render,toast} from './main.js';
import {lerTexto,consolidar,montarFicha,decidir,fold,ROTULOS,FORMAS} from './rotulo_ler.js';
import {fontesCatalogo,enriquecerCatalogo,catalogoImportado,gravarFonte} from './catfert.js';
import {DB} from './dados.js';
import {sugerir,comparar,teorDaFonte,normalizar,NUT_FICHA} from './catalogo.js';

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
const NUTK=Object.values(NUT_FICHA);
const EST_CAT={igual:['rt-ok','igual'],igual_entre_varios:['rt-duv','igual a um de vários'],diferente:['rt-con','diferente'],so_rotulo:['rt-duv','só no rótulo'],so_catalogo:['rt-fal','só no catálogo']};
const txt=v=>v==null||v===''?'':String(v).replace('.',',');

const LAYOUT=()=>{try{return localStorage.getItem('rotulo_layout')==='1'}catch{return false}};   // experimental: sem ganho medido nas 19 fotografias
export function openRotulo(){
 const fotos=[];let leit=[],cons=null,ficha=null,edit={},sel='',cat='Outro',atualEx=null,cands=[],catSel='';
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
   <label class="btn"><input type="file" accept="image/*" multiple id="rtGal" hidden>Escolher da galeria</label>
   <button type="button" class="btn" id="rtColar">Colar texto (iPhone)</button></div>
  <details class="note" ${iaAtiva()?"open":""}><summary>IA opcional (desligada por omissão)</summary><label><input type="checkbox" id="rtIAOn" ${iaAtiva()?'checked':''}> Permitir a leitura por IA: a fotografia reduzida é enviada ao serviço da AppRocha, sem ser guardada. O resultado é sempre «a confirmar».</label>
   ${iaDisponivel('rotulo.ler')&&fotos.some(f=>f.file)?'<button type="button" class="btn sm" id="rtIA">Ler com IA</button>':''}</details>
  <div id="rtColarBox" hidden><p class="note">No iPhone: abra a fotografia, toque no texto (Texto em direto), «Selecionar tudo», «Copiar» e cole aqui. Passa pelo mesmo leitor, sem imagem.</p>
   <textarea id="rtTxtColado" rows="6" style="width:100%" placeholder="Cole aqui o texto do rótulo" aria-label="Texto do rótulo"></textarea><button type="button" class="btn sm" id="rtColarOk">Usar este texto</button></div>
  <div class="rt-fotos">${fotos.map((f,i)=>`<figure>${f.colado?`<div class="note">${f.ia?'Texto lido por IA':'Texto colado'} (${f.texto.length} caracteres)</div>`:`<img src="${f.url}" alt="Fotografia ${i+1}" style="transform:rotate(${f.rot??f.rotAuto??0}deg)">`}<button type="button" class="btn sm" data-rm="${i}" aria-label="Tirar a fotografia ${i+1}">✕</button>${f.texto!=null?'<span class="rt-b rt-ok">lida</span>':''}
   <div class="rt-acoes">${f.colado?'':`<button type="button" class="btn sm" data-rot="${i}" aria-label="Rodar a fotografia ${i+1} 90°">↻ 90°</button><button type="button" class="btn sm" data-crop="${i}">${f.crop?'Recorte ✓':'Recortar'}</button>${f.texto!=null?`<button type="button" class="btn sm" data-rel="${i}">Ler de novo</button>`:''}`}</div>
   ${f.info?`<span class="note rt-info">orientação ${f.rot!=null?f.rot+'° (manual)':(f.rotAuto||0)+'° (automática)'} · ${f.info.tentativas.length} leitura${f.info.tentativas.length>1?'s':''} · ${Math.round(f.info.ms/100)/10} s</span>`:''}
   ${f.cropAberto?`<div class="rt-crop">${[['x','Esquerda'],['y','Topo'],['w','Largura'],['h','Altura']].map(([k,r])=>`<label>${r}<input type="range" min="${k==='w'||k==='h'?10:0}" max="${k==='w'||k==='h'?100:90}" value="${Math.round((f.crop?.[k]??(k==='w'||k==='h'?1:0))*100)}" data-cr="${i}:${k}"></label>`).join('')}<button type="button" class="btn sm" data-cok="${i}">Aplicar</button><button type="button" class="btn sm" data-cx="${i}">Sem recorte</button></div>`:''}</figure>`).join('')}</div>
  <div id="rtProg" class="note" role="status" aria-live="polite"></div><progress id="rtBar" max="100" value="0" hidden></progress>
  <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button>${cons?'<button type="button" class="btn" id="rtVolta">Voltar à ficha</button>':''}<button class="btn p" id="rtLer" ${fotos.some(f=>f.texto==null)||(!cons&&fotos.length)?'':'disabled'}>Ler ${fotos.length>1?fotos.length+' fotografias':'fotografia'}</button></div>`;
  $('#fx').onclick=$('#fc').onclick=()=>dlg.close();
  const junta=l=>{for(const file of l){const url=URL.createObjectURL(file);urls.add(url);fotos.push({file,url,texto:null})}vFotos()};
  $('#rtCam').onchange=e=>junta([...e.target.files]);$('#rtGal').onchange=e=>junta([...e.target.files]);
  frm.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{const [f]=fotos.splice(+b.dataset.rm,1);if(f.url){URL.revokeObjectURL(f.url);urls.delete(f.url)}cons=null;leit=[];vFotos()});
  $('#rtColar').onclick=()=>{$('#rtColarBox').hidden=false;$('#rtTxtColado').focus()};
  $('#rtColarOk').onclick=()=>{const t=$('#rtTxtColado').value.trim();if(t.length<10){toast('Cole o texto do rótulo');return}fotos.push({file:null,url:null,texto:t,colado:true});cons=null;leit=[];vFotos()};
  $('#rtIAOn').onchange=e=>{try{localStorage.setItem('ia_ativa',e.target.checked?'1':'0')}catch{}vFotos()};
  $('#rtIA')&&($('#rtIA').onclick=async()=>{
   if(!confirm('Enviar a(s) fotografia(s) reduzida(s) ao serviço de IA da AppRocha? Não são guardadas.'))return;
   $('#rtProg').textContent='A ler com IA…';let n=0;
   for(const f of fotos.filter(f=>f.file&&!f.iaFeita)){const r=await iaExecutar('rotulo.ler',{imagem:f.file});
    if(r.ok&&r.texto){f.iaFeita=true;fotos.push({file:null,url:null,texto:r.texto,colado:true,ia:true});n++}else{toast((r.mensagem||'A IA não respondeu')+' — use a leitura local');break}}
   cons=null;leit=[];if(n)toast('IA: '+n+' leitura(s) acrescentada(s), a confirmar');vFotos()});
  $('#rtVolta')&&($('#rtVolta').onclick=vFicha);
  const refaz=i=>{fotos[i].texto=null;fotos[i].info=null;cons=null;leit=[]};
  frm.querySelectorAll('[data-rot]').forEach(b=>b.onclick=()=>{const f=fotos[+b.dataset.rot];f.rot=(((f.rot??f.rotAuto??0)+90)%360);refaz(+b.dataset.rot);vFotos()});
  frm.querySelectorAll('[data-rel]').forEach(b=>b.onclick=()=>{refaz(+b.dataset.rel);vFotos()});
  frm.querySelectorAll('[data-crop]').forEach(b=>b.onclick=()=>{const f=fotos[+b.dataset.crop];f.cropAberto=!f.cropAberto;vFotos()});
  frm.querySelectorAll('[data-cr]').forEach(r=>r.oninput=()=>{const [i,k]=r.dataset.cr.split(':'),f=fotos[+i];f.crop={x:0,y:0,w:1,h:1,...f.crop};f.crop[k]=r.value/100;f.crop.w=Math.min(f.crop.w,1-f.crop.x);f.crop.h=Math.min(f.crop.h,1-f.crop.y)});
  frm.querySelectorAll('[data-cok]').forEach(b=>b.onclick=()=>{const i=+b.dataset.cok;fotos[i].cropAberto=false;refaz(i);vFotos()});
  frm.querySelectorAll('[data-cx]').forEach(b=>b.onclick=()=>{const i=+b.dataset.cx;fotos[i].crop=null;fotos[i].cropAberto=false;refaz(i);vFotos()});
  frm.onsubmit=e=>{e.preventDefault();ler()};
 }
 // Uma fotografia de cada vez (memória do iPhone): o motor lê, devolve o texto e a imagem fica para trás.
 async function ler(){
  const L=$('#rtLer');L.disabled=true;const prog=$('#rtProg'),bar=$('#rtBar');bar.hidden=false;
  try{
   for(const [i,f] of fotos.entries()){
    if(f.texto!=null)continue;
    const r=await lerFoto(f.file,{rot:f.rot??undefined,crop:f.crop,etq:'o rótulo',pre:'Foto '+(i+1)+' de '+fotos.length+' · ',prog:(t,p)=>{prog.textContent=t;if(p!=null)bar.value=p}});
    f.texto=r.texto;f.linhas=r.linhas;f.info=r;f.rotAuto=r.rot;
    await new Promise(r=>setTimeout(r,30));
   }
  }catch(e){toast('Não consegui ler a fotografia: '+(e?.message||'erro'));vFotos();return}
  await ocrLibertar();
  const ins=all('insumos');
  leit=fotos.map((f,i)=>lerTexto(f.texto,{insumos:ins,foto:i,extra:LAYOUT()?f.linhas:[],origem:f.ia?'ia':''}));
  cons=consolidar(leit);ficha=montarFicha(cons);edit={};
  sel=cons.candidatos[0]||'';atualEx=null;catSel='';
  try{
   const teores=Object.fromEntries(Object.entries(ficha.campos).filter(([k,c])=>NUTK.includes(k)&&typeof c.valor==='number').map(([k,c])=>[k,c.valor]));
   const op={base:ficha.campos.teor?.valor||undefined,dens:typeof ficha.campos.dens?.valor==='number'?ficha.campos.dens.valor:undefined,estado:ficha.campos.estado?.valor||undefined};
   cands=sugerir(await fontesCatalogo(),fotos.map(f=>f.texto).join('\n'),{limite:5,teores,marcaPista:cons.fab,...op}).filter(c=>c.peso>=1).map(c=>({...c,cmp:comparar(teores,c.fonte,op)}));
  }catch(e){cands=[]}
  vFicha();
 }

 // ---- 2. ficha editável ----
 const existente=()=>sel?S.insumos.get(sel)||all('insumos').find(x=>x.id===sel):null;
 function colher(){frm.querySelectorAll('[data-c]').forEach(i=>{if(i.value!==''||i.dataset.t)edit[i.dataset.c]=i.value});   // vazio e não tocado: deixa o catálogo preencher
  
  frm.querySelectorAll('[data-sub]').forEach(i=>{edit['sub:'+i.dataset.sub]=i.checked})}
 function linha([k,rot,t,opc],ex){
  const fonte=catSel?cands.find(x=>x.fonte.id===catSel)?.fonte:null;
  let c=ficha.campos[k];const cf=fonte&&NUTK.includes(k)?teorDaFonte(fonte,k):null;
  if(!c&&cf)c=cf;
  else if(!c&&fonte&&k==='fab')c={valor:fonte.marca,estado:'duvidoso',nota:'marca da fonte do catálogo',orig:''};
  else if(c&&cf&&cf.valor!==''&&String(cf.valor)!==String(c.valor))c={...c,nota:(c.nota?c.nota+' · ':'')+'catálogo: '+txt(cf.valor)+' (o rótulo manda)'};
  const prop=edit[k]!==undefined?edit[k]:(c?.deduzido?'':txt(c?.valor??'')),atual=ex?ex[k]:undefined;
  const vazio=atual===undefined||atual===null||atual==='';
  const igual=!vazio&&String(atual).replace(',','.')===String(c?.valor??'').replace(',','.');
  const conflito=!vazio&&c&&c.valor!==''&&!igual;
  const estado=c?c.estado:'falta',[cl,tx]=BADGE[estado]||BADGE.falta;
  const entrada=t==='s'?`<select data-c="${k}">${opc.map(o=>`<option ${o===prop?'selected':''}>${esc(o)}</option>`).join('')}</select>`
   :t==='cat'?`<select data-c="cat">${catOpc().map(o=>`<option ${o===(edit.cat||cat)?'selected':''}>${esc(o)}</option>`).join('')}</select>`
   :`<input data-c="${k}" inputmode="${t==='n'?'decimal':'text'}" value="${esc(prop)}" ${k==='nome'&&ex?'disabled':''}>`;
  const sub=conflito?`<label class="rt-sub"><input type="checkbox" data-sub="${k}" ${edit['sub:'+k]?'checked':''}> Substituir o valor da ficha (<b>${esc(txt(atual))}</b>)</label>`:!vazio&&!igual&&ex?`<span class="note">Ficha: <b>${esc(txt(atual))}</b> (mantém-se)</span>`:igual?'<span class="note">Já na ficha</span>':'';
  const origem=c?.deduzido?`<span class="note rt-orig">Fórmula comercial «${esc(c.orig)}»: sugestão <b>${esc(txt(c.valor))}</b>, não preenchida · ${esc(c.nota)}</span>`:c?.orig?`<span class="note rt-orig">«${esc(c.orig)}»${c.nota?' · '+esc(c.nota):''}</span>`:c?.nota?`<span class="note">${esc(c.nota)}</span>`:'';
  return `<div class="rt-row ${cl}"><label>${esc(rot)}${entrada}</label><span class="rt-b ${cl}">${tx}</span>${origem}${sub}</div>`;
 }


 function seccaoEnriquecer(){
  const pode=!!DB?.importar&&catalogoImportado(),fc=catSel?cands.find(x=>x.fonte.id===catSel)?.fonte:null;
  return `<h3 class="rt-g">Enriquecer o catálogo</h3><label class="rt-cand"><input type="checkbox" id="rtEnr" ${edit.enr?'checked':''} ${pode?'':'disabled'}> Guardar no catálogo os teores confirmados deste rótulo (sem fotografias)</label>
  ${pode?`<p class="note">${fc?'Junta-se à fonte «'+esc(fc.referencia)+'»: valores iguais ficam validados, em falta são acrescentados e diferentes ficam como observação validada, sem apagar o que lá está.':'Cria uma fonte nova só se não existir já uma com o mesmo nome e fabricante.'}</p>
  ${fc?'':`<label>Mercado da edição do rótulo<select id="rtMerc"><option value="">—</option>${['PT','ES'].map(m=>`<option ${edit.merc===m?'selected':''}>${m}</option>`).join('')}</select></label>`}`
  :'<p class="note">Disponível depois de importar o catálogo para a base de dados e entrar na conta.</p>'}`;
 }
 function seccaoCatalogo(){
  const opc=cands.map(c=>{const f=c.fonte,[cl,tx]=[f.mercado==='PT'?'rt-ok':'rt-duv','edição '+f.mercado];
   return `<label class="rt-cand"><input type="radio" name="rtCat" value="${esc(f.id)}" ${f.id===catSel?'checked':''}> <b>${esc(f.referencia)}</b> · ${esc(f.marca)} <span class="rt-b ${cl}">${tx}</span> <span class="note">nome encontrado ${Math.round(c.peso*100)} %${c.compat>0?' · composição compatível':c.compat<0?' · composição diferente':''}${c.formulacaoDiferente?' · formulação diferente':''} · <a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">ficha ↗</a></span></label>`}).join('');
  const sel=cands.find(c=>c.fonte.id===catSel);
  const tab=sel?`<table class="tb rt-cmp"><thead><tr><th>Nutriente</th><th>Rótulo</th><th>Catálogo</th><th></th></tr></thead><tbody>${sel.cmp.map(x=>{const [cl,tx]=EST_CAT[x.estado];return `<tr><td>${esc(x.nutriente)}</td><td>${x.rotulo==null?'—':esc(txt(x.rotulo))}</td><td>${x.catalogo.length?esc(x.catalogo.map(txt).join(' / ')):'—'}${x.convertido!=null?' <span class="note">(rótulo m/v ÷ densidade = '+txt(x.convertido)+')</span>':''}${x.incerto?' <span class="note">base incerta</span>':''}${x.rever?' <span class="rt-b rt-duv">vários valores: rever</span>':''}</td><td><span class="rt-b ${cl}">${tx}</span></td></tr>`}).join('')}</tbody></table><p class="note">Os teores do catálogo não indicam a base (m/m ou m/v) e vêm de extração automática por rever. O mercado é o da edição consultada: confirme que o produto existe em Portugal. Os campos vazios ficam preenchidos como «confirmar»; nada é gravado sem o confirmar.</p>`:'';
  return `<h3 class="rt-g">Catálogo de fertilizantes</h3>${cands.length?`<p class="note">Candidatos pelo nome lido no rótulo (não pelos nutrientes). Escolha o que corresponde, ou nenhum.</p>${opc}<label class="rt-cand"><input type="radio" name="rtCat" value="" ${catSel?'':'checked'}> Produto não encontrado no catálogo</label>${tab}`:'<p class="note">Produto não encontrado no catálogo: pode criar o produto com o que o rótulo diz.</p>'}`;
 }
 function vFicha(){
  const ex=existente(),insL=all('insumos');
  if(ex&&!edit.nome)edit.nome=ex.nome;
  if(!ex&&edit.nome===undefined)edit.nome=ficha.campos.nome?.valor||'';
  const sug=cons.sugestoes.map(s=>`<option value="${esc(s)}">`).join('');
  frm.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Ficha lida do rótulo</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
  <p class="note">${cons.fotos} fotografia${cons.fotos>1?'s':''} lida${cons.fotos>1?'s':''}. <span class="rt-b rt-ok">lido</span> reconhecido · <span class="rt-b rt-duv">confirmar</span> duvidoso · <span class="rt-b rt-con">contraditório</span> não bate certo · <span class="rt-b rt-fal">em falta</span> não encontrado. Confirme no rótulo; o que já está na ficha só muda se o autorizar.</p>
  <p class="note rt-info">${fotos.map((f,i)=>f.info?`Foto ${i+1}: orientação ${f.rot!=null?f.rot+'° (manual)':(f.rotAuto||0)+'° (automática)'}, ${f.info.tentativas.length} leitura${f.info.tentativas.length>1?'s':''}, ${Math.round(f.info.ms/100)/10} s`:'').filter(Boolean).join(' · ')}</p>
  ${ficha.avisos.map(a=>`<p class="note rt-aviso">⚠ ${esc(a)}</p>`).join('')}
  <label>Ficha do produto<select id="rtProd"><option value="">Novo produto</option>${insL.map(i=>`<option value="${esc(i.id)}" ${i.id===sel?'selected':''}>${esc(i.nome)}${cons.candidatos.includes(i.id)?' (reconhecido no rótulo)':''}</option>`).join('')}</select></label>
  <datalist id="rtSug">${sug}</datalist>
  ${seccaoCatalogo()}
  ${GRUPOS.map(([g,L])=>`<h3 class="rt-g">${esc(g)}</h3>${L.filter(([k])=>!(k==='cat'&&ex)).map(f=>linha(f,ex)).join('')}`).join('')}
  ${ficha.amb.length?`<h3 class="rt-g">Por classificar</h3>${ficha.amb.map((a,i)=>`<div class="rt-row rt-duv"><label>${esc(a.orig)}<select data-amb="${i}"><option value="">Não aplicar</option>${OX[a.k]?`<option value="ox">É o óxido ${OX[a.k]}: aplicar ao campo</option>`:''}<option value="el">É o elemento: só fica no registo</option></select></label><span class="rt-b rt-duv">confirmar</span><span class="note">${esc(a.nota)}</span></div>`).join('')}`:''}
  ${ficha.soltos.length?`<h3 class="rt-g">Só no registo do rótulo (não entram nos balanços)</h3><p class="note">${ficha.soltos.map(i=>esc(i.v0+' '+i.un0+' '+(i.k.endsWith('_el')?'de '+i.k.slice(0,-3).toUpperCase()+' (elemento, não é o óxido)':(ROTULOS[i.k]||i.k)+' '+(FORMAS[i.forma]||i.forma)))).join(' · ')}</p>`:''}
  ${seccaoEnriquecer()}
  <h3 class="rt-g">Texto reconhecido</h3>${fotos.map((f,i)=>`<details><summary>Fotografia ${i+1}</summary><pre class="rt-txt">${esc(f.texto)}</pre></details>`).join('')}
  <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button><button type="button" class="btn" id="rtMais">Ler mais fotografias</button><button class="btn p" id="fs">Guardar ficha</button></div>`;
  const nome=frm.querySelector('[data-c=nome]');nome&&nome.setAttribute('list','rtSug');
  $('#fx').onclick=$('#fc').onclick=()=>dlg.close();
  $('#rtProd').onchange=e=>{colher();sel=e.target.value;edit.nome=undefined;vFicha()};
  frm.querySelectorAll('[name=rtCat]').forEach(r=>r.onchange=()=>{colher();catSel=r.value;const f=cands.find(x=>x.fonte.id===catSel)?.fonte;
   if(f&&!existente()){const par=all('insumos').find(i=>normalizar(i.nome)===normalizar(f.referencia));
    if(par){sel=par.id;edit.nome=undefined;toast('Já existe a ficha «'+par.nome+'»: vai ser completada')}else if(!String(edit.nome||'').trim())edit.nome=f.referencia}
   vFicha()});
  $('#rtEnr')&&($('#rtEnr').onchange=e=>{edit.enr=e.target.checked});$('#rtMerc')&&($('#rtMerc').onchange=e=>{edit.merc=e.target.value});
  $('#rtMais').onclick=()=>{colher();vFotos()};
  frm.querySelectorAll('[data-c]').forEach(i=>i.oninput=i.onchange=()=>{i.dataset.t=1;const s=frm.querySelector(`[data-sub="${i.dataset.c}"]`);if(s)s.checked=true});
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
  if(!Object.keys(novo).length&&ex&&!edit.enr&&!(catSel&&!(ex.catalogo||[]).some(x=>x.id===catSel))){toast('Nada novo para guardar nesta ficha');return}
  const rot={itens:cons.itens.map(i=>({k:i.k,forma:i.forma||'',v0:i.v0??null,un0:i.un0??null,base:i.base??null,orig:i.orig||'',estado:i.estado})),fotos:cons.fotos,data:today()};
  const rec={...(ex||{nome,cat:edit.cat||cat}),...novo};
  const fc=catSel?cands.find(x=>x.fonte.id===catSel)?.fonte:null;
  let enr=null;
  if(edit.enr&&DB?.importar){
   const teores=Object.entries(NUT_FICHA).map(([c,k])=>[k,rec[k]]).filter(([,v])=>typeof v==='number').map(([k,v])=>({campo:k,valor:v,orig:ficha.campos[k]?.orig||''}));
   try{enr=await enriquecerCatalogo({nome:rec.nome,marca:rec.fab||fc?.marca||'',mercado:fc?.mercado||edit.merc,catId:fc?.id,teores,base:rec.teor,quando:new Date().toISOString()},{gravar:false})}
   catch(e){toast(e.message||'Não foi possível preparar o catálogo');return}
  }
  const link=fc||(enr?.doc?{id:enr.doc.id,referencia:enr.doc.referencia,marca:enr.doc.marca,mercado:enr.doc.mercado,url:enr.doc.url,consulta:enr.doc.consulta}:null);
  if(link&&!(rec.catalogo||[]).some(x=>x.id===link.id))rec.catalogo=[...(rec.catalogo||[]),{id:link.id,referencia:link.referencia,marca:link.marca,mercado:link.mercado,url:link.url??null,consulta:link.consulta}];
  if(!rec.rot)rec.rot=rot;   // o registo de uma leitura anterior não se substitui
  try{if(enr?.alterado)await gravarFonte(enr.doc)}catch(e){toast('Não foi possível gravar no catálogo: a ficha não foi guardada');return}
  try{await put('insumos',rec)}catch(e){toast('Não foi possível guardar');return}
  toast((ex?'Ficha completada':'Ficha criada')+(enr?.alterado?` · catálogo: ${enr.novo?'fonte nova':'fonte atualizada'} (${enr.confirmados} confirmados, ${enr.acrescentados+enr.diferentes} acrescentados)`:''));dlg.close();render();
 }

 vFotos();dlg.showModal();
}
