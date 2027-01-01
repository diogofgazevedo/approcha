// Entrada rápida por frase.
// Sem IA e sem rede: a app já conhece as suas parcelas, os trabalhos que faz, os seus adubos e o
// catálogo DGAV, e isso chega para perceber frases como "hoje andei a gradar nas parcelas todas"
// ou "fiz tratamento com Score e Captana". Funciona no pomar sem cobertura, não custa nada e
// nunca inventa: o que não perceber fica por preencher e diz-se que ficou.
import {quantidadeDitada} from './unidades.js';
import {$,ALVOS,MOD,addD,esc,fdate,fn,num,pd,today,uid} from './util.js';
import {S,all,put} from './dados.js';
import {catByName,prodLib,prodSearch} from './tratamentos.js';
import {pname,render,toast} from './main.js';

const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
const pal=s=>fold(s).split(/[^a-z0-9]+/).filter(Boolean);
const MES=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const SEM=['domingo','segunda','terca','quarta','quinta','sexta','sabado'];

// ---- data -------------------------------------------------------------------
function dataDe(t){const d=dataAchada(t);return d||today()}
// Devolve null quando a frase não diz data nenhuma, para se poder herdar a da frase anterior.
function dataAchada(t){
 const f=' '+fold(t)+' ';
 if(/\bhoje\b|\besta manha\b|\besta tarde\b|\bagora\b/.test(f))return today();
 if(/\banteontem\b/.test(f))return addD(today(),-2);
 if(/\bontem\b/.test(f))return addD(today(),-1);
 let m=f.match(/\bha (\d{1,2}) dias?\b/);if(m)return addD(today(),-Math.min(60,+m[1]));
 m=f.match(/\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/);
 if(m){const y=m[3]?(m[3].length===2?2000+ +m[3]:+m[3]):+today().slice(0,4);
  const d=ymd(y,+m[2],+m[1]);if(d)return d>today()?ymd(y-1,+m[2],+m[1]):d}
 m=f.match(/\b(?:dia )?(\d{1,2}) de ([a-z]+)/);
 if(m){const mi=MES.findIndex(x=>x.startsWith(m[2].slice(0,3)));
  if(mi>=0){const y=+today().slice(0,4),d=ymd(y,mi+1,+m[1]);if(d)return d>today()?ymd(y-1,mi+1,+m[1]):d}}
 m=f.match(/\b(?:na |a )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/);
 if(m){const alvo=SEM.indexOf(m[1]);for(let i=1;i<=7;i++){const d=addD(today(),-i);if(pd(d).getDay()===alvo)return d}}
 m=f.match(/\bdia (\d{1,2})\b/);
 if(m){const n=new Date(),y=n.getFullYear(),d=ymd(y,n.getMonth()+1,+m[1]);
  if(d)return d>today()?ymd(y,n.getMonth(),+m[1])||d:d}
 return null;
}
function ymd(y,mo,d){if(!(mo>=1&&mo<=12&&d>=1&&d<=31))return null;
 const x=new Date(Date.UTC(y,mo-1,d));if(x.getUTCMonth()!==mo-1)return null;return x.toISOString().slice(0,10)}

// ---- parcelas ---------------------------------------------------------------
function parcelasDe(t){
 const P=all('parcelas'),f=' '+fold(t)+' ';
 if(!P.length)return{ids:[],todas:false};
 if(/\b(todas|todo o pomar|pomar todo|toda a exploracao|em todas)\b/.test(f))return{ids:P.map(p=>p.id),todas:true};
 const ids=[];
 for(const p of P){const n=fold(p.nome);if(!n)continue;
  const re=new RegExp('(^| )'+n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'( |$)');
  if(re.test(f))ids.push(p.id)}
 return{ids,todas:false};
}

