// node --test testes/restauro-app.mjs — restauro com outro aparelho a gravar ao mesmo tempo e com o catálogo DGAV por metade. Dados inventados.
import test from 'node:test';import assert from 'node:assert/strict';import{createRequire}from'node:module';import path from'node:path';import fs from'node:fs';
import{empacotar,plano,catalogoInteiro}from'../js/copia.js';
const{chromium}=createRequire(import.meta.url)('playwright'),RAIZ=path.resolve(import.meta.dirname,'..'),T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const D=(colecao,id,o)=>({colecao,id,dados:{id,...o}}),b=await chromium.launch();test.after(()=>b.close());
async function app(db){
 const p=await(await b.newContext({locale:'pt-PT',serviceWorkers:'block'})).newPage();p.setDefaultTimeout(20000);
 await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(RAIZ,'testes/supabase_falso.js'),contentType:T['.js']}:{status:200,body:'',contentType:'text/plain'});const f=path.join(RAIZ,u.pathname);return fs.existsSync(f)&&fs.statSync(f).isFile()?q.fulfill({path:f,contentType:T[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
 await p.addInitScript(db=>{window.__FALSO={sessao:true,db}},{config:[{id:'geral',nome:'E'}],...db});await p.goto('http://approcha.local/index.html#definicoes');await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));await p.waitForSelector('#bRs');return p}
