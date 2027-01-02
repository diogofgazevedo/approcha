// Leitura por versões (js/bd.js): a app fica igual à base e só pede o que mudou. O «servidor» vive aqui e sobrevive aos recarregamentos.
const {chromium}=require('playwright');const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const RAIZ=path.resolve(__dirname,'..');
const srv=new Map();const chave=(c,i)=>c+'|'+i;let pedidos=[],falha=false;
const poe=(c,id,dados)=>{const k=chave(c,id),a=srv.get(k);srv.set(k,{colecao:c,id,dados:JSON.parse(JSON.stringify(dados)),versao:(a?.versao||0)+1});return srv.get(k)};
const SB=`export const createClient=()=>({auth:{getSession:async()=>({data:{session:{user:{id:'d'}}}})},
 channel(){const c={on(e,f,cb){window.__rt=cb;return c},subscribe(){return c}};return c},
 from(){const q={op:'ler'};const p=new Proxy(q,{get(_,k){if(k==='then')return (ok,er)=>window.__srv(JSON.stringify(q)).then(r=>ok(JSON.parse(r)),er);
  return (a,b,x)=>{if(k==='select')q.campos=a;if(k==='eq')q[a]=b;if(k==='in')q.ids=b;if(k==='range')q.r=[a,b];if(k==='upsert'){q.op='upsert';q.linhas=[].concat(a)}if(k==='delete')q.op='delete';if(k==='update'){q.op='update';q.novo=a}return p}}});return p}})`;
