// node --test testes/credenciais.mjs — verificação das credenciais do Worker e aviso de validade dos tokens. Tudo simulado.
import test from'node:test';import assert from'node:assert/strict';import{createHmac}from'node:crypto';
import{validade,vigiarTokens,credenciais}from'../worker-tempo/credenciais.mjs';import W from'../worker-tempo/index.mjs';
const DIA=864e5,T0=Date.parse('2026-12-31T10:00:00Z'),DONO='11111111-2222-4333-8444-555555555555';
const ENV={MODO:'sombra',REPO:'a/b',TAREFA:'hora.yml',SUPABASE_URL:'https://b.test',EC_APP:'segApp',EC_KEY:'segEc',RELATORIO_SECRET:'segRel',GITHUB_TOKEN_VIGIA:'segVigia',GITHUB_TOKEN_RELOGIO:'segRelogio',SUPABASE_SERVICE_KEY:'sb_secret_seg',SUPABASE_DONO:DONO};
const mundo=(o={})=>{const m={pedidos:[],expira:'2027-03-31 10:00:00 UTC',...o};
 m.busca=async(u,i={})=>{const U=new URL(u),met=i.method;assert.equal(met,'GET','só GET, em qualquer serviço');assert.equal(i.body,undefined);m.pedidos.push(met+' '+U.host+U.pathname);if(m.cai)throw Error('rede segRelogio');
  if(U.host==='api.github.com'){const t=i.headers.Authorization;if(t==='Bearer '+m.mau)return new Response('segredo no corpo',{status:401});const h=m.expira?{'github-authentication-token-expiration':m.expira}:{};
   return new Response('{}',{headers:h})}
  assert.equal(U.host,'b.test');assert.equal(U.searchParams.get('select'),'id');const k=i.headers.apikey;
  if(k==='sb_secret_mau')return new Response('',{status:401});return Response.json(k.startsWith('sb_publishable_')||(U.searchParams.get('dono')||'eq.'+DONO)!=='eq.'+DONO?[]:[{id:'agora'}])};return m};
const limpo=x=>{assert.doesNotMatch(JSON.stringify(x),/seg(App|Ec|Rel|Vigia|Relogio)|sb_secret|1111/)};

