// node --test testes/dia-a-dia.mjs — parcela ativa, rascunhos, começar e terminar, resumo do dia, apagar na ficha, doses, linguagem simples. Dados inventados.
import test,{describe}from'node:test';import assert from'node:assert/strict';import{createRequire}from'node:module';import path from'node:path';import fs from'node:fs';
const{chromium}=createRequire(import.meta.url)('playwright'),AQUI=path.resolve(import.meta.dirname,'..'),R=process.env.RAIZ_APP||AQUI,T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const{demo}=await import('./demo.mjs');const b=await chromium.launch();test.after(()=>b.close());
const par=[{id:'p1',nome:'Encosta',area:1,debito:20},{id:'p2',nome:'Vale',area:3},{id:'p3',nome:'Laje',area:2}],uso=(dose,n='4 / 7')=>[{i:'Pedrado (Venturia pirina)',n,is:'7 / -',dose}];
const sifito=[{id:'s00',p:[{id:'AV-1',nome:'Exemplo',apv:'AV 0001',subst:'x',func:'Fungicida',usos:uso('2 L/ha','4 / 10')},{id:'AV-2',nome:'Duplo',apv:'AV 0002',subst:'y',func:'Fungicida',usos:uso('2 L/ha')},{id:'AV-3',nome:'Duplo',apv:'AV 0003',subst:'z',func:'Fungicida',usos:uso('5 L/ha')}],ed:'2027-01-01'},{id:'_meta',ed:'2027-01-01',atualizado:'2027-01-01',produtos:3,usos:3,blocos:['s00']}];
const HOJE='2027-05-12',png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
async function app(x={},rota='painel'){
 const cx=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block'}),p=await cx.newPage();p.setDefaultTimeout(8000);p.erros=[];p.on('pageerror',e=>p.erros.push(e.message+(e.stack||'').split('\n').slice(1,4).join('|')));await p.clock.install({time:new Date(HOJE+'T10:00:00Z')});
 await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(AQUI,'testes/supabase_falso.js'),contentType:T['.js']}:{status:200,body:'',contentType:'text/plain'});
  const f=path.join(R,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(f)?q.fulfill({path:f,contentType:T[path.extname(f)]||'application/octet-stream'}):q.fulfill({status:404,body:''})});
 await p.addInitScript(db=>{window.__FALSO={sessao:true,db}},{config:[{id:'geral',nome:'Exploração E'}],parcelas:par,produtos:[{id:'f',nome:'Exemplo',sid:'AV-1'}],equipamentos:[{id:'m',nome:'Trator Azul',tipo:'Trator',horas:100}],sifito,...x});
 await p.goto('http://approcha.local/index.html#'+rota);await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));
 await p.evaluate(async()=>{const m=await import('./js/tratamentos.js');m.loadCat();for(let i=0;!m.CAT&&i<200;i++)await new Promise(r=>setTimeout(r,25))});return p}
const db=(p,c)=>p.evaluate(c=>window.__FALSO.db[c]||[],c),fim=async p=>{assert.deepEqual(p.erros,[]);await p.context().close()};
const abre=(p,mid,id)=>p.evaluate(async([m,i])=>{const{openForm}=await import('./js/registos.js'),{S}=await import('./js/dados.js');openForm(m,i?S[m].get(i):{})},[mid,id]);
const poe=(p,o)=>p.evaluate(o=>{const F=document.querySelector('#frm');for(const[k,v]of Object.entries(o)){const e=F.querySelector(`[name="${k}"]`);if(!e)throw Error('sem campo '+k);if(e.type==='radio'){const r=[...F.querySelectorAll(`[name="${k}"]`)].find(x=>x.value===String(v));if(!r)throw Error('sem opção '+v);r.click();continue}e.value=v;for(const t of['input','change'])e.dispatchEvent(new Event(t,{bubbles:true}))}},o);
const marca=(p,ids)=>p.evaluate(ids=>document.querySelectorAll('#frm input[name=parcela]').forEach(c=>{if(c.checked!==ids.includes(c.value)){c.checked=!c.checked;c.dispatchEvent(new Event('change',{bubbles:true}))}}),ids);
const guarda=async(p,b='#fs')=>{await p.evaluate(()=>{window.__FALSO.escritas=0});await p.click(b);await p.waitForFunction(()=>window.__FALSO.escritas>0&&!document.querySelector('#dlg').open,null,{timeout:4000});await p.waitForTimeout(150)};
const MID=['tratamentos','trabalhos','registos','regas','adubacoes','fertirrega','producoes','despesas','ocorrencias','maquinas','calibres'];
const al=(p,m,id)=>p.evaluate(async([m,id])=>{const{S}=await import('./js/dados.js');return(await import('./js/conformidade.js')).alertas(m,S[m].get(id)).map(a=>a.n+': '+a.t)},[m,id]);
const tem=(L,re)=>assert.ok(L.some(x=>re.test(x)),JSON.stringify(L)),nao=(L,re)=>assert.ok(!L.some(x=>re.test(x)),JSON.stringify(L));

