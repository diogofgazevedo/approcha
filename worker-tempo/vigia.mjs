// Vigia do GitHub vista de fora: o vigia.py corre dentro do GitHub e cala-se com ele. Aqui só se lê a lista de execuções.
// O agendamento do GitHub atrasa-se muito por si (até 146 min medidos em 8 dias): só há alarme às 3 h sem uma execução bem sucedida.
import{lisboa}from'./tempo.mjs';
export const LIMITE=3*3600e3,DIA=24*3600e3;

export async function lerGitHub(env,busca=fetch){
 const c={'User-Agent':'approcha-tempo',Accept:'application/vnd.github+json'};if(env.GITHUB_TOKEN_VIGIA)c.Authorization='Bearer '+env.GITHUB_TOKEN_VIGIA.trim();
 try{
  const r=await busca(`https://api.github.com/repos/${env.REPO}/actions/workflows/${env.TAREFA}/runs?branch=main&per_page=5`,{headers:c,signal:AbortSignal.timeout(20000)});
  if(!r.ok)return{erro:r.status===401?'a chave do GitHub caducou ou está errada':'o GitHub respondeu '+r.status};
  return{runs:(await r.json()).workflow_runs.map(x=>({id:x.id,ev:x.event,criada:x.created_at,fim:x.status==='completed'?x.updated_at:null,res:x.conclusion}))};
 }catch{return{erro:'o GitHub não respondeu'}}
}

// st: estado guardado (devolve-se o novo); msg: aviso a enviar, ou null. De noite (22h–7h) espera pela manhã.
export function avaliar(st,g,agora){
 st={...st};if(!st.inicio)st.inicio=agora;
 for(const r of g.runs||[])if(r.res==='success'&&!(Date.parse(r.fim)<=st.ok))st.ok=Date.parse(r.fim);
 const feitas=(g.runs||[]).filter(r=>r.fim&&r.res!=='cancelled'),falham=feitas.length>1&&feitas.slice(0,2).every(r=>r.res!=='success');
 const ref=st.ok||st.inicio,quando=()=>{const l=lisboa(ref);return `${l.dia.slice(8)}/${l.dia.slice(5,7)} ${l.hm}`};
 let prob=null;
 if(agora-ref>=LIMITE)prob=g.erro?`não consigo confirmar a atualização dos dados desde ${quando()} (${g.erro})`:`o GitHub não atualiza os dados desde ${quando()}`;
 else if(falham)prob='as duas últimas atualizações do GitHub falharam';
 else if(g.erro&&st.prob)prob=st.prob;                                  // sem ver o GitHub não se dá nada por resolvido
 st.erro=g.erro||null;
 const h=+lisboa(agora).hm.slice(0,2),dia=h>=7&&h<22;let msg=null;
 if(prob){st.desde=st.desde||agora;if(dia&&(!st.avisado||agora-st.avisado>=DIA)){msg='⚠️ Vigia independente: '+prob+'.';st.avisado=agora}}
 else{if(st.avisado&&dia){msg='✅ Vigia independente: o GitHub voltou a atualizar os dados.';st.avisado=null}st.desde=null}
 st.prob=prob;
 return{st,msg};
}

export async function ntfy(env,msg,busca=fetch){
 if(!env.NTFY_TOPICO)return'sem NTFY_TOPICO';
 const mau=msg.includes('⚠️');
 try{
  const r=await busca('https://ntfy.sh/'+encodeURIComponent(env.NTFY_TOPICO.trim()),{method:'POST',body:msg,headers:{Title:'AppRocha',Tags:mau?'warning,pear':'pear',Priority:mau?'high':'default',Click:`https://github.com/${env.REPO}/actions/workflows/${env.TAREFA}`},signal:AbortSignal.timeout(20000)});
  return r.ok?null:'ntfy respondeu '+r.status;
 }catch{return'ntfy não respondeu'}
}
