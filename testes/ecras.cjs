// Percorre todos os ecrãs com dados inventados e procura erros, transbordos e botões pequenos demais.
// No fim (sem rotas escolhidas, ou com a rota «regressoes») repete os problemas já corrigidos em cinco larguras de telemóvel.
// node testes/ecras.cjs [pasta das capturas] [telemovel|computador] [light|dark] [rota,rota] [AAAA-MM-DD]
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const RAIZ=path.resolve(__dirname,'..'),[pasta,qual,tema,rs,dia='2026-12-22']=process.argv.slice(2).map(x=>x==='-'?'':x);
const TODAS=['painel','parcelas','mapa','estacoes','equipamentos','meteo','previsao','frio','comparar','modelos','tratamentos','produtos','insumos','catalogo','stock','orcamentos','caderno','trabalhos','registos','calibres','regas','fertirrega','adubacoes','producoes','definicoes','estado'];
const TIPO={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
(async()=>{const {demo}=await import('./demo.mjs'),db=demo(dia),b=await chromium.launch();let mal=0;if(pasta)fs.mkdirSync(pasta,{recursive:true});
 const leve={...db,meteo:['e1','e2'].flatMap(e=>db.meteo.filter(x=>x.est===e).slice(-60))};
 const abrir=async(ec,cor,larg=390,dados=db)=>{const tel=ec==='telemovel',c=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block',reducedMotion:'reduce',colorScheme:cor,viewport:tel?{width:larg,height:844}:{width:1366,height:900},hasTouch:tel,isMobile:tel});
  const p=await c.newPage();p.setDefaultTimeout(90000);const v={c,p,tel,r:'',nota:t=>{mal++;console.log(`${ec} ${v.larg?v.larg+' px ':''}${cor} ${v.r}: ${t}`)}};p.on('pageerror',e=>v.nota('ERRO '+e.message.slice(0,200)));
  await p.clock.install({time:new Date(dia+'T11:00:00Z')});await p.addInitScript(D=>{window.__FALSO={sessao:true,db:JSON.parse(D)}},JSON.stringify(dados));
  await p.route('**/*',async q=>{const u=new URL(q.request().url());if(u.hostname==='approcha.local'){const f=path.join(RAIZ,decodeURIComponent(u.pathname));return f.startsWith(RAIZ+path.sep)&&fs.existsSync(f)?q.fulfill({path:f,contentType:TIPO[path.extname(f)]||'application/octet-stream'}):q.fulfill({status:404,body:''})}
   if(u.pathname.includes('@supabase/supabase-js'))return q.fulfill({path:path.join(__dirname,'supabase_falso.js'),contentType:TIPO['.js']});
   if(u.pathname.endsWith('/chart.umd.js'))return process.env.CHART_JS?q.fulfill({path:process.env.CHART_JS,contentType:TIPO['.js']}):q.continue();
   return q.fulfill({status:200,body:'',contentType:'text/plain'})});
  await p.goto('http://approcha.local/index.html#painel');await p.waitForFunction(()=>document.body.textContent.includes('base de dados partilhada'),null,{timeout:20000});
  return v};
 const ir=async(v,x)=>{v.r=x;await v.p.evaluate(x=>{location.hash=x},x);await v.p.waitForFunction(x=>document.querySelector('#main').dataset.vista===x,x);await v.p.waitForTimeout(250)};
 const correr=async(ec,cor)=>{const v=await abrir(ec,cor),{c,p,tel,nota}=v;
  const menu=new Set();for(const r of rs?rs.split(','):TODAS){await ir(v,r);
   for(const t of await p.evaluate(tel=>{const o=[],W=document.documentElement.clientWidth,ro=x=>{for(;x&&x!==document.body;x=x.parentElement)if(/auto|scroll|hidden/.test(getComputedStyle(x).overflowX))return true;return false};
     if(document.documentElement.scrollWidth>W+1)o.push('a página transborda para '+document.documentElement.scrollWidth);
     for(const e of document.querySelectorAll('#main *')){const q=e.getBoundingClientRect();if(!q.width||!q.height)continue;const n=e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className:'')+' «'+(e.textContent||'').trim().slice(0,30)+'»';
      if((q.right>W+1||q.left<-1)&&!ro(e.parentElement))o.push('fora do ecrã '+n);
      if(tel&&/^(BUTTON|SELECT|SUMMARY)$/.test(e.tagName)&&q.height<34&&!e.matches('.rcc'))o.push('alvo pequeno '+Math.round(q.height)+' px '+n)}
     if(document.querySelectorAll('.subnav').length&&document.querySelectorAll('.subnav .on').length!==1||document.querySelectorAll('.tipos').length&&document.querySelectorAll('.tipos .on').length!==1)o.push('separador por marcar');
     if(!document.querySelector('#main h1'))o.push('sem título');return[...new Set(o)].slice(0,6)},tel))nota(t);
   for(const x of await p.evaluate(()=>[...document.querySelectorAll('#navfull a,.subnav a,.tipos a,main[data-vista=parcelas] a.btn')].map(a=>a.hash.slice(1))))menu.add(x);
   if(pasta){const f=path.join(pasta,`${ec[0]}-${cor}-${r}.png`);await p.setViewportSize({width:tel?390:1366,height:Math.min(tel?2600:2000,await p.evaluate(()=>document.querySelector('#main').scrollHeight+40))});await p.waitForTimeout(120);await p.screenshot({path:f});await p.setViewportSize(tel?{width:390,height:844}:{width:1366,height:900})}}
  if(!rs){v.r='menu';for(const x of TODAS)if(!menu.has(x))nota('ecrã sem entrada no menu: '+x)}
  await c.close()};
// Problemas já corrigidos que não podem voltar (revisão do Codex, 31-12-2026)
 const regressoes=async(ec,cor,largs)=>{const v=await abrir(ec,cor,largs[0],leve);for(const larg of largs){await v.p.setViewportSize({width:larg,height:v.tel?844:900});await verificar(v,cor,larg)}await v.c.close()};
 const verificar=async(v,cor,larg)=>{v.larg=larg;const{p,tel,nota}=v,vista=()=>p.evaluate(()=>document.querySelector('#main').dataset.vista);
  const foto=async(n,sel)=>{if(pasta&&tel){await p.locator(sel).first().scrollIntoViewIfNeeded();await p.screenshot({path:path.join(pasta,`r-${larg}-${cor}-${n}.png`)})}};
  // 1. Hoje: «Caderno de campo» abre o caderno, e não os tratamentos
  await ir(v,'painel');await foto('hoje','a.btn:text-is("Caderno de campo")');await p.click('#main a.btn:text-is("Caderno de campo")');await p.waitForTimeout(200);if(await vista()!=='caderno')nota('«Caderno de campo» abre '+await vista());
  // 2. Pomares: botões fora do mapa, nomes sem se tocarem
  await ir(v,'parcelas');await foto('pomares','.omctl');
  for(const t of await p.evaluate(()=>{const o=[],q=e=>e.getBoundingClientRect(),toca=(a,b)=>a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1,W=document.documentElement.clientWidth,m=q(document.querySelector('#om')),B=[...document.querySelectorAll('[data-mz]')],N=[...document.querySelectorAll('#omsv .oml:not(.ofr)')].filter(e=>e.getAttribute('text-anchor')!=='start');
    if(B.length!==4)o.push(B.length+' botões do mapa');if(new Set(B.map(b=>Math.round(q(b).top))).size!==1)o.push('botões do mapa em mais de uma linha');
    for(const b of B){const r=q(b);if(r.width<44||r.height<44)o.push('botão do mapa pequeno');if(toca(r,m))o.push('botão por cima do mapa');if(r.right>W||r.left<0)o.push('botão do mapa fora do ecrã')}
    if(N.length!==9)o.push(N.length+' nomes no mapa');N.forEach((a,i)=>N.slice(i+1).forEach(b=>{if(toca(q(a),q(b)))o.push('nomes sobrepostos: '+a.textContent+' / '+b.textContent)}));
    for(const n of N){const r=q(n);if(r.left<m.left||r.right>m.right||r.top<m.top||r.bottom>m.bottom)o.push('nome cortado: '+n.textContent)}
    if(m.width<600&&!N.some(n=>n.querySelectorAll('tspan').length===2))o.push('nomes compostos numa só linha');return o}))nota(t);
  const quadro=()=>p.evaluate(()=>document.querySelector('#omsv').getAttribute('viewBox').split(' ').map(Number)),bt=async z=>{await p.click(`[data-mz=${z}]`);await p.waitForTimeout(80);return quadro()};
  const q0=await quadro(),q1=await bt('in'),q2=await bt('out'),q3=await bt('all'),q4=await bt('fit');
  if(!(q1[2]<q0[2]))nota('+ não aproxima');if(!(q2[2]>q1[2]))nota('− não afasta');if(!(q3[2]>q0[2]*2))nota('concelho não mostra tudo');if(q4.some((x,i)=>Math.abs(x-q0[i])>1))nota('enquadrar não volta às parcelas');
  // toque numa parcela: abre o mapa completo nessa parcela, com os botões e o editor de sempre
  const alvo=await p.evaluate(()=>{const e=document.querySelectorAll('#omsv [data-mp]')[4],r=e.getBoundingClientRect();return{id:e.dataset.mp,x:r.left+r.width/2,y:r.top+r.height/2}});
  await p.mouse.click(alvo.x,alvo.y);await p.waitForTimeout(400);
  const m=await p.evaluate(()=>({v:document.querySelector('#main').dataset.vista,on:document.querySelector('.mpi.on')?.dataset.mpsel,bt:document.querySelectorAll('#om .omz [data-mz]').length,partidos:document.querySelectorAll('#omsv tspan').length}));
  if(m.v!=='mapa'||m.on!==alvo.id)nota(`toque na parcela ${alvo.id} abriu ${m.v} ${m.on}`);if(m.bt!==4)nota('mapa completo sem os quatro botões');if(m.partidos)nota('o mapa completo mudou os nomes');
  v.r='mapa';const g0=await quadro(),g1=await bt('in');if(!(g1[2]<g0[2]))nota('+ não aproxima');
  await p.click(`[data-mpdraw="${alvo.id}"]`);await p.waitForTimeout(200);const ed=await p.evaluate(()=>[document.querySelectorAll('#omsv [data-v]').length,document.querySelector('#omb').hidden]);if(ed[0]<3||ed[1])nota('o editor de contornos não abre');await p.click('#omb [data-mpa=cancel]');if(await p.evaluate(()=>!document.querySelector('#omb').hidden))nota('o editor não fecha');
  // 3. Produtos: os três tipos inteiros à vista, e a funcionar
  await ir(v,'produtos');await foto('produtos','.tipos');
  for(const [x,t] of [['insumos','Adubos e adjuvantes'],['catalogo','Catálogo DGAV'],['produtos','Fitofármacos']]){
   await p.click(`.tipos a:text-is("${t}")`);await p.waitForTimeout(200);v.r=x;if(await vista()!==x)nota(`«${t}» abre ${await vista()}`);
   for(const e of await p.evaluate(t=>{const o=[],W=document.documentElement.clientWidth,c=document.querySelector('.tipos'),A=[...c.querySelectorAll('a')];if(A.length!==3)o.push(A.length+' separadores');if(c.scrollWidth>c.clientWidth+1)o.push('separadores com deslize');if(c.querySelector('.on')?.textContent!==t)o.push('separador errado marcado');
     for(const a of A){const r=a.getBoundingClientRect();if(r.left<0||r.right>W)o.push('separador cortado: '+a.textContent);if(r.height<44)o.push('separador baixo: '+Math.round(r.height)+' px');if(a.scrollWidth>a.clientWidth+1)o.push('texto a sair do separador: '+a.textContent);if(getComputedStyle(a).textAlign!=='center')o.push('texto por centrar')}return o},t))nota(e)}
  await ir(v,'regas');if(await p.evaluate(()=>getComputedStyle(document.querySelector('.tipos')).display)!=='inline-flex')nota('os outros separadores mudaram')};
 const temas=tema?[tema]:['light','dark'],so=rs==='regressoes';
 if(!so)await Promise.all((qual?[qual]:['telemovel','computador']).flatMap(e=>temas.map(t=>correr(e,t))));
 if(!rs||so)for(const[ec,l]of[['telemovel',[320,360,375,390,430]],['computador',[1366]]])if(!qual||qual===ec)await Promise.all(temas.map(t=>regressoes(ec,t,l)));
 await b.close();console.log(mal?mal+' problema(s)':'OK · todos os ecrãs, telemóvel e computador, claro e escuro');process.exitCode=mal?1:0})().catch(e=>{console.error(e);process.exit(1)});
