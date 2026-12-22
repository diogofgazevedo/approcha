// Ensaio isolado num telemóvel. Todas as respostas são locais, incluindo as do Supabase.
// CHROMIUM e CHART_JS permitem indicar os caminhos locais do navegador e de Chart.js.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const raiz=path.resolve(__dirname,'..');
const agora=Date.parse('2026-12-17T10:00:00Z')/1000;
const meteo=['2026-12-14','2026-12-15','2026-12-16','2026-12-17'].map((data,i)=>({
 id:'a_'+data,est:'a',data,tmin:5,tmax:5,tmed:5,hr:95,chuva:0,folha:1,molh:i===3?4:0,
 h:Array.from({length:i===3?10:24},(_,h)=>({h,t:5,hr:95,p:0,
  ...((i===3&&h===0)?{}:{w:i===3&&h>6?75:0,wCh:4})}))
}));
const leitura=folha=>({dia:'2026-12-17',ts:agora,t:11,hr:95,v:7,folha});
const db={meteo,estacoes:['a','b','c','d','e'].map((id,i)=>({id,nome:'Estação '+(i+1),ecowitt:'exemplo',lat:39,lon:-9})),
 config:[{id:'geral',estacao:'a'},{id:'sync',a:{last:'2026-12-17T09:45:00Z',fonte:'Ecowitt'},b:{last:'2026-12-17T09:45:00Z',fonte:'Ecowitt'}},{id:'agora',
 a:leitura({canal:4,canais:[4],valor:75,ts:agora-300}),
 b:leitura({canal:null,canais:[3,8]}),
 c:leitura({canal:5,canais:[5],valor:0,ts:agora-300}),
 d:leitura({canal:1,canais:[1],valor:81,ts:agora-90*60-1}),
 e:leitura({canal:null,canais:[]})}]};
