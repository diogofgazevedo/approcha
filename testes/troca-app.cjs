// Mudar uma lista ou escrever num campo enquanto a app grava ou recebe dados: nada se perde.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const RAIZ=path.resolve(__dirname,'..'),T={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp'};
(async()=>{const {demo}=await import('./demo.mjs'),b=await chromium.launch();try{
 const c=await b.newContext({locale:'pt-PT',serviceWorkers:'block'}),p=await c.newPage(),erros=[];p.setDefaultTimeout(8000);p.on('pageerror',e=>erros.push(e.message));
 const db=demo();db.meteo=db.meteo.slice(-60);await p.addInitScript(D=>{window.__FALSO={sessao:true,db:JSON.parse(D)}},JSON.stringify(db));
 await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(__dirname,'supabase_falso.js'),contentType:T['.js']}:{status:200,body:'',contentType:/chart/.test(u.href)?T['.js']:'text/plain'});
  const f=path.join(RAIZ,u.pathname);return fs.existsSync(f)?q.fulfill({path:f,contentType:T[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
 await p.goto('http://approcha.local/index.html#meteo');await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));
 const ids=await p.locator('#metEst option').evaluateAll(l=>l.map(o=>o.value));assert.ok(ids.length>1);
 const cd=await c.newCDPSession(p);await cd.send('Emulation.setCPUThrottlingRate',{rate:4});
 const grava=()=>p.evaluate(async()=>{const {S,put}=await import('./js/dados.js');const e=[...S.estacoes.values()][0];await put('estacoes',{...e,notas:'n'+Date.now()})});
 const chega=(col,id,extra)=>p.evaluate(async([col,id,extra])=>{const {S}=await import('./js/dados.js');__FALSO.tempoReal({eventType:'UPDATE',new:{colecao:col,id,versao:Date.now(),dados:{...S[col].get(id),...extra}}})},[col,id,extra]);
 for(let k=0;k<=88;k+=8){const alvo=ids[(k/8)%2?0:1];await grava();if(k)await p.waitForTimeout(k);await p.selectOption('#metEst',alvo);await p.waitForTimeout(160);assert.equal(await p.inputValue('#metEst'),alvo,'troca '+k+' ms depois de gravar')}
 console.log('OK · Trocar de estação logo a seguir a gravar');
 await cd.send('Emulation.setCPUThrottlingRate',{rate:1});
 // gravar e o eco do servidor: um só desenho; dados de outro aparelho: desenha
 await p.waitForTimeout(300);const marca=()=>p.evaluate(()=>{document.querySelector('#metEst').dataset.m='1'}),igual=()=>p.evaluate(()=>document.querySelector('#metEst').dataset.m==='1');
 await grava();await marca();await chega('estacoes',ids[0],{});await p.waitForTimeout(400);assert.ok(await igual(),'o eco da própria gravação não refaz a página');
 await chega('estacoes',ids[0],{nome:'Nome vindo de outro aparelho',_upd:1});await p.waitForFunction(()=>document.querySelector('#metEst').textContent.includes('outro aparelho'));
 // com a lista aberta (em foco), os dados que chegam esperam; largando-a, aparecem
 await marca();await p.focus('#metEst');await chega('estacoes',ids[0],{nome:'Segundo nome',_upd:2});await p.waitForTimeout(500);assert.ok(await igual(),'a lista em uso não é substituída');
 await p.evaluate(()=>document.activeElement.blur());await p.waitForFunction(()=>document.querySelector('#metEst').textContent.includes('Segundo nome'));
 // um campo por guardar nas Definições não se apaga
 await p.evaluate(()=>location.hash='definicoes');await p.fill('#c_nome','Texto por guardar');await chega('estacoes',ids[0],{nome:'Terceiro nome',_upd:3});await p.waitForTimeout(500);assert.equal(await p.inputValue('#c_nome'),'Texto por guardar');
 assert.deepEqual(erros,[]);console.log('OK · Dados a chegar não interrompem quem está a escolher ou a escrever');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
