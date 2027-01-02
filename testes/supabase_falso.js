// Substituto do supabase-js usado só pelos testes (testes/rapido.js --supabase).
// Lê os dados de window.__FALSO.db e aceita a palavra-passe "certa".
export function createClient(){const F=window.__FALSO;return{
 auth:{
  getSession:async()=>F.offline?{data:{session:null},error:{message:'Failed to fetch'}}:({data:{session:F.sessao?{access_token:'tok',user:{id:'teste'}}:null}}),
  signInWithPassword:async({password})=>password==='certa'?(F.sessao=true,{error:null}):{error:{message:'Invalid login credentials'}},
  signOut:async()=>{F.sessao=false}},
 from:()=>{const q={c:null,r:[0,1e9],f:{},
  select(x){q.sel=x;return q},order(){return q},in(k,l){q.ids=l;return q},eq(k,v){if(k==='colecao')q.c=v;q.f[k]=v;return q},range(a,b){q.r=[a,b];return q},
  upsert(rows,o){q.esc={rows:[].concat(rows),saltar:!!o?.ignoreDuplicates};return q},insert(rows){q.esc={rows:[].concat(rows),novo:true};return q},update(x){q.muda=x;return q},
  then(ok0){(F.pedidos=F.pedidos||[]).push(q.apaga?'apagar':q.esc?'por':q.muda?'mudar':'ler');const at=(q.esc||q.muda||q.apaga)&&F.atrasoEscrita?F.atrasoEscrita:F.atraso?.[q.c]||0,ok=x=>at?new Promise(r=>setTimeout(()=>r(ok0(x)),at)):ok0(x);
   const rede={data:null,error:{message:'TypeError: Failed to fetch',code:''}};if(F.offline)return ok(rede);
   if(F.recusa&&(q.esc||q.muda||q.apaga))return ok({data:null,error:{message:'new row violates row-level security policy',code:'42501'}});
   if(q.apaga){const L=F.db[q.f.colecao]||[],i=L.findIndex(o=>o.id===q.f.id&&(!('versao'in q.f)||linha(F,q.f.colecao,o).versao===q.f.versao)),t=i<0?[]:L.splice(i,1);if(t.length)F.escritas=(F.escritas||0)+1;if(F.perdeResposta){F.perdeResposta=false;return ok(rede)}return ok({data:t.map(o=>({id:o.id})),error:null})}
   if(q.esc||q.muda){const g=F.antesDeEscrever;if(g){F.antesDeEscrever=null;g(F.db)}return ok(escreve(F,q,rede))}
   const l=q.c?[q.c]:Object.keys(F.db).sort();
   ok({data:l.flatMap(c=>(F.db[c]||[]).filter(o=>(!q.ids||q.ids.includes(o.id))&&(!q.f.id||q.f.id===o.id)).map(o=>linha(F,c,o))).slice(q.r[0],q.r[1]+1),error:null})},
  delete(){q.apaga=true;return q}};return q},
 channel(){const c={on(_e,_f,cb){F.tempoReal=cb;return c},subscribe(){return c}};return c}
}}

// Versão e data de cada documento, também quando o teste mexe em F.db diretamente (outro aparelho).
export function linha(F,c,o){const V=F.V=F.V||new Map(),k=c+'|'+o.id,j=JSON.stringify(o);let v=V.get(k);if(!v||v.j!==j){v={j,n:(v?.n||0)+1};V.set(k,v)}return{colecao:c,id:o.id,dados:o,versao:v.n,atualizado:'2026-01-01T00:00:00.'+String(v.n).padStart(6,'0')+'+00:00'}}
// falhaApos: a ligação cai antes do pedido que passaria desse número de escritas. perdeResposta: grava, mas a resposta não chega.
function escreve(F,q,rede){
 const tem=(c,i)=>(F.db[c]||[]).findIndex(x=>x.id===i),por=(c,id,dados)=>{const l=F.db[c]=F.db[c]||[],i=tem(c,id),n={...dados,id};i<0?l.push(n):l[i]=n;linha(F,c,n);F.escritas=(F.escritas||0)+1};
 let alvo;
 if(q.muda){const o=(F.db[q.f.colecao]||[]).find(x=>x.id===q.f.id),v=o&&linha(F,q.f.colecao,o);alvo=v&&['versao','atualizado'].every(k=>!(k in q.f)||q.f[k]===v[k])?[{colecao:q.f.colecao,id:q.f.id,dados:q.muda.dados}]:[]}
 else{if(q.esc.novo&&q.esc.rows.some(r=>tem(r.colecao,r.id)>=0))return{data:null,error:{message:'duplicate key',code:'23505'}};alvo=q.esc.rows.filter(r=>!q.esc.saltar||tem(r.colecao,r.id)<0)}
 if(F.falhaApos!=null&&(F.escritas||0)+alvo.length>F.falhaApos)return rede;
 for(const r of alvo)por(r.colecao,r.id,r.dados);
 if(F.perdeResposta){F.perdeResposta=false;return rede}
 return{data:q.sel?alvo.map(r=>({colecao:r.colecao,id:r.id,versao:linha(F,r.colecao,F.db[r.colecao].find(o=>o.id===r.id)).versao})):null,error:null};
}
