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
 // todas na mesma transação: um registo em várias parcelas fica no aparelho por inteiro antes de se enviar a primeira
 porNaFila:L=>IDB.op('fila','readwrite',o=>{let q;for(const x of L)q=o.put(x);return q}),
 // a resposta a um envio só mexe na fila se lá ainda estiver a mesma versão (n); `f` diz o que fica no lugar (null = sai).
 // Se entretanto se corrigiu, fica a correção, que passa a partir do que o servidor já tem (`base`).
 async fecharNaFila(k,n,f,base){const d=await this.abrir();return new Promise((ok,er)=>{const t=d.transaction('fila','readwrite'),o=t.objectStore('fila'),q=o.get(k);let r=null;
  q.onsuccess=()=>{const e=q.result;if(!e)return;if(e.n===n){r=f?{...e,...f}:null;r?o.put(r):o.delete(k)}else if(base)o.put(r={...e,...base});else r=e};t.oncomplete=()=>ok(r);t.onerror=t.onabort=()=>er(t.error)})}
};
// comparar documentos sem depender da ordem das chaves, que o Postgres não mantém
const can=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(c=>[c,x[c]])):x)??'';
// o que não é escrito por ninguém: não faz conflito
const CALADOS=new Set(['_upd','alertas','avisos','rev','faltam','conflito']);
// O mesmo registo mudado em dois aparelhos, a partir de `b`: junta o que cada um mudou. O mesmo campo mudado nos dois fica como
// está aqui e guarda-se o valor do outro em `conflito`, para a pessoa escolher. Nada se perde em silêncio.
export function juntar(b,meu,outro){const r={...meu},c=[...(meu.conflito||[])];
 for(const k of new Set([...Object.keys(b||{}),...Object.keys(meu),...Object.keys(outro)])){const O=can(outro[k]),B=can(b?.[k]),M=can(meu[k]);
  if(O===B||O===M)continue;
  if(M===B){if(outro[k]===undefined)delete r[k];else r[k]=outro[k]}
  else if(!CALADOS.has(k))c.push({k,aqui:meu[k]??null,outro:outro[k]??null})}
 if(c.length)r.conflito=c;return r}
