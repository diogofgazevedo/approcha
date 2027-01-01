// Feridas por vento: Calendário, Modelos e Episódios têm de ler as rajadas da mesma maneira. Dados inventados.
// node --test testes/feridas.mjs (Node 20 ou posterior), sem instalar dependências.
import test from 'node:test';
import assert from 'node:assert/strict';
// os módulos da app tocam no documento ao carregar: aqui só interessam os cálculos
const nada=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'':k==='length'?0:k===Symbol.iterator?function*(){}:nada(),apply:()=>nada(),construct:()=>nada(),set:()=>true});
for(const k of['document','window','location','matchMedia','addEventListener','requestAnimationFrame','MutationObserver','IntersectionObserver','ResizeObserver','history'])if(!(k in globalThis))globalThis[k]=nada();
if(!globalThis.navigator)globalThis.navigator={onLine:true};// o Node 20 não o traz
Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=>null,setItem(){},removeItem(){}},configurable:true});
const HOJE='2026-08-20',R=Date;globalThis.Date=class extends R{constructor(...a){a.length?super(...a):super(HOJE+'T12:00:00')}static now(){return new R(HOJE+'T12:00:00').getTime()}};
// e os relógios da app não podem segurar o processo depois dos testes
for(const k of['setTimeout','setInterval']){const f=globalThis[k];globalThis[k]=(...a)=>{const t=f(...a);t?.unref?.();return t}}
await import('../js/main.js').catch(()=>{});
const {S}=await import('../js/dados.js'),M=await import('../js/modelos.js'),{addD}=await import('../js/util.js');
const est={id:'e1',lat:39.2},OUTRA={id:'e2',lat:39.2};
const H=f=>Array.from({length:24},(_,h)=>({h,t:22,hr:95,p:h===5?4:0,w:null,...f(h)}));
// 30 dias quentes e húmidos (favoráveis à bactéria), com o vento que cada caso pedir; sem indicação, vento fraco
function por(vento={},e='e1'){S.meteo.clear();
 for(let i=0;i<40;i++){const d=addD(HOJE,-i),h=H(vento[d]||(()=>({v:5,g:10})));
  S.meteo.set(e+'_'+d,{id:e+'_'+d,est:e,data:d,h,tmax:22,tmin:22,tmed:22,hr:95,chuva:4,molh:24})}}
const DIAS=Array.from({length:14},(_,i)=>addD(HOJE,i-14));
function caminhos(e=est){const mo=new Map(M.models(e).mb.filter(Boolean).map(z=>[z.d,z])),ca=new Map(M.riskCal(e).rows.find(r=>r.k==='fogo').cells.map(c=>[c.d,c])),ep=M.episodios(e,DIAS).fogo||[];
 return DIAS.map(d=>({d,mo:mo.get(d),ca:ca.get(d).lv,ep:ep.some(x=>d>=x.ini&&d<=x.fim),sem:ca.get(d).info}))}
const iguais=(e)=>{const L=caminhos(e);for(const x of L){assert.equal(x.mo.lv,x.ca,`${x.d}: Modelos ${x.mo.lv}, Calendário ${x.ca}`);if(x.mo.lv===2)assert.ok(x.ep,`${x.d}: falta o episódio`)}return L};
const D='2026-08-12',lv=(L,d)=>L.find(x=>x.d===d).ca;

test('O cenário é favorável à bactéria e, sem vento, fica baixo nos três',()=>{por();const L=iguais();assert.ok(L.every(x=>x.mo.fav&&x.ca===0&&!x.ep))});
test('Média 20 e rajada 55: alto nos três, e atenção nos três dias seguintes',()=>{
 por({[D]:h=>({v:h===14?20:5,g:h===14?55:10})});const L=iguais();
 assert.deepEqual([0,1,2,3,4].map(j=>lv(L,addD(D,j))),[2,1,1,1,0]);assert.ok(L.find(x=>x.d===D).ep)});
test('Média 28 e rajada 45: a rajada medida manda, baixo nos três',()=>{
 por({[D]:h=>({v:h===14?28:5,g:h===14?45:10})});const L=iguais();assert.ok(L.every(x=>x.ca===0&&!x.ep))});
