// node --test testes/revisao.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {abrange,ambito,aplicacoes,anteriores} from '../js/aplicacoes.js';
import {balancoAdubacao,frioHistorico,origemTempo,porAno,receita,receitaLote,unidade} from '../js/balancos.js';
import {resultadoObservado} from '../js/util.js';

const item=(id,ps,produtos,extras={})=>({id,data:'2026-03-0'+id,estado:'Realizado',parcelas:ps,produtos,...extras});
const X={nome:'Exemplo'},ids=['a','b'];
const contar=(lista,id)=>aplicacoes(lista,p=>p.nome,id,ids);
const resumo=(l,id)=>contar(l,id).produtos.get(X.nome);
test('Duas passagens distintas e apenas uma aplicação por parcela',()=>{
 const l=[item(1,['a'],[X]),item(2,['b'],[X])];
 assert.equal(resumo(l).passagens,2);
 assert.equal(resumo(l).n,1);
 assert.equal(resumo(l,'a').passagens,1);
 assert.equal(resumo(l,'b').last,'2026-03-02');
 assert.equal(contar(l).ordem.get('2|Exemplo').n,1);
});
test('Repetição, linhas duplicadas e planeamentos',()=>{
 const l=[item(1,ids,[X,X]),item(2,['a'],[X]),item(3,['b'],[X],{estado:'Planeado'})];
 assert.equal(resumo(l).n,2);
 assert.equal(resumo(l,'b').n,1);
 assert.deepEqual(anteriores(resumo(l),['b']),{n:1,certas:1,pendente:false});
 assert.equal(resumo(l).confirmadas,2);
});
test('Uma nota não elimina a advertência enquanto a atribuição for incerta',()=>{
 const l=[item(1,ids,[X],{hist:1}),item(2,ids,[X],{hist:1,notas:'Não repetido'})];
 assert.equal(resumo(l).pendentes,2);
 assert.equal(resumo(l).confirmadas,0);
 assert.equal(resumo(l).n,2);
 assert.equal(contar(l).ordem.get('2|Exemplo').pendente,true);
 l[0].produtos=[{...X,parcelas:['a']}];
 l[1].produtos=[{...X,parcelas:['b']}];
 assert.equal(resumo(l).n,1);
 assert.equal(resumo(l).pendentes,0);
 assert.equal(abrange(l[1],l[1].produtos[0],'a'),false);
});
test('Âmbito inválido ou em falta conserva uma contagem possível',()=>{
 const x=item(1,ids,[X]);
 assert.deepEqual(ambito(x,{...X,parcelas:['x']}),{ids,pendente:true});
 const incerto=item(2,[],[X]);
 assert.equal(resumo([x,incerto],'a').n,2);
 assert.equal(resumo([incerto],'b').pendentes,1);
});
test('Produção dividida pela área com registos de cada ano',()=>{
 const serie=porAno([{data:'2023-08-01',kg:3000,parcela:'a'},{data:'2026-08-01',kg:6000,parcela:'a'},{data:'2026-08-02',kg:2000,parcela:'a'},{data:'2026-08-02',kg:10000,parcela:'b'}],id=>id==='a'?1:2);
 assert.deepEqual(serie.map(o=>[o.ano,o.area,o.tha]),[['2023',1,3],['2026',3,6]]);
 assert.equal(serie[1].var,undefined);
 assert.equal(porAno([{data:'2026-08-10',kg:150}],()=>0)[0].tha,null);
});
test('Receita total, parcial e por apurar, incluindo preço zero explícito',()=>{
 const lote={kg:100};
 assert.equal(receita([lote]).total,null);
 assert.equal(receitaLote({...lote,preco:0}),0);
 assert.equal(receitaLote({...lote,preco:' '}),null);
 assert.deepEqual(receita([lote,{kg:250,preco:'0,60'},{kg:80,preco:0}]),{total:150,kgSemPreco:100,comPreco:2,previsto:150,emFalta:1});
 // o valor recebido manda sobre quilos × preço, e deixa de ser previsto
 assert.deepEqual(receita([{kg:100,preco:1,recebido:95},{kg:10,preco:1}]),{total:105,kgSemPreco:0,comPreco:2,previsto:10,emFalta:0});
});
test('O cálculo preserva precisão, zero explícito e unidades introduzidas à mão',()=>{
 const f={n:10,teor:'m/m'};
 assert.equal(unidade({qtd:12.34,un:'kg/ha'},'n',f),1.234);
 assert.equal(unidade({qtd:12,n:0},'n',f),0);                       // zero escrito à mão manda
 assert.equal(unidade({qtd:10,un:'L/ha'},'n',{...f,dens:1.2}),1.2);
 assert.equal(unidade({qtd:15,un:'kg/ha'},'n',{}),null);
 assert.equal(unidade({qtd:10,un:'L/ha'},'n',f),null);               // litros sem densidade: incompleto, não 1 kg/L
 assert.equal(unidade({qtd:12.34},'n',f),null);                      // sem unidade registada: não se adivinha
});
const ad=(parcela,n,ano=2023)=>({parcela,n,data:ano+'-05-10'});
const bal=r=>balancoAdubacao(r,['n','p'],id=>({a:1,b:3})[id],unidade);
test('As áreas são contadas apenas uma vez por parcela e por ano',()=>{
 const r=[ad('a',12),ad('a',8),ad('b',60),ad('b',null)];
 const b=bal(r);
 assert.equal(b.area,4);assert.equal(b.valores.n.kg,200);assert.equal(b.valores.n.ha,50);
 assert.equal(b.valores.n.parcial,true);assert.equal(b.valores.p.ha,null);
 assert.equal(bal([...r,ad('a',10,2024)]).area,5);
 assert.equal(bal([ad('a',0)]).valores.n.ha,0);
 assert.equal(bal([ad('x',10)]).valores.n.ha,null);
});
test('O frio utiliza só horas válidas e assinala a presença do ERA5',()=>{
 const dias=Array.from({length:137},()=>({h:Array.from({length:24},()=>({t:5})),fonte:'Ecowitt'}));
 assert.equal(frioHistorico(dias).valor,3288);
 assert.equal(frioHistorico(dias.slice(-59)).valor,null);
 assert.equal(frioHistorico(dias.map(d=>({...d,h:d.h.slice(0,5)}))).valor,null);
 dias[0]={fonte:'ERA5 (estimado)',era5:24,h:[null,{t:7.2},{t:0},{t:null}]};
 assert.equal(frioHistorico(dias).valor,3265);
 assert.equal(origemTempo(dias),'Estação + ERA5');assert.equal(origemTempo(dias.slice(0,1)),'ERA5');
 const V={fonte:'MeteoPóvoa II (estação vizinha)',viz:1,h:[{t:1,viz:'ILAMAS22'}]};assert.equal(origemTempo([V]),'estação vizinha');assert.equal(origemTempo([{...V,h:[...V.h,{t:2}]}]),'Estação + estação vizinha');
});
test('Não observado é diferente de uma observação negativa',()=>{
 assert.equal(resultadoObservado({}),null);
 assert.equal(resultadoObservado({nivel:'',limiar:'Não'}),null);
 assert.equal(resultadoObservado({sintomas:'Não observado'}),null);
 assert.equal(resultadoObservado({nivel:0}),false);
 assert.equal(resultadoObservado({sintomas:'Vi sintomas'}),true);
 assert.equal(resultadoObservado({sintomas:'Não vi sintomas'}),false);
 assert.equal(resultadoObservado({limiar:'Sim'}),true);
});