// ---- produtos ---------------------------------------------------------------
// Só conta como produto o que bate certo com o nome inteiro de um produto da sua lista
// ou do catálogo DGAV. Assim não se confunde uma palavra qualquer com um fitofármaco.
// Palavras comuns que nunca são nome de produto.
const STOP=new Set(['hoje','ontem','anteontem','parcela','parcelas','todas','todos','pomar','fiz','fizemos',
 'andei','andava','estive','tratamento','tratamentos','tratei','apliquei','pulverizei','sulfatei','calda',
 'com','para','pela','pelo','nas','nos','numa','esta','este','essa','esse','aquela','dias','dia','horas',
 'hora','manha','tarde','noite','depois','antes','ainda','muito','muita','pouco','pouca','bem','mal','que',
 'porque','mas','tambem','entao','logo','agora','gradar','gradei','podar','podei','mondar','regar','reguei',
 'adubei','colhi','colheita','erva','arvores','arvore','folhas','frutos','fruta','litros','quilos','kilos']);
// Um nome só conta como produto se bater certo com a primeira palavra de um produto da sua lista
// ou do catálogo DGAV, deixando passar um plural ou uma letra a mais ("captana" -> "Captan").
function bate(a,b){if(a===b)return true;
 if(a.length<4||b.length<4)return false;
 return (a.startsWith(b)||b.startsWith(a))&&Math.abs(a.length-b.length)<=2}
function produtosDe(t){
 const out=[],vistos=new Set();
 const cands=[...new Set(pal(t).filter(w=>w.length>=4&&!STOP.has(w)&&!/^\d+$/.test(w)))];
 if(!cands.length)return out;
 const ver=(nome,subst,is)=>{const p1=fold(nome).split(' ')[0];if(!p1||p1.length<4)return false;
  if(!cands.some(c=>bate(c,p1)))return false;
  const k=fold(nome);if(vistos.has(k))return false;vistos.add(k);
  out.push({nome,subst:subst||'',is:is??''});return true};
 for(const l of prodLib())ver(l.nome,l.subst,catByName(l.nome,l.sid)?'':l.is);   // com ficha da DGAV, o IS vem dela ao escolher a praga
 for(const c of cands){let r=[];try{r=prodSearch(c)||[]}catch(e){}
  for(const x of r.slice(0,8))if(ver(x.nome,x.sub))break}
 return out;
}

// ---- praga ou doença --------------------------------------------------------
// Procura o nome corrente de cada inimigo da lista ALVOS (a parte antes do parêntesis),
// e também alguns nomes do dia a dia.
const APELIDO={'aranhico':'Aranhiço vermelho','aranhicos':'Aranhiço vermelho','acaro':'Aranhiço vermelho',
 'acaros':'Aranhiço vermelho','pulgao':'Afídeos','pulgoes':'Afídeos','afideos':'Afídeos',
 'cochonilha':'Cochonilha de S. José','mosca':'Mosca do Mediterrâneo','ceratitis':'Mosca do Mediterrâneo',
 'erwinia':'Fogo bacteriano (Erwinia amylovora)','fogo':'Fogo bacteriano (Erwinia amylovora)',
 'cancro':'Cancro / Nectria','nectria':'Cancro / Nectria','zeuzera':'Zeuzera','hoplocampa':'Hoplocampa'};
function alvoDe(t){
 const w=new Set(pal(t));
 for(const a of ALVOS){const base=fold(a.split('(')[0]);if(!base||base==='outro')continue;
  if(base.split(' ').every(x=>x.length>3&&w.has(x)))return a}
 for(const [k,v] of Object.entries(APELIDO))if(w.has(k))return v;
 return null;
}

// ---- quantidades ------------------------------------------------------------
const qtd=(t,re)=>{const m=fold(t).match(re);return m?num(m[1].replace(',','.')):null};
function numeros(t){return{
 kg:qtd(t,/([\d.,]+)\s*(?:kg|quilos?|kilos?)\b/),
 litros:qtd(t,/([\d.,]+)\s*(?:l|lt|litros?)\b(?!\s*\/\s*ha)/),
 calda:qtd(t,/([\d.,]+)\s*(?:l|lt|litros?)\s*(?:\/|por )\s*ha\b/),
 mm:qtd(t,/([\d.,]+)\s*mm\b/),
 horas:qtd(t,/([\d.,]+)\s*(?:h|horas?)\b/),
 ha:qtd(t,/([\d.,]+)\s*(?:ha|hectares?)\b/),
 pessoas:qtd(t,/([\d.,]+)\s*(?:pessoas|homens|trabalhadores)\b/),
 pc:qtd(t,/([\d.,]+)\s*%/)};
}

