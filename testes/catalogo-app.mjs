// node --test testes/catalogo-app.mjs — catálogo DGAV na app (uma edição de cada vez, produtos retirados) e leituras paradas no Painel. Dados inventados.
import test from 'node:test';import assert from 'node:assert/strict';import{createRequire}from'node:module';import path from'node:path';import fs from'node:fs';import{demo}from'./demo.mjs';
const{chromium}=createRequire(import.meta.url)('playwright'),RAIZ=path.resolve(import.meta.dirname,'..'),T={'.js':'text/javascript','.css':'text/css','.html':'text/html'},cl=x=>JSON.parse(JSON.stringify(x));
const b=await chromium.launch();test.after(()=>b.close());
async function app(db,rota,hora){
 const cx=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block'}),p=await cx.newPage();p.setDefaultTimeout(15000);p.erros=[];p.on('pageerror',e=>p.erros.push(e.message));if(hora)await p.clock.install({time:new Date(hora)});
 await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(RAIZ,'testes/supabase_falso.js'),contentType:T['.js']}:{status:200,body:'',contentType:'text/plain'});const f=path.join(RAIZ,u.pathname);return fs.existsSync(f)&&fs.statSync(f).isFile()?q.fulfill({path:f,contentType:T[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
 await p.addInitScript(db=>{window.__FALSO={sessao:true,db}},db);await p.goto('http://approcha.local/index.html#'+rota);await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));return p}
const P=(n,x={})=>({id:'APV-'+n,nome:'Produto '+n,apv:'APV '+n,subst:'substância '+n,func:'Fungicida',usos:[{i:'Pedrado oficial',n:'2 / -',is:'14',dose:'1 kg/ha'}],...x});
const ed=(e,s,ret=[])=>[...s.map((p,i)=>({id:'s0'+i,p,ed:e})),{id:'_retirados',r:ret,ed:e},{id:'_meta',ed:e,atualizado:e,produtos:s.flat().length,usos:1,blocos:[...s.map((_,i)=>'s0'+i),'_retirados']}];
const lista=p=>p.locator('details.catp b:first-child').allTextContents().then(l=>l.filter(x=>/^Produto/.test(x)).sort());
// uma linha de cada vez, como o tempo real do Supabase as entrega
const chega=(p,d,v=9)=>p.evaluate(([d,v])=>{const l=window.__FALSO.db.sifito,i=l.findIndex(x=>x.id===d.id);i<0?l.push(d):l[i]=d;window.__FALSO.tempoReal({eventType:'UPDATE',new:{colecao:'sifito',id:d.id,dados:d,versao:v}})},[d,v]);

