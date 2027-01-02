// node --test testes/extremos-sinc.mjs — guardar e sincronizar nos piores momentos (R01 a R09 e cem registos sem rede). Dados inventados.
import{describe}from'node:test';import assert from'node:assert/strict';
import{aqui,app,caso,db,espera,falso,fim,grava,reabre,poe,abre,marca}from'./extremo.mjs';
const r=(x={})=>({id:'r1',data:'2027-05-12',parcela:'p1',horas:2,...x}),h=async(p,id='r1')=>(await db(p,'regas')).find(x=>x.id===id)?.horas;
// sem esperar que a gravação acabe, como quem continua a trabalhar
const larga=(p,c,x)=>p.evaluate(async([c,x])=>{const{put}=await import('./js/dados.js');put(c,x)},[c,x]),apaga=(p,c,id)=>p.evaluate(async([c,id])=>{const{del}=await import('./js/dados.js');del(c,id)},[c,id]);
const porFila=p=>p.evaluate(()=>new Promise(r=>{const q=indexedDB.open('approcha',1);q.onsuccess=()=>{const g=q.result.transaction('fila').objectStore('fila').getAll();g.onsuccess=()=>{q.result.close();r(g.result)}}}));
const limpa=p=>espera(async()=>!(await porFila(p)).length),barra=p=>p.evaluate(()=>document.querySelector('#rede')?.textContent||'');
describe('sincronização',{concurrency:4},()=>{
caso('R01','corrigir antes da primeira confirmação: fica a correção',async()=>{
 const p=await app();await falso(p,{atrasoEscrita:700});await larga(p,'regas',r());await p.waitForTimeout(250);await larga(p,'regas',r({horas:3}));
 assert.ok(await espera(async()=>await h(p)===3),'a correção chega ao servidor');await limpa(p);await reabre(p);assert.equal((await aqui(p,'regas','r1')).horas,3);assert.equal(await h(p),3);await fim(p)});
caso('R01b','corrigir e fechar antes da primeira confirmação',async()=>{
 const p=await app();await falso(p,{atrasoEscrita:900});await larga(p,'regas',r());await p.waitForTimeout(250);await larga(p,'regas',r({horas:3}));await p.waitForTimeout(150);await reabre(p);
 assert.equal((await aqui(p,'regas','r1')).horas,3);assert.ok(await espera(async()=>await h(p)===3));await fim(p)});
caso('R02','apagar enquanto a criação espera pela confirmação: não volta a aparecer',async()=>{
 const p=await app();await falso(p,{atrasoEscrita:700});await larga(p,'regas',r());await p.waitForTimeout(250);await apaga(p,'regas','r1');assert.ok(await espera(async()=>!(await porFila(p)).length&&!(await db(p,'regas')).length),'sai da base');await reabre(p);assert.equal(await aqui(p,'regas','r1'),null);await fim(p)});
caso('R03','registos feitos durante uma sincronização chegam todos',async()=>{
 const p=await app();await falso(p,{atrasoEscrita:500});await larga(p,'regas',r());await p.waitForTimeout(200);await larga(p,'regas',r({id:'r2',horas:4}));await larga(p,'trabalhos',{id:'t1',data:'2027-05-12',tipo:'Poda',horas:1});
 assert.ok(await espera(async()=>await h(p,'r2')===4&&(await db(p,'trabalhos')).length===1&&await h(p)===2,5000),'sem esperar pelo minuto seguinte');assert.ok(await limpa(p));await fim(p)});
caso('R04','o servidor recusa: não se diz que ficou guardado e nada se perde',async()=>{
 const p=await app();await falso(p,{recusa:true});await abre(p,'regas');await marca(p,['p1']);await poe(p,{horas:2});await p.click('#fs');
 assert.ok(await espera(async()=>/não aceitou/.test(await p.textContent('#tmsg'))));await p.waitForTimeout(300);assert.match(await p.textContent('#tmsg'),/não aceitou/);assert.match(await barra(p),/não aceite/);
 assert.equal((await porFila(p)).length,1);await reabre(p,{recusa:true});const[x]=await aqui(p,'regas');assert.equal(x.horas,2);
 await p.evaluate(()=>{location.hash='estado'});await p.waitForSelector('#sincTenta');assert.match(await p.textContent('#sincC'),/O servidor não aceitou/);
 await falso(p,{recusa:false});await p.click('#sincTenta');assert.ok(await espera(async()=>await h(p,x.id)===2));assert.ok(await limpa(p));await fim(p)});
caso('R05','gravado, mas a resposta perdeu-se: reenvia-se sem repetir',async()=>{
 const p=await app();await falso(p,{perdeResposta:true});await larga(p,'regas',r());assert.ok(await espera(async()=>(await db(p,'regas')).length===1));await reabre(p);assert.ok(await limpa(p));const l=await db(p,'regas');assert.equal(l.length,1);assert.equal(l[0].horas,2);assert.ok(!l[0].conflito);await fim(p)});
caso('R05b','a resposta a uma correção perdeu-se: não inventa um conflito',async()=>{
 const p=await app({regas:[r()]});await falso(p,{perdeResposta:true});await larga(p,'regas',{...await aqui(p,'regas','r1'),horas:5});assert.ok(await espera(async()=>await h(p)===5));await reabre(p);assert.ok(await limpa(p));const[x]=await db(p,'regas');assert.equal(x.horas,5);assert.ok(!x.conflito);await fim(p)});
// o outro aparelho escreve diretamente na base, sem este dar por isso
const outro=(p,c,id,m)=>p.evaluate(([c,id,m])=>{const l=window.__FALSO.db[c],i=l.findIndex(x=>x.id===id);l[i]={...l[i],...m}},[c,id,m]);
caso('R06','dois aparelhos mudam campos diferentes: ficam os dois',async()=>{
 const p=await app({regas:[r({notas:''})]});await outro(p,'regas','r1',{notas:'rega de madrugada'});await grava(p,'regas',{...await aqui(p,'regas','r1'),horas:5});
 assert.ok(await espera(async()=>await h(p)===5));const[x]=await db(p,'regas');assert.equal(x.notas,'rega de madrugada');assert.ok(!x.conflito);assert.ok(await espera(async()=>(await aqui(p,'regas','r1')).notas==='rega de madrugada'));await fim(p)});
caso('R06b','dois aparelhos mudam o mesmo campo: fica marcado e escolhe-se',async()=>{
 const p=await app({regas:[r()]});await outro(p,'regas','r1',{horas:7});await grava(p,'regas',{...await aqui(p,'regas','r1'),horas:5});
 assert.ok(await espera(async()=>(await aqui(p,'regas','r1')).conflito?.length===1));const[x]=await db(p,'regas');assert.deepEqual(x.conflito,[{k:'horas',aqui:5,outro:7}]);
 await p.evaluate(()=>{location.hash='estado'});await p.click('[data-conf$="|outro"]');assert.ok(await espera(async()=>await h(p)===7));assert.ok(!(await db(p,'regas'))[0].conflito);await fim(p)});
caso('R07','um dos aparelhos estava sem rede',async()=>{
 const p=await app({regas:[r({notas:''})]});await falso(p,{offline:true});await grava(p,'regas',{...await aqui(p,'regas','r1'),horas:5});await outro(p,'regas','r1',{notas:'do outro'});
 await reabre(p);assert.ok(await espera(async()=>await h(p)===5));const[x]=await db(p,'regas');assert.equal(x.notas,'do outro');await fim(p)});
caso('R07b','apagado num aparelho e mudado noutro sem rede: a mudança não se perde',async()=>{
 const p=await app({regas:[r()]});await falso(p,{offline:true});await grava(p,'regas',{...await aqui(p,'regas','r1'),horas:5});await p.evaluate(()=>{window.__FALSO.db.regas=[]});await reabre(p);assert.ok(await espera(async()=>await h(p)===5));assert.equal((await db(p,'regas'))[0].conflito[0].k,'_apagado');await fim(p)});
caso('R08','rega em duas parcelas e a app fecha durante o primeiro envio',async()=>{
 const p=await app();await falso(p,{atrasoEscrita:900});await abre(p,'regas');await marca(p,['p1','p2']);await poe(p,{horas:2});await p.click('#fs');await p.waitForTimeout(250);await reabre(p);
 assert.deepEqual((await aqui(p,'regas')).map(x=>x.parcela).sort(),['p1','p2']);assert.ok(await espera(async()=>(await db(p,'regas')).length===2));await fim(p)});
// a leitura da lista começa antes de o envio acabar: o que acabou de chegar ao servidor não pode faltar no ecrã
for(const[n,at]of[['lista lenta',{regas:600}],['lista muito lenta',{regas:1500}]])caso('R08b','reabrir com envios por acabar, '+n,async()=>{
 const p=await app({regas:[r({id:'r0'})]});await p.waitForTimeout(1700);await falso(p,{atrasoEscrita:3000});await larga(p,'regas',r());await larga(p,'regas',r({id:'r2'}));await p.waitForTimeout(150);await reabre(p,{atraso:at,atrasoEscrita:60});
 const ids=async()=>(await aqui(p,'regas')).map(x=>x.id).sort().join();assert.ok(await limpa(p));for(let i=0;i<12;i++){assert.equal(await ids(),'r0,r1,r2');await p.waitForTimeout(150)}await fim(p)});
for(const copia of[false,true])caso('R08d','envio aceite antes de a lista abrir, '+(copia?'com':'sem')+' cópia no aparelho',async()=>{
 const p=await app(copia?{regas:[r({id:'r0'})]}:{});await p.waitForTimeout(copia?1700:0);await falso(p,{atrasoEscrita:3000});await larga(p,'regas',r());await larga(p,'regas',r({id:'r2'}));await p.waitForTimeout(150);
 // o servidor aceita logo e a leitura da lista demora
 await reabre(p,{atraso:{regas:900}});assert.ok(await limpa(p));const n=copia?3:2;if(!copia)await espera(async()=>(await aqui(p,'regas')).length===n,3000);assert.equal((await aqui(p,'regas')).length,n);await fim(p)});
caso('R05b','a criação chegou sem resposta e outro aparelho já a mudou: repetir não a desfaz',async()=>{
 const p=await app();await falso(p,{perdeResposta:true});await larga(p,'regas',r());await p.waitForTimeout(200);await p.evaluate(()=>{const o=window.__FALSO.db.regas[0];window.__FALSO.db.regas[0]={...o,notas:'do outro'}});await p.evaluate(()=>dispatchEvent(new Event('online')));
 assert.ok(await limpa(p));const[x]=await db(p,'regas');assert.equal(x.horas,2);assert.ok(x.notas==='do outro'||x.conflito?.some(c=>c.outro==='do outro'),JSON.stringify(x));await fim(p)});
caso('R08c','enviado e fechado logo a seguir: sem rede ainda se vê',async()=>{
 const p=await app();await p.waitForTimeout(1700);await grava(p,'regas',r());assert.ok(await limpa(p));await reabre(p,{offline:true});assert.equal((await aqui(p,'regas','r1'))?.horas,2);await fim(p)});
caso('R11','guardar e apagar com rede não fala de falta de rede nem tapa o «Anular»; com a rede de volta, diz que enviou',async()=>{
 const p=await app({regas:[r()]});await p.evaluate(()=>{window.__m=[];new MutationObserver(()=>window.__m.push(document.querySelector('#tmsg').textContent)).observe(document.querySelector('#tmsg'),{childList:true,characterData:true,subtree:true})});
 await abre(p,'regas','r1');await p.click('[data-apaga]');await p.waitForFunction(()=>!window.__FALSO.db.regas.length);await p.waitForTimeout(300);assert.equal(await p.textContent('#tbtn'),'Anular');await p.click('#tbtn');assert.ok(await espera(async()=>(await db(p,'regas')).length===1));assert.ok(!(await p.evaluate(()=>window.__m)).some(t=>/sem rede/.test(t)));
 await falso(p,{offline:true});await grava(p,'regas',r({id:'r5'}));await falso(p,{offline:false});await p.evaluate(()=>dispatchEvent(new Event('online')));assert.ok(await espera(async()=>(await p.evaluate(()=>window.__m)).some(t=>/já foram enviados/.test(t))));await fim(p)});
caso('R09','sem rede, 2, 3 e 4 horas: segue só a versão final',async()=>{
 const p=await app();await falso(p,{offline:true});for(const n of[2,3,4])await grava(p,'regas',r({horas:n}));assert.equal((await porFila(p)).length,1);await reabre(p);assert.ok(await espera(async()=>await h(p)===4));assert.equal(await p.evaluate(()=>window.__FALSO.escritas),1);await fim(p)});
caso('R10','dois aparelhos: o que chega do outro não tapa o que aqui está por enviar',async()=>{
 const p=await app({regas:[r()]});await falso(p,{offline:true});await grava(p,'regas',{...await aqui(p,'regas','r1'),horas:5});await p.evaluate(()=>{const F=window.__FALSO;F.tempoReal?.({eventType:'UPDATE',new:{colecao:'regas',id:'r1',versao:9,dados:{...F.db.regas[0],horas:8}}})});await p.waitForTimeout(150);assert.equal((await aqui(p,'regas','r1')).horas,5);await fim(p)});
caso('L02','cem registos sem rede, fechar, abrir e enviar: cada um uma vez',async()=>{
 const p=await app();await falso(p,{offline:true});await p.evaluate(async()=>{const{put}=await import('./js/dados.js');for(let i=0;i<100;i++)await put('trabalhos',{id:'n'+i,data:'2027-05-12',tipo:'Poda',horas:i+1})});
 await reabre(p,{offline:true});assert.ok(await espera(async()=>(await aqui(p,'trabalhos')).length===100));assert.match(await barra(p),/100 registos por enviar/);await reabre(p);assert.ok(await espera(async()=>(await db(p,'trabalhos')).length===100,12000));assert.ok(await limpa(p));assert.equal(await p.evaluate(()=>window.__FALSO.escritas),100);assert.deepEqual((await db(p,'trabalhos')).map(x=>x.horas).sort((a,b)=>a-b),[...Array(100)].map((_,i)=>i+1));await fim(p)});
});
