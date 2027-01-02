// Ditado: só ouve depois de um toque, mostra que está a ouvir e para ao terminar, cancelar, escrever, fechar ou sair.
// O reconhecimento de voz é simulado; não prova o comportamento do Safari nem do Chrome verdadeiros.
const {chromium}=require('playwright');const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const RAIZ=path.resolve(__dirname,'..'),T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const cab=fs.readFileSync(path.join(RAIZ,'_headers'),'utf8'),politica=cab.match(/Permissions-Policy: (.*)/)[1];
assert.equal(politica,'camera=(), microphone=(self)');
for(const c of ['X-Content-Type-Options: nosniff','Referrer-Policy: strict-origin-when-cross-origin','X-Frame-Options: DENY'])assert.ok(cab.includes(c),c);
const db={parcelas:[{id:'a',nome:'Norte',area:1}],config:[{id:'geral',estacao:'e'}],estacoes:[{id:'e',nome:'S',lat:39,lon:-9}],meteo:[]};
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});const erros=[];
const abrir=async modo=>{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),p=await c.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>erros.push(e.message));
 await p.addInitScript(([db,modo])=>{window.__FALSO={db,sessao:true};window.__R=[];
  class R{constructor(){this.log=[];window.__R.push(this)}start(){this.log.push('start')}stop(){this.log.push('stop')}abort(){this.log.push('abort')}
   diz(t,f){this.onresult?.({resultIndex:0,results:[Object.assign([{transcript:t}],{isFinal:f})]})}}
  Object.defineProperty(window,'SpeechRecognition',{value:modo==='sem'?undefined:R,configurable:true});Object.defineProperty(window,'webkitSpeechRecognition',{value:modo==='sem'?undefined:R,configurable:true});
  if(modo==='pwa')Object.defineProperty(navigator,'standalone',{value:true})},[db,modo]);
 await p.route(/^https?:/,r=>{const u=new URL(r.request().url());
  if(u.hostname==='approcha.local'){const f=path.join(RAIZ,decodeURIComponent(u.pathname));return fs.existsSync(f)?r.fulfill({path:f,headers:{'Permissions-Policy':politica},contentType:T[path.extname(f)]||'application/octet-stream'}):r.fulfill({status:404,body:''})}
  if(u.pathname.includes('supabase-js'))return r.fulfill({path:path.join(__dirname,'supabase_falso.js'),contentType:'text/javascript'});
  return r.fulfill({body:'',contentType:/css/.test(u.href)?'text/css':'text/javascript'})});
 await p.goto('http://approcha.local/index.html#painel');await p.click('#arFrase');await p.waitForSelector('#fz');return p};
try{
 let p=await abrir('');
 const n=()=>p.evaluate(()=>__R.length),log=()=>p.evaluate(()=>__R.at(-1).log.join()),R=(f,...a)=>p.evaluate(([f,a])=>__R.at(-1)[f]?.(...a),[f,a]);
 const ouve=()=>p.evaluate(()=>document.querySelector('#fzv').classList.contains('ouvir')&&document.querySelector('#fzv').getAttribute('aria-pressed')==='true'),txt=()=>p.inputValue('#fz'),est=()=>p.textContent('#fzvs');
 const liga=async()=>{await p.click('#fzv');await R('onstart')};
 assert.equal(await n(),0,'abrir a janela não liga o microfone');
 await p.click('#fzv');assert.equal(await n(),1);assert.equal(await ouve(),false,'à espera da autorização ainda não ouve');
 await R('onstart');assert.equal(await ouve(),true);assert.match(await est(),/A ouvir/);
 if(process.env.CAPTURAS)await p.waitForTimeout(700),await p.screenshot({path:path.join(process.env.CAPTURAS,'ditado.png')});
 // terminar: aproveita a última frase
 await p.click('#fzv');assert.equal(await log(),'start,stop');assert.equal(await ouve(),false);await R('diz','hoje podei na Norte',true);await R('onend');
 assert.equal(await txt(),'hoje podei na Norte');assert.match(await est(),/Pronto/);assert.equal(await p.isEnabled('#fzg'),true);
 // segundo toque antes da autorização: desiste, sem abrir outra escuta, e fica o texto anterior
 await p.click('#fzv');await p.click('#fzv');assert.equal(await n(),2);assert.equal(await log(),'start,abort');assert.equal(await txt(),'hoje podei na Norte');
 // escrever, limpar e exemplos calam o ditado
 await liga();await R('diz','abc',false);await p.type('#fz',' x');assert.equal(await log(),'start,abort');assert.equal(await ouve(),false);await R('diz','atrasado',true);assert.equal(await txt(),'abc x');
 await liga();await R('diz','abc',true);await p.click('#fzl');await R('diz','atrasado',true);assert.equal(await txt(),'');assert.equal(await log(),'start,abort');
 await liga();await p.click('[data-ex="0"]');assert.equal(await log(),'start,abort');
 // autorização recusada
 await p.click('#fzv');await R('onerror',{error:'not-allowed'});assert.match(await est(),/Sem acesso ao microfone/);assert.equal(await ouve(),false);assert.notEqual(await txt(),'');
 // sair da página, Escape e Fechar
 await liga();await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden});assert.equal(await log(),'start,abort');
 await liga();await p.keyboard.press('Escape');await p.waitForFunction(()=>__R.at(-1).log.join()==='start,abort');
 await p.click('#arFrase');await liga();await p.click('#fx');assert.equal(await log(),'start,abort');
 // fechar e reabrir logo a seguir: o fecho atrasado não deixa a segunda escuta sem quem a pare
 await p.evaluate(()=>{document.querySelector('#arFrase').click();document.querySelector('#fx').click();document.querySelector('#arFrase').click()});await liga();await p.waitForTimeout(50);await p.keyboard.press('Escape');await p.waitForFunction(()=>__R.at(-1).log.join()==='start,abort');
 // guardar enquanto ouve
 await p.click('#arFrase');await liga();await R('diz','hoje podei na Norte',true);await p.click('#fzg');assert.equal(await log(),'start,abort');await p.waitForFunction(()=>Object.values(__FALSO.db).flat().some(x=>x.parcela==='a'||x.parcelas?.includes('a')));
 // app instalada no iPhone e navegador sem reconhecimento: sem botão, com a indicação, e escrever funciona
 for(const m of ['pwa','sem']){p=await abrir(m);assert.equal(await p.locator('#fzv').count(),0);assert.match(await p.textContent('#fzvs'),/microfone do teclado/);await p.fill('#fz','hoje podei na Norte');assert.equal(await p.isEnabled('#fzg'),true)}
 assert.deepEqual(erros,[]);console.log('OK · Ditado por iniciativa do utilizador, indicação e paragem');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
