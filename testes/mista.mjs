// node --test testes/mista.mjs — solução mista: sombra não toca em nada; em definitivo, cada falha tem quem a cubra. Tudo simulado.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import{passagem}from'../worker-tempo/index.mjs';import{relogio,persistente,SYNC}from'../worker-tempo/base.mjs';
const MIN=6e4,T0=Date.parse('2026-12-28T08:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,19)+'+00:00',MAC={'BC:FF:4D:0F:BA:92':1,'50:02:91:47:92:4F':2};
const CH={EC_APP:'segApp',EC_KEY:'segKey',NTFY_TOPICO:'segTopico',GITHUB_TOKEN_VIGIA:'segVigia',RELATORIO_SECRET:'segRel',SUPABASE_URL:'https://b.test',SUPABASE_SERVICE_KEY:'segBase',SUPABASE_DONO:'segDono',GITHUB_TOKEN_RELOGIO:'segRelogio',REPO:'a/b',TAREFA:'hora.yml'};
// um mundo pequeno: Ecowitt, Supabase (com a regra «só mais recente»), GitHub e ntfy, cada um com o seu interruptor
function mundo(modo='definitivo'){
 const m={agora:T0,base:{agora:{lido:iso(T0-15*MIN),origem:'worker'},sync:T0-10*MIN},cai:{},runs:[{id:1,criada:T0-12*MIN,fim:T0-10*MIN,res:'success'}],msgs:[],pedidos:[],lancados:[],dura:2*MIN,agenda:null};
 const linhas=new Map(),D={estado:{}};m.D=D;m.linhas=linhas;
 m.env={...CH,MODO:modo,DIARIO:{idFromName:x=>x,get:()=>({fetch:async(u,i)=>{const p=JSON.parse(i.body);if(p.op==='abrir')return Response.json({estado:D.estado});if(p.reg)linhas.set(p.previsto,p.reg);if(p.estado)D.estado=JSON.parse(JSON.stringify(p.estado));return Response.json({ok:true})}})}};
 const corre=()=>{for(const r of m.runs)if(!r.fim&&m.agora>=r.criada+m.dura){r.fim=r.criada+m.dura;r.res=m.cai.tarefa?'failure':'success';if(!m.cai.tarefa&&!m.cai.supabase)m.base.sync=r.fim}};
 // a versão sobe a cada alteração, venha de onde vier
 const ver=()=>{const j=JSON.stringify(m.base.agora);if(j!==m.vj){m.vj=j;m.v=(m.v||0)+1}return m.v};
 m.busca=async(u,i={})=>{const U=new URL(u),q=decodeURIComponent(U.search);m.pedidos.push((i.method||'GET')+' '+U.host);corre();
  if(U.host==='api.ecowitt.net'){if(m.cai.ecowitt)throw Error('rede');const t=String(Math.floor(m.agora/1e3)-60);return Response.json({code:0,data:U.pathname.endsWith('real_time')?{outdoor:{temperature:{value:'12.5',time:t},humidity:{value:'80',time:t}},leaf_ch2:{leaf_wetness:{value:'33',time:t,unit:'%'}},leaf_ch1:{leaf_wetness:{value:'9',time:t,unit:'%'}}}:{}})}
  if(U.host==='b.test'){if(m.cai.supabase)return m.cai.supabase===503?new Response('conteudo privado',{status:503}):Promise.reject(Error('rede'));assert.equal(i.headers.apikey,'segBase');
   if(!i.method&&/id=eq\.agora/.test(q))return Response.json(m.base.agora?[{id:'agora',dados:JSON.parse(JSON.stringify(m.base.agora)),versao:ver()}]:[]);
   if(!i.method)return Response.json([{colecao:'config',id:'sync',s1:iso(m.base.sync),s2:null},{colecao:'estacoes',id:'ILAMAS22',canal:'2'},{colecao:'estacoes',id:'ILAMAS7',canal:null}]);
   const d=JSON.parse(i.body);if(i.method==='PATCH'){assert.match(q,/dono=eq\.segDono/);if(m.antes){const f=m.antes;m.antes=null;f()}
    const v=/versao=eq\.(\d+)/.exec(q),lim=/lido\.lt\."([^"]+)"/.exec(q);if(!m.base.agora||(v?+v[1]!==ver():!(m.base.agora.lido<lim[1])))return Response.json([]);m.escritas=(m.escritas||0)+1;m.base.agora=d.dados;return Response.json([{id:'agora'}])}
   if(!m.base.agora)m.base.agora=d[0].dados;return new Response(null,{status:201})}
  if(U.host==='api.github.com'){if(m.cai.github)throw Error('rede');if(i.method==='POST'){if(m.cai.chave)return new Response('',{status:403});m.lancados.push(m.agora);m.runs.unshift({id:m.agora,criada:m.agora,fim:null,res:null});return new Response(null,{status:204})}
   return Response.json({workflow_runs:m.runs.slice(0,5).map(r=>({id:r.id,event:'x',status:r.fim?'completed':'in_progress',conclusion:r.res,created_at:iso(r.criada),updated_at:iso(r.fim||m.agora)}))})}
  if(U.host==='ntfy.sh'){if(m.cai.ntfy)throw Error('rede');m.msgs.push(i.body);return new Response('ok')}throw Error('destino inesperado '+U.host)};
 m.passo=async(n=1)=>{let r;for(;n--;){r=await passagem(m.env,m.agora,m.busca,()=>m.agora);m.agora+=15*MIN}return r};
 return m}
