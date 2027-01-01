// node --test testes/culturas.mjs — que culturas da DGAV servem à pera Rocha, e o mesmo critério na app e no importador.
import test from 'node:test';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';
import {cultura,serve,soPereira} from '../js/culturas.js';
const CASOS={pereira:['Pereira','PEREIRA',' pereira ','Pereira; Pereira-nashi','Macieira; Pereira','Macieira, Pereira','Macieira e Pereira','Macieira / Pereira','Pereira (Pyrus communis)'],
 grupo:['Pomóideas','Árvores de fruto','Pomares','pomares jovens','Frutos pequenos, frutos secos, pomóideas e prunóideas'],
 outra:['Nespereira','Nespereira-da-europa','Nespereira da Europa','Pereira-nashi','Pereira nashi','Nespereira; Nespereira-da-europa','Macieira','Prunóideas','Pereira-nashi; Nespereira']};
test('cada cultura no seu sítio',()=>{for(const[k,L]of Object.entries(CASOS))for(const c of L)assert.equal(cultura(c),k,c);for(const v of[undefined,null,''])assert.equal(cultura(v),'pereira','sem `c`, o catálogo quer dizer Pereira')});
test('o importador usa o mesmo critério',()=>{const L=Object.values(CASOS).flat(),py=`import json,re,unicodedata
s=open('sync/sifito.py',encoding='utf-8').read();i=s.index('CULT = ');exec(s[i:s.index('FILTROS = ')])
print(json.dumps([serve(c) for c in json.loads(input())]))`,r=spawnSync('python3',['-c',py],{input:JSON.stringify(L),encoding:'utf8'});assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(r.stdout),L.map(c=>serve({c})))});
test('separar os usos não muda o produto original e diz quais eram as outras culturas',()=>{const p={id:'AV-1',usos:[{i:'A',is:'7'},{i:'B',is:'3',c:'Nespereira'},{i:'B',is:'3',c:'Pereira-nashi'}]},antes=structuredClone(p),q=soPereira(p);
 assert.deepEqual([q.usos.length,q.oc],[1,['Nespereira','Pereira-nashi']]);assert.deepEqual(p,antes);assert.deepEqual(soPereira({usos:[{c:'Nespereira'}]}).usos,[]);const s={usos:[{i:'A'}]};assert.equal(soPereira(s),s)});
