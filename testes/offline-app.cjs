// Sem rede: a app abre do service worker, com estilos e as nove fotografias. A capa muda com a época.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const RAIZ=path.resolve(__dirname,'..'),TIPO={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const FOTOS=['inverno','gomos','fim','frutinho','jovem','tres','pera','carga','linhas'],ha=FOTOS.filter(f=>fs.existsSync(path.join(RAIZ,'img/ciclo',f+'.webp')));
(async()=>{const {demo}=await import('./demo.mjs');
 const s=http.createServer((q,r)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u==='/')u='/index.html';const f=path.join(RAIZ,u);if(!f.startsWith(RAIZ+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}
  let b=fs.readFileSync(f);if(u==='/js/bd.js')b=String(b).replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^'"]+/,'/testes/supabase_falso.js');r.writeHead(200,{'content-type':TIPO[path.extname(f)]||'application/octet-stream'});r.end(b)}).listen(0);
 await new Promise(r=>s.once('listening',r));const base='http://localhost:'+s.address().port,b=await chromium.launch();
 try{
  const c=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',viewport:{width:390,height:844}}),p=await c.newPage();
  await p.addInitScript(D=>{window.__FALSO={sessao:true,db:JSON.parse(D)}},JSON.stringify(demo()));
  await p.goto(base+'/#painel');await p.waitForSelector('#phero');await p.evaluate(()=>navigator.serviceWorker.ready);
  await p.waitForFunction(async n=>{const k=(await caches.keys())[0];return k&&(await (await caches.open(k)).keys()).filter(x=>/img\/ciclo|js\/|css\//.test(x.url)).length>=n},28+ha.length,{timeout:20000});
  await p.reload();await p.waitForSelector('#phero');   // segunda visita: já pelo service worker
  await new Promise(r=>{s.close(r);s.closeAllConnections()});await c.setOffline(true);
  await p.reload();await p.waitForSelector('#phero');
  const fotos=await p.evaluate(async fs=>{const o=[];for(const f of fs){const i=new Image();i.src='img/ciclo/'+f+'.webp';try{await i.decode();o.push(f)}catch(e){}}return o},FOTOS);
  assert.deepEqual(fotos,ha);assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('#phero')).color),'rgb(255, 255, 255)');
  console.log('OK · Sem rede: app, estilos e '+ha.length+' fotografias');await c.close();
  for(const [dia,foto] of [['2026-01-10','inverno'],['2026-03-15','gomos'],['2026-04-05','fim'],['2026-04-28','frutinho'],['2026-05-20','jovem'],['2026-06-15','tres'],['2026-08-05','pera'],['2026-08-24','carga'],['2026-09-30','linhas']]){
   const c=await b.newContext({locale:'pt-PT',serviceWorkers:'block'}),p=await c.newPage();await p.clock.setFixedTime(new Date(dia+'T11:00:00Z'));
   const db=demo(dia);db.producoes=db.producoes.filter(x=>x.data<=dia);db.meteo=db.meteo.slice(-40);await p.addInitScript(D=>{window.__FALSO={sessao:true,db:JSON.parse(D)}},JSON.stringify(db));
   await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(__dirname,'supabase_falso.js'),contentType:TIPO['.js']}:{status:200,body:'',contentType:'text/plain'});const f=path.join(RAIZ,u.pathname);return fs.existsSync(f)?q.fulfill({path:f,contentType:TIPO[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
   await p.goto('http://approcha.local/index.html#painel');await p.waitForSelector('#phero');assert.equal(await p.getAttribute('#phero','data-foto'),foto,dia);
   assert.match(await p.evaluate(()=>getComputedStyle(document.querySelector('#phero')).backgroundImage),new RegExp('ciclo/'+foto+'\\.webp'));await c.close()}
  console.log('OK · A capa acompanha as nove fases');
 }finally{await b.close();s.close()}})().catch(e=>{console.error(e);process.exit(1)});
