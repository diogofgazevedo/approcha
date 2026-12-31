// Teste rápido da AppRocha: abre a app com os dados de sync/db e confirma que o Painel,
// os gráficos e os alertas carregam sem erros na consola. Imprime só "OK" ou a lista de erros.
// Uso (na pasta do projeto): node testes/rapido.js [--supabase] [pasta-db] [AAAA-MM-DD]
//   --supabase  testa o modo site: ecrã de entrada e leitura pelo adaptador js/bd.js (com um Supabase falso)
//   pasta-db  por omissão sync/db (ficheiros <coleção>.jsonl, como os do sync/alertas.js)
//   data      opcional: fixa o relógio da app nesse dia (ex.: 2026-05-15 para testar alertas em época)
// O Chart.js vem do jsdelivr; sem rede, aponte CHART_JS para uma cópia local de chart.umd.js.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const ARGS=process.argv.slice(2),SUPA=ARGS.includes('--supabase'),POS=ARGS.filter(a=>a!=='--supabase');
const RAIZ=path.resolve(__dirname,'..'),DB=path.resolve(POS[0]||path.join(RAIZ,'sync/db')),DIA=POS[1];
const TIPO={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.json':'application/json'};
const erros=[];

const db={};
for(const f of fs.readdirSync(DB).filter(f=>f.endsWith('.jsonl')))
 db[f.slice(0,-6)]=fs.readFileSync(path.join(DB,f),'utf8').split('\n').filter(Boolean).map(l=>{const o=JSON.parse(l);return{...o.data,id:o.id||o.data.id}});

(async()=>{const b=await chromium.launch();
 try{const cx=await b.newContext({timezoneId:'Europe/Lisbon',locale:'pt-PT'});
  if(DIA)await cx.clock.setFixedTime(new Date(DIA+'T10:00:00'));
  const p=await cx.newPage();
  p.on('pageerror',e=>erros.push('erro: '+e.message));
  // as fotografias do pomar só entram no repositório (público) com autorização do dono: a falta delas avisa, não reprova
  let semFoto=0;p.on('console',m=>{if(m.type()!=='error')return;if(/404/.test(m.text())&&/\/img\/ciclo\/\w+\.webp$/.test(m.location().url)){if(!semFoto++)console.log('Aviso: faltam fotografias em img/ciclo');return}erros.push('consola: '+m.text())});
  if(SUPA)await p.addInitScript(D=>{window.__FALSO={db:JSON.parse(D),sessao:false}},JSON.stringify(db));
  else await p.addInitScript(D=>{const d=JSON.parse(D);window.claude={use:async n=>n==='db'?{collection:c=>({onSnapshot:cb=>{setTimeout(()=>cb({docs:(d[c]||[]).map(o=>({id:o.id,data:()=>o})),metadata:{fromCache:false}}),50);return()=>{}},doc:()=>({set:async()=>{},delete:async()=>{}})})}:null}},JSON.stringify(db));
  // a app é servida num endereço local fictício (os módulos não carregam por file://);
  // o Chart.js vem do jsdelivr ou de CHART_JS; os outros sites (tipos de letra) recebem uma resposta vazia
  await p.route(/^https?:/,r=>{const u=new URL(r.request().url());
   if(u.hostname==='approcha.local'){const f=path.join(RAIZ,decodeURIComponent(u.pathname));
    if(!f.startsWith(RAIZ+path.sep)||!fs.existsSync(f))return r.fulfill({status:404,body:''});
    return r.fulfill({path:f,contentType:TIPO[path.extname(f)]||'application/octet-stream'})}
   if(u.pathname.includes('@supabase/supabase-js'))return r.fulfill({path:path.join(__dirname,'supabase_falso.js'),contentType:'text/javascript'});
   if(u.pathname.endsWith('/chart.umd.js'))return process.env.CHART_JS?r.fulfill({path:process.env.CHART_JS,contentType:'text/javascript'}):r.continue();
   return r.fulfill({status:200,body:'',contentType:u.pathname.includes('css')?'text/css':'text/plain'})});

  await p.goto('http://approcha.local/index.html#painel');
  if(SUPA){// ecrã de entrada: palavra-passe errada mostra o erro, a certa abre a app
   if(!await p.waitForSelector('#fLogin',{timeout:20000}).then(()=>true,()=>false))erros.push('Entrada: o ecrã de entrada não apareceu');
   else{await p.fill('#lg_e','teste@exemplo.pt');await p.fill('#lg_s','errada');await p.click('#fLogin .btn.p');
    if(!await p.waitForFunction(()=>/errad/.test(document.querySelector('#lg_m')?.textContent||''),null,{timeout:5000}).then(()=>true,()=>false))erros.push('Entrada: falta o aviso de palavra-passe errada');
    await p.fill('#lg_s','certa');await p.click('#fLogin .btn.p');
    if(!await p.waitForFunction(()=>!document.querySelector('#fLogin'),null,{timeout:5000}).then(()=>true,()=>false))erros.push('Entrada: a palavra-passe certa não abriu a app')}}
  if(!await p.waitForFunction(()=>window.treatAlerts,null,{timeout:20000}).then(()=>true,()=>false))erros.push('a app não arrancou (window.treatAlerts não existe)');
  else{await p.waitForTimeout(1500);
   const graf=()=>p.evaluate(()=>window.Chart?[...document.querySelectorAll('#main canvas')].filter(c=>Chart.getChart(c)).length:-1);
   // Painel
   await p.waitForFunction(()=>/Dados: (base de dados partilhada|neste navegador)/.test(document.body.innerText),null,{timeout:10000}).catch(()=>erros.push('Dados: não acabaram de carregar'));
   const painel=await p.evaluate(()=>{const R=[...document.querySelectorAll('#main a.kpi[href="#modelos"]')],mau=R.some(x=>/Atenção|Risco alto/.test(x.querySelector('.v').textContent)),fora=R.some(x=>x.checkVisibility());
    document.querySelector('[data-det=painelMais]').open=true;const t=document.querySelector('#main')?.innerText||'';return{carregou:!/A carregar o pomar/.test(t)&&t.length>200,alertas:[...document.querySelectorAll('#main .alc h2')].some(h=>/^(Sem alertas de tratamento|Alertas de tratamento|Alertas em pausa)\b/.test(h.innerText.trim())),riscos:/Riscos/.test(t)&&/Pedrado/.test(t),escondido:mau&&!fora,lista:R.map(x=>x.querySelector('.l').textContent+'='+x.querySelector('.v').textContent).join(', ')}});
   if(process.env.VER)console.log('riscos:',painel.lista);
   if(!painel.carregou)erros.push('Painel: não carregou');
   if(!painel.alertas)erros.push('Painel: falta o cartão de alertas');
   if(!painel.riscos)erros.push('Painel: falta o resumo dos riscos');
   if(painel.escondido)erros.push('Painel: um risco em atenção ou alto não pode ficar em «Ver mais»');
   const gp=await graf();if(gp<0)erros.push('Chart.js não carregou (sem rede? use CHART_JS=/caminho/chart.umd.js)');
   // Gráficos noutros ecrãs
   if(gp>=0)for(const r of ['meteo','modelos','previsao']){await p.evaluate(r=>location.hash=r,r);await p.waitForTimeout(800);if(!await graf())erros.push(`${r}: nenhum gráfico desenhado`)}
   // Alertas
   const al=await p.evaluate(()=>{try{const l=treatAlerts();return Array.isArray(l)&&l.every(a=>a.id&&a.t)?null:'lista inválida'}catch(e){return e.message}});
   if(al)erros.push('Alertas: '+al)}
 }catch(e){erros.push('teste: '+e.message)}
 await b.close();
 console.log(erros.length?[...new Set(erros)].join('\n'):'OK');process.exit(erros.length?1:0)})();
