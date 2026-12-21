// Ensaio de campo com fotografias reais (fora do repositório): corre o Tesseract REAL, uma fotografia de cada vez, pelo
// percurso completo da app e grava num JSON o que o leitor preencheu. NÃO lê nenhum gabarito (isso é avaliar-metricas.cjs).
// Uso: TESS_DIR=<pasta com node_modules do tesseract.js> [CHART_JS=…] node testes/avaliar-fotos.cjs <pasta-fotos> <saida.json>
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
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const p=await c.newPage();const erros=[];
 p.on('pageerror',e=>erros.push(e.message));
 if(process.env.LAYOUT==='1')await p.addInitScript(()=>localStorage.setItem('rotulo_layout','1'));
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

 const fs2=require('fs'),dir=process.argv[2],out=[];
 for(const f of fs2.readdirSync(dir).filter(f=>/\.jpe?g$/i.test(f)).sort()){const _t=Date.now();
  await p.evaluate(()=>location.hash='insumos');await p.waitForSelector('#bRot');await p.click('#bRot');
  await p.setInputFiles('#rtGal',[{name:f,mimeType:'image/jpeg',buffer:fs2.readFileSync(path.join(dir,f))}]);
  const t0=Date.now();await p.click('#rtLer');let ok=true;
  try{await p.waitForSelector('#rtProd',{timeout:300000})}catch(e){ok=false}
  const ms=Date.now()-t0;
  const r=await p.evaluate(()=>{const campos={};
   document.querySelectorAll('.rt-row').forEach(row=>{const i=row.querySelector('[data-c]');if(!i)return;campos[i.dataset.c]={v:i.value,e:(row.className.match(/rt-(ok|duv|con|fal)/)||[])[1]||'',nota:(row.querySelector('.rt-orig,.note')?.textContent||'').slice(0,160),deduzido:/Fórmula comercial/.test(row.textContent)&&!i.value}});
   return {texto:[...document.querySelectorAll('.rt-txt')].map(x=>x.textContent).join('\n'),campos,
    cand:[...document.querySelectorAll('input[name=rtCat]')].filter(x=>x.value).map(x=>x.closest('label').textContent.trim().slice(0,100)),
    avisos:[...document.querySelectorAll('.rt-aviso')].map(x=>x.textContent.trim()),
    info:document.querySelector('.rt-info')?.textContent||''}});
  out.push({foto:f,ms,ok,...r});console.error(f,ms);
  await p.keyboard.press('Escape');await p.evaluate(()=>{document.querySelectorAll('dialog').forEach(d=>d.open&&d.close());document.querySelectorAll('.modal,.dlg').forEach(d=>d.remove())});
 }
 fs2.writeFileSync(process.argv[3],JSON.stringify(out,null,1));
 assert.deepEqual(erros,[]);await b.close()})().catch(e=>{console.error(e);process.exit(1)});
