// node --test testes/registo-app.mjs — o registo do dia a dia: frases, um registo para várias parcelas, «Já fiz», rega pelo débito,
// custos, fotografias e o Excel no modelo da DGAV. Dados inventados.
import test from 'node:test';import assert from 'node:assert/strict';import{createRequire}from'node:module';import path from'node:path';import fs from'node:fs';import{execFileSync}from'node:child_process';import os from'node:os';
const{chromium}=createRequire(import.meta.url)('playwright'),R=path.resolve(import.meta.dirname,'..'),T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const b=await chromium.launch();test.after(()=>b.close());
const par=[{id:'p1',nome:'Encosta',area:1,numParcelario:'1234567890'},{id:'p2',nome:'Ribeira',area:3}],cat=[{id:'AV-1',nome:'Fungal A',apv:'AV 0001',subst:'x',func:'Fungicida',usos:[{i:'Pedrado',n:'4 / 7',is:'7 / -',dose:'2 L/ha'}]}];
const sifito=[{id:'s00',p:cat,ed:'2027-01-01'},{id:'_meta',ed:'2027-01-01',atualizado:'2027-01-01',produtos:1,usos:1,blocos:['s00']}];
const produtos=[{id:'a',nome:'Fungal A',sid:'AV-1',preco:10},{id:'b',nome:'Fungal B'},{id:'c',nome:'Fungal C'},{id:'s',nome:'Score',preco:20}];
async function app(x={},rota='painel',dia='2027-05-12'){
 const cx=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block',acceptDownloads:true}),p=await cx.newPage();p.setDefaultTimeout(8000);p.erros=[];p.on('pageerror',e=>p.erros.push(e.message));await p.clock.install({time:new Date(dia+'T10:00:00Z')});
 await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(R,'testes/supabase_falso.js'),contentType:T['.js']}:{status:200,body:'',contentType:'text/plain'});
  const f=path.join(R,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(f)?q.fulfill({path:f,contentType:T[path.extname(f)]||'application/octet-stream'}):q.fulfill({status:404,body:''})});
 await p.addInitScript(db=>{window.__FALSO={sessao:true,db}},{config:[{id:'geral',nome:'Exploração E',operador:'Aplicador',habil:'H-1'}],parcelas:par,produtos,sifito,...x});
 await p.goto('http://approcha.local/index.html#'+rota);await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));
 await p.evaluate(async()=>{const m=await import('./js/tratamentos.js');m.loadCat();for(let i=0;!m.CAT&&i<200;i++)await new Promise(r=>setTimeout(r,25))});return p}
const db=(p,c)=>p.evaluate(c=>window.__FALSO.db[c]||[],c),fim=async p=>{assert.deepEqual(p.erros,[]);await p.context().close()};
const le=(p,f)=>p.evaluate(async f=>(await import('./js/frase.js')).lerFrase(f).map(r=>({mid:r.mid,falta:r.falta,...r.campos})),f);
const abre=(p,mid,id)=>p.evaluate(async([m,i])=>{const{openForm}=await import('./js/registos.js'),{S}=await import('./js/dados.js');openForm(m,i?S[m].get(i):{})},[mid,id]);
const poe=(p,o)=>p.evaluate(o=>{const F=document.querySelector('#frm');for(const[k,v]of Object.entries(o)){const e=F.querySelector(`[name="${k}"]`);if(!e)throw Error('sem campo '+k);if(e.type==='radio'){const r=[...F.querySelectorAll(`[name="${k}"]`)].find(x=>x.value===String(v));if(!r)throw Error('sem opção '+v);r.click();continue}e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}},o);
const marca=(p,ids)=>p.evaluate(ids=>document.querySelectorAll('#frm input[name=parcela]').forEach(c=>{c.checked=ids.includes(c.value);c.dispatchEvent(new Event('change',{bubbles:true}))}),ids);
const guarda=async p=>{await p.evaluate(()=>{window.__FALSO.escritas=0});await p.click('#fs');await p.waitForFunction(()=>window.__FALSO.escritas>0&&!document.querySelector('#dlg').open,null,{timeout:4000});await p.waitForTimeout(150)};
const alertas=(p,m,id)=>p.evaluate(async([m,id])=>{const{S}=await import('./js/dados.js');return(await import('./js/conformidade.js')).alertas(m,S[m].get(id)).map(a=>a.n+': '+a.t)},[m,id]);

