// Ensaio com o Tesseract REAL (motor e português de node_modules, sem rede) sobre imagens de rótulo desenhadas
// no navegador: texto em letra normal, com tabelas, vírgulas decimais e erros próprios do OCR. NÃO substitui
// os rótulos fotografados nem o iPhone. Não corre no CI (precisa de `npm i tesseract.js@5.1.1 @tesseract.js-data/por`).
// Uso: TESS_DIR=<pasta com node_modules> [CHART_JS=…] node testes/tesseract-real.cjs [pasta-com-fotos-reais]
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const R=path.resolve(__dirname,'..'),TD=process.env.TESS_DIR;if(!TD){console.error('Defina TESS_DIR');process.exit(2)}
const NM=path.join(TD,'node_modules');
const ROTULOS={
 frente:`<h1>LIQUIFOL 6-3-10</h1><p>Fertilizante líquido NPK em suspensão</p><p>Conteúdo líquido: 10 L</p><p>Fabricado por TIMAC AGRO</p>`,
 tabela:`<h2>Composição (% m/v)</h2><table><tr><td>Azoto (N) total</td><td>7,2 %</td></tr><tr><td>Pentóxido de fósforo (P2O5)</td><td>3,6 %</td></tr><tr><td>Óxido de potássio (K2O)</td><td>12,0 %</td></tr><tr><td>Boro (B)</td><td>0,05 %</td></tr></table><p>Densidade: 1,20 kg/L &nbsp; pH: 6-7</p>`};
(async()=>{const b=await chromium.launch();
 const imgs=[];
 if(process.argv[2]){for(const f of fs.readdirSync(process.argv[2]).filter(f=>/\.(jpe?g|png)$/i.test(f)).sort())imgs.push({name:f,buffer:fs.readFileSync(path.join(process.argv[2],f)),mimeType:/png$/i.test(f)?'image/png':'image/jpeg'})}
 else{const pg=await (await b.newContext({deviceScaleFactor:2})).newPage();
  for(const [n,h] of Object.entries(ROTULOS)){await pg.setContent(`<body style="margin:0;background:#fff"><div id=r style="width:900px;padding:30px;font:34px/1.5 Arial,sans-serif;color:#111">${h}<style>td{padding:6px 24px 6px 0;font-size:34px}h1{font-size:60px;margin:0}h2{font-size:40px}</style></div></body>`);
   imgs.push({name:n+'.png',mimeType:'image/png',buffer:await pg.locator('#r').screenshot()})}}
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const p=await c.newPage();const erros=[];
 p.on('pageerror',e=>erros.push(e.message));
 await p.addInitScript(()=>{window.__FALSO={db:{parcelas:[{id:'a',nome:'N',area:1}],config:[{id:'geral',estacao:'e'}],estacoes:[{id:'e',nome:'S',lat:39,lon:-9}],meteo:[],insumos:[]},sessao:true}});
 const local={'tesseract.min.js':'tesseract.js/dist/tesseract.min.js','worker.min.js':'tesseract.js/dist/worker.min.js'};
 await p.route(/^https?:/,r=>{const u=new URL(r.request().url()),base=path.basename(u.pathname),js='text/javascript';
  if(u.hostname==='approcha.local'){const f=path.resolve(R,'.'+decodeURIComponent(u.pathname));return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f,contentType:{'.js':js,'.css':'text/css','.html':'text/html','.json':'application/json'}[path.extname(f)]||'application/octet-stream'}):r.fulfill({status:404,body:''})}
  if(u.pathname.includes('@supabase/supabase-js'))return r.fulfill({path:path.join(__dirname,'supabase_falso.js'),contentType:js});
  if(u.pathname.endsWith('/chart.umd.js'))return process.env.CHART_JS?r.fulfill({path:process.env.CHART_JS,contentType:js}):r.fulfill({body:'',contentType:js});
  if(local[base])return r.fulfill({path:path.join(NM,local[base]),contentType:js});
  if(/tesseract-core/.test(base)){const f=path.join(NM,'tesseract.js-core',base);return fs.existsSync(f)?r.fulfill({path:f,contentType:base.endsWith('.wasm')?'application/wasm':js}):r.fulfill({status:404,body:''})}
  if(/\.traineddata/.test(base))return r.fulfill({path:path.join(NM,'@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz'),contentType:'application/octet-stream'});
  return r.fulfill({status:200,body:''})});
 await p.goto('http://approcha.local/index.html#painel');await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));
 await p.evaluate(()=>location.hash='insumos');await p.waitForSelector('#bRot');await p.click('#bRot');
 await p.setInputFiles('#rtGal',imgs);
 const t0=Date.now();await p.click('#rtLer');await p.waitForSelector('#rtProd',{timeout:240000});
 const ms=Date.now()-t0;
 const r=await p.evaluate(()=>{const g=k=>document.querySelector(`[data-c=${k}]`)?.value;const est=k=>document.querySelector(`[data-c=${k}]`)?.closest('.rt-row')?.className.replace('rt-row ','');
  return {textos:[...document.querySelectorAll('.rt-txt')].map(x=>x.textContent),campos:Object.fromEntries(['n','p','k','b','teor','dens','estado','emb','ph','fab'].map(k=>[k,[g(k),est(k)]]))}});
 console.log('Tempo de leitura:',Math.round(ms/1000)+' s para '+imgs.length+' fotografias');
 for(const [i,t] of r.textos.entries())console.log('--- texto OCR da fotografia '+(i+1)+':\n'+t.trim());
 console.log('--- campos:',JSON.stringify(r.campos));
 if(!process.argv[2]){
  const c2=r.campos;let ok=0,tot=0;const cmp=(k,v)=>{tot++;if(c2[k][0]===v)ok++;else console.log('  ✗',k,'esperado',v,'obtido',c2[k][0])};
  cmp('n','7,2');cmp('p','3,6');cmp('k','12');cmp('b','0,05');cmp('teor','m/v');cmp('dens','1,2');cmp('estado','líquido');cmp('emb','10 L');cmp('ph','6-7');
  console.log(`Campos certos: ${ok} de ${tot}`);
 }
 assert.deepEqual(erros,[]);await b.close()})().catch(e=>{console.error(e);process.exit(1)});