test('Sem rajada nenhuma, vale a média da hora',()=>{
 por({[D]:h=>({v:h===14?28:5})});assert.equal(lv(iguais(),D),2);
 por({[D]:h=>({v:h===14?24:5,g:null})});assert.equal(lv(iguais(),D),0)});
test('Zero medido não é rajada em falta',()=>{
 assert.deepEqual(M.ventoDia({h:H(()=>({v:28,g:0}))}),{raj:0,media:null,nRaj:24,nMedia:0,nPrev:0,nEst:0,n:24,completo:true,ferida:false});
 assert.deepEqual(M.ventoDia({h:H(()=>({v:28}))}),{raj:null,media:28,nRaj:0,nMedia:24,nPrev:0,nEst:0,n:24,completo:true,ferida:true});
 assert.deepEqual(M.ventoDia({h:H(()=>({v:0,g:0}))}),{raj:0,media:null,nRaj:24,nMedia:0,nPrev:0,nEst:0,n:24,completo:true,ferida:false});
 por({[D]:()=>({v:28,g:0})});assert.equal(lv(iguais(),D),0)});
test('Cobertura incompleta: cada hora vale pelo que tem, e a falta diz-se',()=>{
 // metade do dia com rajada (baixa), a outra metade só com a média: a hora forte não se perde
 por({[D]:h=>h<12?{v:8,g:20}:{v:h===14?28:5}});assert.equal(lv(iguais(),D),2);
 const w=M.ventoDia({h:H(h=>h<10?{v:8,g:20}:{})});assert.deepEqual([w.n,w.completo,w.ferida,w.raj],[10,false,false,20]);
 por({[D]:h=>h<10?{v:8,g:20}:{}});let x=iguais().find(x=>x.d===D);assert.equal(x.ca,0);assert.match(x.sem,/Vento medido só em 10 h/);assert.match(M.mbTxt(x.mo),/Vento medido só em 10 h/);
 por({[D]:()=>({})});x=iguais().find(x=>x.d===D);assert.match(x.sem,/Sem medições de vento/);
 por({[D]:h=>h===14?{v:20,g:55}:{}});assert.equal(lv(iguais(),D),2,'uma rajada forte conta mesmo num dia incompleto');
 por();assert.doesNotMatch(iguais().find(x=>x.d===D).sem,/Vento medido|Sem medições/)});
test('Leituras inválidas, horas vazias e dias sem horas não rebentam nem contam',()=>{
 for(const g of[NaN,Infinity,-5,'55',undefined])assert.deepEqual([M.ventoDia({h:[{t:1,g,v:10}]}).nRaj,M.ventoDia({h:[{t:1,g,v:10}]}).nMedia],[0,1],String(g));
 for(const o of[undefined,null,{},{h:[]},{h:[null,{t:null,g:90}]}]){assert.equal(M.ventoDia(o).ferida,false);assert.equal(M.ventoDia(o).n,0)}});
test('Os limiares não mudaram: 50 na rajada, 25 na média',()=>{
 assert.deepEqual([M.P.fogo.vento,M.P.fogo.ventoObs,M.P.fogo.traumaJan],[50,25,3]);
 for(const[x,f]of[[{v:5,g:49.9},false],[{v:5,g:50},true],[{v:24.9},false],[{v:25},true]])assert.equal(M.traumaDia({h:[{t:20,...x}]}),f)});
test('A previsão de granizo ou de vento forte continua a contar',()=>{
 assert.equal(M.traumaDia({h:[]},{g:50}),true);assert.equal(M.traumaDia({h:[]},{g:49,wc:3}),false);assert.equal(M.traumaDia(null,{g:0,wc:96}),true)});
