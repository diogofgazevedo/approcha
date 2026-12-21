// Leitor de rótulos (js/rotulo_ler.js): exemplos representativos de texto OCR de fertilizantes sólidos e líquidos.
// Os rótulos são sintéticos (não são de produtos reais); incluem os erros típicos do OCR (P205, K20, vírgulas).
import test from 'node:test';
import assert from 'node:assert/strict';
import {lerTexto,consolidar,montarFicha,decidir,reconstruirLinhas} from '../js/rotulo_ler.js';
import {calcular} from '../js/unidades.js';

const ficha=(...textos)=>{const c=consolidar(textos.map((t,i)=>lerTexto(t,{foto:i})));return {c,...montarFicha(c)}};

const SOLIDO=`ADUBOMAX SOLUB 21
Fertilizante CE · granulado solúvel
Composição (% p/p)
Azoto (N) total 21 %
  Azoto amoniacal (NH4) 21 %
Trióxido de enxofre (SO3) solúvel em água 60 %
Zinco (Zn) 0,5 %
Cont. líquido: 25 kg
Fabricado por COMPO EXPERT`;

const LIQUIDO=`LIQUIFOL 6-3-10
Fertilizante líquido NPK (6-3-10) em suspensão
Azoto (N) total 72 g/L
Pentóxido de fósforo (P205) 36 g/L
Óxido de potássio (K20) 120 g/L
Boro (B) 500 mg/L
Matéria orgânica 8 %
Densidade: 1,20 kg/L   pH (1%): 6-7
Conteúdo líquido 10 L`;