test('frases: o que se disse é o que fica',async()=>{
 const p=await app();let L=await le(p,'Colhi 20 000 kg em todas');assert.deepEqual(L.map(x=>[x.parcela,x.kg,x.kgTot]),[['p1',5000,20000],['p2',15000,20000]]);
 L=await le(p,'Colhi 2000 kg em cada parcela em todas');assert.deepEqual(L.map(x=>x.kg),[2000,2000]);
 [L]=await le(p,'Podei 8 horas em todas');assert.deepEqual([L.mid,L.horas,L.parcelas],['trabalhos',8,['p1','p2']]);
 [L]=await le(p,'Amanhã vou podar a Encosta');assert.deepEqual([L.tipo,L.estado,L.data],['Poda','Planeado','2027-05-13']);
 L=await le(p,'Colhi 20000 kg em todas. Amanhã vou podar em todas');assert.deepEqual(L.map(x=>[x.mid,x.data,x.estado]),[['producoes','2027-05-12',undefined],['producoes','2027-05-12',undefined],['trabalhos','2027-05-13','Planeado']]);
 L=await le(p,'Amanhã vou podar a Encosta. Colhi 200 kg na Ribeira');assert.deepEqual(L.map(x=>[x.mid,x.data]),[['trabalhos','2027-05-13'],['producoes','2027-05-12']]);
 [L]=await le(p,'Amanhã vou regar a Encosta');assert.deepEqual([L.mid,L.estado],['trabalhos','Planeado']);
 for(const[f,h]of[['Reguei 3 horas e meia na Encosta',3.5],['Reguei 3h30 na Encosta',3.5],['Podei das 8 às 11 na Encosta',3],['Podei das 9 às 1 na Encosta',4],['Reguei 45 minutos na Encosta',.75],['Reguei meia hora na Encosta',.5]])assert.equal((await le(p,f))[0]?.horas,h,f);
 [L]=await le(p,'Ontem tratei a Encosta e a Ribeira com Score 200 ml por hectare contra o pedrado, gastei 3000 litros');
 assert.deepEqual([L.data,L.produtos.map(x=>[x.nome,x.dose,x.un]),L.caldaTotal,L.calda,L.falta],['2027-05-11',[['Score',200,'mL/ha']],3000,750,[]]);
 [L]=await le(p,'Tratei a Encosta com Fungal A');assert.deepEqual(L.produtos.map(x=>x.nome),['Fungal A']);
 [L]=await le(p,'Tratei a Encosta com Fungal');assert.equal(L.produtos.length,1);assert.ok(L.falta.some(f=>/Fungal A, Fungal B/.test(f)),JSON.stringify(L.falta));
 [L]=await le(p,'Vi 3 bichados na armadilha da Encosta');assert.deepEqual([L.mid,L.armadilha,L.alvo],['registos',3,'Bichado (Cydia pomonella)']);
 [L]=await le(p,'Montei 3 armadilhas na Encosta');assert.deepEqual([L.mid,L.tipo],['trabalhos','Montagem de armadilhas']);
 [L]=await le(p,'Entreguei 3500 kg da Encosta');assert.deepEqual([L.mid,L.kg,L.apanha],['producoes',3500,'']);
 [L]=await le(p,'Colhi 12 palotes na Encosta');assert.deepEqual([L.palotes,L.kg??null,L.falta],[12,null,['quilos']]);
 [L]=await le(p,'Pus 50 kg de nitrato de cálcio na Encosta');assert.deepEqual([L.mid,L.adubo,L.qtd],['adubacoes','Nitrato de cálcio',50]);
 [L]=await le(p,'Paguei 80 euros de gasóleo');assert.deepEqual([L.mid,L.tipo,L.valor,L.falta],['despesas','Combustível',80,[]]);
 [L]=await le(p,'O Rui podou 4 horas na Encosta');assert.deepEqual([L.quem,L.horas],['Rui',4]);
 await fim(p)});