test('todas certas: diz o que cada uma pode fazer, sem escrever nem mostrar valores',async()=>{
 const m=mundo(),r=await credenciais(ENV,m.busca,T0);limpo(r);assert.equal(r.NTFY_TOPICO.existe,false);for(const[k,f]of[['meu-topico_1',true],['https://ntfy.sh/x',false]])assert.equal((await credenciais({...ENV,NTFY_TOPICO:k},m.busca,T0)).NTFY_TOPICO.formato,f);assert.deepEqual(r.GITHUB_TOKEN_RELOGIO,{existe:true,ok:true,expira:'2027-03-31',dias:90});
 assert.deepEqual(r.SUPABASE_SERVICE_KEY,{existe:true,tipo:'secreta',ok:true});assert.deepEqual(r.SUPABASE_DONO,{existe:true,formato:true,ok:true});assert.equal(m.pedidos.filter(p=>p.startsWith('GET ')).length,m.pedidos.length);assert.ok(!m.pedidos.some(p=>/dispatches|ntfy/.test(p)));
 const c=(await import('node:fs')).readFileSync('worker-tempo/credenciais.mjs','utf8').replace(/\/\/.*$/gm,'');assert.doesNotMatch(c,/POST|PATCH|PUT|DELETE|dispatches|body/);assert.equal(c.match(/busca\(/g).length,1,'um só sítio faz pedidos');
});
test('erradas, em falta ou sem resposta: diz qual e porquê',async()=>{
 let r=await credenciais({...ENV,SUPABASE_DONO:DONO.replace('1','2')},mundo().busca,T0);assert.equal(r.SUPABASE_DONO.ok,false);limpo(r);
 r=await credenciais({...ENV,SUPABASE_SERVICE_KEY:'sb_publishable_x',SUPABASE_DONO:'nome'},mundo({mau:'segRelogio'}).busca,T0);assert.match(r.SUPABASE_SERVICE_KEY.erro,/não é a secreta/);assert.equal(r.SUPABASE_DONO.formato,false);assert.match(r.GITHUB_TOKEN_RELOGIO.erro,/caducou/);limpo(r);
 r=await credenciais({...ENV,SUPABASE_SERVICE_KEY:'sb_secret_mau'},mundo().busca,T0);assert.match(r.SUPABASE_SERVICE_KEY.erro,/401/);
 r=await credenciais(ENV,mundo({cai:1}).busca,T0);assert.match(r.SUPABASE_SERVICE_KEY.erro,/não respondeu/);limpo(r);
 r=await credenciais({REPO:'a/b',TAREFA:'h',MODO:'sombra'},mundo().busca,T0);assert.ok(Object.entries(r).every(([k,v])=>k==='modo'||v.existe===false));
});
test('validade: lê os formatos do GitHub',()=>{const v=x=>validade(new Response('',{headers:x?{'github-authentication-token-expiration':x}:{}}));
 assert.equal(v('2027-03-31 10:00:00 UTC'),Date.parse('2027-03-31T10:00:00Z'));assert.equal(v('2027-03-31 10:00:00 +0100'),Date.parse('2027-03-31T09:00:00Z'));assert.equal(v(''),null);assert.equal(v('nunca'),null)});
test('aviso: aos 30, 14, 7, 3 e 1 dias, uma vez cada, de dia; token novo recomeça; caducado avisa uma vez',async()=>{
 const m=mundo(),env={...ENV,GITHUB_TOKEN_VIGIA:undefined},fim=Date.parse('2027-03-31T10:00:00Z');let st={},quando=[];
 for(let t=T0;t<fim;t+=DIA/24){const h=new Date(t).getUTCHours(),r=await vigiarTokens(st,env,t,h>=9&&h<22,m.busca);st=r.st;for(const x of r.msgs){assert.match(x,/GITHUB_TOKEN_RELOGIO caduca a 31\/03\/2027/);limpo(x);quando.push(Math.ceil((fim-t)/DIA))}}
 assert.deepEqual(quando,[30,14,7,3,1]);assert.ok(m.pedidos.length<=91,'um pedido por dia: '+m.pedidos.length);
 m.mau='segRelogio';let r=await vigiarTokens(st,env,fim+DIA,true,m.busca);assert.match(r.msgs[0],/recusou/);r=await vigiarTokens(r.st,env,fim+2*DIA,true,m.busca);assert.deepEqual(r.msgs,[]);
 m.mau=null;m.expira='2027-06-30 10:00:00 UTC';r=await vigiarTokens(r.st,env,fim+3*DIA,true,m.busca);assert.deepEqual(r.msgs,[]);assert.equal(r.st.GITHUB_TOKEN_RELOGIO.avisado,null);
 r=await vigiarTokens(r.st,env,fim+61*DIA,true,m.busca);assert.match(r.msgs[0],/faltam 30 dias/);
 m.cai=1;const a=await vigiarTokens(r.st,env,fim+63*DIA,true,m.busca);assert.deepEqual(a.msgs,[]);assert.equal(a.st.GITHUB_TOKEN_RELOGIO.avisado,30,'sem rede não esquece');
 r=await vigiarTokens({},env,Date.parse('2027-06-25T10:00:00Z'),true,mundo({expira:m.expira}).busca);assert.equal(r.msgs.length,1,'começar já perto do fim dá um só aviso');
 r=await vigiarTokens({},env,T0,true,mundo({expira:''}).busca);assert.deepEqual(r.msgs,[],'token sem validade');
});
test('/credenciais só com assinatura válida',async()=>{const s=String(Math.floor(Date.now()/1e3)),as=k=>`Sombra ${s}.${createHmac('sha256',k).update('approcha-tempo:'+s).digest('hex')}`,pede=(a,method='GET')=>W.fetch(new Request('https://x.test/credenciais',{method,headers:a?{Authorization:a}:{}}),{RELATORIO_SECRET:'segRel'});
 for(const[a,m]of[[null],[as('outro')],[as('segRel'),'POST']])assert.equal((await pede(a,m)).status,404);const r=await pede(as('segRel'));assert.equal(r.status,200);assert.equal((await r.json()).SUPABASE_SERVICE_KEY.existe,false)});
test('o Worker publicado sabe o endereço da base (é público, o mesmo da app) e está em sombra',async()=>{const fs=await import('node:fs'),l=f=>fs.readFileSync(f,'utf8'),w=l('worker-tempo/wrangler.jsonc'),u=/"SUPABASE_URL": "([^"]+)"/.exec(w)[1];
 assert.ok(l('js/config.js').includes(u));assert.doesNotMatch(w,/"MODO": "definitivo"/)});
