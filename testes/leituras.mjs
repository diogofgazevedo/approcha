// node --test testes/leituras.mjs — juntar leituras sem perder medições: worker-tempo/leituras.mjs e sync/leituras.py têm de dar o mesmo.
import test from'node:test';import assert from'node:assert/strict';import{execFileSync}from'node:child_process';
import{juntar,CAMPOS,iguais}from'../worker-tempo/leituras.mjs';import{estadoSistema}from'../js/estado.js';
const A=1798185600,ms=A*1e3,K=Object.keys(CAMPOS),iso=s=>new Date(s*1e3).toISOString().slice(0,19)+'+00:00',cl=x=>JSON.parse(JSON.stringify(x)),dia='2026-12-25';
const est=(ts,x={})=>({ts,...Object.fromEntries(K.map(k=>[k,1])),dia,...x}),doc=(lido,x,o={})=>({id:'agora',lido:iso(lido),origem:'worker',...x,...o});
test('cada sensor fica com a medição mais recente e a sua hora; zero é uma medição',()=>{
 const a=doc(A-900,{E:est(A-960,{v:7,rad:300})}),n=doc(A,{E:est(A-60,{v:null,rad:0,pres:1000,horas:{pres:A-5000}})}),r=juntar(a,n,ms).E;
 assert.deepEqual([r.ts,r.v,r.horas.v,r.rad,r.pres,r.horas.pres],[A-60,7,A-960,0,1,A-960]);
});
test('hora no futuro não é aceite, nem fica a tapar as seguintes',()=>{
 const bom=doc(A-900,{E:est(A-960,{t:5})}),mau=doc(A,{E:est(A+9e4,{t:99})});assert.equal(juntar(bom,mau,ms).E.t,5);assert.equal(juntar(mau,bom,ms).E.t,5);
});
test('extremos do dia: não encolhem com uma resposta curta, mas recomeçam à meia-noite',()=>{
 const a=doc(A-900,{E:est(A-960,{tmax:15,tmaxH:'14:00',tmin:2,tminH:'06:00',rajMax:40})}),n=doc(A,{E:est(A-60,{tmax:9,tmaxH:'16:00',tmin:9,tminH:'16:00'})});let r=juntar(a,n,ms).E;assert.deepEqual([r.tmax,r.tmaxH,r.tmin,r.tminH,r.rajMax],[15,'14:00',2,'06:00',40]);
 n.E.dia='2026-12-26';r=juntar(a,n,ms).E;assert.deepEqual([r.tmax,r.tmin,r.rajMax,r.dia],[9,9,undefined,'2026-12-26']);
});
test('humectação: conserva-se por canal; mudar de canal não mostra o valor do outro',()=>{
 const f=(canal,valor,ts,canais=[1])=>({canais,canal,manual:false,...(valor==null?{}:{valor,ts})}),com=(a,n)=>juntar(doc(A-900,{E:est(A-960,{folha:a})}),doc(A,{E:est(A-60,{folha:n})}),ms).E.folha;
 assert.deepEqual(com(f(1,33,A-960),f(1,7,A-3000)),f(1,33,A-960));assert.deepEqual(com(f(1,33,A-960),f(1,null)),f(1,33,A-960));assert.deepEqual(com(f(1,33,A-960),f(null,null,0,[])),f(1,33,A-960));
 assert.deepEqual(com(f(1,33,A-960,[1,2]),f(2,null,0,[1,2])),f(2,null,0,[1,2]));assert.equal(com(f(1,33,A-960),f(1,0,A-60)).valor,0);
});
test('sem medições novas a hora não avança e fica o motivo; a hora do Worker não se perde',()=>{
 const a=doc(A-900,{E:est(A-960)}),r=juntar(a,{id:'agora',lido:iso(A),origem:'github',erros:['E: falha de rede'],E:{ts:0,t:null}},ms);assert.deepEqual([r.lido,r.origem,r.erros,r.E],[a.lido,'worker',['E: falha de rede'],a.E]);
 const g=juntar(a,doc(A,{E:est(A-60)},{origem:'github'}),ms);assert.equal(g.worker,a.lido);assert.equal(juntar(g,doc(A,{E:est(A-60)}),ms).worker,undefined);
});
// casos ao acaso, com semente: igual em Python, sem nunca recuar uma hora, e repetir não muda nada
test('2000 casos ao acaso: JavaScript e Python iguais, nenhuma medição recua, repetir não altera',()=>{
 let s=7;const R=n=>(s=(s*1103515245+12345)%2147483648)%n,hora=()=>[0,A-9e4,A-7e3,A-960,A-60,A-60,A+9e4][R(7)];
 const e=()=>{const o={ts:hora(),dia:['2026-12-24',dia][R(2)]},h={};for(const k of K){o[k]=R(4)?R(50):null;if(!R(4))h[k]=hora()}if(Object.keys(h).length)o.horas=h;if(R(3)){o.tmax=R(30);o.tmaxH='1'+R(9);o.tmin=R(9);o.tminH='0'+R(9)}if(R(2))o.rajMax=R(60);
  if(R(4)){const c=R(3);o.folha={canais:[[],[1],[1,2]][c],canal:c?1+R(c):null,manual:!R(2)};if(o.folha.canal&&R(4))Object.assign(o.folha,{valor:R(101),ts:hora()})}return o};
 const d=()=>{const o={id:'agora',lido:iso([A-9e5,A-3600,A-900,A][R(4)]),origem:['worker','github'][R(2)]};for(const k of['E','F'])if(R(6))o[k]=e();if(!R(3))o.erros=['E: x'+R(3)];if(!R(4))o.worker=iso(A-R(9)*9e4);return o};
 const casos=[...Array(2000)].map(()=>[d(),d()]),js=casos.map(([a,n])=>cl(juntar(cl(a),cl(n),ms)));
 const py=JSON.parse(execFileSync('python3',['-c','import sys,json;sys.path.insert(0,"sync");from leituras import juntar;print(json.dumps([juntar(a,n,'+A+') for a,n in json.load(sys.stdin)]))'],{input:JSON.stringify(casos),encoding:'utf8',maxBuffer:1e9}));
 const h=(o,k)=>{const t=o?.[k]==null?0:o.horas?.[k]??o.ts;return t<=A+600?t:0};
 casos.forEach(([a,n],i)=>{assert.ok(iguais(js[i],py[i]),i+'\n'+JSON.stringify([a,n,js[i],py[i]]));assert.ok(iguais(cl(juntar(js[i],cl(n),ms)),js[i]),'repetir '+i+JSON.stringify([a,n,js[i],juntar(js[i],cl(n),ms)]));
  for(const q of['E','F'])for(const k of K){const m=Math.max(h(a[q],k),h(n[q],k));if(m){const fonte=[n[q],a[q]].filter(x=>h(x,k)===m).map(x=>x[k]);assert.equal(h(js[i][q],k),m,`${i} ${q}.${k}`);assert.ok(fonte.includes(js[i][q][k]))}}});
});
test('painel do estado: diz que sensor parou e desde quando',()=>{
 const E=estadoSistema({agora:ms,estacoes:[{id:'E',nome:'Vale',ecowitt:'x'}],config:{agora:doc(A-60,{E:est(A-60,{horas:{v:A-4*3600},folha:{canais:[1],canal:1,valor:30,ts:A-5*3600}})},{erros:['E: falha de rede']})}}),l=E.secs.flatMap(x=>x.l),v=l.find(x=>x.n==='Vale');
 assert.equal(v.s,1);assert.match(v.d,/^Sem leitura de vento desde .*, humectação foliar desde /);assert.doesNotMatch(v.d.split('A medir')[1],/vento|humectação/);assert.match(l.find(x=>x.n==='Tempo atual').d,/Vale: falha de rede/);
});
test('na app: um sensor calado não passa por leitura de agora, e uma estação calada dá aviso',async()=>{
 const{createRequire}=await import('node:module'),path=await import('node:path'),fs=await import('node:fs'),{demo}=await import('./demo.mjs'),{chromium}=createRequire(import.meta.url)('playwright'),R=path.resolve(import.meta.dirname,'..'),T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
 const db=demo('2026-12-22'),ag=db.config.find(x=>x.id==='agora'),lido=Date.parse(ag.lido)/1e3,b=await chromium.launch();
 try{const ver=async muda=>{const D=cl(db);muda(D.config.find(x=>x.id==='agora'));const p=await(await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block'})).newPage(),erros=[];p.on('pageerror',e=>erros.push(e.message));await p.clock.install({time:new Date(lido*1e3+6e4)});await p.addInitScript(d=>{window.__FALSO={sessao:true,db:d}},D);
   await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(R,'testes/supabase_falso.js'),contentType:T['.js']}:{status:200,body:'',contentType:'text/plain'});const f=path.join(R,u.pathname);return fs.existsSync(f)&&fs.statSync(f).isFile()?q.fulfill({path:f,contentType:T[path.extname(f)]||'x/y'}):q.fulfill({status:404,body:''})});
   await p.goto('http://approcha.local/index.html#painel');await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));const t=(await p.locator('#main').textContent()).replace(/\s+/g,' '),v=/Vento\s*([–—]|[\d,]+ km\/h)/.exec(t)?.[1];await p.context().close();assert.deepEqual(erros,[]);return[t,v]};
  let[t,v]=await ver(()=>{});assert.match(v,/km\/h/);assert.doesNotMatch(t,/não está a responder/);
  [t,v]=await ver(a=>{a.e1.horas={v:a.e1.ts-3*3600}});assert.match(v,/^[–—]/,'vento de há 3 h não é o de agora');
  [t]=await ver(a=>{a.e1.ts-=4*3600});assert.match(t,/não está a responder/);
  // todas caladas: a hora da resposta parou com elas, e mesmo assim há aviso; uma falha isolada não chega
  const todas=h=>a=>{a.lido=iso(lido-h*3600);a.erros=[];for(const k in a)if(a[k]?.ts){a[k].ts-=h*3600;a.erros.push(k+': falha de rede')}};
  [t]=await ver(todas(4));assert.match(t,/não está a responder/);[t]=await ver(todas(.4));assert.doesNotMatch(t,/não está a responder/);
 }finally{await b.close()}
});
