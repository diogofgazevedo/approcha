// node --test testes/intervalo-app.mjs — intervalo de segurança na app: Tratamentos, Hoje, Caderno, misturas, repetir, parcelas e catálogo. Dados inventados; textos da DGAV reais.
import test from 'node:test';import assert from 'node:assert/strict';import{createRequire}from'node:module';import path from'node:path';import fs from'node:fs';
const{chromium}=createRequire(import.meta.url)('playwright'),RAIZ=path.resolve(import.meta.dirname,'..'),T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const b=await chromium.launch();test.after(()=>b.close());
const PED='Pedrado',nota='(*) Deve ser respeitado um período mínimo de 2 dias entre a última aplicação e a colheita da cultura, destinada ao consumo em fresco.';
const C=(id,nome,is,cond='',x={})=>({id,nome,apv:id.replace('-',' '),subst:'s '+nome,func:'Fungicida',usos:[{i:PED,n:'4 / 7',is,dose:'1 kg/ha',cond,...x}]});
const CATALOGO=[C('AV-1813','SEQURA','(*) / -',nota),C('AV-10','COBREX','* / -','*IS coberto pela época de aplicação (até BBCH53).'),C('AV-11','CONHECIDO','7 / -'),C('AV-12','MISTERIO','* / -'),C('AV-13','ISCO','n.a. / -'),
 {...C('AV-14','DUPLO','3 / -'),usos:[{i:PED,is:'3 / -',dose:'1 kg/ha',c:'Nespereira'},{i:PED,is:'21 / -',dose:'1 kg/ha'},{i:'Mosca',is:'1 / -',dose:'1 kg/ha',c:'Nespereira'}]},
 C('AV-21','GEMEO','2 / -'),C('AV-22','GEMEO','21 / -'),C('AV-31','SONESPERA','3 / -','',{c:'Nespereira'}),C('AV-32','SOEUROPA','3 / -','',{c:'Nespereira-da-europa'}),C('AV-33','SONASHI','3 / -','',{c:'Pereira-nashi'}),
 C('AV-34','MISTA','28 / -','',{c:'Pereira; Pereira-nashi'}),C('AV-35','GRUPO','9 / -','',{c:'Pomóideas'})];
const ED='2027-01-01',sifito=[{id:'s00',p:CATALOGO,ed:ED},{id:'_retirados',ed:ED,r:[{...C('AV-99','ANTIGO','14 / -'),retirado:'2027-01-01'}]},{id:'_meta',ed:ED,atualizado:ED,produtos:CATALOGO.length,usos:16,blocos:['s00','_retirados']}];
const L=(nome,x={})=>{const c=CATALOGO.find(c=>c.id===x.sid||!x.sid&&c.nome===nome)||{id:'AV-99'};return{nome,sid:c.id,ini:PED,subst:'s',dose:1,un:'kg/ha',...x}};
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
test('2 · asterisco sem explicação: por confirmar em Tratamentos, Hoje, Caderno e exportação; nunca «Intervalo cumprido»',async()=>{
 const p=await app([tr('t1','2027-08-01',[L('MISTERIO')])]);await cat(p);await p.waitForTimeout(200);
 for(const t of await parcelas(p)){assert.match(t,/Intervalo por confirmar/);assert.match(t,/MISTERIO: ver condições/);assert.doesNotMatch(t,/Intervalo cumprido/)}
 await p.locator('.isP summary').first().click();assert.ok(await p.locator('.isP details .note').first().evaluate(e=>e.scrollHeight<=e.clientHeight+1&&getComputedStyle(e).webkitLineClamp==='none'),'as condições lêem-se inteiras');assert.ok(await p.locator('.isP details [data-edit]').first().isVisible());
 assert.match(await p.textContent('.trc'),/Intervalo por confirmar/);assert.match(await p.textContent('.grid.k4'),/2 por confirmar/);
 const f=await p.evaluate(async()=>{const m=await import('./js/tratamentos.js');return[m.csvTrat(),m.cadernoHtml()]});for(const x of f)assert.match(x,/por confirmar/);
 await p.evaluate(()=>{location.hash='painel'});await p.waitForFunction(()=>/MISTERIO.*Intervalo por confirmar/s.test(document.querySelector('main').textContent));
 await p.evaluate(()=>{location.hash='caderno'});await p.waitForFunction(()=>/Intervalo por confirmar: MISTERIO/.test(document.querySelector('main').textContent));await fim(p)});