// falha de rede (tenta outra vez mais tarde) ou erro do servidor (não adianta repetir)?
// sem rede, ou o servidor sem conseguir agora (sessão a renovar, base ocupada): tenta-se outra vez. O resto é uma recusa.
const PASSA=/^(?:PGRST[03]|08|40|53|57|58|XX)/;
const semRede=e=>!navigator.onLine||!e||!e.code||PASSA.test(e.code)||/fetch|network|load failed|timeout|abort/i.test(e.message||'');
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
 let canal=null,offline=false,nFila=0,nErro=0,aEnviar=null;
 const snap=(c,fc=false)=>({docs:[...(cache.get(c)||new Map())].map(([id,d])=>({id,data:()=>d})),metadata:{fromCache:fc}});
 const avisar=(c,fc)=>{const s=snap(c,fc);for(const o of ouvintes.get(c)||[])try{o.ok(s)}catch(e){console.error(e)}};
 const pend=new Set();let pT=null;
 const agendar=c=>{pend.add(c);clearTimeout(pT);pT=setTimeout(()=>{const l=[...pend];pend.clear();l.forEach(x=>avisar(x))},60)};
 const estado=()=>avisarFila({n:nFila,erros:nErro,offline,aEnviar:!!aEnviar});
 async function ligarTempoReal(){
  if(canal)return;try{await cliente()}catch(e){return}if(canal)return;
  canal=sb.channel('docs').on('postgres_changes',{event:'*',schema:'public',table:'docs'},p=>{
   const r=p.eventType==='DELETE'?p.old:p.new;const c=r?.colecao;if(!c||!cache.has(c))return;
   // o que aqui está por enviar é mais novo do que o eco do que já se enviou; e um eco atrasado não faz voltar atrás
   if(P.has(c+'|'+r.id)||p.eventType!=='DELETE'&&(vDe(c).get(r.id)>r.versao))return;
   if(p.eventType==='DELETE'){cache.get(c).delete(r.id);vDe(c).delete(r.id)}else{const a=cache.get(c).get(r.id);cache.get(c).set(r.id,a?._upd&&a._upd===r.dados?._upd?a:r.dados);/* eco do que se gravou aqui: fica o mesmo objeto */r.versao==null?vDe(c).delete(r.id):vDe(c).set(r.id,r.versao)}
   agendar(c);guardarCopia(c);
  }).subscribe();
 }
 const gT={};const guardarCopia=c=>{clearTimeout(gT[c]);gT[c]=setTimeout(()=>{delete gT[c];cache.has(c)&&IDB.gravarCol(c,cache.get(c),vDe(c))},1500)};
 // ao fechar ou sair da app, a cópia grava-se já
 const gravarJa=()=>{for(const c in gT){clearTimeout(gT[c]);delete gT[c];if(cache.has(c))IDB.gravarCol(c,cache.get(c),vDe(c))}};window.addEventListener('pagehide',gravarJa);
 const local=(c,id,d)=>{if(!cache.has(c))return;vDe(c).delete(id);if(d===undefined)cache.get(c).delete(id);else cache.get(c).set(id,d);agendar(c);guardarCopia(c)};
 // ---- fila ----
 // P: o que está por enviar, por chave. n: a versão exata que se escreveu. b/v: o registo e a versão do servidor de que se partiu.
 // `erro`: o servidor recusou; fica guardado e só se tenta outra vez a pedido ou ao reabrir.
 const P=new Map(),toc=new Map(),ult=new Map();let seq=0,pede=false;
 const recontar=()=>{nFila=P.size;nErro=[...P.values()].filter(x=>x.erro).length};
 const lerFila=async()=>{const ini=performance.now(),vivo=x=>x&&(x.solto||x.g>=ini),L=await IDB.fila(),K=new Set(L.map(x=>x.k));for(const x of L)if(!vivo(P.get(x.k)))P.set(x.k,x);for(const[k,x]of P)if(!K.has(k)&&!vivo(x))P.delete(k);recontar();return[...P.values()].sort((a,b)=>a.t-b.t)};
 const pronto=lerFila();
 // ult: o que foi aceite antes de a lista da coleção estar aberta. A cópia do aparelho e a leitura em curso ainda não o têm.
 const porUlt=(c,m,v,vale=()=>true)=>{for(const[k,u]of ult)if(u.c===c){if(!vale(u.id));else if(u.d===null)m.delete(u.id),v.delete(u.id);else{m.set(u.id,u.d);u.v==null?v.delete(u.id):v.set(u.id,u.v)}ult.delete(k)}};
 // o servidor respondeu a x. nv/dados: o que lá ficou
 async function fechar(x,nv,dados=x.dados){
  const base={v:nv??null,b:dados},junto=dados!==x.dados;
  const y=P.get(x.k);
  if(y&&y.n!==x.n)P.set(x.k,{...y,...(junto?{v:-1,b:x.dados}:base)});
  else if(y){P.delete(x.k);toc.set(x.k,performance.now());
   if(cache.has(x.c)){const m=cache.get(x.c);if(dados===null)m.delete(x.id),vDe(x.c).delete(x.id);else{if(junto)m.set(x.id,dados),agendar(x.c);nv==null?vDe(x.c).delete(x.id):vDe(x.c).set(x.id,nv)}guardarCopia(x.c)}else ult.set(x.k,{c:x.c,id:x.id,d:dados,v:nv})}
  recontar();
  // a cópia do aparelho fica com ele antes de sair da fila: fechar já a app, sem rede, não o esconde
  if(cache.has(x.c)&&!P.has(x.k)&&![...P.values()].some(y=>y.c===x.c))await IDB.gravarCol(x.c,cache.get(x.c),vDe(x.c));
  try{await IDB.fecharNaFila(x.k,x.n,null,junto?{v:-1,b:x.dados}:base)}catch(e){}}
 // Um envio. Um registo que já existia só se muda se ninguém lhe tiver mexido; senão lê-se o que lá está e juntam-se as duas versões.
 async function enviarUm(x){
  const T=()=>sb.from('docs'),este=q=>q.eq('colecao',x.c).eq('id',x.id),linha={colecao:x.c,id:x.id};
  const falha=e=>{throw e};
  let v=x.v;
  // novo: só cria. Se já lá está (a resposta anterior perdeu-se), compara-se como outro qualquer
  if(!x.b&&x.dados!==null){const{data,error}=await T().upsert({...linha,dados:x.dados},{onConflict:'colecao,id',ignoreDuplicates:true}).select('id,versao');if(error)falha(error);if(data?.length)return fechar(x,data[0].versao);v=-1}
  let d=x.dados,b=x.b;
  for(let i=0;i<6;i++){
   if(v!=null&&v!==-1){const{data,error}=d===null?await este(T().delete()).eq('versao',v).select('id'):await este(T().update({dados:d})).eq('versao',v).select('id,versao');
    if(error)falha(error);if(data?.length)return fechar(x,data[0].versao,d)}
   const{data,error}=await este(T().select('dados,versao'));if(error)falha(error);const h=data?.[0];
   if(!h){if(d===null)return fechar(x,null);
    // apagado noutro aparelho enquanto aqui se mudava: o que se escreveu não se perde
    if(b)d={...d,conflito:[...(d.conflito||[]),{k:'_apagado'}]};
    const r=await T().upsert({...linha,dados:d},{onConflict:'colecao,id'}).select('id,versao');if(r.error)falha(r.error);return fechar(x,r.data?.[0]?.versao,d)}
   if(d!==null&&can(h.dados)===can(d))return fechar(x,h.versao,d);          // já lá estava: a resposta é que se tinha perdido
   if(d===null&&b&&can({...h.dados,_upd:0})!==can({...b,_upd:0})){         // apagar aqui o que outro aparelho mudou: fica a versão dele
    avisarFila({conflito:'Não foi apagado: entretanto mudou noutro aparelho. Veja e apague outra vez, se for o caso.'});await fechar(x,h.versao,h.dados);return}
   if(d!==null){const n=c=>(c.conflito||[]).length,j=juntar(b||{},d,h.dados);if(n(j)>n(d)){avisarFila({conflito:'O mesmo registo foi mudado em dois aparelhos. Ficou marcado para escolher.'})}d=j;b=h.dados}
   v=h.versao}
  falha({message:'o registo está a mudar noutro aparelho',code:''})}
 // envia a fila pela ordem em que foi feita, e o que entrar enquanto envia; para na primeira falha de rede
 function enviar(tudo=false){
  pede=true;if(aEnviar&&!tudo)return aEnviar;
  const antes=aEnviar||Promise.resolve();
  const eu=aEnviar=antes.then(async()=>{await pronto;let outraVez=tudo;
   while(pede||outraVez){pede=false;
    const l=(await lerFila()).filter(x=>outraVez||!x.erro);outraVez=false;
    if(!l.length){if(!nFila)offline=false;continue}estado();
    try{await cliente()}catch(e){offline=true;return}
    for(const x0 of l){const x=P.get(x0.k);if(!x||x.erro&&x!==x0)continue;
     try{await enviarUm(x);offline=false}
     catch(e){if(semRede(e)){offline=true;return}
      const m=e.message||e.code||'erro';if(P.get(x.k)?.n===x.n)P.set(x.k,{...P.get(x.k),erro:m});try{await IDB.fecharNaFila(x.k,x.n,{erro:m})}catch(e){}recontar();avisarFila({erro:m,c:x.c,id:x.id})}
     estado()}
   }}).catch(e=>{console.error(e);offline=offline||semRede(e)}).finally(()=>{if(aEnviar===eu){aEnviar=null;if(pede&&!offline)enviar()}estado()});
  return eu;
 }
 // L: [[coleção, id, dados ou undefined], …]. Fica tudo no aparelho antes de sair o primeiro pedido. Devolve quando o servidor
 // respondeu ou, com a rede lenta, ao fim de um segundo e meio: o resto segue sozinho.
 async function escreverTodos(L){
  await pronto;const t=Date.now(),X=L.map(([c,id,d],i)=>{const k=c+'|'+id,e=P.get(k),x={k,c,id,dados:d===undefined?null:d,t:t+i/1e3,n:t.toString(36)+'.'+(++seq)+Math.random().toString(36).slice(2,6),
    ...(e?{v:e.v??null,b:e.b??null}:{v:vDe(c).get(id)??null,b:cache.get(c)?.get(id)??null}),solto:true};P.set(k,x);toc.set(k,performance.now());local(c,id,d);return x});
  recontar();
  try{await IDB.porNaFila(X.map(({solto,...x})=>x));for(const x of X){const y=P.get(x.k);if(y?.n===x.n)P.set(x.k,{...y,solto:false,g:performance.now()})}}
  catch(e){   // sem espaço para tudo: primeiro os registos, depois as fotografias; o que não couber fica na memória até se enviar
   let falta=0;for(const x of X.filter(x=>!x.c.startsWith('foto:')))try{await IDB.porNaFila([(({solto,...y})=>y)(x)])}catch(e){falta++}
   if(falta)avisarFila({memoria:true})}   // sem IndexedDB: fica na memória até se enviar
  await Promise.race([enviar(),new Promise(r=>setTimeout(r,1500))]);
 }
 const escrever=(c,id,d)=>escreverTodos([[c,id,d]]);
 // ao voltar a rede: enviar a fila e trazer de novo as coleções
 async function refrescar(){await enviar();if(offline)return;for(const c of ouvintes.keys())ler(c,true)}
 window.addEventListener('online',()=>refrescar());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)gravarJa();else if(offline||nFila)refrescar()});
 setInterval(()=>{if(nFila>nErro&&navigator.onLine)enviar()},60000);
 async function ler(c,silencioso){
  try{const ini=performance.now(),tocado=id=>P.has(c+'|'+id)||toc.get(c+'|'+id)>=ini,   /* mudou aqui enquanto se lia */
   antes=new Set(cache.get(c)?.keys()),{docs,ids}=await lerColecao(c,cache.get(c),vDe(c)),m=new Map(cache.get(c)),v=vDe(c);
   for(const id of antes)if(!ids.has(id)&&!tocado(id)){m.delete(id);v.delete(id)}              // apagado noutro sítio
   for(const r of docs)if(!tocado(r.id)&&!(v.get(r.id)>r.versao)){m.set(r.id,r.dados);r.versao==null?v.delete(r.id):v.set(r.id,r.versao)}   // o tempo real pode já ter trazido uma versão mais nova
   await pronto;const ag=cache.get(c);for(const k of toc.keys())if(k.startsWith(c+'|')){const id=k.slice(c.length+1);if(tocado(id)&&ag)ag.has(id)?m.set(id,ag.get(id)):m.delete(id)}
   porUlt(c,m,v,tocado);
   for(const x of P.values())if(x.c===c){if(x.dados===null)m.delete(x.id);else m.set(x.id,x.dados)}
   cache.set(c,m);offline=false;estado();avisar(c);IDB.gravarCol(c,m,v)}
  catch(e){if(semRede(e)&&cache.has(c)){offline=true;estado();if(!silencioso)avisar(c,true)}else if(!silencioso)for(const x of ouvintes.get(c)||[])x.err(e)}
 }
 pronto.then(()=>{if(nFila)enviar(true);else estado()});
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
  escreverTodos,
  // o que o servidor recusou, para se ver, tentar outra vez ou copiar
  recusados:()=>[...P.values()].filter(x=>x.erro),
  // desistir do que ele recusou: volta o que lá estava antes
  async desistir(k){const x=P.get(k);if(!x)return;P.delete(k);await IDB.fecharNaFila(k,x.n,null).catch(()=>{});local(x.c,x.id,x.b??undefined);recontar();estado()},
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
   await pronto;for(const x of P.values())x.dados===null?por.delete(x.c+'|'+x.id):por.set(x.c+'|'+x.id,{colecao:x.c,id:x.id,dados:x.dados});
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
    else if(novo)(async()=>{const gv=await IDB.lerCol('versoes:'+c),g=await IDB.lerCol(c);/* versões primeiro: outro separador pode gravar a meio */if(g&&!cache.has(c)){versoes.set(c,new Map(Object.entries(gv||{})));const m=new Map(Object.entries(g));await pronto;porUlt(c,m,vDe(c));for(const x of P.values())if(x.c===c){if(x.dados===null)m.delete(x.id);else m.set(x.id,x.dados)}cache.set(c,m);avisar(c,true)}ler(c)})();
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
