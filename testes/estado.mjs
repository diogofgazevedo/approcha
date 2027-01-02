// node --test testes/estado.mjs — painel Estado do sistema (js/estado.js), com dados inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import {estadoSistema,vEstado} from '../js/estado.js';
const T=Date.parse('2026-12-22T12:00:00Z'),iso=m=>new Date(T-m*60000).toISOString(),s=m=>T/1000-m*60,min=m=>T/60000-m;
const le={t:12,hr:80,chuvaDia:0,v:5,rad:100,pres:1015},ests=[{id:'a',nome:'Encosta',ecowitt:'x'},{id:'b',nome:'Vale',ecowitt:'y'}];
const bom=()=>({agora:{lido:iso(10),a:{...le,ts:s(12)},b:{...le,ts:s(12),folha:{canais:[1],valor:7}}},sync:{a:{last:iso(40)},b:{last:iso(40)}},previsao:{atualizado:iso(40)},vigia:{visto:iso(10),prob:{}},
 copia:{feita:iso(500),ensaiada:iso(495),documentos:1234,bytes:2e6,conteudo:14e6,ate:'2027-03-22'},estado:{mes:'2026-12',desde:'2026-12-12T12:00:00Z',rede:1e8,dia:'2026-12-22',wu:0,ec:140,completas:10,passagens:[min(200),min(100),min(10)]}});
const E=(config,x={})=>estadoSistema({config,estacoes:ests,agora:T,...x}),linha=(e,n)=>[...e.secs.flatMap(x=>x.l),...e.limites.map(x=>({...x,n:x.t}))].find(x=>x.n===n);
test('Tudo em dia não dá avisos',()=>{const e=E(bom());assert.equal(e.pior,0,JSON.stringify(e.ver));assert.match(linha(e,'Passagens nas últimas 24 h').d,/100 min/)});
test('Estação calada, sensor em falta e sonda de folha sem valor',()=>{const c=bom();c.agora.a={ts:0,t:null};c.agora.b.hr=null;c.agora.b.folha.valor=null;const e=E(c);
 assert.equal(linha(e,'Encosta').s,2);assert.equal(linha(e,'Vale').s,1);assert.match(linha(e,'Vale').d,/^Sem leitura de humidade, humectação foliar\./)});
test('Zero é uma leitura, não uma falta',()=>{const c=bom();c.agora.a={...le,ts:s(5),t:0,v:0,rad:0};assert.equal(linha(E(c),'Encosta').s,0)});
test('Os atrasos sobem de atenção a problema',()=>{for(const [m,n] of [[100,0],[150,1],[200,2]]){const c=bom();c.agora.lido=iso(m);assert.equal(linha(E(c),'Tempo atual').s,n)}
 const c=bom();c.sync.a.last=c.sync.b.last=iso(400);assert.equal(linha(E(c),'Histórico das estações').s,2)});
test('Cópias: sem nenhuma, velha e recente',()=>{const c=bom();delete c.copia;let e=E(c);assert.equal(linha(e,'Cópias automáticas').s,1);assert.equal(linha(e,'Supabase · espaço').como,'indisponível');
 c.copia={...bom().copia,feita:iso(51*60)};assert.equal(linha(E(c),'Última cópia completa').s,2)});
test('Consumos: projeção do mês, limites e contagens de outro dia',()=>{const c=bom();let x=linha(E(c),'Supabase · tráfego do mês');assert.equal(Math.round(x.proj/1e6),190);assert.equal(x.s,0);
 c.estado.rede=2.4e9;assert.equal(linha(E(c),'Supabase · tráfego do mês').s,2,'pelo ritmo passa dos 90 %');
 c.estado.dia='2026-12-21';c.estado.wu=1400;assert.equal(linha(E(c),'Weather Underground · pedidos de hoje').como,'indisponível')});
test('Problemas do vigia, fila por enviar e sem dados nenhuns',()=>{const c=bom();c.vigia.prob={x:{txt:'previsão: falhou',n:3,desde:iso(90)}};let e=E(c,{rede:{n:2,offline:true}});assert.equal(linha(e,'Problema em aberto').s,2);assert.equal(linha(e,'Registos por sincronizar').v,'2');
 assert.ok(estadoSistema({agora:T}).pior>=1);const h=vEstado({config:{vigia:{visto:iso(1),prob:{x:{txt:'<img src=x>',n:2}}}},estacoes:[{id:'a',nome:'<b>x',ecowitt:'1'}],agora:T});assert.doesNotMatch(h,/<img|<b>x/);assert.doesNotMatch(h,/undefined|NaN|null/)});
test('Notificações: só aparecem se houver aparelhos, e um envio recusado é um problema',()=>{const c=bom();c.push={publica:'k',disp:{}};assert.equal(linha(E(c),'Notificações'),undefined);
 c.push_a={};c.push_b={};assert.equal(linha(E(c),'Notificações').s,0);c.push.disp={push_a:{ok:true,em:iso(30)},push_b:{ok:false,cod:410}};const l=linha(E(c),'Notificações');assert.equal(l.s,2);assert.match(l.d,/^Um aparelho recusou/)});
test('Fora da época e na época',()=>{assert.equal(linha(E(bom()),'Alertas de tratamento').v,'Fora de época');const t=Date.parse('2027-04-10T12:00:00Z');assert.equal(linha(estadoSistema({config:{alertas:{lista:[1,2]}},agora:t}),'Alertas de tratamento').v,'2 ativos')});
test('Sensores parados não aparecem como estando a medir, nem quando param todos ao mesmo tempo',()=>{
 const c=bom();c.agora.b.folha.ts=s(12);let v;const ver=m=>{c.agora.b.ts=c.agora.b.folha.ts=s(m);return linha(E(c),'Vale')};
 v=ver(90);assert.equal(v.s,0);assert.match(v.d,/^A medir: temperatura, .*humectação foliar\.$/);
 for(const [m,n] of [[91,1],[150,1],[300,2]]){v=ver(m);assert.equal(v.s,n,m+' min');assert.doesNotMatch(v.d,/A medir/);assert.match(v.d,/^Sem leitura de temperatura, humidade, chuva, vento, radiação, pressão, humectação foliar desde .*Nenhum sensor a medir\.$/)}
 // só a temperatura parou: a estação responde, e diz-se o que falta
 c.agora.b.horas=Object.fromEntries(['hr','chuvaDia','v','rad','pres'].map(k=>[k,s(5)]));v=linha(E(c),'Vale');assert.equal(v.s,1);assert.match(v.v,/5 min/);assert.match(v.d,/^Sem leitura de temperatura, humectação foliar desde /);assert.match(v.d,/A medir: humidade, chuva, vento, radiação, pressão\.$/);
});
