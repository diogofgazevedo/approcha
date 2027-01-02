// node --test testes/informar-app.mjs — informar, nunca impedir: o que se guarda com uma verificação a falhar, o que fica por
// confirmar, e nenhum sinal de conformidade havendo dúvida. Dados inventados.
// RAIZ_APP=<outra versão> corre os mesmos ensaios noutra versão da app.
import test from 'node:test';import assert from 'node:assert/strict';import{createRequire}from'node:module';import path from'node:path';import fs from'node:fs';
const{chromium}=createRequire(import.meta.url)('playwright'),AQUI=path.resolve(import.meta.dirname,'..'),RAIZ=process.env.RAIZ_APP||AQUI,T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const b=await chromium.launch();test.after(()=>b.close());
const PED='Pedrado',C=(id,nome,x={},u={})=>({id,nome,apv:id.replace('-',' '),subst:'s '+nome,func:'Fungicida',usos:[{i:PED,n:'4 / 7',is:'7 / -',dose:'2 L/ha',...u}],...x});
const CAT=[C('AV-1','BOM'),C('AV-2','PRAZO',{lu:'2027-08-10'}),C('AV-3','VELHA',{val:'2027-07-31'}),C('AV-4','SOBICHADO',{},{i:'Bichado-da-fruta'})],ED='2027-01-01';
const sifito=[{id:'s00',p:CAT,ed:ED},{id:'_retirados',ed:ED,r:[C('AV-8','RETIRADO',{retirado:'2027-06-01'}),C('AV-9','ESCOA',{retirado:'2027-06-01',lu:'2027-12-31'})]},{id:'_meta',ed:ED,atualizado:ED,produtos:CAT.length,usos:4,blocos:['s00','_retirados']}];
const L=(nome,x={})=>({nome,sid:{BOM:'AV-1',PRAZO:'AV-2',VELHA:'AV-3',SOBICHADO:'AV-4',RETIRADO:'AV-8',ESCOA:'AV-9'}[nome],ini:PED,subst:'s',dose:2,un:'L/ha',is:7,...x});
const tr=(id,data,produtos,x={})=>({id,data,hora:'08:00',estado:'Realizado',alvo:'Pedrado (Venturia pirina)',parcelas:['p1','p2'],parcela:'p1',area:2,calda:800,caldaTotal:1600,produtos,produto:produtos.map(p=>p.nome).join(' + '),is:7,...x});
async function app(x={},rota='tratamentos',dia='2027-08-20',cat=true){
 const cx=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block'}),p=await cx.newPage();p.setDefaultTimeout(8000);p.erros=[];p.on('pageerror',e=>p.erros.push(e.message));await p.clock.install({time:new Date(dia+'T10:00:00Z')});
 await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(AQUI,'testes/supabase_falso.js'),contentType:T['.js']}:{status:200,body:'',contentType:'text/plain'});const f=path.join(RAIZ,u.pathname);return fs.existsSync(f)&&fs.statSync(f).isFile()?q.fulfill({path:f,contentType:T[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
 const db={config:[{id:'geral',nome:'E'}],parcelas:[{id:'p1',nome:'Encosta',area:1},{id:'p2',nome:'Ribeira',area:1}],tratamentos:[],sifito,...x};
 await p.addInitScript(db=>{window.__FALSO={sessao:true,db}},db);await p.goto('http://approcha.local/index.html#'+rota);await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));
 if(cat&&db.sifito.length)await p.evaluate(async()=>{const m=await import('./js/tratamentos.js');m.loadCat();for(let i=0;!m.CAT&&i<200;i++)await new Promise(r=>setTimeout(r,25))});return p}
