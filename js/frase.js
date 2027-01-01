// Entrada rápida por frase.
// Sem IA e sem rede: a app já conhece as suas parcelas, os trabalhos que faz, os seus adubos e o
// catálogo DGAV, e isso chega para perceber frases como "hoje andei a gradar nas parcelas todas"
// ou "fiz tratamento com Score e Captana". Funciona no pomar sem cobertura, não custa nada e
// nunca inventa: o que não perceber fica por preencher e diz-se que ficou.
import {quantidadeDitada} from './unidades.js';
import {dividir,JUNTO,parcsDe} from './partilha.js';
import {aReal} from './parcelas.js';
import {$,ALVOS,BBCH,MOD,addD,esc,fdate,fn,num,pd,today,uid} from './util.js';
import {S,all,put} from './dados.js';
import {CAT,catByName,loadCat,prodLib} from './tratamentos.js';
import {pname,render,toast} from './main.js';
import {abrirFicha} from './registos.js';

const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
const pal=s=>fold(s).split(/[^a-z0-9]+/).filter(Boolean);
const MES=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const SEM=['domingo','segunda','terca','quarta','quinta','sexta','sabado'];

// ---- data -------------------------------------------------------------------
function dataDe(t){const d=dataAchada(t);return d||today()}
// Devolve null quando a frase não diz data nenhuma, para se poder herdar a da frase anterior.
// `futuro`: numa frase sobre o que está por fazer, «segunda» e «dia 20» são os próximos.
const FUTURO=/\bamanha\b|\b(?:vou|vamos|irei|iremos)\b|\b(?:tenho|temos) (?:de|que)\b|\bpara a semana\b|\bproxim[oa]\b|\bplane(?:ar|ado|ada|ei)\b/;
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
  const d=ymd(y,+m[2],+m[1]);if(d)return !futuro&&d>today()?ymd(y-1,+m[2],+m[1]):d}
 m=f.match(/\b(?:dia )?(\d{1,2}) de ([a-z]+)/);
 if(m){const mi=MES.findIndex(x=>x.startsWith(m[2].slice(0,3)));
  if(mi>=0){const y=+today().slice(0,4),d=ymd(y,mi+1,+m[1]);if(d)return !futuro&&d>today()?ymd(y-1,mi+1,+m[1]):d}}
 m=f.match(/\b(?:na |a )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/);
 if(m){const alvo=SEM.indexOf(m[1]);for(let i=1;i<=7;i++){const d=addD(today(),futuro?i:-i);if(pd(d).getDay()===alvo)return d}}
 m=f.match(/\bdia (\d{1,2})\b/);
 if(m){const n=new Date(),y=n.getFullYear(),d=ymd(y,n.getMonth()+1,+m[1]);
  if(futuro){if(d&&d>=today())return d;const s=new Date(Date.UTC(y,n.getMonth()+1,1));return ymd(s.getUTCFullYear(),s.getUTCMonth()+1,+m[1])}
  if(d)return d>today()?ymd(n.getMonth()?y:y-1,n.getMonth()||12,+m[1])||d:d}
 if(/\bpara a semana\b|\bproxima semana\b/.test(f))return addD(today(),7);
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
const fq=t=>fold(t).replace(/\b(um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte)(?= (?:horas?|pessoas?|homens?|mulheres|trabalhadores|palotes?|kg|quilos?|kilos?|litros?|toneladas?|mm|capturas?|e meia)\b)/g,m=>EXT[m]);
const qtd=(t,un)=>{const m=fq(t).match(new RegExp(NUM+un));return m?nPt(m[1]):null};
// «3 horas e meia», «3h30», «meia hora», «45 minutos», «das 8 às 11»
function horasDe(t){
 const f=fq(t);let m=f.match(/\bdas? (\d{1,2})(?:[h:](\d{2})?| horas?)?( e meia)? (?:as|ate as|a) (\d{1,2})(?:[h:](\d{2})?| horas?)?( e meia)?/);
 if(m){const a=+m[1]+(m[3]?.5:(+m[2]||0)/60);let b=+m[4]+(m[6]?.5:(+m[5]||0)/60);if(b<=a)b+=12;if(a<24&&b>a&&b<=24)return Math.round((b-a)*100)/100}
 m=f.match(/(?<![\d.,])(\d+(?:[.,]\d+)?) ?(?:h|horas?)\b ?(?:(?:e )?(\d{1,2})(?: ?(?:m|min|minutos))?\b(?! ?(?:pessoas|homens|mulheres|kg|l\b|litros|mm|ha\b|%))|(e meia)\b|(e um quarto)\b)?/)||f.match(/(?<![\d.,])(\d+)h(\d{2})\b/);
 if(m)return Math.round((nPt(m[1])+(m[3]?.5:m[4]?.25:(+m[2]||0)/60))*100)/100;
 if(/\bmeia hora\b/.test(f))return .5;
 m=f.match(/(?<![\d.,])(\d+) ?(?:min|minutos)\b/);return m?Math.round(+m[1]/60*100)/100:null;
}
const PES='\\s*(?:pessoas|homens?|mulheres|trabalhadores)\\b';
function numeros(t){const ton=qtd(t,'\\s*(?:t|ton|toneladas?)\\b');return{
 kg:ton!=null?ton*1000:qtd(t,'\\s*(?:kg|quilos?|kilos?)\\b'),
 litros:qtd(t,'\\s*(?:l|lt|litros?)\\b(?!\\s*\\/\\s*ha)'),
 calda:qtd(t,'\\s*(?:l|lt|litros?)\\s*(?:\\/|por )\\s*ha\\b'),
 mm:qtd(t,'\\s*mm\\b'),
 horas:horasDe(t),
 ha:qtd(t,'\\s*(?:ha|hectares?)\\b'),
 pessoas:qtd(t,PES),
 palotes:qtd(t,'\\s*palotes?\\b'),
 euros:qtd(t,'\\s*(?:€|euros?\\b)'),
 pc:qtd(t,'\\s*%')};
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
 [new RegExp(V('mond')+'|\\bmondas?\\b'),'trabalhos',{tipo:'Monda de frutos'}],
 [/\bcort(ei|ou|amos|aram|ar|e)\b.{0,12}\berva|destrocad|\bro[cç](ei|ou|amos|aram|ar)\b/,'trabalhos',{tipo:'Corte de erva / destroçador'}],
 [/\bherbicid/,'trabalhos',{tipo:'Aplicação de herbicida'}],
 [/\barmadilh/,'trabalhos',{tipo:'Montagem de armadilhas'}],
 [/\benxert/,'trabalhos',{tipo:'Enxertia'}],
 [/\bplant(ei|ou|amos|aram|ar|acao)\b|retanch/,'trabalhos',{tipo:'Plantação / retancha'}],
 [/\bat(ei|ou|amos|aram|ar)\b|amarr|conduz/,'trabalhos',{tipo:'Atar / conduzir'}],
 [/\brepar|arranj(ei|ou|amos|aram|ar)|avari/,'trabalhos',{tipo:'Reparações'}],
 [/\b(?:apanh|junt|carreg|limp|queim)\w+\b.{0,12}\b(?:pedras?|lenha|ramos|varas|lixo|valas?)\b/,'trabalhos',{tipo:'Outro'}],
 [/\bfertirrega|fertirreg(ei|uei)/,'fertirrega',{}],
 [/\badub(ei|ou|amos|aram|ar|acao|o)\b/,'adubacoes',{}],
 [/\breg(uei|ou|amos|aram|ar|a)\b|\bregas?\b/,'regas',{}],
 [/\bentreg(uei|ou|amos|aram|ar|a)\b/,'entrega',{}],
 [/\bcolh(i|eu|emos|eram|er|eita)\b|apanh(ei|ou|amos|aram|ar)\b|\bpalotes?\b/,'colheita',{}],
 [/\bcalibr/,'calibres',{}],
 [/\b(vi|vimos|encontrei|apareceu|aparece|ha muit[ao]|detetei|sintomas?|ataque|lagartas?|pulg[ao]|manchas?)\b/,'registos',{}],
 [/\btrat(ei|ou|amos|aram|ar|amento)|pulveriz|sulfat(ei|ou|amos|aram|ar)\b|apliqu(ei|ar)|aplic(ou|amos|aram|ar)\b|calda\b/,'tratamentos',{}],
];
// Adubos pelo nome: primeiro os da sua lista, depois os nomes correntes.
const ADUBO=/\b((?:nitrato|sulfato|cloreto|fosfato) de (?:calcio|potassio|magnesio|amonio|amonia)|nitromagnesio|superfosfato|ureia|calcario|estrume|composto organico|materia organica)\b/;
function aduboDe(t){
 const T=' '+pal(t).join(' ')+' ',L=all('insumos').filter(x=>pal(x.nome).length&&pal(x.nome)[0].length>=4&&T.includes(' '+pal(x.nome).join(' ')+' ')).sort((a,b)=>b.nome.length-a.nome.length);
 if(L.length)return L[0].nome;const m=fold(t).match(ADUBO);if(!m)return '';
 const i=fold(t).indexOf(m[1]),o=String(t).replace(/\s+/g,' ').trim().slice(i,i+m[1].length);return fold(o)===m[1]?o[0].toUpperCase()+o.slice(1):m[1]}