test('frases: cada quantidade com a sua parcela, exclusões, máquinas e ocorrências',async()=>{
 const p=await app({equipamentos:[{id:'m',nome:'Trator Azul',tipo:'Trator'}]}),k=async(f,c)=>(await le(p,f)).map(x=>[x.parcela,...c.map(y=>x[y]??null)]);
 assert.deepEqual(await k('Colhi 3000 kg na Encosta e 2000 kg na Ribeira',['kg','kgTot']),[['p1',3000,null],['p2',2000,null]]);
 assert.deepEqual(await k('Colhi 30 palotes na Encosta e 20 na Ribeira',['palotes']),[['p1',30],['p2',20]]);
 assert.deepEqual(await k('Reguei 3 horas na Encosta e 2 na Ribeira',['horas']),[['p1',3],['p2',2]]);
 assert.deepEqual(await k('Ontem reguei a Encosta 3 horas e a Ribeira 2 horas',['horas','data']),[['p1',3,'2027-05-11'],['p2',2,'2027-05-11']]);
 assert.deepEqual(await k('Colhi 12 palotes, 3600 kg na Encosta e 10 palotes, 3000 kg na Ribeira',['palotes','kg']),[['p1',12,3600],['p2',10,3000]]);
 assert.deepEqual(await k('Colhi 30 palotes na Encosta e na Ribeira',['palotes']),[['p1',7.5],['p2',22.5]]);
 let[L]=await le(p,'Colhi 2000 kg de manhã e 1000 kg à tarde na Encosta');assert.equal(L.kg??null,null);assert.ok(L.falta.some(x=>/mais do que uma/.test(x)));
 [L]=await le(p,'Ontem entreguei 3600 kg da Encosta, recibo 1234');assert.deepEqual([L.kg,L.rec,L.falta],[3600,'1234',[]]);
 [L]=await le(p,'Mondei a Ribeira com a Ana 5 horas');assert.deepEqual([L.quem,L.horas],['Ana',5]);
 [L]=await le(p,'Cortei ramos com fogo bacteriano na Ribeira');assert.deepEqual([L.mid,L.tipo],['trabalhos','Poda']);
 [L]=await le(p,'Ontem cortei a erva em todas menos na Ribeira');assert.deepEqual(L.parcelas,['p1']);
 [L]=await le(p,'Podei menos de 3 horas na Ribeira');assert.deepEqual([L.parcelas,L.horas],[['p2'],3]);
 assert.deepEqual(await k('Reguei tudo 2 horas',['horas']),[['p1',2],['p2',2]]);
 [L]=await le(p,'Vi pedrado na Encosta, 5 por cento');assert.deepEqual([L.parcela,L.nivel,L.sintomas],['p1',5,'Vi sintomas']);
 [L]=await le(p,'Não vi nada na Ribeira');assert.equal(L.sintomas,'Não vi sintomas');
 [L]=await le(p,'Mudei o óleo ao trator, 120 euros');assert.deepEqual([L.mid,L.tipo,L.maquina,L.custo],['maquinas','Revisão','Trator Azul',120]);
 [L]=await le(p,'Limpei o pulverizador');assert.deepEqual([L.mid,L.falta],['maquinas',['máquina']]);
 [L]=await le(p,'Gastei 60 litros de gasóleo no trator');assert.deepEqual([L.mid,L.tipo,L.litros],['maquinas','Abastecimento',60]);
 [L]=await le(p,'Cortei a erva com o destroçador na Encosta');assert.equal(L.mid,'trabalhos');
 [L]=await le(p,'Tirei as armadilhas da Encosta');assert.equal(L.tipo,'Recolha de armadilhas');
 [L]=await le(p,'Andámos 5 a podar todo o dia na Encosta');assert.deepEqual([L.pessoas,L.falta],[5,['horas']]);
 [L]=await le(p,'Três pessoas a mondar 6 horas cada na Ribeira');assert.deepEqual([L.horas,L.pessoas,L.falta],[18,3,[]]);
 [L]=await le(p,'Abri a rega às 8 e fechei às 11 na Ribeira');assert.equal(L.horas,3);
 [L]=await le(p,'Fiz fertirrega na Encosta com 25 kg por hectare de nitrato de potássio');assert.deepEqual([L.adubos[0].nome,L.adubos[0].q,L.adubos[0].un,L.falta],['Nitrato de potássio',25,'kg/ha',[]]);
 [L]=await le(p,'Fiz fertirrega na Encosta com 25 kg de nitrato de potássio');assert.equal(L.adubos[0].q,null);assert.equal(L.falta.length,1);
 [L]=await le(p,'Os frutos estão com 35 mm na Encosta');assert.deepEqual([L.mid,L.diam],['calibres','35']);
 [L]=await le(p,'Caiu granizo na Encosta');assert.deepEqual([L.mid,L.tipo,L.parcelas],['ocorrencias','Granizo',['p1']]);
 [L]=await le(p,'Fiz análise de solo na Encosta');assert.deepEqual([L.mid,L.tipo],['ocorrencias','Análise de solo']);
 [L]=await le(p,'Mandei 2 cargas de peras para a cooperativa');assert.equal(L.mid,'producoes');
 const n=await p.evaluate(async()=>{const m=await import('./js/frase.js');return[m.notasDe('O vizinho abriu o portão da Encosta').map(r=>[r.campos.tipo,r.campos.notas,r.campos.parcela]),m.notasDe('Choveu 12 mm esta noite').length,m.notasDe('Podei a Encosta').length]});
 assert.deepEqual(n,[[['Nota','O vizinho abriu o portão da Encosta','p1']],0,0]);await fim(p)});