const db=(p,c)=>p.evaluate(c=>window.__FALSO.db[c]||[],c),fim=async p=>{assert.deepEqual(p.erros,[]);await p.context().close()};
const escreve=(p,n,v)=>p.evaluate(([n,v])=>{const e=document.querySelector(`#frm [name=${n}]`);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},[n,v]);
const guarda=async p=>{await p.evaluate(()=>{window.__FALSO.escritas=0});await p.click('#fs');await p.waitForFunction(()=>window.__FALSO.escritas>0&&!document.querySelector('#dlg').open,null,{timeout:2500}).catch(async()=>assert.fail('não guardou: '+await p.textContent('#toast').catch(()=>'')));await p.waitForTimeout(60)};
const abre=(p,id,copia)=>p.evaluate(async([id,c])=>{const{openTrat}=await import('./js/tratamentos.js'),{S}=await import('./js/dados.js');openTrat(S.tratamentos.get(id),c)},[id,copia]);
const alertas=(p,c,id)=>p.evaluate(async([c,id])=>{const{S}=await import('./js/dados.js'),x=S[c].get(id),m=await import('./js/conformidade.js').catch(()=>null);/* versões antigas: só havia a lista de textos */return m?m.alertas(c,x):(x.avisos||[]).map(t=>({n:'conf',t}))},[c,id]);
const tem=(A,n,re)=>assert.ok(A.some(a=>a.n===n&&re.test(a.t)),`${n} ${re} em ${JSON.stringify(A.map(a=>a.n+': '+a.t))}`),nao=(A,re,n)=>assert.ok(!A.some(a=>(!n||a.n===n)&&re.test(a.t)),`${re} a mais em ${JSON.stringify(A.map(a=>a.n+': '+a.t))}`);
const stock=(p,k='produtos:f')=>p.evaluate(async k=>{const r=(await import('./js/stock.js')).stockTudo().find(x=>x.k===k);return r&&{q:r.q,pend:r.pend||0}},k),custo=(p,id='t1')=>p.evaluate(async id=>{const m=await import('./js/tratamentos.js'),{S}=await import('./js/dados.js');return m.custoOf(S.tratamentos.get(id))},id),camp=(p,d)=>p.evaluate(async d=>(await import('./js/tratamentos.js')).campOf(d),d);
const caixas=(p,n,ids)=>p.evaluate(([n,ids])=>{const x=document.querySelectorAll('.amb-prod')[n];x.dataset.modo='escolha';x.querySelectorAll('[data-amb]').forEach(c=>c.checked=ids.includes(c.value))},[n,ids]);
// quatro de cada vez: cada um tem a sua página
const casos=[],caso=(n,f)=>casos.push([n,f]);

// ---- os seis testes do Codex ----
caso('Codex 1 · tratamento em duas parcelas, com produto só numa: guarda, avisa da outra e não a dá por protegida',async()=>{
 const p=await app({tratamentos:[tr('t1','2027-08-01',[L('BOM')])]});await abre(p,'t1');await caixas(p,0,['p1']);await guarda(p);
 const[t]=await db(p,'tratamentos');assert.deepEqual([t.parcelas,t.produtos[0].parcelas],[['p1','p2'],['p1']]);tem(await alertas(p,'tratamentos','t1'),'conf',/Ribeira: nenhum produto atribuído/);
 assert.ok(t.alertas.L.some(a=>/Ribeira/.test(a.t)),'fica no registo');
 assert.deepEqual(await p.evaluate(async()=>{const{parcelasTratadas}=await import('./js/aplicacoes.js'),{S}=await import('./js/dados.js');return parcelasTratadas(S.tratamentos.get('t1'),s=>/pedrado/i.test(s),['p1','p2'])}),{certas:['p1'],duvida:[]});await fim(p)});
caso('Codex 2 · fatura com um produto sem quantidade: guarda os dois, movimenta 10 L e completa-se sem duplicar',async()=>{
 const produtos=[{id:'f',nome:'BOM',sid:'AV-1',preco:5},{id:'g',nome:'PRAZO',sid:'AV-2'}],p=await app({produtos},'stock');
 await p.evaluate(async()=>{(await import('./js/stock.js')).openEntrada({data:'2027-08-01',fatura:'F1',linhas:[{ref:'produtos:f',q:10,u:'L'},{ref:'produtos:g',u:'L'}]})});await guarda(p);
 let E=await db(p,'entradas');assert.equal(E.length,1);assert.deepEqual(E[0].linhas.map(l=>[l.ref,l.q??null]),[['produtos:f',10],['produtos:g',null]]);assert.equal((await stock(p)).q,10);assert.equal(await stock(p,'produtos:g'),undefined);assert.match(await p.textContent('main'),/PRAZO quantidade por confirmar/);
 await p.click('[data-sted]');await p.locator('.stl [data-k=q]').nth(1).fill('4');await guarda(p);
 E=await db(p,'entradas');assert.equal(E.length,1);assert.equal(E[0].linhas.length,2);assert.deepEqual([(await stock(p)).q,(await stock(p,'produtos:g')).q],[10,4]);assert.doesNotMatch(await p.textContent('main'),/quantidade por confirmar/);await fim(p)});