// estado fenológico dito pelo nome: «plena floração», «queda das pétalas»
const FENOS=BBCH.map(x=>[x,fold(x.replace(/^[A-K]\d? – /,'').split(/[(,]/)[0])]).filter(([,n])=>n.length>7&&n!=='pos-colheita').sort((a,b)=>b[1].length-a[1].length);
const fenoDe=t=>FENOS.find(([,n])=>fold(t).includes(n))?.[0]||'';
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
 const fortes=String(t).split(/(?<!\d)[.]|[.](?!\d)|[;!?\n]+|\be depois\b|\be tambem\b|\be ainda\b|\bdepois disso\b/i);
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
 const f=fold(t),dita=dataAchada(t),herda=hData||dataAchada(inteira)||today();
 // «Colhi 200 kg. Amanhã vou podar»: o que já se fez não herda a data do que está por fazer
 const data=dita||(herda>today()&&!ehPlano(t)&&FEITO.test(f)?today():herda);
 // o que ainda vai ser feito nunca fica como feito
 const plano=ehPlano(t)||data>today();
 const pz=parcelasDe(t),ids=pz.ids.length?pz.ids:(pz.todas?pz.ids:(hIds||[])),todas=pz.todas;
 const prods=produtosDe(t),N=numeros(t),alvo=alvoDe(t),adubo=aduboDe(t),feno=fenoDe(t);
 let mid=null,extra={};
 for(const [re,m,ex] of VERBOS)if(re.test(f)){mid=m;extra={...ex};break}
 const pagou=N.euros!=null&&/\bpag(uei|ou|amos|aram|ar)\b|\bcomprei\b|\bdespesas?\b|\bcustou\b|\bgastei\b/.test(f);
 if(prods.length&&!/\bcomprei|\bcompramos|\bchegou/.test(f))mid='tratamentos';     // nomeou um produto: é tratamento
 else if(prods.length)return[];                                                       // compra de um produto: é do stock
 else if(adubo&&pagou)return[];
 else if(adubo&&(!mid||mid==='tratamentos'))mid='adubacoes';
 else if(pagou&&!(mid==='trabalhos'&&/\bcustou\b|\bgastei\b/.test(f))){mid='despesas';extra={tipo:GASTO.find(([,re])=>re.test(f))?.[0]||'Outra',valor:N.euros}}
 // «vi 3 bichados na armadilha» é uma contagem; «troquei as armadilhas» é um trabalho
 let capt=null;
 if(/\barmadilh|\bferomona/.test(f)&&!/\b(?:mont|coloq|coloc|pus|pusemos|troq|troc|mud|instal|renov|retir|tirei)/.test(f)){
  const m=fq(t).replace(/\bdia \d+|\bha \d+ dias?|\d+[\/-]\d+\S*|armadilhas? (?:n\S* )?\d+/g,' ').match(/(?<![\d.,])(\d+)\b(?!\s*(?:h|horas?|armadilhas?|kg|l)\b)/);
  if(m||/\b(?:nenhum|nenhuma|nada|sem capturas|vazia)\b/.test(f)){capt=m?+m[1]:0;mid='registos';extra={}}}
 if(mid==='entrega'||mid==='colheita'){const fruta=N.kg!=null||N.palotes!=null||mid==='entrega';
  extra=fruta?{}:{tipo:'Colheita'};mid=fruta?'producoes':'trabalhos'}
 if(!mid&&feno)mid='registos';
 if(!mid)return[];
 const geral=mid==='despesas'||mid==='trabalhos'&&['Reparações','Outro'].includes(extra.tipo);   // pode não ser de parcela nenhuma
 const falta=[],base={data,notas:partida?t:inteira};
 if(plano&&!dita&&!hData)falta.push('data');
 if(!ids.length&&!geral)falta.push('parcela');
 // só os trabalhos e os tratamentos se planeiam: uma rega ou uma colheita por fazer fica como trabalho planeado
 if(plano&&!['trabalhos','tratamentos','despesas'].includes(mid)){extra={tipo:mid==='producoes'?'Colheita':'Outro'};mid='trabalhos'}
 const campos={...base,...extra};
 if(mid==='tratamentos'){
  campos.estado=plano?'Planeado':'Realizado';
  const D=dosesDe(t,prods);
  campos.produtos=prods.map(p=>{const d=D.de(p);return{nome:p.nome,subst:p.subst,dose:d?d.v:'',un:d?d.un:'',is:p.is}});
  if(prods.length){campos.produto=prods.map(p=>p.nome).join(' + ');campos.substancia=prods[0].subst}
  for(const p of prods)if(p.amb)falta.push('qual o '+p.nome+' ('+p.amb.slice(0,3).join(', ')+(p.amb.length>3?', …':'')+')');
  // o volume total só quando a frase o diz: «gastei 3000 litros», «3000 litros de calda»
  const L=qtd(D.resto,'\\s*(?:l|lt|litros?)\\b(?!\\s*(?:\\/|por )\\s*ha)'),total=L!=null&&(/\bgast|\bcalda\b|\bagua\b/.test(f)||L>=100)?L:null;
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
 if(mid==='regas'){if(N.mm!=null)campos.mm=N.mm;if(N.horas)campos.horas=N.horas;
  if(N.mm==null&&N.horas==null)falta.push('quantidade')}
 if(mid==='trabalhos'){campos.estado=plano?'Planeado':'Feito';
  if(N.horas)campos.horas=N.horas;if(N.pessoas)campos.pessoas=N.pessoas;
  const q=quemDe(t);if(q)campos.quem=q;if(N.euros!=null)campos.custo=N.euros;
  // «8 horas com 3 pessoas» tanto são 8 como 24: não se adivinha
  if(N.horas&&N.pessoas>1&&!/\bno total\b|\bao todo\b/.test(f))falta.push('horas (são de cada pessoa ou de todas?)')}
 if(mid==='adubacoes'){
  const q=quantidadeDitada({kgHa:qtd(t,'\\s*(?:kg|quilos?|kilos?)\\s*(?:\\/|por\\s+)ha\\b'),lHa:N.calda,kg:N.kg,litros:N.litros,
   total:/\b(?:no total|ao todo|em total|total)\b/.test(f),parcelas:ids.length});
  if(q.qtd!=null)campos.qtd=q.qtd;if(q.un)campos.un=q.un;if(q.pedir)falta.push(q.pedir);
  if(adubo)campos.adubo=adubo;else falta.push('adubo')}
 if(mid==='fertirrega')falta.push('adubo e quantidade');
 // «colhi hoje» diz o dia da apanha; «entreguei» não. Os palotes guardam-se já; os quilos vêm no recibo
 if(mid==='producoes'){if(N.palotes!=null)campos.palotes=N.palotes;if(N.kg!=null)campos.kg=N.kg;else falta.push('quilos');
  campos.apanha=/\bentreg/.test(f)?'':data}
 if(mid==='registos'){if(N.pc!=null)campos.nivel=N.pc;if(feno)campos.estado=feno;if(capt!=null)campos.armadilha=capt;
  if(alvo)campos.alvo=alvo;else if(!feno||capt!=null||N.pc!=null)falta.push('praga ou doença')}
 const um=(p,c={},g=[])=>({mid,falta:[...falta,...g],plano,todas,campos:{...campos,...c,parcela:p}});
 if(JUNTO.has(mid))return[um(ids.length===1?ids[0]:'',{parcelas:ids})];
 if(mid==='tratamentos')return[um(ids[0]||'',{parcelas:ids})];
 // quilos e palotes ditos para várias parcelas são o total, salvo se a frase disser «em cada»: repartem-se pela área
 if(mid==='producoes'&&ids.length>1&&!/\b(?:em|de|por) cada\b|\bcada (?:uma?|parcela|pomar)\b/.test(f)){
  const ar=i=>aReal(S.parcelas.get(i)),K=campos.kg!=null?dividir(campos.kg,ids,ar,0):null,P=campos.palotes!=null?dividir(campos.palotes,ids,ar,1):null;
  const g=campos.kg!=null&&!K||campos.palotes!=null&&!P?['quantidade de cada parcela']:[];
  return ids.map((id,i)=>um(id,{kg:K?K[i]:null,...(campos.palotes!=null?{palotes:P?P[i]:null}:{}),...(campos.kg!=null?{kgTot:campos.kg}:{}),...(campos.palotes!=null?{palotesTot:campos.palotes}:{})},g))}
 return (ids.length?ids:['']).map(id=>um(id));
}

import {carimbar} from './conformidade.js';
// ---- guardar ----------------------------------------------------------------
async function guardar(lista){
 const g=[];
 for(const r of lista){
  const o={...r.campos,id:uid(),frase:r.campos.notas};
  if(r.falta.length){o.rev=1;o.faltam=r.falta}          // só fica marcado se faltar mesmo alguma coisa
  await put(r.mid,r.mid==='tratamentos'?carimbar(o):o);g.push({mid:r.mid,id:o.id})}
 return g;
}
// Registos que entraram por frase e ainda não foram completados.
function porCompletar(){
 const out=[];
 for(const mid of ['tratamentos','trabalhos','registos','regas','adubacoes','fertirrega','producoes','despesas'])
  if(S[mid])for(const x of all(mid))if(x.rev)out.push([mid,x]);
 return out.sort((a,b)=>(b[1].data||'').localeCompare(a[1].data||''));
}

// ---- interface --------------------------------------------------------------
const EXEMPLOS=['Hoje andei a gradar nas parcelas todas','Ontem tratei com Score 200 ml por hectare, gastei 3000 litros','Reguei 3 horas e meia na Lameira','Vi 3 bichados na armadilha da Lameira','Amanhã vou podar a Lameira'];
function resumoDe(r){
 const m=MOD[r.mid],q=r.campos;
 const L=parcsDe(q),n=(v,d)=>fn(v,Number.isInteger(v)?0:d),onde=L.length>1&&L.length===S.parcelas.size?'todo o pomar':L.length?L.map(pname).join(', '):r.mid==='despesas'?'toda a exploração':'sem parcela';
 const det=[q.tipo,r.mid==='registos'?(q.estado||'').split(' (')[0]:'',q.alvo,q.adubo,q.produtos?.map(p=>p.nome+(p.dose!==''?' '+n(p.dose,3)+' '+p.un.replace('/hL','/100 L'):'')).join(' + '),q.caldaTotal?n(q.caldaTotal,2)+' L de calda':q.calda?n(q.calda,0)+' L/ha de calda':null,
  q.qtd!=null?n(q.qtd,2)+' '+(q.un||'(unidade por dizer)'):null,q.mm!=null?fn(q.mm,1)+' mm':null,q.armadilha!=null?q.armadilha+(q.armadilha===1?' captura':' capturas'):null,q.nivel!=null?n(q.nivel,1)+' %':null,
  q.horas!=null?n(q.horas,2)+' h':null,q.pessoas?q.pessoas+(q.pessoas>1?' pessoas':' pessoa'):null,q.quem,q.palotes!=null?n(q.palotes,1)+' palotes':null,q.kg!=null?fn(q.kg,0)+' kg':null,q.valor!=null?fn(q.valor,2)+' €':q.custo!=null?fn(q.custo,2)+' €':null].filter(Boolean).join(' · ');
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
  if(!lista.length){const d=dicaDe(ta.value);prev.innerHTML=d?`<p class="note">${d}</p>`:'<p class="note">Ainda não percebi o que foi feito. Diga o trabalho ("gradar", "podar", "reguei") ou o nome do produto.</p>';return}
  const falta=[...new Set(lista.flatMap(r=>r.falta))];
  prev.innerHTML=`<div class="tl">Vou guardar ${lista.length===1?'1 registo':lista.length+' registos'}</div>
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
  const g=await guardar(L),n=g.length;$('#dlg').close();
  toast(n===1?'Registo guardado':n+' registos guardados');
  render();if(abrir&&g[0])setTimeout(()=>abrirFicha(g[0].mid,g[0].id),60)};
 bg.onclick=()=>grava(false);bd.onclick=()=>grava(true);
 $('#dlg').showModal();setTimeout(()=>ta.focus(),60);
}
export {temVoz,lerFrase,segmentos,dataAchada,temVerbo,porCompletar,openFrase,resumoDe,fold,dataDe,parcelasDe,produtosDe,numeros,alvoDe};
