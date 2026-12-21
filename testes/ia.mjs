// Serviço central de IA: Worker (autenticação por JWKS, consumo, escolha do modelo no servidor) e cliente (alternativa local).
// Sem rede: modelo, KV e JWKS simulados; chaves geradas aqui.
import test from 'node:test';import assert from 'node:assert/strict';
import W from '../worker/ia.mjs';import {executar,registarLocal,TAREFAS,proposta} from '../js/ia.js';
const b=o=>Buffer.from(typeof o==='string'?o:JSON.stringify(o)).toString('base64url');
const par=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const jwk={...(await crypto.subtle.exportKey('jwk',par.publicKey)),kid:'k1',alg:'ES256',use:'sig'};
const SB='https://x.supabase.co';
async function jwt(cl={},cab={}){const h=b({alg:'ES256',kid:'k1',typ:'JWT',...cab}),p=b({sub:'dono',aud:'authenticated',iss:SB+'/auth/v1',exp:Math.floor(Date.now()/1000)+600,...cl});
 const s=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},par.privateKey,new TextEncoder().encode(h+'.'+p));return h+'.'+p+'.'+Buffer.from(s).toString('base64url')}
const kv=()=>{const m=new Map();return {get:async k=>m.get(k)??null,put:async(k,v)=>{m.set(k,v)},m}};
const amb=(x={})=>{const chamadas=[];return {chamadas,env:{SUPABASE_URL:SB,IA_UTILIZADORES:'dono, outro',IA_NEURONS_DIA:'400',USO:kv(),AI:{run:async(m,i)=>{chamadas.push({m,i});return {answer:'Azoto (N) total 6 %',usage:{prompt_tokens:1500,completion_tokens:60}}}},...x}}};
const deps={fetch:async u=>new Response(JSON.stringify({keys:[jwk]}))};
const pede=async(env,tarefa,corpo,token,m='POST',extra={})=>W.fetch(new Request('https://app.test/api/ia/'+tarefa,{method:m,headers:{...(token?{authorization:'Bearer '+token}:{}),'content-type':'application/json',...extra},body:m==='GET'?undefined:JSON.stringify(corpo)}),env,null,deps);

