// Entrada rápida por frase.
// Sem IA e sem rede: a app já conhece as suas parcelas, os trabalhos que faz, os seus adubos e o
// catálogo DGAV, e isso chega para perceber frases como "hoje andei a gradar nas parcelas todas"
// ou "fiz tratamento com Score e Captana". Funciona no pomar sem cobertura, não custa nada e
// nunca inventa: o que não perceber fica por preencher e diz-se que ficou.
import {quantidadeDitada} from './unidades.js';
import {dividir,JUNTO,parcsDe} from './partilha.js';
import {aReal} from './parcelas.js';
import {$,ALVOS,BBCH,MOD,addD,esc,fdate,fn,num,pd,today,uid} from './util.js';
import {S,all,putTodos} from './dados.js';
import {CAT,NUT,catByName,fertNut,loadCat,prodLib} from './tratamentos.js';
import {pname,render,toast} from './main.js';
import {abrirFicha,atualizaMaquina,regaDe} from './registos.js';
import {acompanhar,ativar,mexeu} from './memoria.js';

const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
const pal=s=>fold(s).split(/[^a-z0-9]+/).filter(Boolean);
const MES=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const SEM=['domingo','segunda','terca','quarta','quinta','sexta','sabado'];

// ---- data -------------------------------------------------------------------
function dataDe(t){const d=dataAchada(t);return d||today()}
// Devolve null quando a frase não diz data nenhuma, para se poder herdar a da frase anterior.
// `futuro`: numa frase sobre o que está por fazer, «segunda» e «dia 20» são os próximos.
const FUTURO=/\bamanha\b|\b(?:vai|vao|quero|queremos|faltam?|preciso|precisamos)(?: de)? \w+[aei]r\b|\b(?:vou|vamos|irei|iremos)\b|\b(?:tenho|temos) (?:de|que)\b|\bpara a semana\b|\bproxim[oa]\b|\bplane(?:ar|ado|ada|ei)\b/;
const FEITO=/\b\w{2,}(?:ei|ou|eu|iu|amos|emos|aram|eram|iram)\b|\b(?:vi|colhi|fiz|pus|andei)\b/;
const ehPlano=t=>FUTURO.test(fold(t));
function dataAchada(t,futuro=ehPlano(t)){
 const f=' '+fold(t)+' ';
 if(/\bdepois de amanha\b/.test(f))return addD(today(),2);
 if(/\bamanha\b/.test(f))return addD(today(),1);
 if(/\bhoje\b|\besta manha\b|\besta tarde\b|\bagora\b/.test(f))return today();
 if(/\banteontem\b/.test(f))return addD(today(),-2);
 if(/\bontem\b/.test(f))return addD(today(),-1);
 let m=f.match(/\bha (\d{1,2}) dias?\b/);if(m)return addD(today(),-Math.min(60,+m[1]));
 m=f.match(/\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/);
 if(m){const y=m[3]?(m[3].length===2?2000+ +m[3]:+m[3]):+today().slice(0,4);
  const d=ymd(y,+m[2],+m[1]);if(d)return !m[3]&&!futuro&&d>today()?ymd(y-1,+m[2],+m[1]):d}
 m=diaMes(f);
 if(m){if(m.y)return ymd(m.y,m.m,m.d);const y=+today().slice(0,4),d=ymd(y,m.m,m.d);if(d)return !futuro&&d>today()?ymd(y-1,m.m,m.d):d}
 if(dataMa(t))return null;
 m=f.match(/\b(?:na |a )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/);
 if(m){const alvo=SEM.indexOf(m[1]);for(let i=1;i<=7;i++){const d=addD(today(),futuro?i:-i);if(pd(d).getDay()===alvo)return d}}
 m=f.match(/\bdia (\d{1,2})\b/);
 if(m){const n=new Date(),y=n.getFullYear(),d=ymd(y,n.getMonth()+1,+m[1]);
  if(futuro){if(d&&d>=today())return d;const s=new Date(Date.UTC(y,n.getMonth()+1,1));return ymd(s.getUTCFullYear(),s.getUTCMonth()+1,+m[1])}
  if(d)return d>today()?ymd(n.getMonth()?y:y-1,n.getMonth()||12,+m[1])||d:d}
 if(/\bpara a semana\b|\bproxima semana\b/.test(f))return addD(today(),7);
 return null;
}
// «14 de maio», «14 de maio de 2025», «14 de maio de dois mil e vinte e cinco»
const DEZ={dez:10,vinte:20,trinta:30,quarenta:40,cinquenta:50},UNI={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9},TEEN={onze:11,doze:12,treze:13,catorze:14,quatorze:14,quinze:15,dezasseis:16,dezassete:17,dezoito:18,dezanove:19};
const NEXT='(?:(?:vinte|trinta|quarenta|cinquenta)(?: e (?:uma?|dois|duas|tres|quatro|cinco|seis|sete|oito|nove))?|'+Object.keys(TEEN).join('|')+'|dez|uma?|dois|duas|tres|quatro|cinco|seis|sete|oito|nove)';
const valE=s=>s.split(' e ').reduce((n,w)=>n+(DEZ[w]||TEEN[w]||UNI[w]||0),0);
const MESRE='(?:jan(?:eiro)?|fev(?:ereiro)?|mar(?:co)?|abr(?:il)?|maio?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)';
const DIAMES=new RegExp('\\b(\\d{1,2}|primeiro|'+NEXT+')[.ºo]? (?:de )?('+MESRE+')\\b(?:,? (?:de |do ano (?:de )?)?(\\d{4}|dois mil(?: e)?(?: '+NEXT+')?)\\b)?');
function diaMes(f){const m=f.match(DIAMES);if(!m)return null;
 const d=m[1]==='primeiro'?1:/^\d/.test(m[1])?+m[1]:valE(m[1]),y=!m[3]?0:/^\d/.test(m[3])?+m[3]:2000+valE(m[3].replace(/^dois mil(?: e)? ?/,''));
 return{d,m:MES.findIndex(x=>x.startsWith(m[2].slice(0,3)))+1,y,txt:m[0].trim()}}
// uma data que não existe no calendário («31/02/2027», «31 de abril»): diz-se, não se troca por outra
function dataMa(t){const f=' '+fold(t)+' ',m=f.match(/\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/),y0=+today().slice(0,4);
 if(m&&!ymd(m[3]?(m[3].length===2?2000+ +m[3]:+m[3]):y0,+m[2],+m[1])&&(m[3]||+m[2]>=1&&+m[2]<=12&&+m[1]>=29&&+m[1]<=31))return m[0].trim();
 const d=diaMes(f);return d&&!ymd(d.y||y0,d.m,d.d)?d.txt:''}
function ymd(y,mo,d){if(!(mo>=1&&mo<=12&&d>=1&&d<=31))return null;
 const x=new Date(Date.UTC(y,mo-1,d));if(x.getUTCMonth()!==mo-1)return null;return x.toISOString().slice(0,10)}