// ---- tipo de registo --------------------------------------------------------
// Cada entrada: [expressão, módulo, campos extra]. A ordem manda: a primeira que bate ganha.
const VERBOS=[
 [/\bgrad(ei|ar|a|ando)|gradagem|fres(ei|ar|a)|escarific|mobiliz(ei|acao)|lavr(ei|ar)/,'trabalhos',{tipo:'Mobilização do solo (gradar, fresar)'}],
 [/\bpod(ei|ar|a)\b|poda\b|podas\b/,'trabalhos',{tipo:'Poda'}],
 [/\bmond(ei|ar|a)\b|monda\b/,'trabalhos',{tipo:'Monda de frutos'}],
 [/\bcort(ei|ar|e)\b.{0,12}\berva|destrocad|rocei|rocar/,'trabalhos',{tipo:'Corte de erva / destroçador'}],
 [/\bherbicid/,'trabalhos',{tipo:'Aplicação de herbicida'}],
 [/\barmadilh/,'trabalhos',{tipo:'Montagem de armadilhas'}],
 [/\benxert/,'trabalhos',{tipo:'Enxertia'}],
 [/\bplant(ei|ar|acao)|retanch/,'trabalhos',{tipo:'Plantação / retancha'}],
 [/\bat(ei|ar)\b|amarr|conduz/,'trabalhos',{tipo:'Atar / conduzir'}],
 [/\brepar|arranj(ei|ar)|avari/,'trabalhos',{tipo:'Reparações'}],
 [/\bfertirrega|fertirreg(ei|uei)/,'fertirrega',{}],
 [/\badub(ei|ar|acao|o)\b/,'adubacoes',{}],
 [/\breg(uei|ar|a)\b|\bregas?\b/,'regas',{}],
 [/\bcolh(i|er|eita)|apanh(ei|ar)/,'colheita',{}],
 [/\bcalibr/,'calibres',{}],
 [/\b(vi|encontrei|apareceu|aparece|ha muit[ao]|detetei|sintomas?|ataque|lagartas?|pulg[ao]|manchas?)\b/,'registos',{}],
 [/\btrat(ei|ar|amento)|pulveriz|sulfat|apliqu(ei|ar)|calda\b/,'tratamentos',{}],
];

