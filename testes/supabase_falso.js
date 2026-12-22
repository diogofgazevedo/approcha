// Substituto do supabase-js usado só pelos testes (testes/rapido.js --supabase).
// Lê os dados de window.__FALSO.db e aceita a palavra-passe "certa".
export function createClient(){const F=window.__FALSO;return{
 auth:{
  getSession:async()=>F.offline?{data:{session:null},error:{message:'Failed to fetch'}}:({data:{session:F.sessao?{access_token:'tok',user:{id:'teste'}}:null}}),
  signInWithPassword:async({password})=>password==='certa'?(F.sessao=true,{error:null}):{error:{message:'Invalid login credentials'}},
  signOut:async()=>{F.sessao=false}},
 from:()=>{const q={c:null,r:[0,1e9],
  select(){return q},order(){return q},in(k,l){q.ids=l;return q},eq(k,v){if(k==='colecao')q.c=v;return q},range(a,b){q.r=[a,b];return q},
  then(ok){if(F.offline)return ok({data:null,error:{message:'TypeError: Failed to fetch',code:''}});ok({data:(F.db[q.c]||[]).filter(o=>!q.ids||q.ids.includes(o.id)).map(o=>({id:o.id,dados:o})).slice(q.r[0],q.r[1]+1),error:null})},
  upsert:async(rows)=>{if(F.offline)return{error:{message:'TypeError: Failed to fetch',code:''}};for(const r of [].concat(rows)){(F.db[r.colecao]=F.db[r.colecao]||[]).push({...r.dados,id:r.id});F.escritas=(F.escritas||0)+1}return{error:null}},
  delete(){return{eq(){return{eq:async()=>({error:null})}}}}};return q},
 channel(){const c={on(_e,_f,cb){F.tempoReal=cb;return c},subscribe(){return c}};return c}
}}
