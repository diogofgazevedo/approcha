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
const MISTRAL='@cf/mistralai/mistral-small-3.1-24b-instruct';
const visao=(prompt,max)=>c=>({messages:[{role:'user',content:[{type:'text',text:prompt},{type:'image_url',image_url:{url:c.imagem.startsWith('data:')?c.imagem:'data:image/jpeg;base64,'+c.imagem}}]}],max_tokens:max,temperature:0});
const TRANSCREVER='Transcreva fielmente o texto deste rótulo de fertilizante, linha a linha, incluindo o nome do produto, o fabricante e a tabela de composição com cada nutriente seguido do seu valor e unidade (por exemplo «Azoto (N) total: 6 %»). Não interprete nem corrija valores. Se uma linha for ilegível, escreva «[ilegível]». Responda só com o texto.';
const EXTRAIR=`Lê o rótulo de fertilizante da fotografia e devolve APENAS um objeto JSON, sem texto antes ou depois.
Chaves obrigatórias, todas e só estas: nome, fabricante, estado, embalagem, ph, densidade, base_teor, n, n_nit, n_amon, n_ureico, n_org, p, k, ca, mg, so3, b, cu, fe, mn, mo, zn, morg, corg, aa.
Cada chave é null ou {"valor":…,"unidade":…,"excerto":"…"}.
Significado: nome = nome comercial; estado = sólido ou líquido, só se escrito; embalagem = conteúdo da embalagem; base_teor = m/m ou m/v, só se escrito; n = azoto total; n_nit, n_amon, n_ureico, n_org = azoto nítrico, amoniacal, ureico, orgânico; p = P2O5; k = K2O; ca = CaO; mg = MgO; so3 = SO3; morg = matéria orgânica; corg = carbono orgânico; aa = aminoácidos.
Regras:
1. Usa só o que se lê nesta imagem. Proibido completar com conhecimento prévio do produto, de produtos parecidos ou de valores típicos.
2. Se um campo não está na imagem ou não se lê com certeza, devolve null. É preferível null a adivinhar.
3. "excerto" é a cópia literal do texto visível na imagem que contém o valor. Sem excerto literal, devolve null.
4. Não calcules, não convertas, não arredondes e não deduzas teores da fórmula comercial do título.
5. Nos teores, "valor" é o número como está impresso e "unidade" a unidade impressa.`;
export const TAREFAS={
 'rotulo.ler':{tipo:'visao',modelo:env=>env.IA_MODELO_ROTULO||MISTRAL,custo:200,maxBase64:2_500_000,montar:visao(TRANSCREVER,1024)},   // método principal
 'rotulo.json':{tipo:'visao',modelo:env=>env.IA_MODELO_ROTULO||MISTRAL,custo:200,maxBase64:2_500_000,montar:visao(EXTRAIR,2048)},     // experimental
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
const dia=()=>new Date().toISOString().slice(0,10),limite=env=>Math.min(10000,+(env.IA_NEURONS_DIA||7000));   // nunca acima dos 10 000 gratuitos; por omissão 30 % de margem
const lerUso=async env=>+(await env.USO.get('uso:'+dia()))||0,gravarUso=(env,n)=>env.USO.put('uso:'+dia(),String(Math.max(0,Math.round(n*10)/10)),{expirationTtl:172800});
// o consumo que o modelo comunica; sem ele, pelos tokens (Mistral Small 3.1: 0,351 e 0,555 $/M)
const neurons=u=>u?u.neurons??(u.prompt_tokens??u.input_tokens??0)*0.0319+(u.completion_tokens??u.output_tokens??0)*0.0505:0;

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
  const esc=r?.choices?.[0];let texto=typeof r==='string'?r:esc?.message?.content??r?.response??'';if(typeof texto!=='string')texto=JSON.stringify(texto);
  return J({ok:true,tarefa:m[1],texto,fim:esc?.finish_reason,modelo:t.modelo(env),uso:{neurons:Math.round(real),neuronsHoje:Math.round(await lerUso(env)),limite:limite(env)}});
 }
};
