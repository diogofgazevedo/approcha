// Compara o que o leitor preencheu (JSON de avaliar-fotos.cjs) com testes/referencias-fotos.json. Só avalia.
// Uso: node testes/avaliar-metricas.cjs <depois.json> [<antes.json>]
const fs=require('fs'),path=require('path');
const REF=JSON.parse(fs.readFileSync(path.join(__dirname,'referencias-fotos.json'),'utf8'));
const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const num=v=>{const x=parseFloat(String(v).replace(',','.').replace(/[^\d.\-]/g,''));return Number.isFinite(x)?x:null};
const perto=(a,b)=>Math.abs(a-b)<=Math.max(.005,Math.abs(b)*.01);
function avalia(res){
 const T={certos:0,errados:0,omitidos:0,erradosCertos:0,certosOk:0,refs:0,nomesCertos:0,nomesErrados:0,nomesRef:0,candFiaveis:0,ausentesPreenchidos:0,ms:0,n:res.length},por=[];
 for(const r of res){const k=r.foto.slice(0,2),ref=REF[k]||{},linha={foto:k,certos:[],errados:[],omitidos:[],nome:'—',sugeridos:[]};T.ms+=r.ms;
  const c=r.campos||{};
  const nomeLido=(c.nome&&c.nome.v)||'';
  if(ref.nome){T.nomesRef++;const a=fold(nomeLido),b=fold(ref.nome),p=b.split(' ')[0];
   if(a&&(a.includes(b)||b.includes(a)||a.includes(p)))(T.nomesCertos++,linha.nome='✓ '+nomeLido);else if(a)(T.nomesErrados++,linha.nome='✗ '+nomeLido);else linha.nome='— (em falta)'}
  else if(nomeLido)linha.nome='? '+nomeLido;
  for(const [f,v] of Object.entries(ref)){if(f==='nome'||f[0]==='_')continue;T.refs++;
   const x=c[f],val=x&&x.v!==''?num(x.v):null;
   if(val==null){T.omitidos++;linha.omitidos.push(f+(x&&x.deduzido?'(só fórmula)':''))}
   else if(perto(val,v)){T.certos++;linha.certos.push(f+' '+val+(x.e==='ok'?'':'?'));if(x.e==='ok')T.certosOk++}
   else{T.errados++;linha.errados.push(f+' '+val+'≠'+v+' ['+(x.e||'?')+']');if(x.e==='ok')T.erradosCertos++}}
  for(const f of ref._ausente||[]){const x=c[f];if(x&&x.v!==''){T.ausentesPreenchidos++;T.errados++;linha.errados.push(f+' '+x.v+' (devia estar ausente)');if(x.e==='ok')T.erradosCertos++}}
  const cand=(r.cand||[]).filter(t=>!/^Guardar|^Nenhum|^Produto não/.test(t));T.candFiaveis+=cand.length;linha.sugeridos=cand.map(t=>t.slice(0,40));
  por.push(linha)}
 return {T,por};
}
const pct=(a,b)=>b?Math.round(100*a/b)+' %':'—';
function resumo(T){return {precisao:pct(T.certos,T.certos+T.errados),cobertura:pct(T.certos,T.refs),'certos/refs':T.certos+'/'+T.refs,errados:T.errados,'errados aceites como ok':T.erradosCertos,omitidos:T.omitidos,'nomes certos':T.nomesCertos+'/'+T.nomesRef,'nomes errados':T.nomesErrados,'candidatos apresentados (todos incorretos)':T.candFiaveis,'tempo médio (s)':(T.ms/T.n/1000).toFixed(1)}}
const dep=avalia(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))),ant=process.argv[3]?avalia(JSON.parse(fs.readFileSync(process.argv[3],'utf8'))):null;
console.log('| Foto | Nome lido | Certos | Errados | Omitidos | Candidatos |\n|---|---|---|---|---|---|');
for(const l of dep.por)console.log(`| ${l.foto} | ${l.nome} | ${l.certos.join(', ')||'—'} | ${l.errados.join('; ')||'—'} | ${l.omitidos.join(', ')||'—'} | ${l.sugeridos.join('; ')||'—'} |`);
const a=ant&&resumo(ant.T),d=resumo(dep.T);
console.log('\n| Medida | '+(ant?'Antes | ':'')+'Depois |\n|---|'+(ant?'---|':'')+'---|');
for(const k of Object.keys(d))console.log(`| ${k} | ${ant?a[k]+' | ':''}${d[k]} |`);