test('400 casos ao acaso: os três caminhos coincidem',()=>{let s=7;const a=()=>(s=s*16807%2147483647)/2147483647;let altos=0,atencao=0;
 for(let k=0;k<400;k++){const v={};for(const d of DIAS)if(a()<.5){const q=a(),m=a()*40,r=m*(1.2+a()),n=Math.floor(a()*24);v[d]=h=>{const c=h===n?1:.3;return q<.3?{v:m*c}:q<.45?(h<n?{v:m*c,g:r*c}:{v:m*c}):q<.55?{v:m*c,g:0}:q<.65?{}:{v:m*c,g:r*c}}}
  por(v);for(const x of iguais()){if(x.ca===2)altos++;if(x.ca===1)atencao++}}
 assert.ok(altos>200&&atencao>200,`${altos} ${atencao}`)});
test('Um dia da outra estação não entra',()=>{por({[D]:()=>({v:20,g:80})},'e2');assert.equal(M.models(est).ok,false);assert.equal(lv(iguais(OUTRA),D),2)});
// o dia de hoje junta as horas medidas às previstas
function hoje(medidas,previstas,n){por();const d=HOJE;S.meteo.set('e1_'+d,{id:'e1_'+d,est:'e1',data:d,h:H(h=>medidas(h)).slice(0,n),tmax:22,tmin:22,tmed:22,hr:95,chuva:4,molh:24});
 const P=H(h=>previstas(h)),c=k=>P.map(x=>x[k]??null);
 S.config.set('previsao',{id:'previsao',d:{time:[d],tmax:[22],tmin:[22],g:[Math.max(...P.map(x=>x.g||0))]},h:{time:P.map(x=>d+'T'+String(x.h).padStart(2,'0')+':00'),t:c('t'),hr:c('hr'),p:c('p'),w:c('v'),g:c('g')}});return M.diasDeHoras(M.horas(est,addD(d,-3),d)).get(d)}
test('10 h medidas e 14 previstas são 10 h medidas, não 24',()=>{const w=M.ventoDia(hoje(()=>({v:5,g:10}),()=>({v:6,g:20}),10));
 assert.deepEqual([w.n,w.nRaj,w.nPrev,w.completo,w.raj,w.ferida],[10,10,14,false,10,false]);const t=M.ventoTxt(w);assert.match(t,/Vento medido só em 10 h deste dia \(mais 14 h previstas\)/);assert.doesNotMatch(t,/24 h/)});
test('0 h de vento observado e 14 previstas: não há vento medido',()=>{const w=M.ventoDia(hoje(()=>({}),()=>({v:6,g:20}),10));
 assert.deepEqual([w.n,w.nPrev,w.completo,w.raj,w.media],[0,14,false,null,null]);const t=M.ventoTxt(w);assert.match(t,/Sem medições de vento neste dia, só 14 h previstas/);assert.doesNotMatch(t,/medido só/)});
test('A previsão continua a contar para o risco, com os mesmos limiares',()=>{
 for(const[x,f]of[[{v:20,g:49.9},false],[{v:20,g:50},true],[{v:24.9,g:null},false],[{v:25,g:null},true]]){const o=hoje(()=>({v:5,g:10}),h=>h===20?x:{v:5,g:10},10);assert.equal(M.ventoDia(o).ferida,f,JSON.stringify(x));assert.equal(M.traumaDia(o),f);assert.equal(M.ventoDia(o).raj,10,'a rajada medida é só a medida')}
 hoje(()=>({v:5,g:10}),h=>h===20?{v:30,g:60}:{v:5,g:10},10);const mo=M.models(est).mb.find(z=>z?.d===HOJE),ca=M.riskCal(est).rows.find(r=>r.k==='fogo').cells.find(c=>c.d===HOJE);assert.deepEqual([mo.lv,ca.lv],[2,2]);assert.equal(mo.vento.n,10)});
test('As horas do ERA5 contam para a ferida, mas não são medições',()=>{const w=M.ventoDia({h:H(h=>h<8?{v:5,g:10}:{v:h===14?30:5,e:1})});
 assert.deepEqual([w.n,w.nEst,w.completo,w.ferida],[8,16,false,true]);assert.match(M.ventoTxt(w),/medido só em 8 h deste dia \(mais 16 h estimadas \(ERA5\)\)/)});