test('3 · mistura: o desconhecido continua à vista ao lado do conhecido, antes e depois de este acabar',async()=>{
 for(const [data,re] of [['2027-08-08',/Intervalo por confirmar.*Não colher até 15.08.2027/],['2027-07-20',/Intervalo por confirmar/]]){const p=await app([tr('t1',data,[L('CONHECIDO',{is:7}),L('MISTERIO')])]);await cat(p);
  for(const t of await parcelas(p)){assert.match(t,re);assert.match(t,/MISTERIO: ver/);assert.doesNotMatch(t,/Intervalo cumprido/)}await fim(p)}});
test('4 · repetir ficha antiga: avisa do IS, da dose e da autorização, guarda sem confirmação e não mexe na antiga',async()=>{
 const velho=tr('t1','2026-08-01',[L('SEQURA',{is:1,dose:3}),L('ANTIGO',{is:14})]),p=await app([velho],'tratamentos',{},'2027-06-10T10:00:00Z');await cat(p);await abrir(p,'hoje');
 const m=await p.textContent('#tmud');assert.match(m,/SEQURA.*1 dia; agora 2 dias/s);assert.match(m,/dose: na ficha antiga 3/);assert.match(m,/ANTIGO.*retirado/s);
 await guardar(p);const q=await guardado(p,'novo');assert.equal(q.produtos[0].is,1,'guarda o que lá estava');assert.ok(q.alertas.L.some(a=>a.k==='mudou'&&/1 dia; agora 2 dias/.test(a.t)),'as diferenças ficam no registo');assert.ok(q.alertas.L.some(a=>a.k==='retirado'));
 await p.evaluate(()=>{const d=window.__FALSO.db.tratamentos;d.splice(0,d.length,...d.filter(t=>t.id==='t1'))});await abrir(p,'hoje');await p.waitForSelector('#tmudOk');
 await p.click('#tmudOk');assert.equal(await p.locator('[data-k=is]').first().inputValue(),'2');await guardar(p);
 assert.equal((await guardado(p,'novo')).produtos[0].is,2);assert.deepEqual(await guardado(p,'t1'),velho);await fim(p)});
test('5 · parcelas: cada produto só prende as parcelas que o levaram',async()=>{
 const p=await app([tr('t1','2027-08-05',[L('CONHECIDO',{is:7,parcelas:['p1']}),L('MISTERIO',{parcelas:['p2']})])]);await cat(p);const [a,c]=await parcelas(p);
 assert.match(a,/Encosta.*Não colher até 12.08.2027/);assert.doesNotMatch(a,/confirmar|MISTERIO/);assert.match(c,/Ribeira.*Intervalo por confirmar/);assert.doesNotMatch(c,/CONHECIDO|IS até/);
 const csv=(await p.evaluate(async()=>(await import('./js/tratamentos.js')).csvTrat())).split('\n').slice(1);assert.match(csv[0],/;7;2027-08-12;/);assert.match(csv[1],/;por confirmar;;/);await fim(p)});
test('6 · só dispensado na época: fica por confirmar até quem aplicou o dizer, e pode anular-se',async()=>{
 const p=await app([tr('t1','2027-03-01',[L('COBREX')])]);await cat(p);assert.match((await parcelas(p))[0],/Intervalo por confirmar/);await abrir(p);
 await p.evaluate(()=>document.querySelector('.arMore').click());await p.click('[data-isx=dgav]');await p.click('[data-isx=epoca]');assert.match(await p.textContent('.isx'),/confirmou/);await p.click('[data-isx=anular]');assert.match(await p.textContent('.isx'),/só está dispensado/i);await p.click('[data-isx=epoca]');await guardar(p);
 const d=(await guardado(p,'t1')).produtos[0];assert.deepEqual([d.is??null,d.isTipo,d.isOk],[null,'condicionado',1]);assert.ok(!d.dgav,'o catálogo de hoje não passa por ser o da altura');
 for(const t of await parcelas(p))assert.match(t,/Intervalo cumprido/);
 await abrir(p,'hoje');assert.match(await p.textContent('#arAvisos'),/COBREX · intervalo de segurança por confirmar/,'repetir pede nova confirmação');await fim(p)});