test('edição nova a chegar bloco a bloco: vê-se a antiga até estar toda, nunca as duas',async()=>{
 const A=ed('2026-11-01',[[P(1)],[P(2)]]),B=ed('2026-12-01',[[P(1)],[P(3)]],[P(2,{retirado:'2026-12-01'})]),p=await app({config:[{id:'geral',nome:'E'}],sifito:A},'catalogo');await p.waitForSelector('details.catp');assert.deepEqual(await lista(p),['Produto 1','Produto 2']);
 for(const d of [B.at(-1),B[0],B[1]]){await chega(p,d);await p.waitForTimeout(250);assert.deepEqual(await lista(p),['Produto 1','Produto 2'],'a meio, depois de '+d.id)}
 await chega(p,B[2]);await p.waitForFunction(()=>document.body.textContent.includes('Produto 3'));assert.deepEqual(await lista(p),['Produto 1','Produto 3']);assert.deepEqual(p.erros,[]);await p.context().close();
});
test('catálogo por metade ao abrir: não se mostra metade; bloco que sobrou de outra edição não conta',async()=>{
 const A=ed('2026-11-01',[[P(1)],[P(2)]]);let p=await app({config:[{id:'geral',nome:'E'}],sifito:[A[0],A.at(-1)]},'catalogo');await p.waitForFunction(()=>document.body.textContent.includes('está incompleto'));assert.deepEqual(await lista(p),[]);
 await chega(p,A[1]);await chega(p,A[2]);await p.waitForSelector('details.catp');assert.equal((await lista(p)).length,2);await p.context().close();
 // como está hoje na base: sem edição nos blocos, e com um bloco que ninguém esvaziou
 const legado=[{id:'s00',p:[P(1)]},{id:'s05',p:[P(77)]},{id:'_meta',atualizado:'2026-11-01',produtos:1,usos:1,blocos:['s00']}];p=await app({config:[{id:'geral',nome:'E'}],sifito:legado},'catalogo');await p.waitForSelector('details.catp');assert.deepEqual(await lista(p),['Produto 1']);await p.context().close();
});
test('produto retirado: sai das escolhas, e o tratamento antigo abre e guarda-se sem perder nada',async()=>{
 const velho={id:'t1',data:'2026-05-10',hora:'10:00',estado:'Realizado',alvo:'Pedrado (Venturia pirina)',parcelas:['p1'],calda:1000,produtos:[{nome:'Produto 2',sid:'APV-2',ini:'Pedrado oficial',subst:'substância 2',dose:1,un:'kg/ha',is:14}]};
 // t2: retirado há mais tempo, já sem ficha nenhuma
 const semFicha={...cl(velho),id:'t2',data:'2026-05-20',produtos:[{nome:'Produto 9',sid:'APV-9',ini:'Inimigo com nome antigo',subst:'z',dose:2,un:'kg/ha',is:7}]};
 const db={config:[{id:'geral',nome:'E'}],parcelas:[{id:'p1',nome:'Encosta',area:1}],produtos:[{id:'l2',nome:'Produto 2',sid:'APV-2',subst:'substância 2'}],tratamentos:[velho,semFicha],sifito:ed('2026-12-01',[[P(1)]],[P(2,{retirado:'2026-12-01'})])};
 const p=await app(db,'tratamentos','2026-12-22T10:00:00Z');
 const r=await p.evaluate(async()=>{const m=await import('./js/tratamentos.js');for(let i=0;!m.CAT&&i<100;i++)await new Promise(r=>setTimeout(r,50));
  return{max:m.maxOf({nome:'Produto 2',sid:'APV-2',ini:'Pedrado oficial'}),subs:m.subsList().map(x=>x.s),opc:m.prodOpts(),busca:m.prodSearch('produto 2','').map(x=>x.k+'|'+x.info),aviso:(await import('./js/conformidade.js')).alertasTrat({data:'2026-12-22',parcelas:['p1'],produtos:[{nome:'Produto 2',sid:'APV-2'}]}).find(a=>a.k==='retirado').t,by:m.CAT.by.has('APV-2'),nome:m.catByName('Produto 2','APV-2')}});
 assert.equal(r.max,2,'o limite que tinha continua a contar para a campanha');assert.deepEqual(r.subs,['substância 1']);assert.equal(r.by,false);assert.ok(!r.nome);assert.deepEqual(r.busca,['lib:l2|A minha lista · retirado do catálogo DGAV']);assert.match(r.aviso,/retirado do catálogo DGAV/);
 for(const [id,txt] of [['t1',/Retirado do catálogo DGAV de pereira/],['t2',/fora do catálogo/]]){
  const antes=await p.evaluate(id=>window.__FALSO.db.tratamentos.find(x=>x.id===id),id);
  await p.evaluate(async id=>{const{openTrat}=await import('./js/tratamentos.js'),{S}=await import('./js/dados.js');openTrat(S.tratamentos.get(id))},id);await p.waitForSelector('#prows .prow');assert.match(await p.locator('.pinfo').first().textContent(),txt);
  assert.equal(await p.locator('[data-k=ini]').first().inputValue(),antes.produtos[0].ini);assert.doesNotMatch(await p.locator('[data-k=prod]').first().innerHTML(),/APV-2|APV-9/);
  await p.evaluate(()=>{window.__FALSO.escritas=0});await p.locator('dialog[open] button.p[type=submit], dialog[open] .btn.p:not([type=button])').last().click();await p.waitForFunction(()=>window.__FALSO.escritas>0);
  const d=await p.evaluate(id=>window.__FALSO.db.tratamentos.find(x=>x.id===id),id);for(const k of ['nome','sid','ini','subst','dose','un','is'])assert.equal(d.produtos[0][k],antes.produtos[0][k],id+' '+k);assert.deepEqual([d.data,d.alvo,d.parcelas],[antes.data,antes.alvo,antes.parcelas]);
 }
 assert.deepEqual(p.erros,[]);await p.context().close();
});
const texto=p=>p.locator('#phero').innerText().then(t=>t.replace(/\s+/g,' '));
test('todos os sensores param ao mesmo tempo: aos 90 min os valores saem do Painel, mesmo com a página aberta',async()=>{
 const db=demo('2026-12-22'),ag=db.config.find(x=>x.id==='agora'),ts=ag.e1.ts;
 const p=await app(db,'painel',ts*1000+80*6e4);await p.waitForSelector('#phero');let t=await texto(p);assert.match(t,/km\/h/);assert.match(t,/\d °C/);
 await p.clock.runFor(12*6e4);t=await texto(p);assert.match(t,/— °C/i);assert.match(t,/Humidade —/i);assert.match(t,/Vento —/i);assert.match(t,/Chuva hoje —/i);assert.match(t,/há 1 h/);assert.doesNotMatch(t,/Rajada \d|km\/h/);assert.deepEqual(p.erros,[]);await p.context().close();
 // aberto já depois: em branco logo de início; e no dia seguinte não volta um valor da véspera
 for(const m of [91,14*60]){const q=await app(db,'painel',ts*1000+m*6e4);await q.waitForSelector('#phero');t=await texto(q);assert.match(t,/— °C/,m+' min: '+t);assert.match(t,/Vento —/i);await q.context().close()}
});
// ---- o mesmo nome comercial com autorizações diferentes ----
const N=(n,max,is,x={})=>P(n,{nome:'Marca',subst:'substância '+n,usos:[{i:'Pedrado oficial',n:max+' / -',is:String(is),dose:is/7+' kg/ha'}],...x});
const linha=(sid,x={})=>({nome:'Marca',...(sid?{sid}:{}),ini:'Pedrado oficial',subst:'s',dose:1,un:'kg/ha',is:14,...x});
const trat=(id,data,p)=>({id,data,hora:'10:00',estado:'Realizado',alvo:'Pedrado (Venturia pirina)',parcelas:['p1'],calda:1000,produtos:[].concat(p)});
const abrir=async(p,id,copia)=>{await p.evaluate(async([id,copia])=>{const{openTrat}=await import('./js/tratamentos.js'),{S}=await import('./js/dados.js');openTrat(S.tratamentos.get(id),copia)},[id,copia]);await p.waitForSelector('#prows .prow')};
const gravar=async p=>{await p.evaluate(()=>{window.__FALSO.escritas=0});await p.locator('dialog[open] button.p[type=submit], dialog[open] .btn.p:not([type=button])').last().click();
 // guardar um tratamento guarda primeiro a calda habitual (config/geral): espera-se pelo próprio tratamento, com a fila já vazia
 await p.waitForFunction(()=>window.__FALSO.escritas>0&&!document.querySelector('#dlg').open&&/^Tratamento|guardad/i.test(document.querySelector('#tmsg').textContent)&&document.querySelector('#rede')?.hidden!==false);await p.evaluate(()=>{document.querySelector('#tmsg').textContent=''})};