caso('Codex 3 · parcelas por confirmar não dão consumo nem custo certos; confirmado 1 ha, ficam 8 L e 10 €',async()=>{
 const p=await app({produtos:[{id:'f',nome:'BOM',sid:'AV-1',preco:5,maxap:4,is:7}],entradas:[{id:'e1',data:'2027-07-01',tipo:'entrada',linhas:[{ref:'produtos:f',q:10,u:'L',preco:5}]}],tratamentos:[tr('t1','2027-08-01',[L('BOM',{pid:'f',porConfirmar:true})])]});
 assert.deepEqual([await stock(p),await custo(p)],[{q:10,pend:4},null]);assert.match(await p.textContent('.grid.k4'),/até 20 € por confirmar/);
 assert.match(await p.evaluate(async()=>(await import('./js/tratamentos.js')).csvTrat()),/;até 4 L;/);
 await p.evaluate(()=>{location.hash='stock'});await p.waitForSelector('.stkr');const s=await p.textContent('.stkr');assert.match(s,/Por confirmar/);assert.match(s,/até 4(,0+)? L por confirmar/);assert.doesNotMatch(s,/\bOK\b/);
 await p.evaluate(async()=>(await import('./js/tratamentos.js')).openConfirmar('t1'));await p.locator('#cfP input').first().check({force:true});await p.click('#cfG');await p.waitForFunction(()=>!document.querySelector('#dlg').open);
 assert.deepEqual([await stock(p),await custo(p)],[{q:8,pend:0},10]);assert.equal((await db(p,'tratamentos')).length,1);await fim(p)});
caso('Codex 4 · entrega sem peso: sem 5 t/ha nem outra campanha; completar depois dá 9 t/ha, sem duplicar',async()=>{
 const producoes=[{id:'a',parcela:'p1',data:'2026-08-20',kg:10000,preco:1},{id:'b',parcela:'p2',data:'2026-08-23'}],t=[tr('t1','2026-08-21',[L('BOM')],{parcelas:['p1'],area:1})];
 const so=await app({producoes:[producoes[0]],tratamentos:t},'producoes','2026-09-20'),antes=await camp(so,'2026-08-21');await fim(so);
 const p=await app({producoes,tratamentos:t},'producoes','2026-09-20'),ano=()=>p.evaluate(async()=>{const o=(await import('./js/registos.js')).prodAnos().at(-1);return[o.kg,o.area,o.tha,!!o.parcial]});
 assert.deepEqual(await ano(),[10000,2,null,true]);assert.equal(await camp(p,'2026-08-21'),antes);
 const m=await p.textContent('main');assert.doesNotMatch(m,/5,0 t\/ha/);assert.match(m,/parcial/);assert.match(m,/1 entrega sem peso/);assert.match(m,/Receita parcial/);
 await p.click('[data-edit=b]');await p.fill('#f_kg','8000');await guarda(p);
 assert.deepEqual(await ano(),[18000,2,9,false]);assert.equal((await db(p,'producoes')).length,2);assert.equal(await camp(p,'2026-08-21'),antes,'completar o peso também não muda a campanha');await fim(p)});
caso('Codex 5 · aplicado dentro do prazo e consultado depois: não é incumprimento',async()=>{
 const t=[tr('t1','2027-08-03',[L('PRAZO')])],p=await app({tratamentos:t},'tratamentos','2027-08-15');nao(await alertas(p,'tratamentos','t1'),/prazo|retirad/);await abre(p,'t1');assert.doesNotMatch(await p.textContent('#arAvisos'),/prazo de utilização/);
 await escreve(p,'notas','x');await guarda(p);{const g=(await db(p,'tratamentos'))[0].alertas;assert.ok(g.em==='2027-08-15'&&g.ed===ED&&!g.L.some(a=>a.k==='prazo'),'fica no registo o que se verificou, quando e com que catálogo')}assert.doesNotMatch(await p.textContent('.trc'),/incumprimento/);await fim(p)});