test('fechar a meio pergunta; continuar não perde nada; guardar não pergunta',async()=>{
 const p=await app({},'trabalhos');await abre(p,'trabalhos');await p.click('#fx');assert.equal(await p.evaluate(()=>document.querySelector('#dlg').open),false,'sem nada escrito fecha logo');await p.waitForTimeout(100);
 await abre(p,'trabalhos');await p.fill('#frm [name=horas]','7');await p.keyboard.press('Escape');await p.waitForSelector('.sairQ');await p.click('[data-fica]');assert.equal(await p.inputValue('#frm [name=horas]'),'7');
 await p.click('#fx');await p.click('[data-sai]');assert.equal(await p.evaluate(()=>document.querySelector('#dlg').open),false);assert.equal((await db(p,'trabalhos')).length,0);
 await abre(p,'trabalhos');await p.fill('#frm [name=horas]','7');await guarda(p);assert.equal((await db(p,'trabalhos')).length,1);assert.ok((await alertas(p,'trabalhos',(await db(p,'trabalhos'))[0].id)).some(a=>/Tipo de trabalho/.test(a)));await fim(p)});
test('sem parcela, sem adubo e repetido: guarda-se tudo, com alerta',async()=>{
 const p=await app({},'regas');for(const[m,o,re]of[['producoes',{kg:100},/Parcela por confirmar/],['calibres',{diam:'60 62'},/Parcela por confirmar/],['adubacoes',{qtd:10},/Adubo por confirmar/]]){await abre(p,m);await marca(p,[]);await poe(p,o);await guarda(p);const[x]=await db(p,m);assert.ok((await alertas(p,m,x.id)).some(a=>re.test(a)),m)}
 for(let i=0;i<2;i++){await abre(p,'regas');await marca(p,['p1']);await poe(p,{horas:3});await guarda(p)}
 const L=await db(p,'regas');assert.equal(L.length,2);assert.ok((await alertas(p,'regas',L[1].id)).some(a=>/2 registos iguais/.test(a)));await fim(p)});
test('colheita em várias parcelas: uma linha para cada uma; o botão Guardar está sempre à vista',async()=>{
 const p=await app({},'producoes');await p.setViewportSize({width:390,height:700});await abre(p,'producoes');await marca(p,['p1','p2']);await poe(p,{_pal_p1:12,_kg_p1:3600,_pal_p2:8});
 const r=await p.evaluate(()=>{const a=document.querySelector('#fs').getBoundingClientRect();return[a.bottom<=innerHeight,document.querySelector('#f_kg').checkVisibility()]});assert.deepEqual(r,[true,false]);
 await guarda(p);assert.deepEqual((await db(p,'producoes')).map(x=>[x.parcela,x.palotes,x.kg]).sort(),[['p1',12,3600],['p2',8,null]]);await fim(p)});
test('máquinas: consumo por hora, revisão seguinte e custo; ocorrência com granizo abre ferida no fogo bacteriano',async()=>{
 const p=await app({equipamentos:[{id:'m',nome:'Trator Azul',tipo:'Trator',horas:100}],maquinas:[{id:'a',data:'2027-05-01',tipo:'Abastecimento',maquina:'Trator Azul',horas:100,litros:50}]},'maquinas');
 await abre(p,'maquinas');await poe(p,{maquina:'Trator Azul',horas:110,litros:60,custo:90,prox:'2027-12-01'});await p.check('#frm input[name=tipo][value=Abastecimento]');await guarda(p);
 const[e]=await db(p,'equipamentos');assert.deepEqual([e.horas,e.revisao],[110,'2027-12-01']);assert.match(await p.textContent('#main'),/Trator Azul110 h110 L6/);
 assert.equal(await p.evaluate(async()=>(await import('./js/custos.js')).custosAno('2027').tot.desp),90);
 await abre(p,'ocorrencias');await p.check('#frm input[name=tipo][value=Granizo]');await marca(p,['p1']);await guarda(p);const[o]=await db(p,'ocorrencias');assert.deepEqual([o.tipo,o.parcelas],['Granizo',['p1']]);await fim(p)});
