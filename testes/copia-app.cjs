// Cópia de segurança na app a correr: exportar, repor numa base vazia, repor a dobrar, ficheiro antigo, ligação que cai a meio e sem rede.
// node testes/copia-app.cjs [PASTA com <coleção>.jsonl]: com dados descarregados só mostra contagens. SITE=pasta testa outra versão da app.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const RAIZ=path.resolve(process.env.SITE||path.join(__dirname,'..')),PASTA=process.argv[2],T={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.json':'application/json'};
(async()=>{const {antigo}=await import('./antigo.mjs'),{demo}=await import('./demo.mjs'),b=await chromium.launch();try{
 let db={};
 if(PASTA)for(const f of fs.readdirSync(PASTA).filter(f=>f.endsWith('.jsonl')))db[f.slice(0,-6)]=fs.readFileSync(path.join(PASTA,f),'utf8').split('\n').filter(Boolean).map(l=>{const o=JSON.parse(l);return{...o.data,id:o.id}});
 else{db=demo('2026-12-22');const m={};for(const {id,est,data,...d} of db.meteo){const k=est+'_'+data.slice(0,7);((m[k]=m[k]||{id:k,est,mes:data.slice(0,7),fonte:'Ecowitt',dias:{}}).dias)[data]=d;if(data.endsWith('5'))delete d.fonte}db.meteo=Object.values(m);db.config.push({id:'prevhist',dias:{'2026-12-23':{1:{P:[1,2,3]}}}});db.sifito=[...Array(14)].map((_,i)=>({id:i?'s'+i:'_meta',...(i?{p:[{id:i,nome:'Prod '+i,usos:[]}]}:{data:'2026-12-01'})}))}
 const n=o=>Object.fromEntries(Object.entries(o).filter(([,l])=>l.length).map(([k,l])=>[k,l.length]).sort()),total=Object.values(n(db)).reduce((a,x)=>a+x,0);
 const semHora=l=>Object.fromEntries(l.map(({_upd,...x})=>[x.id,x]));
 const abre=async(d,{local=false}={})=>{const c=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block',acceptDownloads:true,viewport:{width:390,height:844}}),p=await c.newPage();p.erros=[];p.setDefaultTimeout(60000);p.on('pageerror',e=>p.erros.push(e.message));
  await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(__dirname,'supabase_falso.js'),contentType:T['.js']}:/chart.umd/.test(u.href)&&process.env.CHART_JS?{path:process.env.CHART_JS,contentType:T['.js']}:{status:200,body:'',contentType:'text/plain'});
   if(u.pathname==='/base.json')return q.fulfill({body:JSON.stringify(d),contentType:T['.json']});const f=path.join(RAIZ,u.pathname);return fs.existsSync(f)?q.fulfill({path:f,contentType:T[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
  await p.addInitScript(local=>{const x=new XMLHttpRequest();x.open('GET','/base.json',false);x.send();window.__FALSO={sessao:!local,db:JSON.parse(x.responseText)}},local);
  await p.goto('http://approcha.local/index.html#definicoes');if(local){await p.click('#lg_l');await p.waitForSelector('#bRs');return p}await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));await p.waitForSelector('#bBk');return p};
 const exporta=async p=>{const[d]=await Promise.all([p.waitForEvent('download'),p.click('#bBk')]);return fs.readFileSync(await d.path(),'utf8')};
 const escolhe=async(p,t)=>{await p.setInputFiles('#rsF',{name:'c.json',mimeType:'application/json',buffer:Buffer.from(t)});await p.waitForSelector('#rpG, #frm [role=alert]')};
 const restaura=async(p,t)=>{await escolhe(p,t);await p.click('#rpG');await p.waitForFunction(()=>/restaurados|falhou|não ficaram/.test(document.querySelector('#frm').textContent));const r=await p.locator('#frm').innerText();await p.click('#fx');return r};
 const guardado=p=>p.evaluate(()=>window.__FALSO.db);
 const vazia={config:[{id:'geral',nome:'Vazia'}]};

 // 1. exportar tudo e repor numa base vazia
 let p=await abre(db);const txt=await exporta(p),F=JSON.parse(txt);assert.equal(F.documentos,total);assert.deepEqual(F.colecoes,n(db));assert.ok(F.colecoes.sifito);
 await escolhe(p,txt);assert.match(await p.locator('#frm').innerText(),/Não falta nada/);assert.ok(await p.locator('#rpG').isDisabled());await p.click('#fx');
 assert.equal(await p.evaluate(()=>window.__FALSO.escritas||0),0,'exportar e analisar não escreve nada');assert.deepEqual(p.erros,[]);
 console.log(`OK · Exportação: ${total} documentos, ${F.colecoes.sifito} do catálogo DGAV, ${(txt.length/1e6).toFixed(1)} MB; repor sobre a própria base não muda nada`);
 // sem rede: sai com o que está no aparelho, e avisa; repor recusa-se
 await p.waitForTimeout(1800);await p.evaluate(()=>{window.__FALSO.offline=true});const off=JSON.parse(await exporta(p));assert.match(off.aviso,/sem rede/);assert.ok(off.docs.length>=total-F.colecoes.sifito);
 await escolhe(p,txt);assert.match(await p.locator('#frm').innerText(),/preciso rede[^]*Nada foi alterado/);await p.context().close();
 console.log('OK · Sem rede: exporta o que está no aparelho com aviso, e não deixa restaurar');

 const igual=async(p,que)=>{const g=await guardado(p);for(const c of Object.keys(n(db))){if(c==='sifito'&&!que.sifito)continue;const q=c==='config'?db[c].filter(x=>x.id!=='geral'):c==='meteo'&&que.soContas?db[c].filter(x=>!x.dias||Object.keys(x.dias).length):db[c]/* o formato antigo não leva meses sem nenhum dia */,a=semHora(g[c]||[]),e=semHora(q);if(c==='config')delete a.geral;assert.equal(Object.keys(a).length,Object.keys(e).length,c+' '+Object.keys(a).length+'/'+Object.keys(e).length);if(!que.soContas)assert.ok(JSON.stringify(a)&&Object.keys(e).every(i=>{try{assert.deepEqual(a[i],e[i]);return true}catch{return false}}),c+' diferente')}};
 p=await abre(vazia);let r=await restaura(p,txt);assert.match(r,/restaurados e conferidos/);await igual(p,{sifito:true});
 await p.waitForFunction(k=>document.body.textContent.includes('base de dados partilhada')&&document.querySelectorAll('.kpi').length>0,0);
 const w=await p.evaluate(()=>window.__FALSO.escritas);await escolhe(p,txt);const t2=await p.locator('#frm').innerText();assert.match(t2,/Não falta nada/);assert.equal(await p.evaluate(()=>window.__FALSO.escritas),w);await p.click('#fx');
 // o que se alterou depois não se perde, a não ser que se peça
 const mudou=await p.evaluate(()=>{const x=window.__FALSO.db.tratamentos[0];x.notas='ALTERADO DEPOIS';return x.id});await escolhe(p,txt);assert.match(await p.locator('#frm').innerText(),/Repor também 2 registos/);assert.ok(await p.locator('#rpG').isDisabled());await p.check('#rpM');await p.click('#rpG');await p.waitForFunction(()=>/restaurados/.test(document.querySelector('#frm').textContent));
 assert.notEqual(await p.evaluate(i=>window.__FALSO.db.tratamentos.find(x=>x.id===i).notas,mudou),'ALTERADO DEPOIS');assert.deepEqual(p.erros,[]);await p.context().close();
 console.log('OK · Recuperação completa numa base vazia, igual ao original; à segunda vez não escreve nada; alterações posteriores só a pedido');

 // 2. ficheiro antigo
 const velho=JSON.stringify(antigo(Object.entries(db).flatMap(([colecao,l])=>l.map(dados=>({colecao,id:dados.id,dados})))));
 p=await abre(vazia);r=await restaura(p,velho);assert.match(r,/restaurados e conferidos/);await igual(p,{soContas:true});let g=await guardado(p);assert.ok(g.meteo.every(x=>x.dias),'nenhum dia solto');
 const dias=l=>l.reduce((s,x)=>s+Object.keys(x.dias||{}).length,0);assert.equal(dias(g.meteo),dias(db.meteo));await escolhe(p,velho);assert.match(await p.locator('#frm').innerText(),/Não falta nada/);await p.context().close();
 p=await abre(db);await escolhe(p,velho);assert.match(await p.locator('#frm').innerText(),/Não falta nada/);await p.context().close();
 console.log(`OK · Ficheiro antigo: ${dias(db.meteo)} dias de volta a ${db.meteo.length} meses, sem documentos soltos nem repetidos`);

 // 3. a ligação cai a meio e continua-se
 p=await abre(vazia);await p.evaluate(()=>{window.__FALSO.falhaApos=60});r=await restaura(p,txt);assert.match(r,/falhou depois de 60/);await p.evaluate(()=>{window.__FALSO.falhaApos=null});
 r=await restaura(p,txt);assert.match(r,/restaurados e conferidos/);await igual(p,{sifito:true});await p.context().close();
 // 4. ficheiros estragados
 p=await abre(vazia);for(const t of[txt.slice(0,-50),'{}','olá',JSON.stringify({...F,docs:F.docs.slice(1)})]){await escolhe(p,t);assert.match(await p.locator('#frm').innerText(),/não serve[^]*Nada foi alterado/);await p.click('#fx')}assert.equal(await p.evaluate(()=>window.__FALSO.escritas||0),0);
 console.log('OK · Ligação a cair a meio: continua sem repetir; ficheiros estragados são recusados sem alterar nada');
 // 5. sem base de dados (só neste navegador): recupera, sobrevive a reabrir, e diz a verdade quando não cabe (~5 MB)
 const E=await import('../js/copia.js'),peq=JSON.stringify(await E.empacotar(F.docs.filter(d=>d.colecao!=='meteo').concat(F.docs.filter(d=>d.colecao==='meteo').slice(-3))));
 p=await abre(vazia,{local:true});r=await restaura(p,peq);assert.match(r,/restaurados e conferidos/);await p.reload();await p.click('#lg_l');await p.waitForSelector('#bRs');await escolhe(p,peq);assert.match(await p.locator('#frm').innerText(),/Não falta nada/);await p.context().close();
 const gordo=JSON.stringify(await E.empacotar([{colecao:'registos',id:'g',dados:{id:'g',data:'2026-01-01',notas:'x'.repeat(11e6)}}]));
 p=await abre(vazia,{local:true});await escolhe(p,gordo);await p.click('#rpG');await p.waitForFunction(()=>/não cabe|restaurados/.test(document.querySelector('#frm').textContent));assert.match(await p.locator('#frm').innerText(),/não cabe neste navegador/);await p.context().close();
 console.log('OK · Só neste navegador: recupera, mantém-se ao reabrir, e avisa quando a cópia não cabe');
 }finally{await b.close()}})().catch(e=>{console.error(PASTA?'FALHOU em '+(/copia-app\.cjs:\d+:\d+/.exec(e.stack)||['?'])[0]+(e.generatedMessage===false&&String(e.message).length<40?' · '+e.message:''):String(e.message||e).slice(0,600))/* com dados reais, nunca o conteúdo */;process.exit(1)});
