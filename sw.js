// AppRocha a funcionar sem rede: guarda a própria app (páginas, estilos, código, bibliotecas e letras).
// Os dados ficam no IndexedDB (js/bd.js). Ficheiros do site: primeiro a rede (para vir sempre a versão nova), se falhar a cópia.
// Bibliotecas do jsdelivr e letras do Google: primeiro a cópia (os endereços têm versão fixa).
const V='approcha-v19';
const APP=['./','index.html','css/estilo.css','manifest.webmanifest','img/icon.png','img/icon512.png','img/logo.png','img/apple.png',...['inverno','gomos','fim','frutinho','jovem','tres','pera','carga','linhas'].map(f=>'img/ciclo/'+f+'.webp'),'css/pomar.css',
 ...['memoria','curso','lotes','pagamentos','partilha','fotos','custos','dgav','dia','sinc','ativa','precos','caderno','historico','main','util','aplicacoes','intervalo','conformidade','culturas','colheita','revisao','balancos','unidades','rotulo','rotulo_ler','rotulo_ocr','ia','perguntas','perguntas-texto','perguntar','cruzar','catalogo','catfert','dados','bd','config','modelos','alertas','avisos','estado','copia','epocas','painel','meteo','registos','tratamentos','parcelas','concelho','graficos','stock','frase','orcamentos'].map(f=>'js/'+f+'.js')];
const CDN=['https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js','https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm'];
// o supabase-js do jsdelivr importa outros módulos (/npm/...): guardar também esses
async function guardarCDN(c,url,vistos){
 if(vistos.has(url)||vistos.size>60)return;vistos.add(url);
 try{const r=await fetch(url);if(!r.ok)return;await c.put(url,r.clone());
  if(!/\+esm$|\.mjs$/.test(url))return;const txt=await r.text();
  const deps=[...txt.matchAll(/(?:from|import)\s*\(?\s*["'](\/npm\/[^"']+)["']/g)].map(m=>'https://cdn.jsdelivr.net'+m[1]);
  await Promise.all(deps.map(u=>guardarCDN(c,u,vistos)))}catch(e){}
}
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil((async()=>{const c=await caches.open(V);
 await Promise.all(APP.map(u=>fetch(u,{cache:'reload'}).then(r=>r.ok&&c.put(u,r)).catch(()=>{})));
 const v=new Set();for(const u of CDN)await guardarCDN(c,u,v)})())});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==V)await caches.delete(k);await self.clients.claim()})()));
// Notificações (sync/push.mjs): {t: título, c: texto, tag, u: '#rota'}. Mostra-se sempre uma, mesmo que a mensagem venha estragada.
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){}
 e.waitUntil(self.registration.showNotification(d.t||'AppRocha',{body:d.c||'Há novidades na app.',tag:d.tag||'approcha',renotify:true,lang:'pt-PT',icon:'img/icon.png',data:/^#[\w-]+$/.test(d.u||'')?d.u:'#painel'}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const u=new URL('./'+e.notification.data,self.registration.scope).href;
 e.waitUntil((async()=>{const j=(await self.clients.matchAll({type:'window',includeUncontrolled:true}))[0];
  if(j)try{await j.focus();return await j.navigate(u)}catch(x){}
  return self.clients.openWindow(u)})())});
self.addEventListener('fetch',e=>{
 const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 if(u.origin===location.origin&&u.pathname.startsWith('/api/'))return;   // serviço de IA: nunca em cache
 if(u.origin===location.origin){
  e.respondWith((async()=>{const c=await caches.open(V);
   if(u.pathname.includes('/img/ciclo/')){const h=await c.match(r);if(h)return h}   // fotografias: não gastam rede no campo
   try{const n=await fetch(r);if(n.ok&&!u.pathname.startsWith('/orto/'))c.put(r.mode==='navigate'?'index.html':r,n.clone());return n}
   catch(x){return (await c.match(r,{ignoreSearch:true}))||(r.mode==='navigate'?await c.match('index.html'):undefined)||Response.error()}})());
  return}
 if(u.hostname==='cdn.jsdelivr.net'||u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'){
  e.respondWith((async()=>{const c=await caches.open(V);const h=await c.match(r,{ignoreVary:true});if(h)return h;
   const n=await fetch(r);if(n.ok||n.type==='opaque')c.put(r,n.clone());return n})());
 }
 // Supabase, estações e mosaicos do mapa: sempre pela rede (os dados sem rede vêm do IndexedDB)
});