const segredos=x=>assert.doesNotMatch(JSON.stringify(x),/seg(App|Key|Topico|Vigia|Rel|Base|Dono)|privado/);

test('sombra: mesmo com todas as chaves, nunca fala com o Supabase nem lança o GitHub; o publicado está em sombra',async()=>{
 for(const modo of['sombra',null,'','Definitivo']){const m=mundo(modo);m.base.sync=T0-9*60*MIN;const antes=JSON.stringify(m.base);await m.passo(8);assert.equal(JSON.stringify(m.base),antes);assert.deepEqual(m.lancados,[]);assert.deepEqual([...new Set(m.pedidos)].sort(),['GET api.ecowitt.net','GET api.github.com','POST ntfy.sh'])}
 assert.match(fs.readFileSync('worker-tempo/wrangler.jsonc','utf8'),/"MODO": "sombra"/);
 const m=mundo();delete m.env.SUPABASE_SERVICE_KEY;const r=await m.passo();assert.ok(!m.pedidos.some(p=>/b\.test/.test(p)));assert.deepEqual(r.faltam,['SUPABASE_SERVICE_KEY'],'sem a chave comporta-se como sombra e diz o que falta');
});
test('normal: grava de 15 em 15 min, com o canal da folha escolhido na app, e poucos pedidos',async()=>{
 const m=mundo(),r=await m.passo();assert.equal(r.gravacao,'gravada');assert.equal(m.base.agora.origem,'worker');assert.equal(m.base.agora.lido,iso(T0));assert.equal(m.base.agora.ILAMAS22.folha.valor,33);assert.equal(m.base.agora.ILAMAS7.folha.canal,null);assert.ok(m.pedidos.length<=9,'com a apresentação da vigia');
 await m.passo(3);segredos([...m.linhas.values()]);segredos(m.D.estado);segredos(m.base);
});
test('nunca troca uma leitura mais recente',async()=>{const m=mundo();m.base.agora={lido:iso(T0+5*MIN),origem:'github',...Object.fromEntries(['ILAMAS7','ILAMAS22'].map(e=>[e,{ts:T0/1e3+240,t:5,hr:50,dia:'2026-12-28',folha:{canais:[2],canal:2,manual:true,valor:4,ts:T0/1e3+240}}]))};const antes=JSON.stringify([m.base.agora.ILAMAS22.t,m.base.agora.ILAMAS22.ts,m.base.agora.ILAMAS22.folha.valor,m.base.agora.lido]);await m.passo();assert.equal(JSON.stringify([m.base.agora.ILAMAS22.t,m.base.agora.ILAMAS22.ts,m.base.agora.ILAMAS22.folha.valor,m.base.agora.lido]),antes);assert.equal(m.base.agora.worker,iso(T0),'mas fica a saber-se que o Worker está vivo');assert.equal(m.base.agora.origem,'github');m.base.agora=null;await m.passo();assert.equal(m.base.agora.origem,'worker')});
test('Ecowitt em baixo: fica a última leitura boa e o relógio continua',async()=>{const m=mundo();await m.passo();const boa=m.base.agora.lido;m.cai.ecowitt=1;m.base.sync=T0-60*MIN;await m.passo(2);assert.equal(m.base.agora.lido,boa);assert.equal(m.lancados.length,1)});
test('Supabase em baixo: nada se perde, avisa ao fim de 45 min uma só vez e recupera sozinho',async()=>{
 for(const como of[1,503]){const m=mundo();await m.passo();m.msgs.length=0;m.cai.supabase=como;await m.passo(3);assert.deepEqual(m.msgs,[]);const r=await m.passo(5);assert.equal(r.agora.ILAMAS22.t,12.5,'a leitura fica no diário');assert.equal(r.agora.ILAMAS22.folha.valor,33,'com o canal da última vez');
  assert.equal(m.msgs.filter(x=>/Tempo atual na app/.test(x)).length,1);assert.deepEqual(m.lancados,[],'sem base não vale a pena lançar');m.cai.supabase=0;await m.passo();assert.match(m.msgs.at(-1),/voltou a funcionar/);assert.equal(m.base.agora.lido,iso(m.agora-15*MIN));segredos(m.D.estado);segredos(m.msgs)}
});
test('o GitHub não arranca sozinho: o Worker lança-o de hora a hora, uma vez de cada vez',async()=>{
 const m=mundo();await m.passo(96);assert.ok(m.lancados.length>=22&&m.lancados.length<=24,String(m.lancados.length));const inter=m.lancados.map((t,i)=>i?t-m.lancados[i-1]:60*MIN);assert.ok(Math.min(...inter)>=60*MIN&&Math.max(...inter)<=75*MIN);assert.ok(!m.msgs.some(x=>/⚠️/.test(x)));
});
test('a tarefa falha sempre: insiste com intervalos maiores, avisa e retoma o ritmo',async()=>{
 const m=mundo();m.cai.tarefa=1;await m.passo(24);assert.ok(m.lancados.length<=9,String(m.lancados.length));assert.ok(m.msgs.some(x=>/⚠️.*GitHub/.test(x)));m.cai.tarefa=0;const n=m.lancados.length;await m.passo(8);assert.ok(m.lancados.length>n);assert.ok(m.msgs.some(x=>/voltou a atualizar/.test(x)));
});
test('GitHub em baixo ou chave recusada: o tempo atual continua e há aviso',async()=>{
 let m=mundo();m.cai.github=1;await m.passo(16);assert.equal(m.base.agora.lido,iso(m.agora-15*MIN));assert.ok(m.msgs.some(x=>/não consigo confirmar|hora a hora/.test(x)));
 m=mundo();m.cai.chave=1;await m.passo(12);assert.equal(m.msgs.filter(x=>/recusou o lançamento \(403\)/.test(x)).length,1);segredos(m.msgs);m.cai.chave=0;await m.passo(6);assert.ok(m.msgs.some(x=>/hora a hora.*voltou/.test(x)));
});
test('ntfy em baixo: o aviso espera na fila',async()=>{const m=mundo();await m.passo();m.msgs.length=0;m.cai.supabase=1;m.cai.ntfy=1;await m.passo(6);assert.equal(m.msgs.length,0);m.cai.ntfy=0;await m.passo();assert.match(m.msgs.join(),/Tempo atual na app/)});
test('regras do relógio e dos avisos',()=>{
 const g={runs:[]};assert.equal(relogio({},T0-SYNC+1,g,T0).lancar,false);assert.equal(relogio({},T0-SYNC,g,T0).lancar,true);assert.equal(relogio({},null,g,T0).lancar,false);
 assert.equal(relogio({},T0-SYNC,{runs:[{criada:iso(T0-MIN),fim:null}]},T0).lancar,false);assert.equal(relogio({},T0-SYNC,{runs:[{criada:iso(T0-40*MIN),fim:null}]},T0).lancar,true,'uma execução presa não bloqueia para sempre');
 let r=persistente({},'x',T0,false,'Q');r=persistente(r.st,'x',T0+60*MIN,false,'Q');assert.equal(r.msg,null,'de noite espera');r=persistente(r.st,'x',T0+75*MIN,true,'Q');assert.match(r.msg,/⚠️ Q: x/);assert.equal(persistente(r.st,'x',T0+90*MIN,true,'Q').msg,null);
 r=persistente(r.st,null,T0+95*MIN,false,'Q');assert.equal(r.msg,null);assert.match(persistente(r.st,null,T0+99*MIN,true,'Q').msg,/✅/);
});
test('o GitHub grava no instante em que o Worker ia gravar: juntam-se as duas leituras',async()=>{
 const m=mundo();await m.passo();const s=m.agora/1e3;
 // a leitura do GitHub é mais recente numa estação e mais antiga na outra
 m.antes=()=>{m.base.agora={id:'agora',origem:'github',lido:iso(m.agora+MIN),ILAMAS22:{ts:s+30,t:20,dia:'2026-12-28'},ILAMAS7:{ts:s-4000,t:1,dia:'2026-12-28'}}};
 const r=await m.passo();assert.equal(r.gravacao,'gravada');assert.deepEqual([m.base.agora.ILAMAS22.t,m.base.agora.ILAMAS7.t,m.base.agora.origem],[20,12.5,'github']);assert.equal(m.base.agora.ILAMAS22.hr,80,'o que ele não trouxe fica');
});
test('leitura por enviar: segue quando a base volta, uma só vez, e não tapa uma mais recente do GitHub',async()=>{
 for(const gh of[false,true]){const m=mundo();await m.passo();m.cai.supabase=1;await m.passo(3);const ult=m.agora-15*MIN;m.cai.supabase=0;m.cai.ecowitt=1;const s=m.agora/1e3;
  if(gh)m.base.agora={id:'agora',origem:'github',lido:iso(m.agora-MIN),ILAMAS22:{ts:s-120,t:21,dia:'2026-12-28'}};
  const n=m.escritas;await m.passo(3);assert.equal(m.escritas-n,1);assert.equal(m.base.agora.ILAMAS7.ts,Math.floor(ult/1e3)-60);
  if(gh)assert.deepEqual([m.base.agora.ILAMAS22.t,m.base.agora.origem,m.base.agora.lido],[21,'github',iso(m.agora-46*MIN)]);else{assert.equal(m.base.agora.lido,iso(ult),'a hora não avança sem medições');assert.match(m.base.agora.erros.join(),/falha de rede/)}}
});
test('o Worker é interrompido depois de guardar e antes de acabar: a leitura não se perde',async()=>{
 const m=mundo();await m.passo();m.cai.supabase=1;const F=m.env.DIARIO.get;m.env.DIARIO.get=()=>({fetch:async(u,i)=>{if(JSON.parse(i.body).op==='fechar')throw Error('morto');return F().fetch(u,i)}});
 const t=m.agora;await assert.rejects(m.passo());m.env.DIARIO.get=F;m.agora=t+15*MIN;m.cai.supabase=0;m.cai.ecowitt=1;await m.passo();assert.equal(m.base.agora.lido,iso(t));
});
