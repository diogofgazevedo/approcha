// node --test testes/push.mjs — notificações (sync/push.mjs): cifra da norma, o que se envia e a quem. Tudo simulado, nada sai daqui.
import test from 'node:test';import assert from 'node:assert/strict';import{createDecipheriv,createECDH,createPublicKey,hkdfSync,randomBytes,verify}from'node:crypto';
import{chaves,cifrar,autorizar,decidir,correr}from'../sync/push.mjs';
const MIN=6e4,S='um texto aleatorio so para testes 0123',T0=Date.parse('2027-04-10T10:00:00Z'),b=x=>Buffer.from(x,'base64url');
test('cifra igual ao exemplo oficial (RFC 8291, secção 5)',()=>{
 const r=cifrar('When I grow up, I want to be a watermelon',{p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',auth:'BTBZMqHH6r4Tts7J_aSIgg'},{privada:'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',sal:'DGv6ra1nlYgDCS1FRnbzlw'});
 assert.equal(r.toString('base64url'),'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')});
test('chaves: do mesmo segredo nasce sempre a mesma, um curto não serve, e a autorização confere',()=>{
 const K=chaves(S);assert.equal(chaves(' '+S+'\n').publica,K.publica);assert.notEqual(chaves(S+'x').publica,K.publica);assert.equal(chaves('curto'),null);assert.equal(chaves(undefined),null);
 const a=autorizar('https://fcm.googleapis.com/x/1',K,T0),[,h,p,s]=/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=/.exec(a),pub=b(K.publica),c=JSON.parse(b(p));
 assert.ok(verify('sha256',Buffer.from(h+'.'+p),{key:createPublicKey({key:{kty:'EC',crv:'P-256',x:pub.subarray(1,33).toString('base64url'),y:pub.subarray(33).toString('base64url')},format:'jwk'}),dsaEncoding:'ieee-p1363'},b(s)));
 assert.equal(c.aud,'https://fcm.googleapis.com');assert.ok(c.exp-T0/1e3<=86400);assert.doesNotMatch(JSON.stringify(c),/@/,'sem email do dono')});
// um telemóvel de faz de conta, que decifra como o navegador
function aparelho(){const e=createECDH('prime256v1');e.generateKeys();const auth=randomBytes(16),h=(k,s,i,n)=>Buffer.from(hkdfSync('sha256',k,s,i,n));
 return{keys:{p256dh:e.getPublicKey('base64url'),auth:auth.toString('base64url')},abre(c){const sal=c.subarray(0,16),as=c.subarray(21,86),ikm=h(e.computeSecret(as),auth,Buffer.concat([Buffer.from('WebPush: info\0'),e.getPublicKey(),as]),32),d=createDecipheriv('aes-128-gcm',h(ikm,sal,'Content-Encoding: aes128gcm\0',16),h(ikm,sal,'Content-Encoding: nonce\0',12)),x=c.subarray(86);d.setAuthTag(x.subarray(-16));const t=Buffer.concat([d.update(x.subarray(0,-16)),d.final()]);assert.equal(t.at(-1),2);return JSON.parse(t.subarray(0,-1))}}}
function mundo(nomes=['a']){
 const m={t:T0,cfg:{},disse:[],veio:[],cod:{},pedidos:[],gravou:0},env={SUPABASE_URL:'https://b.test',SUPABASE_SERVICE_KEY:'segBase',SUPABASE_DONO:'dono',PUSH_SEGREDO:S};
 const A=Object.fromEntries(nomes.map(n=>{const a=aparelho();m.cfg['push_'+n]={id:'push_'+n,publica:chaves(S).publica,sub:{endpoint:'https://fcm.googleapis.com/fcm/send/'+n,keys:a.keys}};return[n,a]}));
 m.busca=async(u,i={})=>{const U=new URL(u);m.pedidos.push(U.host);
  if(U.host==='b.test'){assert.equal(i.headers.apikey,'segBase');if(i.method==='POST'){m.gravou++;const d=JSON.parse(i.body);assert.equal(d.length,1);assert.equal(d[0].id,'push','só escreve o seu documento');m.cfg.push=d[0].dados;return new Response(null,{status:201})}
   return Response.json(Object.entries(m.cfg).map(([id,dados])=>({id,dados})))}
  assert.ok(!JSON.stringify(i.headers).includes('segBase'));const n=U.pathname.split('/').pop();if(m.cod[n])return new Response('',{status:m.cod[n]});m.veio.push([n,A[n].abre(Buffer.from(i.body))]);return new Response(null,{status:201})};
 m.passa=async(min=15)=>{m.veio.length=0;await correr(m.env||env,m.busca,m.t,x=>m.disse.push(x));if(m.cfg.vigia&&!m.parada)m.cfg.vigia.visto=new Date(m.t+min*MIN).toISOString();m.t+=min*MIN;return m.veio.map(([n,x])=>n+': '+x.t+' | '+x.c)};
 return m}
const AL=(id,t='Pedrado: <b>tratar</b>',n=1)=>({id,t,s:'Lavou &amp; 20&nbsp;mm',n});
test('alertas: só os novos, juntos, uma vez, limpos de HTML; o mesmo só volta se desaparecer mais de 5 dias; de noite esperam',async()=>{
 const m=mundo();m.cfg.alertas={lista:[AL('x')]};assert.deepEqual(await m.passa(),['a: Pedrado: tratar | Lavou & 20 mm']);assert.deepEqual(await m.passa(),[]);
 m.cfg.alertas.lista.push(AL('y'),AL('z','Estenfiliose',2));assert.deepEqual(await m.passa(),['a: 2 alertas de tratamento | Estenfiliose; Pedrado: tratar']);assert.deepEqual(await m.passa(),[]);
 for(let i=0;i<8;i++)assert.deepEqual(await m.passa(1440),[],'continua na lista');const L=m.cfg.alertas.lista;m.cfg.alertas.lista=[];await m.passa(6*1440);m.cfg.alertas.lista=L;assert.equal((await m.passa()).length,1);
 m.t=Date.parse('2027-04-20T21:30:00Z');m.cfg.alertas={lista:[AL('w')]};assert.deepEqual(await m.passa(),[],'22h30 em Lisboa');m.t=Date.parse('2027-04-21T06:05:00Z');assert.equal((await m.passa()).length,1)});
test('falhas: só se durarem uma hora, uma vez, e um aviso quando volta; uma vigia parada não conclui nada',async()=>{
 const m=mundo();m.cfg.vigia={visto:new Date(T0).toISOString(),prob:{'estacao:A':{n:1,desde:new Date(T0).toISOString(),txt:'A não está a responder',nome:'as leituras da A'}}};
 for(let i=0;i<4;i++){assert.deepEqual(await m.passa(),[]);m.cfg.vigia.prob['estacao:A'].n++}
 assert.deepEqual(await m.passa(),['a: Dados da AppRocha com problemas | A não está a responder']);assert.deepEqual(await m.passa(),[]);
 m.cfg.vigia.prob={};m.parada=true;m.t+=60*MIN;assert.deepEqual(await m.passa(),[]);m.parada=false;m.cfg.vigia.visto=new Date(m.t).toISOString();assert.deepEqual(await m.passa(),['a: Já voltou a funcionar | as leituras da A']);assert.deepEqual(await m.passa(),[])});
test('uma recusa não perde o aviso nem atrasa os outros aparelhos; um aparelho que acabou deixa de ser incomodado',async()=>{
 const m=mundo(['a','b']);m.cfg.alertas={lista:[AL('x')]};m.cod.a=503;assert.equal((await m.passa()).join(),'b: Pedrado: tratar | Lavou & 20 mm');assert.deepEqual([m.cfg.push.disp.push_a.ok,m.cfg.push.disp.push_a.cod],[false,503]);
 m.cod={};assert.equal((await m.passa()).join(),'a: Pedrado: tratar | Lavou & 20 mm');assert.equal(m.cfg.push.disp.push_a.ok,true);
 m.cod.b=410;m.cfg.alertas.lista.push(AL('y'));await m.passa();const n=m.pedidos.filter(h=>/google/.test(h)).length;m.cfg.alertas.lista.push(AL('z'));await m.passa();assert.equal(m.pedidos.filter(h=>/google/.test(h)).length,n+1,'só o a');
 delete m.cfg.push_b;await m.passa();assert.deepEqual(Object.keys(m.cfg.push.disp),['push_a'])});
test('teste pedido na app: chega a qualquer hora, uma vez por pedido',async()=>{
 const m=mundo();m.t=Date.parse('2027-04-10T02:00:00Z');m.cfg.push_a.teste='2027-04-10T01:55:00Z';assert.match((await m.passa()).join(),/^a: AppRocha \| Teste/);assert.deepEqual(await m.passa(),[]);m.cfg.push_a.teste='2027-04-10T02:20:00Z';assert.equal((await m.passa()).length,1)});
test('sem segredo nada se faz; outra chave ou um endereço estranho não levam nada; o registo público não mostra nada',async()=>{
 let m=mundo();m.env={};await m.passa();assert.deepEqual(m.pedidos,[]);
 m=mundo();m.cfg.alertas={lista:[AL('segredoDoPomar','segredoDoPomar')]};m.cfg.push_a.publica='outra';await m.passa();assert.deepEqual(new Set(m.pedidos),new Set(['b.test']));assert.equal(m.cfg.push.disp.push_a.cod,'chave');
 for(const e of['https://mau.test/a','http://fcm.googleapis.com/a','https://fcm.googleapis.com.mau.test/a','https://xpush.apple.com/a']){m=mundo();m.cfg.alertas={lista:[AL('segredoDoPomar','segredoDoPomar')]};m.cfg.push_a.sub.endpoint=e;await m.passa();assert.deepEqual(new Set(m.pedidos),new Set(['b.test']),e)}
 m=mundo();m.cfg.alertas={lista:[AL('segredoDoPomar','segredoDoPomar')]};await m.passa();assert.doesNotMatch(m.disse.join(),/segredo|googleapis|seg/);assert.match(m.disse.join(),/1 aparelho\(s\), 1 enviada\(s\), 0 recusada/)});
test('quando nada muda não escreve na base; a chave pública publica-se antes de haver aparelhos',async()=>{const m=mundo([]);await m.passa();assert.equal(m.cfg.push.publica,chaves(S).publica);await m.passa();assert.equal(m.gravou,1)});
