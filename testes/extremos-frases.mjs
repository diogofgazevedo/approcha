// node --test testes/extremos-frases.mjs — muitas frases de uma vez (M01 a M12) e a repartição de totais pequenos. Dados inventados.
import{describe}from'node:test';import assert from'node:assert/strict';
import{app,caso,diz,fim,le,tem,al,HOJE}from'./extremo.mjs';
import{dividir}from'../js/partilha.js';
const pad=n=>String(n).padStart(2,'0'),DUR=[15,30,45,60,90,120,180,270,360,480],H=[...Array(96)].map((_,i)=>i*15),hm=(m,s='h')=>pad(Math.floor(m/60)%24)+s+pad(m%60);
const MES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
describe('frases',{concurrency:3},()=>{
caso('M01','todas as horas do dia, aos quartos de hora, dez durações, três formas de dizer',async()=>{
 const p=await app(),C=[];for(const a of H)for(const d of DUR){C.push([`Reguei a Encosta das ${hm(a)} às ${hm(a+d)}`,d,a],[`Abri a rega na Encosta às ${hm(a)} e fechei às ${hm(a+d)}`,d,a],[`Reguei a Encosta das ${hm(a,':')} às ${hm(a+d,':')}`,d,a]);
  if(a+d>=1440)C.push([`Reguei a Encosta das ${hm(a)} às ${hm(a+d)} do dia seguinte`,d,a])}
 const r=await le(p,C.map(c=>c[0])),mau=C.filter(([,d,a],i)=>!(r[i].length===1&&r[i][0].mid==='regas'&&r[i][0].parcela==='p1'&&Math.abs(r[i][0].horas-d/60)<.006&&r[i][0].hora===hm(a,':')));
 assert.equal(mau.length,0,`${mau.length} de ${C.length}: ${mau.slice(0,6).map(c=>c[0]).join(' | ')}`);await fim(p)});
caso('M01b','48 datas com o ano escrito, em números e por extenso',async()=>{
 const p=await app(),C=[],ANO={2025:'dois mil e vinte e cinco',2026:'dois mil e vinte e seis'};for(const y of[2025,2026])for(let m=0;m<12;m++){const d=m+3,iso=`${y}-${pad(m+1)}-${pad(d)}`;C.push([`Podei a Encosta a ${d} de ${MES[m]} de ${y}`,iso],[`Podei a Encosta no dia ${d} de ${MES[m]} de ${ANO[y]}`,iso])}
 assert.equal(C.length,48);const r=await le(p,C.map(c=>c[0])),mau=C.filter(([,d],i)=>!(r[i].length===1&&r[i][0].data===d&&r[i][0].tipo==='Poda'));assert.deepEqual(mau.map(c=>c[0]),[]);await fim(p)});
caso('M02','1 a 150 kg por 2 a 12 parcelas: soma certa e nada negativo',async()=>{
 let n=0;for(const areas of[()=>1,i=>i+1,i=>[.3,2.7,1.1][i%3]])for(let k=2;k<=12;k++)for(let kg=1;kg<=150;kg++)for(const casas of[0,2]){const ids=[...Array(k).keys()],r=dividir(kg,ids,areas,casas);n++;assert.ok(r.every(v=>v>=0),`${kg} por ${k}: ${r}`);assert.equal(Math.round(r.reduce((a,b)=>a+b,0)*100),kg*100)}assert.ok(n>=3300)});
caso('M03','2 kg por quatro parcelas iguais',async()=>{const r=dividir(2,[1,2,3,4],()=>1,0);assert.ok(r.every(v=>v>=0));assert.equal(r.reduce((a,b)=>a+b),2);assert.deepEqual(dividir(2,[1,2,3,4],()=>1),[.5,.5,.5,.5])});
const P2=[{id:'p1',nome:'Encosta',area:1},{id:'p2',nome:'Vale',area:3},{id:'p4',nome:'Vale Novo',area:2},{id:'p5',nome:'Encosta de Cima',area:1}];
caso('M04','«Vale» e «Vale Novo», cada um por si e os dois juntos',async()=>{
 const p=await app({parcelas:P2}),q=(await le(p,['Reguei o Vale Novo 2 horas','Reguei o Vale 2 horas','Reguei o Vale e o Vale Novo 2 horas','Reguei a Encosta de Cima 2 horas','Reguei todas menos o Vale 2 horas','Reguei todas menos o Vale Novo 2 horas'])).map(l=>l.map(x=>x.parcela).sort().join());
 assert.deepEqual(q,['p4','p2','p2,p4','p5','p1,p4,p5','p1,p2,p5']);await fim(p)});
caso('M05','das 22h30 às 01h00 do dia seguinte são duas horas e meia',async()=>{const p=await app(),[x]=await diz(p,'Reguei a Encosta das 22h30 às 01h00 do dia seguinte');assert.deepEqual([x.horas,x.hora,x.data],[2.5,'22:30',HOJE]);await fim(p)});
caso('M06','«14 de maio de 2025» fica em 2025',async()=>{const p=await app(),[x]=await diz(p,'Podei a Encosta a 14 de maio de 2025');assert.equal(x.data,'2025-05-14');const r=await le(p,['Podei a Encosta a 14/5/2025','Podei a Encosta a 14 de maio','Vou podar a Encosta a 20 de maio de 2027']);assert.deepEqual(r.map(l=>l[0].data),['2025-05-14','2026-05-14','2027-05-20']);await fim(p)});
caso('M07','«Amanhã vou pagar» não é um gasto feito',async()=>{
 const p=await app(),L=await diz(p,'Amanhã vou pagar 450 euros de eletricidade');assert.equal(L.length,1);assert.notEqual(L[0].estado,'Paga');
 const t=()=>p.evaluate(async()=>{const{custosAno}=await import('./js/custos.js'),{summaryOf}=await import('./js/registos.js'),{MOD}=await import('./js/util.js'),{all}=await import('./js/dados.js');return[custosAno('2027').total,summaryOf(MOD.despesas,all('despesas'))[0][1]]});assert.deepEqual(await t(),[0,'0 €']);
 await p.click('[data-feito]');await p.fill('#frm [name=valor]','460,50');await p.click('#fs');await p.waitForFunction(()=>window.__FALSO.db.despesas?.[0]?.estado==='Paga');assert.equal((await t())[0],460.5);await fim(p)});
caso('M08','«Não paguei» não cria despesa',async()=>{const p=await app(),L=await diz(p,'Não paguei 450 euros de eletricidade');assert.ok(!L.some(x=>x.mid==='despesas'));assert.equal(L[0].notas,'Não paguei 450 euros de eletricidade');await fim(p)});
caso('M09','«com 40 m³ de água» guarda os 40 m³',async()=>{const p=await app(),[x]=await diz(p,'Reguei a Encosta com 40 m³ de água');assert.deepEqual([x.mid,x.m3,x.faltam],['regas',40,undefined]);
 const r=await le(p,['Reguei a Encosta com 40 m3','Reguei a Encosta com 40 metros cúbicos','Reguei a Encosta e o Vale com 100 m³','Reguei a Encosta e o Vale com 100 m³ em cada']);assert.deepEqual(r.map(l=>l.map(x=>x.m3)),[[40],[40],[25,75],[100,100]]);await fim(p)});
caso('M10','uma data impossível não passa a outra em silêncio',async()=>{const p=await app(),L=await diz(p,'Podei a Encosta a 31/02/2027');assert.equal(L.length,1);tem(L[0].faltam||[],/31\/02\/2027.*não existe/);assert.match(L[0].frase,/31\/02\/2027/);
 const r=await le(p,['Podei a Encosta a 31 de abril','Podei a Encosta a 30 de fevereiro de 2026','Podei a Encosta a 29/02/2027']);for(const l of r)tem(l[0].falta,/não existe/);await fim(p)});
caso('M11','meias toneladas e meios palotes',async()=>{const p=await app(),r=await le(p,['Colhi 3 toneladas e meia na Encosta','Colhi uma tonelada e meia na Encosta','Colhi meia tonelada na Encosta','Colhi três toneladas na Encosta','Colhi 3 palotes e meio na Encosta','Colhi 3 mil quilos na Encosta','Colhi 1.250,5 kg na Encosta']);assert.deepEqual(r.map(l=>l[0].kg??l[0].palotes),[3500,1500,500,3000,3.5,3000,1250.5]);await fim(p)});
caso('M12','horas e minutos por extenso',async()=>{const p=await app(),F=[['uma hora e 30 minutos',1.5],['uma hora e trinta minutos',1.5],['duas horas e quarenta e cinco minutos',2.75],['hora e meia',1.5],['3 horas e um quarto',3.25],['45 minutos',.75],['quarenta minutos',.67],['meia hora',.5],['2h15',2.25]],r=await le(p,F.map(f=>'Reguei a Encosta durante '+f[0]));assert.deepEqual(r.map(l=>l[0].horas),F.map(f=>f[1]));
 const e=await le(p,['Reguei a Encosta das 22h às meia-noite','Reguei a Encosta da meia-noite às 3h','Reguei a Encosta do meio-dia às 14h30']);assert.deepEqual(e.map(l=>l[0].horas),[2,3,2.5]);await fim(p)});
caso('M13','o que já estava certo continua certo',async()=>{const p=await app({equipamentos:[{id:'m',nome:'Trator Azul',tipo:'Trator',horas:100}]});
 const r=await le(p,['Não caiu granizo','Não tratei a Encosta','Não vi bichado na armadilha da Encosta','Reguei todas menos Vale 2 horas','Reguei a Encosta 2 horas e podei o Vale','Vou podar a Encosta amanhã','Comecei a rega na Encosta às 8h30']);
 assert.equal(r[0][0].tipo,'Nota');assert.ok(!r[1].some(x=>x.mid==='tratamentos'));assert.deepEqual([r[2][0].mid,r[2][0].armadilha],['registos',0]);assert.deepEqual(r[3].map(x=>x.parcela),['p1','p3']);assert.deepEqual(r[4].map(x=>x.mid),['regas','trabalhos']);assert.equal(r[5][0].estado,'Planeado');assert.deepEqual([r[6][0].hora,r[6][0].horas??null],['08:30',null]);await fim(p)});
});
