// node --test testes/intervalo-app.mjs — intervalo de segurança na app: Tratamentos, Hoje, Caderno, misturas, repetir, parcelas e catálogo. Dados inventados; textos da DGAV reais.
import test from 'node:test';import assert from 'node:assert/strict';import{createRequire}from'node:module';import path from'node:path';import fs from'node:fs';
const{chromium}=createRequire(import.meta.url)('playwright'),RAIZ=path.resolve(import.meta.dirname,'..'),T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const b=await chromium.launch();test.after(()=>b.close());
const PED='Pedrado',nota='(*) Deve ser respeitado um período mínimo de 2 dias entre a última aplicação e a colheita da cultura, destinada ao consumo em fresco.';
const C=(id,nome,is,cond='',x={})=>({id,nome,apv:id.replace('-',' '),subst:'s '+nome,func:'Fungicida',usos:[{i:PED,n:'4 / 7',is,dose:'1 kg/ha',cond,...x}]});
const CATALOGO=[C('AV-1813','SEQURA','(*) / -',nota),C('AV-10','COBREX','* / -','*IS coberto pela época de aplicação (até BBCH53).'),C('AV-11','CONHECIDO','7 / -'),C('AV-12','MISTERIO','* / -'),C('AV-13','ISCO','n.a. / -'),
 {...C('AV-14','DUPLO','3 / -'),usos:[{i:PED,is:'3 / -',dose:'1 kg/ha',c:'Nespereira'},{i:PED,is:'21 / -',dose:'1 kg/ha'}]}];
const ED='2027-01-01',sifito=[{id:'s00',p:CATALOGO,ed:ED},{id:'_retirados',ed:ED,r:[{...C('AV-99','ANTIGO','14 / -'),retirado:'2027-01-01'}]},{id:'_meta',ed:ED,atualizado:ED,produtos:6,usos:7,blocos:['s00','_retirados']}];
const L=(nome,x={})=>{const c=CATALOGO.find(c=>c.nome===nome)||{id:'AV-99'};return{nome,sid:c.id,ini:PED,subst:'s',dose:1,un:'kg/ha',...x}};
const tr=(id,data,produtos,x={})=>({id,data,hora:'08:00',estado:'Realizado',alvo:'Pedrado (Venturia pyrina)',parcelas:['p1','p2'],parcela:'p1',area:2,calda:800,caldaTotal:1600,produtos,produto:produtos.map(p=>p.nome).join(' + '),is:Math.max(0,...produtos.map(p=>+p.is||0))||null,...x});
const HOJE='2027-08-10T10:00:00Z';
async function app(tratamentos,rota='tratamentos',x={},hora=HOJE){
 const cx=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block'}),p=await cx.newPage();p.setDefaultTimeout(12000);p.erros=[];p.on('pageerror',e=>p.erros.push(e.message));await p.clock.install({time:new Date(hora)});
 await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(RAIZ,'testes/supabase_falso.js'),contentType:T['.js']}:{status:200,body:'',contentType:'text/plain'});const f=path.join(RAIZ,u.pathname);return fs.existsSync(f)&&fs.statSync(f).isFile()?q.fulfill({path:f,contentType:T[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
 const db={config:[{id:'geral',nome:'E'}],parcelas:[{id:'p1',nome:'Encosta',area:1},{id:'p2',nome:'Ribeira',area:1}],tratamentos,sifito,...x};
 await p.addInitScript(db=>{window.__FALSO={sessao:true,db}},db);await p.goto('http://approcha.local/index.html#'+rota);await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));return p}
const cat=p=>p.evaluate(async()=>{const m=await import('./js/tratamentos.js');m.loadCat();for(let i=0;!m.CAT&&i<200;i++)await new Promise(r=>setTimeout(r,25));return !!m.CAT});
const parcelas=async p=>{const l=await p.locator('.isP').allTextContents();assert.equal(l.length,2,'uma linha por parcela');return l.map(x=>x.replace(/\s+/g,' '))};
const guardado=(p,f)=>p.evaluate(f=>window.__FALSO.db.tratamentos.find(t=>f==='novo'?!/^t\d/.test(t.id):t.id===f),f);
const guardar=async p=>{await p.evaluate(()=>{window.__FALSO.escritas=0});await p.click('#fs');await p.waitForFunction(()=>window.__FALSO.escritas>0);await p.waitForTimeout(150)};
const abrir=(p,copia,id='t1')=>p.evaluate(async([id,c])=>{const{openTrat}=await import('./js/tratamentos.js'),{S}=await import('./js/dados.js');openTrat(S.tratamentos.get(id),c)},[id,copia]);
const fim=async p=>{assert.deepEqual(p.erros,[]);await p.context().close()};

