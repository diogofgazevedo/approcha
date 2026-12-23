// Passagem definitiva: gravar o tempo atual na base e servir de relógio ao GitHub. Só corre com MODO=definitivo e as chaves
// próprias (docs/FASE2.md). Em sombra, que é o que está publicado, nada disto é chamado (testes/mista.mjs verifica-o).
const MIN=60e3;
export const SYNC=50*MIN,ESPERAS=[0,15,30,60].map(m=>m*MIN);
export const definitivo=env=>env.MODO==='definitivo'&&!!(env.SUPABASE_URL&&env.SUPABASE_SERVICE_KEY&&env.SUPABASE_DONO);
export const segredosDe=env=>env.MODO==='definitivo'?['SUPABASE_SERVICE_KEY','SUPABASE_DONO','GITHUB_TOKEN_RELOGIO']:[];

async function rest(env,cam,o={},busca=fetch){
 const k=env.SUPABASE_SERVICE_KEY.trim(),h={apikey:k,'Content-Type':'application/json',...(k.startsWith('eyJ')?{Authorization:'Bearer '+k}:{}),...o.headers};
 let r;try{r=await busca(env.SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/docs?'+cam,{...o,headers:h,signal:AbortSignal.timeout(15000)})}catch{throw Error('o Supabase não respondeu')}
 if(!r.ok)throw Error('o Supabase respondeu '+r.status);   // sem o corpo: pode trazer dados
 return r.status===204||r.status===201?null:r.json();
}
// só os campos precisos (menos de 1 KB), nunca os documentos
export const LEITURA='select=colecao,id,canal:dados->>canalFolha,s1:dados->ILAMAS7->>last,s2:dados->ILAMAS22->>last&or=(and(colecao.eq.config,id.eq.sync),colecao.eq.estacoes)';
export async function lerBase(env,busca){
 const l=await rest(env,LEITURA+'&dono=eq.'+env.SUPABASE_DONO.trim(),{},busca),s=l.find(x=>x.colecao==='config');
 return{fixos:Object.fromEntries(l.filter(x=>x.colecao==='estacoes'&&x.canal).map(x=>[x.id,x.canal])),sync:Math.max(0,...[s?.s1,s?.s2].map(x=>Date.parse(x||'')||0))||null};
}
// só troca uma leitura mais antiga: a própria base decide, por isso o Worker e o GitHub nunca se atropelam (igual em sync/supabase.py)
export const maisAntiga=lido=>'colecao=eq.config&id=eq.agora&or='+encodeURIComponent(`(dados->>lido.is.null,dados->>lido.lt."${lido}")`);
export async function gravarAgora(env,agora,busca){
 const dono=env.SUPABASE_DONO.trim(),dados={...agora,origem:'worker'};
 const l=await rest(env,maisAntiga(agora.lido)+'&select=id&dono=eq.'+dono,{method:'PATCH',body:JSON.stringify({dados}),headers:{Prefer:'return=representation'}},busca);
 if(l?.length)return'gravada';
 await rest(env,'on_conflict=colecao,id',{method:'POST',body:JSON.stringify([{colecao:'config',id:'agora',dados,dono}]),headers:{Prefer:'resolution=ignore-duplicates,return=minimal'}},busca);
 return'já havia uma mais recente';
}

// Histórico com 50 min ou mais: está na hora de lançar a tarefa do GitHub. Não lança com outra a correr e espaça as repetições
// (15, 30, 60 min) se o histórico continuar parado.
export function relogio(st={},sync,g,agora){
 if(!sync||agora-sync<SYNC)return{st:sync?{}:st,lancar:false};
 if((g.runs||[]).some(r=>!r.fim&&agora-Date.parse(r.criada)<30*MIN))return{st,lancar:false};
 const n=st.seguidas||0;if(st.ultimo&&agora-st.ultimo<ESPERAS[Math.min(n,3)]-MIN)return{st,lancar:false};
 return{st:{ultimo:agora,seguidas:n+1},lancar:true};
}
export async function lancar(env,busca=fetch){
 if(!env.GITHUB_TOKEN_RELOGIO)return'falta a chave para lançar o GitHub';
 try{const r=await busca(`https://api.github.com/repos/${env.REPO}/actions/workflows/${env.TAREFA}/dispatches`,{method:'POST',body:JSON.stringify({ref:'main'}),headers:{'User-Agent':'approcha-tempo',Accept:'application/vnd.github+json',Authorization:'Bearer '+env.GITHUB_TOKEN_RELOGIO.trim()},signal:AbortSignal.timeout(20000)});return r.ok?null:'o GitHub recusou o lançamento ('+r.status+')'}
 catch{return'o GitHub não respondeu ao lançamento'}
}
// Avisa de uma falha que dure 45 min (três passagens), uma vez por dia, só das 7h às 22h, e quando passa.
export function persistente(st,erro,agora,dia,que){
 st={...st};if(erro){st.desde=st.desde||agora;if(agora-st.desde>=45*MIN&&dia&&!(agora-st.avisado<24*60*MIN)){st.avisado=agora;return{st,msg:`⚠️ ${que}: ${erro}.`}}return{st,msg:null}}
 if(st.avisado&&!dia)return{st:{avisado:st.avisado,desde:null},msg:null};
 return{st:{},msg:st.avisado?`✅ ${que}: já voltou a funcionar.`:null};
}
