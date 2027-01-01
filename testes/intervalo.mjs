// node --test testes/intervalo.mjs — intervalo de segurança: o que a DGAV escreve, o que fica no registo e a colheita. Textos reais da DGAV (1-1-2027), registos inventados.
import test from 'node:test';import assert from 'node:assert/strict';
import {lerIS,lerUsos,isLinha,isParcela,isProdutos,isResumo,isRelevante,isColhida,conclusoes,contra,contraria,isTexto,mudancas,copiaUsos} from '../js/intervalo.js';
const SEQ={is:'(*) / -',dose:'- 1500 g/ha',cond:'(*) Deve ser respeitado um período mínimo de 2 dias entre a última aplicação e a colheita da cultura, destinada ao consumo em fresco. Aplicações 2-4 por geração e máximo 8 para o conjunto dos inimigos, por ciclo cultural.'};
const le=(is,cond='',ep='')=>{const o=lerIS({is,cond,ep});return [o.tipo,o.dias,o.epoca]};
test('SEQURA: (*) são 2 dias condicionados ao consumo em fresco, com o texto original',()=>{const o=lerIS(SEQ);assert.deepEqual([o.tipo,o.dias,o.txt],['condicionado',2,'(*) / -']);assert.match(o.nota,/consumo em fresco/)});
test('asterisco sem explicação nunca é zero nem dispensa',()=>{for(const is of ['*','(*) / -','** / -','N.N.* / -','* / 35']){const o=lerIS({is});assert.equal(o.tipo,'desconhecido',is);assert.equal(o.dias,null)}
 assert.equal(lerIS({is:'* / -',cond:'** Aplicar até ao final da floração'}).tipo,'desconhecido','a nota é de outra marca');
 assert.equal(lerIS({is:'* / -',cond:'*O período de reentrada deve ser respeitado em tarefas de mais de 2 horas: 9 dias'}).tipo,'desconhecido')});
test('coberto pela época: dispensa que depende da época',()=>{const c=['condicionado',null,true];
 for(const t of ['* IS coberto pela época de aplicação do produto (até BBCH53).','Aplicar no máximo 4 Kg de cobre/ha/ano. *I.S coberto pela época de aplicação.','*Int.Segurança: Não é necessário devido à época de aplicação. | Se necessário, prosseguir','Melhorar o vingamento. *Coberto pela época de aplicação.'])assert.deepEqual(le('* / -',t),c,t);
 assert.deepEqual(le('(*) / -','(*) Atendendo à época de aplicação, não é necessário estabelecer IS. Não está permitida'),c);
 assert.deepEqual(le('N.N.* / -','* não necessário (coberto pela época de aplicação). | Aplicar em banda'),c);assert.deepEqual(le('** / -','** Aplicar até ao final da floração'),c);
 assert.deepEqual(le('- / -','IS não é necessário devido à época de aplicação. | Efectuar 3 tratamentos'),c);assert.deepEqual(le('- / -','Não necessita IS face à época de aplicação, aplicar antes da floração.'),c)});
test('dispensado só quando a DGAV o diz por extenso',()=>{const d=['dispensado',null,false];
 assert.deepEqual(le('* / -','* Intervalo de Segurança não é necessário dado o fosfato férrico estar incluido no Anexo IV'),d);for(const is of ['n.a. / -','n.a / -','NA / 1','N/A / N/A','Não aplicável. / -','Não aplicável / -'])assert.deepEqual(le(is),d,is)});
test('traço, NP e vazio ficam desconhecidos; «aerossóis» não é IS',()=>{for(const is of ['- / -','- | - / -','NP / -','',null,undefined,'? / -'])assert.equal(lerIS({is}).tipo,'desconhecido',String(is));
 assert.equal(le('- / -','2 a 3 dispensadores/aerossóis por ha')[0],'desconhecido');assert.equal(le('- / -','devem ser respeitados o intervalo de segurança e o número de aplicações | (*) Utilizar o volume')[0],'desconhecido')});
