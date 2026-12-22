// node --test testes/alertas-regas.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {lavados,parcelasTratadas} from '../js/aplicacoes.js';
import {resumoRegas} from '../js/balancos.js';

const ped=s=>/pedrad|venturi/i.test(s),est=s=>/estenf|stemph/i.test(s);
const alvos=[{k:'ped',nome:'Pedrado',serve:ped},{k:'stem',nome:'Estenfiliose',serve:est}],todas=['a','b','c'];
const T=(id,data,produtos,x={})=>({id,data,estado:'Realizado',parcelas:todas,produtos,...x});
const P=(nome,ini,x={})=>({nome,ini,...x});
// 30 mm desde março, 5 mm desde abril
const lav=(feitos,x={})=>lavados({feitos,alvos,todas,desde:'2026-03-22',limite:20,chuva:d=>d<'2026-04'?30:5,...x});
const antigo=T('t1','2026-03-24',[P('Cobre','Pedrado (Venturia pirina)')]);

test('Sem repetição, a lavagem é avisada para todas as parcelas',()=>{
 const [o,...r]=lav([antigo]);
 assert.equal(r.length,0);assert.equal(o.x.id,'t1');assert.deepEqual(o.parcelas,todas);assert.deepEqual(o.alvos.map(a=>a.k),['ped']);
});
test('Mistura posterior cujo pedrado só está em produtos[].ini dispensa o aviso',()=>{
 for(const ordem of [['Estenfiliose','Pedrado'],['Pedrado','Estenfiliose']])
  assert.deepEqual(lav([antigo,T('t2','2026-04-02',ordem.map((i,n)=>P('F'+n,i)),{alvo:'Estenfiliose (Stemphylium vesicarium)'})]),[]);
});
test('Uma passagem posterior contra outro alvo não dispensa o aviso',()=>
 assert.deepEqual(lav([antigo,T('t2','2026-04-02',[P('F','Estenfiliose')],{alvo:'Estenfiliose'})]).map(o=>o.x.id),['t1']));