caso('Codex 6 · planeado para depois do prazo: alerta, e guarda',async()=>{
 const p=await app({tratamentos:[tr('t1','2027-08-15',[L('PRAZO')],{estado:'Planeado'})]},'tratamentos','2027-08-03');
 await abre(p,'t1');assert.match(await p.textContent('#arAvisos'),/prazo de utilização/);tem(await alertas(p,'tratamentos','t1'),'inc',/prazo de utilização terminado em 10.*antes da data planeada/);await escreve(p,'notas','x');await guarda(p);assert.ok((await db(p,'tratamentos'))[0].alertas.L.some(a=>a.k==='prazo'&&a.n==='inc'));
 // mudar a data para dentro do prazo tira o alerta logo ali
 await abre(p,'t1');await p.evaluate(()=>{const d=document.querySelector('#frm [name=data]');d.value='2027-08-09';d.dispatchEvent(new Event('change',{bubbles:true}))});assert.doesNotMatch(await p.textContent('#arAvisos')+await p.textContent('#tmud'),/prazo de utilização/);await fim(p)});

// ---- bloqueios retirados ----
caso('repetir com diferenças no catálogo, produto sem parcelas e confirmar parcelas: guarda-se tudo',async()=>{
 const p=await app({tratamentos:[tr('t1','2026-08-01',[L('BOM',{is:1}),L('VELHA')])]});await abre(p,'t1','hoje');assert.equal(await p.locator('#frm [type=checkbox]#tmudOk').count(),0);await caixas(p,1,[]);await guarda(p);
 const n=(await db(p,'tratamentos')).find(t=>t.id!=='t1');assert.equal(n.produtos[1].porConfirmar,true);assert.equal(n.produtos[0].is,1);
 tem(n.alertas.L,'conf',/VELHA · parcelas por confirmar/);tem(n.alertas.L,'inc',/BOM · Intervalo por validar: registado 1 dia, mas são 7 dias/);assert.ok(n.alertas.em&&n.alertas.ed===ED);
 const q=await app({tratamentos:[tr('t1','2027-08-01',[L('BOM',{porConfirmar:true})])]});await q.evaluate(async()=>(await import('./js/tratamentos.js')).openConfirmar('t1'));await q.locator('#cfP input').first().check({force:true});await q.click('#cfG');await q.waitForFunction(()=>!document.querySelector('#dlg').open);
 tem((await db(q,'tratamentos'))[0].alertas.L,'conf',/Ribeira: nenhum produto/);await fim(q);await fim(p)});
caso('observação contraditória ou por identificar, e colheita sem quilos: guardam-se com alerta',async()=>{
 const p=await app({},'registos');const abreF=(m,r)=>p.evaluate(async([m,r])=>(await import('./js/registos.js')).openForm(m,r),[m,r]);
 await abreF('registos',{parcela:'p1',data:'2027-08-01',alvo:'Psila (Cacopsylla pyri)',sintomas:'Não vi sintomas',nivel:5});await guarda(p);await abreF('registos',{parcela:'p1',data:'2027-08-02',alvo:'—',sintomas:'Vi sintomas'});await guarda(p);
 const[a,c]=await db(p,'registos');tem(await alertas(p,'registos',a.id),'conf',/não batem certo/);tem(await alertas(p,'registos',c.id),'conf',/Falta indicar o que observou/);assert.match(await p.textContent('main table'),/1 por confirmar/);
 assert.equal(await p.evaluate(async r=>(await import('./js/util.js')).resultadoObservado(r),a),true,'não conta como observação limpa');
 await abreF('producoes',{parcela:'p1',data:'2027-08-20'});await guarda(p);const[h]=await db(p,'producoes');assert.ok(h.kg==null);tem(await alertas(p,'producoes',h.id),'conf',/Quilos por confirmar/);await fim(p)});