test('números: dias, horas e valor com texto',()=>{assert.deepEqual(le('14 / 3 dias após a 3ª aplicação'),['dias',14,false]);assert.deepEqual(le('0 / -'),['dias',0,false]);assert.deepEqual(le('8h / 8h'),['dias',1,false]);assert.deepEqual(le('7 Ar livre / -'),['condicionado',7,false]);
 assert.deepEqual(le('14 / *','*3 dias após a 3ª aplicação e 9 dias após a 4ª aplicação.'),['dias',14,false],'o asterisco é da reentrada');
 assert.deepEqual(le('3* / -','* 7 dias antes da colheita para fresco'),['condicionado',7,false])});
test('vários usos: vale o mais exigente e o que não se sabe não desaparece',()=>{assert.equal(lerUsos([{is:'14'},{is:'- / -'}]).tipo,'desconhecido');const o=lerUsos([{is:'14'},{is:'28'}]);assert.deepEqual([o.tipo,o.dias],['condicionado',28]);assert.equal(lerUsos([{is:'7'},{is:'7'}]).tipo,'dias');assert.equal(lerUsos([]).tipo,'desconhecido')});

const H='2027-08-10',T=(data,produtos,x={})=>({id:'t'+data,data,estado:'Realizado',parcelas:['A','B'],produtos,...x});
test('registo: sem IS é desconhecido, zero escrito à mão é zero',()=>{assert.equal(isLinha({nome:'x'}).certo,false);assert.equal(isLinha({is:''}).certo,false);assert.equal(isLinha({is:'abc'}).certo,false);assert.deepEqual([isLinha({is:0}).dias,isLinha({is:0}).certo],[0,true]);
 assert.equal(isLinha({isTipo:'condicionado'}).certo,false);assert.equal(isLinha({isTipo:'condicionado',isOk:1}).certo,true);assert.equal(isLinha({isTipo:'dispensado'}).certo,true);assert.equal(isTexto(isLinha({isTipo:'desconhecido'})),'por confirmar')});
test('mistura: o desconhecido não se esconde atrás do conhecido',()=>{const r=isParcela([T('2027-08-01',[{nome:'K',is:3},{nome:'D'}],{is:3})],'A',H);assert.deepEqual(r.falta.map(l=>l.p.nome),['D']);assert.equal(r.fim,'2027-08-04');
 const q=isParcela([T('2027-08-01',[{nome:'K',is:14},{nome:'D'}],{is:14})],'A',H);assert.equal(q.fim,'2027-08-15');assert.equal(q.falta.length,1)});
test('parcelas: cada produto só conta onde foi aplicado',()=>{const x=[T('2027-08-05',[{nome:'L',is:28,parcelas:['A']},{nome:'C',is:3,parcelas:['A','B']},{nome:'D',parcelas:['B']}],{is:28})];
 const a=isParcela(x,'A',H),b=isParcela(x,'B',H);assert.equal(a.fim,'2027-09-02');assert.equal(a.falta.length,0);assert.equal(b.fim,'2027-08-08');assert.deepEqual(b.falta.map(l=>l.p.nome),['D'])});
test('parcelas por confirmar contam em todas',()=>{const x=[T('2027-08-05',[{nome:'L',is:28,porConfirmar:true}])];for(const p of 'AB')assert.equal(isParcela(x,p,H).fim,'2027-09-02');assert.equal(isParcela([T('2027-08-05',[{nome:'D'}],{parcelas:[]})],'A',H).falta.length,1)});
test('planeados, futuros, adubos e adjuvantes não contam',()=>{assert.equal(isParcela([T('2027-08-05',[{nome:'D'}],{estado:'Planeado'}),T('2027-08-20',[{nome:'D'}]),T('2027-08-05',[{nome:'Ureia',tp:'adubo'},{nome:'Molhante',tp:'adj'}])],'A',H).falta.length,0)});
test('o aviso é da época até 31 de outubro',()=>{assert.ok(isRelevante('2027-02-10','2027-10-31'));assert.ok(!isRelevante('2027-02-10','2027-11-01'));assert.ok(isRelevante('2026-11-20','2027-09-15'));assert.ok(!isRelevante('2026-10-15','2027-01-01'));assert.ok(isRelevante('',H))});
test('registo antigo com o IS só no tratamento',()=>{const r=isResumo(isProdutos(T('2027-08-05',[{nome:'V'}],{is:21}),H));assert.equal(r.fim,'2027-08-26');assert.equal(r.falta.length,0)});