test('Repetição em parte das parcelas: o aviso fica só para as restantes',()=>{
 assert.deepEqual(lav([antigo,T('t2','2026-04-02',[P('F','Pedrado')],{parcelas:['a']})])[0].parcelas,['b','c']);
 // a passagem foi a todas, mas o fungicida do pedrado só a duas
 assert.deepEqual(lav([antigo,T('t2','2026-04-02',[P('F','Pedrado',{parcelas:['a','b']}),P('G','Estenfiliose')])])[0].parcelas,['c']);
});
test('Mistura lavada: cada alvo é visto por si e dá um só aviso com os que faltam',()=>{
 const m=T('t1','2026-03-24',[P('F','Pedrado'),P('G','Estenfiliose')]);
 const [o,...r]=lav([m]);assert.equal(r.length,0);assert.deepEqual(o.alvos.map(a=>a.k),['ped','stem']);assert.deepEqual(o.produtos,['F','G']);
 const [q]=lav([m,T('t2','2026-04-02',[P('H','Pedrado')])]);assert.deepEqual(q.alvos.map(a=>a.k),['stem']);assert.deepEqual(q.produtos,['G']);
});
const C=(certas,duvida=[])=>({certas,duvida});
test('Sem parcelas na ficha não há confirmação; sem parcelas na app, ou com uma só, não há dúvida',()=>{
 const vazia=T('t2','2026-04-02',[P('F','Pedrado')],{parcelas:[]});
 assert.deepEqual(parcelasTratadas(vazia,ped,todas),C([],todas));
 assert.deepEqual(parcelasTratadas(vazia,ped,['a']),C(['a']));
 assert.deepEqual(lav([antigo,vazia])[0].porConfirmar.map(c=>[c.id,c.passagem.id]),[['a','t2'],['b','t2'],['c','t2']]);
 assert.equal(lav([antigo],{todas:[]}).length,1);assert.deepEqual(lav([antigo,vazia],{todas:[]}),[]);
});
test('O alvo geral só vale quando nenhum produto diz esse alvo; adubos não protegem',()=>{
 const x=T('t','2026-04-02',[P('F','Estenfiliose',{parcelas:['a']})],{alvo:'Pedrado (Venturia pirina)'});
 assert.deepEqual(parcelasTratadas(x,ped,todas),C(todas));assert.deepEqual(parcelasTratadas(x,est,todas),C(['a']));
 // ficha antiga sem alvo no produto: valem as parcelas do produto
 assert.deepEqual(parcelasTratadas(T('t','2026-04-02',[P('F','',{parcelas:['b']})],{alvo:'Pedrado'}),ped,todas),C(['b']));
 assert.equal(parcelasTratadas(T('t','2026-04-02',[P('Adubo','Pedrado',{tp:'adubo'})]),ped,todas),null);
});
test('Um produto confirmado vale mais do que outro por confirmar contra o mesmo alvo',()=>{
 const x=T('t2','2026-04-02',[P('F','Pedrado',{porConfirmar:true}),P('G','Pedrado',{parcelas:['a']})]);
 assert.deepEqual(parcelasTratadas(x,ped,todas),C(['a'],['b','c']));
 const [o]=lav([antigo,x]);assert.deepEqual(o.parcelas,['b','c']);assert.deepEqual(o.porConfirmar.map(c=>c.id),['b','c']);
});
test('Histórico importado sem atribuição fica por confirmar; com atribuição, não',()=>{
 assert.deepEqual(parcelasTratadas(T('t','2026-04-02',[P('F','Pedrado')],{hist:1}),ped,todas),C([],todas));
 assert.deepEqual(parcelasTratadas(T('t','2026-04-02',[P('F','Pedrado',{parcelas:['a']})],{hist:1}),ped,todas),C(['a']));
});
test('Passagem por confirmar que a chuva lavou: fica por confirmar, e uma repetição confirmada resolve-a',()=>{
 const x=T('t1','2026-03-24',[P('F','Pedrado',{porConfirmar:true})]);
 const [o]=lav([x]);assert.equal(o.porConfirmar.length,3);assert.ok(o.porConfirmar.every(c=>c.passagem===x));
 assert.deepEqual(lav([x,T('t2','2026-04-02',[P('G','Pedrado')])]),[]);
});

const ha={a:1,b:1,c:3},R=l=>resumoRegas(l,id=>ha[id]);
test('Duas parcelas com 27 mm cada são 27 mm, e os m³ somam-se',()=>{
 const r=R([{parcela:'a',mm:27,m3:270},{parcela:'b',mm:27,m3:270}]);
 assert.equal(r.mm,27);assert.equal(r.m3,540);assert.equal(r.area,2);
});
test('Média ponderada pela área, com as regas de cada parcela somadas',()=>{
 assert.equal(R([{parcela:'a',mm:10},{parcela:'c',mm:30}]).mm,25);
 assert.equal(R([{parcela:'a',mm:10},{parcela:'a',mm:17}]).mm,27);
});
test('Área efetivamente regada quando há mm e m³',()=>{
 // na parcela de 3 ha só se regou 1 ha: 20 mm × 1 ha = 200 m³
 const r=R([{parcela:'c',mm:20,m3:200},{parcela:'a',mm:10,m3:100}]);
 assert.equal(r.area,2);assert.equal(r.mm,15);assert.equal(r.m3,300);
});
test('Dados em falta não contam como zero e são declarados',()=>{
 const r=R([{parcela:'a',mm:27},{parcela:'b',horas:3},{parcela:'z',mm:50}]);
 assert.equal(r.mm,27);assert.equal(r.m3,270);assert.equal(r.calculados,1);assert.equal(r.semDados,1);assert.equal(r.semArea,1);
 assert.equal(R([]).mm,null);assert.equal(R([{parcela:'c',m3:'300'}]).mm,10);
});