// Uma frase pode trazer duas coisas ("reguei o Casal e depois podei a Lameira").
// Parte-se nas pausas fortes e, no "e", só quando dos dois lados há mesmo um trabalho.
const temVerbo=s=>VERBOS.some(([re])=>re.test(fold(s)));
function segmentos(t){
 const fortes=String(t).split(/[.;!?\n]+|\be depois\b|\be tambem\b|\be ainda\b|\bdepois disso\b/i);
 const out=[];
 for(const parte of fortes){const p=parte.trim();if(!p)continue;
  const bits=p.split(/\s+e\s+/i);let cur=bits[0];
  for(let i=1;i<bits.length;i++){
   if(temVerbo(bits[i])&&temVerbo(cur)){out.push(cur.trim());cur=bits[i]}
   else cur+=' e '+bits[i]}
  if(cur.trim())out.push(cur.trim())}
 return out.length?out:[String(t).trim()];
}
// Frase -> registos prontos a guardar. Devolve sempre uma lista (pode ser vazia).
function lerFrase(txt){
 const t=String(txt||'').trim();if(!t)return[];
 const segs=segmentos(t),out=[];let hData=null,hIds=null;
 for(const seg of segs){const r=umRegisto(seg,t,segs.length>1,hData,hIds);
  if(!r.length)continue;
  const a=dataAchada(seg);if(a)hData=a;
  const pp=parcelasDe(seg);if(pp.ids.length)hIds=pp.ids;
  out.push(...r)}
 return out;
}
// Um pedaço de frase -> os registos que ele dá. Herda a data e as parcelas do pedaço anterior.
function umRegisto(txt,inteira,partida,hData,hIds){
 const t=String(txt||'').trim();if(!t)return[];
 const data=dataAchada(t)||hData||dataAchada(inteira)||today();
 const pz=parcelasDe(t);
 const ids=pz.ids.length?pz.ids:(pz.todas?pz.ids:(hIds||[]));
 const todas=pz.todas;
 const prods=produtosDe(t),N=numeros(t),alvo=alvoDe(t);
 let mid=null,extra={};
 for(const [re,m,ex] of VERBOS)if(re.test(fold(t))){mid=m;extra={...ex};break}
 if(prods.length)mid='tratamentos';                      // nomeou um produto: é tratamento
 if(mid==='colheita')mid=N.kg?'producoes':'trabalhos',extra=N.kg?{}:{tipo:'Colheita'};
 if(!mid)return[];
 const falta=[],base={data,notas:partida?t:inteira};
 if(!ids.length)falta.push('parcela');
 const campos={...base,...extra};
 if(mid==='tratamentos'){
  campos.estado='Realizado';
  campos.produtos=prods.map(p=>({nome:p.nome,subst:p.subst,dose:'',un:'',is:p.is}));
  if(prods.length){campos.produto=prods[0].nome;campos.substancia=prods[0].subst}
  if(N.calda)campos.calda=N.calda;
  if(N.ha)campos.area=N.ha;
  if(alvo)campos.alvo=alvo;else falta.push('inimigo');
  if(!prods.length)falta.push('produto');
  falta.push('dose');
 }
 if(mid==='regas'){if(N.mm)campos.mm=N.mm;if(N.horas)campos.horas=N.horas;
  if(N.mm==null&&N.horas==null)falta.push('quantidade')}
 if(mid==='trabalhos'){campos.estado='Feito';
  if(N.horas)campos.horas=N.horas;if(N.pessoas)campos.pessoas=N.pessoas}
 if(mid==='adubacoes'){
  const f=fold(t),q=quantidadeDitada({kgHa:qtd(t,/([\d.,]+)\s*(?:kg|quilos?|kilos?)\s*(?:\/|por\s+)ha\b/),lHa:N.calda,kg:N.kg,litros:N.litros,
   total:/\b(?:no total|ao todo|em total|total)\b/.test(f),parcelas:ids.length});
  if(q.qtd!=null)campos.qtd=q.qtd;if(q.un)campos.un=q.un;if(q.pedir)falta.push(q.pedir);
  falta.push('adubo')}
 if(mid==='fertirrega')falta.push('adubo e quantidade');
 // «colhi hoje» diz o dia da apanha; «entreguei» não
 if(mid==='producoes'){campos.kg=N.kg;campos.apanha=/\bentreg/.test(fold(t))?'':data}
 if(mid==='registos'){if(N.pc!=null)campos.nivel=N.pc;
  if(alvo)campos.alvo=alvo;else falta.push('praga ou doença')}
 const multi=['regas','adubacoes','trabalhos','registos','producoes','fertirrega'].includes(mid);
 const alvos=ids.length?ids:[''];
 const lista=(multi?alvos:[null]).map(pid=>({mid,falta:[...falta],
  campos:multi?{...campos,parcela:pid}:{...campos,parcelas:ids,parcela:ids[0]||''}}));
 return lista.map(r=>({...r,todas}));
}

import {carimbar} from './conformidade.js';
// ---- guardar ----------------------------------------------------------------
async function guardar(lista){
 let n=0;
 for(const r of lista){
  const o={...r.campos,id:uid(),frase:r.campos.notas};
  if(r.falta.length)o.rev=1;          // só fica marcado se faltar mesmo alguma coisa
  await put(r.mid,r.mid==='tratamentos'?carimbar(o):o);n++}
 return n;
}
// Registos que entraram por frase e ainda não foram completados.
function porCompletar(){
 const out=[];
 for(const mid of ['tratamentos','trabalhos','registos','regas','adubacoes','fertirrega','producoes'])
  if(S[mid])for(const x of all(mid))if(x.rev)out.push([mid,x]);
 return out.sort((a,b)=>(b[1].data||'').localeCompare(a[1].data||''));
}