test('a mudança de data não resolve a incerteza: 31 de outubro, 1 de novembro e anos depois',()=>{const x=[T('2027-10-31',[{nome:'D'}])];
 for(const h of ['2027-10-31','2027-11-01','2028-08-20','2031-01-01']){const r=isParcela(x,'A',h);assert.equal(r.falta.length,1,h);assert.equal(r.falta[0].sazonal,h<'2027-11-01'?true:h<'2028-11-01'&&isRelevante('2027-10-31',h),h)}
 assert.equal(isParcela([T('2027-10-31',[{nome:'C',isTipo:'condicionado'}])],'A','2027-11-01').falta.length,1)});
test('só a colheita dada por concluída, num dia depois do tratamento, deixa a incerteza para trás',()=>{const c=(d,h,L)=>isColhida(d,h,L),F=(ano,data)=>[{ano,data}];
 assert.ok(!c('2027-08-01','2027-12-01',[]),'sem conclusão');assert.ok(!c('2027-09-10','2027-12-01',F(2027,'2027-09-10')),'no mesmo dia do tratamento');assert.ok(!c('2027-10-31','2027-11-01',F(2027,'2027-09-10')),'antes do tratamento');
 assert.ok(!c('2027-08-01','2027-09-01',F(2027,'2027-09-10')),'dia futuro');assert.ok(!c('2027-11-10','2028-02-01',F(2027,'2027-12-01')),'é da campanha seguinte');assert.ok(!c('','2027-12-01',F(2027,'2027-09-10')),'sem data');
 assert.ok(c('2027-08-01','2027-09-11',F(2027,'2027-09-10')));assert.ok(c('2026-08-01','2027-12-01',F(2027,'2027-09-10')),'e as épocas anteriores');
 const x=[T('2027-08-01',[{nome:'D'}])],r=isParcela(x,'A','2027-12-01',{concluidas:F(2027,'2027-09-10')});assert.deepEqual([r.falta.length,r.antigas.length],[0,1]);assert.equal(isParcela(x,'B','2027-12-01').falta.length,1,'a outra parcela não foi concluída');
 assert.equal(isParcela(x,'A','2027-12-01',{entregas:['2027-08-20','2027-09-10']}).falta.length,1,'as entregas não contam')});
test('uma conclusão não vale com entregas depois, num dia futuro ou de outro ano',()=>{const v=(c,e,h='2027-12-01')=>conclusoes(c,e,h).map(x=>x.vale);
 assert.deepEqual(v({2027:'2027-09-10'},['2027-09-10']),[true]);assert.deepEqual(v({2027:'2027-09-10'},['2027-09-12']),[false]);assert.deepEqual(v({2027:'2027-09-10'},[],'2027-09-09'),[false]);assert.deepEqual(v({2026:'2027-09-10',2025:'lixo'},[]),[false,false]);assert.deepEqual(v({2026:'2026-09-10'},['2027-08-20']),[true]);assert.deepEqual(v(undefined,[]),[])});