test('1 · escolher o SEQURA: 2 dias, com o texto e a condição da DGAV, e ficam guardados',async()=>{
 const p=await app([]);await cat(p);await p.evaluate(async()=>{(await import('./js/tratamentos.js')).openTrat()});
 await p.fill('[data-k=nome]','SEQURA');await p.dispatchEvent('[data-k=nome]','change');
 assert.equal(await p.inputValue('[data-k=is]'),'2');assert.match(await p.textContent('.pinfo'),/2 dias, com condições.*\(\*\) \/ -.*consumo em fresco/s);
 await p.check('input[name=parc][value=p1]',{force:true});await p.fill('[name=totalL]','800');await guardar(p);
 const d=(await guardado(p,'novo')).produtos[0];assert.deepEqual([d.is,d.isTipo,d.isTxt],[2,'condicionado','(*) / -']);assert.match(d.isNota,/consumo em fresco/);assert.equal(d.dgav.usos[0].cond,nota);assert.equal(d.dgav.ed,ED);await fim(p)});
test('2 · asterisco sem explicação: por confirmar em Tratamentos, Hoje, Caderno e exportação; nunca «Pode colher»',async()=>{
 const p=await app([tr('t1','2027-08-01',[L('MISTERIO')])]);await cat(p);await p.waitForTimeout(200);
 for(const t of await parcelas(p)){assert.match(t,/IS por confirmar/);assert.match(t,/MISTERIO: ver condições/);assert.doesNotMatch(t,/Pode colher/)}
 await p.locator('.isP summary').first().click();assert.ok(await p.locator('.isP details .note').first().evaluate(e=>e.scrollHeight<=e.clientHeight+1&&getComputedStyle(e).webkitLineClamp==='none'),'as condições lêem-se inteiras');assert.ok(await p.locator('.isP details [data-edit]').first().isVisible());
 assert.match(await p.textContent('.trc'),/IS por confirmar/);assert.match(await p.textContent('.grid.k4'),/2 por confirmar/);
 const f=await p.evaluate(async()=>{const m=await import('./js/tratamentos.js');return[m.csvTrat(),m.cadernoHtml()]});for(const x of f)assert.match(x,/por confirmar/);
 await p.evaluate(()=>{location.hash='painel'});await p.waitForFunction(()=>/MISTERIO.*IS por confirmar/s.test(document.querySelector('main').textContent));
 await p.evaluate(()=>{location.hash='caderno'});await p.waitForFunction(()=>/IS por confirmar: MISTERIO/.test(document.querySelector('main').textContent));await fim(p)});
test('3 · mistura: o desconhecido continua à vista ao lado do conhecido, antes e depois de este acabar',async()=>{
 for(const [data,re] of [['2027-08-08',/IS por confirmar.*IS até 15.08.2027/],['2027-07-20',/IS por confirmar/]]){const p=await app([tr('t1',data,[L('CONHECIDO',{is:7}),L('MISTERIO')])]);await cat(p);
  for(const t of await parcelas(p)){assert.match(t,re);assert.match(t,/MISTERIO: ver/);assert.doesNotMatch(t,/Pode colher/)}await fim(p)}});
test('4 · repetir ficha antiga: avisa do IS, da dose e da autorização, exige confirmação e não mexe na antiga',async()=>{
 const velho=tr('t1','2026-08-01',[L('SEQURA',{is:1,dose:3}),L('ANTIGO',{is:14})]),p=await app([velho],'tratamentos',{},'2027-06-10T10:00:00Z');await cat(p);await abrir(p,'hoje');
 const m=await p.textContent('#tmud');assert.match(m,/SEQURA.*1 dia; agora 2 dias/s);assert.match(m,/dose: na ficha antiga 3/);assert.match(m,/ANTIGO.*retirado/s);
 await p.evaluate(()=>{window.__FALSO.escritas=0});await p.click('#fs');await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>window.__FALSO.escritas),0,'não guarda sem confirmar');
 await p.check('#tmudOk',{force:true});assert.equal(await p.locator('[data-k=is]').first().inputValue(),'2');await guardar(p);
 assert.equal((await guardado(p,'novo')).produtos[0].is,2);assert.deepEqual(await guardado(p,'t1'),velho);await fim(p)});
test('5 · parcelas: cada produto só prende as parcelas que o levaram',async()=>{
 const p=await app([tr('t1','2027-08-05',[L('CONHECIDO',{is:7,parcelas:['p1']}),L('MISTERIO',{parcelas:['p2']})])]);await cat(p);const [a,c]=await parcelas(p);
 assert.match(a,/Encosta.*IS até 12.08.2027/);assert.doesNotMatch(a,/confirmar|MISTERIO/);assert.match(c,/Ribeira.*IS por confirmar/);assert.doesNotMatch(c,/CONHECIDO|IS até/);
 const csv=(await p.evaluate(async()=>(await import('./js/tratamentos.js')).csvTrat())).split('\n').slice(1);assert.match(csv[0],/;7;2027-08-12;/);assert.match(csv[1],/;por confirmar;;/);await fim(p)});
