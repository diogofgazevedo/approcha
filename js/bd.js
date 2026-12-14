// Adaptador Supabase com a mesma forma que a base de dados dos artifacts:
//   db.collection(c).doc(id).set(obj) / .delete()
//   db.collection(c).onSnapshot(snap=>…, err=>…)  →  snap.docs[i].id, snap.docs[i].data(), snap.metadata.fromCache
// Tudo vive numa tabela `docs(colecao, id, dados jsonb, …)` com RLS por dono.
import {SUPABASE_URL,SUPABASE_KEY} from './config.js';

let sb=null;
async function cliente(){
 if(sb)return sb;
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm');
 sb=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
 return sb;
}

const PAG=1000;
async function lerColecao(c){
 const m=new Map();
 for(let i=0;;i+=PAG){
  const {data,error}=await sb.from('docs').select('id,dados').eq('colecao',c).order('id').range(i,i+PAG-1);
  if(error)throw error;
  for(const r of data)m.set(r.id,r.dados);
  if(data.length<PAG)break;
 }
 return m;
}

function criarBD(){
 const cache=new Map();      // colecao → Map(id → dados)
 const ouvintes=new Map();   // colecao → Set({ok,err})
 let canal=null;
 const snap=c=>({docs:[...(cache.get(c)||new Map())].map(([id,d])=>({id,data:()=>d})),metadata:{fromCache:false}});
 const avisar=c=>{const s=snap(c);for(const o of ouvintes.get(c)||[])try{o.ok(s)}catch(e){console.error(e)}};
 const pend=new Set();let pT=null;
 const agendar=c=>{pend.add(c);clearTimeout(pT);pT=setTimeout(()=>{const l=[...pend];pend.clear();l.forEach(avisar)},60)};
 function ligarTempoReal(){
  if(canal)return;
  canal=sb.channel('docs').on('postgres_changes',{event:'*',schema:'public',table:'docs'},p=>{
   const r=p.eventType==='DELETE'?p.old:p.new;const c=r?.colecao;if(!c||!cache.has(c))return;
   if(p.eventType==='DELETE')cache.get(c).delete(r.id);else cache.get(c).set(r.id,r.dados);
   agendar(c);
  }).subscribe();
 }
 const local=(c,id,d)=>{if(!cache.has(c))return;if(d===undefined)cache.get(c).delete(id);else cache.get(c).set(id,d);agendar(c)};
 return {
  // importação em bloco: lista de {colecao,id,dados}, em lotes
  async importar(lista,progresso){
   for(let i=0;i<lista.length;i+=20){
    const lote=lista.slice(i,i+20);
    const {error}=await sb.from('docs').upsert(lote.map(d=>({colecao:d.colecao,id:d.id,dados:d.dados})),{onConflict:'colecao,id'});
    if(error)throw error;
    for(const d of lote)local(d.colecao,d.id,d.dados);
    progresso&&progresso(Math.min(i+20,lista.length),lista.length);
   }
  },
  collection(c){return{
   doc(id){return{
    async set(obj){const {error}=await sb.from('docs').upsert({colecao:c,id,dados:obj},{onConflict:'colecao,id'});if(error)throw error;local(c,id,obj)},
    async delete(){const {error}=await sb.from('docs').delete().eq('colecao',c).eq('id',id);if(error)throw error;local(c,id)}
   }},
   onSnapshot(ok,err){
    const o={ok,err:err||(()=>{})};if(!ouvintes.has(c))ouvintes.set(c,new Set());ouvintes.get(c).add(o);
    ligarTempoReal();
    if(cache.has(c))setTimeout(()=>ok(snap(c)),0);
    else lerColecao(c).then(m=>{if(!cache.has(c))cache.set(c,m);avisar(c)},e=>{for(const x of ouvintes.get(c)||[])x.err(e)});
    return()=>ouvintes.get(c)?.delete(o);
   }
  }}
 };
}

// Sessão ---------------------------------------------------------------
export async function sessao(){
 try{await cliente();const {data}=await sb.auth.getSession();return data.session||null}catch(e){console.error(e);return null}
}
export async function entrar(email,senha){
 await cliente();const {error}=await sb.auth.signInWithPassword({email,password:senha});if(error)throw error;
}
export async function sair(){await cliente();await sb.auth.signOut();location.reload()}
export function abrirBD(){return criarBD()}
