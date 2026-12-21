// Cruzamento das leituras (aparelho × IA): confiança elevada só nas coincidências, respeitando unidades, bases e formas.
import test from 'node:test';import assert from 'node:assert/strict';
import {lerTexto,consolidar,montarFicha} from '../js/rotulo_ler.js';
import {cruzar,validarJSON,fichaDeJSON,juntarFichas,composicao,CAMPOS_JSON} from '../js/cruzar.js';
const f=t=>montarFicha(consolidar([lerTexto(t)]));
const x=(a,b)=>cruzar(f(a),b==null?null:f(b)).campos;

test('só o que coincide tem confiança elevada; um só motor fica a confirmar; valores diferentes não se escolhem',()=>{
 const c=x('Composição (% p/p)\nAzoto (N) total 9 %\nBoro (B) 0,1 %\nÓxido de cálcio (CaO) 12 %','Composição (% p/p)\nAzoto (N) total 9,0 %\nÓxido de cálcio (CaO) 21 %\nZinco (Zn) 0,5 %');
 assert.deepEqual([c.n.estado,c.n.origem],['ok','ambos']);
 assert.deepEqual([c.b.estado,c.b.origem],['duvidoso','local']);assert.deepEqual([c.zn.estado,c.zn.origem],['duvidoso','ia']);
 assert.equal(c.ca.origem,'diverge');assert.equal(c.ca.valor,'');assert.equal(c.ca.opcoes.local.valor,12);assert.equal(c.ca.opcoes.ia.valor,21);
 assert.equal(c.comp.estado,'duvidoso');assert.match(c.comp.valor,/9 % N/);assert.doesNotMatch(c.comp.valor,/CaO/);
});
test('sem IA não há confiança elevada',()=>{const c=x('Azoto (N) total 9 %');assert.deepEqual([c.n.estado,c.n.origem],['duvidoso','local'])});
test('bases e formas químicas diferentes não coincidem',()=>{
 assert.equal(x('Azoto (N) total 9 % p/p','Azoto (N) total 9 % p/v').n.origem,'diverge');
 assert.equal(x('Óxido de potássio (K2O) 6 %','Óxido de potássio (K2O) solúvel em água 6 %').k.origem,'diverge');
 assert.equal(x('Azoto (N) total 9 %','Azoto (N) total 9 % p/p').n.estado,'duvidoso');   // base só numa leitura
 assert.equal(x('Óxido de potássio (K2O) solúvel em água 6 %','Óxido de potássio (K2O) solúvel em água 6 %').k.estado,'ok');
 assert.equal(x('Zinco (Zn) 0,5 g/L','Zinco (Zn) 0,05 % m/v').zn.estado,'ok');   // mesma base, outra escala
});
test('coincidência com aviso agronómico não passa a certa',()=>{assert.equal(x('Zinco (Zn) 85 %','Zinco (Zn) 85 %').zn.estado,'duvidoso')});
test('JSON: rejeita cortado, inválido e campos a mais; ignora valores sem excerto coerente',()=>{
 const base=Object.fromEntries(CAMPOS_JSON.map(c=>[c,null]));
 assert.match(validarJSON('{}','length').erro,/cortada/);assert.match(validarJSON('abc','stop').erro,/inválido/);
 assert.ok(validarJSON(JSON.stringify({...base,outro:1}),'stop').erro);assert.ok(validarJSON(JSON.stringify({...base,n:{valor:9}}),'stop').erro);
 const v=validarJSON('```json\n'+JSON.stringify({...base,n:{valor:'9',unidade:'%',excerto:'9 % Azoto (N) total'},p:{valor:'3',unidade:'%',excerto:'Fósforo'},densidade:{valor:'1,46',unidade:'',excerto:'Densidade: 1,46'}})+'\n```','stop');
 const fi=fichaDeJSON(v.o);assert.equal(fi.campos.n.valor,9);assert.equal(fi.campos.p,undefined);assert.equal(fi.campos.dens.valor,1.46);assert.equal(fi.avisos.length,1);
 const c=cruzar(f('Azoto (N) total 9 %'),fi).campos;assert.equal(c.n.estado,'ok');assert.equal(c.dens.origem,'ia');
 const j=juntarFichas([fi,fichaDeJSON({...base,n:{valor:'8',unidade:'%',excerto:'Azoto total 8 %'}})]);assert.equal(j.campos.n.valor,'');
});
test('composição só com os valores finais lidos',()=>{const fi=f('Azoto (N) total 9 %\nÓxido de potássio (K2O) 3 %');assert.equal(composicao(fi.campos,{n:9,k:4}),'9 % N')});
