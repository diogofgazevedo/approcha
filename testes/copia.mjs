// node --test testes/copia.mjs — exportar e repor (js/copia.js), com dados inventados: formato novo, antigo e ficheiros estragados.
import test from 'node:test';
import assert from 'node:assert/strict';
import {antigo} from './antigo.mjs';
import {documentos,empacotar,plano,conferir} from '../js/copia.js';
const D=(colecao,id,dados)=>({colecao,id,dados:{id,...dados}}),clone=x=>JSON.parse(JSON.stringify(x));
const h=t=>[...Array(24)].map((_,i)=>({h:i,t,hr:80,p:0}));
const base=()=>[D('parcelas','p1',{nome:'Norte'}),D('parcelas','p2',{nome:'Sul'}),D('insumos','i1',{nome:'Adubo'}),D('tratamentos','t1',{data:'2026-04-02',parcela:'p1',parcelas:['p1','p2'],produtos:[{nome:'X',dose:0,pid:'pr'}]}),
 D('entradas','e1',{data:'2026-01-02',linhas:[{ref:'insumos:i1',q:5}]}),D('config','geral',{nome:'Pomar'}),D('config','agora',{lido:'2026-12-23T10:00:00+00:00'}),D('config','prevhist',{dias:{'2026-12-23':{1:{P:[1,2,3]}}}}),
 D('meteo','E_2026-01',{est:'E',mes:'2026-01',fonte:'Ecowitt',dias:{'2026-01-01':{h:h(5),wu0:1},'2026-01-02':{h:h(6)}},vazios:['2026-01-05'],data:'2026-01-02'}),
 ...[...Array(14)].map((_,i)=>D('sifito',i?'s'+i:'_meta',{p:[{id:i,nome:'Prod'+i}]}))];
const aplica=(b,P,mudar)=>{const m=new Map(b.map(d=>[d.colecao+'|'+d.id,d]));for(const d of[...P.criar,...P.dias,...(mudar?P.mudar:[])])m.set(d.colecao+'|'+d.id,clone(d));return[...m.values()]};
const ordem=l=>clone(l).sort((a,b)=>(a.colecao+a.id<b.colecao+b.id?-1:1));
const ler=async o=>(await documentos(clone(o))).docs;

