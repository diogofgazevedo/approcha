// Leitor de rótulos de fertilizantes por fotografia. Motor local: Tesseract.js no próprio aparelho (o mesmo das
// faturas), sem custos. IA visual opcional (js/ia.js): só se o utilizador a permitir e confirmar o envio; os dois
// resultados cruzam-se em js/cruzar.js. As fotografias ficam só em memória enquanto a janela está aberta. Tudo passa
// por uma ficha editável: só o que coincide entre motores tem confiança elevada; o resto confirma-se campo a campo.
import {$,MOD,esc,num,today} from './util.js';
import {S,all,put} from './dados.js';
import {ocrLibertar} from './stock.js';
import {lerFoto} from './rotulo_ocr.js';
import {iaAtiva,iaDisponivel,executar as iaExecutar,consumo as iaConsumo} from './ia.js';
import {cruzar,composicao,validarJSON,fichaDeJSON,juntarFichas} from './cruzar.js';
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
const BADGE={ok:['rt-ok','coincidem'],duvidoso:['rt-duv','confirmar'],contraditorio:['rt-con','contraditório'],diverge:['rt-con','divergem'],falta:['rt-fal','em falta']};
const OX={p:'P₂O₅',k:'K₂O',ca:'CaO',mg:'MgO',so3:'SO₃'};
const NUTK=Object.values(NUT_FICHA);
const EST_CAT={igual:['rt-ok','igual'],igual_entre_varios:['rt-duv','igual a um de vários'],diferente:['rt-con','diferente'],so_rotulo:['rt-duv','só no rótulo'],so_catalogo:['rt-fal','só no catálogo']};
const txt=v=>v==null||v===''?'':String(v).replace('.',',');
const ORIGEM={ambos:'aparelho + IA',local:'aparelho',ia:'IA',diverge:'aparelho ≠ IA',catalogo:'catálogo',calculado:'recomposta'};
const vazioV=v=>v===undefined||v===null||v==='';

