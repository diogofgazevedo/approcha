/*
AppRocha | Reprodução local de duas falhas, 28 de dezembro de 2026
Guardar como testes/revisao-apv.mjs e executar na raiz do projeto
    node --test testes/revisao-apv.mjs
Usar Node 22.12 ou superior, Playwright e Chromium. A variável CHROMIUM é opcional.
Só dados fictícios e pedidos intercetados. Não publicar nem alterar dados reais.
As duas falhas foram reproduzidas nos ramos f7db6a02a e 45b1e6042.

1. APV-2 saiu do catálogo. APV-3 tem o mesmo nome. Abrir e gravar o tratamento
   antigo sem o editar deve conservar a APV-2 e os valores históricos.
   Um nome igual não justifica trocar uma autorização conhecida.
2. Abrir Estado do sistema aos 80 minutos e deixar passar mais 51 sem dados.
   Aos 131 minutos deve indicar que nenhum sensor está a medir, tal como
   acontece quando se sai e se volta a entrar nesse ecrã.
*/
import test from 'node:test';import assert from 'node:assert/strict';import{createRequire}from'node:module';import path from'node:path';import fs from'node:fs';import{demo}from'./demo.mjs';
const{chromium}=createRequire(import.meta.url)('playwright'),RAIZ=path.resolve(import.meta.dirname,'..'),T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const b=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});test.after(()=>b.close());
async function app(db,rota,hora){
 const cx=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block'}),p=await cx.newPage();p.setDefaultTimeout(15000);p.erros=[];p.on('pageerror',e=>p.erros.push(e.message));if(hora)await p.clock.install({time:new Date(hora)});
 await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(RAIZ,'testes/supabase_falso.js'),contentType:T['.js']}:{status:200,body:'',contentType:'text/plain'});const f=path.join(RAIZ,u.pathname);return fs.existsSync(f)&&fs.statSync(f).isFile()?q.fulfill({path:f,contentType:T[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
 await p.addInitScript(db=>{window.__FALSO={sessao:true,db}},db);await p.goto('http://approcha.local/index.html#'+rota);await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));return p}
const P=(n,x={})=>({id:'APV-'+n,nome:'Produto '+n,apv:'APV '+n,subst:'substância '+n,func:'Fungicida',usos:[{i:'Pedrado oficial',n:'2 / -',is:'14',dose:'1 kg/ha'}],...x});
const ed=(e,s,ret=[])=>[...s.map((p,i)=>({id:'s0'+i,p,ed:e})),{id:'_retirados',r:ret,ed:e},{id:'_meta',ed:e,atualizado:e,produtos:s.flat().length,usos:1,blocos:[...s.map((_,i)=>'s0'+i),'_retirados']}];

test('Ficha histórica com o mesmo nome de uma nova autorização',async t=>{
 const velho={id:'t1',data:'2026-05-10',hora:'10:00',estado:'Realizado',alvo:'Pedrado (Venturia pirina)',parcelas:['p1'],calda:1000,produtos:[{nome:'Produto 2',sid:'APV-2',ini:'Pedrado oficial',subst:'substância 2',dose:1,un:'kg/ha',is:14}]};
 const db={config:[{id:'geral',nome:'E'}],parcelas:[{id:'p1',nome:'Encosta',area:1}],produtos:[{id:'l2',nome:'Produto 2',sid:'APV-2',subst:'substância 2'}],tratamentos:[velho],sifito:ed('2026-12-01',[[P(3,{nome:'Produto 2',usos:[{i:'Pedrado oficial',n:'4 / -',is:'7',dose:'2 kg/ha'}]})]],[P(2,{retirado:'2026-12-01'})])};
 const p=await app(db,'tratamentos','2026-12-22T10:00:00Z');
 try {
  await p.waitForFunction(async()=>!!(await import('./js/tratamentos.js')).CAT);
  const dados=await p.evaluate(async()=>{
    const m=await import('./js/tratamentos.js'),{S}=await import('./js/dados.js'),reg=S.tratamentos.get('t1'),prod=reg.produtos[0];
    const antes={sid:prod.sid,max:m.maxOf(prod),aviso:(await import('./js/conformidade.js')).alertasTrat(reg).find(a=>a.k==='retirado')?.t};
    m.openTrat(reg);return antes;
  });
  await p.waitForSelector('#prows .prow');
  const ficha={sid:await p.locator('[data-k=sid]').first().inputValue(),info:await p.locator('.pinfo').first().textContent()};
  await p.evaluate(()=>{window.__FALSO.escritas=0});
  await p.locator('dialog[open] button.p[type=submit], dialog[open] .btn.p:not([type=button])').last().click();
  await p.waitForFunction(()=>window.__FALSO.escritas>0);
  const depois=await p.evaluate(()=>window.__FALSO.db.tratamentos[0].produtos[0]);
  console.log({dados,ficha,depois,erros:p.erros});
  assert.deepEqual(p.erros,[]);
  assert.equal(depois.is,14);
  assert.equal(depois.dose,1);
  assert.equal(depois.sid,'APV-2');
  assert.equal(ficha.sid,'APV-2');
  assert.equal(dados.max,2);
  assert.match(dados.aviso,/retirado/i);
  assert.match(ficha.info,/retirado/i);
 } finally {await p.context().close()}
});
test('Estado do sistema aberto ao passar os 90 min', async t=>{
 const db=demo('2026-12-22'),ag=db.config.find(x=>x.id==='agora'),ts=ag.e1.ts;db.meteo=[];
 const p=await app(db,'estado',ts*1000+80*6e4);
 try {
   const linha=()=>p.locator('.esG .esL li').first().textContent();
   await p.waitForFunction(()=>document.querySelector('.esG .esL li')?.textContent.includes('A medir'));
   const antes=await linha();
   await p.clock.runFor(51*6e4);
   const aberta=await linha();
   await p.evaluate(()=>{location.hash='definicoes'});
   await p.waitForSelector('#bRs');
   await p.evaluate(()=>{location.hash='estado'});
   await p.waitForSelector('.esG .esL li');
   const depois=await linha();
   console.log({antes,aberta,depois,erros:p.erros});
   assert.deepEqual(p.erros,[]);
   assert.match(depois,/Nenhum sensor a medir/);
   assert.match(aberta,/Nenhum sensor a medir/);
 } finally {await p.context().close()}
});
