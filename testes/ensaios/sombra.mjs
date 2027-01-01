// Ensaio do modo sombra (docs/FASE2.md): compara o Worker approcha-tempo com a tarefa horária do GitHub. Só leitura.
//   node testes/ensaios/sombra.mjs iguais FICHEIRO AGORA_PY   mesmas respostas reais da Ecowitt → mesmo resultado em JS e Python
//   node testes/ensaios/sombra.mjs comparar RELATORIO REGISTOS   relatório do Worker × linhas {criada,inicio,fim,ev,res,agora} do GitHub
import fs from'node:fs';import assert from'node:assert/strict';import{pathToFileURL}from'node:url';
import{recolher,lisboa}from'../../worker-tempo/tempo.mjs';
const Q=9e5,MIN=6e4,ESTS=['ILAMAS22','ILAMAS7'];
const ord=l=>[...l].sort((a,b)=>a-b),pct=(l,p)=>l.length?ord(l)[Math.min(l.length-1,Math.floor(p*l.length))]:null;
const res=(l,u=MIN)=>l.length?`mediana ${(pct(l,.5)/u).toFixed(1)}, 90 % até ${(pct(l,.9)/u).toFixed(1)}, máximo ${(Math.max(...l)/u).toFixed(1)}`:'sem dados';
const inter=l=>ord(l).slice(1).map((x,i)=>x-ord(l)[i]);
const CAMPOS=['t','hr','orv','sens','chuvaDia','chuva1h','chuvaTaxa','v','raj','dir','pres','rad','uvi'];

