// Catálogo de fertilizantes: correspondência com o rótulo, comparação de teores e importação idempotente.
// Usa dados/catalogo_fertilizantes.json (357 fontes documentais) e texto de rótulo sintético, sem Tesseract real.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {preparar,sugerir,comparar,teorDaFonte,planear,aplicar,reverterDocs,hashFonte,normalizar} from '../js/catalogo.js';
import {lerTexto,consolidar,montarFicha} from '../js/rotulo_ler.js';

const dados=JSON.parse(readFileSync(new URL('../dados/catalogo_fertilizantes.json',import.meta.url),'utf8'));
const F=preparar(dados);
const ref=n=>F.find(f=>f.referencia===n);

test('O catálogo tem o conteúdo anunciado e as fontes com valores distintos ficam para rever',()=>{
 assert.equal(F.length,357);assert.equal(F.flatMap(x=>x.teores).length,1295);
 assert.equal(F.reduce((n,x)=>n+x.rever.length,0),63);assert.equal(F.filter(x=>x.rever.length).length,39);
 assert.throws(()=>preparar({fontes:[F[0],F[0]]}));
 assert.ok(F.every(f=>f.estadoImportacao==='pendente'));
});
test('Nomes: 213, 213-S e 213 Leñosos nunca se agregam; só texto sem nome não dá candidatos',()=>{
 for(const [t,n] of [['RENOVATION FUERZA MÁXIMA 213','Renovation Fuerza Máxima 213'],['Renovation fuerza maxima 213 LEÑOSOS','Renovation Fuerza Máxima 213-Leñosos'],['Renovation fuerza maxima 213 S','Renovation Fuerza Máxima 213-S'],['Seactiv Elite','SEACTIV ELITE']])
  assert.equal(sugerir(F,t)[0].fonte.referencia,n);
 assert.deepEqual(sugerir(F,'8-5-12'),[]);assert.deepEqual(sugerir(F,''),[]);
 assert.deepEqual(sugerir(F,'EKOL RETENUE 0 23 15 MgO 11'),[]);                                  // nutrientes sozinhos não escolhem produtos
 assert.equal(sugerir(F,'Renovation Fuerza Maxima 213',{mercado:'PT'}).length,0);               // filtro de mercado exato
 assert.equal(sugerir(F,'Seactiv Elite',{marca:'compo expert'}).every(r=>r.fonte.marca==='COMPO EXPERT'),true);
});
test('Teores: vírgulas decimais do rótulo, diferenças, só-rótulo e só-catálogo',()=>{
 const f=F.find(x=>x.referencia==='Duramon Liquido Unica 15-5-5-Neutro');
 const l=montarFicha(consolidar([lerTexto('DURAMON LIQUIDO UNICA\nAzoto (N) total 15,0 %\nZinco (Zn) 0,085 %\nBoro (B) 0,2 %')]));
 const t=Object.fromEntries(Object.entries(l.campos).filter(([,c])=>typeof c.valor==='number').map(([k,c])=>[k,c.valor]));
 const c=Object.fromEntries(comparar(t,f).map(x=>[x.nutriente,x]));
 assert.equal(c.N.estado,'igual');assert.equal(c.Zn.estado,'igual');assert.equal(c.B.estado,'so_rotulo');assert.equal(c.Mn.estado,'so_catalogo');
 assert.equal(comparar({n:12},f).find(x=>x.nutriente==='N').estado,'diferente');
});
test('Sugestão de teor: um valor único sugere (a confirmar); vários valores não se escolhem; ausente ≠ zero; Mg ≠ MgO',()=>{
 const f=F.find(x=>x.referencia==='Duramon Liquido Unica 15-5-5-Neutro');
 assert.equal(teorDaFonte(f,'n').valor,15);assert.equal(teorDaFonte(f,'n').estado,'duvidoso');assert.match(teorDaFonte(f,'n').nota,/L51/);
 assert.equal(teorDaFonte(f,'ca'),null);                                                       // nutriente ausente: não é 0
 const v={marca:'X',referencia:'Y',teores:[{nutriente:'N',percentagem:5,localizacao:'L1',indicacao:'a'},{nutriente:'N',percentagem:9,localizacao:'L2',indicacao:'b'},{nutriente:'MgO',percentagem:0,localizacao:'L3',indicacao:'c'}]};
 assert.equal(teorDaFonte(v,'n').estado,'contraditorio');assert.deepEqual(teorDaFonte(v,'n').varios,[5,9]);assert.equal(teorDaFonte(v,'n').valor,'');
 assert.equal(teorDaFonte(v,'mg').valor,0);                                                    // zero explícito é zero
 const m=F.find(x=>x.teores.some(t=>t.nutriente==='Mg'));assert.ok(m);
 const c=comparar({mg:3},m);assert.equal(c.find(x=>x.nutriente==='Mg').campo,null);          // Mg (elemento) não é MgO
 assert.ok(!c.find(x=>x.nutriente==='MgO')?.estado.startsWith('igual'));
 const so={...m,teores:[{nutriente:'S',percentagem:10,localizacao:'L1',indicacao:'S 10%'}]};assert.equal(teorDaFonte(so,'so3'),null);   // S não é SO3
});
test('Importação: simulação, segunda corrida sem duplicados, alteração com versão anterior, validadas e repetidas preservadas',()=>{
 const ex=new Map();
 const p1=planear(dados.fontes,ex,{lote:'L1',quando:'2026-12-21'});
 assert.equal(p1.novos.length,357);assert.equal(p1.iguais.length+p1.atualizar.length+p1.repetidos.length+p1.preservados.length+p1.invalidos.length,0);
 for(const d of p1.novos)ex.set(d.id,d);
 const p2=planear(dados.fontes,ex,{lote:'L2',quando:'2026-12-22'});
 assert.equal(p2.novos.length,0);assert.equal(p2.atualizar.length,0);assert.equal(p2.iguais.length,357);   // idempotente
 const mud=dados.fontes.map((f,i)=>i===0?{...f,consulta:'2027-01-01'}:f);
 const id0=dados.fontes[0].id;ex.get(id0).revisao='validado';
 assert.equal(planear(mud,ex,{lote:'L3'}).preservados.length,1);                                     // validada pelo utilizador: intacta
 delete ex.get(id0).revisao;
 const p3=planear(mud,ex,{lote:'L3',quando:'x'});assert.equal(p3.atualizar.length,1);assert.equal(p3.atualizar[0].v,2);assert.equal(p3.atualizar[0].anterior.consulta,dados.fontes[0].consulta);
 const rep=planear([...dados.fontes.slice(0,2),{...dados.fontes[1],id:'outroid'}],new Map(),{lote:'L'});
 assert.equal(rep.repetidos.length,1);assert.equal(rep.novos.length,2);                              // mesma URL, outro id
 assert.equal(planear([{...dados.fontes[0],mercado:'XX'}],new Map(),{}).invalidos.length,1);
 assert.notEqual(hashFonte(dados.fontes[0]),hashFonte(mud[0]));
});
test('Importação com falha a meio repõe o que escreveu; desfazer um lote restaura as versões anteriores',async()=>{
 const base=new Map(),db=new Map();
 const esc=async l=>{for(const d of l)db.set(d.id,d)},apag=async id=>{db.delete(id)};
 const p=planear(dados.fontes.slice(0,60),base,{lote:'A',quando:'1'});
 let n=0;await assert.rejects(()=>aplicar(p,{escrever:async l=>{if(++n===2)throw Error('rede');await esc(l)},apagar:apag}),/rede/);
 assert.equal(db.size,0);                                                                          // nada ficou a meio
 await aplicar(p,{escrever:esc,apagar:apag});assert.equal(db.size,60);
 const mud=dados.fontes.slice(0,60).map((f,i)=>i<3?{...f,consulta:'2030-01-01'}:f);
 const p2=planear(mud,new Map(db),{lote:'B',quando:'2'});assert.equal(p2.atualizar.length,3);
 await aplicar(p2,{escrever:esc,apagar:apag});assert.equal(db.get(dados.fontes[0].id).v,2);
 await reverterDocs(p2.atualizar,{escrever:esc,apagar:apag});assert.equal(db.get(dados.fontes[0].id).v,1);assert.equal(db.size,60);
 await reverterDocs(p.novos,{escrever:esc,apagar:apag});assert.equal(db.size,0);
});
