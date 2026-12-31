// Tempo atual das estações (Ecowitt): o mesmo que sync/agora.py + leitura() de sync/folha.py, campo a campo.
// testes/tempo.mjs compara as duas versões com as mesmas respostas; uma alteração num lado tem de ir ao outro.
import{CAMPOS,boa,temLeitura}from'./leituras.mjs';
export const EC_MAC={ILAMAS7:'BC:FF:4D:0F:BA:92',ILAMAS22:'50:02:91:47:92:4F'};
const U={temp_unitid:1,pressure_unitid:3,wind_speed_unitid:7,rainfall_unitid:12,solar_irradiance_unitid:16};
const LX=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Lisbon',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
export const lisboa=ms=>{const p=Object.fromEntries(LX.formatToParts(ms).map(x=>[x.type,x.value]));return{dia:`${p.year}-${p.month}-${p.day}`,hms:`${p.hour}:${p.minute}:${p.second}`,hm:`${p.hour}:${p.minute}`}};

// início e fim do dia civil em Lisboa, em segundos (23, 24 ou 25 horas): a meia-noite é a de UTC ou uma hora antes
const meiaNoite=(dia,mais=0)=>{const u=Date.parse(dia)+mais*864e5,a=u-36e5;return(lisboa(a).hm==='00:00'?a:u)/1e3};
export const limites=dia=>[meiaNoite(dia),meiaNoite(dia,1)];

// como o float() do Python: vazio, texto e nulo não são zero
const num=v=>{if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string'||!v.trim())return null;const n=Number(v);return Number.isFinite(n)?n:null};
const perc=v=>{const n=num(v);return n!==null&&n>=0&&n<=100?n:null};
const inst=v=>{const s=String(v??'').trim();if(!/^\d+$/.test(s))return null;const n=+s;return n>0&&n<1e10?n:null};
const canal=v=>/^[1-8]$/.test(String(v))?+v:null;

export function folha(d,fixo){
 const canais=[];for(let n=1;n<9;n++){const g=d?.[`leaf_ch${n}`];if(g&&typeof g==='object'&&'leaf_wetness' in g)canais.push(n)}
 const n=canal(fixo)||(canais.length===1?canais[0]:null),o={canais,canal:n,manual:!!canal(fixo)};
 const f=n?d[`leaf_ch${n}`]?.leaf_wetness:null;
 if(f&&typeof f==='object'&&[undefined,null,'','%'].includes(f.unit)){const v=perc(f.value),ts=inst(f.time);if(v!==null&&ts)Object.assign(o,{valor:v,ts})}
 return o;
}

export function estacao(rt,h,agora,fixo){
 const seg=agora/1e3,dia=lisboa(agora).dia,hora=(g,c)=>boa(inst(rt[g]?.[c]?.time),seg),ts=hora('outdoor','temperature'),o={ts},horas={};
 // cada sensor tem a sua hora: sem ela não é uma medição (não herda a da temperatura)
 for(const[k,[g,c]]of Object.entries(CAMPOS)){const q=hora(g,c);o[k]=q?num(rt[g][c].value):null;if(o[k]!==null&&q!==ts)horas[k]=q}
 o.folha=folha(rt,fixo);if(o.folha.ts&&!boa(o.folha.ts,seg)){delete o.folha.valor;delete o.folha.ts}
 if(Object.keys(horas).length)o.horas=horas;
 if(h){   // máximas e mínima de hoje: só o que foi medido no dia civil de Lisboa, venha dos registos de 5 min ou da leitura de agora
  const[ini,fim]=limites(dia),hoje=q=>q>=ini&&q<fim&&boa(q,seg)>0,L=new Map(),G=[];
  for(const[k,v]of Object.entries(h.outdoor?.temperature?.list||{})){const n=hoje(+k)?num(v):null;if(n!==null)L.set(+k,n)}
  for(const[k,v]of Object.entries(h.wind?.wind_gust?.list||{})){const n=hoje(+k)?num(v):null;if(n!==null)G.push(n)}
  if(o.t!==null&&hoje(ts))L.set(ts,o.t);
  if(o.raj!==null&&hoje(horas.raj??ts))G.push(o.raj);
  let x=null,n=null;for(const[k,v]of L){if(x===null||v>L.get(x))x=k;if(n===null||v<L.get(n))n=k}
  if(x!==null)Object.assign(o,{tmax:L.get(x),tmaxH:lisboa(x*1e3).hm,tmin:L.get(n),tminH:lisboa(n*1e3).hm});
  if(G.length)o.rajMax=Math.max(...G);
 }
 o.dia=dia;
 return o;
}

// Todos os sensores que a estação publica: nome → hora da última leitura (sem valores; os de dentro de casa não interessam)
export function sensores(d,pre='',out={}){
 for(const[k,v]of Object.entries(d||{})){if(!v||typeof v!=='object'||(!pre&&k==='indoor'))continue;if('value' in v)out[pre+k]=inst(v.time)||0;else sensores(v,pre+k+'.',out)}
 return out;
}

export async function recolher(env,agora=Date.now(),busca=fetch,fixos={}){
 const out={id:'agora'},erros=[],sens={};let pedidos=0;
 // mensagens fixas ou da Ecowitt: nunca o endereço, que leva as chaves
 const chama=async(cam,q)=>{pedidos++;let r;try{r=await busca(`https://api.ecowitt.net/api/v3/device/${cam}?`+new URLSearchParams({application_key:env.EC_APP,api_key:env.EC_KEY,...U,...q}),{signal:AbortSignal.timeout(40000)})}catch(e){throw Error(e?.name==='TimeoutError'?'sem resposta em 40 s':'falha de rede')}
  if(!r.ok)throw Error('HTTP '+r.status);let d;try{d=await r.json()}catch{throw Error('resposta ilegível')}if(d.code!==0)throw Error(String(d.msg).slice(0,60));return d.data||{}};
 await Promise.all(Object.entries(EC_MAC).map(async([st,mac])=>{
  try{
   const rt=await chama('real_time',{mac,call_back:'all'}),l=lisboa(agora);let h=null;
   try{h=await chama('history',{mac,start_date:`${l.dia} 00:00:00`,end_date:`${l.dia} ${l.hms}`,cycle_type:'5min',call_back:'outdoor.temperature,wind.wind_gust'})}
   catch(e){erros.push(`${st} máx/mín: ${e.message}`)}
   out[st]=estacao(rt,h,agora,fixos[st]);if(!temLeitura({x:out[st]},agora))erros.push(`${st}: resposta sem medições`);sens[st]=sensores(rt);
  }catch(e){erros.push(`${st}: ${e.message}`)}
 }));
 out.lido=new Date(agora).toISOString().slice(0,19)+'+00:00';if(erros.length)out.erros=erros.sort();
 return{agora:out,sens,pedidos};
}