test('formato novo: volta tudo igual a uma base vazia, com os 14 do catálogo DGAV, e à segunda não há nada a fazer',async()=>{
 const b=base(),P=await empacotar(b);assert.equal(P.colecoes.sifito,14);assert.equal(P.documentos,b.length);
 const f=await ler(P),R=plano(f,[]),n=aplica([],R);assert.deepEqual(ordem(n),ordem(b));assert.equal(conferir(R.criar,n),0);
 const R2=plano(f,n);assert.deepEqual([R2.criar.length,R2.dias.length,R2.mudar.length,R2.iguais],[0,0,0,b.length]);
});
test('formato antigo: os dias voltam ao mês, sem documentos soltos, e à segunda não repete',async()=>{
 const b=base(),f=await ler(antigo(b)),R=plano(f,[]),n=aplica([],R);
 assert.deepEqual(n.filter(d=>d.colecao==='meteo').map(d=>d.id),['E_2026-01']);assert.deepEqual(n.find(d=>d.colecao==='meteo').dados.dias['2026-01-01'].h,h(5));
 assert.equal(plano(f,n).criar.length+plano(f,n).dias.length+plano(f,n).mudar.length,0);
 const R3=plano(f,b);assert.deepEqual([R3.criar.length,R3.dias.length,R3.mudar.length],[0,0,0],'sobre a base de origem não mexe em nada');
});
test('formato antigo sem a marca do mês: um dia que a base já tem não volta como documento solto',async()=>{
 const o=antigo(base());for(const x of o.meteo)delete x._m;o.meteo.push({id:'E_2025-05-05',est:'E',data:'2025-05-05',tmin:1},{id:'E_2024-01-01',est:'E',data:'2024-01-01',demo:true});
 assert.deepEqual(plano(await ler(o),base()).criar.map(d=>d.id),['E_2025-05-05']);
});
test('meteorologia: completa os dias em falta e nunca troca os que a sincronização já tem',async()=>{
 for(const faz of[async b=>empacotar(b),async b=>antigo(b)]){
  const b=base(),f=await ler(await faz(b)),m=b.find(d=>d.colecao==='meteo');delete m.dados.dias['2026-01-02'];m.dados.dias['2026-01-01'].h=h(99);m.dados.dias['2026-01-03']={h:h(1)};
  const R=plano(f,b),n=aplica(b,R).find(d=>d.colecao==='meteo').dados;assert.equal(R.nDias,1);assert.equal(R.criar.length,0);
  assert.deepEqual(Object.keys(n.dias),['2026-01-01','2026-01-02','2026-01-03']);assert.equal(n.dias['2026-01-01'].h[0].t,99);assert.deepEqual(n.vazios,['2026-01-05'])}
});
test('o que mudou depois da cópia só se repõe a pedido; o que é automático e o catálogo novo ficam',async()=>{
 const b=base(),f=await ler(await empacotar(b));b.find(d=>d.id==='t1').dados.notas='depois';b.find(d=>d.id==='agora').dados.lido='mais novo';
 b.splice(b.findIndex(d=>d.id==='s3'),1);b.find(d=>d.id==='s4').dados.p=[];
 const R=plano(f,b);assert.deepEqual(R.mudar.map(d=>d.id),['t1']);assert.equal(R.criar.length,0,'não mistura blocos de catálogos diferentes');
 assert.equal(aplica(b,R).find(d=>d.id==='t1').dados.notas,'depois');assert.equal('notas'in aplica(b,R,true).find(d=>d.id==='t1').dados,false);assert.equal(aplica(b,R,true).find(d=>d.id==='agora').dados.lido,'mais novo');
});
test('o mesmo registo criado outra vez com outro id não se repete, e as referências seguem a ficha que existe',async()=>{
 const f=await ler(await empacotar(base())),n=base().filter(d=>!['p1','t1','e1','i1'].includes(d.id));
 n.push(D('parcelas','novo',{nome:'Norte'}),D('insumos','inovo',{nome:'Adubo'}),D('tratamentos','tx',{data:'2026-04-02',parcela:'novo',parcelas:['novo','p2'],produtos:[{nome:'X',dose:0,pid:'pr'}]}));
 const R=plano(f,n);assert.equal(R.repetidos,3);assert.deepEqual(R.criar.map(d=>d.id),['e1']);assert.equal(R.criar[0].dados.linhas[0].ref,'insumos:inovo');
});
test('dois registos iguais de propósito mantêm-se dois; ficha com o mesmo nome avisa',async()=>{
 const b=[D('regas','r1',{data:'2026-06-01',mm:4}),D('regas','r2',{data:'2026-06-01',mm:4}),D('parcelas','p1',{nome:'Norte',area:1})],f=await ler(await empacotar(b));
 assert.equal(plano(f,[]).criar.length,3);assert.equal(plano(f,[b[0]]).criar.filter(d=>d.colecao==='regas').length,1);
 assert.deepEqual(plano(f,[D('parcelas','z',{nome:'norte ',area:2})]).nomes,['Norte']);
});
test('a ordem dos campos e a hora da gravação não contam como alteração',async()=>{
 const f=[{colecao:'regas',id:'r',dados:{a:1,b:{c:0,d:null}}}];assert.equal(plano(f,[{colecao:'regas',id:'r',dados:{b:{d:null,c:0},a:1,_upd:9,id:'r'}}]).iguais,1);assert.equal(plano(f,[{colecao:'regas',id:'r',dados:{a:1,b:{c:null,d:0}}}]).mudar.length,1);
});
test('ficheiros cortados, alterados ou de outra coisa são recusados',async()=>{
 const P=await empacotar(base());P.docs.pop();await assert.rejects(ler(P),/faltam documentos/);const Q=await empacotar(base());Q.docs[0].dados.nome='outro';await assert.rejects(ler(Q),/alterado/);
 for(const x of[null,[],{},{a:1},{tratamentos:3},{_formato:'approcha-copia'}])await assert.rejects(documentos(x));
 const v1=await ler({_formato:'approcha-docs',docs:base()});assert.equal(v1.length,base().length,'exportação de docs sem soma continua a servir');
});
test('sem base de dados: conferem-se os dias da meteorologia, e um dia diferente ou em falta é apanhado',()=>{
 const m=(dias,x={})=>({colecao:'meteo',id:'A_2026-01',dados:{id:'A_2026-01',est:'A',mes:'2026-01',dias,...x}}),e=[m({'2026-01-01':{tmax:9}},{fonte:'x',vazios:['2026-01-02']})];
 assert.equal(conferir(e,[m({'2026-01-01':{tmax:9}})]),1);assert.equal(conferir(e,[m({'2026-01-01':{tmax:9,fonte:'x'}})],true),0);assert.equal(conferir(e,[m({'2026-01-01':{tmax:9,fonte:'y'}})],true),1);
 assert.equal(conferir(e,[m({'2026-01-01':{tmax:8}})],true),1);assert.equal(conferir(e,[],true),1);assert.equal(conferir([m({},{vazios:['2026-01-02']})],[],true),0);
 assert.equal(conferir([{colecao:'regas',id:'r',dados:{mm:1}}],[],true),1);
});