// ---- interface --------------------------------------------------------------
const EXEMPLOS=['Hoje andei a gradar nas parcelas todas','Ontem fiz tratamento com Score e Captana','Reguei 3 horas na Lameira','Vi bichado na parcela de cima'];
function resumoDe(r){
 const m=MOD[r.mid],q=r.campos;
 const onde=q.parcela?pname(q.parcela):(q.parcelas?.length?q.parcelas.map(pname).join(', '):'sem parcela');
 const det=[q.tipo,q.alvo,q.produtos?.map(p=>p.nome).join(' + '),q.mm!=null?fn(q.mm,1)+' mm':null,
  q.horas!=null?fn(q.horas,1)+' h':null,q.kg!=null?fn(q.kg,0)+' kg':null].filter(Boolean).join(' · ');
 return `<b>${esc(m?.t||r.mid)}</b>${det?' · '+esc(det):''} · ${esc(onde)} · ${fdate(q.data)}`;
}
// ---- ditado por voz ---------------------------------------------------------
// Usa o reconhecimento de voz do próprio telemóvel ou navegador (Web Speech API), que é gratuito.
// Só ouve depois de um toque no botão e para ao terminar, cancelar, escrever, fechar ou sair da página.
// Na app instalada no iPhone o reconhecimento não funciona (WebKit 225298): fica o microfone do teclado.
const VOZ=()=>window.SpeechRecognition||window.webkitSpeechRecognition||null;
const temVoz=()=>!!VOZ()&&navigator.standalone!==true;
function ligarVoz(ta,ver){
 const B=$('#fzv'),E=$('#fzvs');if(!B||!temVoz())return()=>{};
 let rec=null,finais='',antes='';
 const estado=(t,cor)=>{E.textContent=t||'';E.style.color=cor||''};
 const botao=ouvir=>{const t=ouvir?'Parar de ouvir':'Ditar';B.setAttribute('aria-label',t);B.title=t;B.setAttribute('aria-pressed',ouvir);B.classList.toggle('ouvir',ouvir)};
 // Repõe o texto que havia antes do ditado, quando o ditado não deu nada.
 const repor=()=>{if(ta.value.trim()||!antes.trim())return false;ta.value=antes;ver();return true};
 // Corta a escuta já: o que ainda viesse a caminho não mexe no texto.
 const cancelar=()=>{if(!rec)return;const r=rec;rec=null;r.onstart=r.onresult=r.onerror=r.onend=null;try{r.abort()}catch(e){}botao(false);repor();estado('')};
 B.onclick=()=>{
  if(rec){// segundo toque: termina, aproveitando a última frase; antes de começar a ouvir, desiste
   if(!B.classList.contains('ouvir')){cancelar();return}
   botao(false);estado('A terminar…');try{rec.stop()}catch(e){cancelar()}return}
  let r;try{r=new (VOZ())()}catch(e){estado('Este aparelho não deixa ditar aqui.');return}
  rec=r;r.lang='pt-PT';r.continuous=true;r.interimResults=true;
  // Ditar outra vez recomeça a frase, para se poder corrigir; o texto de antes fica guardado.
  antes=ta.value;finais='';if(ta.value){ta.value='';ver()}
  estado('A pedir o microfone…');
  r.onstart=()=>{botao(true);
   estado(antes.trim()?'A ouvir — o que disser agora fica no lugar do texto anterior.':'A ouvir — fale como se estivesse a contar o que fez.')};
  r.onresult=e=>{let prov='';
   for(let i=e.resultIndex;i<e.results.length;i++){const x=e.results[i];
    if(x.isFinal)finais+=x[0].transcript+' ';else prov+=x[0].transcript}
   ta.value=(finais+prov).replace(/\s+/g,' ').trim();ver()};
  r.onerror=ev=>{cancelar();
   estado(ev.error==='not-allowed'||ev.error==='service-not-allowed'
    ?'Sem acesso ao microfone. Autorize-o nas definições do site (no iPhone, o Ditado também tem de estar ligado em Definições › Geral › Teclado) ou escreva a frase.'
    :ev.error==='no-speech'?'Não ouvi nada. Tente outra vez.'
    :ev.error==='network'?'O ditado precisa de rede. Sem rede, use o microfone do teclado.'
    :'Não consegui ouvir ('+ev.error+').','var(--alert)')};
  r.onend=()=>{const t=ta.value.trim();rec=null;botao(false);
   if(!t&&repor())estado('Não ouvi nada — ficou o texto de antes.');
   else estado(t?'Pronto. Confirme o que está escrito.':'')};
  try{r.start()}catch(e){cancelar();estado('Não consegui começar a ouvir.')}
 };
 return cancelar;
}
function openFrase(){
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2 class="diVoz"><small>Virgulino · Registo rápido</small>Dite ou escreva o que fez</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>
 <p class="note">Numa frase, como lhe sair — a escrever ou a ditar. A app percebe a data, as parcelas, os trabalhos e os produtos do catálogo, e guarda já o registo. O que faltar completa-se depois — fica marcado.</p>
 <textarea id="fz" rows="3" placeholder="Hoje andei a gradar nas parcelas todas" style="width:100%"></textarea>
 <div class="row" style="gap:6px;margin:8px 0;align-items:center">
  ${temVoz()?'<button type="button" class="btn" id="fzv" aria-pressed="false" aria-label="Ditar" title="Ditar" style="padding:10px;line-height:0"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>':''}
  <button type="button" class="btn sm" id="fzl">Limpar</button>
  <span id="fzvs" class="note" role="status" style="margin:0">${temVoz()?'':'Para ditar, use o microfone do teclado do telemóvel.'}</span></div>
 <div class="row" style="gap:6px;margin:8px 0">${EXEMPLOS.map((e,i)=>`<button type="button" class="btn sm" data-ex="${i}">${esc(e)}</button>`).join('')}</div>
 <div id="fzp"></div>
 <div class="row" style="margin-top:12px"><button type="button" class="btn p" id="fzg" disabled>Guardar</button><button type="button" class="btn" id="fzd" disabled>Guardar e completar</button></div>`;
 const F=$('#frm'),ta=$('#fz'),prev=$('#fzp'),bg=$('#fzg'),bd=$('#fzd');
 let lista=[];
 const ver=()=>{lista=lerFrase(ta.value);
  bg.disabled=bd.disabled=!lista.length;
  if(!ta.value.trim()){prev.innerHTML='';return}
  if(!lista.length){prev.innerHTML='<p class="note">Ainda não percebi o que foi feito. Diga o trabalho ("gradar", "podar", "reguei") ou o nome do produto.</p>';return}
  const falta=[...new Set(lista.flatMap(r=>r.falta))];
  prev.innerHTML=`<div class="tl">Vou guardar ${lista.length===1?'1 registo':lista.length+' registos'}</div>
   <div class="steps">${lista.slice(0,6).map(r=>`<div class="step"><span>${resumoDe(r)}</span></div>`).join('')}
   ${lista.length>6?`<div class="step"><span class="note" style="margin:0">… e mais ${lista.length-6}</span></div>`:''}</div>
   ${falta.length?`<p class="note" style="margin-top:8px">Fica por completar: <b>${falta.map(esc).join(', ')}</b>.</p>`:''}`};
  F.onsubmit=e=>e.preventDefault();
 const parar=ligarVoz(ta,ver),fim=new AbortController(),dlg=$('#dlg');
 const sair=()=>{if(document.hidden)parar()};
 ta.oninput=()=>{parar();ver()};   // escrever à mão manda: o ditado cala-se
 $('#fx').onclick=()=>{parar();dlg.close()};
 dlg.addEventListener('close',()=>{if(!dlg.open||!ta.isConnected){parar();fim.abort()}},{signal:fim.signal});
 document.addEventListener('visibilitychange',sair,{signal:fim.signal});
 window.addEventListener('pagehide',parar,{signal:fim.signal});
 $('#fzl').onclick=()=>{parar();ta.value='';ver();ta.focus()};
 F.querySelectorAll('[data-ex]').forEach(b=>b.onclick=()=>{parar();ta.value=EXEMPLOS[+b.dataset.ex];ver();ta.focus()});
 const grava=async abrir=>{const L=lista;if(!L.length)return;parar();bg.disabled=bd.disabled=true;
  const n=await guardar(L);$('#dlg').close();
  toast(n===1?'Registo guardado':n+' registos guardados');
  if(abrir)location.hash='#'+L[0].mid;else render()};
 bg.onclick=()=>grava(false);bd.onclick=()=>grava(true);
 $('#dlg').showModal();setTimeout(()=>ta.focus(),60);
}
export {temVoz,lerFrase,segmentos,dataAchada,temVerbo,porCompletar,openFrase,resumoDe,fold,dataDe,parcelasDe,produtosDe,numeros,alvoDe};
