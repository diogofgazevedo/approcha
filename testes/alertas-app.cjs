// Na app a correr: alertas de lavagem por alvo e parcela, resumo das regas e importação do histórico.
// PASTA=publica corre sobre o site como sai do publicar.sh.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const RAIZ=path.resolve(process.env.PASTA||path.join(__dirname,'..')),T={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.json':'application/json'};
(async()=>{const {demo}=await import('./demo.mjs'),b=await chromium.launch();try{
 const abre=async(rota,dia,muda=()=>{})=>{
  const c=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block'}),p=await c.newPage();p.erros=[];p.setDefaultTimeout(8000);p.on('pageerror',e=>p.erros.push(e.message));
  const db=demo(dia);db.meteo=db.meteo.slice(-120).concat(db.meteo.filter(x=>x.est==='e1').slice(-120)).filter((x,i,a)=>a.findIndex(y=>y.id===x.id)===i);muda(db);
  await p.clock.install({time:new Date(dia+'T11:00:00Z')});
  await p.addInitScript(D=>{window.__FALSO={sessao:true,db:JSON.parse(D)}},JSON.stringify(db));
  p.semModulo=false;
  await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(__dirname,'supabase_falso.js'),contentType:T['.js']}:/chart.umd/.test(u.href)&&process.env.CHART_JS?{path:process.env.CHART_JS,contentType:T['.js']}:/chart.umd/.test(u.href)?null:{status:200,body:'',contentType:'text/plain'}).catch(()=>q.continue());
   if(p.semModulo&&/historico\.js/.test(u.pathname))return q.abort();
   const f=path.join(RAIZ,u.pathname);return !/historico\.json$/.test(f)&&fs.existsSync(f)?q.fulfill({path:f,contentType:T[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
  await p.goto('http://approcha.local/index.html#'+rota);await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));return p};
 const lavagens=p=>p.evaluate(()=>treatAlerts().filter(a=>a.tipo==='lavagem').map(a=>({id:a.id,s:a.s.replace(/<[^>]+>/g,'')})));
 // chuva certa: 30 mm a 28 de março, nada depois de 2 de abril
 const D='2026-04-05',chove=db=>db.meteo.forEach(m=>{const v=m.data==='2026-03-28'?30:0;m.chuva=v;m.h.forEach((x,i)=>x.p=i?0:v)});
 const mist=db=>db.tratamentos.find(x=>x.id==='t9'),um=['p0','p1'];

 let p=await abre('painel',D,db=>{chove(db);db.tratamentos=db.tratamentos.filter(x=>x.id!=='t9')});
 let L=await lavagens(p);assert.deepEqual(L.map(a=>a.id),['lav:t6']);assert.match(L[0].s,/30 mm de chuva desde 24\/03\/2026 .*\(Pedrado\)\. Verifique/);await p.context().close();
 p=await abre('painel',D,chove);
 assert.equal(await p.evaluate(()=>__FALSO.db.tratamentos.find(x=>x.id==='t9').data),'2026-04-02');
 assert.deepEqual(await lavagens(p),[],'a mistura de 02/04 leva pedrado em produtos[].ini');
 const prot=await p.evaluate(async()=>{const m=await import('./js/modelos.js'),d=await import('./js/dados.js');const R=m.riskCal(d.stationOf());return R.rows.slice(0,2).map(r=>[r.k,r.prot.some(q=>q.id==='t9'),!!r.cells.find(c=>c.d===R.t0).prot])});
 assert.deepEqual(prot,[['ped',true,true],['stem',true,true]],'calendário de riscos de acordo com os alertas');await p.context().close();
 p=await abre('painel',D,db=>{chove(db);const x=mist(db);x.produtos=x.produtos.map(q=>/Pedrado/.test(q.ini||'')?{...q,parcelas:um}:q)});
 L=await lavagens(p);assert.equal(L.length,1);
 const nomes=await p.evaluate(async()=>{const {S}=await import('./js/dados.js');return [...S.parcelas.values()].map(x=>[x.id,x.nome])});
 const onde=L[0].s.split(', em ')[1];for(const [id,n] of nomes)assert.equal(onde.includes(n),!um.includes(id),n);
 const parc=await p.evaluate(async()=>{const m=await import('./js/modelos.js'),d=await import('./js/dados.js');const R=m.riskCal(d.stationOf()),c=R.rows[0].cells.find(c=>c.d===R.t0);return [!!c.prot,c.parcial,c.falta.length]});
 assert.deepEqual(parc,[false,true,nomes.length-2]);assert.deepEqual(p.erros,[]);await p.context().close();
 console.log('OK · Lavagem pela chuva: todos os alvos da mistura e só as parcelas por repetir');


 // proteção por confirmar: nem protegido, nem repetir; esclarece-se num só passo
 const pend=db=>{chove(db);const x=mist(db);x.produtos=x.produtos.map(q=>({...q,porConfirmar:true}))};
 const estado=()=>p.evaluate(async()=>{const m=await import('./js/modelos.js'),d=await import('./js/dados.js');const R=m.riskCal(d.stationOf()),c=R.rows[0].cells.find(c=>c.d===R.t0);return {prot:!!c.prot,duvida:c.duvida.length,tipos:treatAlerts().filter(a=>a.tipo!=='obs').map(a=>a.id)}});
 p=await abre('painel',D,pend);
 assert.deepEqual(await estado(),{prot:false,duvida:nomes.length,tipos:['conf:t9']});
 const al=p.locator('.alc .alr');assert.equal(await al.count(),1);assert.match(await al.innerText(),/Proteção por confirmar[\s\S]*02\/04\/2026[\s\S]*todas as parcelas/);assert.doesNotMatch(await al.innerText(),/repetir|tratar/i);
 if(process.env.CAPTURAS){await al.scrollIntoViewIfNeeded();await p.screenshot({path:path.join(process.env.CAPTURAS,'conf-alerta.png')})}
 await p.evaluate(()=>location.hash='modelos');await p.waitForSelector('.rcp.conf');await p.locator('.rcc.hj').first().click();
 assert.match(await p.locator('#rcd').innerText(),/Proteção por confirmar/);assert.doesNotMatch(await p.locator('#rcd').innerText(),/Protegido pelo|Sem tratamento/);
 if(process.env.CAPTURAS){await p.locator('.rcal').screenshot({path:path.join(process.env.CAPTURAS,'conf-calendario.png')})}
 await p.click('#rcd [data-conf]');await p.click('#cfG');assert.match(await p.locator('#cfE').innerText(),/pelo menos uma/);
 await p.locator('#cfP input').first().check();await p.click('#cfG');assert.match(await p.locator('#cfE').innerText(),/sem nenhum produto/,'não deixa parcelas vazias sem acertar a área');
 if(process.env.CAPTURAS){await p.waitForTimeout(400);await p.screenshot({path:path.join(process.env.CAPTURAS,'conf-escolha.png')})}
 await p.click('#cfT');await p.click('#cfG');await p.waitForFunction(()=>!document.querySelector('#dlg').open);
 assert.deepEqual(await estado(),{prot:true,duvida:0,tipos:[]});
 const guardado=await p.evaluate(async()=>(await import('./js/dados.js')).S.tratamentos.get('t9'));assert.equal(await p.evaluate(()=>__FALSO.escritas),1,'uma só escrita');assert.equal(guardado.produtos.length,13);assert.ok(guardado.produtos.every(q=>q.parcelas.length===nomes.length&&!('porConfirmar' in q)&&q.dose!=null));
 assert.deepEqual(p.erros,[]);await p.context().close();
 // só o fungicida do pedrado por confirmar: escolher uma parcela mantém o aviso de lavagem nas outras
 p=await abre('painel',D,db=>{chove(db);const x=mist(db);x.produtos=x.produtos.map(q=>/Pedrado/.test(q.ini||'')?{...q,porConfirmar:true}:q)});
 await p.click('.alc [data-conf]');await p.locator('#cfP input').first().check();await p.click('#cfG');await p.waitForFunction(()=>!document.querySelector('#dlg').open);
 L=await lavagens(p);assert.equal(L.length,1);assert.ok(!L[0].s.split(', em ')[1].includes(nomes[0][1])&&L[0].s.includes(nomes[1][1]));assert.deepEqual((await estado()).tipos.filter(i=>/^conf/.test(i)),[]);
 // a ficha abre com os produtos por confirmar à vista
 assert.deepEqual(p.erros,[]);await p.context().close();
 p=await abre('painel',D,pend);await p.click('.alc [data-conf]');await p.click('#cfF');await p.waitForSelector('.amb-prod[data-modo=rever][open] [data-todas-prod]');const nAb=()=>p.locator('.amb-prod[open]').count(),ab=await nAb();assert.ok(ab>0);await p.click('[data-addtp=adubo]');assert.equal(await nAb(),ab,'redesenhar os produtos não fecha as parcelas');assert.deepEqual(p.erros,[]);await p.context().close();
 // o catálogo DGAV chega enquanto se escolhe um filtro: a página espera e a escolha não se perde
 p=await abre('painel',D,db=>{db.sifito=[{id:'_meta',atualizado:'2026-12-01',blocos:['s1']},{id:'s1',p:[{id:1,nome:'Produto lento',subst:'x',usos:[]}]}]});await p.evaluate(()=>{window.__FALSO.atraso={sifito:700};location.hash='tratamentos'});await p.waitForSelector('#fcamp');await p.focus('#fcamp');
 await p.evaluate(()=>{window.__el=document.querySelector('#fcamp')});await p.waitForTimeout(1500);assert.ok(await p.evaluate(()=>window.__el.isConnected),'redesenhou a meio da escolha');
 await p.selectOption('#fcamp','all');await p.waitForFunction(()=>!window.__el.isConnected);await p.waitForTimeout(400);assert.equal(await p.inputValue('#fcamp'),'all');assert.deepEqual(p.erros,[]);await p.context().close();
 console.log('OK · Proteção por confirmar: alerta, calendário e esclarecimento das parcelas');

 p=await abre('regas','2026-08-24',db=>{db.regas=['p0','p4'].map((parcela,i)=>({id:'g'+i,data:'2026-08-20',parcela,horas:3,mm:27,m3:270*(i+1)}))});
 const k=(await p.locator('.kpi').allInnerTexts()).join(' | ');assert.match(k,/Dotação média\s+27 mm/i);assert.match(k,/Volume total\s+810 m³/i);await p.context().close();
 console.log('OK · Regas: 27 mm em duas parcelas são 27 mm; volumes somados');

 // histórico: sem o ficheiro no site, com o ficheiro escolhido no aparelho, e sem o módulo (sem rede)
 p=await abre('definicoes','2026-08-24',db=>{db.tratamentos=[]});
 await p.click('#bHist');await p.waitForSelector('#hFich',{state:'attached'});assert.match(await p.locator('#frm').innerText(),/deixou de ser publicado no site, por privacidade/);
 await p.setInputFiles('#hFich',{name:'x.json',mimeType:'application/json',buffer:Buffer.from('{"a":1}')});await p.waitForFunction(()=>/Não serve/.test(document.querySelector('#hErro').textContent));
 const hist={_formato:'approcha-historico',gerado:'2026-01-01',calibres:[],adubos:[],tratamentos:[{data:'2025-04-02',alvo:'Pedrado (Venturia pirina)',parcelas:[nomes[0][1]],produtos:[{nome:'Fungal A',dose:2,un:'kg/ha'}]}]};
 await p.setInputFiles('#hFich',{name:'historico.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(hist))});
 await p.waitForSelector('#fs');assert.match(await p.locator('#frm').innerText(),/Tratamentos a criar\s+1/);assert.equal(await p.evaluate(async()=>(await import('./js/dados.js')).S.tratamentos.size),0,'ver não grava');
 await p.click('#fs');await p.waitForFunction(async()=>(await import('./js/dados.js')).S.tratamentos.size===1);
 await p.evaluate(()=>location.hash='definicoes');await p.click('#bHist');await p.waitForSelector('#fs');assert.match(await p.locator('#frm').innerText(),/Tratamentos a criar\s+0/,'não duplica');
 assert.deepEqual(p.erros,[]);await p.context().close();
 p=await abre('definicoes','2026-08-24');p.semModulo=true;await p.click('#bHist');await p.waitForFunction(()=>/Não foi possível abrir a importação/.test(document.body.textContent));assert.deepEqual(p.erros,[]);await p.context().close();
 console.log('OK · Histórico: aviso sem o ficheiro, importação com ele, sem duplicar, e sem rede não dá erro');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
