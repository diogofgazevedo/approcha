// Regressão das unidades dos fertilizantes (js/unidades.js e o balanço que as usa).
import test from 'node:test';
import assert from 'node:assert/strict';
import {quantidadeDitada,calcular,nutriente,porHectare,quantidade,unidadeDaNota,unidadeEfetiva} from '../js/unidades.js';
import {balancoAdubacao} from '../js/balancos.js';

const mv={n:6,teor:'m/v'},mm={n:6,teor:'m/m'};
const aprox=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' ≠ '+b);

test('m/v: kg de nutriente = L × teor / 100 (100 L a 6 % m/v = 6 kg)',()=>{
 assert.equal(nutriente(quantidade(100,'L'),mv,'n').v,6);
 assert.equal(nutriente(quantidade(1000,'mL'),mv,'n').v,.06);
});
test('Cálculos diretos sem densidade: L com m/v e kg com m/m',()=>{
 assert.equal(nutriente(quantidade(100,'L'),mv,'n').v,6);
 assert.equal(nutriente(quantidade(100,'kg'),mm,'n').v,6);
 assert.equal(nutriente(quantidade(500,'g/ha'),mm,'n').v,.03);
});
test('A densidade só é exigida ao passar entre massa e volume',()=>{
 assert.match(nutriente(quantidade(100,'L'),mm,'n').motivo,/litros sem densidade/);
 assert.match(nutriente(quantidade(100,'kg'),mv,'n').motivo,/quilos sem densidade/);
 aprox(nutriente(quantidade(100,'L'),{...mm,dens:1.2},'n').v,7.2);     // 100 L × 1,2 kg/L × 6 %
 aprox(nutriente(quantidade(120,'kg'),{...mv,dens:1.2},'n').v,6);       // 120 kg ÷ 1,2 kg/L × 6 g/100 mL
 assert.match(nutriente(quantidade(100,'L'),{...mm,dens:0},'n').motivo,/sem densidade/);
});
test('Nunca se assume 1 L = 1 kg nem a base do teor',()=>{
 assert.match(nutriente(quantidade(10,'L'),{n:6,dens:1},'n').motivo,/sem base/);   // base em falta, mesmo com densidade
 assert.match(nutriente(quantidade(10,'kg'),{n:6},'n').motivo,/sem base/);
 assert.match(nutriente(quantidade(10,'L'),{teor:'m/m'},'n').motivo,/sem teor/);
 assert.equal(porHectare(10,'L',0),null);
});
test('Excelis (sem densidade nem base documentadas): nada é calculado, com o motivo',()=>{
 const excelis={n:6,p:3,k:10};
 for(const un of ['L/ha','kg/ha','L','kg'])assert.ok(calcular({qtd:20,un},'n',excelis,1).motivo);
 assert.equal(calcular({qtd:20,un:'L/ha'},'n',excelis,1).ha,null);
});
test('Quantidade total e dose por hectare não se confundem',()=>{
 const t=calcular({qtd:100,un:'L'},'n',mv,2);                // 100 L no total, em 2 ha
 assert.equal(t.total,6);assert.equal(t.ha,3);
 const h=calcular({qtd:100,un:'L/ha'},'n',mv,2);             // 100 L por ha, em 2 ha
 assert.equal(h.ha,6);assert.equal(h.total,12);
 assert.equal(calcular({qtd:100,un:'L'},'n',mv,0).ha,null);   // total sem área: não há kg/ha
 assert.equal(calcular({qtd:100,un:'L'},'n',mv,0).total,6);
});
test('Sem unidade registada, o valor fica de fora',()=>{
 assert.equal(calcular({qtd:10},'n',mm,1).motivo,'unidade não registada');
 assert.match(calcular({qtd:10,un:'barris'},'n',mm,1).motivo,/desconhecida/);
 assert.equal(calcular({qtd:10,un:'kg/ha',n:2},'n',mm,1).ha,2);   // valor escrito à mão manda
});
test('A unidade lê-se da nota só se a quantidade já for por hectare',()=>{
 const nota='20 L na parcela (1,02 ha).';
 assert.equal(unidadeDaNota({qtd:19.6,notas:nota}),'L/ha');
 assert.equal(unidadeDaNota({qtd:20,notas:nota}),null);          // quantidade não normalizada: não se atribui
 assert.equal(unidadeDaNota({qtd:4.9,notas:'5 kg na parcela (1,02 ha).'}),'kg/ha');
 assert.equal(unidadeDaNota({qtd:2.73,notas:'5 L no total, repartidos pelos Montes Claros (1,15 ha) e pelo Torneiro (0,68 ha) como vem na folha.'}),'L/ha');
 assert.equal(unidadeDaNota({qtd:5,notas:'sem número'}),null);
 assert.deepEqual(unidadeEfetiva({qtd:19.6,un:'kg/ha',notas:nota}),{un:'kg/ha',origem:'registo'});   // a unidade do registo manda
 assert.equal(unidadeEfetiva({qtd:19.6,notas:nota}).origem,'nota');
});
test('Balanço: totais não se multiplicam pela área e as exclusões trazem o motivo',()=>{
 const area=id=>({a:2,b:3})[id];
 const linhas=[
  {parcela:'a',data:'2023-06-01',qtd:100,un:'L'},                 // 100 L no total → 6 kg
  {parcela:'b',data:'2023-06-01',qtd:100,un:'L/ha'},              // 100 L/ha × 3 ha → 18 kg
  {parcela:'a',data:'2023-06-02',qtd:50},                          // sem unidade
  {parcela:'b',data:'2023-06-02',qtd:10,un:'kg'}];                 // quilos com teor m/v, sem densidade
 const b=balancoAdubacao(linhas,['n'],area,(r,k)=>calcular(r,k,mv,area(r.parcela)));
 assert.equal(b.valores.n.kg,24);assert.equal(b.valores.n.n,2);assert.equal(b.valores.n.faltam,2);
 assert.equal(b.valores.n.ha,24/5);assert.equal(b.valores.n.parcial,true);
 assert.deepEqual(b.valores.n.motivos,{'unidade não registada':1,'quilos sem densidade (teor m/v)':1});
});
test('Frase: dose por hectare é inequívoca; o resto pede confirmação',()=>{
 assert.deepEqual(quantidadeDitada({kgHa:20,kg:20}),{qtd:20,un:'kg/ha'});
 assert.deepEqual(quantidadeDitada({lHa:50,parcelas:3}),{qtd:50,un:'L/ha'});
 assert.deepEqual(quantidadeDitada({litros:100,total:true,parcelas:1}),{qtd:100,un:'L'});
 assert.match(quantidadeDitada({kg:20,parcelas:1}).pedir,/por hectare ou no total/);        // valor solto
 assert.equal(quantidadeDitada({kg:20,parcelas:1}).un,undefined);
 assert.match(quantidadeDitada({kg:20,total:true,parcelas:2}).pedir,/repartido/);          // total para várias parcelas
 assert.match(quantidadeDitada({kgHa:20,kg:20,total:true,parcelas:1}).pedir,/hectare ou no total/);
 assert.match(quantidadeDitada({kgHa:20,litros:5}).pedir,/mais do que um valor/);
 assert.deepEqual(quantidadeDitada({}),{});
});