caso('contagem sem densidade: grava o resto e fica essa linha por confirmar',async()=>{
 const p=await app({produtos:[{id:'f',nome:'BOM'},{id:'g',nome:'OUTRO'}],entradas:[{id:'e1',data:'2027-07-01',tipo:'entrada',linhas:[{ref:'produtos:f',q:10,u:'L'},{ref:'produtos:g',q:5,u:'L'}]}]},'stock');
 await p.click('#stCont');await p.fill('input[data-k="produtos:f"]','8');await p.fill('input[data-k="produtos:g"]','3');await p.selectOption('select[data-u="produtos:g"]','kg');await guarda(p);
 assert.deepEqual([(await stock(p)).q,(await stock(p,'produtos:g')).q],[8,5]);assert.equal((await db(p,'entradas')).find(e=>e.tipo==='acerto').linhas.find(l=>l.ref==='produtos:g').contado,3);await fim(p)});

// ---- sinais de conformidade ----
caso('Intervalo cumprido com incumprimentos ou dúvidas ao lado nunca fica verde',async()=>{
 const verde=p=>p.locator('.isP .tag.t0').count();
 for(const[t,re]of[[[tr('t1','2027-08-01',[L('BOM',{dose:9})])],/1 incumprimento/],[[tr('t1','2027-08-01',[L('SOBICHADO')])],/1 incumprimento/],[[tr('t1','2027-08-01',[L('RETIRADO')])],/1 por confirmar/],[[2,3,4,5,6,7].map(m=>tr('t'+m,`2027-0${m}-01`,[L('BOM')])),/2 incumprimentos/]]){
  const p=await app({tratamentos:t});const x=(await p.textContent('.isP')).replace(/\s+/g,' ');assert.match(x,/Intervalo cumprido/);assert.match(x,re);assert.doesNotMatch(await p.textContent('main'),/Pode colher/);assert.equal(await verde(p),0);await fim(p)}
 const p=await app({tratamentos:[tr('t1','2027-08-01',[L('BOM')])]});assert.equal(await verde(p),2,'sem nada em aberto, verde');await fim(p)});
caso('autorizações à data do tratamento: retirado, escoamento, validade e intervalo entre aplicações',async()=>{
 const p=await app({tratamentos:[tr('r1','2027-05-01',[L('RETIRADO')]),tr('r2','2027-07-01',[L('RETIRADO')]),tr('e1','2027-07-02',[L('ESCOA')]),tr('v1','2027-07-20',[L('VELHA')]),tr('v2','2027-08-05',[L('VELHA')]),tr('b1','2027-07-10',[L('BOM')]),tr('b2','2027-07-13',[L('BOM')]),tr('h1','2026-05-01',[L('SOBICHADO')])]}),A=id=>alertas(p,'tratamentos',id);
 tem(await A('r1'),'info',/retirado.*depois deste tratamento/);tem(await A('r2'),'conf',/retirado/);tem(await A('e1'),'info',/utilização permitida até 31/);nao(await A('e1'),/prazo de utilização terminado/);nao(await A('v1'),/autorização válida/);tem(await A('v2'),'conf',/autorização válida até 31/);
 tem(await A('b2'),'inc',/3 dias depois da aplicação anterior.*mínimo são 7/);nao(await A('b1'),/aplicação anterior/);tem(await A('h1'),'conf',/sem uso autorizado/);nao(await A('h1'),/sem uso/,'inc');
 for(const a of await A('b2'))assert.ok(a.o&&a.em&&a.n,'origem, data e nível');await fim(p)});
caso('as condições verificadas ao guardar não mudam com uma edição nova do catálogo',async()=>{
 const p=await app({tratamentos:[tr('t1','2027-08-01',[L('BOM')])]});await abre(p,'t1');await escreve(p,'notas','x');await guarda(p);const[t]=await db(p,'tratamentos');await fim(p);
 const nova=sifito.map(d=>d.id==='s00'?{...d,ed:'2027-09-01',p:d.p.map(c=>c.id==='AV-1'?C('AV-1','BOM',{},{dose:'1 L/ha'}):c)}:{...d,ed:'2027-09-01',...(d.id==='_meta'?{atualizado:'2027-09-01'}:{})});
 const q=await app({tratamentos:[t],sifito:nova},'tratamentos','2027-09-10');nao(await alertas(q,'tratamentos','t1'),/superior à máxima/);await fim(q)});