test('fertirrega planeada também se dá como feita, e o Painel mostra o que se apontou hoje',async()=>{
 const p=await app({fertirrega:[{id:'f',data:'2027-05-12',estado:'Planeado',parcelas:['p1'],parcela:'p1',area:1,adubo:'X',adubos:[{nome:'X',q:5,un:'kg/ha'}]}]});
 await p.click('[data-feito="fertirrega:f"]');await poe(p,{horas:2,agua:30});await guarda(p);const[x]=await db(p,'fertirrega');assert.deepEqual([x.estado,x.horas,x.agua],['Realizado',2,30]);
 assert.match(await p.textContent('#diHoje'),/Apontou hoje \(1\)[\s\S]*Fertirrega/);await p.click('#diHoje .diLinha');assert.ok(await p.evaluate(()=>document.querySelector('#dlg').open));await p.waitForTimeout(150);
 assert.doesNotMatch(await p.textContent('#toast'),/já não existe/);await fim(p)});

test('trabalho em várias parcelas: um registo só, com as horas e o custo uma vez; sem parcela também se guarda, com alerta',async()=>{
 const p=await app({},'trabalhos');await abre(p,'trabalhos');await marca(p,['p1','p2']);await poe(p,{tipo:'Poda',horas:8,custo:100,quem:'Rui'});await guarda(p);
 let L=await db(p,'trabalhos');assert.equal(L.length,1);assert.deepEqual([L[0].parcelas,L[0].horas,L[0].custo,L[0].quem],[['p1','p2'],8,100,'Rui']);
 assert.match(await p.textContent('#main'),/Todo o pomar/);await p.selectOption('#fp','p1');await p.waitForTimeout(150);assert.match(await p.textContent('.grid.k4'),/2 h/,'a parte da Encosta é um quarto');
 await p.selectOption('#fp','');await abre(p,'trabalhos');await marca(p,[]);await poe(p,{tipo:'Monda de frutos'});await guarda(p);L=await db(p,'trabalhos');assert.equal(L.length,2);assert.ok((await alertas(p,'trabalhos',L[1].id)).some(a=>/arcela/.test(a)));await fim(p)});
test('trabalhos antigos repetidos por parcela: avisa e não mexe nos dados',async()=>{
 const t=(id,parcela)=>({id,parcela,data:'2027-02-01',tipo:'Poda',estado:'Feito',horas:8,custo:100}),antes=[t('t1','p1'),t('t2','p2')],p=await app({trabalhos:antes},'trabalhos');
 assert.ok((await alertas(p,'trabalhos','t1')).some(a=>/2 registos iguais/.test(a)));assert.deepEqual(await db(p,'trabalhos'),antes);await fim(p)});

test('rega: com o débito na parcela, as horas bastam; corrigir as horas refaz a conta; o que se escreve à mão manda',async()=>{
 const p=await app({parcelas:[{...par[0],debito:20},par[1]]},'regas');await abre(p,'regas');await marca(p,['p1','p2']);await poe(p,{horas:3});
 assert.match(await p.textContent('#regaN'),/Encosta: 60 m³ · 6 mm · sem débito na ficha: Ribeira/);await guarda(p);
 let L=await db(p,'regas');const r=L.find(x=>x.parcela==='p1'),s=L.find(x=>x.parcela==='p2');assert.deepEqual([r.m3,r.mm,r.deb,s.m3??null,s.horas],[60,6,20,null,3]);
 await abre(p,'regas',r.id);await poe(p,{horas:2});await guarda(p);L=await db(p,'regas');assert.deepEqual([L.find(x=>x.id===r.id).m3,L.find(x=>x.id===r.id).mm],[40,4]);
 await abre(p,'regas',r.id);await poe(p,{mm:5});await guarda(p);L=await db(p,'regas');assert.deepEqual([L.find(x=>x.id===r.id).mm,L.find(x=>x.id===r.id).deb],[5,undefined]);await fim(p)});
