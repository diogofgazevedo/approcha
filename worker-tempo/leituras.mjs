// Junta duas leituras das estações sem perder nenhuma medição válida: por estação e por sensor fica a mais recente, com a hora em
// que foi medida. O mesmo em sync/leituras.py (testes/leituras.mjs compara as duas): uma alteração num lado tem de ir ao outro.
export const CAMPOS={t:['outdoor','temperature'],hr:['outdoor','humidity'],orv:['outdoor','dew_point'],sens:['outdoor','feels_like'],chuvaDia:['rainfall','daily'],chuva1h:['rainfall','1_hour'],chuvaTaxa:['rainfall','rain_rate'],
 v:['wind','wind_speed'],raj:['wind','wind_gust'],dir:['wind','wind_direction'],pres:['pressure','relative'],rad:['solar_and_uvi','solar'],uvi:['solar_and_uvi','uvi']};
const K=Object.keys(CAMPOS),FUTURO=600,SEMANA=7*864e5,obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
export const boa=(ts,agora)=>ts>0&&ts<=agora+FUTURO?ts:0;   // uma hora no futuro não é uma medição: tapava todas as seguintes
const hora=(o,k,agora)=>o?.[k]==null?0:boa(o.horas?.[k]??o.ts,agora);
const horaFolha=(f,agora)=>f?.valor==null?0:boa(f.ts,agora);
const leu=(o,agora)=>K.some(k=>hora(o,k,agora))||horaFolha(o?.folha,agora)>0;
export const temLeitura=(d,ms)=>Object.values(d||{}).some(o=>obj(o)&&leu(o,ms/1e3));

function juntarFolha(a,n,nMaisNova,agora){
 if(!a||!n)return n||a;
 const[x,y]=nMaisNova?[n,a]:[a,n];   // x: a da resposta mais recente, que manda na escolha do canal
 if(!x.canal&&!x.canais?.length)return y;           // a sonda não veio na resposta
 if(x.canal!==y.canal)return x;                     // outro canal é outra medição
 const m=horaFolha(y,agora)>horaFolha(x,agora)?y:x,{valor,ts,...o}=x;if(!o.canais?.length)o.canais=y.canais||[];
 return horaFolha(m,agora)?{...o,valor:m.valor,ts:m.ts}:o;
}
function juntarEstacao(a,n,nMaisNova,agora){
 a=a||{};n=n||{};
 const ta=hora(a,'t',agora),tn=hora(n,'t',agora),o={ts:Math.max(ta,tn)},horas={};
 // o dia é o da medição mais recente de qualquer sensor: se a temperatura faltar à meia-noite, o vento já é de hoje
 let ua=0,un=0;for(const k of K){ua=Math.max(ua,hora(a,k,agora));un=Math.max(un,hora(n,k,agora))}
 const z=un>ua||un===ua&&n.dia?n:a;
 for(const k of K){const ha=hora(a,k,agora),hn=hora(n,k,agora),h=Math.max(ha,hn);o[k]=h?(hn>=ha?n:a)[k]:null;if(h&&h!==o.ts)horas[k]=h}
 const f=juntarFolha(a.folha,n.folha,nMaisNova,agora);if(f)o.folha=f;
 // extremos do dia: uma resposta curta não apaga a máxima nem a mínima que já se conheciam
 const E=[a,n].filter(x=>x.dia===z.dia);
 for(const[k,s]of[['tmax',1],['tmin',-1],['rajMax',1]])for(const x of E)if(x[k]!=null&&(o[k]==null||s*x[k]>s*o[k])){o[k]=x[k];if(k!=='rajMax')o[k+'H']=x[k+'H']}
 o.dia=z.dia;if(Object.keys(horas).length)o.horas=horas;
 return o;
}
// ant: o que já se sabe; novo: o que chegou agora (ou o que ficou por enviar). ms: agora
export function juntar(ant,novo,ms){
 const agora=ms/1e3;ant=ant||{};
 // sem nenhuma medição nova, a hora da leitura não avança: só se regista a falha
 if(!temLeitura(novo,ms)){if(!Object.keys(ant).length)return novo;const{erros,...o}=ant;return novo.erros?.length?{...o,erros:novo.erros}:ant}
 const nMaisNova=!(ant.lido>novo.lido),z=nMaisNova?novo:ant,o={id:'agora'};
 for(const st of new Set([...Object.keys(ant),...Object.keys(novo)]))if(obj(ant[st])||obj(novo[st]))o[st]=juntarEstacao(obj(ant[st])?ant[st]:null,obj(novo[st])?novo[st]:null,nMaisNova,agora);
 for(const k of['lido','origem','erros'])if(z[k]!=null)o[k]=z[k];
 // quando foi a última leitura do Worker, para o GitHub dar por falta dele (esquece-se ao fim de 7 dias)
 const w=[ant,novo].flatMap(x=>[x.origem==='worker'?x.lido:null,x.worker]).filter(Boolean).sort().at(-1);
 if(w&&o.origem!=='worker'&&ms-Date.parse(w)<SEMANA)o.worker=w;
 return o;
}
const canon=x=>Array.isArray(x)?'['+x.map(canon).join()+']':obj(x)?'{'+Object.keys(x).filter(k=>x[k]!==undefined).sort().map(k=>k+':'+canon(x[k])).join()+'}':JSON.stringify(x);
export const iguais=(a,b)=>canon(a)===canon(b);