// ---- campanhas e colheita ----
caso('uma entrega tardia não muda a campanha; a data da apanha e a colheita antes do fim do IS dão alerta',async()=>{
 const base=[{id:'a',parcela:'p1',data:'2027-08-20',kg:1000}],t=[tr('t1','2027-08-15',[L('BOM')],{parcelas:['p1']})];
 const c=async pr=>{const p=await app({producoes:pr},'producoes','2027-11-20'),r=await camp(p,'2027-08-28');await fim(p);return r},c0=await c(base);
 for(const e of[{data:'2027-10-20',kg:5000},{data:'2027-10-20',kg:5000,apanha:'2027-08-19'},{data:'2027-10-20',kg:5000,apanha:''},{data:'2027-08-28'}])assert.equal(await c([...base,{id:'b',parcela:'p2',...e}]),c0,JSON.stringify(e));
 assert.notEqual(await c([...base,{id:'b',parcela:'p2',data:'2027-10-20',kg:1,apanha:'2027-08-25'}]),c0,'uma apanha mais tarde, essa sim');
 const p=await app({tratamentos:t,producoes:[...base,{id:'s',parcela:'p1',data:'2027-09-20',apanha:'2027-08-18',kg:1},{id:'n',parcela:'p1',data:'2027-09-20',apanha:'2027-09-01',kg:1},{id:'q',parcela:'p1',data:'2027-09-20',apanha:'',kg:1}]},'producoes','2027-11-20');
 tem(await alertas(p,'producoes','s'),'inc',/colheita antes de acabar o intervalo/);{const a=await alertas(p,'producoes','a');tem(a,'conf',/entrega antes de acabar o intervalo.*data da apanha por confirmar/);nao(a,/intervalo/,'inc')}nao(await alertas(p,'producoes','n'),/intervalo/);tem(await alertas(p,'producoes','q'),'conf',/Data da apanha por confirmar/);
 // editar uma entrega antiga sem mexer na data não lhe tira o valor de dia de apanha
 await p.click('[data-edit=a]');await escreve(p,'preco','1');await guarda(p);assert.ok(!('apanha' in (await db(p,'producoes')).find(x=>x.id==='a')));await fim(p)});

// ---- abrangência ----
caso('importados, ditados e sem catálogo: os mesmos alertas, e verificam-se sozinhos quando há catálogo',async()=>{
 const imp=tr('i1','2027-08-01',[{nome:'BOM',dose:9,un:'L/ha',sid:'AV-1',ini:PED}],{hist:1,alvo:''}),p=await app({tratamentos:[imp],produtos:[{id:'f',nome:'SOBICHADO',sid:'AV-4'}]});tem(await alertas(p,'tratamentos','i1'),'inc',/superior à máxima/);tem(await alertas(p,'tratamentos','i1'),'conf',/parcelas por confirmar/);
 await p.evaluate(async()=>(await import('./js/frase.js')).openFrase());await p.fill('#dlg textarea','Hoje tratei com Sobichado contra pedrado');const ok=p.locator('#dlg button.p').last();await ok.click();await p.waitForFunction(()=>window.__FALSO.db.tratamentos.length===2);
 const d=(await db(p,'tratamentos')).find(t=>t.id!=='i1');tem(d.alertas.L,'conf',/Parcelas por confirmar/);tem(d.alertas.L,'conf',/dose por confirmar/);await fim(p);
 const s=await app({sifito:[]});await s.evaluate(async()=>{(await import('./js/tratamentos.js')).openTrat({data:'2027-08-01',estado:'Realizado',parcelas:['p1'],area:1,produtos:[{nome:'BOM',sid:'AV-1',ini:'Pedrado',dose:9,un:'L/ha',is:7}]})});await guarda(s);const[g]=await db(s,'tratamentos');tem(g.alertas.L,'conf',/Catálogo da DGAV não disponível/);assert.equal(g.alertas.ed,'');await fim(s);
 const q=await app({tratamentos:[g]});tem(await alertas(q,'tratamentos',g.id),'inc',/superior à máxima/);nao(await alertas(q,'tratamentos',g.id),/não disponível/);await fim(q)});
