// Substituto do supabase-js usado só pelos testes (testes/rapido.js --supabase).
// Lê os dados de window.__FALSO.db e aceita a palavra-passe "certa".
export function createClient(){const F=window.__FALSO;return{
 auth:{
  getSession:async()=>({data:{session:F.sessao?{user:{id:'teste'}}:null}}),
  signInWithPassword:async({password})=>password==='certa'?(F.sessao=true,{error:null}):{error:{message:'Invalid login credentials'}},
  signOut:async()=>{F.sessao=false}},
 from:()=>{const q={c:null,r:[0,1e9],
  select(){return q},order(){return q},eq(k,v){if(k==='colecao')q.c=v;return q},range(a,b){q.r=[a,b];return q},
  then(ok){ok({data:(F.db[q.c]||[]).map(o=>({id:o.id,dados:o})).slice(q.r[0],q.r[1]+1),error:null})},
  upsert:async()=>({error:null}),
  delete(){return{eq(){return{eq:async()=>({error:null})}}}}};return q},
 channel(){const c={on(){return c},subscribe(){return c}};return c}
}}
