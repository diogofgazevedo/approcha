// Dias com «feridas por vento» segundo o CÓDIGO REAL da app (js/modelos.js), nos dois caminhos que ela usa. SÓ LEITURA.
// horas: calendário de risco e episódios (diasDeHoras -> gmax). dias: modelos dos últimos 30 dias (registo do dia, sem gmax).
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const [db='sync/db',de='2026-08-01',ate='2026-12-31',saida=path.join(os.tmpdir(),'feridas.json')]=process.argv.slice(2),ESTACAO=process.env.ESTACAO||'ILAMAS22',J=fs.mkdtempSync(path.join(os.tmpdir(),'app-'));
fs.cpSync(process.env.JS||'js',path.join(J,'js'),{recursive:true});fs.writeFileSync(path.join(J,'package.json'),'{"type":"module"}');
fs.appendFileSync(path.join(J,'js/modelos.js'),'\nexport{traumaDia as _tr,diasDeHoras as _dh,mbDay as _mb,fogoCtx as _ctx,horas as _ho,P as _P};\n');
const no=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'':k==='length'?0:k===Symbol.iterator?function*(){}:no(),apply:()=>no(),construct:()=>no(),set:()=>true});
for(const k of['document','window','localStorage','location','matchMedia','addEventListener','requestAnimationFrame','MutationObserver','IntersectionObserver','ResizeObserver','history','screen','getComputedStyle','setInterval_'])if(!(k in globalThis))globalThis[k]=k==='localStorage'?{getItem:()=>null,setItem(){},removeItem(){}}:no();
await import(path.join(J,'js/main.js')).catch(()=>0);const D=await import(path.join(J,'js/dados.js')),M=await import(path.join(J,'js/modelos.js')),ler=c=>fs.existsSync(`${db}/${c}.jsonl`)?fs.readFileSync(`${db}/${c}.jsonl`,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)):[];
D.S.meteo=D.expandMeteo(ler('meteo').map(o=>({id:o.id,data:()=>o.data})));D.S.trabalhos=new Map(ler('trabalhos').map(o=>[o.id,{...o.data,id:o.id}]));D.S.config=new Map(ler('config').map(o=>[o.id,{...o.data,id:o.id}]));
const est={id:ESTACAO,lat:39.3},add=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10),ds=[];for(let d=de;d<=ate;d=add(d,1))ds.push(d);
const H=M._ho(est,add(de,-12),ate).filter(x=>!x.fc),DM=M._dh(H),mp=new Map(D.days(est.id,add(de,-12),ate).map(d=>[d.data,d])),gH=d=>DM.get(d),gD=d=>mp.get(d),cH=M._ctx(est,ds,gH),cD=M._ctx(est,ds,gD),out={};
for(const d of ds){const o=gD(d);if(!o)continue;const h=(o.h||[]).filter(x=>x&&x.t!=null),q=k=>h.map(x=>x[k]).filter(v=>v!=null),a=M._mb(gH,d,cH),b=M._mb(gD,d,cD);
 out[d]={n:h.length,alheias:h.filter(x=>x.viz||x.e).length,ng:q('g').length,g:Math.max(0,...q('g')),v:Math.max(0,...q('v')),fonte:o.fonte,horas:M._tr(gH(d)),dias:M._tr(o),lvH:a?.lv,lvD:b?.lv,janH:a?.traumaJan,janD:b?.traumaJan,favD:b?.fav,ngh:h.filter(x=>x.g!=null).length,fav:a?.fav,fase:a?.fase,tmax:o.tmax,tmin:o.tmin,harg:M.et0(o,est.lat)}}
fs.writeFileSync(saida,JSON.stringify({out,limiares:[M._P.fogo.vento,M._P.fogo.ventoObs],e0p:D.S.config.get('previsao')?.e0p,prev:D.S.config.get('previsao')?.d?.et0?.length}));console.log('app: dias',Object.keys(out).length,'limiares',M._P.fogo.vento,M._P.fogo.ventoObs);process.exit(0);