test('Worker: sem sessão, sessão expirada, assinatura inválida e utilizador não autorizado são recusados antes do modelo',async()=>{
 const {env,chamadas}=amb();
 assert.equal((await pede(env,'rotulo.ler',{imagem:'AAAA'},null)).status,401);
 assert.equal((await pede(env,'rotulo.ler',{imagem:'AAAA'},await jwt({exp:1}))).status,401);
 const t=await jwt();assert.equal((await pede(env,'rotulo.ler',{imagem:'AAAA'},t.slice(0,-4)+'AAAA')).status,401);
 assert.equal((await pede(env,'rotulo.ler',{imagem:'AAAA'},await jwt({iss:'https://outro/auth/v1'}))).status,401);
 assert.equal((await pede(env,'rotulo.ler',{imagem:'AAAA'},await jwt({sub:'intruso'}))).status,403);
 assert.equal(chamadas.length,0);
});
test('Worker: o servidor escolhe o modelo; o cliente não o impõe; nada da imagem volta na resposta',async()=>{
 const {env,chamadas}=amb(),r=await pede(env,'rotulo.ler',{imagem:'SEGREDOIMG',modelo:'@cf/outro/modelo'},await jwt());
 const j=await r.json();assert.equal(r.status,200);assert.equal(j.ok,true);assert.match(j.texto,/Azoto/);
 assert.equal(chamadas[0].m,'@cf/moondream/moondream3.1-9B-A2B');const i=chamadas[0].i;assert.equal(i.task,'query');assert.equal(i.reasoning,false);assert.equal(i.max_tokens,1024);assert.match(i.image,/^data:image\/jpeg;base64,SEGREDOIMG$/);assert.ok(i.question.length>20);assert.equal(JSON.stringify(j).includes('SEGREDOIMG'),false);
 assert.ok(j.uso.neurons>0&&j.uso.neuronsHoje>0);
});
test('Worker: tarefa desconhecida, corpo sem imagem e imagem enorme',async()=>{
 const {env}=amb(),t=await jwt();
 assert.equal((await pede(env,'fatura.ler',{imagem:'A'},t)).status,404);
 assert.equal((await pede(env,'rotulo.ler',{},t)).status,400);
 assert.equal((await pede(env,'rotulo.ler',{imagem:'A'.repeat(3_000_000)},t)).status,413);
});
test('Worker: limite diário (abaixo da quota gratuita) trava antes de chamar o modelo; falha do modelo devolve a reserva',async()=>{
 const {env,chamadas}=amb({IA_NEURONS_DIA:'300'}),t=await jwt();
 assert.equal((await pede(env,'rotulo.ler',{imagem:'AAAA'},t)).status,200);   // ~46 Neurons reais
 assert.equal((await pede(env,'rotulo.ler',{imagem:'AAAA'},t)).status,200);
 assert.equal((await pede(env,'rotulo.ler',{imagem:'AAAA'},t)).status,200);
 const n=chamadas.length;let r=await pede(env,'rotulo.ler',{imagem:'AAAA'},t);while(r.status===200)r=await pede(env,'rotulo.ler',{imagem:'AAAA'},t);
 assert.equal(r.status,429);assert.equal((await r.json()).codigo,'quota');const antes=chamadas.length;await pede(env,'rotulo.ler',{imagem:'AAAA'},t);assert.equal(chamadas.length,antes);
 const f=amb();f.env.AI.run=async()=>{throw new Error('x')};const r2=await pede(f.env,'rotulo.ler',{imagem:'AAAA'},t);assert.equal(r2.status,502);
 const u=await (await pede(f.env,'uso',null,t,'GET')).json();assert.equal(u.neuronsHoje,0);
});
test('Worker: modo «servidor Auth» valida o token sem chaves nem segredo',async()=>{
 const {env}=amb({IA_AUTH:'servidor',SUPABASE_PUBLISHABLE:'pk'});let visto;
 const r=await W.fetch(new Request('https://app.test/api/ia/rotulo.ler',{method:'POST',headers:{authorization:'Bearer abc.def.ghi'},body:JSON.stringify({imagem:'A'})}),env,null,{fetch:async(u,o)=>{visto=[u,o.headers.apikey];return new Response(JSON.stringify({id:'dono'}))}});
 assert.equal(r.status,200);assert.match(visto[0],/auth\/v1\/user$/);
});
test('Cliente: desligada por omissão; com falha cai para a alternativa local; IA nunca escreve (só propõe)',async()=>{
 globalThis.localStorage=(m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}))(new Map());
 registarLocal('rotulo.ler',async()=>({texto:'local'}));
 let r=await executar('rotulo.ler',{imagem:'AAAA'},{fetchFn:async()=>{throw new Error('não devia chamar')},sessaoFn:async()=>({access_token:'t'})});
 assert.equal(r.codigo,'desligada');assert.equal(r.local.texto,'local');assert.equal(r.local.origem,'local');
 localStorage.setItem('ia_ativa','1');
 r=await executar('rotulo.ler',{imagem:'AAAA'},{fetchFn:async(u,o)=>{assert.match(u,/\/api\/ia\/rotulo\.ler$/);assert.equal(o.headers.Authorization,'Bearer t');return new Response(JSON.stringify({ok:true,texto:'ia',modelo:'m',uso:{}}))},sessaoFn:async()=>({access_token:'t'})});
 assert.equal(r.ok,true);assert.equal(r.origem,'ia');
 r=await executar('rotulo.ler',{imagem:'AAAA'},{fetchFn:async()=>new Response(JSON.stringify({ok:false,codigo:'quota'}),{status:429}),sessaoFn:async()=>({access_token:'t'})});
 assert.equal(r.codigo,'quota');assert.equal(r.local.texto,'local');
 r=await executar('rotulo.ler',{imagem:'AAAA'},{sessaoFn:async()=>({offline:true})});assert.equal(r.codigo,'sem_sessao');
 assert.equal((await executar('x.y',{})).codigo,'tarefa');
 const p=proposta('fertirrega.registar',{litros:100},'Registar 100 L');assert.equal(p.confirmada,false);assert.throws(()=>{'use strict';p.confirmada=true});
 assert.ok(TAREFAS['rotulo.ler']);
});
