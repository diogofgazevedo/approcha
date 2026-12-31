// node --test testes/grupos.mjs — nenhum teste fica de fora dos grupos, e o GitHub corre os quatro.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,existsSync} from 'node:fs';
import {GRUPOS,AUXILIARES} from './grupo.mjs';
const L=Object.values(GRUPOS).flat(),nome=x=>x.split(' ')[0].replace('?','');

test('Cada ficheiro de teste está num só grupo',()=>{
 const soltos=readdirSync('testes').filter(f=>/\.(mjs|cjs|js|py)$/.test(f)&&!AUXILIARES.includes(f)&&!L.some(x=>nome(x)===f));
 assert.deepEqual(soltos,[],'juntar a um grupo em testes/grupo.mjs');
 for(const f of new Set(L.map(nome)))assert.equal(Object.values(GRUPOS).filter(g=>g.some(x=>nome(x)===f)).length,1,f);
 for(const x of L)if(!x.endsWith('?'))assert.ok(existsSync('testes/'+nome(x)),x+' desapareceu');
 for(const f of['rapido.js {db}','rapido.js --supabase {db}','rapido.js {maio} 2026-05-15'])assert.ok(L.includes(f),f);
});
test('O grupo de serviços não precisa de navegador; os outros não têm segredos nem ensaios à base real',()=>{
 for(const x of GRUPOS.servicos)if(existsSync('testes/'+nome(x))&&nome(x)!=='grupos.mjs')assert.ok(!/chromium\.launch/.test(readFileSync('testes/'+nome(x),'utf8')),x+' abre um navegador: mudar de grupo');
 assert.ok(!L.some(x=>/ensaios|base-real|sensores/.test(x)));
});
test('testes.yml corre todos os grupos, sem parar no primeiro erro, e a verificação final exige-os todos',()=>{
 const y=readFileSync('.github/workflows/testes.yml','utf8');
 for(const g of Object.keys(GRUPOS))assert.match(y,new RegExp(`grupo: ${g}\\b`));
 assert.match(y,/fail-fast: false/);assert.match(y,/cancel-in-progress: true/);assert.match(y,/needs: grupo\n\s+if: always\(\)/);assert.match(y,/needs\.grupo\.result[^\n]*= success/);assert.doesNotMatch(y,/continue-on-error|\|\| true/);
});
