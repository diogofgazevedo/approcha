// Serviço central de IA da AppRocha (Cloudflare Worker). NÃO está publicado nem ligado ao wrangler.jsonc do site:
// ver worker/wrangler.exemplo.jsonc e docs/IA.md. Princípios:
//  · autenticação do Supabase por JWKS (ou pelo servidor Auth); nunca se partilha o segredo de assinatura;
//  · sem chaves: o modelo é chamado pelo binding env.AI (conta do próprio Worker);
//  · o servidor escolhe o modelo por tarefa; o cliente só diz a tarefa;
//  · controlo central de consumo (reserva antes, acerto depois) com limite diário abaixo da quota gratuita;
//  · a IA NÃO tem acesso à base de dados: só recebe o que a app lhe envia e só devolve dados (texto/JSON);
//  · nada é guardado: nem a imagem, nem o texto, nem registos com o conteúdo.
const b64u=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const J=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
const erro=(status,codigo,mensagem)=>J({ok:false,codigo,mensagem},status);

// ---- tarefas: a única parte que cresce quando a IA servir mais módulos --------------------------------------
// tipo: visao | texto | voz. `custo`: Neurons reservados antes da chamada (acertados com o consumo real).
export const TAREFAS={
 'rotulo.ler':{tipo:'visao',modelo:env=>env.IA_MODELO_ROTULO||'@cf/moondream/moondream3.1-9B-A2B',custo:150,maxBase64:2_500_000,
  // esquema do modelo (documentação oficial): task:'query', image em Data URI base64, question, reasoning:false, max_tokens; resposta em answer
  montar:c=>({task:'query',question:'Transcreva fielmente o texto deste rótulo de fertilizante, linha a linha, incluindo nome do produto, fabricante e a tabela de composição com cada nutriente, valor e unidade. Não interprete nem corrija valores. Linhas ilegíveis: «[ilegível]». Responda só com o texto.',image:c.imagem.startsWith('data:')?c.imagem:'data:image/jpeg;base64,'+c.imagem,reasoning:false,max_tokens:1024})},
};
// futuro (não implementado): 'fatura.ler' (visao), 'agro.perguntar' (texto, com ferramentas só de leitura controladas pela app),
// 'voz.transcrever' (voz), 'financas.resumir' (texto). Qualquer escrita é uma PROPOSTA devolvida à app, que pede confirmação.

// ---- autenticação ---------------------------------------------------------------------------------------------
let jwksCache={t:0,k:null};
async function chaves(env,f){if(jwksCache.k&&Date.now()-jwksCache.t<3_600_000)return jwksCache.k;
 const r=await f(env.SUPABASE_URL+'/auth/v1/.well-known/jwks.json');if(!r.ok)throw new Error('jwks');jwksCache={t:Date.now(),k:(await r.json()).keys||[]};return jwksCache.k}
export async function verificar(token,env,f=fetch){
 const [h,p,s]=String(token||'').split('.');if(!s)return null;
 try{
  if(env.IA_AUTH==='servidor'){   // projeto sem chaves assimétricas: pergunta ao Auth do Supabase (sem segredo de assinatura)
   const r=await f(env.SUPABASE_URL+'/auth/v1/user',{headers:{Authorization:'Bearer '+token,apikey:env.SUPABASE_PUBLISHABLE}});if(!r.ok)return null;const u=await r.json();return {sub:u.id}}
  const cab=JSON.parse(new TextDecoder().decode(b64u(h))),cl=JSON.parse(new TextDecoder().decode(b64u(p)));
  const alg=cab.alg;if(!['ES256','RS256'].includes(alg))return null;
  const jwk=(await chaves(env,f)).find(k=>k.kid===cab.kid);if(!jwk)return null;
  const par=alg==='ES256'?{name:'ECDSA',namedCurve:'P-256'}:{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
  const key=await crypto.subtle.importKey('jwk',jwk,par,false,['verify']);
  const ok=await crypto.subtle.verify(alg==='ES256'?{name:'ECDSA',hash:'SHA-256'}:par,key,b64u(s),new TextEncoder().encode(h+'.'+p));
  const agora=Date.now()/1000;
  if(!ok||!cl.exp||cl.exp<agora||(cl.nbf&&cl.nbf>agora+30)||cl.aud!=='authenticated'||cl.iss!==env.SUPABASE_URL+'/auth/v1')return null;
  return cl;
 }catch{return null}
}

// ---- consumo ---------------------------------------------------------------------------------------------------
const dia=()=>new Date().toISOString().slice(0,10),limite=env=>+(env.IA_NEURONS_DIA||7000);   // 10 000 gratuitos: margem de 30 %
const lerUso=async env=>+(await env.USO.get('uso:'+dia()))||0,gravarUso=(env,n)=>env.USO.put('uso:'+dia(),String(Math.max(0,Math.round(n*10)/10)),{expirationTtl:172800});
const neurons=u=>u?(u.prompt_tokens??u.input_tokens??0)*0.0273+(u.completion_tokens??u.output_tokens??0)*0.0909:0;

export default {
 async fetch(req,env,ctx,deps={}){
  const url=new URL(req.url),f=deps.fetch||fetch;
  if(!url.pathname.startsWith('/api/ia'))return erro(404,'nao_existe','Rota inexistente');
  if(req.headers.get('origin')&&env.IA_ORIGEM&&req.headers.get('origin')!==env.IA_ORIGEM)return erro(403,'origem','Origem não autorizada');
  const tk=(req.headers.get('authorization')||'').replace(/^Bearer /,''),cl=await verificar(tk,env,f);
  if(!cl)return erro(401,'sem_sessao','Sessão inválida ou expirada');
  if(!String(env.IA_UTILIZADORES||'').split(',').map(x=>x.trim()).filter(Boolean).includes(cl.sub))return erro(403,'sem_permissao','Utilizador sem acesso à IA');
  if(url.pathname==='/api/ia/uso'&&req.method==='GET'){const u=await lerUso(env);return J({ok:true,neuronsHoje:Math.round(u),limite:limite(env),tarefas:Object.keys(TAREFAS)})}
  const m=url.pathname.match(/^\/api\/ia\/([a-z]+\.[a-z]+)$/),t=m&&TAREFAS[m[1]];
  if(req.method!=='POST'||!t)return erro(404,'tarefa','Tarefa desconhecida');
  let c;try{c=await req.json()}catch{return erro(400,'corpo','Pedido inválido')}
  if(t.tipo==='visao'&&(typeof c.imagem!=='string'||!c.imagem))return erro(400,'imagem','Falta a imagem');
  if((c.imagem||'').length>t.maxBase64)return erro(413,'tamanho','Imagem demasiado grande');
  const usado=await lerUso(env);
  if(usado+t.custo>limite(env))return erro(429,'quota','Limite diário de IA atingido: use a leitura local');
  await gravarUso(env,usado+t.custo);                        // reserva antes da chamada
  let r;
  try{r=await env.AI.run(t.modelo(env),t.montar(c))}
  catch(e){await gravarUso(env,usado);return erro(502,'modelo','O modelo não respondeu')}   // devolve a reserva
  const real=neurons(r?.usage)||t.custo;await gravarUso(env,(await lerUso(env))-t.custo+real);
  return J({ok:true,tarefa:m[1],texto:typeof r==='string'?r:r?.answer??'',modelo:t.modelo(env),uso:{neurons:Math.round(real),neuronsHoje:Math.round(await lerUso(env)),limite:limite(env)}});
 }
};
