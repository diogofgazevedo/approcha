// Calcula os alertas de tratamento da AppRocha com o mesmo código da app.
// Uso: node alertas.js <index.html> <pasta com coleção.jsonl> <saída.json>
// Cada ficheiro <coleção>.jsonl é a saída de db_list (as_file): uma linha {id,data,version} por documento.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const [,,html,dir,saida]=process.argv;
const db={};
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.jsonl'))){
 db[f.replace('.jsonl','')]=fs.readFileSync(path.join(dir,f),'utf8').split('\n').filter(Boolean).map(l=>{const o=JSON.parse(l);return{...o.data,id:o.id||o.data.id}})}
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({timezoneId:'Europe/Lisbon',locale:'pt-PT'})).newPage();
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(D=>{const d=JSON.parse(D);window.claude={use:async n=>n==='db'?{collection:c=>({onSnapshot:cb=>{setTimeout(()=>cb({docs:(d[c]||[]).map(o=>({id:o.id,data:()=>o})),metadata:{fromCache:false}}),50);return()=>{}},doc:()=>({set:async()=>{},delete:async()=>{}})})}:null}},JSON.stringify(db));
 // os módulos (js/*.js) não carregam por file://: serve a pasta da app num endereço local fictício e bloqueia o resto da rede
 const raiz=path.dirname(path.resolve(html)),TIPO={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'};
 await p.route(/^https?:/,r=>{const u=new URL(r.request().url());if(u.hostname!=='approcha.local')return r.abort();const f=path.join(raiz,decodeURIComponent(u.pathname));if(!f.startsWith(raiz)||!fs.existsSync(f))return r.fulfill({status:404,body:''});return r.fulfill({path:f,contentType:TIPO[path.extname(f)]||'application/octet-stream'})});
 await p.goto('http://approcha.local/'+path.basename(html)+'#painel');await p.waitForFunction(()=>window.treatAlerts,null,{timeout:20000});await p.waitForTimeout(1500);
 const lista=await p.evaluate(()=>treatAlerts().map(({id,n,tipo,t,s,dia})=>({id,n,tipo,t,s:s.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&'),dia})));
 await b.close();
 const out={id:'alertas',ts:new Date().toISOString(),lista};fs.writeFileSync(saida,JSON.stringify(out));
 console.log(JSON.stringify({n:lista.length,ids:lista.map(a=>a.id),errs}))})().catch(e=>{console.error('ERRO',e.message);process.exit(1)});