const abrir=async(p,f)=>{await p.setInputFiles('#rsF',{name:'x.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(f))});await p.waitForSelector('#rpG, #frm [role=alert]');return p.locator('#frm').innerText()};
const espera=p=>p.waitForFunction(()=>!document.querySelector('#rpT')&&/restaurados|falhou|não ficaram|mudaram|incompleto/.test(document.querySelector('#frm').textContent)).then(()=>p.locator('#frm').innerText());
const base=(p,c)=>p.evaluate(c=>window.__FALSO.db[c]||[],c),de=(l,i)=>l.find(x=>x.id===i);
const mes=(dias,x)=>({id:'E_2026-12',est:'E',mes:'2026-12',fonte:'Ecowitt',data:Object.keys(dias).at(-1),dias,...x});

test('outro aparelho grava no instante da escrita: a base recusa, nada se perde e pede-se nova confirmação',async()=>{
 const p=await app({meteo:[mes({'2026-12-02':{tmax:15}})],tratamentos:[{id:'t1',data:'2026-12-01',notas:'atual'}]});
 const f=await empacotar([D('meteo','E_2026-12',mes({'2026-12-01':{tmax:12}})),D('tratamentos','t1',{data:'2026-12-01',notas:'da cópia'}),D('tratamentos','t2',{data:'2026-12-02',notas:'da cópia'}),D('tratamentos','t3',{data:'2026-12-03',notas:'da cópia'})]);
 await abrir(p,f);await p.check('#rpM');
 // já depois da nova comparação, mesmo antes do primeiro pedido de escrita
 await p.evaluate(()=>{window.__FALSO.antesDeEscrever=db=>{db.meteo[0].dias['2026-12-03']={tmax:19};db.tratamentos[0].notas='mudado agora';db.tratamentos.push({id:'t2',data:'2026-12-02',notas:'criado agora'})}});
 await p.click('#rpG');let m=await espera(p);assert.match(m,/1 documentos restaurados\. 3 mudaram noutro lado/);
 let t=await base(p,'tratamentos');assert.deepEqual([de(t,'t1').notas,de(t,'t2').notas,de(t,'t3').notas],['mudado agora','criado agora','da cópia']);assert.deepEqual(Object.keys((await base(p,'meteo'))[0].dias),['2026-12-02','2026-12-03']);
 // confirmando de novo, o mês completa-se com os três dias e os tratamentos ficam como estão, porque a caixa volta desmarcada
 assert.equal(await p.isChecked('#rpM'),false);await p.click('#rpG');m=await espera(p);assert.match(m,/restaurados e conferidos/);
 assert.deepEqual((await base(p,'meteo'))[0].dias,{'2026-12-01':{tmax:12},'2026-12-02':{tmax:15},'2026-12-03':{tmax:19}});t=await base(p,'tratamentos');assert.deepEqual([de(t,'t1').notas,de(t,'t2').notas],['mudado agora','criado agora']);
});
test('apagado noutro aparelho enquanto se via o resumo: volta a perguntar em vez de o recriar',async()=>{
 const p=await app({tratamentos:[{id:'t1',data:'2026-12-01',notas:'atual'}]});await abrir(p,await empacotar([D('tratamentos','t1',{data:'2026-12-01',notas:'da cópia'})]));await p.check('#rpM');
 await p.evaluate(()=>{window.__FALSO.db.tratamentos=[]});await p.click('#rpG');assert.match(await espera(p),/mudaram enquanto via/);assert.deepEqual(await base(p,'tratamentos'),[]);
});
const ids=[...Array(13)].map((_,i)=>'s'+i),ed=n=>[D('sifito','_meta',{atualizado:n,blocos:ids}),...ids.map(i=>D('sifito',i,{p:[{nome:n+i}]}))],so=l=>l.map(d=>d.dados);
test('catálogo que já ficou com 5 dos 14: completa-se com a mesma edição',async()=>{
 const p=await app({sifito:so(ed('A').slice(0,5))}),m=await abrir(p,await empacotar(ed('A')));assert.match(m,/Catálogo DGAV\s+9/);await p.click('#rpG');assert.match(await espera(p),/9 documentos restaurados/);const g=await base(p,'sifito');assert.equal(g.length,14);assert.ok(catalogoInteiro(so(ed('A')).map(d=>({colecao:'sifito',id:d.id,dados:g.find(x=>x.id===d.id)}))));
});
test('catálogo por metade de outra edição: não se mistura e diz que falta',async()=>{
 const p=await app({sifito:so(ed('B').slice(0,5))}),m=await abrir(p,await empacotar([...ed('A'),D('regas','r1',{data:'2026-12-01'})]));assert.match(m,/incompleto e é de outra edição/);await p.click('#rpG');assert.match(await espera(p),/O catálogo DGAV continua incompleto/);
 const g=await base(p,'sifito');assert.equal(g.length,5);assert.ok(g.every(x=>!JSON.stringify(x).includes('As')));assert.equal((await base(p,'regas')).length,1);
});
test('a atualização mensal grava o catálogo a meio: o pedido é recusado por inteiro',async()=>{
 const p=await app({});await abrir(p,await empacotar(ed('A')));await p.evaluate(l=>{window.__FALSO.antesDeEscrever=db=>{db.sifito=l}},so(ed('B')));await p.click('#rpG');assert.match(await espera(p),/0 documentos restaurados\. 14 mudaram/);
 const g=await base(p,'sifito');assert.equal(g.length,14);assert.ok(g.every(x=>!JSON.stringify(x).includes('As')));
});
test('a base gravou mas a resposta perdeu-se: ao repetir não falta nem se repete nada',async()=>{
 const p=await app({}),f=await empacotar([...ed('A'),D('regas','r1',{data:'2026-12-01'})]);await abrir(p,f);await p.evaluate(()=>{window.__FALSO.perdeResposta=true});await p.click('#rpG');assert.match(await espera(p),/falhou/);await p.click('#fx');
 await abrir(p,f);await p.click('#rpG');assert.match(await espera(p),/1 documentos restaurados/);assert.equal((await base(p,'sifito')).length,14);assert.equal((await base(p,'regas')).length,1);
});
test('ficheiro com o catálogo incompleto: não o põe numa base vazia nem mexe num que esteja inteiro',()=>{
 let P=plano(ed('A').slice(0,9),[]);assert.deepEqual([P.criar.length,P.catalogo],[0,'ficheiro incompleto']);P=plano(ed('A').slice(1),[]);assert.equal(P.criar.length,0,'sem o _meta não se sabe se está todo');
 P=plano(ed('A'),ed('B'));assert.deepEqual([P.criar.length,P.catalogo,P.manter],[0,null,14]);P=plano(ed('A'),ed('A'));assert.equal(P.iguais,14);
});
