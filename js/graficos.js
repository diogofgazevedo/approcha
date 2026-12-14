import {$,addD,ds,pad,pd,sum,year} from './util.js';
import {S,all,days,flt,lastDay,stationOf} from './dados.js';
import {P,interp,models} from './modelos.js';
import {aReal} from './parcelas.js';
import {CH,chuvaDados,chuvaAbrir,CHILL,CP,PV,chillSeason,compData,frEst,frMod,frioData,metDays,metEst,necOf,seasonStart} from './meteo.js';
import {PN,last24,riscos} from './painel.js';
import {charts,css} from './main.js';
function drawPainel(){if(!window.Chart)return;const g=css('--line'),mu=css('--mute');
 const est=stationOf(),M=models(est),RK=riscos(M);
 const sm=(el,R,thr,lab)=>{if(!el)return;const pts=[...R.hist.map(x=>({...x,f:0})),...R.prev.filter(x=>!R.hist.some(h=>h.d===x.d)).map(x=>({...x,f:1}))];
  charts.push(new Chart(el,{type:'bar',data:{labels:pts.map(x=>pd(x.d).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'})),datasets:[{label:lab,data:pts.map(x=>x.v),backgroundColor:pts.map(x=>{const c_=['#3c8d4f','#d79a14','#d6452b'][R.lv(x.v)];return x.f?c_+'66':c_}),borderRadius:3},
   {type:'line',label:'Alerta',data:pts.map(()=>thr),borderColor:'#d79a14',borderDash:[4,4],pointRadius:0,borderWidth:1.5}]},
   options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{title:i=>(pts[i[0].dataIndex].f?'Previsão · ':'')+i[0].label}}},scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:7,font:{size:10}},grid:{display:false}},y:{ticks:{color:mu,font:{size:10},maxTicksLimit:4},grid:{color:g},beginAtZero:true}}}}))};
 sm($('#ch_stem'),RK.stem,P.stemph.alerta,'Índice');sm($('#ch_fogo'),RK.fogo,P.fogo.lim[1],'Graus-hora');
 const se=S.estacoes.get(PN.est)||est,el=$('#chEst');if(!se||!el)return;
 const base={responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}}},scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:12},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g}},y2:{position:'right',ticks:{color:mu},grid:{display:false},beginAtZero:true}}};
 if(PN.per==='24h'){const H=last24(se.id);
  charts.push(new Chart(el,{data:{labels:H.map(x=>pad(x.h)+'h'),datasets:[{type:'line',label:'Temperatura °C',data:H.map(x=>x.t),borderColor:'#d6452b',pointRadius:0,tension:.3,borderWidth:2.5},{type:'line',label:'HR %',data:H.map(x=>x.hr),borderColor:'#2f7a45',pointRadius:0,tension:.3,borderWidth:1.5,yAxisID:'y3'},{type:'bar',label:'Chuva mm',data:H.map(x=>x.p||0),backgroundColor:'rgba(37,99,168,.55)',yAxisID:'y2'}]},
   options:{...base,scales:{...base.scales,y3:{display:false,min:0,max:100}}}}))}
 else{const n=PN.per==='7d'?7:30,l=lastDay(se.id);if(!l)return;const d=days(se.id,addD(l,-(n-1)),l);
  charts.push(new Chart(el,{data:{labels:d.map(x=>pd(x.data).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'})),datasets:[{type:'line',label:'T máx °C',data:d.map(x=>x.tmax),borderColor:'#d6452b',pointRadius:n>7?0:3,tension:.3,borderWidth:2.5},{type:'line',label:'T mín °C',data:d.map(x=>x.tmin),borderColor:'#2563a8',pointRadius:n>7?0:3,tension:.3,borderWidth:2.5},{type:'bar',label:'Chuva mm',data:d.map(x=>x.chuva),backgroundColor:'rgba(37,99,168,.45)',yAxisID:'y2'}]},options:base}))}
}
function drawMeteo(){
 const est=S.estacoes.get(metEst);if(!est||!window.Chart)return;const last=lastDay(est.id);if(!last)return;
 const d=days(est.id,addD(last,-(metDays-1)),last),lab=d.map(x=>pd(x.data).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'}));
 const g=css('--line'),mu=css('--mute');
 const base={responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}}},scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g}},y2:{position:'right',ticks:{color:mu},grid:{display:false}}}};
 const t=$('#chT');if(t)charts.push(new Chart(t,{data:{labels:lab,datasets:[{type:'line',label:'T máx °C',data:d.map(x=>x.tmax),borderColor:'#d6452b',pointRadius:0,tension:.3},{type:'line',label:'T méd °C',data:d.map(x=>x.tmed),borderColor:css('--pear'),pointRadius:0,tension:.3,borderWidth:3},{type:'line',label:'T mín °C',data:d.map(x=>x.tmin),borderColor:'#2563a8',pointRadius:0,tension:.3},{type:'bar',label:'Chuva mm',data:d.map(x=>x.chuva),backgroundColor:'rgba(37,99,168,.45)',yAxisID:'y2'}]},options:base}));
 const h=$('#chH');if(h)charts.push(new Chart(h,{data:{labels:lab,datasets:[{type:'line',label:'HR média %',data:d.map(x=>x.hr),borderColor:'#2f7a45',pointRadius:0,tension:.3},{type:'bar',label:'Humectação h',data:d.map(x=>x.molh),backgroundColor:'rgba(201,211,74,.6)',yAxisID:'y2'}]},options:base}));
}
function drawChuva(onOpen){
 const el=$('#chChuva'),est=S.estacoes.get(metEst);if(!el||!est||!window.Chart)return;const last=lastDay(est.id);if(!last)return;
 const D=chuvaDados(est.id,last),g=css('--line'),mu=css('--mute');
 const ds=[{label:D.leg?D.leg[0]:'Chuva mm',data:D.A,backgroundColor:'rgba(37,99,168,.8)',hoverBackgroundColor:'#2563a8',borderRadius:4,borderSkipped:'bottom',maxBarThickness:34}];
 if(D.B)ds.push({label:D.leg[1],data:D.B,backgroundColor:'rgba(128,128,128,.35)',hoverBackgroundColor:'rgba(128,128,128,.55)',borderRadius:4,borderSkipped:'bottom',maxBarThickness:34});
 charts.push(new Chart(el,{type:'bar',data:{labels:D.lab,datasets:ds},options:{responsive:true,maintainAspectRatio:false,locale:'pt-PT',
  interaction:{mode:'index',intersect:false},
  plugins:{legend:{display:!!D.B,labels:{color:mu,boxWidth:12}},tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${c.raw==null?'sem dados':String(c.raw).replace('.',',')+' mm'}`}}},
  scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true},grid:{display:false}},y:{beginAtZero:true,suggestedMax:CH.v==='dia'?2:CH.v==='mes'?10:50,ticks:{color:mu},grid:{color:g},title:{display:true,text:D.un,color:mu}}},
  onClick:(e,els,ch)=>{const p=ch.getElementsAtEventForMode(e,'index',{intersect:false},false);if(p.length&&D.keys){chuvaAbrir(p[0].index);onOpen&&setTimeout(onOpen,0)}},
  onHover:(e,els)=>{e.native&&(e.native.target.style.cursor=D.keys&&els.length?'pointer':'default')}}}));
}
function drawModelos(){
 const est=stationOf(),M=models(est);if(!M.ok||!window.Chart)return;
 const lab=M.d30.map(x=>pd(x.data).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'})),g=css('--line'),mu=css('--mute');
 const sc={x:{ticks:{color:mu,maxRotation:0,autoSkip:true},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g},beginAtZero:true}};
 const o={responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}}},scales:sc};
 const pc=['#2f7a45','#d79a14','#e07a2b','#c63a22'];
 const a=$('#chPed');if(a)charts.push(new Chart(a,{data:{labels:lab,datasets:[{type:'bar',label:'Horas húmidas',data:M.ped.map(x=>x.W),backgroundColor:M.ped.map(x=>pc[x.n])},{type:'line',label:'Horas p/ infeção leve',data:M.ped.map(x=>x.need??(x.T!=null&&x.T>=P.ped.tmin?interp(P.pirina,x.T):null)),borderColor:mu,borderDash:[5,4],pointRadius:0,spanGaps:true}]},options:o}));
 const b=$('#chSte');if(b)charts.push(new Chart(b,{data:{labels:lab,datasets:[{type:'bar',label:'Índice diário',data:M.stem.map(x=>+x.i.toFixed(2)),backgroundColor:'rgba(201,211,74,.7)'},{type:'line',label:`Soma ${P.stemph.acum} dias`,data:M.stemAc.map(x=>+x.toFixed(2)),borderColor:'#c63a22',pointRadius:0,tension:.3}]},options:o}));
 const c=$('#chFog');if(c)charts.push(new Chart(c,{data:{labels:lab,datasets:[{type:'bar',label:'EIP (Maryblyt)',data:M.mb.map(z=>z?Math.round(z.eip):null),backgroundColor:M.mb.map(z=>['#2f7a45','#d79a14','#c63a22'][z?.lv||0])},{type:'line',label:'EIP 100 = inóculo suficiente',data:M.mb.map(()=>100),borderColor:mu,borderDash:[5,4],pointRadius:0}]},options:o}));
}
function drawHero(){
 const est=stationOf(),M=models(est),el=$('#chHero');if(!M.ok||!el||!window.Chart)return;
 const d=M.d30.slice(-14),lab=d.map(x=>pd(x.data).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'})),g=css('--line'),mu=css('--mute');
 charts.push(new Chart(el,{data:{labels:lab,datasets:[{type:'line',label:'T máx °C',data:d.map(x=>x.tmax),borderColor:'#d6452b',pointRadius:0,tension:.3,borderWidth:2.5},{type:'line',label:'T mín °C',data:d.map(x=>x.tmin),borderColor:'#2563a8',pointRadius:0,tension:.3,borderWidth:2.5},{type:'bar',label:'Chuva mm',data:d.map(x=>x.chuva),backgroundColor:'rgba(184,196,48,.7)',yAxisID:'y2',borderRadius:4}]},
  options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}}},scales:{x:{ticks:{color:mu,maxRotation:0},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g}},y2:{position:'right',ticks:{color:mu},grid:{display:false},beginAtZero:true,suggestedMax:10}}}}));
}
function drawFrioAll(){
 const el=$('#chFrioAll');if(!el||!window.Chart)return;const F=frioData(frEst);if(!F)return;
 const g=css('--line'),mu=css('--mute'),pal=['#1f4a30','#b8c430','#2563a8','#c63a22','#d79a14'];
 const labels=F.cs.rows.map(r=>pd(r.d).toLocaleDateString('pt-PT',{day:'2-digit',month:'short'}));
 charts.push(new Chart(el,{data:{labels,datasets:[...CHILL.map((m,i)=>({type:'line',label:m.t,data:F.cs.rows.map(r=>+(Math.min(100,r[m.k]/necOf(m.k)*100)).toFixed(1)),borderColor:pal[i],borderWidth:m.k==='dyn'?3:2,pointRadius:0,tension:.2})),{type:'line',label:'Objetivo',data:labels.map(()=>100),borderColor:mu,borderDash:[6,4],pointRadius:0}]},
  options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}},tooltip:{callbacks:{label:c=>c.dataset.label+': '+c.formattedValue+' %'}}},scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:8},grid:{display:false}},y:{min:0,max:105,ticks:{color:mu,callback:v=>v+' %'},grid:{color:g}}}}}));
}
function drawFrio(){
 const el=$('#chFrio');if(!el||!window.Chart)return;const est=S.estacoes.get(frEst);if(!est)return;
 const last=lastDay(est.id),ly=+last.slice(0,4),cy=last>=seasonStart(ly)?ly:ly-1;
 const seasons=[];for(let y=cy;y>=cy-7;y--){const s_=chillSeason(est.id,y);if(s_&&(y===cy||s_.ok))seasons.push(s_)}
 const n=Math.max(...seasons.map(s_=>s_.rows.length)),labels=[];let d=seasonStart(2001);for(let i=0;i<n;i++){labels.push(pd(d).toLocaleDateString('pt-PT',{day:'2-digit',month:'short'}));d=addD(d,1)}
 const g=css('--line'),mu=css('--mute'),nec=necOf(frMod);
 const ds=seasons.map((s_,i)=>({type:'line',label:s_.label,data:s_.rows.map(r=>+r[frMod].toFixed(1)),borderColor:i===0?'#c63a22':`rgba(${i%2?'47,122,69':'37,99,168'},${Math.max(.25,.8-i*.1)})`,borderWidth:i===0?3:1.5,pointRadius:0,tension:.2}));
 if(nec)ds.push({type:'line',label:'Necessidade',data:labels.map(()=>nec),borderColor:mu,borderDash:[6,4],pointRadius:0});
 charts.push(new Chart(el,{data:{labels,datasets:ds},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}}},scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:8},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g},beginAtZero:true}}}}));
}
function drawPrev(){
 const p=PV();if(!p||!window.Chart)return;const g=css('--line'),mu=css('--mute');
 const lab=p.h.time.slice();const fmt=t=>{const h=t.slice(11,13);return h==='00'?pd(t).toLocaleDateString('pt-PT',{weekday:'short',day:'2-digit'}):h+'h'};
 const tt={callbacks:{title:it=>pd(p.h.time[it[0].dataIndex]).toLocaleDateString('pt-PT',{weekday:'short',day:'2-digit'})+' '+p.h.time[it[0].dataIndex].slice(11,16)}};
 const X={ticks:{color:mu,maxRotation:0,autoSkip:false,callback:(v,i)=>{const h=lab[i].slice(11,13);return h==='00'||h==='12'?fmt(lab[i]):null}},grid:{color:c=>String(p.h.time[c.index]||'').endsWith('00:00')?g:'transparent'}};
 const a=$('#chPv1');if(a)charts.push(new Chart(a,{data:{labels:lab,datasets:[{type:'line',label:'Temperatura °C',data:p.h.t,borderColor:'#d6452b',pointRadius:0,tension:.3,borderWidth:2.5},{type:'bar',label:'Chuva mm/h',data:p.h.p,backgroundColor:'rgba(37,99,168,.55)',yAxisID:'y2'},{type:'line',label:'Prob. chuva %',data:p.h.pp,borderColor:'rgba(37,99,168,.5)',borderDash:[4,3],pointRadius:0,yAxisID:'y3'}]},
  options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}},tooltip:tt},scales:{x:X,y:{ticks:{color:mu},grid:{color:g}},y2:{position:'right',ticks:{color:mu},grid:{display:false},beginAtZero:true,suggestedMax:3},y3:{display:false,min:0,max:100}}}}));
 const b=$('#chPv2');if(b)charts.push(new Chart(b,{data:{labels:lab,datasets:[{type:'line',label:'Humidade %',data:p.h.hr,borderColor:'#2f7a45',pointRadius:0,tension:.3},{type:'line',label:'Prob. folha molhada %',data:p.h.lw,borderColor:'#b8c430',backgroundColor:'rgba(184,196,48,.25)',fill:true,pointRadius:0,tension:.3}]},
  options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}},tooltip:tt},scales:{x:X,y:{min:0,max:100,ticks:{color:mu},grid:{color:g}}}}}));
}
function drawComp(){
 const el=$('#chComp');if(!el||!window.Chart)return;const C=compData();if(!C||!C.list.length)return;
 const sel=CP.anos||C.list.slice(0,6).map(x=>x.Y);const g=css('--line'),mu=css('--mute');
 const pal=['#c63a22','#1f4a30','#2563a8','#b8c430','#d79a14','#7a5aa6','#3a9d9b','#8a5a3c'];
 const labels=[];let d=C.ag?'2001-10-01':'2001-01-01';for(let i=0;i<366;i++){labels.push(pd(d).toLocaleDateString('pt-PT',{day:'2-digit',month:'short'}));d=addD(d,1)}
 const series=C.list.filter(x=>sel.includes(x.Y)).map((x,j)=>{const arr=Array(366).fill(null);
  if(C.V.agg==='sum'){let acc=0;const by=new Map(x.days.map(o=>[o.i,o.v]));const lastI=Math.max(...x.days.map(o=>o.i)),firstI=Math.min(...x.days.map(o=>o.i));for(let i=firstI;i<=lastI;i++){acc+=by.get(i)||0;arr[i]=+acc.toFixed(1)}}
  else{const by=new Map(x.days.map(o=>[o.i,o.v]));for(let i=0;i<366;i++){const w=[];for(let k=i-3;k<=i+3;k++)if(by.has(k))w.push(by.get(k));if(by.has(i)&&w.length)arr[i]=+(sum(w)/w.length).toFixed(1)}}
  return{type:'line',label:x.label,data:arr,borderColor:pal[j%pal.length],borderWidth:j===0?3:1.6,pointRadius:0,tension:.2,spanGaps:false}});
 charts.push(new Chart(el,{data:{labels,datasets:series},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}},tooltip:{callbacks:{label:c=>c.dataset.label+': '+c.formattedValue+' '+C.V.u}}},scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:12},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g},beginAtZero:C.V.agg==='sum'}}}}));
}
function drawMod(m){
 if(!window.Chart)return;const g=css('--line'),mu=css('--mute');
 const o={responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:mu,boxWidth:12}}},scales:{x:{ticks:{color:mu},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g},beginAtZero:true}}};
 const pal=['#1f4a30','#b8c430','#2563a8','#d6452b','#7a5aa6','#d79a14','#3a9d9b'];
 if(m.id==='producoes'&&$('#chProd')){
  const ps=all('parcelas'),anos=[...new Set(all('producoes').map(x=>year(x.data)))].sort();
  charts.push(new Chart($('#chProd'),{type:'bar',data:{labels:anos,datasets:ps.map((p,i)=>({label:p.nome,backgroundColor:pal[i%7],data:anos.map(a=>aReal(p)?sum(all('producoes').filter(x=>x.parcela===p.id&&year(x.data)===a).map(x=>x.kg))/1000/aReal(p):0)}))},options:o}));
 }
 if(m.id==='adubacoes'&&$('#chAdu')){
  const ps=all('parcelas'),r=all('adubacoes').filter(x=>!flt.ano||year(x.data)===flt.ano);
  charts.push(new Chart($('#chAdu'),{type:'bar',data:{labels:ps.map(p=>p.nome),datasets:[['n','N'],['p','P₂O₅'],['k','K₂O'],['ca','CaO']].map(([k,l],i)=>({label:l,backgroundColor:pal[i],data:ps.map(p=>sum(r.filter(x=>x.parcela===p.id).map(x=>x[k])))}))},options:o}));
 }
}
export {drawPainel,drawMeteo,drawChuva,drawModelos,drawHero,drawFrioAll,drawFrio,drawPrev,drawComp,drawMod};
