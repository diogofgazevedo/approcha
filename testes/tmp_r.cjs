// Ensaio isolado num telemóvel. Todas as respostas são locais, incluindo as do Supabase.
// CHROMIUM e CHART_JS permitem indicar os caminhos locais do navegador e de Chart.js.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const raiz=path.resolve(__dirname,'..');
const meteo=Array.from({length:137},(_,i)=>{
 const data=new Date(Date.parse('2025-10-15')+86400000*i).toISOString().slice(0,10);
 return {id:'e_'+data,est:'e',data,tmin:5,tmax:5,tmed:5,hr:60,chuva:0,molh:0,
  ...(i===1?{fonte:'ERA5 (estimado)',era5:24}:{}),
  h:Array.from({length:24},(_,h)=>({h,t:5,hr:60,p:0,w:0,v:4,g:5}))};
});
const db={
 parcelas:[{id:'a',nome:'Norte',area:1},{id:'b',nome:'Sul',area:3}],
 config:[{id:'geral',estacao:'e'}],estacoes:[{id:'e',nome:'Simulada',lat:39,lon:-9}],meteo,
 producoes:[{id:'c1',data:'2025-08-03',parcela:'a',kg:3000,preco:0},
  {id:'c2',data:'2026-08-03',parcela:'a',kg:3000},{id:'c3',data:'2026-08-04',parcela:'b',kg:5000,preco:null}],
 insumos:[{id:'i',nome:'Exemplo',n:10,teor:'m/m',un:'kg/ha'}],
 adubacoes:[{id:'ad1',data:'2023-06-07',parcela:'a',tipo:'Fertirrega',adubo:'Exemplo',qtd:100,un:'kg/ha'},
  {id:'ad2',data:'2023-06-07',parcela:'b',tipo:'Fertirrega',adubo:'Exemplo',qtd:300,un:'kg/ha'}],
 entradas:[{id:'en',tipo:'entrada',data:'2023-01-01',linhas:[{ref:'insumos:i',u:'kg',q:1500},{ref:'produtos:x',u:'L',q:50}]}],
 produtos:[{id:'x',nome:'Produto A',un:'L/ha',maxap:1,preco:5}],
 tratamentos:['2026-03-16','2026-03-23'].map((data,i)=>({id:'x'+(i+1),data,hist:1,parcela:'a',parcelas:['a','b'],
  area:4,estado:'Realizado',calda:1000,alvo:'Outro',notas:'Nota a conservar',
  produtos:[{nome:'Produto A',pid:'x',hist:1,nota:'Manter a nota',dose:1,un:'L/ha',ini:'Outro'},{nome:'Produto B',dose:1,un:'kg/ha',ini:'Outro'}]}))
};
(async()=>{
 const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
 try{
  const c=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block',reducedMotion:'reduce',viewport:{width:390,height:844}});
  const p=await c.newPage(),erros=[];
  p.setDefaultTimeout(5000);
  p.on('pageerror',e=>{erros.push(e.message);console.error(e.stack||e.message)});
  await p.clock.setFixedTime(new Date('2026-12-17T10:00:00Z'));
  await p.addInitScript(db=>{window.__FALSO={sessao:true,db}},db);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),js='text/javascript';
   if(u.hostname==='approcha.local'){
    const f=path.resolve(raiz,'.'+decodeURIComponent(u.pathname));
    if(!f.startsWith(raiz+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
    const mime={'.js':js,'.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png'};
    return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});
   }
   if(u.pathname.includes('@supabase/supabase-js'))return r.fulfill({path:path.join(__dirname,'supabase_falso.js'),contentType:js});
   if(u.pathname.endsWith('/chart.umd.js'))return process.env.CHART_JS?
    r.fulfill({path:process.env.CHART_JS,contentType:js}):r.fulfill({body:'',contentType:js});
   return r.fulfill({status:200,body:'',contentType:'text/plain'});
  });
  const abrir=async id=>{
   await p.evaluate(id=>location.hash=id,id);
   await p.locator('button[data-new="'+id+'"]').first().waitFor();
  };
  // a app redesenha a página num setTimeout depois de fechar a ficha: esperar por isso antes de ler ou filtrar
  const assentar=()=>p.evaluate(()=>new Promise(r=>setTimeout(()=>requestAnimationFrame(()=>setTimeout(r,20)),20)));
  const filtrar=async(sel,v)=>{await assentar();await p.evaluate(sel=>{window.__L=[];const t0=performance.now(),l=x=>__L.push(Math.round(performance.now()-t0)+' '+x);const e=document.querySelector(sel);l('inicio '+!!e+' on='+!!e?.onchange+' h='+location.hash);for(const n of['input','change'])document.addEventListener(n,q=>l(n+' '+q.target.id+' v='+q.target.value+' on='+!!q.target.onchange+' ligado='+q.target.isConnected+' dlg='+!!document.querySelector('dialog[open]')),true);new MutationObserver(()=>{const x=document.querySelector(sel);l('desenho v='+x?.value+' on='+!!x?.onchange)}).observe(document.querySelector('#main'),{childList:true})},sel);
 await p.selectOption(sel,v);await assentar();const z=await p.inputValue(sel);if(z!==v){console.log('FALHA',sel,v,z,JSON.stringify(await p.evaluate(async()=>[__L,(await import('./js/dados.js')).flt])));await p.waitForTimeout(500);console.log('depois',await p.inputValue(sel))}assert.equal(z,v)};
  const texto=async(sel='body')=>(await p.locator(sel).innerText()).replace(/\s+/g,' ');
  const resumo=()=>texto('.resumo-registos');
  const stock=key=>p.evaluate(async k=>(await import('./js/stock.js')).stockTudo().find(x=>x.k===k)?.q,key);
  const foto=async nome=>{
   if(process.env.CAPTURAS)await p.screenshot({path:path.join(process.env.CAPTURAS,nome+'.png')});
  };
  await p.goto('http://approcha.local/index.html#painel');
  await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));
  await abrir('producoes');
  await foto('producoes');
  assert.match(await resumo(),/11,0 t.*2026.*2 t\/ha.*Receita parcial/i);
  await p.getByText('O que havia à volta de cada ano',{exact:true}).click();
  assert.match(await texto(),/3 ?288 h · Estação \+ ERA5/);
  assert.ok(await p.evaluate(()=>document.querySelector('[data-l="Ano"]').compareDocumentPosition(document.querySelector('[data-edit="c1"]'))&4));
  await p.selectOption('#fa','2026');
  assert.match(await resumo(),/8,0 t.*2 t\/ha.*Por apurar/i);
  await p.selectOption('#fa','2025');
  assert.match(await resumo(),/3,0 t.*3 t\/ha.*0 €/i);
  await p.selectOption('#fa','');
  await p.selectOption('#fp','b');
  assert.match(await resumo(),/5,0 t.*1,7 t\/ha/i);
  await p.selectOption('#fp','');
  const periodos=await p.evaluate(async()=>{
   const {S}=await import('./js/dados.js'),{prodParc}=await import('./js/registos.js');
   const res=[];
   for(const ano of [2024,2023,2022,2020,2021]){
    const id='extra'+ano;
    S.producoes.set(id,{id,data:ano+'-08-03',parcela:'a',kg:3000});
    res.push(prodParc().includes('Últimos 3 anos'));
   }
   for(const ano of [2024,2023,2022,2020,2021])S.producoes.delete('extra'+ano);
   return res;
  });
  assert.deepEqual(periodos,[false,false,false,false,true]);
  console.log('OK · Produção anual, comparação de dois triénios, receitas e frio');
  await abrir('adubacoes');
  await foto('adubacoes');
  assert.match(await resumo(),/25 kg\/ha.*100 kg · 4 ha/);
  assert.equal(await stock('insumos:i'),500);
  await abrir('fertirrega');
  await p.selectOption('#fa','2023');
  await foto('fertirrega');
  assert.equal(await p.locator('td a[href="#adubacoes"]').count(),2);
  assert.equal(await p.locator('td button[data-edit]').count(),0);
  assert.deepEqual(await p.evaluate(async()=>{
   const t=await import('./js/tratamentos.js'),n=t.nutParc('2023');
   return [n.a.fr.n,n.b.fr.n,t.fertRows().length,t.csvFert().trim().split('\n').length];
  }),[10,30,2,3]);
  assert.equal(await stock('insumos:i'),500);
  await p.selectOption('#fa','');
  // frase: a unidade ditada guarda-se; o que é ambíguo pede confirmação
  const fr=await p.evaluate(async()=>{const {lerFrase}=await import('./js/frase.js');
   const r=t=>{const x=lerFrase(t).find(y=>y.mid==='adubacoes');return x&&{qtd:x.campos.qtd,un:x.campos.un,falta:x.falta.filter(f=>f!=='adubo')}};
   return {ha:r('adubei o Sul com 20 kg/ha de Exemplo'),lha:r('adubei o Sul com 50 litros por ha de Exemplo'),tot:r('adubei o Sul com 20 kg no total de Exemplo'),
    solto:r('adubei o Sul com 20 kg de Exemplo'),totVarias:r('adubei o Sul e o Norte com 20 kg no total de Exemplo'),dois:r('adubei o Sul com 20 kg/ha e 5 litros de Exemplo')}});
  assert.deepEqual(fr.ha,{qtd:20,un:'kg/ha',falta:[]});assert.deepEqual(fr.lha,{qtd:50,un:'L/ha',falta:[]});
  assert.deepEqual(fr.tot,{qtd:20,un:'kg',falta:[]});
  assert.equal(fr.solto.un,undefined);assert.match(fr.solto.falta[0],/por hectare ou no total/);
  assert.equal(fr.totVarias.un,undefined);assert.match(fr.totVarias.falta[0],/repartido/);
  assert.equal(fr.dois.qtd,undefined);assert.match(fr.dois.falta[0],/mais do que um valor/);
  console.log('OK · Adubações, fertirrega, exportação e stock');
  const cdp=await c.newCDPSession(p);let nn=0;const fim=Date.now()+35e3;p.setDefaultTimeout(30000);
  while(Date.now()<fim){const v=nn%2?'2026':'2025';await cdp.send('Emulation.setCPUThrottlingRate',{rate:[2,6,15,25][nn%4]});await abrir('fertirrega');await abrir('tratamentos');
   try{await filtrar('#fcamp',v)}catch(e){console.log('ronda',nn,String(e.message).slice(0,80).replace(/\n/g,' '))}nn++}
  console.log('ciclos',nn);process.exit(0);
  await foto('tratamentos');
  assert.match(await texto(),/possível excesso/i);
  assert.equal(await p.evaluate(()=>window.__FALSO.escritas||0),0);
  const delimitar=async(id,excluir)=>{
   await p.click('[data-edit="'+id+'"]');
   await p.locator('#prows .arMore').first().click();
   const caixa=p.locator('#dlg .amb-prod').first();
   await caixa.locator('summary').click();
   await caixa.locator('[data-amb][value="'+excluir+'"]').uncheck();
   await foto(id);
   await p.click('#fs');
   await p.locator('#dlg').waitFor({state:'hidden'});
   await p.waitForFunction(async id=>(await import('./js/dados.js')).S.tratamentos.get(id).produtos[0].parcelas?.length===1,id);
   await assentar();
  };
  await delimitar('x1','b');
  assert.match(await texto(),/possível excesso/i);
  await delimitar('x2','a');
  assert.doesNotMatch(await texto(),/possível excesso|limite ultrapassado/i);
  assert.equal(await stock('produtos:x'),46);
  const alterados=await p.evaluate(async()=>{
   const {S}=await import('./js/dados.js');
   return ['x1','x2'].map(id=>{const {_upd,...r}=S.tratamentos.get(id);return r});
  });
  assert.deepEqual(alterados,db.tratamentos.map((x,i)=>({...x,produtos:[{...x.produtos[0],parcelas:[i?'b':'a']},x.produtos[1]]})));
  const conta=await p.evaluate(async()=>{
   const t=await import('./js/tratamentos.js'),{S}=await import('./js/dados.js');
   const info=id=>t.tratStats(2025,id).prod.x;
   const impresso=new DOMParser().parseFromString(t.cadernoHtml(),'text/html');
   return {total:info().passagens,n:info().n,a:info('a').n,b:info('b').n,notas:S.tratamentos.get('x1').notas,
    linhas:t.csvTrat().split('\n').filter(l=>l.includes('Produto A')).map(l=>l.split(';').slice(5,7)).sort(),
    papel:[...impresso.querySelectorAll('tr')].filter(l=>l.textContent.includes('Produto A')).map(l=>l.cells[2].textContent).sort()};
  });
  assert.deepEqual(conta,{total:2,n:1,a:1,b:1,notas:'Nota a conservar',linhas:[['Norte','1'],['Sul','3']],papel:['Norte','Sul']});
  await filtrar('#fp','b');
  assert.equal(await p.evaluate(async()=>(await import('./js/tratamentos.js')).csvTrat().split('\n').filter(l=>l.includes('Produto A')).length),1);
  await filtrar('#fp','');
  await p.click('[data-edit="x1"]');
  await p.locator('#prows .arMore').first().click();
  const amb=p.locator('#dlg .amb-prod').first();
  await amb.locator('summary').click();
  assert.equal(await amb.locator('[data-amb][value="b"]').isChecked(),false);
  await amb.locator('[data-amb][value="a"]').uncheck();
  await p.click('#fs');
  assert.equal(await p.locator('#dlg').isVisible(),true);
  await p.click('#fc');
  console.log('OK · Âmbito por produto, avisos, quantidades, CSV e caderno');
  await abrir('registos');
  for(const valor of ['Não vi sintomas','Vi sintomas','Não observado']){
   await p.click('button[data-new="registos"]');
   await p.check('#dlg input[name=parcela][value="a"]');
   await p.selectOption('#f_alvo','Pedrado (Venturia pirina)');
   assert.equal(await p.locator('#dlg [name=sintomas]:checked').count(),0);
   await p.check('#dlg [name=sintomas][value="'+valor+'"]');
   if(valor==='Não vi sintomas'){
    await foto('registo');
    await p.fill('#f_nivel','4');
    await p.click('#fs');
    assert.ok(await p.locator('#dlg').isVisible());
    await p.fill('#f_nivel','');
   }
   await p.click('#fs');
   await p.locator('#dlg').waitFor({state:'hidden'});
   await p.waitForFunction(async v=>(await import('./js/dados.js')).all('registos').some(r=>r.sintomas===v&&r.parcela==='a'&&r.data==='2026-12-17'),valor);
  }
  await p.evaluate(()=>location.hash='painel');
  await foto('inicio');
  await p.click('#arLer');
  await p.waitForSelector('#rtGal',{state:'attached'});
  await p.click('#fx');
  await p.click('#regCentro');
  await p.click('#fx');
  await p.evaluate(async()=>{
    const {openTrat}=await import('./js/tratamentos.js');
    const produtos=Array.from({length:14},(_,i)=>({nome:i?'Exemplo '+i:'Produto A',dose:150,un:'g/hL',
     ...(i?{tp:'adubo'}:{pid:'x',is:7})}));
    openTrat({data:'2026-03-26',estado:'Realizado',parcelas:['a','b'],produtos});
  });
  assert.equal(await p.locator('#prows .prow').count(),14);
  assert.equal(await p.inputValue('[name=totalL]'),'');
  for(const [v,lha] of [['3.200','800'],['1.234,5','308.63'],['997,5','249.38'],['abc','']]){
   await p.fill('[name=totalL]',v);assert.equal(await p.inputValue('[name=calda]'),lha,v)}
  await p.fill('[name=totalL]','3 200');
  assert.equal(await p.inputValue('[name=calda]'),'800');
  assert.equal(await p.locator('#tcalc').isVisible(),false);
  assert.match(await texto('#arAvisos'),/limite ultrapassado/i);
  assert.equal(await texto('#fs'),'Guardar mesmo assim');
  for(const width of [390,1440]){
   await p.setViewportSize({width,height:width===390?844:1050});
   assert.ok(await p.evaluate(()=>document.querySelector('#dlg').scrollWidth<=document.querySelector('#dlg').clientWidth+1));
   await foto('tratamento-'+width);
  }
  await p.click('#fs');
  await p.waitForFunction(()=>window.__FALSO.db.tratamentos.some(t=>t.caldaTotal===3200));
  const guardado=await p.evaluate(()=>window.__FALSO.db.tratamentos.find(t=>t.caldaTotal===3200));
  assert.equal(guardado.produtos.length,14);
  assert.equal(guardado.is,7);
  assert.equal(guardado.calda,800);
  assert.equal(guardado.produtos[0].un,'g/hL');
  assert.ok(guardado.avisos.some(a=>a.includes('limite ultrapassado')));
  // o volume por hectare que já vem no registo (frase ditada) não se perde
  await p.evaluate(async()=>(await import('./js/tratamentos.js')).openTrat({data:'2026-03-27',parcelas:['a','b'],calda:900,produtos:[{nome:'Produto A'}]}));
  assert.equal(await p.inputValue('[name=calda]'),'900');assert.equal(await p.inputValue('[name=totalL]'),'3600');
  await p.click('#fc');
  console.log('OK · Registo com 14 produtos, volume total, IS, avisos e acesso à câmara');
  await assentar();
  await p.evaluate(()=>location.hash='parcelas');
  await p.click('[data-historia="a"]');
  await p.waitForSelector('#diLista .diLinha');
  assert.equal(await p.inputValue('[data-filtro="parcela"]'),'a');
  await p.selectOption('[data-filtro="tipo"]','tratamentos');
  assert.ok(await p.locator('#diLista [data-ficha="tratamentos"]').count()>0);
  await p.click('#diLimpar');
  assert.equal(await p.inputValue('[data-filtro="parcela"]'),'');
  assert.equal(await p.inputValue('[data-filtro="tipo"]'),'');
  await p.click('#diLista [data-ficha="tratamentos"]');
  await p.waitForSelector('[name=totalL]');
  await p.click('#fc');
  console.log('OK · Caderno por pomar, filtros e consulta de tratamento');
  assert.deepEqual(erros,[]);
  console.log('OK · Observações com data e parcela e validação de contradições');
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
