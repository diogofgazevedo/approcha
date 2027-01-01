// Notificações na app: ativar, pedir teste, estado do último envio, desligar e renovar; e o service worker a mostrar e a abrir.
// O registo no serviço do navegador é imitado (não há Google nem Apple aqui); a entrega ao service worker é a do próprio Chromium.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict');
const RAIZ=path.resolve(__dirname,'..'),TIPO={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const PUB='BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
(async()=>{const {demo}=await import('./demo.mjs');
 const s=http.createServer((q,r)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u==='/')u='/index.html';
  const f=u==='/supa.js'?path.join(__dirname,'supabase_falso.js'):path.join(RAIZ,u);if(!f.startsWith(RAIZ+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);return r.end()}
  let b=fs.readFileSync(f);if(/\.(js|html)$/.test(u))b=String(b).replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^'"]*/g,'/supa.js').replace(/https:\/\/cdn\.jsdelivr\.net[^'"]*/g,'/nada.js').replace(/ integrity="[^"]*"/g,'');r.writeHead(200,{'content-type':TIPO[path.extname(f)]||'application/octet-stream'});r.end(b)}).listen(0,'127.0.0.1');
 await new Promise(r=>s.once('listening',r));const base='http://localhost:'+s.address().port,b=await chromium.launch({channel:'chromium'}).catch(()=>chromium.launch());
 const abre=async(config,{ua,guardado,perm=true}={})=>{const c=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',viewport:{width:390,height:844},...(ua?{userAgent:ua}:{})});if(perm)await c.grantPermissions(['notifications'],{origin:base});
  const p=await c.newPage(),erros=[];p.on('pageerror',e=>erros.push(e.message));const db=demo();db.config=[...db.config.filter(x=>!/^push/.test(x.id)),...config];
  await p.addInitScript(([D,g])=>{window.__FALSO={sessao:true,db:JSON.parse(D)};window.__N=0;let sub=null;if(g)localStorage.setItem('approcha-push',g);
   const novo=o=>{const n=++window.__N,e='https://fcm.googleapis.com/fcm/send/'+n;window.__CHAVE=o&&btoa(String.fromCharCode(...o.applicationServerKey));return sub={endpoint:e,unsubscribe:async()=>{sub=null;return true},toJSON:()=>({endpoint:e,keys:{p256dh:'P'+n,auth:'A'+n}})}};
   if(window.PushManager){PushManager.prototype.getSubscription=async()=>sub;PushManager.prototype.subscribe=async o=>{if(!o.userVisibleOnly)throw Error('x');return novo(o)}}
   Notification.requestPermission=async()=>'granted'},[JSON.stringify(db),guardado]);
  await p.goto(base+'/#definicoes');await p.waitForSelector('#avisos');await p.waitForFunction(()=>/Dados: base de dados partilhada/.test(document.body.textContent));
  const diz=t=>p.waitForFunction(t=>document.querySelector('#avE').textContent.includes(t),t,{timeout:8000}),docs=()=>p.evaluate(async()=>{const {S}=await import('./js/dados.js');return[...S.config.values()].filter(x=>/^push_/.test(x.id))});
  return{c,p,erros,diz,docs,poe:o=>p.evaluate(async o=>{const{S}=await import('./js/dados.js');S.config.set(o.id,o);(await import('./js/avisos.js')).afterAvisos()},o)}};
 try{
  let a=await abre([]);await a.diz('Ainda não estão preparadas');assert.equal(await a.p.locator('#avB button').count(),0);await a.c.close();
  a=await abre([],{ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'});await a.diz('Instale primeiro a app no iPhone');await a.c.close();
  console.log('OK · Diz o que falta: chave por guardar, iPhone sem a app instalada');
  a=await abre([{id:'push',publica:PUB,disp:{}}]);await a.diz('Desligadas neste aparelho');assert.deepEqual(await a.docs(),[]);
  await a.p.click('#avB >> text=Ativar notificações');await a.diz('ainda sem nenhum envio');let d=await a.docs();assert.equal(d.length,1);
  assert.deepEqual(d[0].sub,{endpoint:'https://fcm.googleapis.com/fcm/send/1',keys:{p256dh:'P1',auth:'A1'}});assert.equal(d[0].publica,PUB);assert.equal(Buffer.from(await a.p.evaluate(()=>__CHAVE),'base64').toString('base64url'),PUB);
  await a.p.click('text=Enviar teste');await a.diz('teste a caminho');d=await a.docs();assert.ok(d[0].teste);
  if(process.env.CAPTURA){await a.p.waitForTimeout(1500);await a.p.locator('#avisos').screenshot({path:process.env.CAPTURA})}
  const id=d[0].id,env=(x)=>a.poe({id:'push',publica:PUB,disp:{[id]:{teste:d[0].teste,em:'2027-04-10T10:00:00Z',...x}}});
  await env({ok:true});await a.diz('Último envio aceite a 10/04, 11:00');await env({ok:false,cod:503});await a.diz('O último envio falhou');
  await env({ok:false,cod:410});await a.diz('deixou de aceitar');await a.p.click('#avB >> text=Ativar notificações');await a.diz('ainda sem nenhum envio');d=await a.docs();assert.equal(d.length,1,'o endereço antigo sai');assert.notEqual(d[0].id,id);
  await a.p.click('#avB >> text=Desligar');await a.diz('Desligadas neste aparelho');assert.deepEqual(await a.docs(),[]);assert.equal(await a.p.evaluate(()=>localStorage.getItem('approcha-push')),null);
  console.log('OK · Ativar, pedir teste, ver se foi aceite, voltar a ativar e desligar');
  // service worker verdadeiro
  const cd=await a.c.newCDPSession(a.p);let reg;cd.on('ServiceWorker.workerRegistrationUpdated',e=>{for(const r of e.registrations)if(r.scopeURL.startsWith(base))reg=r.registrationId});
  await cd.send('ServiceWorker.enable');await a.p.evaluate(()=>navigator.serviceWorker.ready);for(let i=0;i<50&&!reg;i++)await a.p.waitForTimeout(100);
  const empurra=x=>cd.send('ServiceWorker.deliverPushMessage',{origin:base,registrationId:reg,data:x}),vistas=()=>a.p.evaluate(async()=>(await (await navigator.serviceWorker.ready).getNotifications()).map(n=>[n.title,n.body,n.tag,n.data]));
  const espera=async n=>{let v;for(let i=0;i<50;i++){v=await vistas();if(v.length===n)return v;await a.p.waitForTimeout(100)}return v};
  await empurra(JSON.stringify({t:'Pedrado',c:'Tratar',tag:'alertas',u:'#estado'}));assert.deepEqual(await espera(1),[['Pedrado','Tratar','alertas','#estado']]);
  await empurra('isto não é JSON');const v=await espera(2);assert.deepEqual(v.find(x=>x[2]==='approcha'),['AppRocha','Há novidades na app.','approcha','#painel']);
  await empurra(JSON.stringify({t:'x',c:'y',tag:'mau',u:'https://mau.test'}));assert.equal((await espera(3)).find(x=>x[2]==='mau')[3],'#painel','nunca abre outro site');
  const sw=a.c.serviceWorkers()[0];assert.ok(sw,'service worker');
  const abriu=await sw.evaluate(async()=>{let u;const n=(await self.registration.getNotifications()).find(x=>x.tag==='alertas'),orig=self.clients.openWindow,m=self.clients.matchAll;self.clients.openWindow=async x=>{u=x};self.clients.matchAll=async()=>[];
   const e=new NotificationEvent('notificationclick',{notification:n});const w=[];e.waitUntil=p=>w.push(p);self.dispatchEvent(e);await Promise.all(w);self.clients.openWindow=orig;self.clients.matchAll=m;return u});
  assert.equal(abriu,base+'/#estado');assert.deepEqual(a.erros,[]);await a.c.close();
  console.log('OK · O service worker mostra a notificação, aguenta uma estragada e abre o ecrã certo');
  // o telemóvel perdeu o endereço: renova-se sozinho ao abrir; quem nunca ativou não é incomodado
  a=await abre([{id:'push',publica:PUB,disp:{}},{id:'push_velho',publica:PUB,sub:{endpoint:'https://fcm.googleapis.com/fcm/send/velho',keys:{}}}],{guardado:'push_velho'});await a.diz('ainda sem nenhum envio').catch(async()=>a.diz('ainda sem nenhum envio'));
  d=await a.docs();assert.equal(d.length,1);assert.notEqual(d[0].id,'push_velho');assert.deepEqual(a.erros,[]);await a.c.close();console.log('OK · Endereço perdido: renova-se ao abrir a app');
 }finally{await b.close();s.close()}})().catch(e=>{console.error(e);process.exit(1)});
