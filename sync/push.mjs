#!/usr/bin/env node
// Notificações da própria AppRocha (Web Push), no fim do hora.yml: node sync/push.mjs
// Cada telemóvel que as ativou tem um documento config/push_<id> com o endereço que a Google, a Apple, a Mozilla ou a Microsoft
// lhe deu (escrito só pela app, js/avisos.js). O que já se enviou a cada um, e se foi aceite, fica em config/push (escrito só aqui).
// Ambiente: SUPABASE_URL, SUPABASE_SERVICE_KEY, SUPABASE_DONO e PUSH_SEGREDO, um texto aleatório com 32 caracteres ou mais, de onde
// nasce sempre o mesmo par de chaves. A parte pública vai para config/push; a privada nunca se grava nem se mostra.
// Sem dependências. O registo desta tarefa é público: só contagens, nunca o texto dos avisos nem os endereços.
import {createCipheriv,createECDH,createHash,createPrivateKey,hkdfSync,randomBytes,sign} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const MIN=6e4,DIA=864e5,SITE='https://approcha.approcha.workers.dev/',b64=b=>Buffer.from(b).toString('base64url'),de64=s=>Buffer.from(String(s||''),'base64url');
// só se fala com os serviços de notificações dos navegadores, diga a base o que disser
const SERVICOS=/^(fcm\.googleapis\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com)$/;