test('7 · não aplicável segundo a DGAV é dispensado; zero contra a DGAV fica por validar; escrever os dias resolve',async()=>{
 const p=await app([tr('t1','2027-08-09',[L('ISCO',{isTipo:'dispensado',isTxt:'n.a. / -'}),L('CONHECIDO',{is:7})],{data:'2027-07-20'}),tr('t2','2027-08-02',[L('MISTERIO')])]);await cat(p);assert.match((await parcelas(p))[0],/MISTERIO/);assert.doesNotMatch((await parcelas(p))[0],/ISCO: ver/);
 await abrir(p,undefined,'t2');await p.evaluate(()=>document.querySelector('.arMore').click());await p.fill('[data-k=is]','3');await guardar(p);for(const t of await parcelas(p))assert.match(t,/Intervalo cumprido/);await fim(p)});
test('mudar de produto não deixa o IS do anterior; nespereira não conta; IS abaixo do da DGAV avisa',async()=>{
 const p=await app([]);await cat(p);await p.evaluate(async()=>{(await import('./js/tratamentos.js')).openTrat()});const por=async n=>{await p.fill('[data-k=nome]',n);await p.dispatchEvent('[data-k=nome]','change');return p.inputValue('[data-k=is]')};
 assert.equal(await por('CONHECIDO'),'7');assert.equal(await por('MISTERIO'),'');assert.match(await p.textContent('#arAvisos'),/MISTERIO · intervalo de segurança por confirmar/);assert.equal(await por('DUPLO'),'21');
 await p.evaluate(()=>document.querySelector('.arMore').click());await p.fill('[data-k=is]','3');assert.match(await p.textContent('#arAvisos'),/DUPLO · Intervalo por validar: registado 3 dias, mas são 21 dias/);await fim(p)});
test('histórico não passa um IS antigo por cima do catálogo',async()=>{
 const p=await app([tr('t1','2026-07-01',[L('SEQURA',{is:1})])]);await cat(p);await p.evaluate(async()=>{(await import('./js/tratamentos.js')).openTrat()});await p.fill('[data-k=nome]','SEQURA');await p.dispatchEvent('[data-k=nome]','change');assert.equal(await p.inputValue('[data-k=is]'),'2');await fim(p)});
