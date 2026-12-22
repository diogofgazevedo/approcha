// Resultado dos modelos por estação com os dados de uma pasta, para comparar antes/depois: node testes/ensaios/modelos_estacao.cjs PASTA
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');const RAIZ=path.resolve(__dirname,'../..'),DB=path.resolve(process.argv[2]),db={};
for(const f of fs.readdirSync(DB).filter(f=>f.endsWith('.jsonl')))db[f.slice(0,-6)]=fs.readFileSync(path.join(DB,f),'utf8').split('\n').filter(Boolean).map(l=>{const o=JSON.parse(l);return{...o.data,id:o.id||o.data.id}});
(async()=>{const b=await chromium.launch(),p=await b.newPage();try{
 await p.addInitScript(D=>{const d=JSON.parse(D);window.claude={use:async n=>n==='db'?{collection:c=>({onSnapshot:cb=>{setTimeout(()=>cb({docs:(d[c]||[]).map(o=>({id:o.id,data:()=>o})),metadata:{fromCache:false}}),50);return()=>{}},doc:()=>({set:async()=>{},delete:async()=>{}})})}:null}},JSON.stringify(db));
 await p.route(/^https?:/,r=>{const u=new URL(r.request().url()),f=path.join(RAIZ,decodeURIComponent(u.pathname));return u.hostname==='approcha.local'&&fs.existsSync(f)?r.fulfill({path:f,contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(f)]||'application/octet-stream'}):r.fulfill({status:200,body:'',contentType:'text/plain'})});
 await p.goto('http://approcha.local/index.html#painel');await p.waitForFunction(()=>window.treatAlerts);await p.waitForTimeout(1500);
 console.log(JSON.stringify(await p.evaluate(async()=>{const {S,days,lastDay,stationOf,cfg}=await import('./js/dados.js'),{models,et0}=await import('./js/modelos.js'),{frioHistorico}=await import('./js/balancos.js'),o={escolhida:stationOf()?.id};
  for(const id of['ILAMAS7','ILAMAS22']){const e=S.estacoes.get(id),M=models(e),l=lastDay(id),D=days(id,'2026-12-19',l),h=D.flatMap(d=>d.h||[]).filter(Boolean),a=k=>[...(M[k]||[])].slice(-4).map(x=>typeof x==='number'?+x.toFixed(2):x&&{d:x.d,i:x.i&&+x.i.toFixed?.(2),W:x.W,n:x.n});
   const F=days(id,'2026-11-01',l).flatMap(d=>d.h||[]).filter(x=>x?.t!=null);
   o[id]={ultimo:l,dias:D.length,horas:h.length,frioDesde1Nov:F.filter(x=>x.t<7.2).length,horasDesde1Nov:F.length,chuva:+D.reduce((s,d)=>s+(d.chuva||0),0).toFixed(1),molhadas:D.reduce((s,d)=>s+(d.molh||0),0),et0:+D.reduce((s,d)=>s+(et0(d,e.lat)||0),0).toFixed(2),stemphylium:a('stem'),stemAc:a('stemAc'),fogo:a('dh'),pedrado:a('ped')}}
  return o})));
}finally{await b.close()}})().catch(e=>{console.error(String(e).slice(0,400));process.exit(1)});
