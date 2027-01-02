// Sem rede: a app abre do service worker, com os dados, e guarda registos. A capa e as prioridades mudam com a época.
// ANTES=pasta da versão publicada: prova também a atualização dessa versão para esta.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const RAIZ=path.resolve(__dirname,'..'),TIPO={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const FOTOS=['inverno','gomos','fim','frutinho','jovem','tres','pera','carga','linhas'],ha=FOTOS.filter(f=>fs.existsSync(path.join(RAIZ,'img/ciclo',f+'.webp')));
// O jsdelivr é imitado por outro servidor local, para se provar também a parte do service worker que guarda as bibliotecas.
const CHART=process.env.CHART_JS;
const ROTAS=['painel','caderno','parcelas','mapa','estacoes','equipamentos','meteo','previsao','frio','frio-detalhe','comparar','modelos','tratamentos','produtos','insumos','catalogo','stock','orcamentos','trabalhos','registos','calibres','regas','fertirrega','adubacoes','producoes','definicoes','estado'];
(async()=>{const {demo}=await import('./demo.mjs'),{PRIORIDADES,aVista}=await import('../js/epocas.js'),visto={};let avisos=0;
 const cdn=http.createServer((q,r)=>{const h={'content-type':TIPO['.js'],'access-control-allow-origin':'*'};if(/supabase-js/.test(q.url)){r.writeHead(200,h);return r.end(fs.readFileSync(path.join(__dirname,'supabase_falso.js')))}
  if(/chart\.umd/.test(q.url)){r.writeHead(200,h);return r.end(CHART?fs.readFileSync(CHART):'/* sem gráficos */')}r.writeHead(404,h);r.end()}).listen(0,'127.0.0.1');
 await new Promise(r=>cdn.once('listening',r));const C='http://127.0.0.1:'+cdn.address().port;
 let raiz=process.env.ANTES?path.resolve(process.env.ANTES):RAIZ;
 const s=http.createServer((q,r)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u==='/')u='/index.html';const f=path.join(raiz,u);if(!f.startsWith(raiz+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}
  let b=fs.readFileSync(f);if(/\.(js|html)$/.test(u))b=String(b).replaceAll('https://cdn.jsdelivr.net',C).replaceAll("'cdn.jsdelivr.net'","'127.0.0.1'").replace(/ integrity="[^"]*"/g,'');r.writeHead(200,{'content-type':TIPO[path.extname(f)]||'application/octet-stream','cache-control':'no-cache'});r.end(b)}).listen(0);
 await new Promise(r=>s.once('listening',r));const base='http://localhost:'+s.address().port,b=await chromium.launch();
 try{
  const c=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',viewport:{width:390,height:844}}),p=await c.newPage(),erros=[];p.on('pageerror',e=>erros.push(e.message));
  await p.addInitScript(D=>{window.__FALSO={sessao:true,db:JSON.parse(D),offline:!!localStorage.semRede}},JSON.stringify(demo()));
  const guardado=(n,v)=>p.waitForFunction(async([n,v])=>{const k=await caches.keys();if(v&&(k.length!==1||k[0]!==v))return false;const q=k[0]&&await (await caches.open(k[0])).keys();return q&&q.filter(x=>/img\/ciclo|js\/|css\/|127\.0\.0\.1/.test(x.url)).length>=n},[n,v],{timeout:20000});
  const versao=fs.readFileSync(path.join(RAIZ,'sw.js'),'utf8').match(/const V='([^']+)'/)[1];
  await p.goto(base+'/#painel');await p.waitForSelector('#phero');await p.evaluate(()=>navigator.serviceWorker.ready);
  if(process.env.ANTES){await guardado(25);console.log('   versão anterior instalada:',await p.evaluate(()=>caches.keys()));raiz=RAIZ;await p.reload();await p.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update()})}
  await guardado(30+ha.length,versao);if(process.env.ANTES)console.log('OK · Atualização da versão anterior para '+versao+', cache antiga apagada');
  await p.reload();await p.waitForSelector('#phero');await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));await p.waitForTimeout(2500);   // já pelo service worker, com os dados copiados
  if(process.env.CPU){const cd=await c.newCDPSession(p);await cd.send('Emulation.setCPUThrottlingRate',{rate:+process.env.CPU})}
  // sem rede: servidores desligados, navegador offline e base inacessível
  await new Promise(r=>{s.close(r);s.closeAllConnections()});await new Promise(r=>{cdn.close(r);cdn.closeAllConnections()});await c.setOffline(true);await p.evaluate(()=>{localStorage.semRede='1';localStorage['sb-teste-auth-token']='1'});
  await p.reload();await p.waitForSelector('#phero');await p.waitForFunction(()=>/sem rede/.test(document.body.textContent));
  const fotos=await p.evaluate(async fs=>{const o=[];for(const f of fs){const i=new Image();i.src='img/ciclo/'+f+'.webp';try{await i.decode();o.push(f)}catch(e){}}return o},FOTOS);
  assert.deepEqual(fotos,ha);assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('#phero')).color),'rgb(255, 255, 255)');
  if(CHART)assert.ok(await p.evaluate(()=>!!window.Chart),'Chart.js sem rede');
  console.log('OK · Sem rede: app, estilos, bibliotecas e '+ha.length+' fotografias');
  for(const r of ROTAS){await p.evaluate(r=>location.hash=r,r);await p.waitForFunction(r=>document.querySelector('#main').dataset.vista===r&&(document.querySelector('#main h1')||r==='painel'),r)}
  const n=await p.evaluate(async()=>{const {S}=await import('./js/dados.js');return [S.parcelas.size,S.tratamentos.size]});assert.ok(n[0]===9&&n[1]>0);
  console.log('OK · Sem rede: '+ROTAS.length+' ecrãs, com os dados do pomar');
  // registo escrito sem rede: fica no aparelho, sobrevive a fechar a app e segue quando a rede volta
  await p.evaluate(()=>location.hash='painel');await p.click('#regCentro');await p.click('[data-q=trabalhos]');await p.waitForSelector('#frm [name=tipo]');await p.evaluate(()=>{const F=document.querySelector('#frm'),e=[...F.querySelectorAll('[name=tipo]')].find(x=>x.tagName==='SELECT'||x.value==='Poda');if(e.tagName==='SELECT'){e.value='Poda';e.dispatchEvent(new Event('change',{bubbles:true}))}else e.click()});await p.click('#fs');
  const meus=()=>p.evaluate(async()=>{const {S}=await import('./js/dados.js');const h=new Date().toLocaleDateString('sv');return [...S.trabalhos.values()].filter(x=>x.tipo==='Poda'&&x.data===h&&x.estado!=='Planeado'&&x._upd).map(x=>x.id)});
  if(process.env.CAPTURA)await p.screenshot({path:process.env.CAPTURA});
  await p.waitForTimeout(600);const id=(await meus())[0];assert.ok(id,'o registo aparece logo');
  await p.reload();await p.waitForSelector('#phero');await p.waitForFunction(()=>/sem rede/.test(document.body.textContent));let la=false;const t0=Date.now();while(!la&&Date.now()-t0<8000){la=(await meus()).includes(id);if(!la)await p.waitForTimeout(100)}   // as coleções chegam da cópia uma a uma
  if(process.env.VER)console.log('   registo visível',Date.now()-t0,'ms depois de abrir; na fila:',await p.evaluate(()=>new Promise(r=>{const q=indexedDB.open('approcha',1);q.onsuccess=()=>{const g=q.result.transaction('fila').objectStore('fila').getAll();g.onsuccess=()=>r(g.result.length)}})));
  assert.ok(la,'o registo mantém-se ao reabrir sem rede');
  assert.equal(await p.evaluate(()=>__FALSO.escritas||0),0);
  await c.setOffline(false);await p.evaluate(()=>{delete localStorage.semRede;__FALSO.offline=false;dispatchEvent(new Event('online'))});
  await p.waitForFunction(id=>(__FALSO.db.trabalhos||[]).some(x=>x.id===id),id,{timeout:8000});assert.equal(await p.evaluate(()=>__FALSO.escritas),1,'enviado uma só vez');
  assert.deepEqual(erros,[]);console.log('OK · Registo feito sem rede: guardado, sobrevive a reabrir e segue uma só vez');await c.close();
  for(const [dia,foto] of [['2026-01-10','inverno'],['2026-03-15','gomos'],['2026-04-05','fim'],['2026-04-28','frutinho'],['2026-05-20','jovem'],['2026-06-15','tres'],['2026-08-05','pera'],['2026-08-24','carga'],['2026-09-30','linhas']]){
   const c=await b.newContext({locale:'pt-PT',serviceWorkers:'block'}),p=await c.newPage();await p.clock.setFixedTime(new Date(dia+'T11:00:00Z'));
   const db=demo(dia);db.producoes=db.producoes.filter(x=>x.data<=dia);db.meteo=['e1','e2'].flatMap(e=>db.meteo.filter(x=>x.est===e).slice(-40));if(/-04-|-05-/.test(dia))for(const e of['e1','e2'])for(const d of db.meteo.filter(x=>x.est===e).slice(-4))d.h=d.h.map(x=>({...x,t:16,hr:98,p:.4}));   // tempo de infeção
   await p.addInitScript(D=>{window.__FALSO={sessao:true,db:JSON.parse(D)}},JSON.stringify(db));
   await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(__dirname,'supabase_falso.js'),contentType:TIPO['.js']}:{status:200,body:'',contentType:'text/plain'});const f=path.join(RAIZ,u.pathname);return fs.existsSync(f)?q.fulfill({path:f,contentType:TIPO[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
   await p.goto('http://approcha.local/index.html#painel');await p.waitForSelector('#phero');await p.waitForFunction(()=>/Dados: base de dados partilhada/.test(document.body.textContent)&&document.querySelector('#pRec .diLinha')&&document.querySelector('a.kpi[href="#modelos"]'),null,{timeout:20000});   // as coleções chegam uma a uma
   assert.equal(await p.getAttribute('#phero','data-foto'),foto,dia);
   assert.match(await p.evaluate(()=>getComputedStyle(document.querySelector('#phero')).backgroundImage),new RegExp('ciclo/'+foto+'\\.webp'));
   // ordem dos blocos e atalhos de registo próprios da época; os alertas ativos ficam sempre antes de tudo
   const v=await p.evaluate(()=>{const y=e=>e?.checkVisibility()?Math.round(e.getBoundingClientRect().top+scrollY):null,h=t=>[...document.querySelectorAll('#main h2')].find(x=>x.textContent.trim()===t);
    return{n:+document.querySelector('.ep-faixa').className.match(/ep-(\d)/)[1],pos:{epoca:y(document.querySelector('.ep-faixa')),riscos:y(h('Riscos')),agenda:y(h('Próximos dias no pomar'))},alerta:y(document.querySelector('.alc')),mais:y(document.querySelector('[data-det=painelMais]')),aviso:[...document.querySelectorAll('a.kpi[href="#modelos"] .v')].some(x=>/Atenção|Risco alto/.test(x.textContent)),guardados:document.querySelectorAll('[data-det=painelMais] .ep-faixa,[data-det=painelMais] #pRec .diLinha').length,novos:[...document.querySelectorAll('#main .steps~.row [data-new],#main .note~.row [data-new]')].map(b=>b.dataset.new),cartoes:[...document.querySelectorAll('.ep-pista')].map(x=>x.textContent.trim())}});
   const P=PRIORIDADES[v.n];const vis=Object.keys(v.pos).filter(k=>v.pos[k]!==null);
   assert.deepEqual(vis.sort((a,b)=>v.pos[a]-v.pos[b]),P.ordem.filter(k=>k!=='previsao'&&aVista(k,v.aviso)),dia+' ordem');assert.equal(v.pos.riscos!==null,v.aviso,dia+' um risco em atenção ou alto fica sempre à vista');assert.ok(v.guardados>1&&v.mais>Math.max(...vis.map(k=>v.pos[k])),dia+' o resto em «Ver mais»');assert.deepEqual(v.novos,P.novos,dia+' atalhos');
   if(dia>'2026-03-01'&&dia<'2026-08-31')assert.ok(v.alerta<Math.min(...vis.map(k=>v.pos[k])),dia+' alertas primeiro');
   avisos+=v.aviso;visto[v.n]=v.cartoes.join(' · ');await c.close()}
  assert.ok(avisos,'pelo menos uma época com um risco em atenção ou alto');
  assert.equal(new Set(Object.values(visto)).size,5,'indicadores próprios de cada época');console.log('OK · Indicadores, ordem e atalhos próprios das cinco épocas; riscos ativos à vista em '+avisos+' de 9 datas');if(process.env.VER)console.log(visto)
  console.log('OK · A capa acompanha as nove fases');
 }finally{await b.close();s.close();cdn.close()}})().catch(e=>{console.error(e);process.exit(1)});