test('planeado antigo: ao abrir, pede confirmação do que mudou; catálogo mostra o que é meu e está por rever',async()=>{
 const x={produtos:[{id:'f1',nome:'SEQURA',sid:'AV-1813',is:1,dose:1,un:'kg/ha'},{id:'f2',nome:'ANTIGO',sid:'AV-99',is:14},{id:'f3',nome:'CONHECIDO',sid:'AV-11',is:7,dose:1,un:'kg/ha',maxap:4}],entradas:[{id:'e1',tipo:'entrada',data:'2027-02-01',linhas:[{ref:'produtos:f2',q:5,u:'kg'}]}]};
 const p=await app([tr('t1','2027-08-20',[L('SEQURA',{is:1})],{estado:'Planeado'})],'catalogo',x);await cat(p);await p.waitForSelector('[data-det=catRever], #catRever, details:has-text("Produtos meus a rever")');
 const R=await p.evaluate(async()=>(await import('./js/revisao.js')).revisaoCatalogo());assert.deepEqual(R.map(r=>r.nome),['ANTIGO','SEQURA','SEQURA']);assert.match(R[0].onde.join(),/em stock \(5/);assert.match(R[0].L[0],/retirado/);assert.match(R[1].L.join(),/na lista 1 dias; agora 2 dias/);assert.match(R[2].onde[0],/planeado/);
 await abrir(p);assert.match(await p.textContent('#tmud'),/SEQURA/);await fim(p)});
const sec=p=>p.evaluate(()=>[...document.querySelectorAll('#frm .prow:not(.ins)')].map(r=>[r.querySelector('[data-k=nome]').value,r.querySelector('[data-k=sid]').value,r.querySelector('[data-k=is]').value]));
test('tmudOk respeita a autorização e a linha: mesmo nome e inimigo, 2 e 21 dias',async()=>{
 const g=(sid,is)=>L('GEMEO',{sid,is}),velho=tr('t1','2026-08-01',[g('AV-21',1),g('AV-22',1)]),inv=tr('t2','2026-08-02',[g('AV-22',1),L('CONHECIDO',{is:7}),g('AV-21',1)]);
 for(const[v,quer]of[[velho,['2','21']],[inv,['21','7','2']]]){const p=await app([v],'tratamentos',{},'2027-06-10T10:00:00Z');await cat(p);await abrir(p,'hoje',v.id);assert.match(await p.textContent('#tmud'),/GEMEO AV 2[12].*GEMEO AV 2[12]/s);
  await p.click('#tmudOk');assert.deepEqual((await sec(p)).map(x=>x[2]),quer);await guardar(p);assert.deepEqual((await guardado(p,'novo')).produtos.map(x=>[x.sid,String(x.is)]),v.produtos.map((x,i)=>[x.sid,quer[i]]));
  assert.ok(!('lin' in (await guardado(p,'novo')).produtos[0]),'a linha de origem não se grava');assert.deepEqual(await guardado(p,v.id),v);await fim(p)}
 // tirar a primeira linha não passa a confirmação dela para a segunda
 const p=await app([velho],'tratamentos',{},'2027-06-10T10:00:00Z');await cat(p);await abrir(p,'hoje');await p.evaluate(()=>document.querySelector('#frm .prow [data-rm]').click());await p.click('#tmudOk');assert.deepEqual(await sec(p),[['GEMEO','AV-22','21']]);await fim(p)});
test('IS desconhecido: nem a data nem nenhuma entrega o resolvem',async()=>{
 const P=(data,kg,x={})=>({producoes:[{id:'c1',parcela:'p1',data,kg,...x}]}),d='2027-10-31';
 for(const[t,h,x]of[[d,d,{}],[d,'2027-11-01',{}],[d,'2028-11-05',{}],['2027-08-01','2027-11-01',P('2027-08-25',0)],['2027-08-25','2027-11-01',P('2027-08-25',9000)],['2027-08-01','2027-11-01',P('2027-08-25',1)],['2027-08-01','2028-02-01',P('2027-09-25',9000)],['2027-08-01','2028-02-01',P('2027-12-31',9000,{tot:1})]]){
  const p=await app([tr('t1',t,[L('MISTERIO')])],'tratamentos',x,h+'T12:00:00Z');await cat(p);for(const l of await parcelas(p)){assert.match(l,/Intervalo por confirmar/,t+h);assert.doesNotMatch(l,/Intervalo cumprido/)}await fim(p)}
 const q=await app([tr('t1',d,[L('MISTERIO')])],'painel',{},'2027-11-01T12:00:00Z');await q.waitForTimeout(300);assert.doesNotMatch(await q.textContent('main'),/Intervalo cumprido|MISTERIO.*Intervalo por confirmar/s,'o aviso da época cala-se');await fim(q)});
test('«Colheita concluída nesta parcela»: um toque, só nessa parcela, reversível, e sem mexer nos registos',async()=>{
 const t=[tr('t1','2027-08-01',[L('MISTERIO')]),tr('t2','2027-10-05',[L('MISTERIO')],{parcelas:['p2']})],prod=[{id:'c1',parcela:'p1',data:'2027-08-25',kg:900},{id:'c2',parcela:'p1',data:'2027-09-02',kg:0},{id:'c3',parcela:'p2',data:'2027-09-04',kg:700}];
 const p=await app(t,'producoes',{producoes:prod},'2027-11-20T12:00:00Z'),par=()=>p.evaluate(()=>window.__FALSO.db.parcelas);await p.waitForSelector('[data-colhida=p1]');
 const dia=id=>p.locator('.ccl',{has:p.locator(`[data-colhida=${id}]`)}).locator('input');assert.equal(await dia('p1').inputValue(),'2027-08-25','propõe a última entrega com fruta');
 await dia('p1').fill('2027-08-20');await p.click('[data-colhida=p1]');await p.waitForSelector('[data-reabrir=p1]');assert.deepEqual((await par())[0].colhida,{2027:'2027-08-20'},'a última apanha pode ser antes da última entrega');assert.match(await p.textContent('main'),/Última entrega a 25/);await p.click('[data-reabrir=p1]');await p.waitForSelector('[data-colhida=p1]');await dia('p1').fill('2027-08-25');
 await p.click('[data-colhida=p1]');await p.waitForSelector('[data-reabrir=p1]');await p.click('[data-colhida=p2]');await p.waitForSelector('[data-reabrir=p2]');
 assert.deepEqual((await par()).map(x=>x.colhida),[{2027:'2027-08-25'},{2027:'2027-09-04'}]);assert.deepEqual(await p.evaluate(()=>[window.__FALSO.db.tratamentos,window.__FALSO.db.producoes]),[t,prod],'entregas e tratamentos ficam iguais');
 await p.evaluate(()=>{location.hash='tratamentos'});await p.waitForSelector('.isP');await cat(p);let[a,c]=await parcelas(p);assert.match(a,/Intervalo cumprido.*1 produto de épocas já colhidas sem IS confirmado/);assert.match(c,/Intervalo por confirmar/,'foi tratada depois da colheita');
 await p.evaluate(()=>{location.hash='producoes'});await p.click('[data-reabrir=p1]');await p.waitForSelector('[data-colhida=p1]');assert.ok(!('colhida' in (await par())[0]));await p.evaluate(()=>{location.hash='tratamentos'});await p.waitForSelector('.isP');assert.match((await parcelas(p))[0],/Intervalo por confirmar/);
 // e dali mesmo, sem sair dos Tratamentos
 await p.locator('.isP summary').first().click();await p.click('.isP [data-colhida=p1]');await p.waitForFunction(()=>/Intervalo cumprido/.test(document.querySelector('.isP').textContent));await fim(p);
 // uma entrega depois do dia dito não a desfaz (fruta guardada); uma apanha depois, sim
 for(const[x,re]of[[{},/Intervalo cumprido|Sem intervalo a decorrer/],[{apanha:'2027-08-29'},/Intervalo por confirmar.*Há uma apanha registada depois de 25/]]){const q=await app([t[0]],'tratamentos',{parcelas:[{id:'p1',nome:'Encosta',area:1,colhida:{2027:'2027-08-25'}},{id:'p2',nome:'Ribeira',area:1}],producoes:[{id:'c9',parcela:'p1',data:'2027-08-30',kg:1,...x}]},'2027-11-20T12:00:00Z');await cat(q);assert.match((await parcelas(q))[0],re);await fim(q)}});
test('o inimigo com o nome da app, sem ele, ou com um nome desconhecido não solta um Intervalo por validar',async()=>{
 const x=(ini,is,p={})=>{const o=L('SEQURA',{is,...p});if(ini)o.ini=ini;else delete o.ini;return o},bi={id:'s00',ed:ED,p:CATALOGO.map(c=>c.id!=='AV-1813'?c:{...c,usos:[{...c.usos[0],i:'Bichado-da-fruta'}]})},com=[bi,...sifito.slice(1)],BI='Bichado (Cydia pomonella)';
 for(const[ini,re]of[[BI,/registado 0 dias, mas são 2 dias(?!.*mais exigente)/],['',/falta o inimigo neste registo: vale o uso mais exigente/],['Bicho raro',/a DGAV não tem «Bicho raro» neste produto: vale o uso mais exigente/]]){
  let p=await app([tr('t1','2027-08-10',[x(ini,0)])],'tratamentos',{sifito:[]});await p.waitForTimeout(150);for(const l of await parcelas(p))assert.match(l,/Intervalo por validar/,'sem catálogo');const g=await guardado(p,'t1');await fim(p);
  p=await app([g],'tratamentos',{sifito:com});await cat(p);for(const l of await parcelas(p)){assert.match(l,/Intervalo por validar.*Não colher até 12.08.2027/,ini);assert.match(l,re);assert.doesNotMatch(l,/Intervalo cumprido/)}await fim(p);
  p=await app([tr('t1','2027-08-01',[x(ini,2)])],'tratamentos',{sifito:com});await cat(p);for(const l of await parcelas(p))assert.match(l,/Intervalo cumprido/,'2 dias cumprem qualquer uso');await fim(p)}
 // duas autorizações com o mesmo nome, sem se saber qual
 let p=await app([tr('t1','2027-08-01',[{nome:'GEMEO',ini:PED,is:2}])]);await cat(p);for(const l of await parcelas(p))assert.match(l,/Intervalo por validar.*Não colher até 22.08.2027.*há várias autorizações/);await fim(p);
 // produto que a DGAV não conhece: fica por validar até se confirmar no rótulo
 p=await app([tr('t1','2027-08-01',[{nome:'FORADOCATALOGO',ini:PED,is:3}])]);await cat(p);for(const l of await parcelas(p))assert.match(l,/Intervalo por validar/);await abrir(p);await p.evaluate(()=>document.querySelector('.arMore').click());await p.click('[data-isx=valor]');assert.match(await p.textContent('.isx'),/confirmou 3 dias no rótulo/);await guardar(p);
 const d=(await guardado(p,'t1')).produtos[0];assert.deepEqual([d.is,d.isOk],[3,1]);for(const l of await parcelas(p))assert.match(l,/Intervalo cumprido/);await fim(p)});
test('repetir uma ficha com o nome da app reconhece o uso da DGAV',async()=>{
 const com=[{id:'s00',ed:ED,p:CATALOGO.map(c=>c.id!=='AV-1813'?c:{...c,usos:[{...c.usos[0],i:'Bichado-da-fruta'}]})},...sifito.slice(1)],p=await app([tr('t1','2026-08-01',[L('SEQURA',{is:1,ini:'Bichado (Cydia pomonella)'})])],'tratamentos',{sifito:com},'2027-06-10T10:00:00Z');await cat(p);await abrir(p,'hoje');
 const m=await p.textContent('#tmud');assert.match(m,/1 dia; agora 2 dias/);assert.doesNotMatch(m,/já não tem uso/);await p.click('#tmudOk');assert.equal(await p.inputValue('[data-k=is]'),'2');await fim(p)});
test('zero à mão no SEQURA: guarda o zero e não diz «Intervalo cumprido» no próprio dia, em nenhum ecrã',async()=>{
 const p=await app([tr('t1','2027-08-10',[L('SEQURA',{is:2})])]);await cat(p);await abrir(p);await p.evaluate(()=>document.querySelector('.arMore').click());await p.fill('[data-k=is]','0');assert.match(await p.textContent('#arAvisos'),/SEQURA · Intervalo por validar: registado 0 dias, mas são 2 dias.*consumo em fresco/s);await guardar(p);
 const d=await guardado(p,'t1');assert.equal(d.produtos[0].is,0,'fica o que se escreveu');for(const l of await parcelas(p)){assert.match(l,/Intervalo por validar.*Não colher até 12.08.2027/);assert.doesNotMatch(l,/Intervalo cumprido/)}
 const csv=await p.evaluate(async()=>(await import('./js/tratamentos.js')).csvTrat());assert.match(csv,/0 \(por validar\)/);await p.evaluate(()=>{location.hash='caderno'});await p.waitForFunction(()=>/Intervalo por validar: SEQURA/.test(document.querySelector('main').textContent));await fim(p);
 // aberta de novo no Painel, sem passar pelo catálogo; e dois dias depois, já cumpridos os dias da DGAV
 const q=await app([d],'painel');await q.waitForFunction(()=>/SEQURA.*Intervalo por validar/s.test(document.querySelector('main').textContent));await fim(q);
 const r=await app([d],'tratamentos',{},'2027-08-13T10:00:00Z');await cat(r);for(const l of await parcelas(r))assert.match(l,/Intervalo cumprido/);await fim(r)});
test('sem o catálogo, um IS numérico antigo não passa a «Intervalo cumprido»',async()=>{
 for(const h of['2027-10-31','2027-11-02']){const p=await app([tr('t1','2027-10-31',[L('SEQURA',{is:0})])],'tratamentos',{sifito:[]},h+'T12:00:00Z');await p.waitForTimeout(200);for(const l of await parcelas(p)){assert.match(l,/Intervalo por validar/,h);assert.doesNotMatch(l,/Intervalo cumprido/)}await fim(p)}});
test('culturas: o catálogo instalado só serve com usos de pereira e dos grupos; o histórico abre inteiro',async()=>{
 const velho=tr('t1','2027-08-01',[L('SONESPERA',{is:3})]),p=await app([velho],'catalogo');await cat(p);
 const r=await p.evaluate(async()=>{const m=await import('./js/tratamentos.js');return{n:m.CAT.list.map(c=>c.nome),u:m.CAT.by.get('AV-14').usos.map(u=>u.i+u.is),fora:[...m.CAT.fora.keys()],de:m.usosDe({usos:[{i:'x',c:'Nespereira'}]},'x'),h:m.catHist('SONESPERA','AV-31')?.oc,s:m.prodSearch('SONESP','').length,d:[...m.CAT.by.get('AV-14').oc]}});
 for(const n of['MISTA','GRUPO','DUPLO'])assert.ok(r.n.includes(n),n);for(const n of['SONESPERA','SOEUROPA','SONASHI'])assert.ok(!r.n.includes(n),n);assert.deepEqual([r.u,r.de,r.h,r.d],[[PED+'21 / -'],[],['Nespereira'],['Nespereira']]);assert.deepEqual(r.fora.sort(),['AV-31','AV-32','AV-33']);
 await p.evaluate(()=>{location.hash='tratamentos'});await p.waitForFunction(()=>/SONESPERA/.test(document.querySelector('.trc')?.textContent));await abrir(p,'hoje');assert.match(await p.textContent('#tmud'),/SONESPERA.*sem uso autorizado em pereira \(só em Nespereira\)/s);
 assert.deepEqual(await guardado(p,'t1'),velho);assert.equal(await p.evaluate(()=>window.__FALSO.db.sifito.find(x=>x.id==='s00').p.length),CATALOGO.length,'o que está gravado não muda');await fim(p)});
// o que se confirma no rótulo vale para aquele produto, aquela autorização e aquele inimigo
const FORA=(x={})=>({nome:'FORA A',ini:PED,is:3,isOk:1,dose:1,un:'kg/ha',...x}),DISP={is:undefined,isOk:undefined,isTipo:'dispensado',isNota:'confirmado no rótulo'};
const campo=(p,k)=>p.inputValue(`#frm .prow:not(.ins) [data-k=${k}]`),escreve=async(p,n)=>{await p.fill('#frm [data-k=nome]',n);await p.dispatchEvent('#frm [data-k=nome]','change')};
const limpa=o=>JSON.parse(JSON.stringify(o));
test('mudar o produto anula a confirmação e a dispensa; os dias ficam para rever',async()=>{
 for(const[x,dias]of[[{},'3'],[DISP,'']]){const p=await app([limpa(tr('t1','2027-08-01',[FORA(x)]))]);await cat(p);for(const l of await parcelas(p))assert.match(l,/Intervalo cumprido/);
  await abrir(p);await escreve(p,'FORA B');assert.deepEqual([await campo(p,'is'),await campo(p,'isOk'),await campo(p,'isTipo')],[dias,'','']);await guardar(p);
  const d=(await guardado(p,'t1')).produtos[0];assert.deepEqual([d.nome,d.is??null,'isOk' in d,'isTipo' in d,'isDe' in d],['FORA B',dias?3:null,false,false,false]);for(const l of await parcelas(p)){assert.match(l,/Intervalo por (validar|confirmar)/);assert.doesNotMatch(l,/Intervalo cumprido/)}await fim(p)}});
test('a confirmação dada na própria ficha também cai, e voltar ao nome antigo não a traz de volta',async()=>{
 const p=await app([tr('t1','2027-08-01',[FORA({isOk:undefined})])]);await cat(p);await abrir(p);await p.evaluate(()=>document.querySelector('.arMore').click());await p.click('[data-isx=valor]');assert.equal(await campo(p,'isOk'),'1');
 await escreve(p,'FORA B');assert.equal(await campo(p,'isOk'),'');await escreve(p,'FORA A');assert.equal(await campo(p,'isOk'),'');assert.match(await p.textContent('.isx'),/Intervalo por validar/);
 await p.click('[data-isx=valor]');await escreve(p,'CONHECIDO');assert.deepEqual([await campo(p,'sid'),await campo(p,'is'),await campo(p,'isOk')],['AV-11','3','']);assert.match(await p.textContent('#arAvisos'),/CONHECIDO · Intervalo por validar: registado 3 dias, mas são 7 dias/);await fim(p)});
test('mudar o inimigo ou a autorização anula a confirmação e a dispensa',async()=>{
 for(const x of[{},DISP]){const p=await app([limpa(tr('t1','2027-08-01',[FORA(x)]))]);await cat(p);await abrir(p);await p.evaluate(()=>document.querySelector('.arMore').click());
  await p.evaluate(()=>{const s=document.querySelector('#frm [data-k=ini]');s.add(new Option('Psila','Psila'));s.value='Psila';for(const t of['input','change'])s.dispatchEvent(new Event(t,{bubbles:true}))});
  assert.deepEqual([await campo(p,'is'),await campo(p,'isOk'),await campo(p,'isTipo')],[x===DISP?'':'3','','']);await guardar(p);for(const l of await parcelas(p))assert.doesNotMatch(l,/Intervalo cumprido/);await fim(p)}
 const g=(x={})=>L('GEMEO',{sid:'AV-21',is:undefined,isTipo:'dispensado',isNota:'confirmado no rótulo',...x}),p=await app([limpa(tr('t1','2027-08-01',[g()]))]);await cat(p);await abrir(p);
 await p.evaluate(()=>{const s=document.querySelector('#frm [data-k=prod]');if(![...s.options].some(o=>o.value==='AV-22'))s.add(new Option('GEMEO','AV-22'));s.value='AV-22';s.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.deepEqual([await campo(p,'sid'),await campo(p,'isTipo'),await campo(p,'is')],['AV-22','','21'],'fica o IS da nova autorização');await fim(p)});
test('a época confirmada cai ao mudar o produto',async()=>{const p=await app([tr('t1','2027-03-01',[L('COBREX',{isTipo:'condicionado',isTxt:'* / -',isOk:1})])]);await cat(p);await abrir(p);await escreve(p,'COBREX X');assert.equal(await campo(p,'isOk'),'');await guardar(p);for(const l of await parcelas(p))assert.doesNotMatch(l,/Intervalo cumprido/);await fim(p)});
test('repetir não herda a confirmação nem a dispensa, guarda os dias e não mexe na ficha antiga',async()=>{
 for(const[x,dias]of[[{},'3'],[DISP,'']])for(const sifito_ of[sifito,[]]){const v=limpa(tr('t1','2027-08-01',[FORA(x)])),p=await app([v],'tratamentos',{sifito:sifito_});if(sifito_.length)await cat(p);await abrir(p,'hoje');
  assert.deepEqual([await campo(p,'is'),await campo(p,'isOk'),await campo(p,'isTipo')],[dias,'','']);if(await p.locator('#tmudOk').count())await p.click('#tmudOk');assert.deepEqual([await campo(p,'is'),await campo(p,'isOk'),await campo(p,'isTipo')],[dias,'','']);
  await guardar(p);const d=(await guardado(p,'novo')).produtos[0];assert.ok(!d.isOk&&!d.isTipo);assert.deepEqual(await guardado(p,'t1'),v);for(const l of await parcelas(p))assert.doesNotMatch(l,/Intervalo cumprido/);await fim(p)}});
test('mudar só as notas, a dose ou juntar uma linha mantém a confirmação e a dispensa',async()=>{
 for(const x of[{},DISP]){const v=limpa(tr('t1','2027-08-01',[FORA(x)])),p=await app([v]);await cat(p);await abrir(p);await p.evaluate(()=>{const n=document.querySelector('#frm [name=notas]');n.value='revisto';n.dispatchEvent(new Event('input',{bubbles:true}));window._tcat()});await guardar(p);
  const d=await guardado(p,'t1');assert.equal(d.notas,'revisto');assert.deepEqual([d.produtos[0].is,d.produtos[0].isOk,d.produtos[0].isTipo],[v.produtos[0].is,v.produtos[0].isOk,v.produtos[0].isTipo]);for(const l of await parcelas(p))assert.match(l,/Intervalo cumprido/);await fim(p)}});
