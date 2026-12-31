// Execução local com Node 22.12 ou posterior, sem instalar dependências.
import test from 'node:test';
import assert from 'node:assert/strict';
import {aVista,fotoPainel,fasePainel,destaques,tempoCompacto,faixaEpoca} from '../js/epocas.js';

const d=m=>'2026-'+m;
const fase=(dia,marcos,prods)=>fasePainel(d(dia),marcos,prods).nome;
const lote=(dia,kg,preco,parcela='p1')=>({data:d(dia),kg,preco,parcela});
test('Cinco épocas, incluindo a viragem do ano',()=>{
 for(const [dia,nome] of Object.entries({'01-01':'Inverno','03-04':'Inverno','03-05':'Primavera','05-31':'Primavera','06-01':'Verão','08-19':'Verão','08-20':'Colheita','09-09':'Colheita','09-10':'Pós-colheita','10-14':'Pós-colheita','10-15':'Inverno','12-31':'Inverno'}))
  assert.equal(fase(dia),nome,dia);
 assert.equal(fasePainel('2028-02-29').nome,'Inverno');
 assert.throws(()=>fase('02-29'),/inválida/);
});
test('Marcos observados e início do frio configurável',()=>{
 const marcos={pv:d('02-21'),ff:d('06-03'),col:d('08-28'),frio:d('10-04'),obs:{pv:true,ff:true,col:true}};
 assert.equal(fase('02-21',marcos),'Primavera');
 assert.equal(fase('06-03',marcos),'Primavera');
 assert.equal(fase('06-04',marcos),'Verão');
 assert.equal(fase('08-20',marcos),'Verão');
 assert.equal(fase('08-28',marcos),'Colheita');
 assert.equal(fase('10-04',marcos),'Inverno');
 assert.equal(fasePainel(d('04-01'),{pf:d('02-30'),obs:{pf:true}}).obs.pf,false);
});
test('Uma data de referência não é uma observação',()=>{
 const c=destaques({hoje:d('04-11')});
 assert.equal(c.linhas[0].nota,'Data de referência');
 assert.equal(c.linhas[1].valor,'—');
 const marcos={pf:d('04-08'),obs:{pf:true}};
 assert.equal(destaques({hoje:d('04-11'),marcos}).linhas[0].valor,'Plena floração');
});
test('Antecipação por registo, sem incluir outros anos ou lançamentos futuros',()=>{
 const P=[lote('08-10',200),lote('08-28',500),lote('07-05',-2),lote('07-13',0),{data:'2025-08-25',kg:600}];
 assert.equal(fase('08-09',{},P),'Verão');
 assert.equal(fase('08-12',{},P),'Colheita');
 assert.equal(fase('09-04',{},P),'Colheita');
 assert.equal(fase('09-05',{},P),'Pós-colheita');
 assert.equal(destaques({hoje:d('08-12'),producoes:P}).linhas[1].valor,'200 kg');
 assert.equal(fasePainel(d('08-12'),{col:d('08-08'),obs:{col:true}},P).col,d('08-08'));
});
test('As entradas tardias prolongam o destaque da apanha',()=>{
 const P=[lote('08-21',200),lote('10-13',10)];
 assert.equal(fase('10-15',{},P),'Colheita');
 assert.equal(fase('10-21',{},P),'Inverno');
});
test('A receita parcial exclui preços em branco e aceita zero explícito',()=>{
 const P=[lote('08-12',50,null),lote('08-13',100,'0,60'),lote('08-13',10,0,'p2'),lote('08-14',20,'')];
 const {linhas:[kg,parcelas,valor]}=destaques({hoje:d('09-24'),producoes:P,nParcelas:4});
 assert.equal(kg.valor,'180 kg');
 assert.equal(parcelas.valor,'2');
 assert.equal(valor.nome,'Receita parcial');
 assert.equal(valor.valor,'60 €');
 assert.equal(valor.nota,'2 de 4 lotes com preço');
 assert.equal(destaques({hoje:d('09-24'),producoes:P.slice(0,1)}).linhas[2].valor,'—');
});
test('Precipitação parcial, medição de zero e leitura direta do mesmo dia',()=>{
 const hoje='2027-01-03';
 const chuva=meteo=>destaques({hoje,meteo}).linhas[1];
 assert.equal(chuva([]).valor,'—');
 assert.equal(chuva([{data:hoje,chuva:0}]).valor,'0 mm');
 const r=chuva([{data:hoje,chuva:2},{data:hoje,chuva:3},{data:'2026-12-30',chuva:4},{data:'2026-12-31',chuva:null}]);
 assert.equal(r.valor,'7 mm');
 assert.equal(r.nota,'Parcial · 2 de 7 dias');
});
test('Inverno sem frio conhecido e filtro dos trabalhos de poda',()=>{
 const hoje=d('12-05'),t={tipo:'Poda',estado:'Planeado'};
 const trabalhos=[{...t,data:d('12-04')},{...t,data:d('12-06'),estado:'Realizado'},{...t,data:d('12-10')}];
 const a=destaques({hoje,trabalhos});
 assert.equal(a.linhas[0].valor,'—');
 assert.equal(a.linhas[2].valor,'10/12');
 assert.equal(destaques({hoje,frio:0}).linhas[0].valor,'0 h');
});
test('Verão só usa medições deste ano até ao dia de consulta',()=>{
 const hoje=d('06-05'),regas=[{data:'2025-08-01'},{data:d('06-06')}];
 const calibres=[{data:d('06-01'),parcela:'a'},{data:d('06-01'),parcela:'a'}];
 const {linhas}=destaques({hoje,regas,calibres});
 assert.equal(linhas[0].valor,'—');
 assert.equal(linhas[1].valor,'01/06');
 assert.equal(linhas[1].nota,'1 parcela');
});
test('Textos de utilizador, leituras antigas e temperatura negativa',()=>{
 const html=tempoCompacto({hoje:d('12-06'),nome:'<nome>',estacoes:[],est:{nome:'<b>X</b>'},o:{dia:d('12-05'),t:-1.6},idade:560});
 assert.match(html,/&lt;nome&gt;/);
 assert.match(html,/&lt;b&gt;X/);
 assert.match(html,/-1,6/);
 assert.match(html,/desatualizada/);
 assert.doesNotMatch(html,/Chuva hoje/);
 assert.match(faixaEpoca(destaques({hoje:d('12-06')})),/href="#frio"/);
});
test('Capas sazonais seguem a fenologia, a produção e o reinício do ciclo',()=>{
 const foto=(dia,m,l)=>fotoPainel(d(dia),fasePainel(d(dia),m,l));
 for(const [dia,nome] of Object.entries({'01-01':'inverno','03-10':'gomos','04-01':'fim','04-26':'frutinho','05-18':'jovem','06-12':'tres','08-01':'pera','08-21':'carga','09-30':'linhas','12-01':'inverno'}))assert.equal(foto(dia),nome);
 assert.equal(foto('03-19',{fi:d('03-18'),obs:{fi:true}}),'fim');
 assert.equal(foto('08-08',{},[lote('08-07',120,1)]),'carga');
});

test('Painel: um risco em atenção ou alto fica à vista; sem risco vai para «Ver mais»',()=>{assert.equal(aVista('riscos',true),true);assert.equal(aVista('riscos',false),false);assert.ok(aVista('agenda')&&aVista('previsao'));assert.equal(aVista('epoca',true),false)});