test('vários usos possíveis: basta um contrariar, e um por saber não esconde os dias do outro',()=>{const d=lerUsos([{is:'14'},{is:'- / -'}]);assert.equal(contra({is:3},d).dias,14);assert.equal(contra({is:14},d),null);
 const q=lerUsos([{is:'14'},{is:'* / -'}]);assert.deepEqual([contra({is:0},q).dias,contra({is:0},q).min],[null,14]);assert.equal(contra({is:3},{...d,incerto:'x'}).t.endsWith('x: vale o uso mais exigente'),true);
 assert.ok(contra({is:7},'nada'));assert.equal(contra({is:7,isOk:1},'nada'),null,'confirmado no rótulo');assert.ok(contra({is:7,isOk:1},'sem'));assert.ok(contra({is:0,isOk:1},lerIS(SEQ)),'a confirmação não passa por cima da DGAV');
 const r=isResumo(isProdutos(T(H,[{nome:'V'}],{is:1}),H,'',()=>lerIS(SEQ)));assert.deepEqual([r.falta.length,r.fim],[1,'2027-08-12'],'também com o IS só no tratamento')});
test('o que se escreveu fica, mas não vale contra a DGAV',()=>{const d=lerIS(SEQ),ep=lerIS({is:'* / -',cond:'*IS coberto pela época de aplicação'}),as=lerIS({is:'* / -'}),n14=lerIS({is:'14 / -'}),tr=lerIS({is:'- / -'}),na=lerIS({is:'n.a. / -'});
 for(const [p,o,mal] of [[{is:0},d,1],[{is:1},d,1],[{is:2},d,0],[{is:3},d,0],[{isTipo:'dispensado'},d,1],[{is:0},ep,1],[{is:0},as,1],[{is:5},as,0],[{is:0},n14,1],[{is:14},n14,0],[{is:0},tr,0],[{is:0},na,0],[{is:0},null,0],[{is:0},'sem',1],[{},d,0],[{isTipo:'condicionado',isOk:1},ep,0]])assert.equal(!!contraria(p,o),!!mal,JSON.stringify([p,o?.txt]));
 const x=[T(H,[{nome:'SEQURA',is:0}])],r=(h,g)=>isParcela(x,'A',h,{dgav:()=>g});
 assert.equal(r(H,d).falta.length,1,'no próprio dia');assert.equal(r(H,d).fim,'2027-08-12');assert.equal(r('2027-08-12',d).falta.length,1);assert.equal(r('2027-08-13',d).falta.length,0,'passaram os 2 dias da DGAV');assert.equal(x[0].produtos[0].is,0);
 for(const h of [H,'2027-08-30','2028-01-01'])for(const g of [as,ep,'sem'])assert.equal(r(h,g).falta.length,1,h+(g.txt||g))});

const c={nome:'SEQURA',id:'AV-1813'},ant={nome:'SEQURA',ini:'Lagarta',dose:1,un:'kg/ha',is:1},U={...SEQ,i:'Lagarta'};
test('repetir: IS, dose, autorização e condições',()=>{const k=(p,o)=>mudancas(p,{hoje:H,...o}).map(x=>x.k);
 assert.deepEqual(k(ant,{c,us:[U]}),['is']);assert.match(mudancas(ant,{c,us:[U],hoje:H})[0].t,/1 dia.*2 dias/);
 assert.deepEqual(k({...ant,is:2},{c,us:[U]}),[]);assert.deepEqual(k({...ant,is:2,dose:3},{c,us:[U],dose:{dose:1.5,un:'kg/ha'}}),['dose']);
 assert.deepEqual(k(ant,{c:null,retirado:'2027-01-01'}),['autorizacao']);assert.deepEqual(k(ant,{c,us:[]}),['autorizacao']);assert.deepEqual(k({...ant,is:2},{c:{...c,lu:'2027-01-31'},us:[U]}),['autorizacao']);
 const g={...ant,is:2,dgav:{usos:copiaUsos([U])}};assert.deepEqual(k(g,{c,us:[U]}),[]);assert.deepEqual(k(g,{c,us:[{...U,cond:U.cond+' Novo.'}]}),['condicoes']);assert.deepEqual(k(g,{c,us:[{...U,n:'2 / 7'}]}),['n']);
 assert.deepEqual(k({nome:'D',ini:'x'},{c,us:[{is:'- / -'}]}),[]);assert.deepEqual(k({nome:'D',ini:'x',is:0},{c,us:[{is:'* / -'}]}),['is'],'um zero antigo não vale por um asterisco')});