const pronta=p=>p.waitForFunction(async()=>!!(await import('./js/tratamentos.js')).CAT);
const doc=(p,id)=>p.evaluate(id=>window.__FALSO.db.tratamentos.find(x=>x.id===id),id);

test('mesmo nome, três autorizações: cada tratamento conta com a sua, e sem identificador não se adivinha',async()=>{
 // 2 e 3 ativas, 1 retirada; fichas da minha lista para a 1 (limite escrito à mão) e a 3
 const db={config:[{id:'geral',nome:'E'}],parcelas:[{id:'p1',nome:'Encosta',area:1}],produtos:[{id:'l1',nome:'Marca',sid:'APV-1',maxap:1,preco:10,grupo:'G1'},{id:'l3',nome:'Marca',sid:'APV-3',grupo:'G3'}],
  tratamentos:[trat('t1','2026-05-01',linha('APV-1')),trat('t2','2026-05-08',linha('APV-2',{is:21})),trat('t3','2026-05-15',linha('APV-3',{is:28})),trat('t0','2026-05-20',linha('',{grupo:'antigo'}))],
  sifito:ed('2026-12-01',[[N(2,3,21),N(3,4,28)]],[N(1,2,14,{retirado:'2026-12-01'})])};
 const p=await app(db,'tratamentos','2026-12-22T10:00:00Z');await pronta(p);
 const r=await p.evaluate(async()=>{const A=await import('./js/conformidade.js');const m=await import('./js/tratamentos.js'),{S}=await import('./js/dados.js'),q=['t1','t2','t3','t0'].map(i=>S.tratamentos.get(i).produtos[0]);
  return{max:q.map(m.maxOf),chave:q.map(m.prodKey),lib:q.map(x=>m.libOf(x)?.id||null),aviso:q.map(x=>{const c=m.catHist(x.nome,x.sid);return c?(c.retirado?'retirado ':'')+m.usoTxt(c.usos[0]):A.alertasTrat({data:'2026-12-22',parcelas:['p1'],produtos:[x]}).find(a=>a.k==='aut').t}),nome:m.catByName('Marca','')||null,desconhecido:m.catByName('Marca','APV-99')||null,busca:m.prodSearch('marca','').map(x=>x.k+' '+x.info),contas:Object.values(m.tratStats(2025).prod).map(x=>x.max)}});
 assert.deepEqual(r.max,[1,3,4,1],'o limite de cada autorização; sem saber qual, o mais baixo');assert.equal(new Set(r.chave.slice(0,3)).size,3);assert.deepEqual(r.lib.slice(0,3),['l1',null,'l3']);
 assert.match(r.aviso[0],/retirado/);assert.match(r.aviso[1],/IS 21/);assert.match(r.aviso[2],/IS 28/);assert.match(r.aviso[3],/3 autorizações com este nome.*APV 1, retirada/);assert.equal(r.nome,null);assert.equal(r.desconhecido,null,'identificador que não se conhece não passa a outro');
 assert.ok(r.busca.some(x=>x.startsWith('cat:APV-2')&&/APV 2/.test(x)),'a ficha da lista de outra autorização não a esconde: '+r.busca);
 for(const id of ['t1','t2','t3','t0']){const a=await doc(p,id);await abrir(p,id);const info=await p.locator('.pinfo').first().textContent();if(id==='t0')assert.match(info,/3 autorizações/);await gravar(p);const d=await doc(p,id);
  for(const k of ['sid','nome','ini','subst','dose','un','is'])assert.equal(d.produtos[0][k],a.produtos[0][k],id+' '+k);assert.equal(d.is,a.produtos[0].is)}
 assert.equal((await doc(p,'t0')).produtos[0].grupo,'antigo');
 // repetir uma calda antiga: leva a autorização dela e avisa
 await abrir(p,'t1','hoje');assert.equal(await p.locator('[data-k=sid]').first().inputValue(),'APV-1');assert.match(await p.locator('.pinfo').first().textContent(),/Retirado/);
 assert.deepEqual(p.erros,[]);await p.context().close();
});
test('nome igual ao de um retirado: o que se regista de novo leva a autorização ativa, sem herdar a dose nem o IS da antiga',async()=>{
 const db={config:[{id:'geral',nome:'E'}],parcelas:[{id:'p1',nome:'Encosta',area:1}],produtos:[{id:'l1',nome:'Marca',sid:'APV-1',maxap:1}],tratamentos:[trat('t1','2026-05-01',linha('APV-1')),trat('t0','2026-05-20',linha(''))],sifito:ed('2026-12-01',[[N(3,4,28),P(5)]],[N(1,2,14,{retirado:'2026-12-01'})])};
 const p=await app(db,'tratamentos','2026-12-22T10:00:00Z');await pronta(p);await p.evaluate(async()=>{(await import('./js/tratamentos.js')).openTrat()});await p.waitForSelector('#prows .prow');
 const n=p.locator('[data-k=nome]').first(),v=k=>p.locator(`[data-k=${k}]`).first().inputValue();await n.fill('Marca');await n.dispatchEvent('change');assert.deepEqual([await v('sid'),await v('pid'),await v('is'),await v('dose')],['APV-3','','28',''],'o IS é o da autorização ativa (28), nunca o da retirada (14)');
 await n.fill('Produto 5');await n.dispatchEvent('change');assert.equal(await v('sid'),'APV-5','trocar o nome troca a autorização');await p.locator('#fx, dialog[open] [data-close]').first().click().catch(()=>{});await p.evaluate(()=>document.querySelector('dialog[open]')?.close());
 // antigo sem identificador: abrir e guardar não lhe cola o da nova; «Identificar» também não
 await abrir(p,'t0');await gravar(p);assert.equal((await doc(p,'t0')).produtos[0].sid,undefined);
 await p.evaluate(()=>{location.hash='catalogo'});await p.waitForSelector('details.catp');if(await p.locator('#cLig').count()){await p.click('#cLig');await p.waitForTimeout(300)}
 assert.equal((await doc(p,'t0')).produtos[0].sid,undefined);assert.equal((await doc(p,'t1')).produtos[0].sid,'APV-1');assert.deepEqual(p.erros,[]);await p.context().close();
});
test('Estado do sistema aberto: atualiza-se sozinho sem mexer no resto da página, e não com um formulário aberto',async()=>{
 const db=demo('2026-12-22'),ts=db.config.find(x=>x.id==='agora').e1.ts;db.meteo=[];const p=await app(db,'estado',ts*1000+80*6e4),l=()=>p.locator('.esG .esL li').first().textContent();await p.waitForSelector('.esG .esL li');assert.match(await l(),/A medir/);
 await p.evaluate(()=>{window.__cab=document.querySelector('#main .top');scrollTo(0,200)});const y=await p.evaluate(()=>scrollY);await p.clock.runFor(9*6e4);assert.match(await l(),/A medir/);await p.clock.runFor(2*6e4);assert.match(await l(),/Nenhum sensor a medir/);assert.match(await p.locator('.esR').textContent(),/ver/);
 assert.ok(await p.evaluate(()=>window.__cab.isConnected));assert.equal(await p.evaluate(()=>scrollY),y);assert.deepEqual(p.erros,[]);await p.context().close();
});