(async()=>{
 const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
 try{
  const c=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block',reducedMotion:'reduce',viewport:{width:390,height:844}});
  const p=await c.newPage(),erros=[];
  p.setDefaultTimeout(5000);
  p.on('pageerror',e=>{erros.push(e.message);console.error(e.stack||e.message)});
  await p.clock.setFixedTime(new Date('2026-12-17T10:00:00Z'));
  await p.addInitScript(db=>{window.__FALSO={sessao:true,db}},db);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),js='text/javascript';
   if(u.hostname==='approcha.local'){
    const f=path.resolve(raiz,'.'+decodeURIComponent(u.pathname));
    if(!f.startsWith(raiz+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:''});
    const mime={'.js':js,'.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png'};
    return r.fulfill({path:f,contentType:mime[path.extname(f)]||'application/octet-stream'});
   }
   if(u.pathname.includes('@supabase/supabase-js'))return r.fulfill({path:path.join(__dirname,'supabase_falso.js'),contentType:js});
   if(u.pathname.endsWith('/chart.umd.js'))return process.env.CHART_JS?
    r.fulfill({path:process.env.CHART_JS,contentType:js}):r.fulfill({body:'',contentType:js});
   return r.fulfill({status:200,body:'',contentType:'text/plain'});
  });
  await p.goto('http://approcha.local/index.html#meteo');
  await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));
  const cartao=p.locator('#sensorFolha');
  const ler=async()=>(await cartao.innerText()).replace(/\s+/g,' ');
  // o redesenho vem uns instantes depois de gravar: espera pelo texto, e reprova se não chegar em 5 s
  const surge=async re=>{let t='';for(const fim=Date.now()+5000;Date.now()<fim;await p.waitForTimeout(50)){t=await ler();if(re.test(t))return}assert.match(t,re)};
  const foto=async file=>{if(process.env.CAPTURAS)await p.screenshot({path:path.join(process.env.CAPTURAS,file+'.png')})};
  assert.match(await ler(),/Folha molhada.*75 %.*Canal 4.*09:55/i);
  await foto('auto');
  assert.match(await p.locator('#cardDia').innerText(),/9 h com sensor · 1 h estimadas/);
  await p.locator('[data-det="diaTab"] summary').click();
  assert.match(await p.locator('[data-det="diaTab"]').innerText(),/Estimada[\s\S]+0 % · C4[\s\S]+75 % · C4/);
  const dados=await p.evaluate(async()=>{
   const {S,wet,canalMedido,summarize}=await import('./js/dados.js');
   const {stemLim,models}=await import('./js/modelos.js');
   const e=S.estacoes.get('a'),id='a_2026-12-17',dia=S.meteo.get(id);
   const h=dia.h.map(x=>({...x})),sensor=()=>stemLim(e).sensor;
   const estados=[sensor()];
   h[0].w=0;h[0].wCh=4;
   S.meteo.set(id,{...dia,h});estados.push(sensor());
   const m=models(e);
   estados.push(stemLim({...e,canalFolha:3}).sensor);
   S.meteo.set(id,{...dia,h:h.map(x=>({...x,wCh:6}))});estados.push(sensor());
   S.meteo.set(id,{...dia,h,demo:true});estados.push(sensor());
   S.meteo.set(id,dia);
   return {estados,canal:m.stemLim.canal,conta:summarize({...dia}).molh,
    previsao:canalMedido(dia,{w:50,wCh:4,fc:1}),csv:canalMedido({},{w:50}),
    testes:[[0,100,0],[14.9,99,0],[15,20,0],[null,90,0],[null,89,.19],[0,20,.2],[110,30,0],[-1,90,0]]
     .map(([w,hr,p])=>wet({w,hr,p}))};
  });
  // estados: [série medida, buraco tapado, canal fixo noutro canal, dois canais na série, dia de exemplo].
 // O primeiro é `true` porque a cobertura do sensor se mede na **série** (90 % das horas dos últimos
 // 400 dias, aqui 81 em 82) e não nas últimas 72 horas: 72 h de sensor não tornam medidos os outros
 // dias do gráfico, que continuam contados pela humidade. Ver stemLim em js/modelos.js.
 assert.deepEqual(dados,{estados:[true,true,false,false,false],canal:4,conta:4,previsao:null,csv:null,
   testes:[false,false,true,true,false,true,false,true]});
  console.log('OK · Canal automático, histórico, regra horária e cobertura do modelo');
  for(const [id,re] of [['c',/Folha seca.*0 %/i],['d',/Leitura antiga/i],['b',/Escolher canal/i]]){
   await p.selectOption('#metEst',id);await surge(re);
   if(id==='d')assert.doesNotMatch(await ler(),/Folha molhada/i);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  // A estação 'e' não publica canais, não tem canal escolhido e nunca mediu: não leva cartão nenhum.
  // Um cartão permanente a dizer "sem sinal" era ruído na MeteoPóvoa, que não tem sonda de folha.
  await p.selectOption('#metEst','e');
  assert.equal(await p.locator('#sensorFolha').count(),0);
  await p.selectOption('#metEst','b');
  await p.evaluate(()=>window.scrollTo(0,0));await foto('escolha');
  assert.equal(await p.evaluate(()=>window.__FALSO.escritas||0),0);
  assert.match(await ler(),/Canais 3 e 8 detetados/);
  assert.deepEqual(await p.locator('#folhaCanal option').allTextContents(),['Automático','Canal 3','Canal 8']);
  await p.selectOption('#folhaCanal','8');
  await p.click('#folhaGuardar');
  await p.waitForFunction(()=>window.__FALSO.escritas===1);
  await surge(/A sincronizar.*Canal 8/i);
  assert.equal(await p.evaluate(async()=>(await import('./js/dados.js')).S.estacoes.get('b').canalFolha),8);
  // gravar redesenha o ecrã duas vezes em ~100 ms; uma troca de estação nesse instante cai na lista antiga e perde-se
  await p.waitForFunction(()=>{const e=document.querySelector('#metEst');if(window.__me!==e){window.__me=e;window.__mt=performance.now()}return performance.now()-window.__mt>400},null,{polling:50});
  await p.selectOption('#metEst','a');await surge(/Canal 4/i);
  await p.evaluate(()=>location.hash='modelos');
  await p.locator('[data-det="mStem"] summary').click();
  // A estação 'a' tem a série medida pelo canal 4, por isso o texto é o do sensor. O estado
 // "limiares provisórios" (nem cobertura nem 60 dias de percentis) é o que fica quando stemLim
 // devolve sensor:false e local:false — os casos 4 e 5 do `estados` acima.
 assert.match(await p.locator('[data-det="mStem"]').innerText(),/medidas pelo sensor de molhagem foliar \(canal 4\)/i);
  assert.deepEqual(erros,[]);
  console.log('OK · Duas estações, escolha manual, sinal em falta e leitura antiga');
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
