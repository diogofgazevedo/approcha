// Worker do tempo atual (worker-tempo/): igual ao sync/agora.py com as mesmas respostas, vigia do GitHub, diário e assinatura. Sem rede.
import test from 'node:test';import assert from 'node:assert/strict';import{execFileSync}from'node:child_process';import fs from'node:fs';import os from'node:os';import path from'node:path';import{createHmac}from'node:crypto';
import{recolher,estacao,limites,EC_MAC,lisboa}from'../worker-tempo/tempo.mjs';import{avaliar,lerGitHub}from'../worker-tempo/vigia.mjs';import{juntar}from'../worker-tempo/leituras.mjs';import{comparar}from'./ensaios/sombra.mjs';import W,{passagem,assinado}from'../worker-tempo/index.mjs';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tempo-'));test.after(()=>fs.rmSync(dir,{recursive:true}));
const H=3600e3,[M7,M22]=Object.values(EC_MAC),x=(value,time='1000',unit='')=>({value,time,unit});
const python=D=>{const f=path.join(dir,Math.random()+'.json');fs.writeFileSync(f,JSON.stringify(D));return JSON.parse(execFileSync('python3',['testes/ensaios/agora_respostas.py','repetir',f],{encoding:'utf8'}))};
const busca=D=>async u=>{const q=new URL(u),r=D.respostas[q.pathname.split('/').pop()+'|'+q.searchParams.get('mac')];if(!r)throw Error('rede');return Response.json(r)};
const ok=data=>({code:0,msg:'success',data});
const caso=(iso,mexe=()=>{})=>{const s=Date.parse(iso)/1e3,t=String(s-60),lista={},raj={};
 for(let k=s-20*300;k<s;k+=300){lista[k]=(8+((k/300)%7)).toFixed(1);raj[k]=String((k/300)%30)}
 const rt={outdoor:{temperature:x('12.7',t),humidity:x('99',t),dew_point:x('12.6',t),feels_like:x('12.7',t)},indoor:{temperature:x('20',t)},rainfall:{daily:x('8.7',t),'1_hour':x('0.0',t),rain_rate:x('0.0',t)},
  wind:{wind_speed:x('21.2',t),wind_gust:x('28.1',t),wind_direction:x('294',t)},pressure:{relative:x('1010.9',t)},solar_and_uvi:{solar:x('44.1',t),uvi:x('0',t)},leaf_ch1:{leaf_wetness:x('45',t,'%')},battery:{leaf_wetness_sensor_ch1:x('1.62',t)}};
 const D={agora:s,respostas:{['real_time|'+M7]:ok([]),['history|'+M7]:ok([]),['real_time|'+M22]:ok(rt),['history|'+M22]:ok({outdoor:{temperature:{unit:'℃',list:lista}},wind:{wind_gust:{unit:'km/h',list:raj}}})}};
 mexe(rt,lista,raj,D);return D};
const igual=async D=>{const js=(await recolher({EC_APP:'segredoA',EC_KEY:'segredoB'},D.agora*1e3,busca(D))).agora,py=python(D);
 const limpa=o=>{const{erros,...r}=o;return{...r,erros:(erros||[]).map(e=>e.split(':')[0]).sort()}};assert.deepEqual(limpa(JSON.parse(JSON.stringify(js))),limpa(py));assert.doesNotMatch(JSON.stringify(js),/segredo/);return js};

