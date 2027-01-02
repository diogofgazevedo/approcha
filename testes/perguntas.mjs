// Perguntas sobre o pomar (ensaio, js/perguntas.js): os planos que a IA deu no ensaio, guardados, com dados inventados. Sem rede e sem IA.
import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs';import{app,fim}from'./extremo.mjs';import{PLANOS as PL}from'./ensaios/perguntas-planos.mjs';import{DADOS,PERGUNTAS,NOVAS}from'./ensaios/perguntas-dados.mjs';
const faz=(p,t)=>p.evaluate(async t=>{const m=await import('./js/perguntas.js'),v=m.validar(t),r=m.responder(v);return{v,r,vis:[r.texto,...r.linhas,...r.avisos].join('\n').replace(/[\u00a0\u202f]/g,' ')}},t);
// planos que só as instruções novas resolvem: a app faz certo o que lhe pedem
const MUDA={'Reguei mais este ano ou no ano passado?':{comparar:2026},'e com que foi que dei na laje da ultima vez':{tipo:'tratamentos'},'A que preço está a pera?':{consulta:'nao_sei'}};
test('cada pergunta do ensaio dá a resposta certa, com os números dos registos e sem tocar em nada',async()=>{const p=await app(DADOS),antes=await p.evaluate(()=>JSON.stringify(window.__FALSO.db)),mal=[];
 for(const o of[...PERGUNTAS,...NOVAS]){const a=await faz(p,{...PL[o.q],...MUDA[o.q]}),f=o.tem.filter(x=>!a.vis.includes(x)),d=o.nao.filter(x=>a.vis.includes(x));if(f.length||d.length)mal.push(`${o.q} falta ${f} a mais ${d} → ${a.vis}`)}
 assert.deepEqual(mal,[]);assert.equal(await p.evaluate(()=>JSON.stringify(window.__FALSO.db)),antes);await fim(p)});
test('resposta estragada, consulta inventada ou parcela que não existe não dão números',async()=>{const p=await app(DADOS);
 for(const t of['','não sei','{"consulta":','[]','null','{"consulta":"apagar","tipo":"tratamentos"}'])assert.match((await faz(p,t)).vis,/não sei/);
 const r=await faz(p,{consulta:'custos',parcelas:['Ribeira']});assert.match(r.vis,/Não respondi[\s\S]*Ribeira/);assert.doesNotMatch(r.vis,/€/);
 const g=await faz(p,{consulta:'custos',produto:'gasóleo',comparar:2026});assert.match(g.vis,/250 €[\s\S]*200 €/);
 const k=await faz(p,{consulta:'custos',produto:'Fungimax'});assert.doesNotMatch(k.vis,/€/);await fim(p)});
test('a última vez procura-se em todas as campanhas, mesmo que a IA junte a atual',async()=>{const D=structuredClone(DADOS);D.adubacoes[0].data='2026-03-01';const p=await app(D);assert.match((await faz(p,{consulta:'ultimo',tipo:'adubacoes',campanha:2027})).vis,/01\/03\/2026/);await fim(p)});
test('o que falta é dito: sem custo, sem horas e sem peso nunca são zero',async()=>{const D=structuredClone(DADOS);D.trabalhos.push({id:'w9',data:'2027-05-01',tipo:'Poda',parcelas:['p3'],parcela:'p3'});D.producoes.push({id:'c9',data:'2026-08-26',ano:'2026',parcela:'p3',palotes:10});D.regas.push({id:'r9',data:'2027-05-09',parcela:'p3'});const p=await app(D);
 assert.match((await faz(p,{consulta:'soma_horas',trabalho:'Poda'})).vis,/Pelo menos 56.*\n[\s\S]*1 sem horas/);assert.match((await faz(p,{consulta:'custos',trabalho:'Poda'})).vis,/pelo menos 560[\s\S]*sem custo/);
 assert.match((await faz(p,{consulta:'producao',campanha:2026})).vis,/pelo menos 140 000 kg[\s\S]*sem peso/);assert.match((await faz(p,{consulta:'soma_agua'})).vis,/Pelo menos 280[\s\S]*sem duração/);await fim(p)});
test('nenhum ecrã usa ainda as perguntas, e à IA só vão nomes, tipos e datas',async()=>{for(const f of fs.readdirSync(new URL('../js/',import.meta.url)))if(f!=='perguntas.js')assert.doesNotMatch(fs.readFileSync(new URL('../js/'+f,import.meta.url),'utf8'),/perguntas\.js/,f);
 const p=await app(DADOS),t=await p.evaluate(async()=>{const m=await import('./js/perguntas.js');return m.instrucoes(m.contexto())});for(const x of['30000','30 000','560','Exploração E','2026-08-20'])assert.ok(!t.includes(x),x);await fim(p)});