caso('o Caderno e as exportações levam os alertas, separados por nível e com a data',async()=>{
 const p=await app({tratamentos:[tr('t1','2027-08-01',[L('BOM',{dose:9})])],producoes:[{id:'a',parcela:'p1',data:'2027-08-20'}]});
 const[c,h,o]=await p.evaluate(async()=>{const m=await import('./js/tratamentos.js'),n=await import('./js/main.js'),{MOD}=await import('./js/util.js');return[m.csvTrat(),m.cadernoHtml(),n.csvOf(MOD.producoes)]});
 const[cab,l]=c.split('\n').map(x=>x.split(';'));assert.match(l[cab.indexOf('Incumprimentos')],/superior à máxima/);assert.equal(l[cab.indexOf('Verificado em')],'2027-08-20');assert.match(h,/<b>Incumprimento:<\/b> BOM: a dose indicada/);assert.match(o,/Alertas\n.*Quilos por confirmar/);
 await p.evaluate(()=>{location.hash='caderno'});await p.waitForFunction(()=>/Tratamento.*1 incumprimento/s.test(document.querySelector('#diLista')?.textContent));await fim(p)});
caso('excesso provado numa parcela continua incumprimento, mesmo com outra aplicação por confirmar; sem dose, avisa',async()=>{
 const P={id:'f',nome:'BOM',sid:'AV-1',maxap:1},l=x=>[L('BOM',{pid:'f',...x})],p=await app({produtos:[P],tratamentos:[tr('a','2027-06-01',l({porConfirmar:true})),tr('b','2027-06-20',l({parcelas:['p2']})),tr('c','2027-07-20',l({dose:undefined}))]});
 const A=await alertas(p,'tratamentos','c');tem(A,'inc',/limite ultrapassado · 2 de 1/);tem(A,'conf',/dose por confirmar/);nao(await alertas(p,'tratamentos','b'),/limite ultrapassado/);tem(await alertas(p,'tratamentos','b'),'conf',/possível excesso/);await fim(p)});
caso('a página das Produções abre o catálogo sozinha e a conta dos alertas bate certo com ele',async()=>{
 const p=await app({sifito:[sifito[0],sifito[1],sifito[2]],producoes:[{id:'a',parcela:'p1',data:'2027-08-19',apanha:'2027-08-19',kg:1}],tratamentos:[tr('t1','2027-08-01',[L('BOM')])]},'producoes',undefined,false);
 await p.waitForFunction(async()=>!!(await import('./js/tratamentos.js')).CAT);await p.waitForTimeout(200);assert.doesNotMatch(await p.textContent('main table'),/por confirmar/);await fim(p)});
caso('Codex · contagem física: confirmar, completar ou corrigir o que é anterior não mexe no valor contado',async()=>{
 const ent={id:'e1',data:'2027-07-01',tipo:'entrada',linhas:[{ref:'produtos:f',q:10,u:'L'}]},um=(id,d,x={},y={})=>tr(id,d,[L('BOM',{pid:'f',...x})],{parcelas:['p1'],area:1,...y});
 const p=await app({produtos:[{id:'f',nome:'BOM',sid:'AV-1'}],entradas:[ent],tratamentos:[tr('t1','2027-08-01',[L('BOM',{pid:'f',porConfirmar:true})]),um('t2','2027-08-05',{dose:undefined}),um('hoje','2027-08-20',{},{hora:'08:00'})]},'stock');
 await p.click('#stCont');await p.fill('input[data-k="produtos:f"]','8');await guarda(p);const q=async()=>{const s=await stock(p);return[s.q,s.pend]};assert.deepEqual(await q(),[8,0]);
 const c=(await db(p,'entradas')).find(e=>e.tipo==='acerto');assert.equal(c.linhas[0].contado,8);assert.ok(c.hora);
 const muda=(id,x,y={})=>p.evaluate(async([id,x,y])=>{const{S,put}=await import('./js/dados.js'),t=S.tratamentos.get(id);await put('tratamentos',{...(t||{id}),...y,produtos:(t?.produtos||[{nome:'BOM',pid:'f',un:'L/ha'}]).map(a=>({...a,...x}))})},[id,x,y]);
 await muda('t1',{porConfirmar:undefined,parcelas:['p1']});assert.deepEqual(await q(),[8,0],'confirmar o anterior');await muda('t2',{dose:2});assert.deepEqual(await q(),[8,0],'completar o anterior');await muda('hoje',{dose:3});assert.deepEqual(await q(),[8,0],'corrigir o da manhã');
 const novo={data:'2027-08-20',estado:'Realizado',parcelas:['p1'],area:1,calda:800};await muda('tarde',{dose:2},{...novo,hora:'23:00'});assert.deepEqual(await q(),[6,0],'o que se gasta depois de contar desconta');await muda('depois',{dose:1},{...novo,data:'2027-08-21'});assert.deepEqual(await q(),[5,0]);
 await p.evaluate(()=>{location.hash='painel'});await p.evaluate(()=>{location.hash='stock'});await p.locator('[data-sted]').first().click();assert.equal(await p.inputValue('input[data-k="produtos:f"]'),'8');await guarda(p);assert.deepEqual(await q(),[5,0],'abrir e guardar a contagem não muda nada');assert.equal((await db(p,'entradas')).length,2);await fim(p)});
