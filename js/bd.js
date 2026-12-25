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

// Guardado no aparelho (IndexedDB): cópia das coleções e fila de escritas por enviar.
// Sem rede a app abre com a cópia e os registos ficam na fila até haver ligação.
const IDB={db:null,
 abrir(){if(this.db)return this.db;this.db=new Promise((ok,er)=>{try{const r=indexedDB.open('approcha',1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('col');d.createObjectStore('fila',{keyPath:'k'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>er(r.error)}catch(e){er(e)}});return this.db},
 async op(st,modo,f){const d=await this.abrir();return new Promise((ok,er)=>{const t=d.transaction(st,modo),o=t.objectStore(st);let res;const q=f(o);if(q)q.onsuccess=()=>res=q.result;t.oncomplete=()=>ok(res);t.onerror=()=>er(t.error);t.onabort=()=>er(t.error)})},
 lerCol:c=>IDB.op('col','readonly',o=>o.get(c)).catch(()=>null),
 // a cópia e as versões gravam-se na mesma transação: nunca ficam dados velhos com a versão nova
 gravarCol:(c,m,v)=>IDB.op('col','readwrite',o=>{o.put(Object.fromEntries(v||[]),'versoes:'+c);return o.put(Object.fromEntries(m),c)}).catch(()=>{}),
 fila:()=>IDB.op('fila','readonly',o=>o.getAll()).then(l=>(l||[]).sort((a,b)=>a.t-b.t)).catch(()=>[]),
 porNaFila:x=>IDB.op('fila','readwrite',o=>o.put(x)),
 tirarDaFila:k=>IDB.op('fila','readwrite',o=>o.delete(k)).catch(()=>{})
};
// falha de rede (tenta outra vez mais tarde) ou erro do servidor (não adianta repetir)?
const semRede=e=>!navigator.onLine||!e||!e.code||/fetch|network|load failed|timeout|abort/i.test(e.message||'');
const avisarFila=d=>window.dispatchEvent(new CustomEvent('approcha-fila',{detail:d}));

const PAG=1000;
// Lê todas as páginas de uma pergunta (o PostgREST devolve no máximo 1000 linhas de cada vez).
async function paginas(c,campos,ids){
 await cliente();const l=[];
 for(let i=0;;i+=PAG){
  let q=sb.from('docs').select(campos).eq('colecao',c);if(ids)q=q.in('id',ids);
  const {data,error}=await q.order('id').range(i,i+PAG-1);
  if(error)throw error;
  l.push(...data);if(data.length<PAG)return l;
 }
}
// Traz só o que mudou: pergunta as versões (a base sobe `versao` a cada escrita) e pede os documentos novos ou com
// outra versão. Sem cópia, ou se mudou muita coisa, lê a coleção inteira. m: id → dados; v: id → versao.
async function lerColecao(c,m,v){
 const inteira=async()=>{const l=await paginas(c,'id,dados,versao');return {docs:l,ids:new Set(l.map(r=>r.id))}};
 if(!m?.size||!v?.size)return inteira();
 const vs=await paginas(c,'id,versao'),mudou=vs.filter(r=>r.versao==null||!m.has(r.id)||v.get(r.id)!==r.versao).map(r=>r.id);
 if(mudou.length>Math.max(20,vs.length/2))return inteira();
 const docs=[];for(let i=0;i<mudou.length;i+=50)docs.push(...await paginas(c,'id,dados,versao',mudou.slice(i,i+50)));
 return {docs,ids:new Set(vs.map(r=>r.id))};
}

function criarBD(){
 const cache=new Map();      // colecao → Map(id → dados)
 const versoes=new Map();    // colecao → Map(id → versao); sem versão = alterado aqui, volta a pedir-se
 const vDe=c=>{if(!versoes.has(c))versoes.set(c,new Map());return versoes.get(c)};
 const ouvintes=new Map();   // colecao → Set({ok,err})
 let canal=null,offline=false,nFila=0,aEnviar=null;
 const snap=(c,fc=false)=>({docs:[...(cache.get(c)||new Map())].map(([id,d])=>({id,data:()=>d})),metadata:{fromCache:fc}});
 const avisar=(c,fc)=>{const s=snap(c,fc);for(const o of ouvintes.get(c)||[])try{o.ok(s)}catch(e){console.error(e)}};
 const pend=new Set();let pT=null;
 const agendar=c=>{pend.add(c);clearTimeout(pT);pT=setTimeout(()=>{const l=[...pend];pend.clear();l.forEach(x=>avisar(x))},60)};
 const estado=()=>avisarFila({n:nFila,offline,aEnviar:!!aEnviar});
 async function ligarTempoReal(){
  if(canal)return;try{await cliente()}catch(e){return}if(canal)return;
  canal=sb.channel('docs').on('postgres_changes',{event:'*',schema:'public',table:'docs'},p=>{
   const r=p.eventType==='DELETE'?p.old:p.new;const c=r?.colecao;if(!c||!cache.has(c))return;
   if(p.eventType==='DELETE'){cache.get(c).delete(r.id);vDe(c).delete(r.id)}else{const a=cache.get(c).get(r.id);cache.get(c).set(r.id,a?._upd&&a._upd===r.dados?._upd?a:r.dados);/* eco do que se gravou aqui: fica o mesmo objeto */r.versao==null?vDe(c).delete(r.id):vDe(c).set(r.id,r.versao)}
   agendar(c);guardarCopia(c);
  }).subscribe();
 }
 const gT={};const guardarCopia=c=>{clearTimeout(gT[c]);gT[c]=setTimeout(()=>cache.has(c)&&IDB.gravarCol(c,cache.get(c),vDe(c)),1500)};
 const local=(c,id,d)=>{if(!cache.has(c))return;vDe(c).delete(id);if(d===undefined)cache.get(c).delete(id);else cache.get(c).set(id,d);agendar(c);guardarCopia(c)};
 // envia a fila pela ordem em que foi feita; para na primeira falha de rede
 async function enviar(){
  if(aEnviar)return aEnviar;
  aEnviar=(async()=>{const l=await IDB.fila();nFila=l.length;if(!l.length){offline=false;estado();return}estado();
   try{await cliente()}catch(e){offline=true;return}
   for(const x of l){
    const {error}=x.dados===null?await sb.from('docs').delete().eq('colecao',x.c).eq('id',x.id):await sb.from('docs').upsert({colecao:x.c,id:x.id,dados:x.dados},{onConflict:'colecao,id'});
    if(error&&semRede(error)){offline=true;break}
    if(error)avisarFila({erro:'Um registo não foi aceite pelo servidor ('+(error.message||error.code)+')'});
    await IDB.tirarDaFila(x.k);nFila--;offline=false;estado();
   }})().finally(()=>{aEnviar=null;estado()});
  return aEnviar;
 }
 async function escrever(c,id,d){
  local(c,id,d);
  try{await IDB.porNaFila({k:c+'|'+id,c,id,dados:d===undefined?null:d,t:Date.now()})}
  catch(e){await cliente();const {error}=d===undefined?await sb.from('docs').delete().eq('colecao',c).eq('id',id):await sb.from('docs').upsert({colecao:c,id,dados:d},{onConflict:'colecao,id'});if(error)throw error;return} // sem IndexedDB: envio direto, como antes
  nFila++;await enviar();
 }
 // ao voltar a rede: enviar a fila e trazer de novo as coleções
 async function refrescar(){await enviar();if(offline)return;for(const c of ouvintes.keys())ler(c,true)}
 window.addEventListener('online',()=>refrescar());
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(offline||nFila))refrescar()});
 setInterval(()=>{if(nFila&&navigator.onLine)enviar()},60000);
 async function ler(c,silencioso){
  try{const antes=new Set(cache.get(c)?.keys()),{docs,ids}=await lerColecao(c,cache.get(c),vDe(c)),m=new Map(cache.get(c)),v=vDe(c);
   for(const id of antes)if(!ids.has(id)){m.delete(id);v.delete(id)}              // apagado noutro sítio
   for(const r of docs)if(!(v.get(r.id)>r.versao)){m.set(r.id,r.dados);r.versao==null?v.delete(r.id):v.set(r.id,r.versao)}   // o tempo real pode já ter trazido uma versão mais nova
   for(const x of await IDB.fila())if(x.c===c){v.delete(x.id);if(x.dados===null)m.delete(x.id);else m.set(x.id,x.dados)}
   cache.set(c,m);offline=false;estado();avisar(c);IDB.gravarCol(c,m,v)}
  catch(e){if(semRede(e)&&cache.has(c)){offline=true;estado();if(!silencioso)avisar(c,true)}else if(!silencioso)for(const x of ouvintes.get(c)||[])x.err(e)}
 }
 IDB.fila().then(l=>{nFila=l.length;if(nFila)enviar();else estado()});
 return {
  // importação em bloco: lista de {colecao,id,dados}, em lotes
  async importar(lista,progresso){
   await cliente();
   for(let i=0;i<lista.length;i+=20){
    const lote=lista.slice(i,i+20);
    const {error}=await sb.from('docs').upsert(lote.map(d=>({colecao:d.colecao,id:d.id,dados:d.dados})),{onConflict:'colecao,id'});
    if(error)throw error;
    for(const d of lote)local(d.colecao,d.id,d.dados);
    progresso&&progresso(Math.min(i+20,lista.length),lista.length);
   }
  },
  // Reposição de uma cópia. É a base que impõe as condições, no próprio pedido: criar só o que continua a não existir e
  // mudar só a versão que foi revista. O que entretanto mudou noutro lado fica como está e volta em `conflitos`.
  // O catálogo DGAV vai todo num pedido, que o Postgres faz por inteiro ou não faz.
  async restaurar({criar=[],mudar=[]},progresso){
   await cliente();const conflitos=[],escritos=[],total=criar.length+mudar.length,cat=criar.filter(d=>d.colecao==='sifito');
   const linha=d=>({colecao:d.colecao,id:d.id,dados:d.dados}),feito=(l,ok)=>{for(const d of l)if(ok(d)){escritos.push(d);local(d.colecao,d.id,d.dados)}else conflitos.push(d);progresso&&progresso(escritos.length,total)};
   const lotes=[];for(const d of criar){if(d.colecao==='sifito'){if(d===cat[0])lotes.push(cat);continue}const u=lotes.at(-1);u&&u!==cat&&u.length<20?u.push(d):lotes.push([d])}
   for(const l of lotes){
    if(l===cat){const {error}=await sb.from('docs').insert(l.map(linha));if(error&&error.code!=='23505')throw error;feito(l,()=>!error);continue}
    const {data,error}=await sb.from('docs').upsert(l.map(linha),{onConflict:'colecao,id',ignoreDuplicates:true}).select('colecao,id');
    if(error)throw error;const novos=new Set(data.map(r=>r.colecao+'|'+r.id));feito(l,d=>novos.has(d.colecao+'|'+d.id));
   }
   for(let i=0;i<mudar.length;i+=6){
    const l=mudar.slice(i,i+6),R=await Promise.all(l.map(d=>d.versao==null?{data:[]}:sb.from('docs').update({dados:d.dados}).eq('colecao',d.colecao).eq('id',d.id).eq('versao',d.versao).eq('atualizado',d.atualizado).select('id')));
    feito(l.filter((_,k)=>!R[k].error),d=>R[l.indexOf(d)].data.length>0);const mau=R.find(r=>r.error);if(mau)throw mau.error;
   }
   return {escritos,conflitos};
  },
  enviar,
  // Todos os documentos do dono, de todas as coleções (também as que a app só abre quando precisa), para a cópia de segurança.
  // Sem rede: o que está no aparelho, com aviso. O que ainda está por enviar entra sempre.
  async tudo(){
   await enviar();const por=new Map(),ch=r=>r.colecao+'|'+r.id;let aviso=null;
   const pag=async campos=>{const l=[];for(let i=0;;i+=400){const {data,error}=await sb.from('docs').select(campos).order('colecao').order('id').range(i,i+399);if(error)throw error;l.push(...data);if(data.length<400)return l}};
   try{
    if(offline)throw {message:'network'};await cliente();
    // lista, conteúdo, lista outra vez: se algo mudou a meio, repete
    for(let n=0;;n++){const a=await pag('colecao,id,versao'),d=await pag('colecao,id,dados,versao,atualizado'),v=l=>l.map(r=>ch(r)+'|'+r.versao).join();
     if(v(a)===v(d)){for(const r of d)por.set(ch(r),{colecao:r.colecao,id:r.id,dados:r.dados,versao:r.versao,atualizado:r.atualizado});break}
     if(n>2)throw Error('os dados estão a mudar, espere um minuto')}
   }catch(e){
    if(!semRede(e))throw e;
    const cs=(await IDB.op('col','readonly',o=>o.getAllKeys())).filter(c=>!c.startsWith('versoes:'));if(!cs.length)throw Error('não há dados neste aparelho');
    for(const c of cs)for(const[id,dados]of Object.entries(await IDB.lerCol(c)||{}))por.set(c+'|'+id,{colecao:c,id,dados});
    aviso='feita sem rede, com os dados guardados no aparelho'+(cs.includes('sifito')?'':' e sem o catálogo DGAV')}
   for(const x of await IDB.fila())x.dados===null?por.delete(x.c+'|'+x.id):por.set(x.c+'|'+x.id,{colecao:x.c,id:x.id,dados:x.dados});
   return {docs:[...por.values()],aviso}},
  collection(c){return{
   doc(id){return{
    set:obj=>escrever(c,id,obj),
    delete:()=>escrever(c,id,undefined)
   }},
   onSnapshot(ok,err){
    const o={ok,err:err||(()=>{})};const novo=!ouvintes.has(c);if(novo)ouvintes.set(c,new Set());ouvintes.get(c).add(o);
    ligarTempoReal();
    if(cache.has(c))setTimeout(()=>ok(snap(c,offline)),0);
    else if(novo)(async()=>{const gv=await IDB.lerCol('versoes:'+c),g=await IDB.lerCol(c);/* versões primeiro: outro separador pode gravar a meio */if(g&&!cache.has(c)){versoes.set(c,new Map(Object.entries(gv||{})));const m=new Map(Object.entries(g));for(const x of await IDB.fila())if(x.c===c){if(x.dados===null)m.delete(x.id);else m.set(x.id,x.dados)}cache.set(c,m);avisar(c,true)}ler(c)})();
    return()=>ouvintes.get(c)?.delete(o);
   }
  }}
 };
}

// Sessão ---------------------------------------------------------------
// sem rede vale a sessão guardada no aparelho (a fila só é enviada quando o Supabase a aceitar)
const sessaoGuardada=()=>{try{return Object.keys(localStorage).some(k=>/^sb-.*-auth-token$/.test(k))}catch(e){return false}};
export async function sessao(){
 try{await cliente();const {data,error}=await sb.auth.getSession();if(data.session)return data.session;if(error&&semRede(error)&&sessaoGuardada())return {offline:true};return null}
 catch(e){console.error(e);return sessaoGuardada()?{offline:true}:null}
}
export async function entrar(email,senha){
 await cliente();const {error}=await sb.auth.signInWithPassword({email,password:senha});if(error)throw error;
}
export async function sair(){await cliente();await sb.auth.signOut();location.reload()}
export function abrirBD(){return criarBD()}