// ---- parcelas ---------------------------------------------------------------
const nomeP=p=>pal(p.nome).join(' ');
function parcelasDe(t){
 const P=all('parcelas').filter(p=>nomeP(p)),// «Vale Novo» não é também o «Vale»: um nome dentro de outro maior, no mesmo sítio, não conta
  acha=x=>{const T=' '+pal(x).join(' ')+' ',O=[];for(const p of P){const n=' '+nomeP(p)+' ';for(let i=T.indexOf(n);i>=0;i=T.indexOf(n,i+1))O.push({id:p.id,i,f:i+n.length})}
   const ok=new Set(O.filter(a=>!O.some(b=>b!==a&&b.i<=a.i&&b.f>=a.f&&b.f-b.i>a.f-a.i)).map(a=>a.id));return P.filter(p=>ok.has(p.id)).map(p=>p.id)};
 if(!P.length)return{ids:[],todas:false};
 // «em todas menos na Laje»: o que vem a seguir fica de fora. «Menos de 3 horas» não é isso.
 const f=fold(t),m=f.match(/\b(?:menos|exceto|excepto|salvo|tirando|sem ser)\s+(?=(?:n?[ao]s?|em|d[ao]s?)\s)/)||f.match(new RegExp('\\b(?:menos|exceto|excepto|salvo|tirando|sem ser)\\s+(?='+P.map(p=>pal(p.nome).join('[^a-z0-9]+')).join('|')+')')),fora=m?acha(f.slice(m.index)):[],a=fora.length?f.slice(0,m.index):f;
 const ids=acha(a).filter(i=>!fora.includes(i)),tudo=/\b(todas|todo o pomar|pomar todo|pomar inteiro|toda a exploracao)\b/.test(a)||!ids.length&&(/\btudo\b/.test(a)||fora.length>0);
 return tudo?{ids:P.map(p=>p.id).filter(i=>!fora.includes(i)),todas:!fora.length}:{ids,todas:false};
}
// «3000 kg na Encosta e 2000 na Laje»: cada quantidade com a sua parcela. Devolve uma frase por grupo, null se não há nada a
// separar, ou `{dubio}` quando há várias quantidades da mesma coisa e não se sabe de quem são.
const UNQ='kg|quilos?|kilos?|toneladas?|palotes?|horas?|h|mm|m3|m³|litros?|pessoas?|homens?|mulheres';
function reparte(t0){
 const t=semRelogio(t0),f=fq(t),cheio=m=>' '.repeat(m.length);
 let g=f.replace(/\b(?:dia )?\d{1,2} de (?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*(?: (?:de |do ano (?:de )?)?\d{4})?|\bdia \d{1,2}|\b\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?|\bha \d+ dias?|\b(?:recibo|fatura|guia|lote|talhao|n\.?[ºo]?|numero)\s*(?:n\.?[ºo]?\s*)?:?\s*\d+/g,cheio);
 const T=[];
 for(const p of all('parcelas')){const n=pal(p.nome).join('[^a-z0-9]+');if(!n)continue;for(const m of g.matchAll(new RegExp('(?<![a-z0-9])'+n+'(?![a-z0-9])','g')))T.push({p:p.nome,i:m.index,fim:m.index+m[0].length})}
 for(const x of T)if(x.p&&T.some(y=>y!==x&&y.i<=x.i&&y.fim>=x.fim&&y.fim-y.i>x.fim-x.i))x.fora=true;
 const P=T.filter(x=>!x.fora);for(const x of P)g=g.slice(0,x.i)+cheio(g.slice(x.i,x.fim))+g.slice(x.fim);
 const Q=[];
 g=g.replace(/\bdas? \d{1,2}(?:[h:]\d{2}|h| horas?)?(?: e meia)? (?:as|ate as|a) \d{1,2}(?:[h:]\d{2}|h| horas?)?(?: e meia)?/g,(m,i)=>{Q.push({i,fim:i+m.length,v:m,u:'horas',todo:true});return cheio(m)});
 for(const m of g.matchAll(new RegExp(NUM+'\\s*(?:('+UNQ+')(?![a-z0-9])(\\d{2})?( e meia\\b)?)?','g'))){
  const u=m[2],dep=g.slice(m.index+m[0].length);
  if(!u&&!/^\s*(?:n[ao]s?|em|d[ao]s?|,|e|$)(?:\s|$)/.test(dep))continue;
  if(u&&/^\s*(?:\/|por )\s*(?:ha|hectare)/.test(dep))return null;
  Q.push({i:m.index,fim:m.index+m[0].length,v:m[0].trim(),solto:!u&&/^\s*(?:n[ao]s?|em)\s/.test(dep),u:u?u.replace(/^(?:kilo|quilo)s?$/,'kg').replace(/^h$/,'hora').replace(/s$/,''):''})}
 for(const q of Q)q.u=q.u.replace(/s$/,'');
 if(Q.length<2)return null;
 const L=[...P,...Q].sort((a,b)=>a.i-b.i),G=[];for(const x of L){const k=x.p?'p':'q';G.at(-1)?.k===k?G.at(-1).l.push(x):G.push({k,l:[x]})}
 const np=G.filter(x=>x.k==='p').length,nq=G.length-np,us=Q.map(q=>q.u).filter(Boolean),rep=us.some((u,i)=>us.indexOf(u)!==i)||Q.some(q=>q.solto);
 if(np>=2&&np===nq){let u0='';const ini=L[0].i,fim=L.at(-1).fim,out=[];
  for(let k=0;k<G.length;k+=2){const[a,c]=[G[k],G[k+1]],q=a.k==='q'?a:c,p=a.k==='p'?a:c;u0=q.l.find(x=>x.u)?.u||u0;
   out.push(f.slice(0,ini)+' '+q.l.map(x=>x.v+(x.u?'':' '+u0)).join(' ')+' em '+p.l.map(x=>x.p).join(' e ')+' '+f.slice(fim))}
  return u0?out:null}
 return rep&&us.length?{dubio:true}:null;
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
// Um nome comum a vários produtos («Fungal A», «Fungal B») só escolhe um se a frase o disser por inteiro; senão fica o nome
// como foi dito, com `amb`: os que podem ser. Nunca entram todos, nem se escolhe o primeiro.
const nomeN=s=>pal(s).join(' ');
function produtosDe(t){
 const cands=[...new Set(pal(t).filter(w=>w.length>=4&&!STOP.has(w)&&!/^\d+$/.test(w)))];
 if(!cands.length)return [];
 const T=' '+nomeN(t)+' ',out=[],vistos=new Set(),p1=n=>pal(n)[0]||'';
 const meus=prodLib().map(l=>({nome:l.nome,subst:l.subst||'',is:catByName(l.nome,l.sid)?'':l.is??''}));   // com ficha da DGAV, o IS vem dela ao escolher a praga
 const dgav=(CAT?.list||[]).map(c=>({nome:c.nome,subst:c.subst||'',is:''}));
 for(const c of cands){
  const acha=L=>{const v=new Set();return L.filter(x=>p1(x.nome).length>=4&&bate(c,p1(x.nome))&&!v.has(fold(x.nome))&&v.add(fold(x.nome)))};
  let L=acha(meus);if(!L.length||!L.some(x=>T.includes(' '+nomeN(x.nome)+' '))){const D=acha(dgav);if(!L.length||D.some(x=>T.includes(' '+nomeN(x.nome)+' ')))L=D}
  if(!L.length)continue;
  const ditos=L.filter(x=>T.includes(' '+nomeN(x.nome)+' ')),cheios=ditos.filter(x=>!ditos.some(y=>y!==x&&(' '+nomeN(y.nome)+' ').includes(' '+nomeN(x.nome)+' ')));
  let esc=cheios.length?cheios:L.length===1?L:null;
  if(!esc){const pts=x=>pal(x.nome).slice(1).filter(w=>w.length>1&&T.includes(' '+w+' ')).length,mx=Math.max(...L.map(pts)),R=mx?L.filter(x=>pts(x)===mx):[];if(R.length===1)esc=R}
  if(!esc)esc=[{nome:c[0].toUpperCase()+c.slice(1),subst:'',is:'',amb:L.map(x=>x.nome)}];
  for(const x of esc)if(!vistos.has(fold(x.nome))){vistos.add(fold(x.nome));out.push({...x,pal:c})}
 }
 return out;
}

// ---- praga ou doença --------------------------------------------------------
// Procura o nome corrente de cada inimigo da lista ALVOS (a parte antes do parêntesis),
// e também alguns nomes do dia a dia.
const APELIDO={'bichados':'Bichado (Cydia pomonella)','psilas':'Psila (Cacopsylla pyri)','pedrada':'Pedrado (Venturia pirina)','zeuzeras':'Zeuzera','moscas':'Mosca do Mediterrâneo','cochonilhas':'Cochonilha de S. José','aranhico':'Aranhiço vermelho','aranhicos':'Aranhiço vermelho','acaro':'Aranhiço vermelho',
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
// «3.500» e «20 000» são milhares; «0.5» e «0,5» são decimais.
const NUM='(?<![\\d.,])(\\d{1,3}(?: \\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)*)';
const nPt=x=>{let v=String(x).replace(/ /g,'');if(/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(v))v=v.replace(/\./g,'');return num(v.replace(',','.'))};
const EXT={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,quinze:15,vinte:20};
const fq=t=>fold(t).replace(/\bmeio[- ]dia\b(?: e meia\b)?/g,m=>/meia/.test(m)?'12h30':'12h00').replace(/\bmeia[- ]noite\b(?: e meia\b)?/g,m=>/meia$/.test(m)?'00h30':'00h00')
 .replace(/\bao (?=12h[03]0)/g,'as ').replace(/\b(a|da) (?=00h[03]0)/g,(m,a)=>a==='a'?'as ':'das ').replace(/\bdo (?=12h[03]0)/g,'das ')
 .replace(/(?<!\d )(?<!\buma )\bhora e meia\b/g,'1 hora e meia').replace(/\bmeia tonelada\b/g,'500 kg').replace(/\b(?:uma )?tonelada e meia\b/g,'1500 kg').replace(/(\d(?:[\d.,]*\d)?) mil (?=(?:kg|quilos?|kilos?|litros?|l)\b)/g,(m,n)=>nPt(n)*1000+' ')
 .replace(new RegExp('\\b'+NEXT+'(?= (?:minutos?|min)\\b)','g'),m=>valE(m)).replace(/\b(um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte)(?= (?:horas?|pessoas?|homens?|mulheres|trabalhadores|palotes?|kg|quilos?|kilos?|litros?|toneladas?|mm|capturas?|e meia)\b)/g,m=>EXT[m]);
const qtd=(t,un)=>{const m=fq(t).match(new RegExp(NUM+un+(un?'( e mei[ao]\\b)?':'')));return m?nPt(m[1])+(un&&m.at(-1)&&/ e mei/.test(m.at(-1))?.5:0):null};
// «às 8h30» é uma hora do relógio, não são oito horas e meia de trabalho. «Das 8 às 11» fica: diz quanto durou.
const H='\\d{1,2}(?:\\s?[h:]\\s?\\d{2}|\\s?h(?:oras?)?(?!\\p{L}))?(?:\\s+e meia)?';
const RELOGIO=new RegExp(`((?<!\\p{L})das?\\s+${H}\\s+(?:até\\s+)?(?:[àáa]s?)\\s+${H})|(?<!\\p{L})(?:[àá]s?|pelas?)\\s+${H}|(?<!\\p{L})as\\s+\\d{1,2}\\s?[h:]\\s?\\d{2}`,'giu');
const semRelogio=t=>String(t).replace(RELOGIO,(m,dura)=>dura||' ');
// a hora a que começou: «comecei às 8h30», «das 8h30 às 10h», «às 8h30 reguei…». A hora a que acabou não serve de início
function horaDe(t){
 const f=fold(t),h=(a,b,c)=>+a<24&&(+b||0)<60?String(a).padStart(2,'0')+':'+(c?'30':String(b||0).padStart(2,'0')):'';
 let m=f.match(/\bdas? (\d{1,2})(?: ?[h:] ?(\d{2})?| horas?)?( e meia)? (?:as|ate as|a) \d/)||f.match(new RegExp(COMECA+'.*?\\bas? (\\d{1,2})(?: ?[h:] ?(\\d{2})?| horas?)?( e meia)?\\b'));
 if(m)return h(m[1],m[2],m[3]);if(new RegExp(ACABA).test(f))return '';
 const r=[...String(t).matchAll(RELOGIO)].find(x=>!x[1]);m=r&&fold(r[0]).match(/(\d{1,2})(?: ?[h:] ?(\d{2}))?.*?(e meia)?$/);return m?h(m[1],m[2],m[3]):''}
const COMECA='\\b(?:comecei|comecamos|comecou|iniciei|iniciamos|abri|abrimos|abriu|liguei|ligamos|ligou)\\b',ACABA='\\b(?:fechei|fechamos|fechou|desliguei|desligamos|desligou|acabei|acabamos|acabou|terminei|terminamos|terminou|parei|paramos)\\b';
// «3 horas e meia», «3h30», «meia hora», «45 minutos», «das 8 às 11»
// «das 9 à 1» são 4 horas; «das 20h às 6h» passa a meia-noite
// «01h00» e quem começa depois do meio-dia falam em relógio de 24 horas; «do dia seguinte» também
const entre=(m,seg)=>{const a=+m[1]+(m[3]?.5:(+m[2]||0)/60);let b=+m[4]+(m[6]?.5:(+m[5]||0)/60);if(a>=24||b>24)return null;if(seg)b+=24;else if(b<=a)b+=a>=12||/^0\d/.test(m[4])?24:12;if(b<=a)b+=12;return b>a&&b-a<24?Math.round((b-a)*100)/100:null};
function horasDe(t){
 let f=fq(t),seg=/\b(?:do|no) dia seguinte\b|\bda manha seguinte\b/.test(f),m=f.match(/\bdas? (\d{1,2})(?: ?[h:] ?(\d{2})?| horas?)?( e meia)? (?:as|ate as|a) (\d{1,2})(?: ?[h:] ?(\d{2})?| horas?)?( e meia)?/);
 if(m){const d=entre(m,seg);if(d)return d}
 m=f.match(new RegExp(COMECA+'.*?\\bas? (\\d{1,2})(?: ?[h:] ?(\\d{2})?| horas?)?( e meia)?(?![\\d:h]).*?'+ACABA+'.*?\\bas? (\\d{1,2})(?: ?[h:] ?(\\d{2})?| horas?)?( e meia)?'));
 if(m){const d=entre(m,seg);if(d)return d}
 f=fq(semRelogio(t));
 m=f.match(/(?<![\d.,])(\d+(?:[.,]\d+)?) ?(?:h|horas?)\b ?(?:(?:e )?(\d{1,2})(?: ?(?:m|min|minutos))?\b(?! ?(?:pessoas|homens|mulheres|kg|l\b|litros|mm|ha\b|%))|(e meia)\b|(e um quarto)\b)?/)||f.match(/(?<![\d.,])(\d+)h(\d{2})\b/);
 if(m)return Math.round((nPt(m[1])+(m[3]?.5:m[4]?.25:(+m[2]||0)/60))*100)/100;
 if(/\bmeia hora\b/.test(f))return .5;
 m=f.match(/(?<![\d.,])(\d+) ?(?:min|minutos)\b/);return m?Math.round(+m[1]/60*100)/100:null;
}
const PES='\\s*(?:pessoas|homens?|mulheres|trabalhadores)\\b';
const quantos=t=>{const m=fq(t).match(/\b(?:andamos|estivemos|eramos|fomos|andaram|estiveram|eram|foram) (\d{1,2})(?= (?:a|n[ao]s?|em)\b|$)/);return m?+m[1]:null};
function numeros(t){const ton=qtd(t,'\\s*(?:t|ton|toneladas?)\\b');return{
 kg:ton!=null?ton*1000:qtd(t,'\\s*(?:kg|quilos?|kilos?)\\b'),
 litros:qtd(t,'\\s*(?:l|lt|litros?)\\b(?!\\s*(?:\\/|por )\\s*(?:ha|hectares?)\\b)'),
 calda:qtd(t,'\\s*(?:l|lt|litros?)\\s*(?:\\/|por )\\s*(?:ha|hectares?)\\b'),
 mm:qtd(t,'\\s*mm\\b'),
 m3:qtd(t,'\\s*(?:m3|m³|metros? cubicos?)(?![a-z0-9])'),
 horas:horasDe(t),
 ha:qtd(t,'\\s*(?:ha|hectares?)\\b'),
 pessoas:qtd(t,PES)??quantos(t),
 palotes:qtd(t,'\\s*palotes?\\b'),
 euros:qtd(t,'\\s*(?:€|euros?\\b)'),
 pc:qtd(t,'\\s*(?:%|por cento\\b)')};
}
// Doses ditas na frase, ligadas ao produto: «Delan 0,5 kg por hectare», «200 ml por 100 litros de Score».
// Só se atribui o que não deixa dúvida; o resto fica por completar.
const UD={kg:'kg',quilo:'kg',quilos:'kg',g:'g',gr:'g',grama:'g',gramas:'g',l:'L',lt:'L',litro:'L',litros:'L',ml:'mL',mililitro:'mL',mililitros:'mL'};
const DOSE=NUM+'\\s*(kg|quilos?|gramas?|gr|g|litros?|lt|l|mililitros?|ml)\\s*(?:\\/|por|em|a cada|cada)\\s*(hectares?|ha|hectolitros?|hl|cem litros|100 ?(?:litros|l))\\b';
function dosesDe(t,prods){
 const f=fq(t),D=[];let resto=f;
 for(const m of f.matchAll(new RegExp(DOSE,'g'))){const v=nPt(m[1]),u=UD[m[2]],ha=/^ha|^hect?ar/.test(m[3]);if(u==='L'&&ha&&v>=100)continue;   // 800 L/ha é calda, não é dose
  D.push({v,un:u+(ha?'/ha':'/hL'),i:m.index,fim:m.index+m[0].length});resto=resto.replace(m[0],' ')}
 const P=prods.map(p=>({p,i:f.search(new RegExp('\\b'+p.pal+'\\b'))})).filter(x=>x.i>=0).sort((a,b)=>a.i-b.i),feito=new Map();
 for(const d of D){let a=P.find(x=>x.i>d.fim&&/^ (?:de|do|da) $/.test(f.slice(d.fim,x.i)))||P.filter(x=>x.i<d.i).at(-1)||(P.length===1&&D.length===1?P[0]:null);if(a)feito.set(a.p,feito.has(a.p)?null:d)}
 return {de:p=>feito.get(p)||null,resto};
}

// ---- tipo de registo --------------------------------------------------------
// Cada entrada: [expressão, módulo, campos extra]. A ordem manda: a primeira que bate ganha.
// Os verbos aceitam quem os fez: podei, podou, podámos, podaram, podar, a podar.
const V=r=>'\\b'+r+'(?:ei|ou|amos|aram|ar|ando)\\b';
const VERBOS=[
 [new RegExp(V('grad')+'|gradagem|\\bfres(?:ei|ou|ar|a)\\b|escarific|mobilizac|'+V('mobiliz')+'|'+V('lavr')),'trabalhos',{tipo:'Mobilização do solo (gradar, fresar)'}],
 [new RegExp(V('pod')+'|\\bpodas?\\b'),'trabalhos',{tipo:'Poda'}],
 [/\bcort\w+\b.{0,16}\b(?:ramos|rebentos|cancros?)\b/,'trabalhos',{tipo:'Poda'}],
 [new RegExp(V('mond')+'|\\bmondas?\\b'),'trabalhos',{tipo:'Monda de frutos'}],
 [/\bcort(ei|ou|amos|aram|ar|e)\b.{0,12}\berva|destrocad|\bro[cç](ei|ou|amos|aram|ar)\b/,'trabalhos',{tipo:'Corte de erva / destroçador'}],
 [/\bherbicid/,'trabalhos',{tipo:'Aplicação de herbicida'}],
 [/\b(?:tir|retir|recolh)\w+\b.{0,20}\barmadilh/,'trabalhos',{tipo:'Recolha de armadilhas'}],
 [/\barmadilh/,'trabalhos',{tipo:'Montagem de armadilhas'}],
 [/\benxert/,'trabalhos',{tipo:'Enxertia'}],
 [/\bplant(ei|ou|amos|aram|ar|acao)\b|retanch/,'trabalhos',{tipo:'Plantação / retancha'}],
 [/\bat(ei|ou|amos|aram|ar)\b|amarr|conduz/,'trabalhos',{tipo:'Atar / conduzir'}],
 [/\brepar|arranj(ei|ou|amos|aram|ar)|avari/,'trabalhos',{tipo:'Reparações'}],
 [/\b(?:apanh|junt|carreg|limp|queim)\w+\b.{0,12}\b(?:pedras?|lenha|ramos|varas|lixo|valas?)\b/,'trabalhos',{tipo:'Outro'}],
 [/\bfertirrega|fertirreg(ei|uei)/,'fertirrega',{}],
 [/\badub(ei|ou|amos|aram|ar|acao|o)\b/,'adubacoes',{}],
 [/\breg(uei|ou|amos|aram|ar|a)\b|\bregas?\b/,'regas',{}],
 [/\b(?:mandei|mandamos|levei|levamos|enviei|enviamos)\b.*\b(?:peras?|fruta|palotes?|cargas?|cooperativa|central)\b/,'entrega',{}],
 [/\bentreg(uei|ou|amos|aram|ar|a)\b/,'entrega',{}],
 [/\bcolh(i|eu|emos|eram|er|eita)\b|apanh(ei|ou|amos|aram|ar)\b|\bpalotes?\b/,'colheita',{}],
 [/\bcalibr|\b(?:frutos?|peras?)\b.*\d ?mm\b/,'calibres',{}],
 [/\b(vi|vimos|encontrei|apareceu|aparece|ha muit[ao]|detetei|sintomas?|ataque|lagartas?|pulg[ao]|manchas?)\b/,'registos',{}],
 [/\btrat(ei|ou|amos|aram|ar|amento)|pulveriz|sulfat(ei|ou|amos|aram|ar)\b|apliqu(ei|ar)|aplic(ou|amos|aram|ar)\b|calda\b/,'tratamentos',{}],
];
// O que aconteceu no pomar sem ser trabalho: granizo, geada, análises…
const OCORR=[['Granizo',/\bgraniz|\bsaraiv/],['Geada',/\bge(?:ou|ada|adas)\b/],['Vento forte',/\bvento forte|\bventania|\bvendaval|\btemporal/],['Alagamento',/\balag|\binund/],
 ['Análise de solo',/\banalises? .{0,12}\b(?:solo|terra)/],['Análise foliar',/\banalises? .{0,12}\b(?:folha|foliar)/],['Análise de água',/\banalises? .{0,12}\bagua/],['Roubo ou estragos',/\broub|\bjavali|\bcoelhos?\b/]];
// uma rede ou um seguro contra o granizo não é granizo que caiu
const ocDe=f=>{const g=f.replace(/\b(?:redes?|seguros?|telas?|canh\w+)\b.{0,25}\b(?:graniz\w+|gead\w+)|\b(?:anti|contra)[ -]*(?:[oa] )?(?:graniz\w+|gead\w+)/g,' ');return OCORR.find(([,re])=>re.test(g))?.[0]};
// ---- o que não aconteceu, ou não se sabe ------------------------------------
// Antes de dar uma frase como feita: se nega, prevê ou duvida, fica o texto como nota e não se cria operação nenhuma.
const NEGA=/\b(?:nao|nunca|nem|jamais)\b|\b(?:esqueci|esqueceu|esquecemos)\b|\b(?:deixei|deixou|deixamos) de\b|\b(?:adiei|adiou|adiamos|cancelei|cancelou|cancelamos|desisti|desistimos|evitei|faltou|faltaram)\b|\bem vez de\b|\b(?:sem|por) (?:podar|regar|tratar|adubar|mondar|colher|aplicar|cortar)\b/;
const INCERTO=/\b(?:talvez|se calhar|acho|achamos|julgo|julgamos|penso|creio|suponho|pareceu?|parecem|pareceram|provavel\w*|possivel\w*|duvido|deve ter|devem ter|dizem|disseram|disse que|ouvi dizer|consta que|suspeit\w+|desconfi\w+|queria|queriamos|devia|deviamos|gostava|era para|estava para|tentei|tentamos|sera que)\b|\b(?:ia|iamos) \w+[aei]r\b|\bquase (?:caiu|houve|geou)\b|\bse (?:nao )?(?:chover|houver|cair|vier|der|estiver|tiver|for|puder)\b/;
const PREVE=/\b(?:previs\w+|preve|preveem|meteorologia|ipma)\b|\b(?:risco|alerta|aviso|ameaca|perigo|hipotese|possibilidade|probabilidade)s?\b.{0,12}\bde\b|\b(?:vai|vao|deve|devem|pode|podem|podera)\b/;
const NAOVI=/\b(?:nao|nem) (?:se )?(?:vi|vimos|viu|ve|ha|havia|tem|tinha|encontrei|encontramos|encontrou|apareceu|apareceram|detetei|detetamos|apanhei)\b/;
// '' = pode ser um registo; 'naovi' = observação sem sintomas; 'nega' = não se fez; 'duvida' = por confirmar
function duvidaDe(t){
 // o porquê não muda o que se fez: «tratei a Encosta porque não choveu»
 const f=fold(t).replace(/\bnao so\b/g,' ').replace(/\b(?:porque|pois|ja que|visto que|quando|enquanto|embora|apesar de)\b[^,;]*/g,' ');
 const op=VERBOS.find(([re])=>re.test(f))?.[1],faz=op&&op!=='registos',oc=ocDe(f);
 if(/\?\s*$/.test(t)||INCERTO.test(f))return 'duvida';
 if(alvoDe(t)&&/\best(?:a|ao|ava|avam) limp[ao]s?\b/.test(f)&&!faz)return 'naovi';
 const nv=NAOVI.test(f);
 if(NEGA.test(f)){const resto=f.replace(NAOVI,' '),feito=FEITO.test(nv?resto:f.replace(/\b(?:nao|nunca|nem)(?: \w+){1,2}/,' '));
  if(nv&&!oc&&!(faz&&feito)&&(alvoDe(t)||/\b(?:nada|sintomas?|sinais|pragas?|doencas?|lagartas?|manchas?|ataques?|insetos?|capturas?)\b/.test(f)))return 'naovi';
  return feito?'duvida':'nega'}
 if(!(faz&&(FEITO.test(f)||ehPlano(t)))&&PREVE.test(f))return 'duvida';
 return oc&&!faz&&(ehPlano(t)||(dataAchada(t)||'')>today())?'duvida':''}
// Máquinas: só quando a frase fala de uma máquina e de a tratar («cortei a erva com o destroçador» é trabalho)
const MAQ=/\b(?:trator|tractor|pulverizador|atomizador|rocadora|motorrocadora|destrocador|reboque|carrinha|bomba|motor|maquinas?|alfaia|fresa|plataforma|contador|filtros?|pneus?|bateria|gasoleo|gasolina)\b/;
const MAQT=[['Abastecimento',/\bgasoleo|\bgasolina|\babastec/],['Avaria ou reparação',/\bavari|\brepar|\barranj|\bpartiu/],['Limpeza ou calibração',/\blimp|\blav(?:ei|ou|amos|ar)\b|\bcalibr/],['Revisão',/\boleo|\bfiltros?\b|\brevis|\bpneus?\b|\bbateria/],['Leitura do contador',/\bcontador/]];
function maquinaDe(t){const w=new Set(pal(t)),E=all('equipamentos'),pe=E.filter(e=>pal(e.nome).length&&pal(e.nome).every(x=>w.has(x)));if(pe.length===1)return pe[0].nome;
 const pt=E.filter(e=>pal((e.tipo||'')+' '+e.nome).some(x=>x.length>4&&w.has(x)));return pt.length===1?pt[0].nome:''}
// Adubos pelo nome: primeiro os da sua lista, depois os nomes correntes.
const ADUBO=/\b((?:nitrato|sulfato|cloreto|fosfato) de (?:calcio|potassio|magnesio|amonio|amonia)|nitromagnesio|superfosfato|ureia|calcario|estrume|composto organico|materia organica)\b/;
function aduboDe(t){
 const T=' '+pal(t).join(' ')+' ',L=all('insumos').filter(x=>pal(x.nome).length&&pal(x.nome)[0].length>=4&&T.includes(' '+pal(x.nome).join(' ')+' ')).sort((a,b)=>b.nome.length-a.nome.length);
 if(L.length)return L[0].nome;const m=fold(t).match(ADUBO)||fold(t).match(/\b(?:pus|pusemos|deitei|deitamos|espalhei|espalhamos|apliquei|aplicamos)\b.{0,16}\b(calcio|boro|zinco|magnesio|potassio|azoto|ferro)\b/);if(!m)return '';
 const i=fold(t).indexOf(m[1]),o=String(t).replace(/\s+/g,' ').trim().slice(i,i+m[1].length);return fold(o)===m[1]?o[0].toUpperCase()+o.slice(1):m[1]}
// estado fenológico dito pelo nome: «plena floração», «queda das pétalas»
const FENOS=BBCH.map(x=>[x,fold(x.replace(/^[A-K]\d? – /,'').split(/[(,]/)[0])]).filter(([,n])=>n.length>7&&n!=='pos-colheita').sort((a,b)=>b[1].length-a[1].length);
const fenoDe=t=>FENOS.find(([,n])=>fold(t).includes(n))?.[0]||'';
// «mondei com a Ana»
const comQuem=t=>{const m=String(t).match(/\bcom\s+[oa]\s+(\p{Lu}\p{L}+(?:\s+e\s+(?:[oa]\s+)?\p{Lu}\p{L}+)*)/u);return m?m[1].replace(/\s+e\s+[oa]\s+/g,' e '):''};
// quem fez: «O Zé trabalhou», «o Rui e a Ana podaram». Só nomes com maiúscula que não sejam uma parcela.
function quemDe(t){const m=String(t).match(/(?:^|[\s,])[OoAa]s?\s+(\p{Lu}\p{L}+(?:(?:\s+e|,)\s+(?:[oa]\s+)?\p{Lu}\p{L}+)*)\s+(?:\p{Ll}+(?:ou|eu|iu|aram|eram|iram)|esteve|estiveram|fez|fizeram)\b/u);
 return m&&!all('parcelas').some(p=>fold(p.nome)===fold(m[1]))?m[1].replace(/\s+e\s+[oa]\s+/g,' e '):''}
const GASTO=[['Combustível',/gasoleo|gasolina|combustivel/],['Mão de obra',/jorna|pessoal|mao de obra|salario|ordenado|trabalhador|\bpoda\b|\bmonda\b|\bapanha\b|colheita/],['Peças e reparações',/pecas?\b|repar|oficina|arranj|pneu|filtro|oleo/],['Energia e água',/\bluz\b|eletric|\bagua\b/],['Seguros e impostos',/seguro|imposto|\biuc\b/]];
// Frases que se percebem mas não são um registo daqui: diz-se onde se fazem, em vez de as guardar mal.
function dicaDe(t){const f=fold(t);
 if(/\bchov(eu|ido)|\bchuva\b/.test(f))return 'A chuva já vem das estações: não precisa de a apontar. Veja-a em Meteorologia.';
 if(/\bcomprei|\bcompramos|\bchegou|\bfatura\b/.test(f))return 'Uma compra de produtos entra em Stock › Dar entrada de uma fatura. Assim soma ao armazém e fica com o preço.';
 return ''}

// Uma frase pode trazer duas coisas ("reguei o Casal e depois podei a Lameira").
// Parte-se nas pausas fortes e, no "e", só quando dos dois lados há mesmo um trabalho.
const temVerbo=s=>VERBOS.some(([re])=>re.test(fold(s)));
function segmentos(t){
 const fortes=String(t).split(/(?<!\d)[.]|[.](?!\d)|[;!\n]+|(?<=\?)|\be depois\b|\be tambem\b|\be ainda\b|\bdepois disso\b/i);
 const out=[];
 // «podei a Encosta mas não a Laje», «reguei, acho que 3 horas»: o que se nega ou se duvida separa-se do que se fez
 const V=new RegExp('\\s*(?:,|\\be\\b|,?\\s*\\bmas\\b)\\s*(?=(?:\\S+\\s+){0,1}?(?:não|nao|nunca|acho|talvez|se calhar|parece)(?![\\p{L}]))','iu');
 const partes=fortes.flatMap(p=>{const L=[];for(const s of p.split(V)){
   // «não tratei a Encosta, tratei a Laje»
   const c=/^\s*(?:ainda |hoje |ontem )?(?:não|nao|nunca)\s/iu.test(s)?s.split(/,\s*(?:mas\s+)?|\s+mas\s+/i):[s];let cur=c[0];
   for(const x of c.slice(1))temVerbo(x)&&FEITO.test(fold(x))&&!NEGA.test(fold(x))?(L.push(cur),cur=x):cur+=', '+x;L.push(cur)}return L});
 for(const parte of partes){const p=parte.trim();if(!p)continue;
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
function umRegisto(txt,inteira,partida,hData,hIds,solto=false){
 const t=String(txt||'').trim();if(!t)return[];
 const duvida=solto?'':duvidaDe(t);if(duvida&&duvida!=='naovi')return[];
 let dubio=/\b\d+ ou \d+\b/.test(fq(t));
 if(!solto&&!produtosDe(t).length){const G=reparte(t);
  if(Array.isArray(G)){const d=dataAchada(t)||hData,quem=quemDe(t);return G.flatMap(g=>umRegisto(g,inteira,partida,d,null,true)).map(r=>{r.campos.notas=partida?t:inteira;if(quem&&r.mid==='trabalhos')r.campos.quem=quem;return r})}
  dubio=dubio||!!G?.dubio}
 const f=fold(t),dita=dataAchada(t),herda=hData||dataAchada(inteira)||today();
 // «Colhi 200 kg. Amanhã vou podar»: o que já se fez não herda a data do que está por fazer
 const data=dita||(herda>today()&&!ehPlano(t)&&FEITO.test(f)?today():herda);
 // o que ainda vai ser feito nunca fica como feito
 const plano=ehPlano(t)||data>today();
 const pz=parcelasDe(t),ids=pz.ids.length?pz.ids:(hIds||[]),todas=pz.todas;
 const prods=produtosDe(t),N=numeros(t),alvo=alvoDe(t),adubo=aduboDe(t),feno=fenoDe(t);
 let mid=null,extra={};
 for(const [re,m,ex] of VERBOS)if(re.test(f)){mid=m;extra={...ex};break}
 if(dubio)N.kg=N.palotes=N.horas=N.mm=N.m3=N.pessoas=null;
 const oc=ocDe(f),mq=MAQ.test(f)&&MAQT.find(([,re])=>re.test(f))?.[0];
 const pagou=N.euros!=null&&/\bpag(uei|ou|amos|aram|ar)\b|\bcomprei\b|\bdespesas?\b|\bcustou\b|\bgastei\b/.test(f);
 const ehMaq=!duvida&&mq&&!(mq==='Abastecimento'&&N.litros==null&&N.euros!=null)&&!(mq==='Limpeza ou calibração'&&/\bcalibre\b/.test(f));
 if(ehMaq){mid='maquinas';const porL=/(?:€|euros?) ?(?:o|por|\/|cada|ao) ?(?:l|litro)\b/.test(f);const c=qtd(t,'\\s*(?:h|horas?) (?:no|do|de) (?:conta|contador|trabalho)')??(/\bcontador\b/.test(f)?qtd(f.slice(f.indexOf('contador')),''):null);
  extra={tipo:mq,maquina:maquinaDe(t),...(c!=null?{horas:c}:{}),...(mq==='Abastecimento'&&N.litros!=null?{litros:N.litros}:{}),...(N.euros!=null?porL?N.litros!=null?{custo:Math.round(N.euros*N.litros*100)/100}:{}:{custo:N.euros}:{})}}
 else if(oc&&!pagou&&!prods.length&&(!mid||mid==='registos'||/^Análise/.test(oc))){mid='ocorrencias';extra={tipo:oc,...(N.pc!=null?{estragos:N.pc}:{})}}
 else if(prods.length&&!/\bcomprei|\bcompramos|\bchegou/.test(f))mid='tratamentos';     // nomeou um produto: é tratamento
 else if(prods.length)return[];                                                       // compra de um produto: é do stock
 else if(adubo&&pagou)return[];
 else if(adubo&&(!mid||mid==='tratamentos'))mid='adubacoes';
 else if(pagou&&!(mid==='trabalhos'&&/\bcustou\b|\bgastei\b/.test(f))){mid='despesas';extra={tipo:GASTO.find(([,re])=>re.test(f))?.[0]||'Outra',valor:N.euros}}
 // «vi 3 bichados na armadilha» é uma contagem; «troquei as armadilhas» é um trabalho
 let capt=null;
 if(duvida==='naovi'){mid='registos';extra={};if(/\barmadilh|\bferomona/.test(f))capt=0}
 else if(/\barmadilh|\bferomona/.test(f)&&!/\b(?:mont|coloq|coloc|pus|pusemos|troq|troc|mud|instal|renov|retir|tirei)/.test(f)){
  const m=fq(t).replace(/\bdia \d+|\bha \d+ dias?|\d+[\/-]\d+\S*|armadilhas? (?:n\S* )?\d+/g,' ').match(/(?<![\d.,])(\d+)\b(?!\s*(?:h|horas?|armadilhas?|kg|l)\b)/);
  if(m||/\b(?:nenhum|nenhuma|nada|sem capturas|vazia)\b/.test(f)){capt=m?+m[1]:0;mid='registos';extra={}}}
 if(mid==='entrega'||mid==='colheita'){const fruta=N.kg!=null||N.palotes!=null||mid==='entrega';
  extra=fruta?{}:{tipo:'Colheita'};mid=fruta?'producoes':'trabalhos'}
 if(!mid&&feno)mid='registos';
 if(!mid)return[];
 const ma=dita?'':dataMa(t)||(!hData&&dataMa(inteira)||'');
 const geral=['despesas','maquinas','ocorrencias'].includes(mid)||mid==='trabalhos'&&['Reparações','Outro'].includes(extra.tipo);   // pode não ser de parcela nenhuma
 const falta=[],base={data,notas:partida?t:inteira};
 if(ma)falta.push(`data («${ma}» não existe)`);else if(plano&&!dita&&!hData)falta.push('data');
 if(!ids.length&&!geral)falta.push('parcela');
 // só os trabalhos e os tratamentos se planeiam: uma rega ou uma colheita por fazer fica como trabalho planeado
 if(plano&&!['trabalhos','tratamentos','despesas','fertirrega'].includes(mid)){extra={tipo:mid==='producoes'?'Colheita':'Outro'};mid='trabalhos'}
 const campos={...base,...extra};
 if(mid==='tratamentos'){
  campos.estado=plano?'Planeado':'Realizado';
  const D=dosesDe(t,prods);
  campos.produtos=prods.map(p=>{const d=D.de(p);return{nome:p.nome,subst:p.subst,dose:d?d.v:'',un:d?d.un:'',is:p.is}});
  if(prods.length){campos.produto=prods.map(p=>p.nome).join(' + ');campos.substancia=prods[0].subst}
  for(const p of prods)if(p.amb)falta.push('qual o '+p.nome+' ('+p.amb.slice(0,3).join(', ')+(p.amb.length>3?', …':'')+')');
  // o volume total só quando a frase o diz: «gastei 3000 litros», «3000 litros de calda»
  const L=qtd(D.resto,'\\s*(?:l|lt|litros?)\\b(?!\\s*(?:\\/|por )\\s*(?:ha|hectares?)\\b)'),total=L!=null&&(/\bgast|\bcalda\b|\bagua\b/.test(f)||L>=100)?L:null;
  const rate=N.calda>=100?N.calda:null,ar=ids.map(i=>+aReal(S.parcelas.get(i))||0),soma=ar.length&&ar.every(v=>v>0)?Math.round(ar.reduce((a,b)=>a+b,0)*1e4)/1e4:null,area=N.ha||soma;
  if(area)campos.area=area;
  if(total){campos.caldaTotal=total;if(area)campos.calda=Math.round(total/area*100)/100}
  else if(rate){campos.calda=rate;if(area)campos.caldaTotal=Math.round(rate*area*100)/100}
  else if(!plano)falta.push('litros gastos');
  if(alvo)campos.alvo=alvo;else falta.push('inimigo');
  if(!prods.length)falta.push('produto');
  if(!prods.length||prods.some(p=>!D.de(p)))falta.push('dose');
  if(feno)campos.estadoFen=feno;
 }
 if(mid==='regas'){if(N.mm!=null)campos.mm=N.mm;if(N.m3!=null)campos.m3=N.m3;if(N.horas)campos.horas=N.horas;const h=horaDe(t);if(h)campos.hora=h;
  if(N.mm==null&&N.m3==null&&N.horas==null)falta.push(h?'duração':'quantidade')}
 if(mid==='trabalhos'){campos.estado=plano?'Planeado':'Feito';
  const h=horaDe(t);if(h)campos.hora=h;
  if(N.horas)campos.horas=N.horas;else if(new RegExp(COMECA).test(f)&&h)falta.push('horas');if(N.pessoas)campos.pessoas=N.pessoas;
  const q=quemDe(t)||comQuem(t);if(q)campos.quem=q;if(N.euros!=null)campos.custo=N.euros;
  // «8 horas com 3 pessoas» tanto são 8 como 24: não se adivinha; «6 horas cada» são as de cada um
  if(N.horas&&N.pessoas>1&&/\bcada(?! (?:parcela|pomar))\b/.test(f))campos.horas=Math.round(N.horas*N.pessoas*100)/100;
  else if(!N.horas&&/\bo dia todo\b|\btodo o dia\b|\bde manha a noite\b/.test(f))falta.push('horas');
  else if(N.horas&&N.pessoas>1&&!/\bno total\b|\bao todo\b/.test(f))falta.push('horas (são de cada pessoa ou de todas?)')}
 if(mid==='adubacoes'){
  const q=quantidadeDitada({kgHa:qtd(t,'\\s*(?:kg|quilos?|kilos?)\\s*(?:\\/|por\\s+)(?:ha|hectares?)\\b'),lHa:N.calda,kg:N.kg,litros:N.litros,
   total:/\b(?:no total|ao todo|em total|total)\b/.test(f),parcelas:ids.length});
  if(q.qtd!=null)campos.qtd=q.qtd;if(q.un)campos.un=q.un;if(q.pedir)falta.push(q.pedir);
  if(adubo)campos.adubo=adubo;else falta.push('adubo')}
 if(mid==='fertirrega'){campos.estado=plano?'Planeado':'Realizado';
  const q=quantidadeDitada({kgHa:qtd(t,'\\s*(?:kg|quilos?|kilos?)\\s*(?:\\/|por\\s+)(?:ha|hectares?)\\b'),lHa:qtd(t,'\\s*(?:l|lt|litros?)\\s*(?:\\/|por\\s+)(?:ha|hectares?)\\b'),kg:N.kg,litros:N.litros,total:/\b(?:no total|ao todo|em total|total)\b/.test(f),parcelas:1}),
   ar=ids.map(i=>+aReal(S.parcelas.get(i))||0),l=all('insumos').find(x=>fold(x.nome)===fold(adubo));
  if(ar.length&&ar.every(v=>v>0))campos.area=Math.round(ar.reduce((a,b)=>a+b,0)*1e4)/1e4;if(N.horas)campos.horas=N.horas;
  if(adubo){campos.adubo=adubo;campos.adubos=[{nome:adubo,...(l?{pid:l.id}:{}),q:q.un?q.qtd:null,un:q.un?(/ha$/.test(q.un)?q.un:q.un+' (total)'):'kg/ha'}]}else falta.push('adubo');
  if(!q.un)falta.push(q.pedir||'quantidade')}
 if(mid==='despesas'&&plano)campos.estado='Planeado';
 if(mid==='maquinas'&&!campos.maquina)falta.push('máquina');
 if(mid==='calibres'){if(N.mm!=null)campos.diam=String(N.mm);else falta.push('diâmetros')}
 // «colhi hoje» diz o dia da apanha; «entreguei» não. Os palotes guardam-se já; os quilos vêm no recibo
 if(mid==='producoes'){if(N.palotes!=null&&N.kg!=null&&/(?:kg|quilos?) (?:cada(?: um| palote)?|por palote)\b(?! (?:parcela|pomar))/.test(f))N.kg=Math.round(N.palotes*N.kg);
  if(N.palotes!=null)campos.palotes=N.palotes;{const r=f.match(/\brecibo\s*(?:n\S*\s*)?:?\s*(\d+)/);if(r)campos.rec=r[1]}if(N.kg!=null)campos.kg=N.kg;else falta.push('quilos');
  campos.apanha=/\bentreg/.test(f)?'':data}
 if(mid==='registos'){if(N.pc!=null)campos.nivel=N.pc;if(feno)campos.estado=feno;if(capt!=null)campos.armadilha=capt;
  const nada=duvida==='naovi'||/\bsem sintomas\b|\besta limp[ao]\b/.test(f);if(capt==null&&nada)campos.sintomas='Não vi sintomas';else if(capt==null&&alvo)campos.sintomas='Vi sintomas';
  if(alvo)campos.alvo=alvo;else if(!feno||capt!=null||N.pc!=null)falta.push('praga ou doença')}
 const um=(p,c={},g=[])=>({mid,falta:[...falta,...g],plano,frase:inteira,todas,campos:{...campos,...c,parcela:p}});
 if(dubio&&['regas','trabalhos','producoes'].includes(mid))for(let k=falta.length;k--;)if(['quantidade','quilos','horas'].includes(falta[k]))falta.splice(k,1);
 if(dubio&&['regas','trabalhos','producoes'].includes(mid))falta.push('quantidade (ouvi mais do que uma)');
 if(mid==='fertirrega')return[um(ids[0]||'',{parcelas:ids})];
 if(mid==='maquinas')return[um('')];
 if(JUNTO.has(mid))return[um(ids.length===1?ids[0]:'',{parcelas:ids})];
 if(mid==='tratamentos')return[um(ids[0]||'',{parcelas:ids})];
 // quilos e palotes ditos para várias parcelas são o total, salvo se a frase disser «em cada»: repartem-se pela área
 if(mid==='producoes'&&ids.length>1&&!/\b(?:em|de|por) cada\b|\bcada (?:uma?|parcela|pomar)\b/.test(f)){
  const ar=i=>aReal(S.parcelas.get(i)),K=campos.kg!=null?dividir(campos.kg,ids,ar,campos.kg>=10*ids.length&&Number.isInteger(campos.kg)?0:2):null,P=campos.palotes!=null?dividir(campos.palotes,ids,ar,1):null;
  const g=campos.kg!=null&&!K||campos.palotes!=null&&!P?['quantidade de cada parcela']:[];
  return ids.map((id,i)=>um(id,{kg:K?K[i]:null,...(campos.palotes!=null?{palotes:P?P[i]:null}:{}),...(campos.kg!=null?{kgTot:campos.kg}:{}),...(campos.palotes!=null?{palotesTot:campos.palotes}:{})},g))}
 // os m³ de uma rega em várias parcelas são o total, salvo se a frase disser «em cada»
 if(mid==='regas'&&ids.length>1&&campos.m3!=null&&!/\b(?:em|de|por) cada\b|\bcada (?:uma?|parcela|pomar)\b/.test(f)){const V=dividir(campos.m3,ids,i=>aReal(S.parcelas.get(i))),tid=uid();
  return ids.map((id,i)=>um(id,V?{m3:V[i]}:{m3:null,m3Tot:campos.m3,totId:tid},V?[]:['m³ de cada parcela']))}
 return (ids.length?ids:['']).map(id=>um(id));
}

import {carimbar} from './conformidade.js';
// ---- guardar ----------------------------------------------------------------
async function guardar(lista){
 const g=[];
 for(const r of lista){
  let o={...r.campos,id:uid(),frase:r.frase||r.campos.notas};   // o que se escreveu, por inteiro, fica sempre no registo
  if(r.mid==='regas')o=regaDe(o);if(r.mid==='fertirrega'){const nu=fertNut(o);for(const[k]of NUT)o[k]=nu[k]!=null?+nu[k].toFixed(2):null}
  if(r.falta.length){o.rev=1;o.faltam=r.falta}          // só fica marcado se faltar mesmo alguma coisa
  g.push({mid:r.mid,id:o.id,o:r.mid==='tratamentos'?carimbar(o):o})}
 await putTodos(g.map(x=>[x.mid,x.o]));for(const x of g)if(x.mid==='maquinas')await atualizaMaquina(x.o);
 return g;
}
// O que se disse e não deu registo nenhum não se perde: fica como nota, no caderno
function notasDe(txt){const t=String(txt||'').trim(),segs=segmentos(t),hData=dataAchada(t);
 return segs.filter(s=>{const d=duvidaDe(s),q=d&&d!=='naovi';return (q||pal(s).length>=3&&!dicaDe(s))&&!umRegisto(s,t,true,null,null).length}).map(s=>notaDe(s,t,hData))}
// um pedaço que sozinho não diz nada («não a Laje») guarda a frase toda
const notaDe=(s,t,hData=dataAchada(t))=>{const ids=parcelasDe(s).ids,d=dataAchada(s)||hData||today();
 return{mid:'ocorrencias',falta:[...(duvidaDe(s)==='duvida'?['confirmar o que aconteceu']:[]),...(dataMa(s)?[`data («${dataMa(s)}» não existe)`]:[])],plano:false,frase:t,campos:{data:d>today()?today():d,tipo:'Nota',parcelas:ids,parcela:ids.length===1?ids[0]:'',notas:temVerbo(s)||pal(s).length>=4?s:t}}};
// nada do que se escreve fica sem se poder guardar
const lerTudo=t=>{const L=[...lerFrase(t),...notasDe(t)],x=String(t||'').trim();return L.length||pal(x).length<2?L:[notaDe(x,x)]};
// Registos que entraram por frase e ainda não foram completados.
function porCompletar(){
 const out=[];
 for(const mid of ['tratamentos','trabalhos','registos','regas','adubacoes','fertirrega','producoes','despesas','ocorrencias','maquinas','calibres'])
  if(S[mid])for(const x of all(mid))if(x.rev)out.push([mid,x]);
 return out.sort((a,b)=>(b[1].data||'').localeCompare(a[1].data||''));
}

// ---- interface --------------------------------------------------------------
const EXEMPLOS=['Hoje andei a gradar nas parcelas todas','Ontem tratei com Score 200 ml por hectare, gastei 3000 litros','Reguei 3 horas e meia na Lameira','Vi 3 bichados na armadilha da Lameira','Amanhã vou podar a Lameira'];
function resumoDe(r){
 const m=MOD[r.mid],q=r.mid==='regas'?regaDe(r.campos):r.campos;
 const L=parcsDe(q),n=(v,d)=>fn(v,Number.isInteger(v)?0:d),onde=L.length>1&&L.length===S.parcelas.size?'todo o pomar':L.length?L.map(pname).join(', '):['despesas','ocorrencias'].includes(r.mid)?'toda a exploração':r.mid==='maquinas'?q.maquina||'máquina por dizer':'sem parcela';
 const det=[q.tipo,r.mid==='registos'?(q.estado||'').split(' (')[0]:'',q.alvo,q.adubo,q.produtos?.map(p=>p.nome+(p.dose!==''?' '+n(p.dose,3)+' '+p.un.replace('/hL','/100 L'):'')).join(' + '),q.caldaTotal?n(q.caldaTotal,2)+' L de calda':q.calda?n(q.calda,0)+' L/ha de calda':null,
  q.adubos?.[0]?.q!=null?n(q.adubos[0].q,2)+' '+q.adubos[0].un:null,r.mid==='ocorrencias'&&q.tipo==='Nota'?'«'+q.notas+'»':null,q.diam?q.diam+' mm':null,r.mid==='registos'&&q.sintomas==='Não vi sintomas'?'sem sintomas':null,q.litros!=null?n(q.litros,1)+' L':null,q.estragos!=null?q.estragos+' % de estragos':null,q.qtd!=null?n(q.qtd,2)+' '+(q.un||'(unidade por dizer)'):null,q.hora?'às '+q.hora:null,q.mm!=null?fn(q.mm,1)+' mm':null,q.m3!=null?fn(q.m3,1)+' m³':null,q.armadilha!=null?q.armadilha+(q.armadilha===1?' captura':' capturas'):null,q.nivel!=null?n(q.nivel,1)+' %':null,
  q.horas!=null?n(q.horas,2)+(r.mid==='maquinas'?' h no contador':' h'):null,q.pessoas?q.pessoas+(q.pessoas>1?' pessoas':' pessoa'):null,q.quem,q.palotes!=null?n(q.palotes,1)+' palotes':null,q.kg!=null?fn(q.kg,0)+' kg':null,q.valor!=null?fn(q.valor,2)+' €':q.custo!=null?fn(q.custo,2)+' €':null].filter(Boolean).join(' · ');
 return `${r.plano?'<span class="tag t1">Por fazer</span> ':''}<b>${esc(m?.t||r.mid)}</b>${det?' · '+esc(det):''} · ${esc(onde)} · ${fdate(q.data)}`;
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
// Desligado na app desde 2-1-2027, a pedido do dono: nenhum ecrã o abre e não é descarregado. Só os testes o usam.
function openFrase(txt=''){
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
 const ver=()=>{lista=lerTudo(ta.value);mexeu();
  bg.disabled=bd.disabled=!lista.length;
  if(!ta.value.trim()){prev.innerHTML='';return}
  if(!lista.length){const d=dicaDe(ta.value);prev.innerHTML=d?`<p class="note">${d}</p>`:'<p class="note">Ainda não percebi o que foi feito. Diga o trabalho ("gradar", "podar", "reguei") ou o nome do produto.</p>';return}
  const falta=[...new Set(lista.flatMap(r=>r.falta))];
  const dica=dicaDe(ta.value);
  prev.innerHTML=`${dica?`<p class="note">${dica}</p>`:''}<div class="tl">Vou guardar ${lista.length===1?'1 registo':lista.length+' registos'}</div>
   <div class="steps">${lista.slice(0,6).map(r=>`<div class="step"><span>${resumoDe(r)}</span></div>`).join('')}
   ${lista.length>6?`<div class="step"><span class="note" style="margin:0">… e mais ${lista.length-6}</span></div>`:''}</div>
   ${(q=>q?`<p class="note" style="margin-top:8px">${q.kgTot!=null?fn(q.kgTot,0)+' kg são':fn(q.palotesTot,0)+' palotes são'} o total, ${q.kg!=null||q.palotes!=null?'repartido pela área de cada parcela. Se for em cada uma, escreva «em cada»':'mas falta a área de alguma parcela para o repartir'}.</p>`:'')(lista.find(r=>r.campos.kgTot!=null||r.campos.palotesTot!=null)?.campos)}
   ${falta.length?`<p class="note" style="margin-top:8px">Fica por completar: <b>${falta.map(esc).join(', ')}</b>.</p>`:''}`};
  F.onsubmit=e=>e.preventDefault();
 const parar=ligarVoz(ta,ver),fim=new AbortController(),dlg=$('#dlg');
 // o catálogo da DGAV conhece os nomes que ainda não estão na sua lista; quando chega, lê-se a frase outra vez
 loadCat();window.addEventListener('approcha-catalogo',()=>{if(ta.isConnected&&ta.value.trim())ver()},{signal:fim.signal});
 const sair=()=>{if(document.hidden)parar()};
 ta.oninput=()=>{parar();ver()};   // escrever à mão manda: o ditado cala-se
 $('#fx').onclick=()=>{parar();dlg.close()};
 dlg.addEventListener('close',()=>{if(!dlg.open||!ta.isConnected){parar();fim.abort()}},{signal:fim.signal});
 document.addEventListener('visibilitychange',sair,{signal:fim.signal});
 window.addEventListener('pagehide',parar,{signal:fim.signal});
 $('#fzl').onclick=()=>{parar();ta.value='';ver();ta.focus()};
 F.querySelectorAll('[data-ex]').forEach(b=>b.onclick=()=>{parar();ta.value=EXEMPLOS[+b.dataset.ex];ver();ta.focus()});
 const grava=async abrir=>{const L=lista;if(!L.length)return;parar();bg.disabled=bd.disabled=true;
  const g=await guardar(L),n=g.length;{const c=L.at(-1).campos;ativar(c?.parcelas?.length?c.parcelas:[c?.parcela])}$('#dlg').close();
  toast(n===1?'Registo guardado':n+' registos guardados');
  render();if(abrir&&g[0])setTimeout(()=>abrirFicha(g[0].mid,g[0].id),60)};
 bg.onclick=()=>grava(false);bd.onclick=()=>grava(true);
 acompanhar('frase','','frase',()=>ta.value.trim()||null);if(typeof txt==='string'&&txt){ta.value=txt;ver()}
 $('#dlg').showModal();setTimeout(()=>ta.focus(),60);
}
export {temVoz,lerFrase,lerTudo,notasDe,segmentos,dataAchada,temVerbo,porCompletar,openFrase,resumoDe,fold,dataDe,parcelasDe,produtosDe,numeros,alvoDe};