test('Sólido: total e frações separados, base herdada do cabeçalho, estado e embalagem',()=>{
 const f=ficha(SOLIDO),c=f.campos;
 assert.equal(c.n.valor,21);assert.equal(c.n_amon.valor,21);                 // a fração não se soma ao total (não são 42)
 assert.equal(c.n.estado,'ok');assert.equal(c.so3.valor,60);assert.equal(c.zn.valor,.5);
 assert.equal(c.teor.valor,'m/m');assert.equal(c.estado.valor,'sólido');assert.equal(c.emb.valor,'25 kg');
 assert.equal(c.fab.valor,'Compo Expert');assert.equal(c.dens,undefined);   // nunca se assume densidade
 assert.match(c.comp.valor,/21 % N/);
});
test('Líquido: g/L → % m/v sem densidade, original preservado, densidade só se escrita',()=>{
 const c=ficha(LIQUIDO).campos;
 assert.equal(c.n.valor,7.2);assert.equal(c.n.v0,'72');assert.equal(c.n.un0,'g/L');assert.equal(c.n.base,'m/v');
 assert.equal(c.p.valor,3.6);assert.equal(c.k.valor,12);assert.equal(c.b.valor,.05);       // 500 mg/L = 0,05 % m/v
 assert.equal(c.teor.valor,'m/v');assert.equal(c.dens.valor,1.2);assert.equal(c.dens.estado,'ok');
 assert.equal(c.estado.valor,'líquido');assert.equal(c.emb.valor,'10 L');assert.equal(c.ph.valor,'6-7');
 assert.equal(c.morg.valor,8);                                                              // % sem base própria: herdada? não há marca
 assert.equal(c.morg.base,null);
});
test('Título N-P-K coerente com a tabela via densidade escrita; incoerente é contraditório',()=>{
 const f=ficha(LIQUIDO);assert.equal(f.c.itens.find(i=>i.k==='n'&&i.forma==='total').estado,'ok');
 assert.match(f.c.itens.find(i=>i.k==='n'&&i.forma==='total').nota,/coerente com a densidade/);
 const g=ficha(LIQUIDO.replace('Densidade: 1,20 kg/L','').replace('NPK (6-3-10)','NPK (9-3-10)'));
 assert.equal(g.campos.n.estado,'contraditorio');
});
test('Elementos e óxidos nunca se confundem',()=>{
 const a=ficha('Cálcio (Ca) 10 %\nÓxido de cálcio (CaO) 14 %\nMagnésio 3 %');
 assert.equal(a.campos.ca.valor,14);assert.equal(a.soltos.find(i=>i.k==='ca_el').valor,10);
 assert.equal(a.campos.mg,undefined);assert.equal(a.amb[0].k,'mg');assert.match(a.amb[0].nota,/elemento ou o óxido/);
 const b=ficha('Fósforo (P) 5 %\nPotássio (K) 8 %');
 assert.equal(b.campos.p,undefined);assert.equal(b.campos.k,undefined);assert.equal(b.soltos.length,2);
});
test('Só fração de N, sem total: nunca se copia para o total; frações acima do total são contraditórias',()=>{
 const f=ficha('Azoto (N) amoniacal 21 %');
 assert.equal(f.campos.n,undefined);assert.equal(f.campos.n_amon.valor,21);assert.match(f.avisos.join(' '),/total não vem lido/);
 const b=ficha('Azoto total (N) 10 %\nAzoto nítrico 8 %\nAzoto amoniacal 6 %').campos.n;
 assert.equal(b.valor,10);assert.equal(b.estado,'contraditorio');
 const c=ficha('P2O5 total 12 %\nP2O5 solúvel em água 10 %').campos.p;
 assert.equal(c.valor,12);assert.equal(c.estado,'ok');
});
test('Bases e unidades: g/kg, mg/kg, g/100 mL; mistura de bases não escolhe teor',()=>{
 const c=ficha('Ferro (Fe) 50 g/kg\nManganês (Mn) 200 mg/kg\nMolibdénio (Mo) 1 g/100 mL').campos;
 assert.equal(c.fe.valor,5);assert.equal(c.mn.valor,.02);assert.equal(c.mo.valor,1);
 assert.equal(c.teor.estado,'contraditorio');
 assert.equal(ficha('Azoto (N) total 12 %').campos.teor,undefined);                       // % sem base: não se assume m/m
});
test('Várias fotografias: valores iguais confirmam, diferentes são contraditórios',()=>{
 const a=ficha('Azoto (N) total 12 %\nCont. líquido 5 kg','Composição (% p/p)\nAzoto (N) total 12 %\nFósforo (P2O5) 6 %');
 assert.equal(a.campos.n.estado,'ok');assert.equal(a.c.itens.find(i=>i.k==='n').vezes,2);assert.equal(a.campos.p.valor,6);
 const b=ficha('Azoto (N) total 12 %','Azoto (N) total 21 %');
 assert.equal(b.campos.n.estado,'contraditorio');assert.equal(b.c.itens[0].alternativas.length,2);
});
test('Produto existente detetado; ficha confirmada só se substitui com conflito explícito',()=>{
 const ins=[{id:'i1',nome:'Liquifol 6-3-10',fab:'Timac'},{id:'i2',nome:'Outro'}];
 const l=lerTexto(LIQUIDO,{insumos:ins});assert.deepEqual(l.candidatos,['i1']);
 const f=montarFicha(consolidar([l]));
 const d=decidir(f.campos,{n:6,p:'',k:12,estado:'sólido'});
 assert.equal(d.n,'conflito');assert.equal(d.p,'preencher');assert.equal(d.k,'igual');assert.equal(d.estado,'conflito');
});
test('Estado físico contraditório e «conteúdo líquido» não é «líquido»',()=>{
 assert.equal(ficha('Conteúdo líquido 5 kg\nGranulado').campos.estado.valor,'sólido');
 assert.equal(ficha('Líquido\nGranulado').campos.estado.estado,'contraditorio');
});
test('A ficha lida entra nos balanços via unidades.js: m/v em L direto; m/m em L só com densidade',()=>{
 const c=ficha(LIQUIDO).campos,fi={n:c.n.valor,teor:c.teor.valor};
 assert.equal(calcular({qtd:100,un:'L'},'n',fi,1).total,7.2);                              // L × teor/100, sem densidade
 assert.match(calcular({qtd:100,un:'kg'},'n',fi,1).motivo,/quilos sem densidade/);
 assert.ok(Math.abs(calcular({qtd:120,un:'kg'},'n',{...fi,dens:c.dens.valor},1).total-7.2)<1e-9);
});