test('igual ao Python: normal, estação calada, zeros, falhas e valores estranhos',async()=>{
 const n=await igual(caso('2026-12-22T09:00:07Z'));assert.equal(n.ILAMAS22.folha.valor,45);assert.equal(n.ILAMAS7.t,null);assert.ok(n.ILAMAS22.tmax);
 await igual(caso('2026-12-22T09:00:00Z',rt=>{rt.leaf_ch1.leaf_wetness.value='0';rt.outdoor.temperature.value='-0.5'}));
 await igual(caso('2026-12-22T09:00:00Z',(rt,l,g)=>{rt.leaf_ch1.leaf_wetness.value='';rt.wind.wind_gust.value='-';rt.pressure={};l[Object.keys(l)[3]]='-';l[Object.keys(l)[4]]='';g[Object.keys(g)[2]]=null}));
 for(const v of['101','-1',null,true])await igual(caso('2026-12-22T09:00:00Z',rt=>{rt.leaf_ch1.leaf_wetness.value=v}));
 const dois=await igual(caso('2026-12-22T09:00:00Z',rt=>{rt.leaf_ch3={leaf_wetness:x('7','1000','%')}}));assert.deepEqual([dois.ILAMAS22.folha.canais,dois.ILAMAS22.folha.canal],[[1,3],null]);
 await igual(caso('2026-12-22T09:00:00Z',rt=>{delete rt.leaf_ch1}));
 const h=await igual(caso('2026-12-22T09:00:00Z',(r,l,g,D)=>{delete D.respostas['history|'+M22]}));assert.equal(h.ILAMAS22.t,12.7);assert.equal(h.ILAMAS22.tmax,undefined);
 const e=await igual(caso('2026-12-22T09:00:00Z',(r,l,g,D)=>{D.respostas['real_time|'+M22]={code:40010,msg:'Illegal api_key Parameter'}}));assert.equal(e.ILAMAS22,undefined);
});
test('igual ao Python: meia-noite e mudança da hora em Lisboa',async()=>{
 for(const d of['2026-12-22T00:00:05Z','2026-06-30T23:00:05Z','2026-06-30T22:59:55Z','2026-03-29T01:10:00Z','2026-10-25T00:40:00Z','2026-10-25T01:20:00Z'])await igual(caso(d));
 assert.equal(lisboa(Date.parse('2026-06-30T23:00:05Z')).dia,'2026-07-01');
});
test('sensor sem hora própria válida não é uma medição: não herda a da temperatura nem apaga a anterior; zero conta',async()=>{
 for(const mau of[undefined,null,'','0','-5','abc','99999999999',String(Date.parse('2026-12-23T09:00:00Z')/1e3)]){
  const D=caso('2026-12-22T09:00:00Z',rt=>{for(const k of['wind_speed','wind_gust','wind_direction']){rt.wind[k].value='77';if(mau===undefined)delete rt.wind[k].time;else rt.wind[k].time=mau}rt.solar_and_uvi.solar.value='0'}),n=await igual(D),e=n.ILAMAS22;
  assert.deepEqual([e.v,e.raj,e.dir,e.rad,e.t],[null,null,null,0,12.7],String(mau));assert.equal(e.horas,undefined);assert.ok(e.rajMax<77);
  const ant={id:'agora',lido:'2026-12-22T08:45:00+00:00',ILAMAS22:{ts:D.agora-900,t:10,v:12,raj:20,dir:180,rad:5,dia:'2026-12-22'}},r=juntar(ant,n,D.agora*1e3).ILAMAS22;
  assert.deepEqual([r.v,r.raj,r.dir,r.rad,r.t,r.horas.v],[12,20,180,0,12.7,D.agora-900]);
 }
 const T=await igual(caso('2026-12-22T09:00:00Z',rt=>{delete rt.outdoor.temperature.time;rt.wind.wind_speed.value='0'}));assert.deepEqual([T.ILAMAS22.ts,T.ILAMAS22.t,T.ILAMAS22.v],[0,null,0]);assert.ok(T.ILAMAS22.horas.v);
 const f=await igual(caso('2026-12-22T09:00:00Z',rt=>{rt.leaf_ch1.leaf_wetness.time='1900000000'}));assert.equal(f.ILAMAS22.folha.valor,undefined);
});
test('máximas e mínimas: só o dia civil de Lisboa, também nas mudanças da hora; a rajada de ontem não fica presa',async()=>{
 for(const[iso,ini,horas]of[['2026-12-22T00:05:00Z','2026-12-22T00:00:00Z',24],['2026-06-30T23:05:00Z','2026-06-30T23:00:00Z',24],['2026-03-29T12:00:00Z','2026-03-29T00:00:00Z',23],['2026-10-25T12:00:00Z','2026-10-24T23:00:00Z',25],['2026-03-28T23:55:00Z','2026-03-28T00:00:00Z',24],['2026-10-25T23:55:00Z','2026-10-24T23:00:00Z',25]]){
  const i=Date.parse(ini)/1e3,s=Date.parse(iso)/1e3,[a,b]=limites(lisboa(s*1e3).dia);assert.deepEqual([a,b],[i,i+horas*3600],iso);
  // um segundo antes da meia-noite: 99 km/h, 40 e -20 °C; à meia-noite em ponto já é hoje
  const D=caso(iso,(rt,l,g)=>{for(const o of[l,g])for(const k in o)delete o[k];l[i-1]='40';l[i-300]='-20';g[i-1]='99';g[i-3600]='98';l[i]='5';l[i+60]='6';g[i]='0';for(const k of['temperature'])Object.assign(rt.outdoor[k],{value:'5.5',time:String(s-60)});Object.assign(rt.wind.wind_gust,{value:'88',time:String(i-30)})}),e=(await igual(D)).ILAMAS22;
  assert.deepEqual([e.tmax,e.tmin,e.rajMax,e.raj],[6,5,0,88],iso);assert.equal(e.tminH,'00:00');
 }
 // o último instante do dia, com 23 e 25 horas, ainda conta
 for(const iso of['2026-03-29T22:59:59Z','2026-10-25T23:59:59Z']){const s=Date.parse(iso)/1e3,e=(await igual(caso(iso,(rt,l,g)=>{g[s]='71'}))).ILAMAS22;assert.equal(e.rajMax,71,iso)}
 // duas passagens seguidas à meia-noite: a rajada de ontem não entra nem fica
 const j=(iso,raj,hr)=>caso(iso,(rt,l,g)=>{for(const o of[l,g])for(const k in o)delete o[k];Object.assign(rt.wind.wind_gust,{value:raj,time:String(Date.parse(hr)/1e3)})});
 const A=j('2026-12-22T00:01:00Z','95','2026-12-21T23:58:00Z'),B=j('2026-12-22T00:16:00Z','10','2026-12-22T00:15:00Z'),a=await igual(A),b=await igual(B);
 assert.equal(a.ILAMAS22.rajMax,undefined);assert.equal(juntar(a,b,B.agora*1e3).ILAMAS22.rajMax,10);
 // ontem tinha máximas; hoje a temperatura não veio, só o vento: os extremos de ontem saem
 const C=caso('2026-12-22T00:16:00Z',(rt,l,g)=>{delete rt.outdoor;for(const k in l)delete l[k];for(const k in g)delete g[k];g[Date.parse('2026-12-22T00:10:00Z')/1e3]='12'}),c=await igual(C),o={id:'agora',lido:'2026-12-21T23:46:00+00:00',ILAMAS22:{ts:C.agora-1800,t:9,tmax:15,tmaxH:'14:00',tmin:2,tminH:'06:00',rajMax:95,dia:'2026-12-21'}},r=juntar(o,c,C.agora*1e3).ILAMAS22;
 assert.deepEqual([r.dia,r.t,r.tmax,r.rajMax],['2026-12-22',9,undefined,28.1]);
});
test('custo de CPU: um dia inteiro de registos, longe do limite de 10 ms',()=>{
 const s=Date.parse('2026-12-22T23:59:00Z')/1e3,D=caso('2026-12-22T23:59:00Z',(rt,l,g)=>{for(let k=s-59-86400;k<s;k+=300){l[k]='8.1';g[k]='12'}}),rt=D.respostas['real_time|'+M22].data,h=D.respostas['history|'+M22].data;
 for(let i=0;i<20;i++)estacao(rt,h,s*1e3);const t=process.cpuUsage();for(let i=0;i<50;i++)estacao(rt,h,s*1e3);const c=process.cpuUsage(t);assert.ok((c.user+c.system)/5e4<3,'ms por estação: '+(c.user+c.system)/5e4);
});
test('inventário: todos os sensores com a hora, sem os de dentro de casa',async()=>{
 const D=caso('2026-12-22T09:00:00Z'),{sens,pedidos}=await recolher({EC_APP:'a',EC_KEY:'b'},D.agora*1e3,busca(D));assert.equal(pedidos,4);
 assert.ok(sens.ILAMAS22['leaf_ch1.leaf_wetness']>0&&sens.ILAMAS22['battery.leaf_wetness_sensor_ch1']);assert.ok(!Object.keys(sens.ILAMAS22).some(k=>k.startsWith('indoor')));assert.deepEqual(sens.ILAMAS7,{});
});
const run=(fimMs,res='success')=>({id:1,ev:'schedule',criada:'',fim:res?new Date(fimMs).toISOString():null,res});
test('vigia: só às 3 h, uma vez por dia, só de dia, e avisa quando volta',()=>{
 const t0=Date.parse('2026-12-22T09:00:00Z'),g={runs:[run(t0)]};let r=avaliar({},g,t0+60e3);assert.equal(r.msg,null);
 r=avaliar(r.st,g,t0+2.9*H);assert.equal(r.msg,null);r=avaliar(r.st,g,t0+3*H);assert.match(r.msg,/desde 22\/12 09:00/);
 r=avaliar(r.st,g,t0+4*H);assert.equal(r.msg,null);assert.ok(r.st.prob);
 r=avaliar(r.st,{erro:'o GitHub não respondeu'},t0+5*H);assert.equal(r.msg,null);assert.ok(r.st.prob);
 r=avaliar(r.st,g,t0+27*H);assert.match(r.msg,/⚠️/);
 const v={runs:[run(t0+38*H)]};r=avaliar(r.st,v,t0+38*H+6e4);assert.equal(r.msg,null,'23h: espera');r=avaliar(r.st,{runs:[run(t0+46*H)]},t0+46*H+6e4);assert.match(r.msg,/✅/);assert.equal(avaliar(r.st,{runs:[run(t0+46*H)]},t0+46.2*H).msg,null);
 r=avaliar({},{runs:[run(t0-H)]},t0+13*H);assert.equal(r.msg,null,'de noite não');assert.match(avaliar(r.st,{runs:[run(t0-H)]},t0+22*H).msg,/⚠️/);
});
test('vigia: duas falhas seguidas, execução a decorrer, chave caducada e arranque sem histórico',async()=>{
 const t0=Date.parse('2026-12-22T09:00:00Z'),f=run(t0,'failure'),s=run(t0-H);
 assert.equal(avaliar({},{runs:[f,s]},t0).msg,null);assert.match(avaliar({},{runs:[f,f,s]},t0).msg,/falharam/);assert.equal(avaliar({},{runs:[run(0,null),s]},t0).msg,null);
 const g=await lerGitHub({REPO:'a/b',TAREFA:'h.yml',GITHUB_TOKEN_VIGIA:'x'},async()=>new Response('',{status:401}));assert.match(g.erro,/caducou/);
 let r=avaliar({},g,t0);assert.equal(r.msg,null);assert.match(avaliar(r.st,g,t0+3*H).msg,/não consigo confirmar.*caducou/);
});
// Diário simulado com o mesmo contrato (o verdadeiro, com SQLite, ensaia-se com o wrangler)
const falso=()=>{const d={linhas:new Map(),estado:{},ops:0};return{d,idFromName:n=>n,get:()=>({fetch:async(u,i)=>{d.ops++;const p=JSON.parse(i.body);if(p.op==='abrir'){d.linhas.set(p.previsto,{inicio:p.inicio});return Response.json({estado:d.estado})}if(p.op==='guardar'){d.linhas.get(p.previsto).reg=p.reg;return Response.json({ok:true})}if(p.op==='fechar'){Object.assign(d.linhas.get(p.previsto),p);d.estado=p.estado}return Response.json({passagens:[...d.linhas.values()]})}})}};
test('passagem: poucos pedidos, só para os três destinos previstos, e o aviso repete-se até ser entregue',async()=>{
 const D=caso('2026-12-22T09:00:00Z'),DIARIO=falso(),env={EC_APP:'a',EC_KEY:'b',NTFY_TOPICO:' topico ',GITHUB_TOKEN_VIGIA:'g',RELATORIO_SECRET:'r',REPO:'a/b',TAREFA:'hora.yml',DIARIO},vistos=[];let ntfyOk=false;
 const f=async(u,i)=>{const h=new URL(u).host;vistos.push([i?.method||'GET',h]);if(h==='ntfy.sh')return new Response('',{status:ntfyOk?200:429});if(h==='api.github.com')return Response.json({workflow_runs:[{id:1,event:'schedule',status:'completed',conclusion:'success',created_at:'2026-12-22T08:00:00Z',updated_at:'2026-12-22T08:01:00Z'}]});return busca(D)(u)};
 let r=await passagem(env,D.agora*1e3,f,()=>D.agora*1e3);assert.equal(r.pedidos,7);assert.equal(vistos.length,7,'uma vez por dia, mais um: a validade do token');assert.match(r.erroNtfy,/429/);assert.equal(DIARIO.d.estado.fila.length,1);
 assert.deepEqual([...new Set(vistos.map(v=>v.join(' ')))].sort(),['GET api.ecowitt.net','GET api.github.com','POST ntfy.sh']);
 ntfyOk=true;r=await passagem(env,D.agora*1e3+9e5,f,()=>D.agora*1e3+9e5);assert.match(r.avisos,/ligada/);assert.equal(r.erroNtfy,null);assert.deepEqual(DIARIO.d.estado.fila,[]);
 r=await passagem(env,D.agora*1e3+18e5,f,()=>D.agora*1e3+18e5);assert.equal(r.avisos,null);assert.equal(r.pedidos,5);assert.equal(DIARIO.d.linhas.size,3);
 const D2=falso(),sem={...env,NTFY_TOPICO:undefined,DIARIO:D2};vistos.length=0;D2.d.estado={vigia:{ok:D.agora*1e3-9*H}};   // sem ntfy: recolhe na mesma e o aviso espera pelo tópico
 const parado=async(u,i)=>new URL(u).host==='api.github.com'?Response.json({workflow_runs:[]}):f(u,i);
 r=await passagem(sem,D.agora*1e3,parado,()=>D.agora*1e3);assert.equal(r.agora.ILAMAS22.folha.valor,45);assert.deepEqual(r.faltam,['NTFY_TOPICO']);assert.ok(!vistos.some(v=>v[1]==='ntfy.sh'));assert.equal(D2.d.estado.fila.length,1);
 sem.NTFY_TOPICO='t';r=await passagem(sem,D.agora*1e3+9e5,parado,()=>D.agora*1e3+9e5);assert.match(r.avisos,/não atualiza[^]*ligada/);assert.deepEqual(D2.d.estado.fila,[]);
 const s=await passagem({DIARIO:falso(),REPO:'a/b',TAREFA:'h'},1,f,()=>D.agora*1e3);assert.deepEqual(s.faltam,['EC_APP','EC_KEY','NTFY_TOPICO','GITHUB_TOKEN_VIGIA','RELATORIO_SECRET']);
 const D3=falso(),so={...env,NTFY_TOPICO:undefined,RELATORIO_SECRET:undefined,GITHUB_TOKEN_VIGIA:undefined,DIARIO:D3};   // GitHub em baixo e sem os outros segredos: a meteorologia recolhe-se
 r=await passagem(so,5,async(u,i)=>{if(!u.includes('ecowitt'))throw Error('rede');return busca(D)(u)},()=>D.agora*1e3);assert.equal(r.agora.ILAMAS22.t,12.7);assert.equal(D3.d.linhas.get(5).reg.agora.ILAMAS22.folha.valor,45);
});
test('relatório: só com assinatura válida e recente',async()=>{
 const agora=Date.now(),s=String(Math.floor(agora/1e3)),as=(t,k='topico')=>`Sombra ${t}.${createHmac('sha256',k).update('approcha-tempo:'+t).digest('hex')}`,env={RELATORIO_SECRET:'topico',EC_KEY:'k',NTFY_TOPICO:'n',DIARIO:falso()};
 assert.ok(await assinado(as(s),'topico'));for(const c of[null,'x',as(s,'outro'),as(String(+s-400))])assert.equal(await assinado(c,'topico'),false);assert.equal(await assinado(as(s,''),''),false);
 const pede=(p,a,method='GET')=>W.fetch(new Request('https://x.test'+p,{method,headers:a?{Authorization:a}:{}}),env);
 assert.equal((await pede('/relatorio',as(s))).status,200);for(const[p,a,m]of[['/relatorio'],['/',as(s)],['/relatorio',as(s),'POST'],['/relatorio',as(s,'k')],['/relatorio',as(s,'n')]])assert.equal((await pede(p,a,m)).status,404);
 delete env.RELATORIO_SECRET;for(const k of['topico','k','n','','undefined'])assert.equal((await pede('/relatorio',as(s,k))).status,404);
});
test('comparação: conta faltas, atrasos, pares de valores e folha',()=>{
 const t0=Date.parse('2026-12-22T09:00:00Z'),Q=9e5,o=(ts,t,f)=>({ILAMAS22:{ts,t,hr:90,folha:{canal:1,valor:f}},ILAMAS7:{ts:0,t:null}});
 const passagens=[0,1,3].map(i=>({previsto:t0+i*Q,inicio:t0+i*Q+6e4,fim:i===3?null:t0+i*Q+63e3,vezes:1,reg:i===3?null:{agora:o((t0+i*Q)/1e3,10+i,20),sens:{ILAMAS22:{'leaf_ch1.leaf_wetness':(t0+i*Q)/1e3}},pedidos:5,github:{},faltam:[]}}));
 const d=n=>new Date(t0+n*Q).toISOString(),r=comparar({passagens},[{criada:d(1),fim:d(1),ev:'schedule',res:'success',agora:o((t0+Q)/1e3,11.5,20)}],t0+4*Q);
 assert.equal(r.faltas,1);assert.match(r.texto,/3 de 4 passagens; em falta 1 .*interrompidas 1/);assert.match(r.texto,/1 pares, 1 com a mesma hora da estação \(1 valores/);assert.match(r.texto,/  t: diferença mediana 0.5/);assert.match(r.texto,/ILAMAS22: Worker 2\/2; GitHub 1\/1; calada no Worker: nunca/);assert.match(r.texto,/ILAMAS7: Worker 0\/2; GitHub 0\/1; calada no Worker: desde/);assert.match(r.texto,/foliar: 2\/2 leituras, canal 1/);
 assert.match(r.texto,/sombra em todas as passagens; escritas no Supabase 0; tarefas do GitHub lançadas pelo Worker 0/);
 const mau=passagens.map(p=>p.reg?{...p,reg:{...p.reg,gravacao:'gravado',lancou:true}}:p);assert.match(comparar({passagens:mau},[],t0+4*Q).texto,/DEFINITIVO em alguma passagem; escritas no Supabase 2; tarefas do GitHub lançadas pelo Worker 2/);
 assert.equal(comparar({passagens:[]},[]).horas,0);
});