test('adubo escrito no total para várias parcelas: reparte-se pela área, ou fica em cada uma se assim se disser',async()=>{
 const p=await app({insumos:[{id:'n',nome:'Nitrato X',preco:1}]},'adubacoes');const nova=async cada=>{await abre(p,'adubacoes');await marca(p,['p1','p2']);await poe(p,{adubo:'Nitrato X',qtd:100,un:'kg'});if(cada)await p.evaluate(()=>{document.querySelector('[name=_rep][value=cada]').checked=true});await guarda(p);return(await db(p,'adubacoes')).slice(-2).map(x=>x.qtd).sort((a,b)=>a-b)};
 assert.deepEqual(await nova(false),[25,75]);assert.deepEqual(await nova(true),[100,100]);await fim(p)});

test('«Já fiz»: só hora e litros; sem litros também fica, por completar',async()=>{
 const t=id=>({id,data:'2027-05-11',estado:'Planeado',alvo:'Pedrado (Venturia pirina)',parcelas:['p1','p2'],parcela:'p1',area:4,produtos:[{nome:'Score',pid:'s',dose:200,un:'mL/ha'}],produto:'Score'});
 const p=await app({tratamentos:[t('t1'),t('t2')],trabalhos:[{id:'w1',data:'2027-05-12',tipo:'Poda',estado:'Planeado',parcelas:['p1'],parcela:'p1'}]});
 await p.click('[data-feito="tratamentos:t1"]');await poe(p,{hora:'07:30',litros:3000});assert.match(await p.textContent('#fQ'),/750 L\/ha · Score: 0,8 L/);await guarda(p);
 let x=(await db(p,'tratamentos')).find(x=>x.id==='t1');assert.deepEqual([x.estado,x.data,x.hora,x.caldaTotal,x.calda,x.operador,x.habil],['Realizado','2027-05-12','07:30',3000,750,'Aplicador','H-1']);assert.ok(x.alertas);
 await p.click('[data-feito="tratamentos:t2"]');await poe(p,{litros:''});await guarda(p);x=(await db(p,'tratamentos')).find(x=>x.id==='t2');assert.deepEqual([x.estado,x.caldaTotal,x.faltam],['Realizado',null,['litros gastos']]);
 assert.match(await p.textContent('#diaCard'),/Falta completar[\s\S]*litros gastos/);
 await p.click('[data-feito="trabalhos:w1"]');await poe(p,{horas:5});await guarda(p);assert.deepEqual((({estado,horas})=>[estado,horas])((await db(p,'trabalhos'))[0]),['Feito',5]);await fim(p)});
test('falta completar: abre a ficha certa; completada, sai da lista',async()=>{
 const p=await app({producoes:[{id:'c1',parcela:'p1',data:'2027-05-10',apanha:'2027-05-10',palotes:12,rev:1,faltam:['quilos']}]});
 assert.match(await p.textContent('#diaCard'),/12 palotes/);await p.click('#diaCard .btn[data-abrir]');assert.equal(await p.inputValue('#frm [name=palotes]'),'12');await poe(p,{kg:3600});await guarda(p);
 const[x]=await db(p,'producoes');assert.deepEqual([x.kg,x.palotes,x.rev],[3600,12,undefined]);assert.equal(await p.locator('#diaCard').count(),0);await fim(p)});

test('custos: por parcela e por quilo, e «pelo menos» quando falta um preço',async()=>{
 const p=await app({despesas:[{id:'d1',data:'2027-03-01',tipo:'Combustível',valor:80,parcelas:[]}],trabalhos:[{id:'w',data:'2027-02-01',tipo:'Poda',estado:'Feito',parcelas:['p1'],parcela:'p1',custo:100}],producoes:[{id:'c',parcela:'p1',data:'2027-08-20',kg:1000}]},'despesas');
 const c=()=>p.evaluate(async()=>{const C=(await import('./js/custos.js')).custosAno('2027');return[C.total,C.nFalta,C.R.get('p1').desp,C.R.get('p2').desp,C.kg(null)]});
 assert.deepEqual(await c(),[180,0,20,60,1000]);assert.match(await p.textContent('#main'),/180 €[\s\S]*0,18 €\/kg/);
 await abre(p,'despesas');await poe(p,{fornecedor:'Oficina'});await guarda(p);const L=await db(p,'despesas');assert.equal(L.length,2);assert.ok((await alertas(p,'despesas',L[1].id)).some(a=>/Valor por confirmar/.test(a)));
 assert.match(await p.textContent('#main'),/pelo menos 180 €/);await fim(p)});

