// node --test testes/diario-35.mjs — os 35 casos do registo diário pedidos na revisão externa da v12. Dados inventados.
// RAIZ_APP=<outra versão> corre os mesmos casos noutra versão da app, para comparar antes e depois.
import test,{describe}from'node:test';import assert from'node:assert/strict';import{createRequire}from'node:module';import path from'node:path';import fs from'node:fs';
const{chromium}=createRequire(import.meta.url)('playwright'),AQUI=path.resolve(import.meta.dirname,'..'),R=process.env.RAIZ_APP||AQUI,T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const b=await chromium.launch();test.after(()=>b.close());
const par=[{id:'p1',nome:'Encosta',area:1,debito:20},{id:'p2',nome:'Vale',area:3},{id:'p3',nome:'Laje',area:2}],uso=(dose,n='4 / 7')=>[{i:'Pedrado (Venturia pirina)',n,is:'7 / -',dose}];
const sifito=[{id:'s00',p:[{id:'AV-1',nome:'Exemplo',apv:'AV 0001',subst:'x',func:'Fungicida',usos:uso('2 L/ha','4 / 10')},{id:'AV-2',nome:'Duplo',apv:'AV 0002',subst:'y',func:'Fungicida',usos:uso('2 L/ha')},{id:'AV-3',nome:'Duplo',apv:'AV 0003',subst:'z',func:'Fungicida',usos:uso('5 L/ha')}],ed:'2027-01-01'},{id:'_meta',ed:'2027-01-01',atualizado:'2027-01-01',produtos:3,usos:3,blocos:['s00']}];
const HOJE='2027-05-12',png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
async function app(x={},rota='painel'){
 const cx=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block'}),p=await cx.newPage();p.setDefaultTimeout(8000);p.erros=[];p.on('pageerror',e=>p.erros.push(e.message));await p.clock.install({time:new Date(HOJE+'T10:00:00Z')});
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
// escreve a frase como a pessoa, guarda, e devolve tudo o que ficou na base
async function diz(p,f){await p.evaluate(async()=>(await import('./js/frase.js')).openFrase());await p.fill('#fz',f);await guarda(p,'#fzg');const o=[];for(const m of MID)for(const x of await db(p,m))o.push({mid:m,...x});return o}
const al=(p,m,id)=>p.evaluate(async([m,id])=>{const{S}=await import('./js/dados.js');return(await import('./js/conformidade.js')).alertas(m,S[m].get(id)).map(a=>a.n+': '+a.t)},[m,id]);
const tem=(L,re)=>assert.ok(L.some(x=>re.test(x)),JSON.stringify(L)),nao=(L,re)=>assert.ok(!L.some(x=>re.test(x)),JSON.stringify(L));
const tr=(id,data,produtos,y={})=>({id,data,estado:'Realizado',parcelas:['p1'],area:1,calda:800,caldaTotal:800,produtos,...y}),L=(x={})=>({nome:'Exemplo',sid:'AV-1',pid:'f',ini:'Pedrado (Venturia pirina)',dose:2,un:'L/ha',is:7,isTipo:'dias',...x});
const grava=(p,c,x)=>p.evaluate(async([c,x])=>{const{put}=await import('./js/dados.js'),{carimbar}=await import('./js/conformidade.js');await put(c,c==='tratamentos'?carimbar(x):x)},[c,x]);
// a nota guarda o texto tal como foi escrito
const nota=(x,f)=>{assert.equal(x.mid,'ocorrencias');assert.equal(x.tipo,'Nota');assert.ok([x.notas,x.frase].includes(f),JSON.stringify(x))};
const feridas=(p,ds)=>p.evaluate(async ds=>{const m=await import('./js/modelos.js'),c=m.fogoCtx({id:'x'},ds,()=>undefined);return[c.trauma,c.traumaJan]},ds);
const caso=(n,t,f)=>test(`${n} ${t}`,f);

describe('os 35 casos',{concurrency:4},()=>{
caso('01','confirmar um consumo anterior a uma contagem mantém os 8 L contados',async()=>{
 const p=await app({entradas:[{id:'e1',data:'2027-04-01',tipo:'entrada',linhas:[{ref:'produtos:f',q:10,u:'L'}]}],tratamentos:[tr('t1','2027-05-01',[L({porConfirmar:true})],{parcelas:['p1','p2']})]},'stock');
 await p.click('#stCont');await p.fill('input[data-k="produtos:f"]','8');await guarda(p);const q=()=>p.evaluate(async()=>(await import('./js/stock.js')).stockTudo().find(r=>r.k==='produtos:f').q);assert.equal(await q(),8);
 await grava(p,'tratamentos',tr('t1','2027-05-01',[L({parcelas:['p1']})],{parcelas:['p1','p2']}));assert.equal(await q(),8);await fim(p)});
caso('02','entrega sem data de apanha não comprova incumprimento do intervalo',async()=>{
 const p=await app({tratamentos:[tr('t1','2027-05-08',[L()])],producoes:[{id:'a',parcela:'p1',data:HOJE,apanha:'',kg:100},{id:'b',parcela:'p1',data:HOJE,apanha:HOJE,kg:100}]});
 const A=await al(p,'producoes','a');nao(A,/^inc/);tem(A,/^conf: Exemplo: entrega antes/);tem(await al(p,'producoes','b'),/^inc: Exemplo: colheita antes/);await fim(p)});
caso('03','dois produtos com o mesmo nome: a dose a mais só aparece na parcela dela',async()=>{
 const p=await app({tratamentos:[tr('t1','2027-05-08',[L({nome:'Duplo',sid:'AV-3',pid:'',dose:4,parcelas:['p2']}),L({nome:'Duplo',sid:'AV-2',pid:'',dose:4,parcelas:['p1']})],{parcelas:['p1','p2']})]});
 const q=id=>p.evaluate(async id=>(await import('./js/conformidade.js')).alertasParcela(id).map(a=>a.n+': '+a.t),id);tem(await q('p1'),/^inc: Duplo.*superior à máxima/);nao(await q('p2'),/superior à máxima/);
 await grava(p,'tratamentos',{...(await db(p,'tratamentos'))[0]});tem(await q('p1'),/superior à máxima/);nao(await q('p2'),/superior à máxima/);await fim(p)});
caso('04','um tratamento metido com data anterior atualiza o intervalo do seguinte',async()=>{
 const p=await app();await grava(p,'tratamentos',tr('b','2027-05-10',[L()]));nao(await al(p,'tratamentos','b'),/depois da aplicação anterior/);
 await grava(p,'tratamentos',tr('a','2027-05-05',[L()]));tem(await al(p,'tratamentos','b'),/^inc: Exemplo: 5 dias depois da aplicação anterior/);nao(await al(p,'tratamentos','a'),/aplicação anterior/);await fim(p)});
caso('05','«Comecei a rega às 8h30»: fica o início, e a duração em aberto',async()=>{
 const p=await app(),[x,...m]=await diz(p,'Comecei a rega na Encosta às 8h30');assert.equal(m.length,0);assert.deepEqual([x.mid,x.parcela,x.horas??null,x.hora,x.m3??null],['regas','p1',null,'08:30',null]);tem(x.faltam||[],/dura/);await fim(p)});
caso('06','a rega por frase faz a mesma conta da ficha: 1,5 h a 20 m³/h são 30 m³ e 3 mm',async()=>{
 const p=await app();await abre(p,'regas');await marca(p,['p1']);await poe(p,{horas:1.5});await guarda(p);const[f]=await db(p,'regas');assert.deepEqual([f.m3,f.mm],[30,3]);
 const x=(await diz(p,'Reguei a Encosta 1,5 horas')).find(y=>y.frase);assert.deepEqual([x.horas,x.m3,x.mm],[1.5,30,3]);await fim(p)});
caso('07','«12 palotes na Encosta e 8 no Vale»: cada um com os seus',async()=>{
 const p=await app(),l=await diz(p,'Colhi 12 palotes na Encosta e 8 no Vale');assert.deepEqual(l.map(x=>[x.mid,x.parcela,x.palotes]).sort(),[['producoes','p1',12],['producoes','p2',8]]);await fim(p)});
caso('08','«Não vi psila na Encosta» é uma observação negativa',async()=>{
 const p=await app(),[x,...m]=await diz(p,'Não vi psila na Encosta');assert.equal(m.length,0);assert.deepEqual([x.mid,x.parcela,x.alvo,x.sintomas],['registos','p1','Psila (Cacopsylla pyri)','Não vi sintomas']);await fim(p)});
caso('09','uma nova entrega não herda a data da apanha nem o preço',async()=>{
 const p=await app();await abre(p,'producoes');await marca(p,['p1']);await poe(p,{kg:500,apanha:'2027-05-10',preco:.7});await guarda(p);
 await abre(p,'producoes');assert.deepEqual([await p.inputValue('[name=apanha]'),await p.inputValue('[name=preco]')],['','']);await marca(p,['p2']);await poe(p,{kg:300});await guarda(p);
 const x=(await db(p,'producoes')).find(y=>y.parcela==='p2');assert.deepEqual([x.apanha||'',x.preco??null],['',null]);await fim(p)});
caso('10','o nome da parcela seguido de uma vírgula',async()=>{
 const p=await app(),[x,...m]=await diz(p,'Na Encosta, reguei 2 horas');assert.equal(m.length,0);assert.deepEqual([x.mid,x.parcela,x.horas],['regas','p1',2]);await fim(p)});
caso('11','uma despesa sem valor aparece em «Falta completar»',async()=>{
 const p=await app();await abre(p,'despesas');await poe(p,{fornecedor:'Oficina'});await p.check('#frm input[name=tipo][value="Peças e reparações"]');await guarda(p);assert.equal((await db(p,'despesas'))[0].valor,null);assert.match(await p.textContent('#diaCard'),/Falta completar[\s\S]*falta valor/);await fim(p)});
caso('12','«Repetir para hoje» não sugere o que ainda está planeado',async()=>{
 const p=await app({trabalhos:[{id:'a',data:'2027-05-20',tipo:'Enxertia',estado:'Planeado',parcelas:['p1'],parcela:'p1'},{id:'b',data:'2027-05-10',tipo:'Poda',estado:'Feito',parcelas:['p1'],parcela:'p1'}]});
 await p.evaluate(async()=>(await import('./js/registos.js')).openQuick({tratar:''}));const t=await p.textContent('.qrep');assert.match(t,/Poda/);assert.doesNotMatch(t,/Enxertia/);await fim(p)});
caso('13','duas horas feitas e seis planeadas: contam duas, com o custo delas',async()=>{
 const t=(id,estado,horas,custo)=>({id,data:estado==='Feito'?'2027-05-10':'2027-05-20',tipo:'Poda',estado,horas,custo,parcelas:['p1'],parcela:'p1'}),p=await app({trabalhos:[t('a','Feito',2,20),t('b','Planeado',6,60)]},'trabalhos');
 const r=await p.evaluate(async()=>{const m=await import('./js/registos.js'),{MOD}=await import('./js/util.js'),{all}=await import('./js/dados.js');return[m.summaryOf(MOD.trabalhos,all('trabalhos')).slice(0,2).map(x=>x[1]),(await import('./js/custos.js')).custosAno('2027').tot.trab]});assert.deepEqual(r,[['2 h','20 €'],20]);await fim(p)});
caso('14','«3 pessoas, 6 horas no total» são seis horas',async()=>{
 const p=await app(),[x]=await diz(p,'Podámos a Encosta, 3 pessoas, 6 horas no total');assert.deepEqual([x.mid,x.pessoas,x.horas,x.faltam],['trabalhos',3,6,undefined]);await fim(p)});
caso('15','12 palotes sem peso: os quilos ficam por confirmar, não zero',async()=>{
 const p=await app(),[x]=await diz(p,'Colhi 12 palotes na Encosta');assert.equal(x.palotes,12);assert.ok(x.kg===undefined||x.kg===null);tem(await al(p,'producoes',x.id),/^conf: Quilos por confirmar/);await fim(p)});
caso('16','«Não caiu granizo» não cria granizo nem feridas',async()=>{
 const f='Não caiu granizo na Encosta',p=await app(),[x,...m]=await diz(p,f);assert.equal(m.length,0);nota(x,f);assert.deepEqual(await feridas(p,[HOJE,'2027-05-13']),[{[HOJE]:false,'2027-05-13':false},{[HOJE]:false,'2027-05-13':false}]);await fim(p)});
caso('17','«Caiu granizo na Encosta»: fica a parcela e conta para a vigilância',async()=>{
 const p=await app(),[x]=await diz(p,'Caiu granizo na Encosta');assert.deepEqual([x.mid,x.tipo,x.parcelas],['ocorrencias','Granizo',['p1']]);const[t,j]=await feridas(p,[HOJE,'2027-05-13']);assert.deepEqual([t[HOJE],j['2027-05-13']],[true,true]);await fim(p)});
caso('18','as feridas do dia seguinte não dependem do início do período',async()=>{
 const p=await app({ocorrencias:[{id:'g',data:'2027-05-10',tipo:'Granizo',parcelas:['p1'],parcela:'p1'}]}),v=[];for(const ds of[['2027-05-11'],['2027-05-10','2027-05-11'],['2027-05-08','2027-05-09','2027-05-10','2027-05-11']])v.push((await feridas(p,ds))[1]['2027-05-11']);assert.deepEqual(v,[true,true,true]);await fim(p)});
caso('19','«Não tratei a Encosta com Exemplo» nunca é um tratamento',async()=>{
 const f='Não tratei a Encosta com Exemplo',p=await app(),[x,...m]=await diz(p,f);assert.equal(m.length,0);nota(x,f);await fim(p)});
caso('20','«das 8h30 às 10h00» são 1,5 horas',async()=>{
 const p=await app(),[x]=await diz(p,'Reguei a Encosta das 8h30 às 10h00');assert.deepEqual([x.mid,x.parcela,x.horas],['regas','p1',1.5]);await fim(p)});
caso('21','«abri às 8h30 e fechei às 10h» são 1,5 horas',async()=>{
 const p=await app(),[x,...m]=await diz(p,'Abri a rega às 8h30 e fechei às 10h na Encosta');assert.equal(m.length,0);assert.deepEqual([x.mid,x.parcela,x.horas,x.faltam],['regas','p1',1.5,undefined]);await fim(p)});
for(const[n,f]of[['22','Reguei duas horas em todas menos Vale'],['34','Reguei duas horas em todas menos no Vale']])caso(n,`«${f}» exclui o Vale`,async()=>{
 const p=await app(),l=await diz(p,f);assert.deepEqual(l.map(x=>[x.mid,x.parcela,x.horas]).sort(),[['regas','p1',2],['regas','p3',2]]);await fim(p)});
caso('23','12 palotes numa parcela, e depois outra com 8: ficam os dois',async()=>{
 const p=await app();await abre(p,'producoes');await marca(p,['p1']);await poe(p,{palotes:12});await marca(p,['p1','p2']);assert.equal(await p.inputValue('[name=_pal_p1]'),'12');await poe(p,{_pal_p2:8});await guarda(p);
 assert.deepEqual((await db(p,'producoes')).map(x=>[x.parcela,x.palotes]).sort(),[['p1',12],['p2',8]]);await fim(p)});
caso('24','de duas parcelas para uma: ficam os 300 kg da que resta',async()=>{
 const p=await app();await abre(p,'producoes');await marca(p,['p1','p2']);await poe(p,{_kg_p1:500,_kg_p2:300});await marca(p,['p2']);assert.equal(await p.inputValue('#f_kg'),'300');await guarda(p);assert.deepEqual((await db(p,'producoes')).map(x=>[x.parcela,x.kg]),[['p2',300]]);await fim(p)});
caso('25','abastecer por frase atualiza o contador e conta só os 60 €',async()=>{
 const p=await app(),[x,...m]=await diz(p,'Abasteci o trator com 40 litros por 60 euros, contador 120');assert.equal(m.length,0);assert.deepEqual([x.mid,x.maquina,x.litros,x.custo,x.horas],['maquinas','Trator Azul',40,60,120]);
 assert.equal((await db(p,'equipamentos'))[0].horas,120);assert.equal(await p.evaluate(async()=>(await import('./js/custos.js')).custosAno('2027').total),60);await fim(p)});
caso('26','contador 100, 90, 120: pede revisão em vez de dar litros por hora',async()=>{
 const a=(id,data,horas)=>({id,data,tipo:'Abastecimento',maquina:'Trator Azul',horas,litros:50}),p=await app({maquinas:[a('a','2027-05-01',100),a('b','2027-05-05',90),a('c','2027-05-09',120)]},'maquinas');
 assert.equal(await p.evaluate(async()=>(await import('./js/custos.js')).consumo((await import('./js/dados.js')).all('maquinas'))),null);assert.match(await p.textContent('#main'),/rever o contador/i);await fim(p)});
caso('27','fechar uma frase por guardar deixa continuar sem perder o texto',async()=>{
 const p=await app(),f='Reguei a Encosta 2 horas';await p.evaluate(async()=>(await import('./js/frase.js')).openFrase());await p.fill('#fz',f);await p.click('#fx');await p.click('[data-fica]',{timeout:2000});assert.equal(await p.inputValue('#fz'),f);
 await p.press('#fz','Escape');await p.click('[data-fica]',{timeout:2000});assert.equal(await p.inputValue('#fz'),f);await guarda(p,'#fzg');assert.equal((await db(p,'regas')).length,1);await fim(p)});
caso('28','«não vi bichado na armadilha» não é uma montagem',async()=>{
 const p=await app(),[x,...m]=await diz(p,'Hoje não vi bichado na armadilha do Vale');assert.equal(m.length,0);assert.deepEqual([x.mid,x.parcela,x.alvo,x.armadilha],['registos','p2','Bichado (Cydia pomonella)',0]);await fim(p)});
caso('29','«vi uma previsão de granizo» não é granizo observado',async()=>{
 const f='Vi uma previsão de granizo na Encosta',p=await app(),[x,...m]=await diz(p,f);assert.equal(m.length,0);nota(x,f);assert.ok(x.rev&&x.faltam.length,'por confirmar');assert.equal((await feridas(p,[HOJE]))[0][HOJE],false);await fim(p)});
caso('30','«3 pessoas podaram 2 horas cada» são seis horas',async()=>{
 const p=await app(),[x]=await diz(p,'3 pessoas podaram 2 horas cada na Encosta');assert.deepEqual([x.mid,x.pessoas,x.horas],['trabalhos',3,6]);await fim(p)});
for(const[n,foto]of[['31',false],['32',true]])caso(n,`observação em duas parcelas ${foto?'com':'sem'} fotografia: ficam as duas, independentes`,async()=>{
 const p=await app();await abre(p,'registos');await marca(p,['p1','p2']);await poe(p,{notas:'folhas'});if(foto){await p.setInputFiles('#fotoF',{name:'f.png',mimeType:'image/png',buffer:png});await p.waitForSelector('#fotoL img')}await guarda(p);
 let l=await db(p,'registos');assert.deepEqual(l.map(x=>x.parcela).sort(),['p1','p2']);assert.notEqual(l[0].id,l[1].id);const fotos=i=>db(p,'foto:'+i);for(const x of l)assert.equal((await fotos(x.id)).length,foto?1:0);
 const[a,c]=['p1','p2'].map(i=>l.find(x=>x.parcela===i));await abre(p,'registos',a.id);await poe(p,{notas:'mudada'});if(foto){await p.waitForSelector('#fotoL img');await p.click('[data-tira]')}await guarda(p);
 l=await db(p,'registos');assert.deepEqual([l.length,l.find(x=>x.id===a.id).notas,l.find(x=>x.id===c.id).notas],[2,'mudada','folhas']);assert.equal(l.find(x=>x.id===c.id).fotos?.length||0,foto?1:0);assert.equal((await fotos(c.id)).length,foto?1:0);
 await p.evaluate(async id=>(await import('./js/dados.js')).del('registos',id),a.id);assert.equal(await p.evaluate(async id=>(await import('./js/dados.js')).S.registos.has(id),c.id),true);await fim(p)});
caso('33','duas parcelas escolhidas logo de início, 12 e 8 palotes',async()=>{
 const p=await app();await abre(p,'producoes');await marca(p,['p1','p2']);await poe(p,{_pal_p1:12,_pal_p2:8});await guarda(p);assert.deepEqual((await db(p,'producoes')).map(x=>[x.parcela,x.palotes]).sort(),[['p1',12],['p2',8]]);await fim(p)});
caso('35','o que não se reconhece fica no Caderno, com o texto original',async()=>{
 const f='O vizinho avisou que vai abrir o furo na Laje',p=await app(),[x,...m]=await diz(p,f);assert.equal(m.length,0);nota(x,f);await p.evaluate(()=>{location.hash='caderno'});await p.waitForFunction(f=>document.querySelector('#diLista')?.textContent.includes(f),f);await fim(p)});
});

describe('à volta dos 35',{concurrency:4},()=>{
test('frases parecidas: o que se nega, prevê ou duvida nunca passa por feito',async()=>{
 const p=await app(),q=f=>p.evaluate(async f=>{const m=await import('./js/frase.js');return [...m.lerFrase(f),...m.notasDe(f)].map(r=>({mid:r.mid,falta:r.falta,frase:r.frase,...r.campos}))},f);
 // só nota; `d`: por confirmar
 for(const[f,d]of[['Não reguei a Encosta',0],['Ainda não podei o Vale',0],['Esqueci-me de regar a Encosta',0],['Não montei as armadilhas na Laje',0],['Nunca tratei o Vale',0],['Acho que caiu granizo na Encosta',1],['Amanhã vai cair granizo na Encosta',1],['Talvez tenha regado a Encosta',1],['Reguei a Encosta?',1],['Ia regar a Encosta mas choveu',1],['Se chover não rego a Encosta',1],['Há risco de geada na Laje',1],['Vi manchas que parecem pedrado na Encosta',1]]){
  const l=await q(f);assert.equal(l.length,1,f);nota(l[0],f);assert.equal(l[0].falta.length>0,!!d,f)}
 // o que se fez fica feito, e o resto da frase não se perde
 let l=await q('Podei a Encosta mas não a Laje');assert.deepEqual([l.length,l[0].mid,l[0].parcelas,l[1].tipo,l[1].parcelas],[2,'trabalhos',['p1'],'Nota',['p3']]);assert.ok(l.every(x=>x.frase==='Podei a Encosta mas não a Laje'));
 l=await q('Reguei a Encosta, acho que 3 horas');assert.deepEqual([l[0].mid,l[0].horas??null,l[1].notas],['regas',null,'acho que 3 horas']);
 l=await q('Não vi nada no Vale, mas vi pedrado na Laje');assert.deepEqual(l.map(x=>[x.parcela,x.sintomas]),[['p2','Não vi sintomas'],['p3','Vi sintomas']]);
 l=await q('Tratei a Encosta com Exemplo por causa da previsão de chuva, 800 litros');assert.deepEqual([l.length,l[0].mid,l[0].estado],[1,'tratamentos','Realizado']);
 [l]=await q('O Rui vai podar a Laje');assert.deepEqual([l.estado,l.falta],['Planeado',['data']]);[l]=await q('Paguei o seguro de granizo, 300 euros');assert.equal(l.mid,'despesas');
 [l]=await q('Reguei 3 ou 4 horas na Encosta');assert.equal(l.horas??null,null);[l]=await q('Às 8 horas reguei a Encosta 2 horas');assert.deepEqual([l.hora,l.horas],['08:00',2]);
 [l]=await q('Liguei a rega às 20h e desliguei às 6h na Encosta');assert.equal(l.horas,10);[l]=await q('Abasteci o trator com 40 litros a 1,5 euros o litro');assert.equal(l.custo,60);
 [l]=await q('Está limpo de psila na Laje');assert.deepEqual([l.mid,l.sintomas],['registos','Não vi sintomas']);await fim(p)});
test('colheita: juntar, tirar, trocar e «Todas» nunca apagam o que se escreveu',async()=>{
 const p=await app(),v=n=>p.inputValue(`[name="${n}"]`);await abre(p,'producoes');await marca(p,['p1']);await poe(p,{palotes:12,kg:3600});
 await marca(p,['p1','p2']);await poe(p,{_pal_p2:8});await marca(p,['p1']);assert.deepEqual([await v('palotes'),await v('kg')],['12','3600']);await marca(p,['p1','p2']);assert.deepEqual([await v('_pal_p1'),await v('_pal_p2')],['12','8']);
 await p.click('.qall');await p.waitForTimeout(50);assert.deepEqual([await v('_pal_p1'),await v('_pal_p2'),await v('_pal_p3')],['12','8','']);await p.click('.qall');await p.waitForTimeout(50);assert.equal(await v('palotes'),'20');await marca(p,['p2']);assert.equal(await v('palotes'),'8');
 // trocar de parcela leva o valor; não o deixa na outra
 await p.evaluate(()=>document.querySelector('#dlg').close());await abre(p,'producoes');await marca(p,['p1']);await poe(p,{palotes:5});await marca(p,[]);await marca(p,['p2']);assert.equal(await v('palotes'),'5');await marca(p,['p1','p2']);assert.deepEqual([await v('_pal_p1'),await v('_pal_p2')],['','5']);
 // escrito antes de escolher as parcelas: avisa, e se não se repartir fica nas notas
 await p.evaluate(()=>document.querySelector('#dlg').close());await abre(p,'producoes');await marca(p,[]);await poe(p,{palotes:20});await p.click('.qall');await p.waitForTimeout(50);assert.match(await p.textContent('#colL'),/escreveu 20 palotes/);await guarda(p);
 const l=await db(p,'producoes');assert.equal(l.length,3);assert.ok(l.every(x=>x.palotes===null&&/20 palotes no total, por repartir/.test(x.notas)));await fim(p)});
test('sem rede: as duas observações e as fotografias ficam no aparelho e seguem quando há rede',async()=>{
 const p=await app();await p.evaluate(()=>{window.__FALSO.offline=true});await abre(p,'registos');await marca(p,['p1','p2']);await poe(p,{notas:'x'});await p.setInputFiles('#fotoF',{name:'f.png',mimeType:'image/png',buffer:png});await p.waitForSelector('#fotoL img');await p.click('#fs');await p.waitForFunction(()=>!document.querySelector('#dlg').open);
 await p.waitForFunction(async()=>(await import('./js/dados.js')).all('registos').length===2);assert.equal((await db(p,'registos')).length,0);await p.evaluate(()=>{window.__FALSO.offline=false;window.dispatchEvent(new Event('online'))});await p.clock.runFor(60000);
 await p.waitForFunction(()=>{const d=window.__FALSO.db;return(d.registos||[]).length===2&&d.registos.every(x=>(d['foto:'+x.id]||[]).length===1)});await fim(p)});
test('corrigir e guardar logo a seguir não é um toque repetido',async()=>{
 const p=await app();await abre(p,'registos');await p.evaluate(()=>{window.__env=0;document.querySelector('#frm').onsubmit=e=>{e.preventDefault();window.__env++}});
 await p.click('#fs');await p.click('#fs');assert.equal(await p.evaluate(()=>window.__env),1);
 await p.fill('#frm [name=nivel]','5');await p.click('#fs');assert.equal(await p.evaluate(()=>window.__env),2);await p.context().close()});
test('se guardar falhar a meio, a ficha fica aberta com tudo e pode tentar-se outra vez',async()=>{
 const p=await app();await abre(p,'registos');await poe(p,{notas:'folhas enroladas'});
 await p.evaluate(()=>{const d=document.querySelector('#dlg'),f=d.close.bind(d);let n=0;d.close=()=>{if(!n++)throw Error('falha inventada');f()}});
 await p.click('#fs');await p.waitForTimeout(200);assert.equal((await db(p,'registos')).length,0);assert.equal(await p.evaluate(()=>document.querySelector('#frm [name=notas]').value),'folhas enroladas');
 await p.clock.runFor(2000);await p.click('#fs');await p.waitForTimeout(300);assert.equal((await db(p,'registos')).length,1);await p.context().close()});
test('dois toques em «Guardar» guardam uma vez; números e datas trocados guardam-se com aviso',async()=>{
 const p=await app();for(const[m,foto]of[['registos',1],['ocorrencias',1],['regas',0],['despesas',0],['tratamentos',0],['fertirrega',0]]){await abre(p,m);if(foto){await p.setInputFiles('#fotoF',{name:'f.png',mimeType:'image/png',buffer:png});await p.waitForSelector('#fotoL img')}
  await p.evaluate(()=>{const b=document.querySelector('#fs');b.click();b.click()});await p.waitForTimeout(300);assert.equal((await db(p,m)).length,1,m);await p.clock.runFor(2000)}
 const ver=async(m,o,re)=>{const a=(await db(p,m)).map(x=>x.id);await abre(p,m);await poe(p,o);await guarda(p);await p.clock.runFor(2000);tem(await al(p,m,(await db(p,m)).find(x=>!a.includes(x.id)).id),re)};
 await ver('regas',{horas:2,data:'2062-05-12'},/^conf: Data no futuro/);await ver('regas',{horas:-3},/^conf: Horas abaixo de zero/);await ver('registos',{nivel:400},/acima de 100/);await ver('adubacoes',{adubo:'Ureia',qtd:25},/^conf: Unidade da quantidade/);await fim(p)});
test('corrigir o contador de uma máquina corrige a ficha; fertirrega sem adubo e tratamento sem produto guardam-se com alerta',async()=>{
 const p=await app();await abre(p,'maquinas');await poe(p,{maquina:'Trator Azul',horas:1200});await guarda(p);assert.equal((await db(p,'equipamentos'))[0].horas,1200);
 await abre(p,'maquinas',(await db(p,'maquinas'))[0].id);await poe(p,{horas:120});await guarda(p);assert.equal((await db(p,'equipamentos'))[0].horas,120);
 await abre(p,'fertirrega');await guarda(p);const[x]=await db(p,'fertirrega');tem(await al(p,'fertirrega',x.id),/^conf: Adubo por confirmar/);
 await abre(p,'tratamentos');await guarda(p);const[t]=await db(p,'tratamentos');assert.deepEqual(t.produtos,[]);tem(await al(p,'tratamentos',t.id),/^conf: Nenhum produto indicado/);await fim(p)});
});
