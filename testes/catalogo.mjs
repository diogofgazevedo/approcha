// Catálogo de fertilizantes: correspondência com o rótulo, comparação de teores e importação idempotente.
// Usa dados/catalogo_fertilizantes.json (357 fontes documentais) e texto de rótulo sintético, sem Tesseract real.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {preparar,sugerir,comparar,teorDaFonte,planear,aplicar,reverterDocs,hashFonte,normalizar,aplicarAcao,equivalentes,fichaParaFonte,alvoDeFicha,enriquecer,formulacao,valoresNutriente,nutrientesARever} from '../js/catalogo.js';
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

const fonte=(id,ref,teores,extra={})=>({id,marca:'Marca',mercado:'ES',referencia:ref,url:'https://x.y/'+id,teores:teores.map(([nutriente,percentagem,indicacao='',estado])=>({nutriente,percentagem,localizacao:'L1',indicacao,...(estado?{estado}:{})})),...extra});
const P=(...f)=>preparar({fontes:f});

test('Gestão: validar, corrigir e rejeitar fontes e teores, com histórico e sem mexer no original',()=>{
 const d=fonte('a','Alfa',[['N',10],['N',12],['K2O',5]]);
 const v=aplicarAcao(d,{tipo:'fonte',op:'validar'},'t1');
 assert.equal(v.revisao,'validada');assert.equal(d.revisao,undefined);assert.equal(v.historico.length,1);assert.equal(v.historico[0].acao,'validar');
 const c=aplicarAcao(v,{tipo:'teor',op:'corrigir',idx:1,valor:'11,5',nota:'rótulo'},'t2');
 assert.equal(c.teores[1].percentagem,11.5);assert.equal(c.teores[1].percentagemOriginal,12);assert.equal(c.teores[1].estado,'corrigido');
 assert.equal(c.historico.at(-1).de,12);assert.equal(c.historico.at(-1).para,11.5);assert.equal(c.historico.at(-1).nota,'rótulo');
 const r=aplicarAcao(c,{tipo:'teor',op:'rejeitar',idx:0},'t3');assert.equal(r.teores[0].estado,'rejeitado');
 assert.deepEqual(r.rever,[]);                                                                    // 10 rejeitado, 11,5 corrigido: já não há dúvida
 assert.equal(aplicarAcao(d,{tipo:'fonte',op:'corrigir',campo:'marca',valor:'Beta'}).marca,'Beta');
 assert.throws(()=>aplicarAcao(d,{tipo:'fonte',op:'corrigir',campo:'mercado',valor:'FR'}));
 assert.throws(()=>aplicarAcao(d,{tipo:'teor',op:'corrigir',idx:0,valor:'abc'}));
 assert.throws(()=>aplicarAcao(d,{tipo:'teor',op:'corrigir',idx:0,valor:'101'}));
 assert.equal(aplicarAcao(r,{tipo:'teor',op:'corrigir',idx:2,valor:'0'}).teores[2].percentagem,0);   // zero explícito
 assert.equal(aplicarAcao(v,{tipo:'fonte',op:'reabrir'}).revisao,undefined);
 // qualquer ação protege o documento de uma nova importação
 const ex=new Map([['a',{...d,revisao:'em revisão',hash:'x'}]]);
 assert.equal(planear([{...d,consulta:'2030-01-01',marca:'Marca',mercado:'ES'}],ex,{}).preservados.length,1);
 const reab=new Map([['a',aplicarAcao({...d,hash:'x'},{tipo:'teor',op:'corrigir',idx:0,valor:'11'})]]);delete reab.get('a').revisao;
 assert.equal(planear([{...d,consulta:'2030-01-01'}],reab,{}).preservados.length,1);          // correções nunca se perdem, mesmo reaberta
});
test('Teores rejeitados e fontes rejeitadas não contam; validados resolvem os valores em conflito',()=>{
 const [f]=P(fonte('a','Alfa',[['N',10],['N',12]]));
 assert.deepEqual(f.rever,['N']);
 const [g]=P(aplicarAcao(f,{tipo:'teor',op:'validar',idx:1}));assert.deepEqual(valoresNutriente(g,'N').valores,[12]);assert.deepEqual(g.rever,[]);
 const [h]=P(aplicarAcao(f,{tipo:'teor',op:'rejeitar',idx:0}));assert.deepEqual(valoresNutriente(h,'N').valores,[12]);
 const rej=P(aplicarAcao(fonte('b','Beta Forte',[['N',5]]),{tipo:'fonte',op:'rejeitar'}));
 assert.equal(sugerir(rej,'Beta Forte').length,0);assert.equal(sugerir(rej,'Beta Forte',{incluirRejeitadas:true}).length,1);
 assert.equal(equivalentes(rej,{N:5}).length,0);
});
test('Composição como critério secundário: nome manda; desempata por teores, base m/v com densidade e formulação',()=>{
 const A=P(fonte('a','Nutri Plus',[['N',12],['K2O',5]]),fonte('b','Nutri Plus',[['N',20],['K2O',10]]));
 assert.equal(sugerir(A,'NUTRI PLUS',{teores:{n:12,k:5}})[0].fonte.id,'a');
 assert.equal(sugerir(A,'NUTRI PLUS',{teores:{n:20,k:10}})[0].fonte.id,'b');
 assert.equal(sugerir(A,'NUTRI PLUS',{teores:{n:12}})[0].peso,1);
 assert.equal(sugerir(A,'só 12 5',{teores:{n:12,k:5}}).length,0);                                // nunca só pelos nutrientes
 // rótulo em g/L → % m/v; o catálogo (m/m) só bate com a densidade escrita no rótulo
 const mv=P(fonte('m','Liqui Mix',[['N',6]]));
 const c1=comparar({n:7.2},mv[0],{base:'m/v',dens:1.2}).find(x=>x.nutriente==='N');
 assert.equal(c1.estado,'igual');assert.equal(c1.convertido,6);assert.equal(c1.incerto,false);
 const c2=comparar({n:7.2},mv[0],{base:'m/v'}).find(x=>x.nutriente==='N');assert.equal(c2.estado,'diferente');assert.equal(c2.incerto,true);
 assert.equal(comparar({n:6},mv[0],{base:'m/m'}).find(x=>x.nutriente==='N').estado,'igual');
 const comDens=sugerir([...mv,...P(fonte('n','Liqui Mix',[['N',9]]))],'Liqui Mix',{teores:{n:7.2},base:'m/v',dens:1.2});assert.equal(comDens[0].fonte.id,'m');
 // formulação: penaliza sem excluir
 const L=P(fonte('l','Foliar Max Liquido',[['N',10]]),fonte('s','Foliar Max Granulado',[['N',10]]));
 assert.equal(formulacao(L[0]),'líquido');assert.equal(formulacao(L[1]),'sólido');
 const r=sugerir(L,'Foliar Max',{teores:{n:10},estado:'sólido'});assert.equal(r.length,2);assert.equal(r[0].fonte.id,'s');assert.equal(r.find(x=>x.fonte.id==='l').formulacaoDiferente,true);
 // frações não se confundem com o total
 const fr=P(fonte('f','Frac Mix',[['N',4,'Nitrógeno nítrico 4%'],['N',8,'Nitrógeno (N) total 8%']]));
 assert.deepEqual(valoresNutriente(fr[0],'N').valores,[8]);assert.equal(comparar({n:8},fr[0]).find(x=>x.nutriente==='N').fracoesIgnoradas,true);
 assert.equal(comparar({mg:3},P(fonte('g','G',[['Mg',3]]))[0]).find(x=>x.nutriente==='MgO').estado,'so_rotulo');   // Mg ≠ MgO
});
test('Equivalentes: semelhança por composição, cobertura, sem dado ≠ zero, ambíguo e produtos próprios',()=>{
 const F=P(fonte('a','Igual',[['N',6],['P2O5',3],['K2O',10]]),fonte('b','Perto',[['N',6],['P2O5',3],['K2O',12]]),fonte('c','Longe',[['N',20],['P2O5',20],['K2O',0]]),
  fonte('d','Sem K',[['N',6],['P2O5',3]]),fonte('e','Ambíguo',[['N',6],['P2O5',3],['K2O',8],['K2O',10]]));
 const r=equivalentes(F,{N:6,P2O5:3,K2O:10},{limite:10});
 assert.equal(r[0].fonte.id,'a');assert.equal(r[0].similaridade,1);assert.equal(r[1].fonte.id,'b');assert.ok(r[1].similaridade<1&&r[1].similaridade>.85);
 const d=r.find(x=>x.fonte.id==='d');assert.ok(Math.abs(d.cobertura-2/3)<1e-9);assert.equal(d.diferencas.find(x=>x.nutriente==='K2O').estado,'so_alvo');   // em falta ≠ 0
 const e=r.find(x=>x.fonte.id==='e');assert.equal(e.diferencas.find(x=>x.nutriente==='K2O').estado,'ambiguo');assert.ok(e.cobertura<1);
 assert.ok(r.findIndex(x=>x.fonte.id==='c')>r.findIndex(x=>x.fonte.id==='b'));
 assert.equal(equivalentes(F,{N:6},{excluir:'a'}).some(x=>x.fonte.id==='a'),false);
 assert.deepEqual(equivalentes(F,{}),[]);
 assert.equal(equivalentes(F,{N:6,P2O5:3,K2O:10},{base:'m/v'})[0].aviso.includes('densidade'),true);
 const meu=fichaParaFonte({id:'7',nome:'Meu',n:6,p:3,k:10,teor:'m/m',mg:''});assert.equal(meu.propria,true);assert.deepEqual(alvoDeFicha({n:6,p:3,k:10,mg:'',b:undefined}),{N:6,P2O5:3,K2O:10});
 const x=equivalentes([meu,...F],{N:6,P2O5:3,K2O:10},{limite:3});assert.ok(x.some(y=>y.fonte.propria));
});
test('Enriquecer com um rótulo: sem duplicados, valida o que bate, acrescenta o que falta e nunca guarda imagens',()=>{
 const docs=new Map();const q='2026-12-21T10:00:00Z';
 const dados={nome:'Novo Fert',marca:'Marca X',mercado:'PT',base:'m/m',quando:q,teores:[{campo:'n',valor:12,orig:'Azoto total 12 %'},{campo:'p',valor:0,orig:'P2O5 0 %'}]};
 const a=enriquecer(docs,dados);assert.equal(a.novo,true);assert.equal(a.doc.revisao,'validada');assert.equal(a.doc.url,null);assert.equal(a.doc.origem,'rotulo');
 assert.equal(a.doc.teores.length,2);assert.equal(a.doc.teores[1].percentagem,0);assert.ok(a.doc.teores.every(t=>t.estado==='validado'&&t.base==='m/m'));
 assert.ok(!JSON.stringify(a.doc).match(/blob:|data:image/));
 assert.doesNotThrow(()=>preparar({fontes:[a.doc]}));
 docs.set(a.doc.id,a.doc);
 const b=enriquecer(docs,dados);assert.equal(b.novo,false);assert.equal(b.alterado,false);                    // repetir não duplica nem altera
 const c=enriquecer(docs,{...dados,nome:'novo fert',marca:'MARCA X'});assert.equal(c.alterado,false);assert.equal(c.doc.id,a.doc.id);   // mesmo nome e fabricante: mesma fonte
 const [cat]=[fonte('z','Catálogo Z',[['N',12],['K2O',5],['K2O',7]])];docs.set('z',cat);
 const d=enriquecer(docs,{...dados,nome:'Catálogo Z',catId:'z',teores:[{campo:'n',valor:12},{campo:'k',valor:6},{campo:'zn',valor:.1}]});
 assert.equal(d.confirmados,1);assert.equal(d.diferentes,1);assert.equal(d.acrescentados,1);assert.equal(d.doc.teores.length,5);
 assert.equal(d.doc.teores[0].estado,'validado');assert.match(d.doc.historico.find(h=>h.acao==='acrescentar'&&h.nota).nota,/diferente do catálogo/);
 assert.equal(d.doc.revisao,'em revisão');assert.equal(docs.get('z').teores.length,3);                       // o original não muda
 assert.throws(()=>enriquecer(new Map(),{...dados,mercado:''}),/mercado/);
});
