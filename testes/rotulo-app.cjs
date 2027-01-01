// Leitor de rótulos na app: fotografias em sequência, produto existente, autorização para substituir, nada de imagens guardadas.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const R=require('path').resolve(__dirname,'..'),png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64');
const TXT=[`ADUBOMAX SOLUB 21\nFertilizante granulado\nComposição (% p/p)\nAzoto (N) total 21 %\nAzoto amoniacal 21 %\nZinco (Zn) 0,5 %\nCont. líquido: 25 kg`,`Azoto (N) total 21 %\nTrióxido de enxofre (SO3) solúvel em água 60 %\nCálcio 3 %`];
const TXT2=['DURAMON LIQUIDO UNICA 15-5-5 NEUTRO\nFertinagro\nAzoto (N) total 15,0 %'],TXT3=['AGROMIX NOVO\nFertilizante granulado\nComposição (% p/p)\nAzoto (N) total 9,0 %\nÓxido de potássio (K2O) 18 %\nCont. líquido: 5 kg'];
const db={parcelas:[{id:'a',nome:'N',area:1}],config:[{id:'geral',estacao:'e'}],estacoes:[{id:'e',nome:'S',lat:39,lon:-9}],meteo:[],
 insumos:[{id:'i1',nome:'Adubomax Solub 21',cat:'Adubo de solo',n:20}]};
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const p=await c.newPage();const erros=[];
 p.on('pageerror',e=>erros.push(e.message));
 const confirma=()=>p.evaluate(()=>{document.querySelectorAll('[data-ok]').forEach(x=>{x.checked=true;x.onchange()});document.querySelectorAll('[data-esc][data-v=""]').forEach(b=>b.click())});p.on('console',m=>m.type()==='error'&&!/\/img\/ciclo\/\w+\.webp$/.test(m.location().url)&&erros.push(m.text()));
 await p.addInitScript(D=>{window.__FALSO={db:JSON.parse(D),sessao:true}},JSON.stringify(db));
 await p.route(/^https?:/,r=>{const u=new URL(r.request().url());
  if(u.hostname==='approcha.local'){const f=path.join(R,decodeURIComponent(u.pathname));return fs.existsSync(f)?r.fulfill({path:f,contentType:f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'text/html'}):r.fulfill({status:404,body:''})}
  if(u.pathname.includes('@supabase/supabase-js'))return r.fulfill({path:path.join(__dirname,'supabase_falso.js'),contentType:'text/javascript'});
  if(/tesseract/.test(u.href))return r.fulfill({contentType:'text/javascript',body:`window.__T=${JSON.stringify(TXT.concat(TXT2,TXT3,TXT3))};window.__N=0;(()=>{const o=window.createImageBitmap,wm=new WeakMap();let n=0;window.__reset=k=>{n=k};window.createImageBitmap=function(b,...a){if(b instanceof Blob){if(!wm.has(b))wm.set(b,n++);window.__N=wm.get(b)}return o.call(this,b,...a)}})();window.Tesseract={createWorker:async(l,n,o)=>({setParameters:async()=>{},recognize:async()=>{o.logger({status:'recognizing text',progress:.5});return {data:{text:window.__T[window.__N]}}},terminate:async()=>{window.__term=1}})}`});
  if(u.pathname.endsWith('/chart.umd.js'))return process.env.CHART_JS?r.fulfill({path:process.env.CHART_JS,contentType:'text/javascript'}):r.fulfill({body:'',contentType:'text/javascript'});
  return r.fulfill({status:200,body:''})});
 await p.goto('http://approcha.local/index.html#painel');await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));
 await p.evaluate(()=>location.hash='insumos');await p.waitForSelector('#bRot');await p.click('#bRot');
 await p.setInputFiles('#rtGal',[{name:'a.png',mimeType:'image/png',buffer:png},{name:'b.png',mimeType:'image/png',buffer:png}]);
 assert.equal(await p.locator('.rt-fotos img').count(),2);
 await p.click('#rtLer');await p.waitForSelector('#rtProd',{timeout:15000});
 assert.equal(await p.evaluate(()=>window.__N),1);assert.equal(await p.evaluate(()=>window.__term),1);          // lidas em sequência; motor libertado
 assert.equal(await p.inputValue('#rtProd'),'i1');                                                           // produto existente detetado
 assert.equal(await p.inputValue('[data-c=n_amon]'),'21');assert.equal(await p.inputValue('[data-c=n]'),'21');
 assert.equal(await p.inputValue('[data-c=emb]'),'25 kg');assert.equal(await p.inputValue('[data-c=zn]'),'0,5');
 assert.ok(await p.locator('[data-sub=n]').count());                                                          // N da ficha (20) ≠ 21: pede autorização
 assert.match(await p.locator('.rt-txt').first().textContent(),/ADUBOMAX/);
 assert.equal(await p.locator('[data-amb]').count(),1);
 await p.click('#fs');await p.waitForTimeout(200);                                                            // por confirmar: não grava
 assert.ok(await p.locator('#dlg[open]').count());assert.match(await p.locator('#rtPend').innerText(),/por confirmar/);
 assert.equal(await p.evaluate(async()=>(await import('./js/dados.js')).S.insumos.get('i1').zn),undefined);
 await confirma();await p.click('#fs');await p.waitForTimeout(300);                                            // sem autorizar: N mantém-se
 const r=await p.evaluate(async()=>{const {S}=await import('./js/dados.js');const i=S.insumos.get('i1');return {n:i.n,zn:i.zn,emb:i.emb,estado:i.estado,rot:!!i.rot,imgs:JSON.stringify(i).includes('blob:')}});
 assert.equal(r.n,20);assert.equal(r.zn,.5);assert.equal(r.emb,'25 kg');assert.equal(r.estado,'sólido');assert.ok(r.rot);assert.ok(!r.imgs);
 assert.ok(await p.evaluate(()=>{const d=document.querySelector('#dlg');return d.scrollWidth<=d.clientWidth+1}));   // sem scroll horizontal no telemóvel
 // segunda leitura: o N da ficha só muda com autorização expressa
 await p.evaluate(()=>{window.__reset(0)});await p.click('#bRot');
 await p.setInputFiles('#rtGal',[{name:'a.png',mimeType:'image/png',buffer:png}]);await p.click('#rtLer');await p.waitForSelector('#rtProd',{timeout:15000});
 await p.check('[data-sub=n]');await confirma();await p.click('#fs');await p.waitForTimeout(300);
 assert.equal(await p.evaluate(async()=>(await import('./js/dados.js')).S.insumos.get('i1').n),21);
 // as faturas continuam a usar o mesmo OCR, com o seu texto de progresso
 const fat=await p.evaluate(async()=>{const {ocr}=await import('./js/stock.js');window.__reset(0);let vis='';const o=new MutationObserver(()=>{vis+=document.getElementById('stAv')?.textContent+'|'});o.observe(document.body,{subtree:true,childList:true,characterData:true});
  const bmp=await (await fetch('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')).blob();
  const t=await ocr(bmp);await new Promise(r=>setTimeout(r,50));return {t:t.slice(0,8),vis}});
 assert.equal(fat.t,'ADUBOMAX');assert.match(fat.vis,/A ler a fatura… 50 %/);
 // catálogo: candidatos pelo nome, comparação, sugestões a confirmar, ligação à fonte; cancelar não grava
 const antes=await p.evaluate(async()=>(await import('./js/dados.js')).S.insumos.size);
 await p.evaluate(()=>{window.__reset(2)});await p.click('#bRot');
 await p.setInputFiles('#rtGal',[{name:'c.png',mimeType:'image/png',buffer:png}]);await p.click('#rtLer');await p.waitForSelector('#rtProd',{timeout:15000});
 assert.equal(await p.inputValue('#rtProd'),'');                                                            // produto desconhecido: criar novo
 assert.ok(await p.locator('[name=rtCat]').count()>=2);
 assert.match(await p.locator('.rt-cand').first().innerText(),/Duramon Liquido Unica 15-5-5-Neutro/);
 assert.equal(await p.inputValue('[data-c=zn]'),'');                                                         // nada preenchido antes de escolher
 await p.locator('[name=rtCat]').first().check();
 assert.equal(await p.inputValue('[data-c=zn]'),'0,085');assert.match(await p.inputValue('[data-c=nome]'),/duramon liquido unica/i);   // o nome lido no rótulo manda; o catálogo não o substitui
 assert.match(await p.locator('.rt-row:has([data-c=zn])').innerText(),/confirmar/);
 assert.match(await p.locator('.rt-cmp').innerText(),/igual/);
 await p.click('#fc');await p.click('[data-sai]');   // com escolhas feitas, pergunta antes de fechar
 await p.waitForTimeout(100);
 assert.equal(await p.evaluate(async()=>(await import('./js/dados.js')).S.insumos.size),antes);               // cancelar não grava
 await p.evaluate(()=>{window.__reset(2)});await p.click('#bRot');
 await p.setInputFiles('#rtGal',[{name:'c.png',mimeType:'image/png',buffer:png}]);await p.click('#rtLer');await p.waitForSelector('#rtProd',{timeout:15000});
 await p.locator('[name=rtCat]').first().check();await confirma();await p.click('#fs');await p.waitForTimeout(300);
 const nv=await p.evaluate(async()=>{const {S}=await import('./js/dados.js');return [...S.insumos.values()].find(i=>/duramon/i.test(i.nome))});
 assert.equal(nv.zn,.085);assert.equal(nv.n,15);assert.equal(nv.catalogo[0].mercado,'ES');assert.match(nv.catalogo[0].url,/^https:/);assert.equal(nv.teor,undefined);   // sem base: não se assume
 // importação do catálogo: simulação, gravar, segunda vez sem novidades, desfazer
 await p.evaluate(()=>location.hash='definicoes');await p.waitForSelector('#bCatF');await p.click('#bCatF');await p.waitForSelector('#ccImp');
 const conta=async()=>(await p.locator('#frm table').innerText()).replace(/\s+/g,' ');
 assert.match(await conta(),/Novas 357/);
 await p.click('#ccImp');await p.waitForFunction(()=>/Novas 0/.test(document.querySelector('#frm table').innerText.replace(/\s+/g,' ')),null,{timeout:15000});
 assert.match(await conta(),/Já na base \(ignoradas\) 357/);assert.equal(await p.locator('#ccImp').isDisabled(),true);   // segunda corrida: nada a fazer
 assert.equal(await p.evaluate(async()=>(await import('./js/dados.js')).S.insumos.size),antes+1);                // não toca em Adubos e adjuvantes
 await p.click('#ccDes');await p.waitForFunction(()=>/Novas 357/.test(document.querySelector('#frm table').innerText.replace(/\s+/g,' ')),null,{timeout:15000});
 await p.click('#fc');
 // gestão do catálogo: importar, pesquisar, filtrar, validar/corrigir/rejeitar com histórico, equivalentes
 await p.click('#bCatF');await p.waitForSelector('#ccImp');await p.click('#ccImp');
 await p.waitForFunction(()=>/Novas 0/.test(document.querySelector('#frm table').innerText.replace(/\s+/g,' ')),null,{timeout:15000});await p.click('#fc');
 await p.click('#bCatG');await p.waitForSelector('#gQ');
 const cont=async()=>(await p.locator('#gCont').innerText()).replace(/\s+/g,' ');
 assert.match(await cont(),/357 de 357/);
 await p.fill('#gQ','duramon');assert.match(await cont(),/^(\d+) de 357/);const nd=+(await cont()).match(/^(\d+)/)[1];assert.ok(nd>=1&&nd<30);
 await p.fill('#gQ','');await p.selectOption('#gMarca','Fertinagro');assert.match(await cont(),/89 de 357/);
 await p.selectOption('#gMerc','PT');assert.ok(+(await cont()).match(/^(\d+)/)[1]<89);await p.selectOption('#gMerc','');await p.selectOption('#gMarca','');
 await p.selectOption('#gNut','N');await p.fill('#gMin','15');await p.fill('#gMax','15');await p.locator('#gMax').dispatchEvent('change');
 assert.ok(+(await cont()).match(/^(\d+)/)[1]>=1);                                                           // composição: N = 15 %
 await p.selectOption('#gNut','');await p.fill('#gMin','');await p.fill('#gMax','');await p.locator('#gMax').dispatchEvent('change');
 await p.fill('#gQ','Duramon Liquido Unica 15-5-5-Neutro');await p.click('.rt-linha');await p.waitForSelector('.rt-det');
 await p.click('[data-fa=validar]');await p.waitForSelector('.rt-ok:text("validada")');
 await p.click('[data-ta="rejeitar:1"]');await p.fill('[data-tv="0"]','14,5');await p.click('[data-ta="corrigir:0"]');
 await p.waitForSelector('.rt-riscado');
 const fd=await p.evaluate(async()=>{const m=await import('./js/catfert.js');return (await m.fontesCatalogo({rejeitadas:true})).find(f=>f.referencia==='Duramon Liquido Unica 15-5-5-Neutro')});
 assert.equal(fd.revisao,'validada');assert.equal(fd.teores[1].estado,'rejeitado');assert.equal(fd.teores[0].percentagem,14.5);assert.equal(fd.teores[0].percentagemOriginal,15);assert.ok(fd.historico.length>=3);
 await p.selectOption('#gVal','validada');assert.match(await cont(),/^1 de 357/);await p.selectOption('#gVal','');
 await p.click('[data-fa=rejeitar]');await p.selectOption('#gVal','rejeitada');assert.match(await cont(),/^1 de 357/);
 await p.click('[data-fa=reabrir]');await p.selectOption('#gVal','');
 await p.click('[data-eqf]');await p.waitForSelector('.rt-eqr');assert.ok(await p.locator('.rt-eqr').count()>=1);assert.match(await p.locator('.rt-eqr').first().innerText(),/% semelhante/);
 await p.click('#fx');
 // uma nova importação já não mexe nas fontes editadas
 await p.click('#bCatF');await p.waitForSelector('#ccImp');assert.match(await conta(),/Já na base \(ignoradas\) 356/);assert.match(await conta(),/Preservadas 1/);await p.click('#fc');
 // enriquecer o catálogo com um rótulo confirmado (produto novo): uma só fonte, mesmo se repetido, sem imagens
 const nCat=()=>p.evaluate(async()=>{const m=await import('./js/catfert.js');return (await m.fontesCatalogo({rejeitadas:true})).length});
 assert.equal(await nCat(),357);
 for(const rep of [1,2]){
  await p.evaluate(()=>location.hash='insumos');await p.waitForSelector('#bRot');await p.click('#bRot');
  await p.setInputFiles('#rtGal',[{name:'d.png',mimeType:'image/png',buffer:png}]);await p.click('#rtLer');await p.waitForSelector('#rtProd',{timeout:15000});
  if(rep===1){assert.equal(await p.inputValue('#rtProd'),'');}
  if(rep===1){await p.fill('[data-c=nome]','Agromix Novo');await p.fill('[data-c=fab]','Marca Teste')}else assert.notEqual(await p.inputValue('#rtProd'),'');   // à segunda, o produto já existe e é reconhecido
  await p.check('#rtEnr');await p.selectOption('#rtMerc','PT');await confirma();await p.click('#fs');await p.waitForTimeout(400);
 }
 assert.equal(await nCat(),358);
 const rt=await p.evaluate(async()=>{const m=await import('./js/catfert.js');const f=(await m.fontesCatalogo()).find(x=>x.origem==='rotulo');const {S}=await import('./js/dados.js');return {f,n:[...S.insumos.values()].filter(i=>i.nome==='Agromix Novo').length,l:[...S.insumos.values()].find(i=>i.nome==='Agromix Novo')?.catalogo}});
 assert.equal(rt.f.revisao,'validada');assert.equal(rt.f.mercado,'PT');assert.equal(rt.f.url,null);assert.deepEqual(rt.f.teores.map(t=>[t.nutriente,t.percentagem,t.estado]).sort(),[['K2O',18,'validado'],['N',9,'validado']]);
 assert.ok(!JSON.stringify(rt.f).match(/blob:|data:image/));assert.equal(rt.l[0].id,rt.f.id);assert.ok(rt.n>=1);
 // texto colado (Texto em direto do iPhone): mesmo leitor, sem imagem nem motor de OCR
 await p.evaluate(()=>{window.__term=0});await p.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close())});await p.click('#bRot');await p.click('#rtColar');
 await p.fill('#rtTxtColado','PASTAMAX VERDE\nFertilizante líquido\nComposição (% m/v)\nAzoto (N) total 7,5 %\nÓxido de potássio (K2O) 3 %');await p.click('#rtColarOk');
 assert.equal(await p.locator('.rt-fotos img').count(),0);await p.click('#rtLer');await p.waitForSelector('#rtProd',{timeout:15000});
 assert.equal(await p.inputValue('[data-c=n]'),'7,5');assert.equal(await p.inputValue('[data-c=k]'),'3');assert.equal(await p.evaluate(()=>window.__term||0),0);
 // IA opcional (serviço simulado): desligada por omissão; ligada, cruza com o aparelho campo a campo
 await p.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close())});await p.click('#bRot');
 await p.route('**/api/ia/uso',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,neuronsHoje:0,limite:7000})}));
 assert.equal(await p.locator('#rtIA').count(),0);await p.click('summary:has-text("IA opcional")');await p.check('#rtIAOn');
 let textoIA='NOVOMIX\nFertilizante granulado\nComposição (% p/p)\nAzoto (N) total 9 %\nÓxido de potássio (K2O) 8 %\nÓxido de cálcio (CaO) 4 %';
 await p.route('**/api/ia/rotulo.*',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,texto:textoIA,fim:'stop',modelo:'m',uso:{neurons:108,neuronsHoje:216,limite:7000}})}));
 await p.evaluate(()=>window.__reset(3));await p.setInputFiles('#rtGal',[{name:'ia.png',mimeType:'image/png',buffer:png}]);
 p.once('dialog',d=>d.accept());await p.click('#rtIA');await p.waitForSelector('#rtProd',{timeout:15000});
 const linha=k=>p.locator(`.rt-row:has([data-c=${k}])`).innerText();
 assert.match(await linha('n'),/coincidem · aparelho \+ IA/);assert.equal(await p.locator('[data-ok=n]').count(),0);
 assert.match(await linha('ca'),/confirmar · IA/);assert.match(await linha('k'),/divergem/);assert.equal(await p.inputValue('[data-c=k]'),'');
 assert.match(await p.locator('#frm').innerText(),/108 Neurons/);
 await p.click('[data-esc=k][data-v="18"]');assert.equal(await p.inputValue('[data-c=k]'),'18');
 assert.ok(await p.evaluate(()=>{const d=document.querySelector('#dlg');return d.scrollWidth<=d.clientWidth+1}));
 // falha da IA: fica a leitura do aparelho; preenchimento à mão sem fotografia
 await p.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close())});await p.unroute('**/api/ia/rotulo.*');
 await p.route('**/api/ia/rotulo.*',r=>r.fulfill({status:429,contentType:'application/json',body:JSON.stringify({ok:false,codigo:'quota',mensagem:'Limite diário de IA atingido'})}));
 await p.click('#bRot');await p.evaluate(()=>window.__reset(3));await p.setInputFiles('#rtGal',[{name:'q.png',mimeType:'image/png',buffer:png}]);
 p.once('dialog',d=>d.accept());await p.click('#rtIA');await p.waitForSelector('#rtProd',{timeout:15000});
 assert.match(await p.locator('#frm').innerText(),/Limite diário de IA atingido/);assert.equal(await p.inputValue('[data-c=k]'),'18');
 await p.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close())});await p.click('#bRot');await p.click('#rtManual');
 await p.fill('[data-c=nome]','Adubo à mão');await p.fill('[data-c=n]','12');await p.click('#fs');await p.waitForTimeout(300);
 assert.equal(await p.evaluate(async()=>[...(await import('./js/dados.js')).S.insumos.values()].find(i=>i.nome==='Adubo à mão')?.n),12);
 erros.splice(0,erros.length,...erros.filter(e=>!/429/.test(e)));
 assert.deepEqual(erros,[]);console.log('OK · Leitor de rótulos na app');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