caso('contagens antigas, só com a diferença: mantêm o valor contado, e pedem revisão se algo anterior mudou',async()=>{
 // 10 L, 4 L por confirmar já descontados pela versão antiga, contados 8 L: gravou-se +2
 const dados=u=>({produtos:[{id:'f',nome:'BOM',sid:'AV-1'}],entradas:[{id:'e1',data:'2027-07-01',tipo:'entrada',_upd:1,linhas:[{ref:'produtos:f',q:10,u:'L'}]},{id:'c',data:'2027-08-10',tipo:'acerto',_upd:5,linhas:[{ref:'produtos:f',q:2,u:'L'}]}],tratamentos:[{...tr('t1','2027-08-01',[L('BOM',{pid:'f',porConfirmar:true})]),_upd:u}]});
 const p=await app(dados(2),'stock');assert.deepEqual(await stock(p),{q:8,pend:0});assert.match(await p.textContent('.stkr'),/OK/);await fim(p);
 const r=await app(dados(9),'stock');assert.match(await r.textContent('.stkr'),/contagem de 10.08.2027 por rever/);await r.locator('[data-sted]').first().click();assert.equal(await r.inputValue('input[data-k="produtos:f"]'),'8');await guarda(r);assert.match(await r.textContent('.stkr'),/OK/);assert.deepEqual(await stock(r),{q:8,pend:0});await fim(r)});
caso('Codex · apanha em branco: a entrega dentro do IS fica por confirmar; com a data da apanha, decide-se',async()=>{
 const p=await app({tratamentos:[tr('t1','2027-08-15',[L('BOM')])],producoes:[['b',''],['antes','2027-08-10'],['dentro','2027-08-17'],['dia','2027-08-15']].map(([id,apanha])=>({id,parcela:'p1',data:'2027-08-18',kg:1,apanha}))});
 const A=id=>alertas(p,'producoes',id);nao(await A('b'),/./,'inc');tem(await A('b'),'conf',/entrega antes de acabar o intervalo/);nao(await A('antes'),/intervalo/);tem(await A('dentro'),'inc',/colheita antes de acabar/);nao(await A('dia'),/./,'inc');tem(await A('dia'),'conf',/colheita antes de acabar/);await fim(p)});
caso('fruta apanhada num ano e entregue no seguinte conta no ano da apanha; um total do ano fica no ano que diz',async()=>{
 const p=await app({producoes:[{id:'a',parcela:'p1',data:'2027-08-20',kg:10000},{id:'b',parcela:'p2',data:'2028-01-15',apanha:'2027-08-25',kg:8000},{id:'c',parcela:'p2',data:'2028-02-10',apanha:'',kg:2000},{id:'t',parcela:'p1',data:'2026-01-01',kg:5000,tot:1}]},'producoes','2028-03-01');
 assert.deepEqual(await p.evaluate(async()=>(await import('./js/registos.js')).prodAnos().map(o=>[o.ano,o.kg,o.tha])),[['2026',5000,5],['2027',20000,10]]);
 assert.deepEqual(await p.locator('#fa option').allTextContents(),['Ano: todos','2027','2026']);await p.selectOption('#fa','2027');assert.match(await p.textContent('main'),/20,0 t/);await fim(p)});
test('informar, nunca impedir',{concurrency:4},t=>Promise.all(casos.map(([n,f])=>t.test(n,f))));
