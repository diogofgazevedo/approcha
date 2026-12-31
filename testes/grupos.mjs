// node --test testes/grupos.mjs — nenhum teste fica de fora dos grupos, e o GitHub corre os quatro.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,existsSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {GRUPOS,AUXILIARES,grupo,saida} from './grupo.mjs';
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
test('Só passa quem acaba com o código 0: um código diferente ou um sinal (SIGTERM) reprovam o grupo',async()=>{
 const d=mkdtempSync(path.join(tmpdir(),'grupos-')),diz=[],log=console.log,f=(n,c)=>{const p=path.join(d,n);writeFileSync(p,c);return p};
 const bom=f('bom.cjs','process.exit(0)'),mau=f('mau.cjs','process.exit(3)'),morto=f('morto.cjs',"process.kill(process.pid,'SIGTERM');setInterval(()=>{},1000)");
 console.log=t=>diz.push(t);
 try{
  for(const[L,falhas,codigo]of[[[bom],[],0],[[mau],[mau],1],[[morto],[morto],1],[[morto,mau,bom],[morto,mau],1]]){
   const r=await grupo('ensaio','',L);assert.deepEqual(r,{n:L.length,falhas});assert.equal(saida([r]),codigo);
   assert.equal(saida([{n:1,falhas:[]},r]),codigo,'um grupo mau reprova o conjunto');}
 }finally{console.log=log;rmSync(d,{recursive:true,force:true})}
 const t=diz.join('\n');assert.match(t,/^ok +ensaio · \S*bom\.cjs/m);assert.match(t,/^FALHOU ensaio · \S*mau\.cjs .*código 3$/m);assert.match(t,/^FALHOU ensaio · \S*morto\.cjs .*interrompido por SIGTERM$/m);
});
