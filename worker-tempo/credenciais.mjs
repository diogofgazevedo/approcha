// Verificação das credenciais do Worker e aviso antes de os tokens do GitHub caducarem (docs/FASE2.md).
// Só pergunta: nunca escreve na base nem lança tarefas, e nunca devolve nem regista valores, só «ok», a falha e a validade.
const DIA=864e5,AVISOS=[30,14,7,3,1];
export const TOKENS=['GITHUB_TOKEN_VIGIA','GITHUB_TOKEN_RELOGIO'];
const cab=t=>({'User-Agent':'approcha-tempo',Accept:'application/vnd.github+json',Authorization:'Bearer '+t.trim()});
const pede=(busca,u,o)=>busca(u,{...o,signal:AbortSignal.timeout(15000)});

// «2027-03-30 22:00:00 UTC» ou «… +0100», no cabeçalho de cada resposta do GitHub a um token com validade
export function validade(r){
 const m=/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) (?:UTC|([+-]\d\d):?(\d\d))$/.exec(r.headers.get('github-authentication-token-expiration')||'');
 return m?Date.parse(`${m[1]}T${m[2]}${m[3]?m[3]+':'+m[4]:'Z'}`)||null:null;
}
export async function verToken(env,nome,busca){
 try{const r=await pede(busca,`https://api.github.com/repos/${env.REPO}/actions/workflows/${env.TAREFA}`,{headers:cab(env[nome])});
  return r.ok?{ok:true,expira:validade(r)}:{ok:false,recusado:r.status===401,erro:r.status===401?'caducou, foi revogado ou está mal copiado':'o GitHub respondeu '+r.status}}
 catch{return{ok:false,erro:'o GitHub não respondeu'}}
}
// Uma vez por dia. st: {visto, GITHUB_…:{expira,avisado,recusado}}. Cada limiar avisa uma vez; um token novo recomeça.
export async function vigiarTokens(st={},env,agora,dia,busca){
 if(!dia||agora-st.visto<DIA-6e5)return{st,msgs:[],pedidos:0};
 const novo={visto:agora},msgs=[];let pedidos=0;
 for(const n of TOKENS){
  if(!env[n])continue;
  pedidos++;const a=st[n]||{},r=await verToken(env,n,busca);
  if(r.recusado){novo[n]={...a,recusado:true};if(!a.recusado)msgs.push(`⚠️ O GitHub recusou o ${n}: ${r.erro}.`);continue}
  if(!r.ok){novo[n]=a;continue}
  const b=r.expira===a.expira&&!a.recusado?a:{},faltam=r.expira?Math.ceil((r.expira-agora)/DIA):Infinity,lim=AVISOS.filter(x=>faltam<=x).at(-1);
  novo[n]={expira:r.expira,avisado:b.avisado??null};
  if(lim!==undefined&&!(b.avisado<=lim&&b.avisado!=null)){novo[n].avisado=lim;msgs.push(`⚠️ O ${n} caduca a ${new Date(r.expira).toISOString().slice(0,10).split('-').reverse().join('/')} (${faltam===1?'falta 1 dia':`faltam ${faltam} dias`}). Criar outro no GitHub e trocá-lo na Cloudflare.`)}
 }
 return{st:novo,msgs,pedidos};
}
// A pedido, com a mesma assinatura do /relatorio
export async function credenciais(env,busca=fetch,agora=Date.now()){
 const out={modo:env.MODO||'sombra'};
 for(const n of['EC_APP','EC_KEY','RELATORIO_SECRET','NTFY_TOPICO'])out[n]={existe:!!env[n]};
 // o tópico é só o nome (letras, algarismos, - e _), nunca o endereço; não se envia nada
 if(env.NTFY_TOPICO)out.NTFY_TOPICO.formato=/^[-\w]{1,64}$/.test(env.NTFY_TOPICO.trim());
 for(const n of TOKENS){
  if(!env[n]){out[n]={existe:false};continue}
  const r=await verToken(env,n,busca),o=out[n]={existe:true,ok:r.ok,...(r.erro?{erro:r.erro}:{}),expira:r.expira?new Date(r.expira).toISOString().slice(0,10):null,dias:r.expira?Math.floor((r.expira-agora)/DIA):null};
  if(!r.ok)continue;
  // Pode lançar tarefas? Pede-se o lançamento num ramo que não existe: 422 se a chave o permite, 403 se não. Nada corre.
  try{const x=await pede(busca,`https://api.github.com/repos/${env.REPO}/actions/workflows/${env.TAREFA}/dispatches`,{method:'POST',headers:cab(env[n]),body:'{"ref":"verificacao-ramo-que-nao-existe"}'});
   o.lanca=x.status===422?true:x.status===403||x.status===404?false:null;if(o.lanca===null)o.erro='o GitHub respondeu '+x.status+' ao ensaio de lançamento'}catch{o.lanca=null;o.erro='o GitHub não respondeu'}
 }
 const k=env.SUPABASE_SERVICE_KEY?.trim(),d=env.SUPABASE_DONO?.trim(),B=out.SUPABASE_SERVICE_KEY={existe:!!k},D=out.SUPABASE_DONO={existe:!!d,...(d?{formato:/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(d)}:{})};
 if(k){
  // só o id de um documento, nunca o conteúdo
  const le=async q=>{const r=await pede(busca,env.SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/docs?select=id&colecao=eq.config&id=eq.agora&limit=1'+q,{headers:{apikey:k,...(k.startsWith('eyJ')?{Authorization:'Bearer '+k}:{})}});if(!r.ok)throw Error('o Supabase respondeu '+r.status);return(await r.json()).length>0};
  // a chave pública não vê nada sem sessão; só a secreta lê o documento
  B.tipo=k.startsWith('sb_secret_')?'secreta':k.startsWith('sb_publishable_')?'pública (não serve)':k.startsWith('eyJ')?'antiga (JWT)':'desconhecido';
  try{B.ok=await le('');if(!B.ok)B.erro='a chave é aceite mas não vê os dados: não é a secreta';else if(d&&D.formato){D.ok=await le('&dono=eq.'+encodeURIComponent(d));if(!D.ok)D.erro='não é o dono dos dados'}}
  catch(e){B.ok=false;B.erro=/^o Supabase/.test(e.message)?e.message:'o Supabase não respondeu'}
 }
 return out;
}