test('modelo DGAV: as colunas certas, o que falta dito, e exporta na mesma',async()=>{
 const t={id:'t1',data:'2027-05-01',hora:'08:00',estado:'Realizado',alvo:'Pedrado (Venturia pirina)',estadoFen:'F2 – Plena floração (65)',parcelas:['p1','p2'],parcela:'p1',area:4,calda:750,caldaTotal:3000,habil:'H-1',produtos:[{nome:'Fungal A',pid:'a',sid:'AV-1',dose:2,un:'L/ha',parcelas:['p1']},{nome:'Fungal B',pid:'b',dose:1,un:'kg/ha'}],produto:'Fungal A + Fungal B'};
 const p=await app({tratamentos:[t],entradas:[{id:'e',data:'2027-04-01',tipo:'entrada',fornecedor:'Loja',autForn:'DT 9',linhas:[{ref:'produtos:a',q:5,u:'L'}]}]},'tratamentos');
 await p.evaluate(()=>{document.querySelector('.expo').open=true});await p.click('#bDgav');assert.match(await p.textContent('#frm'),/1 linha tem dados em falta[\s\S]*n\.º de autorização do produto: 1/);
 const[d]=await Promise.all([p.waitForEvent('download'),p.click('#fs')]),f=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'dgav-')),'m.xlsx');await d.saveAs(f);assert.match(d.suggestedFilename(),/\.xlsx$/);
 const o=JSON.parse(execFileSync('python3',['-I','-c',`import zipfile,re,json,sys,html,xml.dom.minidom as m
z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None
for n in z.namelist(): m.parseString(z.read(n))
print(json.dumps([[[html.unescape(re.sub('<[^>]+>','',c)) for c in re.findall(r'<c [^>]*?(?:/>|>.*?</c>)',r)] for r in re.findall('<row.*?</row>',z.read('xl/worksheets/sheet%d.xml'%i).decode())] for i in (1,2)]))`,f],{encoding:'utf8'}));
 const[A,B]=o[0].slice(4,6);assert.deepEqual(A,['01-05-2027 08:00','Encosta (1234567890)','Pereira (PYUCO)','65','Pedrado (Venturia pirina)','1','H-1','Fungal A','AV 0001','Loja','DT 9','2 L','750']);
 assert.deepEqual([B[1],B[5],B[8],B[12]],['Encosta (1234567890), Ribeira','4','','3000']);assert.match(o[1][1][3],/autorização do produto, estabelecimento de venda/);fs.rmSync(path.dirname(f),{recursive:true});await fim(p)});

test('fotografias: reduzidas antes de guardar, à parte da observação, e voltam a ver-se',async()=>{
 const p=await app({},'registos');const png=Buffer.from((await p.evaluate(()=>{const c=document.createElement('canvas');c.width=2400;c.height=1200;const g=c.getContext('2d');g.fillStyle='#393';g.fillRect(0,0,2400,1200);return c.toDataURL('image/png')})).split(',')[1],'base64');
 await abre(p,'registos');await marca(p,['p1']);await p.setInputFiles('#fotoF',{name:'f.png',mimeType:'image/png',buffer:png});await p.waitForSelector('#fotoL img');await guarda(p);
 const[x]=await db(p,'registos'),F=await db(p,'foto:'+x.id);assert.equal(x.fotos.length,1);assert.equal(F.length,1);assert.ok(!JSON.stringify(x).includes('base64'));
 assert.deepEqual(await p.evaluate(async s=>{const i=new Image();i.src=s;await i.decode();return[i.naturalWidth,i.naturalHeight]},F[0].img),[1000,500]);
 await abre(p,'registos',x.id);await p.waitForSelector('#fotoL img');await fim(p)});
test('campos das fichas com contorno à vista',async()=>{const p=await app({},'trabalhos');await abre(p,'trabalhos');
 assert.deepEqual(await p.evaluate(()=>{const v=getComputedStyle(document.documentElement).getPropertyValue('--line').trim(),d=document.createElement('i');d.style.color=v;document.body.append(d);const c=getComputedStyle(d).color;return[...document.querySelectorAll('#frm .fg :is(input:not([type=radio],[type=checkbox]),select)')].filter(e=>e.checkVisibility()&&getComputedStyle(e).borderTopColor!==c).map(e=>e.name)}),[]);await fim(p)});