export function comparar(rel,runs,agora=Date.now()){
 const L=[],diz=x=>L.push(x),P=rel.passagens.filter(p=>p.reg&&!p.reg.faltam.some(f=>f.startsWith('EC_')));
 if(!P.length)return{texto:'Ainda não há passagens com os segredos configurados.',horas:0};
 const ini=P[0].previsto,fim=Math.min(agora,rel.passagens.at(-1).previsto+Q),depois=rel.passagens.filter(p=>p.previsto>=ini),horas=(fim-ini)/36e5;
 const esperadas=Math.ceil((fim-ini)/Q),tem=new Set(depois.map(p=>p.previsto));
 const faltas=[];for(let i=0;i<esperadas;i++)if(!tem.has(ini+i*Q))faltas.push(ini+i*Q);
 const G=runs.filter(r=>Date.parse(r.criada)>=ini-Q&&Date.parse(r.criada)<=fim),ag=G.filter(r=>r.ev==='schedule');
 const hm=t=>{const l=lisboa(t);return l.dia.slice(5)+' '+l.hm};
 diz(`Período: ${hm(ini)} a ${hm(fim)} (${horas.toFixed(1)} h)`);
 const ult=P.at(-1).reg,ge=ult.github;
 diz('\n== Última passagem: '+hm(P.at(-1).inicio)+(ult.faltam.length?`; faltam ${ult.faltam.join(', ')}`:'; segredos todos presentes'));
 for(const e of ESTS)diz(`  ${e}: ${JSON.stringify(ult.agora[e]??null)}`);
 diz(`  GitHub: ${ge.erro||(ge.ultima?`última execução criada ${ge.ultima.criada}, ${ge.ultima.res}`:'sem execuções')}; alarme: ${ge.prob||'nenhum'}; ntfy: ${ult.erroNtfy||'nada por entregar'}; em fila ${rel.estado?.fila?.length??0}`);
 diz('\n== Horários e atrasos (minutos)');
 diz(`Worker: ${tem.size} de ${esperadas} passagens; em falta ${faltas.length}${faltas.length?' ('+faltas.slice(0,8).map(hm).join(', ')+')':''}; interrompidas ${depois.filter(p=>!p.fim).length}; repetidas ${depois.filter(p=>p.vezes>1).length}`);
 diz(`  atraso do arranque: ${res(depois.map(p=>p.inicio-p.previsto))}; duração: ${res(depois.filter(p=>p.fim).map(p=>p.fim-p.inicio),1e3)} s`);
 diz(`  intervalo entre leituras: ${res(inter(P.map(p=>p.inicio)))}`);
 diz(`GitHub: ${ag.length} execuções agendadas de ${esperadas} previstas, mais ${G.length-ag.length} à mão; falhadas ${G.filter(r=>r.res!=='success').length}`);
 diz(`  intervalo entre leituras: ${res(inter(G.filter(r=>r.res==='success').map(r=>Date.parse(r.fim))))}`);
 // em sombra o registo nem traz estes campos: qualquer valor aqui é uma escrita ou um lançamento que não devia existir
 const grav=P.filter(p=>p.reg.gravacao||p.reg.erroBase).length,lanc=P.filter(p=>p.reg.lancou||p.reg.erroRelogio).length;
 diz(`\n== Modo: ${P.some(p=>'gravacao'in p.reg||'lancou'in p.reg)?'DEFINITIVO em alguma passagem':'sombra em todas as passagens'}; escritas no Supabase ${grav}; tarefas do GitHub lançadas pelo Worker ${lanc}; execuções do hora.yml que não vieram do agendamento ${G.length-ag.length}`);
 diz('\n== Falhas');
 const err={};for(const p of P)for(const e of p.reg.agora.erros||[])err[e]=(err[e]||0)+1;const eg={};for(const r of G)for(const e of r.agora?.erros||[])eg[e]=(eg[e]||0)+1;
 diz('Worker: '+(Object.entries(err).map(([k,n])=>`${n}× ${k}`).join('; ')||'nenhuma'));diz('GitHub: '+(Object.entries(eg).map(([k,n])=>`${n}× ${k}`).join('; ')||'nenhuma'));
 diz(`Vigia do GitHub: ${P.filter(p=>p.reg.github.erro).length} consultas falhadas; avisos entregues ${P.filter(p=>p.reg.avisos&&!p.reg.erroNtfy).length}; envios falhados ${P.filter(p=>p.reg.erroNtfy).length}`);
 diz('\n== Cada estação (respostas com leitura de há menos de 30 min)');
 const viva=(o,t)=>!!o?.ts&&o.t!==null&&t-o.ts*1e3<18e5,OK=G.filter(r=>r.agora);
 for(const e of ESTS){
  const calada=[];let ini0=null;for(const p of P){if(!viva(p.reg.agora[e],p.inicio))ini0??=p.inicio;else if(ini0!==null){calada.push(hm(ini0)+' a '+hm(p.inicio));ini0=null}}if(ini0!==null)calada.push('desde '+hm(ini0));
  diz(`${e}: Worker ${P.filter(p=>viva(p.reg.agora[e],p.inicio)).length}/${P.length}; GitHub ${OK.filter(r=>viva(r.agora[e],Date.parse(r.fim))).length}/${OK.length}; calada no Worker: ${calada.join(', ')||'nunca'}`)}
 diz('\n== Valores (leituras das duas soluções com a hora da estação a menos de 8 min)');
 for(const e of ESTS){
  const W=P.map(p=>p.reg.agora[e]).filter(o=>o?.ts&&o.t!==null),D={},I={},iguais=[];let n=0,difs=0;
  for(const r of G){const g=r.agora?.[e];if(!g?.ts||g.t===null)continue;let m=null;for(const w of W)if(!m||Math.abs(w.ts-g.ts)<Math.abs(m.ts-g.ts))m=w;if(!m||Math.abs(m.ts-g.ts)>480)continue;n++;
   const linha=[...CAMPOS.map(c=>[c,m[c],g[c]]),['folha',m.folha?.valor??null,g.folha?.valor??null]];
   if(m.ts===g.ts){iguais.push(1);for(const[c,a,b]of linha){if(a==null&&b==null)continue;const o=I[c]=I[c]||{n:0,dif:0,so:0};o.n++;if((a==null)!==(b==null))o.so++;if((a??null)!==(b??null)){o.dif++;difs++}}}
   for(const[c,a,b]of linha){D[c]=D[c]||{d:[],so:0};if((a==null)!==(b==null))D[c].so++;else if(a!=null){let d=Math.abs(a-b);if(c==='dir')d=Math.min(d,360-d);D[c].d.push(d)}}}
  diz(`${e}: ${W.length} de ${P.length} leituras no Worker; ${n} pares, ${iguais.length} com a mesma hora da estação (${difs} valores diferentes nesses)`);
  if(iguais.length)diz('  com a mesma hora, por sensor (comparações/diferentes): '+Object.entries(I).map(([c,o])=>`${c} ${o.n}/${o.dif}${o.so?` (só num lado ${o.so})`:''}`).join(', '));
  for(const[c,{d,so}]of Object.entries(D))if(d.length||so)diz(`  ${c}: diferença ${d.length?`mediana ${pct(d,.5).toFixed(1)}, máxima ${Math.max(...d).toFixed(1)}`:'—'}${so?`; só num dos lados ${so}×`:''}`);
 }
 diz('\n== Sensores recolhidos pelo Worker');
 for(const e of ESTS){const N={};for(const p of P)for(const[k,ts]of Object.entries(p.reg.sens?.[e]||{})){const o=N[k]=N[k]||{n:0,vel:0};o.n++;if(ts)o.vel=Math.max(o.vel,p.inicio-ts*1e3)}
  const nomes=Object.keys(N).sort();diz(`${e}: ${nomes.length?nomes.length+' sensores':'não responde'}`);
  for(const k of nomes)diz(`  ${k}: ${N[k].n}/${P.length}; leitura mais velha ${(N[k].vel/MIN).toFixed(0)} min`);
  const F=P.map(p=>p.reg.agora[e]?.folha).filter(f=>f?.valor!=null);if(nomes.length)diz(`  → humectação foliar: ${F.length}/${P.length} leituras${F.length?`, canal ${[...new Set(F.map(f=>f.canal))]}, de ${Math.min(...F.map(f=>f.valor))} a ${Math.max(...F.map(f=>f.valor))} %`:''}`)}
 const ped=P.map(p=>p.reg.pedidos);
 diz('\n== Consumo por dia (plano gratuito da Cloudflare)');
 diz(`Pedidos externos por passagem: máximo ${Math.max(...ped)} de 50; execuções: 96 por dia de 100 000; diário: 288 pedidos de 100 000 e cerca de 700 linhas escritas de 100 000; 1 agendamento de 5`);
 diz('Tempo de CPU: ver em Cloudflare › approcha-tempo › Metrics (limite de 10 ms por passagem)');
 return{texto:L.join('\n'),horas,faltas:faltas.length};
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const[modo,a,b]=process.argv.slice(2),le=f=>JSON.parse(fs.readFileSync(f,'utf8'));
 if(modo==='iguais'){
  const D=le(a),busca=async u=>{const q=new URL(u);return Response.json(D.respostas[q.pathname.split('/').pop()+'|'+q.searchParams.get('mac')])};let js;const cpu=[];
  for(let i=0;i<40;i++){const c=process.cpuUsage();js=await recolher({EC_APP:'x',EC_KEY:'x'},D.agora*1e3,busca);const x=process.cpuUsage(c);cpu.push((x.user+x.system)/1e3)}
  const lim=o=>{const{erros,...r}=o;return r};assert.deepEqual(lim(JSON.parse(JSON.stringify(js.agora))),lim(le(b)));
  console.log(`IGUAIS: JS e Python dão o mesmo com as respostas reais; estações com temperatura: ${ESTS.filter(e=>js.agora[e]?.t!=null)}; folha: ${JSON.stringify(js.agora.ILAMAS22?.folha)}`);
  console.log(`CPU aproximada por passagem: a primeira ${cpu[0].toFixed(1)} ms, depois ${pct(cpu,.5).toFixed(1)} ms`);
 }else{const rel=le(a),d=Date.parse(process.env.DESDE||'')||0;rel.passagens=rel.passagens.filter(p=>p.previsto>=d);console.log(comparar(rel,fs.readFileSync(b,'utf8').split('\n').filter(Boolean).map(x=>JSON.parse(x))).texto)}
}
