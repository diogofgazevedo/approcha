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
const poe=(p,o)=>p.evaluate(o=>{const F=document.querySelector('#frm');for(const[k,v]of Object.entries(o)){const e=F.querySelector(`[name="${k}"]`);if(!e)throw Error('sem campo '+k);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}},o);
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
 assert.match(await p.textContent('#diaCard'),/12 palotes/);await p.click('#diaCard .btn[data-ficha]');assert.equal(await p.inputValue('#frm [name=palotes]'),'12');await poe(p,{kg:3600});await guarda(p);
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
 await p.click('#bDgav');assert.match(await p.textContent('#frm'),/1 linha tem dados em falta[\s\S]*n\.º de autorização do produto: 1/);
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