const marcadas=p=>p.evaluate(()=>[...document.querySelectorAll('#frm input[name=parcela]:checked,#frm input[name=parc]:checked')].map(x=>x.value));
const fecha=p=>p.evaluate(()=>{const d=document.querySelector('#dlg');d.open&&d.close()});
const recarrega=async p=>{await p.reload();await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));await p.waitForTimeout(150)};
const limpa=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('ar_rasc')||'[]').length);
describe('o dia a dia',{concurrency:4},()=>{
test('as parcelas do último registo de hoje vêm marcadas no seguinte, com «Mudar»; custos não; amanhã começa vazio',async()=>{
 const p=await app();await abre(p,'regas');assert.deepEqual(await marcadas(p),[]);await marca(p,['p1','p3']);await poe(p,{horas:2});await guarda(p);
 for(const m of['trabalhos','registos','tratamentos','fertirrega','adubacoes']){await abre(p,m);assert.deepEqual(await marcadas(p),['p1','p3'],m);assert.match(await p.textContent('.ativasN'),/A trabalhar em Encosta, Laje/);await fecha(p)}
 for(const m of['despesas','ocorrencias']){await abre(p,m);assert.deepEqual(await marcadas(p),[],m);await fecha(p)}
 await abre(p,'trabalhos');await p.click('[data-mudarp]');assert.deepEqual(await marcadas(p),[]);await marca(p,['p2']);await poe(p,{tipo:'Poda'});await guarda(p);
 await abre(p,'registos');assert.deepEqual(await marcadas(p),['p2']);await fecha(p);
 // corrigir um registo antigo não muda a parcela de trabalho
 const r=(await db(p,'regas'))[0];await abre(p,'regas',r.id);await poe(p,{horas:3});await guarda(p);await abre(p,'registos');assert.deepEqual(await marcadas(p),['p2']);await fecha(p);
 await p.clock.setFixedTime(new Date('2027-05-13T08:00:00Z'));await abre(p,'registos');assert.deepEqual(await marcadas(p),[]);await fim(p)});

test('ficha a meio quando a app se fecha: o Hoje propõe continuar e volta tudo; guardar ou fechar tira o rascunho',async()=>{
 const p=await app();await abre(p,'producoes');for(const n of['Encosta','Vale'])await p.locator('#frm .chip').filter({hasText:n}).first().click();
 await p.fill('[name=_kg_p1]','300');await p.fill('[name=_pal_p2]','8');await p.clock.runFor(1000);await recarrega(p);
 assert.match(await p.textContent('.rascC'),/Colheita/i);assert.equal((await db(p,'producoes')).length,0);await p.click('[data-retoma]');
 assert.deepEqual(await marcadas(p),['p1','p2']);assert.equal(await p.inputValue('[name=_kg_p1]'),'300');assert.equal(await p.inputValue('[name=_pal_p2]'),'8');
 await p.click('#fx');assert.ok(await p.locator('.sairQ').count(),'fechar um rascunho retomado pergunta primeiro');await p.click('[data-fica]');
 await guarda(p);const L=await db(p,'producoes');assert.equal(L.length,2);assert.equal(L.find(x=>x.parcela==='p1').kg,300);assert.equal(L.find(x=>x.parcela==='p2').palotes,8);assert.equal(await limpa(p),0);assert.equal(await p.locator('.rascC').count(),0);
 await abre(p,'registos');await p.locator('#frm summary').click();await p.fill('#frm [name=notas]','x');await p.clock.runFor(1000);assert.equal(await limpa(p),1);await p.click('#fx');await p.click('[data-sai]');await p.waitForTimeout(100);assert.equal(await limpa(p),0);await fim(p)});
test('tratamento, fertirrega, frase e correção a meio também se recuperam, e guardam o que se recuperou',async()=>{
 const t0={id:'t1',data:'2027-05-01',estado:'Realizado',parcelas:['p1'],parcela:'p1',area:1,calda:800,caldaTotal:800,produtos:[{nome:'Exemplo',sid:'AV-1',pid:'f',ini:'Pedrado (Venturia pirina)',dose:2,un:'L/ha',is:7}],produto:'Exemplo',alvo:'Pedrado (Venturia pirina)'};
 const p=await app({tratamentos:[t0],insumos:[{id:'n',nome:'Nitrato',cat:'Adubo de fertirrega'}]}),volta=async()=>{await p.clock.runFor(1000);await recarrega(p);await p.click('[data-retoma]');await p.waitForSelector('#dlg[open]')};
 await abre(p,'tratamentos','t1');await p.fill('[data-k=dose]','1,5');await volta();assert.match(await p.inputValue('[data-k=dose]'),/^1[.,]5$/);await guarda(p);
 let T=await db(p,'tratamentos');assert.equal(T.length,1);assert.equal(T[0].produtos[0].dose,1.5,'guardar sem tocar em mais nada não perde a correção');
 await abre(p,'tratamentos');await p.locator('#frm .chip').filter({hasText:'Vale'}).first().click();await p.fill('[name=totalL]','900');await p.fill('[data-k=nome]','Exemplo');await volta();
 assert.deepEqual(await marcadas(p),['p2']);assert.equal(await p.inputValue('[name=totalL]'),'900');assert.equal(await p.inputValue('[data-k=nome]'),'Exemplo');await guarda(p);assert.equal((await db(p,'tratamentos')).length,2);
 await abre(p,'fertirrega');await p.selectOption('[data-k=pid]','n');await p.fill('[data-k=q]','25');await volta();assert.equal(await p.inputValue('[data-k=q]'),'25');await guarda(p);assert.equal((await db(p,'fertirrega'))[0].adubos[0].q,25);
 // frase de quando havia registo por frase: já não se abre, mas o texto lê-se todo antes de se deitar fora
 await p.evaluate(()=>localStorage.setItem('ar_rasc',JSON.stringify([{k:'frase:novo',mid:'frase',id:'',t:'frase',em:Date.now(),d:'Hoje podei a Encosta'}])));await recarrega(p);assert.match(await p.textContent('.rascC'),/Hoje podei a Encosta/);assert.equal(await p.locator('[data-retoma]').count(),0);await p.click('[data-deita]');assert.equal(await limpa(p),0);
 await p.evaluate(()=>localStorage.setItem('ar_rasc',JSON.stringify([{k:'z',mid:'regas',id:'foi-apagado',t:'Editar rega',em:1,d:[]}])));await recarrega(p);await p.click('[data-deita]');assert.equal(await limpa(p),0);await fim(p)});

test('começar e terminar uma rega em duas parcelas: a conta faz-se sozinha; no meio, aparece a decorrer e por confirmar',async()=>{
 const p=await app();await p.click('#diNovo,#regCentro >> visible=true').catch(()=>p.evaluate(()=>document.querySelector('#regCentro').click()));await p.click('[data-comecar=regas]');await p.waitForSelector('#frm .qall');
 for(const n of['Encosta','Vale'])await p.locator('#frm .chip').filter({hasText:n}).first().click();await guarda(p);
 let R=await db(p,'regas');assert.equal(R.length,2);assert.ok(R.every(x=>x.curso&&x.horas==null&&x.hora==='11:00'));tem(await al(p,'regas',R[0].id),/^conf: Ainda a decorrer/);assert.match(await p.textContent('#cursoCard'),/Rega.*desde as 11:00/s);assert.equal(await p.locator('#diComp').count(),0);
 await p.clock.setFixedTime(new Date(HOJE+'T12:30:00Z'));await p.click('[data-fimc]');await p.waitForFunction(()=>window.__FALSO.db.regas.every(x=>x.horas));R=await db(p,'regas');
 const a=R.find(x=>x.parcela==='p1');assert.deepEqual([a.horas,a.m3,a.mm,a.curso,a.rev,a.faltam],[2.5,50,5,undefined,undefined,undefined]);assert.equal(R.find(x=>x.parcela==='p2').horas,2.5);
 await p.click('#tbtn');await p.fill('[name=fim]',HOJE+'T13:00');await guarda(p);assert.ok((await db(p,'regas')).every(x=>x.horas===2));assert.equal((await db(p,'regas')).length,2);await fim(p)});
test('trabalho esquecido a decorrer pergunta a hora; passa da meia-noite; conta as pessoas',async()=>{
 const p=await app();await p.evaluate(async()=>(await import('./js/curso.js')).openComecar('trabalhos'));await p.selectOption('[name=tipo]','Poda');await p.fill('[name=hora]','10:00');await guarda(p);
 const x=(await db(p,'trabalhos'))[0];assert.equal(x.estado,'Feito');tem(await al(p,'trabalhos',x.id),/Parcela por confirmar/);
 await p.clock.setFixedTime(new Date('2027-05-13T07:00:00Z'));await p.evaluate(async()=>(await import('./js/main.js')).render());await p.click('[data-fimc]');assert.match(await p.textContent('#frm'),/a que horas acabou/);
 await p.fill('[name=fim]',HOJE+'T13:00');await p.fill('[name=pessoas]','3');await guarda(p);const y=(await db(p,'trabalhos'))[0];assert.deepEqual([y.horas,y.pessoas,y.data,y.curso],[9,3,HOJE,undefined]);
 // às 00:30, «começou às 23:00» é de ontem
 await p.clock.setFixedTime(new Date('2027-05-13T23:30:00Z'));await p.evaluate(async()=>(await import('./js/curso.js')).openComecar('regas'));await p.fill('[name=hora]','23:00');await guarda(p);assert.equal((await db(p,'regas'))[0].data,'2027-05-13');await fim(p)});
test('escrever a duração na ficha também termina; repetir uma rega a decorrer não a deixa a contar',async()=>{
 const c={id:'r1',parcela:'p1',data:HOJE,hora:'08:00',horas:null,curso:Date.parse(HOJE+'T07:00:00Z'),lote:'l',rev:1,faltam:['duração']},p=await app({regas:[c]});
 await abre(p,'regas','r1');await p.locator('#frm .tmore summary').click();await p.fill('#frm [name=notas]','n');await guarda(p);assert.ok((await db(p,'regas'))[0].curso,'guardar sem duração não a termina');
 await p.evaluate(async()=>{const{S}=await import('./js/dados.js');(await import('./js/registos.js')).openForm('regas',S.regas.get('r1'),true)});await poe(p,{horas:1});await guarda(p);assert.ok(!(await db(p,'regas')).find(x=>x.id!=='r1').curso);
 await abre(p,'regas','r1');await poe(p,{horas:4});await guarda(p);const r=(await db(p,'regas')).find(x=>x.id==='r1');assert.deepEqual([r.horas,r.curso,r.rev],[4,undefined,undefined]);await fim(p)});

test('resumo do dia: feito, apontado e por completar; planeado e a decorrer não contam como feito',async()=>{
 const p=await app({trabalhos:[{id:'a',tipo:'Poda',parcelas:['p1'],data:HOJE,estado:'Planeado'}],despesas:[{id:'d',tipo:'Combustível',data:'2027-05-10',valor:null}]});const n=()=>p.evaluate(()=>[...document.querySelectorAll('.diResG b')].map(b=>+b.textContent));
 assert.deepEqual(await n(),[0,0,1,0]);assert.match(await p.textContent('#diRes'),/não apontou nada/);await abre(p,'regas');await marca(p,['p1']);await poe(p,{horas:1});await guarda(p);assert.deepEqual(await n(),[1,1,1,0]);
 await p.evaluate(()=>window.dispatchEvent(new CustomEvent('approcha-fila',{detail:{n:2,offline:true}})));assert.equal(await p.textContent('#diFila b'),'2');await fim(p)});
test('apagar dentro da ficha, com «Anular»; numa ficha nova não há «Apagar»',async()=>{
 const p=await app({regas:[{id:'r1',parcela:'p1',data:HOJE,horas:2}],tratamentos:[{id:'t1',data:HOJE,estado:'Realizado',parcelas:['p1'],produtos:[{nome:'Exemplo'}]}],fertirrega:[{id:'f1',data:HOJE,estado:'Realizado',parcelas:['p1'],adubos:[]}]});
 const tem_=m=>p.evaluate(async m=>(await import('./js/dados.js')).all(m).length,m);
 for(const[m,i]of[['regas','r1'],['tratamentos','t1'],['fertirrega','f1']]){await abre(p,m);assert.equal(await p.locator('[data-apaga]').count(),0);await fecha(p);await abre(p,m,i);await p.click('[data-apaga]');await p.waitForTimeout(150);assert.equal((await tem_(m)),0,m);await p.click('#tbtn');await p.waitForTimeout(150);assert.equal((await tem_(m)),1,m)}await fim(p)});
test('números exagerados guardam-se com aviso; os normais não dão aviso',async()=>{
 const p=await app();const ver=(m,x)=>p.evaluate(async([m,x])=>(await import('./js/conformidade.js')).alertas(m,x).filter(a=>a.k==='exagero').map(a=>a.t),[m,{data:HOJE,parcela:'p1',...x}]);
 for(const[m,x]of[['regas',{horas:300}],['regas',{mm:400}],['trabalhos',{horas:900}],['trabalhos',{horas:250,pessoas:1}],['producoes',{kg:9e6}],['producoes',{kg:40000,palotes:4}],['maquinas',{litros:5000}]])assert.equal((await ver(m,x)).length,1,m+JSON.stringify(x));
 for(const[m,x]of[['regas',{horas:12,mm:20}],['trabalhos',{horas:160}],['trabalhos',{horas:320,pessoas:8}],['producoes',{kg:30000,palotes:83}],['maquinas',{litros:200}],['producoes',{kg:400000,tot:1}]])assert.deepEqual(await ver(m,x),[],m+JSON.stringify(x));
 await abre(p,'regas');await marca(p,['p1']);await poe(p,{horas:300});await guarda(p);assert.equal((await db(p,'regas'))[0].horas,300);await fim(p)});
test('doses: unidade por extenso, código curto gravado, total à vista; «Guardar» da fertirrega sempre no ecrã',async()=>{
 const p=await app({insumos:[{id:'n',nome:'Nitrato',cat:'Adubo de fertirrega'}]});await p.setViewportSize({width:390,height:640});
 await abre(p,'tratamentos');await p.locator('#frm .chip').filter({hasText:'Laje'}).first().click();await p.fill('[name=totalL]','1000');await p.fill('[data-k=nome]','Exemplo');await p.fill('[data-k=dose]','1,5');await p.selectOption('[data-k=un]','L/ha');
 assert.match(await p.locator('[data-k=un] option:checked').innerText(),/L por hectare/);assert.match(await p.locator('.arTot').innerText(),/Gasta 3 L/);assert.ok((await p.locator('[data-k=nome]').boundingBox()).width>200);await guarda(p);assert.equal((await db(p,'tratamentos'))[0].produtos[0].un,'L/ha');
 await abre(p,'adubacoes');await marca(p,['p1','p2']);await poe(p,{adubo:'Nitrato',qtd:25,un:'kg/ha'});assert.match(await p.textContent('#aduN'),/Gasta 100 kg no total, em 4 ha/);await guarda(p);assert.equal((await db(p,'adubacoes'))[0].un,'kg/ha');
 await abre(p,'fertirrega');const c=await p.locator('#fs').boundingBox();assert.ok(c.y+c.height<=640,JSON.stringify(c));await p.selectOption('[data-k=pid]','n');await p.fill('[data-k=q]','40');await p.selectOption('[data-k=un]','kg (total)');await guarda(p);assert.equal((await db(p,'fertirrega'))[0].adubos[0].un,'kg (total)');await fim(p)});
test('Hoje: alertas em linguagem simples, um cartão por doença, e os números do modelo só em «Porquê»; as notificações não mudam de texto',async()=>{
 for(const dia of['2026-04-28','2026-05-15','2026-05-20']){const db_=demo(dia);db_.meteo=db_.meteo.filter(x=>x.est==='e1').slice(-60);for(const d of db_.meteo.slice(-4))d.h=d.h.map(x=>({...x,t:16,hr:98,p:.4}));
  const p=await app(db_);await p.clock.setFixedTime(new Date(dia+'T11:00:00Z'));await p.evaluate(async()=>(await import('./js/main.js')).render());await p.waitForTimeout(200);
  const V=await p.evaluate(()=>[...document.querySelectorAll('#main .alr')].map(e=>{const c=e.cloneNode(true);c.querySelectorAll('details').forEach(d=>d.remove());return c.textContent}));
  assert.ok(V.length,dia);for(const t of V)assert.doesNotMatch(t,/EIP|Fire4CAST|BSPcast|Maryblyt|CR\b|undefined/,t);
  const L=await p.evaluate(()=>[...document.querySelectorAll('[data-lbx]')].map(b=>b.dataset.lbx));assert.equal(new Set(L.map(x=>x.split(':')[0])).size,L.length);
  const T=await p.evaluate(async()=>(await import('./js/alertas.js')).treatAlerts().filter(a=>a.tipo==='risco'&&a.tt).map(a=>a.t));for(const t of T)assert.match(t,/: tratar$/);
  if(L.length){await p.click('[data-lbx]');await p.waitForTimeout(150);assert.equal(await p.evaluate(k=>[...document.querySelectorAll('[data-lbx]')].filter(b=>b.dataset.lbx.startsWith(k)).length,L[0].split(':')[0]),0)}
  await fim(p)}});
test('escrever a dose por cima da habitual substitui-a: «2» e depois «1,5» não dá «21,5»; um segundo toque deixa corrigir a meio',async()=>{
 const p=await app({produtos:[{id:'f',nome:'Exemplo',sid:'AV-1',dose:300,un:'mL/hL'}]});await abre(p,'tratamentos');await p.fill('[name=totalL]','800');await p.click('[data-k=nome]');await p.keyboard.type('Exemplo');
 await p.click('[data-k=dose]');await p.waitForTimeout(50);const antes=await p.inputValue('[data-k=dose]');await p.keyboard.type('1,5');assert.match(await p.inputValue('[data-k=dose]'),/^1[.,]5$/,'antes: '+antes);
 await p.click('[data-k=dose]');await p.keyboard.press('End');await p.keyboard.type('5');assert.match(await p.inputValue('[data-k=dose]'),/^1[.,]55$/);await fim(p)});
test('tratamentos: o mais recente primeiro, dez de cada vez; a exportação segue por ordem de data',async()=>{
 const T=Array.from({length:14},(_,i)=>({id:'t'+i,data:`2027-04-${String(i+1).padStart(2,'0')}`,estado:'Realizado',parcelas:['p1'],produtos:[{nome:'P'+i}]})),p=await app({tratamentos:T},'tratamentos');
 assert.equal(await p.locator('.trc').count(),10);assert.match(await p.locator('.trc').first().innerText(),/14\/04\/2027/);await p.click('#trMais');assert.equal(await p.locator('.trc').count(),14);
 const c=await p.evaluate(async()=>(await import('./js/tratamentos.js')).csvTrat());assert.ok(c.indexOf('2027-04-01')<c.indexOf('2027-04-14'));await fim(p)});
});