test('Frações coerentes com o total; fórmula comercial nunca é aceite sozinha e é arredondada',()=>{
 const f=ficha('Azoto total (N) 20,5 %\nAzoto amoniacal 8 %\nAzoto ureico 12,5 %');
 assert.equal(f.campos.n.estado,'ok');assert.match(f.campos.n.nota,/somam o total/);
 const g=ficha('FERTIX 6-3-3\nAzoto (N) 6,2 %\n6-3-3 outra vez');
 assert.equal(g.campos.n.valor,6.2);assert.match(g.campos.n.nota,/arredondada/);
 assert.equal(g.campos.p.deduzido,true);assert.equal(g.campos.p.estado,'duvidoso');assert.equal(g.campos.comp.valor.includes('3 % P'),false);   // só a fórmula: sugestão, não leitura
});
test('Plausibilidade por nutriente e soma; vírgulas ambíguas não se corrigem',()=>{
 const f=ficha('Azoto total (N) 20,5 %\nÓxido de magnésio (MgO) 98 %\nTrióxido de enxofre (SO3) 28 %');
 assert.equal(f.campos.mg.valor,98);assert.notEqual(f.campos.mg.estado,'ok');assert.match(f.campos.mg.nota,/não corrigido|somam/);
 assert.equal(f.campos.n.estado,'ok');                                                          // o aviso fica só no maior valor
 assert.equal(ficha('Azoto total (N) 20,5 %').campos.n.estado,'ok');                              // N total sem frações é válido
 assert.equal(ficha('Azoto total (N) 20 %\nAzoto nítrico 5 %\nAzoto amoniacal 7 %').campos.n.estado,'ok');   // frações parciais: soma ≤ total
 assert.equal(ficha('Azoto total (N) 20 %\nÓxido de potássio (K2O) 60 %\nÓxido de fósforo (P2O5) 30 %').campos.k.estado,'duvidoso');
 assert.equal(ficha('Boro (B) 8 %\nMolibdénio (Mo) 2 %').campos.b.estado,'ok');                  // 8 % B não é «invulgar»
});
test('Elemento ≠ óxido, equivalente fora dos campos, OCR sem subscritos',()=>{
 const f=ficha('Fósforo (P) 12 %\nCálcio (Ca) 10 %\nEnxofre (SO,) 5 %\nÓxido de potássio (K,O) 12 %\nÓxido de potássio (K2O) 10 % equivalente a 8,3 % K');
 assert.equal(f.campos.p,undefined);assert.equal(f.campos.ca,undefined);
 assert.equal(f.campos.so3.valor,5);assert.equal(f.campos.k.valor,12);
});
test('Matéria seca e original distinguem-se',()=>{
 const f=ficha('Matéria orgânica total (s.m.s) 25 %\nPotássio (K2O) 3,63 % p/p (s.m.o.) - 23,6 % p/p (s.m.s.)');
 assert.equal(f.campos.morg.valor,25);assert.match(f.campos.morg.nota,/matéria seca/);
 assert.equal(f.campos.k.valor,3.63);assert.match(f.campos.k.nota,/matéria original/);
});
test('Nome comercial sem catálogo: título, «é um produto», repetição; nada de nutrientes',()=>{
 const t='FOLIAMAX PLUS\nFertilizante líquido\nO Foliamax Plus é um produto líquido de ação rápida.\nFoliamax Plus aplica-se a partir da floração.\nAzoto (N) 10 %';
 const n=lerTexto(t).nomes;assert.equal(n[0].nome.toLowerCase().startsWith('foliamax'),true);assert.ok(n[0].pontos>=3);
 assert.equal(ficha(t).campos.nome.estado,'duvidoso');
 assert.equal(ficha('Composição\nAzoto (N) 10 %\nFertilizante CE').campos.nome,undefined);       // sem título nem nome: não se inventa
});

test('Coordenadas: nomes e valores em blocos separados voltam a juntar-se na mesma linha, sempre a confirmar',()=>{
 const w=(t,x0,y0)=>({t,x0,x1:x0+t.length*10,y0,y1:y0+14,c:90});
 const P=[w('Azoto',10,10),w('(N)',70,10),w('total',110,10),w('4,2',400,11),w('%',440,11),
  w('Óxido',10,40),w('de',70,40),w('potássio',100,40),w('(K2O)',190,40),w('2,8',400,41),w('%',440,41),w('Humidade',10,70)];
 const L=reconstruirLinhas(P);assert.equal(L.length,2);assert.match(L[0],/Azoto \(N\) total\s+4,2 %/);
 const texto='Azoto (N) total\nÓxido de potássio (K2O)\n\n4,2 %\n2,8 %';                  // texto simples: nomes e números separados
 assert.equal(lerTexto(texto).achados.filter(a=>a.fonte==='tabela').length,0);
 const f=montarFicha(consolidar([lerTexto(texto,{extra:L})]));
 assert.equal(f.campos.n.valor,4.2);assert.equal(f.campos.n.estado,'duvidoso');assert.match(f.campos.n.nota,/posição/);
 assert.equal(f.campos.k.valor,2.8);
 const g=montarFicha(consolidar([lerTexto('Azoto (N) total 5 %',{extra:['Azoto (N) total   9 %']})]));
 assert.equal(g.campos.n.valor,5);assert.equal(g.campos.n.estado,'ok');             // a linha simples nunca é contrariada pela reconstruída
});

test('Texto de IA nunca é «certo» sozinho; coincidência com o OCR confirma',()=>{
 const t='Azoto (N) total 6 %\nFósforo (P2O5) 12 %';
 const ia=montarFicha(consolidar([lerTexto(t,{origem:'ia'})])).campos;
 assert.equal(ia.n.estado,'duvidoso');assert.match(ia.n.nota,/IA/);
 const ambos=montarFicha(consolidar([lerTexto(t),lerTexto(t,{origem:'ia',foto:1})])).campos;assert.equal(ambos.n.estado,'ok');
 const dif=montarFicha(consolidar([lerTexto(t),lerTexto('Azoto (N) total 9 %',{origem:'ia',foto:1})])).campos;assert.equal(dif.n.estado,'contraditorio');
});
