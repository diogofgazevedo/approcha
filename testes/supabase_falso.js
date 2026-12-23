// Substituto do supabase-js usado só pelos testes (testes/rapido.js --supabase).
// Lê os dados de window.__FALSO.db e aceita a palavra-passe "certa".
export function createClient(){const F=window.__FALSO;return{
 auth:{
  getSession:async()=>F.offline?{data:{session:null},error:{message:'Failed to fetch'}}:({data:{session:F.sessao?{access_token:'tok',user:{id:'teste'}}:null}}),
  signInWithPassword:async({password})=>password==='certa'?(F.sessao=true,{error:null}):{error:{message:'Invalid login credentials'}},
  signOut:async()=>{F.sessao=false}},
 from:()=>{const q={c:null,r:[0,1e9],
  select(){return q},order(){return q},in(k,l){q.ids=l;return q},eq(k,v){if(k==='colecao')q.c=v;return q},range(a,b){q.r=[a,b];return q},
  then(ok0){const at=F.atraso?.[q.c]||0,ok=x=>at?new Promise(r=>setTimeout(()=>r(ok0(x)),at)):ok0(x);if(F.offline)return ok({data:null,error:{message:'TypeError: Failed to fetch',code:''}});const l=q.c?[q.c]:Object.keys(F.db).sort();
   ok({data:l.flatMap(c=>(F.db[c]||[]).filter(o=>!q.ids||q.ids.includes(o.id)).map(o=>({colecao:c,id:o.id,dados:o}))).slice(q.r[0],q.r[1]+1),error:null})},
  upsert:async(rows)=>{if(F.offline||F.falhaApos!=null&&(F.escritas||0)>=F.falhaApos)return{error:{message:'TypeError: Failed to fetch',code:''}};
   for(const r of [].concat(rows)){const l=F.db[r.colecao]=F.db[r.colecao]||[],i=l.findIndex(x=>x.id===r.id),n={...r.dados,id:r.id};i<0?l.push(n):l[i]=n;F.escritas=(F.escritas||0)+1}return{error:null}},
  delete(){return{eq(){return{eq:async()=>({error:null})}}}}};return q},
 channel(){const c={on(_e,_f,cb){F.tempoReal=cb;return c},subscribe(){return c}};return c}
}}
