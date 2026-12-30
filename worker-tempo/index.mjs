// Recolha do tempo atual e vigia do GitHub, de 15 em 15 min. Em MODO SOMBRA (o normal, sem MODO=definitivo) o resultado fica só
// no diário deste Worker (Durable Object), para comparar com o GitHub: não escreve no Supabase nem dispara tarefas.
import{recolher}from'./tempo.mjs';
import{lerGitHub,avaliar,ntfy}from'./vigia.mjs';
import{juntar,temLeitura}from'./leituras.mjs';
import{definitivo,segredosDe,lerBase,gravarAgora,relogio as despertar,lancar,persistente}from'./base.mjs';
import{vigiarTokens,credenciais}from'./credenciais.mjs';
import{lisboa}from'./tempo.mjs';
export{Diario}from'./diario.mjs';

const pedir=(env,corpo)=>env.DIARIO.get(env.DIARIO.idFromName('global')).fetch('https://diario/',{method:'POST',body:JSON.stringify(corpo)});
const diario=(env,corpo)=>pedir(env,corpo).then(r=>r.json());

export async function passagem(env,previsto,busca=fetch,relogio=Date.now){
 const inicio=relogio(),faltam=['EC_APP','EC_KEY','NTFY_TOPICO','GITHUB_TOKEN_VIGIA','RELATORIO_SECRET',...segredosDe(env)].filter(k=>!env[k]);
 // regista-se logo o arranque: uma linha sem fim é uma passagem que a Cloudflare interrompeu
 const{estado}=await diario(env,{op:'abrir',previsto,inicio});
 const real=definitivo(env);let erroBase=null,extra=0,base=null;
 // se a base não responder, usam-se os canais da última vez e a leitura faz-se na mesma
 const conta=(...a)=>{extra++;return busca(...a)};
 if(real){try{base=await lerBase(env,conta)}catch(e){erroBase=e.message}}
 const fixos=base?.fixos||estado.fixos||{};
 const[tempo,g]=await Promise.all([!env.EC_APP||!env.EC_KEY?{agora:{erros:['faltam EC_APP/EC_KEY']},sens:{},pedidos:0}:recolher(env,inicio,busca,fixos),lerGitHub(env,busca)]);
 // a última medição válida de cada estação e sensor fica no diário: é a que se envia, e a que espera se a base não responder
 const conhecida=real?juntar(estado.agora,{...tempo.agora,origem:'worker'},inicio):null;
 // a meteorologia fica guardada antes de se tratar dos avisos: nada do que vem a seguir a pode perder
 await diario(env,{op:'guardar',previsto,reg:{...tempo,github:{erro:g.erro||null,ultima:g.runs?.[0]||null},faltam},...(real?{estado:{...estado,agora:conhecida}}:{})});
 let gravacao=null,relog=estado.relogio||{},erroRelogio=null,lancou=false;
 if(real){
  // mesmo sem resposta da Ecowitt: pode haver uma leitura por enviar de quando a base esteve em baixo
  if(temLeitura(conhecida,inicio))for(let n=0;n<2;n++){try{gravacao=await gravarAgora(env,conhecida,conta,inicio,n||!base?undefined:base.agora);erroBase=null;break}catch(e){erroBase=e.message}}
  const r=despertar(relog,base?.sync,g,inicio);relog=r.st;
  if(r.lancar){extra++;erroRelogio=await lancar(env,busca);lancou=!erroRelogio}
 }
 let{st,msg}=avaliar(estado.vigia||{},g,inicio);
 // avisos por entregar ficam na fila até o ntfy os aceitar
 const fila=[...(estado.fila||[])];if(msg)fila.push(msg);
 const falhas={...estado.falhas};
 if(real){const h=+lisboa(inicio).hm.slice(0,2),dia=h>=7&&h<22;
  for(const[k,e,que]of[['base',erroBase,'Tempo atual na app'],['relogio',erroRelogio||(relog.seguidas&&!lancou?estado.erroRelogio:null),'Atualização de hora a hora']]){const p=persistente(falhas[k],e,inicio,dia,que);falhas[k]=p.st;if(p.msg)fila.push(p.msg)}}
 const hora=+lisboa(inicio).hm.slice(0,2),tk=await vigiarTokens(estado.tokens,env,inicio,hora>=9&&hora<22,busca);fila.push(...tk.msgs);
 const pronto=!!(env.EC_APP&&env.EC_KEY&&env.NTFY_TOPICO);
 if(pronto&&!estado.apresentado)fila.push('🍐 Vigia independente ligada (ensaio de 48 horas). Avisa se o GitHub deixar de atualizar os dados.'+(g.erro?` Atenção: ainda não o consigo ver (${g.erro}).`:''));
 let erroNtfy=null,pedidos=tempo.pedidos+1+extra+tk.pedidos;const envia=fila.join('\n');
 if(envia){pedidos++;erroNtfy=await ntfy(env,envia,busca)}
 const novo={vigia:st,fila:erroNtfy?fila.slice(-5):[],apresentado:estado.apresentado||pronto,tokens:tk.st,...(real?{agora:conhecida,fixos,relogio:relog,falhas,erroRelogio:relog.seguidas?erroRelogio||(lancou?null:estado.erroRelogio)||null:null}:{})};
 const reg={...tempo,pedidos,github:{erro:g.erro||null,ultima:g.runs?.[0]||null,prob:st.prob},avisos:envia||null,erroNtfy,faltam,...(real?{gravacao,erroBase,lancou,erroRelogio}:{})};
 await diario(env,{op:'fechar',previsto,fim:relogio(),reg,estado:novo});
 return reg;
}

// Assinatura com o RELATORIO_SECRET, que só serve para isto e nunca viaja; válida 5 min. Sem ele o relatório fica fechado e a recolha segue.
export async function assinado(cab,segredo,agora=Date.now()){
 const m=/^Sombra (\d{10})\.([0-9a-f]{64})$/.exec(cab||'');if(!m||!segredo||Math.abs(agora/1e3-m[1])>300)return false;
 const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(segredo.trim()),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('HMAC',k,Uint8Array.from(m[2].match(/../g),x=>parseInt(x,16)),new TextEncoder().encode('approcha-tempo:'+m[1]));
}

export default{
 async scheduled(ev,env){await passagem(env,ev.scheduledTime)},
 async fetch(req,env){
  const cam=new URL(req.url).pathname,sem={'Content-Type':'application/json','Cache-Control':'no-store'};
  if(req.method==='GET'&&(cam==='/relatorio'||cam==='/credenciais')&&await assinado(req.headers.get('Authorization'),env.RELATORIO_SECRET))
   return cam==='/relatorio'?new Response((await pedir(env,{op:'ler'})).body,{headers:sem}):Response.json(await credenciais(env),{headers:sem});
  return new Response('Não existe',{status:404});
 }
};
