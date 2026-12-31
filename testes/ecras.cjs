// Percorre todos os ecrãs com dados inventados e procura erros, transbordos e botões pequenos demais.
// node testes/ecras.cjs [pasta das capturas] [telemovel|computador] [light|dark] [rota,rota] [AAAA-MM-DD]
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const RAIZ=path.resolve(__dirname,'..'),[pasta,qual,tema,rs,dia='2026-12-22']=process.argv.slice(2).map(x=>x==='-'?'':x);
const TODAS=['painel','parcelas','mapa','estacoes','equipamentos','meteo','previsao','frio','comparar','modelos','tratamentos','produtos','insumos','catalogo','stock','orcamentos','caderno','trabalhos','registos','calibres','regas','fertirrega','adubacoes','producoes','definicoes','estado'];
const TIPO={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
(async()=>{const {demo}=await import('./demo.mjs'),db=demo(dia),b=await chromium.launch();let mal=0;if(pasta)fs.mkdirSync(pasta,{recursive:true});
 const correr=async(ec,cor)=>{const tel=ec==='telemovel',c=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block',reducedMotion:'reduce',colorScheme:cor,viewport:tel?{width:390,height:844}:{width:1366,height:900},hasTouch:tel,isMobile:tel});
  const p=await c.newPage();p.setDefaultTimeout(90000);let r='';const nota=t=>{mal++;console.log(`${ec} ${cor} ${r}: ${t}`)};p.on('pageerror',e=>nota('ERRO '+e.message.slice(0,200)));
  await p.clock.install({time:new Date(dia+'T11:00:00Z')});await p.addInitScript(D=>{window.__FALSO={sessao:true,db:JSON.parse(D)}},JSON.stringify(db));
  await p.route('**/*',async q=>{const u=new URL(q.request().url());if(u.hostname==='approcha.local'){const f=path.join(RAIZ,decodeURIComponent(u.pathname));return f.startsWith(RAIZ+path.sep)&&fs.existsSync(f)?q.fulfill({path:f,contentType:TIPO[path.extname(f)]||'application/octet-stream'}):q.fulfill({status:404,body:''})}
   if(u.pathname.includes('@supabase/supabase-js'))return q.fulfill({path:path.join(__dirname,'supabase_falso.js'),contentType:TIPO['.js']});
   if(u.pathname.endsWith('/chart.umd.js'))return process.env.CHART_JS?q.fulfill({path:process.env.CHART_JS,contentType:TIPO['.js']}):q.continue();
   return q.fulfill({status:200,body:'',contentType:'text/plain'})});
  await p.goto('http://approcha.local/index.html#painel');await p.waitForFunction(()=>document.body.textContent.includes('base de dados partilhada'),null,{timeout:20000});
  const menu=new Set();for(r of rs?rs.split(','):TODAS){await p.evaluate(x=>{location.hash=x},r);await p.waitForFunction(x=>document.querySelector('#main').dataset.vista===x,r);await p.waitForTimeout(250);
   for(const t of await p.evaluate(tel=>{const o=[],W=document.documentElement.clientWidth,ro=x=>{for(;x&&x!==document.body;x=x.parentElement)if(/auto|scroll|hidden/.test(getComputedStyle(x).overflowX))return true;return false};
     if(document.documentElement.scrollWidth>W+1)o.push('a página transborda para '+document.documentElement.scrollWidth);
     for(const e of document.querySelectorAll('#main *')){const q=e.getBoundingClientRect();if(!q.width||!q.height)continue;const n=e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className:'')+' «'+(e.textContent||'').trim().slice(0,30)+'»';
      if((q.right>W+1||q.left<-1)&&!ro(e.parentElement))o.push('fora do ecrã '+n);
      if(tel&&/^(BUTTON|SELECT|SUMMARY)$/.test(e.tagName)&&q.height<34&&!e.matches('.rcc'))o.push('alvo pequeno '+Math.round(q.height)+' px '+n)}
     if(document.querySelectorAll('.subnav').length&&document.querySelectorAll('.subnav .on').length!==1||document.querySelectorAll('.tipos').length&&document.querySelectorAll('.tipos .on').length!==1)o.push('separador por marcar');
     if(!document.querySelector('#main h1'))o.push('sem título');return[...new Set(o)].slice(0,6)},tel))nota(t);
   for(const x of await p.evaluate(()=>[...document.querySelectorAll('#navfull a,.subnav a,.tipos a,main[data-vista=parcelas] a.btn')].map(a=>a.hash.slice(1))))menu.add(x);
   if(pasta){const f=path.join(pasta,`${ec[0]}-${cor}-${r}.png`);await p.setViewportSize({width:tel?390:1366,height:Math.min(tel?2600:2000,await p.evaluate(()=>document.querySelector('#main').scrollHeight+40))});await p.waitForTimeout(120);await p.screenshot({path:f});await p.setViewportSize(tel?{width:390,height:844}:{width:1366,height:900})}}
  if(!rs){r='menu';for(const x of TODAS)if(!menu.has(x))nota('ecrã sem entrada no menu: '+x)}
  await c.close()};
 await Promise.all((qual?[qual]:['telemovel','computador']).flatMap(e=>(tema?[tema]:['light','dark']).map(t=>correr(e,t))));
 await b.close();console.log(mal?mal+' problema(s)':'OK · todos os ecrãs, telemóvel e computador, claro e escuro');process.exitCode=mal?1:0})().catch(e=>{console.error(e);process.exit(1)});
