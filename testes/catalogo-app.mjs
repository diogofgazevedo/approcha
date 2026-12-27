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
  return{max:m.maxOf({nome:'Produto 2',sid:'APV-2',ini:'Pedrado oficial'}),subs:m.subsList().map(x=>x.s),opc:m.prodOpts(),busca:m.prodSearch('produto 2','').map(x=>x.k+'|'+x.info),aviso:m.catCheck({nome:'Produto 2',sid:'APV-2'},'').t,by:m.CAT.by.has('APV-2'),nome:m.catByName('Produto 2','APV-2')}});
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