test('6 · só dispensado na época: fica por confirmar até quem aplicou o dizer, e pode anular-se',async()=>{
 const p=await app([tr('t1','2027-03-01',[L('COBREX')])]);await cat(p);assert.match((await parcelas(p))[0],/IS por confirmar/);await abrir(p);
 await p.evaluate(()=>document.querySelector('.arMore').click());await p.click('[data-isx=dgav]');await p.click('[data-isx=epoca]');assert.match(await p.textContent('.isx'),/confirmou/);await p.click('[data-isx=anular]');assert.match(await p.textContent('.isx'),/só está dispensado/i);await p.click('[data-isx=epoca]');await guardar(p);
 const d=(await guardado(p,'t1')).produtos[0];assert.deepEqual([d.is??null,d.isTipo,d.isOk],[null,'condicionado',1]);assert.ok(!d.dgav,'o catálogo de hoje não passa por ser o da altura');
 for(const t of await parcelas(p))assert.match(t,/Pode colher/);
 await abrir(p,'hoje');assert.match(await p.textContent('#arAvisos'),/COBREX · intervalo de segurança por confirmar/,'repetir pede nova confirmação');await fim(p)});
test('7 · não aplicável segundo a DGAV é dispensado; zero escrito à mão é zero; escrever os dias resolve',async()=>{
 const p=await app([tr('t1','2027-08-09',[L('ISCO',{isTipo:'dispensado',isTxt:'n.a. / -'}),L('CONHECIDO',{is:0})]),tr('t2','2027-08-02',[L('MISTERIO')])]);await cat(p);assert.match((await parcelas(p))[0],/MISTERIO/);assert.doesNotMatch((await parcelas(p))[0],/ISCO: ver/);
 await abrir(p,undefined,'t2');await p.evaluate(()=>document.querySelector('.arMore').click());await p.fill('[data-k=is]','3');await guardar(p);for(const t of await parcelas(p))assert.match(t,/Pode colher/);await fim(p)});
test('mudar de produto não deixa o IS do anterior; nespereira não conta; IS abaixo do da DGAV avisa',async()=>{
 const p=await app([]);await cat(p);await p.evaluate(async()=>{(await import('./js/tratamentos.js')).openTrat()});const por=async n=>{await p.fill('[data-k=nome]',n);await p.dispatchEvent('[data-k=nome]','change');return p.inputValue('[data-k=is]')};
 assert.equal(await por('CONHECIDO'),'7');assert.equal(await por('MISTERIO'),'');assert.match(await p.textContent('#arAvisos'),/MISTERIO · intervalo de segurança por confirmar/);assert.equal(await por('DUPLO'),'21');
 await p.evaluate(()=>document.querySelector('.arMore').click());await p.fill('[data-k=is]','3');assert.match(await p.textContent('#arAvisos'),/IS de 3 dias inferior ao da DGAV: 21 dias/);await fim(p)});
test('histórico não passa um IS antigo por cima do catálogo',async()=>{
 const p=await app([tr('t1','2026-07-01',[L('SEQURA',{is:1})])]);await cat(p);await p.evaluate(async()=>{(await import('./js/tratamentos.js')).openTrat()});await p.fill('[data-k=nome]','SEQURA');await p.dispatchEvent('[data-k=nome]','change');assert.equal(await p.inputValue('[data-k=is]'),'2');await fim(p)});
test('planeado antigo: ao abrir, pede confirmação do que mudou; catálogo mostra o que é meu e está por rever',async()=>{
 const x={produtos:[{id:'f1',nome:'SEQURA',sid:'AV-1813',is:1,dose:1,un:'kg/ha'},{id:'f2',nome:'ANTIGO',sid:'AV-99',is:14},{id:'f3',nome:'CONHECIDO',sid:'AV-11',is:7,dose:1,un:'kg/ha',maxap:4}],entradas:[{id:'e1',tipo:'entrada',data:'2027-02-01',linhas:[{ref:'produtos:f2',q:5,u:'kg'}]}]};
 const p=await app([tr('t1','2027-08-20',[L('SEQURA',{is:1})],{estado:'Planeado'})],'catalogo',x);await cat(p);await p.waitForSelector('[data-det=catRever], #catRever, details:has-text("Produtos meus a rever")');
 const R=await p.evaluate(async()=>(await import('./js/revisao.js')).revisaoCatalogo());assert.deepEqual(R.map(r=>r.nome),['ANTIGO','SEQURA','SEQURA']);assert.match(R[0].onde.join(),/em stock \(5/);assert.match(R[0].L[0],/retirado/);assert.match(R[1].L.join(),/na lista 1 dias; agora 2 dias/);assert.match(R[2].onde[0],/planeado/);
 await abrir(p);assert.match(await p.textContent('#tmud'),/SEQURA/);await fim(p)});