const responde=async t=>{const q=JSON.parse(t);if(falha)return JSON.stringify({data:null,error:{message:'Failed to fetch',code:''}});
 if(q.op==='upsert')return JSON.stringify({data:q.linhas.map(l=>{const{id,versao}=poe(l.colecao,l.id,l.dados);return{id,versao}}),error:null});
 // como na base: a mudança só entra se a versão for a que se diz
 if(q.op==='update'){const a=srv.get(chave(q.colecao,q.id));if(!a||a.versao!==q.versao)return '{"data":[],"error":null}';const{versao}=poe(q.colecao,q.id,q.novo.dados);return JSON.stringify({data:[{id:q.id,versao}],error:null})}
 if(q.op==='delete'){const a=srv.get(chave(q.colecao,q.id)),ok=a&&(q.versao==null||a.versao===q.versao);if(ok)srv.delete(chave(q.colecao,q.id));return JSON.stringify({data:ok?[{id:q.id}]:[],error:null})}
 const f=q.campos.split(','),d=[...srv.values()].filter(x=>x.colecao===q.colecao&&(!q.ids||q.ids.includes(x.id))&&(!q.id||q.id===x.id)).sort((a,b)=>a.id<b.id?-1:1).slice(q.r?.[0]||0,q.r?q.r[1]+1:undefined).map(x=>Object.fromEntries(f.map(k=>[k,x[k]])));
 const r=JSON.stringify({data:d,error:null});pedidos.push({c:q.colecao,campos:q.campos,n:d.length,b:r.length});return r};
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});try{
 const p=await (await b.newContext({serviceWorkers:'block'})).newPage(),erros=[];p.setDefaultTimeout(8000);p.on('pageerror',e=>erros.push(e.message));await p.exposeFunction('__srv',responde);
 await p.route(/^https?:/,r=>{const u=new URL(r.request().url()),js='text/javascript';if(u.hostname!=='approcha.local')return u.pathname.includes('supabase-js')?r.fulfill({body:SB,contentType:js}):r.abort();
  return u.pathname==='/v.html'?r.fulfill({body:'<!doctype html>',contentType:'text/html'}):r.fulfill({path:path.join(RAIZ,u.pathname),contentType:js})});
 for(let i=0;i<1200;i++)poe('meteo','m'+String(i).padStart(4,'0'),{x:i,t:'a'.repeat(200)});poe('config','geral',{a:1});
 const abre=async()=>{await p.goto('http://approcha.local/v.html');pedidos=[];await p.evaluate(async()=>{const {abrirBD}=await import('./js/bd.js');window.db=abrirBD();window.est={};window.avisos=0;for(const c of ['meteo','config'])db.collection(c).onSnapshot(s=>{est[c]=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));if(!s.metadata.fromCache)avisos++},()=>{})});await p.waitForFunction(()=>avisos>=2||window.__semrede,null)};
 const igual=async m=>{const e=await p.evaluate(()=>est),s={meteo:{},config:{}};for(const x of srv.values())s[x.colecao][x.id]=x.dados;assert.deepEqual(e,s,m)};
 const guarda=()=>p.waitForTimeout(1700),bytes=()=>pedidos.reduce((a,x)=>a+x.b,0),docs=()=>pedidos.filter(x=>x.campos.includes('dados')).reduce((a,x)=>a+x.n,0);
 await abre();await igual('primeira leitura');const cheia=bytes();assert.equal(docs(),1201);await guarda();
 await abre();await igual('nada mudou');assert.equal(docs(),0);console.log('   primeira abertura',cheia,'bytes; seguinte',bytes());assert.ok(bytes()<cheia/5);
 poe('meteo','m0005',{x:'novo'});poe('meteo','m9999',{x:'criado'});srv.delete(chave('meteo','m0007'));
 await abre();await igual('alterado, criado e apagado noutro sítio');assert.equal(docs(),2);await guarda();
 // escrita aqui: não duplica e fica igual
 await p.evaluate(()=>db.collection('config').doc('geral').set({a:2}));await p.evaluate(()=>db.collection('config').doc('novo').set({b:1}));await guarda();assert.deepEqual(srv.get('config|geral').dados,{a:2});assert.equal([...srv.values()].filter(x=>x.colecao==='config').length,2);
 await abre();await igual('depois de escrever');await guarda();
 // sem rede: a escrita fica na fila, sobrevive a reabrir e chega à base; o que mudou lá entretanto também vem
 falha=true;await p.evaluate(()=>db.collection('config').doc('campo').set({c:3}));await p.waitForTimeout(100);await guarda();assert.equal(srv.has('config|campo'),false);poe('meteo','m0001',{x:'entretanto'});falha=false;
 await abre();await p.waitForFunction(()=>est.config.campo?.c===3);await p.evaluate(()=>db.enviar());assert.deepEqual(srv.get('config|campo').dados,{c:3});await guarda();await abre();await igual('fila enviada');
 // tempo real a chegar a meio da leitura: ganha a versão mais nova
 await guarda();poe('meteo','m0002',{x:'v2'});
 await p.goto('http://approcha.local/v.html');await p.evaluate(async()=>{const {abrirBD}=await import('./js/bd.js');window.db=abrirBD();window.est={};window.avisos=0;db.collection('meteo').onSnapshot(s=>{est.meteo=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));if(!s.metadata.fromCache)avisos++})});
 await p.waitForFunction(()=>avisos>=1);const nova=poe('meteo','m0002',{x:'v3'});await p.evaluate(n=>{__rt({eventType:'UPDATE',new:n});__rt({eventType:'DELETE',old:{colecao:'meteo',id:'m0003'}})},nova);srv.delete('meteo|m0003');await guarda();
 await abre();await igual('depois do tempo real');assert.equal(docs(),0,'o que veio em tempo real não se volta a pedir');
 // cópia antiga, sem versões (quem já usa a app): lê tudo uma vez
 await p.evaluate(()=>new Promise(r=>{const q=indexedDB.open('approcha',1);q.onsuccess=()=>{const t=q.result.transaction('col','readwrite'),o=t.objectStore('col');o.delete('versoes:meteo');o.put({m0001:{x:'velho'},zombi:{x:1}},'meteo');t.oncomplete=()=>{q.result.close();r()}}}));
 await abre();await igual('cópia antiga');assert.deepEqual(erros,[]);console.log('OK · App igual à base, a pedir só o que mudou');
}finally{await b.close()}})().catch(e=>{console.error(String(e.stack||e).slice(0,1500));process.exit(1)});