const LS=k=>{try{return localStorage.getItem(k)}catch{return null}};
const LAYOUT=()=>LS('rotulo_layout')==='1';   // experimental: sem ganho medido nas 19 fotografias
export function openRotulo(){
 const fotos=[];let leit=[],cons=null,ficha=null,comIA=false,edit={},sel='',cat='Outro',atualEx=null,cands=[],catSel='';
 const urls=new Set(),frm=$('#frm'),dlg=$('#dlg');
 const fecha=()=>{urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();fotos.length=0;ocrLibertar()};
 dlg.addEventListener('close',fecha,{once:true});
 const catOpc=()=>MOD.insumos.f.find(f=>f[0]==='cat')[4];

 // ---- 1. fotografias ----
 function vFotos(){
  frm.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Ler rótulo de fertilizante</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
  <p class="note">Tire uma ou mais fotografias do mesmo produto (frente, tabela de composição) ou escolha-as da galeria. A leitura local faz-se neste aparelho; as fotografias não são guardadas.</p>
  <div class="row" style="gap:8px;flex-wrap:wrap;margin:10px 0">
   <label class="btn p"><input type="file" accept="image/*" capture="environment" id="rtCam" hidden>Tirar fotografia</label>
   <label class="btn"><input type="file" accept="image/*" multiple id="rtGal" hidden>Escolher da galeria</label>
   <button type="button" class="btn" id="rtColar">Colar texto (iPhone)</button>
   <button type="button" class="btn" id="rtManual">Preencher à mão</button></div>
  <details class="note" ${iaAtiva()?"open":""}><summary>IA opcional (desligada por omissão)</summary>
   <label class="rt-conf"><input type="checkbox" id="rtIAOn" ${iaAtiva()?'checked':''}> Permitir a leitura assistida por IA: a fotografia reduzida é enviada ao serviço da AppRocha, sem ser guardada.</label>
   ${iaAtiva()?`<label class="rt-conf"><input type="checkbox" id="rtJSON" ${LS('rotulo_json')==='1'?'checked':''}> Formato JSON (experimental; por omissão a IA transcreve o rótulo)</label><p class="note" id="rtUso"></p>`:''}</details>
  <div id="rtColarBox" hidden><p class="note">No iPhone: abra a fotografia, toque no texto (Texto em direto), «Selecionar tudo», «Copiar» e cole aqui. Passa pelo mesmo leitor, sem imagem.</p>
   <textarea id="rtTxtColado" rows="6" style="width:100%" placeholder="Cole aqui o texto do rótulo" aria-label="Texto do rótulo"></textarea><button type="button" class="btn sm" id="rtColarOk">Usar este texto</button></div>
  <div class="rt-fotos">${fotos.map((f,i)=>`<figure>${f.colado?`<div class="note">Texto colado (${f.texto.length} caracteres)</div>`:`<img src="${f.url}" alt="Fotografia ${i+1}" style="transform:rotate(${f.rot??f.rotAuto??0}deg)">`}<button type="button" class="btn sm" data-rm="${i}" aria-label="Tirar a fotografia ${i+1}">✕</button>${f.texto!=null?'<span class="rt-b rt-ok">lida</span>':''}
   <div class="rt-acoes">${f.colado?'':`<button type="button" class="btn sm" data-rot="${i}" aria-label="Rodar a fotografia ${i+1} 90°">↻ 90°</button><button type="button" class="btn sm" data-crop="${i}">${f.crop?'Recorte ✓':'Recortar'}</button>${f.texto!=null?`<button type="button" class="btn sm" data-rel="${i}">Ler de novo</button>`:''}`}</div>
   ${f.info?`<span class="note rt-info">orientação ${f.rot!=null?f.rot+'° (manual)':(f.rotAuto||0)+'° (automática)'} · ${f.info.tentativas.length} leitura${f.info.tentativas.length>1?'s':''} · ${Math.round(f.info.ms/100)/10} s</span>`:''}
   ${f.cropAberto?`<div class="rt-crop">${[['x','Esquerda'],['y','Topo'],['w','Largura'],['h','Altura']].map(([k,r])=>`<label>${r}<input type="range" min="${k==='w'||k==='h'?10:0}" max="${k==='w'||k==='h'?100:90}" value="${Math.round((f.crop?.[k]??(k==='w'||k==='h'?1:0))*100)}" data-cr="${i}:${k}"></label>`).join('')}<button type="button" class="btn sm" data-cok="${i}">Aplicar</button><button type="button" class="btn sm" data-cx="${i}">Sem recorte</button></div>`:''}</figure>`).join('')}</div>
  <div id="rtProg" class="note" role="status" aria-live="polite"></div><progress id="rtBar" max="100" value="0" hidden></progress>
  <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button>${cons?'<button type="button" class="btn" id="rtVolta">Voltar à ficha</button>':''}<button class="btn ${iaDisponivel('rotulo.ler')&&fotos.some(f=>f.file)?'':'p'}" id="rtLer" ${fotos.length?'':'disabled'}>Ler no aparelho</button>${iaDisponivel('rotulo.ler')&&fotos.some(f=>f.file)?'<button type="button" class="btn p" id="rtIA">Ler com IA + aparelho</button>':''}</div>`;
  $('#fx').onclick=$('#fc').onclick=()=>dlg.close();
  const junta=l=>{for(const file of l){const url=URL.createObjectURL(file);urls.add(url);fotos.push({file,url,texto:null})}vFotos()};
  $('#rtCam').onchange=e=>junta([...e.target.files]);$('#rtGal').onchange=e=>junta([...e.target.files]);
  frm.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{const [f]=fotos.splice(+b.dataset.rm,1);if(f.url){URL.revokeObjectURL(f.url);urls.delete(f.url)}cons=null;leit=[];vFotos()});
  $('#rtColar').onclick=()=>{$('#rtColarBox').hidden=false;$('#rtTxtColado').focus()};
  $('#rtColarOk').onclick=()=>{const t=$('#rtTxtColado').value.trim();if(t.length<10){toast('Cole o texto do rótulo');return}fotos.push({file:null,url:null,texto:t,colado:true});cons=null;leit=[];vFotos()};
  $('#rtIAOn').onchange=e=>{try{localStorage.setItem('ia_ativa',e.target.checked?'1':'0')}catch{}vFotos()};
  $('#rtJSON')&&($('#rtJSON').onchange=e=>{try{localStorage.setItem('rotulo_json',e.target.checked?'1':'0')}catch{}});
  $('#rtUso')&&iaConsumo().then(u=>{const el=$('#rtUso');if(el&&u)el.textContent=`IA hoje: ${u.neuronsHoje} de ${u.limite} Neurons (limite gratuito).`});
  $('#rtIA')&&($('#rtIA').onclick=()=>{if(confirm('Enviar a(s) fotografia(s) reduzida(s) ao serviço de IA da AppRocha? Não são guardadas.'))ler(true)});
  $('#rtManual').onclick=()=>{leit=[];cons={itens:[],fotos:0,candidatos:[],sugestoes:[],nomes:[]};ficha={campos:{},soltos:[],amb:[],avisos:[]};comIA=false;edit={};sel='';cands=[];catSel='';vFicha()};
  $('#rtVolta')&&($('#rtVolta').onclick=vFicha);
  const refaz=i=>{fotos[i].texto=null;fotos[i].info=null;fotos[i].iaTexto=null;fotos[i].iaFicha=null;cons=null;leit=[]};
  frm.querySelectorAll('[data-rot]').forEach(b=>b.onclick=()=>{const f=fotos[+b.dataset.rot];f.rot=(((f.rot??f.rotAuto??0)+90)%360);refaz(+b.dataset.rot);vFotos()});
  frm.querySelectorAll('[data-rel]').forEach(b=>b.onclick=()=>{refaz(+b.dataset.rel);vFotos()});
  frm.querySelectorAll('[data-crop]').forEach(b=>b.onclick=()=>{const f=fotos[+b.dataset.crop];f.cropAberto=!f.cropAberto;vFotos()});
  frm.querySelectorAll('[data-cr]').forEach(r=>r.oninput=()=>{const [i,k]=r.dataset.cr.split(':'),f=fotos[+i];f.crop={x:0,y:0,w:1,h:1,...f.crop};f.crop[k]=r.value/100;f.crop.w=Math.min(f.crop.w,1-f.crop.x);f.crop.h=Math.min(f.crop.h,1-f.crop.y)});
  frm.querySelectorAll('[data-cok]').forEach(b=>b.onclick=()=>{const i=+b.dataset.cok;fotos[i].cropAberto=false;refaz(i);vFotos()});
  frm.querySelectorAll('[data-cx]').forEach(b=>b.onclick=()=>{const i=+b.dataset.cx;fotos[i].crop=null;fotos[i].cropAberto=false;refaz(i);vFotos()});
  frm.onsubmit=e=>{e.preventDefault();ler(false)};
 }
 // Uma fotografia de cada vez (memória do iPhone): o motor lê, devolve o texto e a imagem fica para trás.
 async function ler(usarIA){
  const L=$('#rtLer');L.disabled=true;$('#rtIA')&&($('#rtIA').disabled=true);const prog=$('#rtProg'),bar=$('#rtBar');bar.hidden=false;
  try{
   for(const [i,f] of fotos.entries()){
    if(f.texto!=null)continue;
    const r=await lerFoto(f.file,{rot:f.rot??undefined,crop:f.crop,etq:'o rótulo',pre:'Foto '+(i+1)+' de '+fotos.length+' · ',prog:(t,p)=>{prog.textContent=t;if(p!=null)bar.value=p}});
    f.texto=r.texto;f.linhas=r.linhas;f.info=r;f.rotAuto=r.rot;
    await new Promise(r=>setTimeout(r,30));
   }
  }catch(e){toast('Não consegui ler a fotografia: '+(e?.message||'erro'));vFotos();return}
  await ocrLibertar();
  const json=LS('rotulo_json')==='1';let uso=null,falhaIA='';
  if(usarIA)for(const [i,f] of fotos.entries()){
   if(!f.file||(json?f.iaFicha:f.iaTexto)!=null)continue;
   prog.textContent='Foto '+(i+1)+' de '+fotos.length+' · a ler com IA…';
   const r=await iaExecutar(json?'rotulo.json':'rotulo.ler',{imagem:f.file});
   if(!r.ok){falhaIA=r.mensagem||'A IA não respondeu';break}
   uso=r.uso;
   if(json){const v=validarJSON(r.texto,r.fim);if(v.erro){falhaIA='Resposta da IA rejeitada: '+v.erro;break}f.iaFicha=fichaDeJSON(v.o);f.iaBruto=r.texto}
   else{if(!r.texto){falhaIA='A IA devolveu uma resposta vazia';break}f.iaTexto=r.texto;f.iaCortada=!!r.fim&&r.fim!=='stop'}
  }
  const ins=all('insumos');
  leit=fotos.map((f,i)=>lerTexto(f.texto,{insumos:ins,foto:i,extra:LAYOUT()?f.linhas:[]}));
  cons=consolidar(leit);const local=montarFicha(cons);
  const comJ=usarIA&&json?fotos.filter(f=>f.iaFicha):[],comT=usarIA&&!json?fotos.filter(f=>f.iaTexto):[];
  let ia=null;
  if(comJ.length)ia=juntarFichas(comJ.map(f=>f.iaFicha));
  else if(comT.length){
   const c=consolidar(comT.map((f,i)=>lerTexto(f.iaTexto,{insumos:ins,foto:i})));ia=montarFicha(c);
   cons.candidatos=[...new Set([...cons.candidatos,...c.candidatos])];cons.sugestoes=[...new Set([...cons.sugestoes,...c.sugestoes])];cons.fab=cons.fab||c.fab;
   if(comT.some(f=>f.iaCortada))ia.avisos.push('A transcrição da IA ficou cortada: confirme com o rótulo.');
  }
  comIA=!!ia;ficha=cruzar(local,ia);edit={};
  if(falhaIA)ficha.avisos.unshift('IA indisponível ('+falhaIA+'): só há a leitura do aparelho.');
  if(uso)ficha.avisos.unshift(`IA: ${uso.neurons} Neurons nesta fotografia · ${uso.neuronsHoje} de ${uso.limite} hoje.`);
  sel=cons.candidatos[0]||'';atualEx=null;catSel='';
  try{
   const teores=Object.fromEntries(Object.entries(ficha.campos).filter(([k,c])=>NUTK.includes(k)&&typeof c.valor==='number').map(([k,c])=>[k,c.valor]));
   const op={base:ficha.campos.teor?.valor||undefined,dens:typeof ficha.campos.dens?.valor==='number'?ficha.campos.dens.valor:undefined,estado:ficha.campos.estado?.valor||undefined};
   cands=sugerir(await fontesCatalogo(),fotos.map(f=>[f.texto,comIA?f.iaTexto||f.iaFicha?.campos.nome?.valor:''].join('\n')).join('\n'),{limite:5,teores,marcaPista:cons.fab,...op}).filter(c=>c.peso>=1).map(c=>({...c,cmp:comparar(teores,c.fonte,op)}));
  }catch(e){cands=[]}
  vFicha();
 }

 // ---- 2. ficha editável ----
 const existente=()=>sel?S.insumos.get(sel)||all('insumos').find(x=>x.id===sel):null;
 function colher(){frm.querySelectorAll('[data-c]').forEach(i=>{if(i.value!==''||i.dataset.t)edit[i.dataset.c]=i.value});   // vazio e não tocado: deixa o catálogo preencher
  
  frm.querySelectorAll('[data-sub]').forEach(i=>{edit['sub:'+i.dataset.sub]=i.checked})}
 // o campo tal como se apresenta: leitura, ou sugestão do catálogo escolhido (nunca com confiança elevada)
 function campo(k){
  const fonte=catSel?cands.find(x=>x.fonte.id===catSel)?.fonte:null;
  let c=ficha.campos[k];const cf=fonte&&NUTK.includes(k)?teorDaFonte(fonte,k):null;
  if(!c&&cf)c={...cf,origem:'catalogo'};
  else if(!c&&fonte&&k==='fab')c={valor:fonte.marca,estado:'duvidoso',nota:'marca da fonte do catálogo',orig:'',origem:'catalogo'};
  else if(c&&cf&&cf.valor!==''&&String(cf.valor)!==String(c.valor))c={...c,nota:(c.nota?c.nota+' · ':'')+'catálogo: '+txt(cf.valor)+' (o rótulo manda)'};
  return c;
 }
 // o que ainda falta confirmar antes de guardar: valores sem coincidência que iam ser gravados, e divergências
 function porConfirmar(ex){
  const r=[];
  for(const [,L] of GRUPOS)for(const [k] of L){
   if(k==='cat'||k==='comp'||(k==='nome'&&ex))continue;
   const c=campo(k);if(!c||(c.estado==='ok'&&c.origem==='ambos'))continue;
   if(ex&&!vazioV(ex[k])&&!edit['sub:'+k])continue;
   const v=String(edit[k]??(c.deduzido?'':txt(c.valor))).trim();
   if(c.origem==='diverge'?!edit['ok:'+k]&&!v:v&&!edit['ok:'+k])r.push(k);
  }
  return r;
 }
 function linha([k,rot,t,opc],ex){
  const c=campo(k);
  const prop=edit[k]!==undefined?edit[k]:(c?.deduzido?'':txt(c?.valor??'')),atual=ex?ex[k]:undefined;
  const vazio=vazioV(atual);
  const igual=!vazio&&String(atual).replace(',','.')===String(c?.valor??'').replace(',','.');
  const diverge=c?.origem==='diverge';
  const conflito=!vazio&&c&&(diverge||(c.valor!==''&&!igual));
  const estado=c?(diverge?'diverge':c.estado):'falta',[cl,tx]=BADGE[estado]||BADGE.falta;
  const entrada=t==='s'?`<select data-c="${k}">${opc.map(o=>`<option ${o===prop?'selected':''}>${esc(o)}</option>`).join('')}</select>`
   :t==='cat'?`<select data-c="cat">${catOpc().map(o=>`<option ${o===(edit.cat||cat)?'selected':''}>${esc(o)}</option>`).join('')}</select>`
   :`<input data-c="${k}" inputmode="${t==='n'?'decimal':'text'}" value="${esc(prop)}" ${k==='nome'&&ex?'disabled':''}>`;
  const sub=conflito?`<label class="rt-sub rt-conf"><input type="checkbox" data-sub="${k}" ${edit['sub:'+k]?'checked':''}> Substituir o valor da ficha (<b>${esc(txt(atual))}</b>)</label>`:!vazio&&!igual&&ex?`<span class="note">Ficha: <b>${esc(txt(atual))}</b> (mantém-se)</span>`:igual?'<span class="note">Já na ficha</span>':'';
  const origem=c?.deduzido?`<span class="note rt-orig">Fórmula comercial «${esc(c.orig)}»: sugestão <b>${esc(txt(c.valor))}</b>, não preenchida · ${esc(c.nota)}</span>`:c?.orig&&!diverge?`<span class="note rt-orig">«${esc(c.orig)}»${c.nota?' · '+esc(c.nota):''}</span>`:c?.nota?`<span class="note">${esc(c.nota)}</span>`:'';
  const escolha=diverge?`<div class="rt-esc">${[['local','Aparelho'],['ia','IA']].map(([m,n])=>`<button type="button" class="btn sm" data-esc="${k}" data-v="${esc(txt(c.opcoes[m].valor))}">${n}: ${esc(txt(c.opcoes[m].valor))}</button>`).join('')}<button type="button" class="btn sm" data-esc="${k}" data-v="">Deixar vazio</button></div>`:'';
  const pede=c&&!diverge&&k!=='comp'&&!(k==='nome'&&ex)&&!(c.estado==='ok'&&c.origem==='ambos')&&prop!=='';
  const conf=pede?`<label class="rt-conf rt-sub"><input type="checkbox" data-ok="${k}" ${edit['ok:'+k]?'checked':''}> Confirmo no rótulo</label>`:'';
  return `<div class="rt-row ${cl}"><label>${esc(rot)}${entrada}</label><span class="rt-b ${cl}">${tx}${c&&ORIGEM[c.origem]?' · '+ORIGEM[c.origem]:''}</span>${escolha}${origem}${conf}${sub}</div>`;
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
  <p class="note">${cons.fotos?cons.fotos+' fotografia'+(cons.fotos>1?'s':'')+' lida'+(cons.fotos>1?'s':'')+(comIA?' pelo aparelho e pela IA.':' só pelo aparelho.'):'Preenchimento à mão.'} <span class="rt-b rt-ok">coincidem</span> os dois leram o mesmo · <span class="rt-b rt-duv">confirmar</span> só um · <span class="rt-b rt-con">divergem</span> escolha. Confirme no rótulo; o que já está na ficha só muda se o autorizar.</p>
  <p class="note" id="rtPend" role="status"></p>
  <p class="note rt-info">${fotos.map((f,i)=>f.info?`Foto ${i+1}: orientação ${f.rot!=null?f.rot+'° (manual)':(f.rotAuto||0)+'° (automática)'}, ${f.info.tentativas.length} leitura${f.info.tentativas.length>1?'s':''}, ${Math.round(f.info.ms/100)/10} s`:'').filter(Boolean).join(' · ')}</p>
  ${ficha.avisos.map(a=>`<p class="note rt-aviso">⚠ ${esc(a)}</p>`).join('')}
  <label>Ficha do produto<select id="rtProd"><option value="">Novo produto</option>${insL.map(i=>`<option value="${esc(i.id)}" ${i.id===sel?'selected':''}>${esc(i.nome)}${cons.candidatos.includes(i.id)?' (reconhecido no rótulo)':''}</option>`).join('')}</select></label>
  <datalist id="rtSug">${sug}</datalist>
  ${seccaoCatalogo()}
  ${GRUPOS.map(([g,L])=>`<h3 class="rt-g">${esc(g)}</h3>${L.filter(([k])=>!(k==='cat'&&ex)).map(f=>linha(f,ex)).join('')}`).join('')}
  ${ficha.amb.length?`<h3 class="rt-g">Por classificar</h3>${ficha.amb.map((a,i)=>`<div class="rt-row rt-duv"><label>${esc(a.orig)}<select data-amb="${i}"><option value="">Não aplicar</option>${OX[a.k]?`<option value="ox">É o óxido ${OX[a.k]}: aplicar ao campo</option>`:''}<option value="el">É o elemento: só fica no registo</option></select></label><span class="rt-b rt-duv">confirmar</span><span class="note">${esc(a.nota)}</span></div>`).join('')}`:''}
  ${ficha.soltos.length?`<h3 class="rt-g">Só no registo do rótulo (não entram nos balanços)</h3><p class="note">${ficha.soltos.map(i=>esc(i.v0+' '+i.un0+' '+(i.k.endsWith('_el')?'de '+i.k.slice(0,-3).toUpperCase()+' (elemento, não é o óxido)':(ROTULOS[i.k]||i.k)+' '+(FORMAS[i.forma]||i.forma)))).join(' · ')}</p>`:''}
  ${seccaoEnriquecer()}
  <h3 class="rt-g">Texto reconhecido</h3>${fotos.map((f,i)=>`<details><summary>Fotografia ${i+1}</summary><pre class="rt-txt">${esc(f.texto)}</pre>${comIA&&(f.iaTexto||f.iaBruto)?`<p class="note">IA:</p><pre class="rt-txt">${esc(f.iaTexto||f.iaBruto)}</pre>`:''}</details>`).join('')}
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
  const conta=()=>{colher();const n=porConfirmar(existente()).length;$('#rtPend').textContent=n?n+(n>1?' campos':' campo')+' por confirmar antes de guardar.':''};
  // escrever um valor conta como confirmação desse campo; substituir o que já está na ficha exige sempre a caixa própria
  frm.querySelectorAll('[data-c]').forEach(i=>i.oninput=i.onchange=()=>{const k=i.dataset.c,ok=frm.querySelector(`[data-ok="${k}"]`);i.dataset.t=1;edit['ok:'+k]=i.value!=='';if(ok)ok.checked=i.value!=='';conta()});
  frm.querySelectorAll('[data-ok]').forEach(x=>x.onchange=()=>{edit['ok:'+x.dataset.ok]=x.checked;conta()});
  frm.querySelectorAll('[data-sub]').forEach(x=>x.onchange=conta);
  frm.querySelectorAll('[data-esc]').forEach(b=>b.onclick=()=>{const k=b.dataset.esc,i=frm.querySelector(`[data-c="${k}"]`);if(!i||i.disabled)return;i.value=b.dataset.v;i.dataset.t=1;edit['ok:'+k]=true;conta()});
  conta();
  frm.querySelectorAll('[data-amb]').forEach(s=>s.onchange=()=>{const a=ficha.amb[+s.dataset.amb];if(s.value!=='ox')return;
   const inp=frm.querySelector(`[data-c="${a.k}"]`);if(inp&&!inp.value){inp.value=txt(a.valor);inp.oninput()}else toast('O campo já tem valor: confirme-o à mão')});
  frm.onsubmit=e=>{e.preventDefault();guardar()};
 }

 // ---- 3. guardar: só o que está vazio, ou o que o utilizador autorizou a substituir ----
 async function guardar(){
  colher();const ex=existente(),novo={};
  const falta=porConfirmar(ex);
  if(falta.length){toast('Falta confirmar '+falta.length+(falta.length>1?' campos':' campo'));frm.querySelector(`[data-c="${falta[0]}"]`)?.closest('.rt-row').scrollIntoView({block:'center'});return}
  for(const [,L] of GRUPOS)for(const [k,,t] of L){
   if(k==='nome'||k==='cat'||k==='comp')continue;
   const bruto=String(edit[k]??'').trim();if(bruto==='')continue;
   const v=t==='n'?num(bruto):bruto;if(t==='n'&&v==null)continue;
   const atual=ex?.[k];
   if(atual===undefined||atual===null||atual===''||edit['sub:'+k])novo[k]=v;
  }
  const comp=String(edit.comp??'').trim()&&edit['ok:comp']?String(edit.comp).trim():composicao(ficha.campos,novo);
  if(comp&&(vazioV(ex?.comp)||edit['sub:comp']))novo.comp=comp;
  const nome=String(edit.nome||'').trim();
  if(!ex){
   if(!nome){toast('Escreva o nome comercial do produto');return}
   const igual=all('insumos').find(i=>fold(i.nome)===fold(nome));
   if(igual){toast('Já existe uma ficha com este nome: escolha-a em cima para a completar');return}
  }
  if(!Object.keys(novo).length&&ex&&!edit.enr&&!(catSel&&!(ex.catalogo||[]).some(x=>x.id===catSel))){toast('Nada novo para guardar nesta ficha');return}
  const rot={itens:cons.itens.map(i=>({k:i.k,forma:i.forma||'',v0:i.v0??null,un0:i.un0??null,base:i.base??null,orig:i.orig||'',estado:i.estado})),fotos:cons.fotos,data:today(),ia:comIA,origem:Object.fromEntries(Object.keys(novo).filter(k=>campo(k)?.origem).map(k=>[k,campo(k).origem]))};
  const rec={...(ex||{nome,cat:edit.cat||cat}),...novo};
  const fc=catSel?cands.find(x=>x.fonte.id===catSel)?.fonte:null;
  let enr=null;
  if(edit.enr&&DB?.importar){
   // só o que este rótulo deu e foi confirmado (ou coincidiu): valores antigos da ficha não passam por lidos
   const lido=k=>{const c=campo(k),v=num(edit[k]);return c&&v!=null&&(edit['ok:'+k]||(c.estado==='ok'&&c.origem==='ambos'))?v:null};
   const teores=Object.entries(NUT_FICHA).map(([c,k])=>[k,lido(k)]).filter(([,v])=>v!=null).map(([k,v])=>({campo:k,valor:v,orig:ficha.campos[k]?.orig||''}));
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