// ---- chaves e cifra (RFC 8291, 8188 e 8292) ----
export function chaves(segredo){
 const s=String(segredo||'').trim();if(s.length<32)return null;
 for(let i=0;;i++){const e=createECDH('prime256v1'),d=Buffer.from(hkdfSync('sha256',s,'approcha-push','vapid '+i,32));
  try{e.setPrivateKey(d)}catch{continue}
  const p=e.getPublicKey();return{publica:b64(p),privada:createPrivateKey({key:{kty:'EC',crv:'P-256',d:b64(d),x:b64(p.subarray(1,33)),y:b64(p.subarray(33))},format:'jwk'})}}
}
// `fixo`: só para o exemplo oficial, nos testes
export function cifrar(texto,{p256dh,auth},fixo={}){
 const ua=de64(p256dh),seg=de64(auth);if(ua.length!==65||ua[0]!==4||seg.length!==16)throw Error('chaves do aparelho inválidas');
 const e=createECDH('prime256v1');fixo.privada?e.setPrivateKey(de64(fixo.privada)):e.generateKeys();
 const as=e.getPublicKey(),sal=fixo.sal?de64(fixo.sal):randomBytes(16),h=(k,s,i,n)=>Buffer.from(hkdfSync('sha256',k,s,i,n));
 const ikm=h(e.computeSecret(ua),seg,Buffer.concat([Buffer.from('WebPush: info\0'),ua,as]),32);
 const c=createCipheriv('aes-128-gcm',h(ikm,sal,'Content-Encoding: aes128gcm\0',16),h(ikm,sal,'Content-Encoding: nonce\0',12));
 const tam=Buffer.alloc(5);tam.writeUInt32BE(4096);tam[4]=as.length;
 return Buffer.concat([sal,tam,as,c.update(Buffer.concat([Buffer.from(texto),Buffer.from([2])])),c.final(),c.getAuthTag()]);
}
export function autorizar(endpoint,K,agora){
 const p=[{typ:'JWT',alg:'ES256'},{aud:new URL(endpoint).origin,exp:Math.floor(agora/1e3)+12*3600,sub:SITE}].map(o=>b64(JSON.stringify(o))).join('.');
 return`vapid t=${p}.${b64(sign('sha256',Buffer.from(p),{key:K.privada,dsaEncoding:'ieee-p1363'}))}, k=${K.publica}`;
}
export async function enviar(sub,msg,K,agora,busca=fetch){
 try{
  const u=new URL(sub.endpoint);if(u.protocol!=='https:'||!SERVICOS.test(u.hostname))return'endereço recusado';
  const r=await busca(u.href,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),body:cifrar(JSON.stringify(msg),sub.keys||{}),
   headers:{Authorization:autorizar(u.href,K,agora),'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:String(12*3600),Urgency:'high'}});
  return r.ok?0:r.status;
 }catch(e){return/inválidas/.test(e.message)?'chaves inválidas':'sem resposta'}
}

// ---- o que há a dizer a um aparelho ----
const limpo=s=>String(s??'').replace(/<[^>]*>/g,'').replace(/&(lt|gt|quot|#39|nbsp|amp);/g,(_,k)=>({lt:'<',gt:'>',quot:'"','#39':"'",nbsp:' ',amp:'&'})[k]).replace(/\s+/g,' ').trim();
const curto=(s,n)=>{s=limpo(s);return s.length>n?s.slice(0,n-1)+'…':s};
const noutroDia=(d,agora)=>(Date.parse(agora.dia)-Date.parse(d))/DIA;
// st: o que já se enviou a este aparelho. Cada mensagem traz `feito(st)`, que só se aplica se o serviço a aceitar: o que falhar repete-se
// na passagem seguinte. Avisos só das 7h às 22h; um teste pedido na app, a qualquer hora.
export function decidir(ap,st,{alertas,vigia},agora){
 const M=[];
 if(ap.teste&&ap.teste!==st.teste)M.push({msg:{t:'AppRocha',c:'Teste: as notificações chegam a este aparelho.',tag:'teste',u:'#definicoes'},feito:s=>{s.teste=ap.teste}});
 if(agora.h<7||agora.h>=22)return M;
 const novos=(alertas?.lista||[]).filter(a=>a.id&&!(st.env?.[a.id]&&noutroDia(st.env[a.id],agora)<=5)).sort((a,b)=>(b.n||0)-(a.n||0));
 if(novos.length)M.push({msg:{...(novos.length===1?{t:curto(novos[0].t,80),c:curto(novos[0].s,300)}:{t:novos.length+' alertas de tratamento',c:curto(novos.map(a=>limpo(a.t)).join('; '),300)}),tag:'alertas',u:'#painel'},
  feito:s=>{s.env={...s.env,...Object.fromEntries(novos.map(a=>[a.id,agora.dia]))}}});
 // só com uma vigia desta passagem: uma antiga não prova que o problema continua nem que acabou
 if(vigia?.visto&&Math.abs(agora.t-Date.parse(vigia.visto))<30*MIN){
  const P=vigia.prob||{},maus=Object.entries(P).filter(([k,p])=>p.n>=2&&agora.t-Date.parse(p.desde)>=60*MIN&&!st.falhas?.[k]),voltou=Object.entries(st.falhas||{}).filter(([k])=>!P[k]);
  if(maus.length)M.push({msg:{t:'Dados da AppRocha com problemas',c:curto(maus.map(([,p])=>p.txt).join('; '),300),tag:'falhas',u:'#estado'},feito:s=>{s.falhas={...s.falhas,...Object.fromEntries(maus.map(([k,p])=>[k,curto(p.nome||p.txt,80)]))}}});
  if(voltou.length)M.push({msg:{t:'Já voltou a funcionar',c:curto(voltou.map(([,n])=>n).join('; '),300),tag:'falhas',u:'#estado'},feito:s=>{s.falhas=Object.fromEntries(Object.entries(s.falhas||{}).filter(([k])=>P[k]))}});
 }
 return M;
}

const lisboa=t=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Lisbon',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit'}).formatToParts(t).map(x=>[x.type,x.value]));return{t,dia:`${p.year}-${p.month}-${p.day}`,h:+p.hour}};
export async function correr(env,busca=fetch,t=Date.now(),diz=console.log){
 const K=chaves(env.PUSH_SEGREDO);if(!K)return diz('notificações: '+(env.PUSH_SEGREDO?'o PUSH_SEGREDO tem menos de 32 caracteres':'sem PUSH_SEGREDO, desligadas'));
 const key=env.SUPABASE_SERVICE_KEY,base=String(env.SUPABASE_URL||'').replace(/\/$/,'')+'/rest/v1/docs',cab={apikey:key,'Content-Type':'application/json',...(key?.startsWith('eyJ')?{Authorization:'Bearer '+key}:{})},dono=encodeURIComponent(env.SUPABASE_DONO);
 const r=await busca(`${base}?select=id,dados&colecao=eq.config&dono=eq.${dono}&or=(id.like.push*,id.in.(alertas,vigia))`,{headers:cab,signal:AbortSignal.timeout(30000)});
 if(!r.ok)return diz('notificações: a base respondeu '+r.status);
 const C=Object.fromEntries((await r.json()).map(d=>[d.id,d.dados])),velho=C.push||{},agora=lisboa(t),novo={id:'push',publica:K.publica,disp:{}};let n=0,falhas=0;
 for(const[id,ap]of Object.entries(C)){
  if(!id.startsWith('push_')||!ap?.sub)continue;
  const st={...velho.disp?.[id]};novo.disp[id]=st;
  // ativado com outra chave, ou dado como acabado pelo serviço: só volta quando a pessoa o ativar de novo (fica com outro id)
  if(ap.publica!==K.publica){st.ok=false;st.cod='chave';continue}
  if(st.cod===404||st.cod===410)continue;
  for(const{msg,feito}of decidir(ap,st,C,agora)){
   const cod=await enviar(ap.sub,msg,K,t,busca);st.em=new Date(t).toISOString();st.ok=!cod;
   if(cod){st.cod=cod;falhas++;break}
   delete st.cod;feito(st);n++;
  }
  // um alerta que continua na lista não é novo, dure o que durar: só volta a avisar se tiver desaparecido mais de 5 dias
  const L=new Set((C.alertas?.lista||[]).map(a=>a.id));
  if(st.env)st.env=Object.fromEntries(Object.entries(st.env).map(([k,d])=>[k,L.has(k)&&noutroDia(d,agora)<=5?agora.dia:d]).filter(([,d])=>noutroDia(d,agora)<=30));
 }
 if(JSON.stringify(novo)!==JSON.stringify({id:'push',publica:velho.publica,disp:velho.disp})){
  const g=await busca(base+'?on_conflict=colecao,id',{method:'POST',headers:{...cab,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify([{colecao:'config',id:'push',dados:novo,dono:env.SUPABASE_DONO}]),signal:AbortSignal.timeout(30000)});
  if(!g.ok)diz('notificações: estado não gravado ('+g.status+')');
 }
 diz(`notificações: ${Object.keys(novo.disp).length} aparelho(s), ${n} enviada(s), ${falhas} recusada(s)`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await correr(process.env).catch(e=>console.log('notificações: '+(e.name||'erro')));
