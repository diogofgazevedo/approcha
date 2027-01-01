import {$,MOD,addD,ds,pad,pd,sum,year} from './util.js';
import {S,all,days,flt,lastDay,stationOf} from './dados.js';
import {P,F4C,interp,models} from './modelos.js';
import {aReal} from './parcelas.js';
import {CH,chuvaDados,chuvaAbrir,CHILL,CP,PV,chillSeason,compData,diaDados,frEst,frMod,frioData,metDays,metEst,necOf,seasonStart} from './meteo.js';
import {serieProducoes,uniAdu,rowsOf} from './registos.js';
import {PN,last24,riscos} from './painel.js';
import {charts,css} from './main.js';

/* ---------- tema comum dos gráficos ---------- */
const VERM='#e8642f',AZUL='#2b88b8',VERDE='#4b8d16';
const nf=(v,d=1)=>v==null?'—':Number(v).toLocaleString('pt-PT',{maximumFractionDigits:d});
const cruz={id:'cruz',afterDatasetsDraw(c){const a=c.tooltip?.getActiveElements?.();if(!a?.length||!c.data.datasets.some(d=>(d.type||c.config.type)==='line'))return;
 const x=a[0].element.x,{top,bottom}=c.chartArea,g=c.ctx;g.save();g.beginPath();g.moveTo(x,top);g.lineTo(x,bottom);g.lineWidth=1;g.strokeStyle=css('--mute');g.globalAlpha=.45;g.setLineDash([3,3]);g.stroke();g.restore()}};
const TLM=()=>matchMedia('(max-width:600px)').matches;
// no telemóvel: menos marcas nos eixos, sem rodar, letras um pouco maiores e legenda mais compacta
const telemovel={id:'telemovel',beforeInit(c){if(!TLM())return;const o=c.options;
 for(const [k,sc] of Object.entries(o.scales||{})){if(!sc?.ticks)continue;const t=sc.ticks,horiz=k[0]==='x';
  if(horiz){t.maxRotation=0;t.minRotation=0;t.autoSkipPadding=14;if(t.autoSkip!==false)t.maxTicksLimit=Math.min(t.maxTicksLimit||99,5)}
  else t.maxTicksLimit=Math.min(t.maxTicksLimit||99,6);
  t.font={...(t.font||{}),size:12.5}}
 const lg=o.plugins?.legend;if(lg?.labels){lg.labels.padding=10;lg.labels.font={...(lg.labels.font||{}),size:12.5}}}};
let temaReg=false;
function tema(){const C=window.Chart;if(!C)return;const mu=css('--mute'),ink=css('--ink'),D=C.defaults;
 D.font.family='Inter,system-ui,sans-serif';D.font.size=12;D.color=mu;D.locale='pt-PT';D.animation.duration=window.__novaPag?900:300;D.animation.easing='easeOutQuart';D.borderColor=css('--line');
 Object.assign(D.plugins.legend.labels,{usePointStyle:true,pointStyle:'circle',boxWidth:8,boxHeight:8,padding:14,color:mu});
 Object.assign(D.plugins.tooltip,{backgroundColor:css('--card'),titleColor:ink,bodyColor:ink,footerColor:mu,borderColor:css('--line'),borderWidth:1,padding:10,cornerRadius:10,usePointStyle:true,boxPadding:4,caretSize:0,titleFont:{weight:'600'},footerFont:{weight:'400'}});
 D.plugins.tooltip.callbacks.labelColor=c=>{const k=c.dataset.borderColor,b=c.dataset.backgroundColor;const col=typeof k==='string'&&(c.dataset.type||c.chart.config.type)==='line'?k:(Array.isArray(b)?b[c.dataIndex]:typeof b==='string'?b:k);return{borderColor:col,backgroundColor:col,borderWidth:0,borderRadius:4}};
 if(!D.plugins.legend.labels._orig){const g0=C.Legend?.defaults?.labels?.generateLabels||D.plugins.legend.labels.generateLabels;D.plugins.legend.labels._orig=g0;
  D.plugins.legend.labels.generateLabels=ch=>D.plugins.legend.labels._orig(ch).map(it=>{const ds=ch.data.datasets[it.datasetIndex];if(ds&&(ds.type||ch.config.type)==='line'&&typeof ds.borderColor==='string')it.fillStyle=ds.borderColor;return it})}
 Object.assign(D.elements.line,{borderWidth:2,tension:.35});Object.assign(D.elements.point,{radius:0,hoverRadius:5,hoverBorderWidth:2,hitRadius:8});
 Object.assign(D.elements.bar,{borderRadius:4});D.datasets.bar.maxBarThickness=28;
 if(!temaReg){C.register(cruz,telemovel);temaReg=true}
}
// largura fixa do eixo y para alinhar um gráfico com a faixa de chuva por baixo
const eixoY=w=>({afterFit:s=>{s.width=w}});
function tiraChuva(el,lab,vals,extra,xTicks,titulo){if(!el)return;const g=css('--line'),mu=css('--mute');
 charts.push(new Chart(el,{type:'bar',data:{labels:lab,datasets:[{label:'Chuva',data:vals,backgroundColor:'rgba(43,136,184,.75)',hoverBackgroundColor:AZUL,borderRadius:3,maxBarThickness:18}]},
  options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{display:false},
   tooltip:{callbacks:{...(titulo?{title:titulo}:{}),label:c=>'Chuva: '+nf(c.raw)+' mm',afterLabel:c=>extra?extra(c.dataIndex):''}}},
   scales:{x:xTicks||{ticks:{display:false},grid:{display:false},border:{display:false}},y:{...eixoY(44),beginAtZero:true,suggestedMax:1,ticks:{color:mu,maxTicksLimit:3},grid:{color:g},title:{display:true,text:'mm',color:mu,font:{size:11}}}}}}));
}
function drawPainel(){tema();if(!window.Chart)return;const g=css('--line'),mu=css('--mute');
 const est=stationOf(),M=models(est),RK=riscos(M);
 const sm=(el,R,thr,lab)=>{if(!el)return;const pts=[...R.hist.map(x=>({...x,f:0})),...R.prev.filter(x=>!R.hist.some(h=>h.d===x.d)).map(x=>({...x,f:1}))];
  charts.push(new Chart(el,{type:'bar',data:{labels:pts.map(x=>pd(x.d).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'})),datasets:[{label:lab,data:pts.map(x=>x.v),backgroundColor:pts.map(x=>{const c_=['#6aa524','#f0b20a','#e8642f'][R.lv(x.v)];return x.f?c_+'66':c_}),borderRadius:3},
   {type:'line',label:'Alerta',data:pts.map(()=>thr),borderColor:'#f0b20a',borderDash:[4,4],pointRadius:0,borderWidth:1.5}]},
   options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{title:i=>(pts[i[0].dataIndex].f?'Previsão · ':'')+i[0].label}}},scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:7,font:{size:10}},grid:{display:false}},y:{ticks:{color:mu,font:{size:10},maxTicksLimit:4},grid:{color:g},beginAtZero:true}}}}))};
 sm($('#ch_stem'),RK.stem,RK.stem.a??P.stemph.alerta,'Índice');sm($('#ch_fogo'),RK.fogo,P.fogo.lim[1],'Graus-hora');
 const se=S.estacoes.get(PN.est)||est,el=$('#chEst');if(!se||!el)return;
 const X={ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:12},grid:{display:false}};
 const opt=(tt)=>({responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu}},tooltip:tt||{}},scales:{x:{...X,ticks:{...X.ticks,display:false}},y:{...eixoY(44),ticks:{color:mu,callback:v=>v+'°'},grid:{color:g}}}});
 const xR={ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:12},grid:{display:false}};
 if(PN.per==='24h'){const H=last24(se.id),lab=H.map(x=>pad(x.h)+'h');
  const ctx=el.getContext('2d'),gr=ctx.createLinearGradient(0,0,0,el.clientHeight||220);gr.addColorStop(0,'rgba(232,100,47,.22)');gr.addColorStop(1,'rgba(232,100,47,0)');
  charts.push(new Chart(el,{type:'line',data:{labels:lab,datasets:[{label:'Temperatura',data:H.map(x=>x.t),borderColor:VERM,backgroundColor:gr,fill:'start',borderWidth:2.5,pointHoverBackgroundColor:VERM}]},
   options:{...opt({callbacks:{label:c=>'Temperatura: '+nf(c.raw)+' °C',afterLabel:c=>{const x=H[c.dataIndex];return [x.hr!=null?'Humidade: '+nf(x.hr,0)+' %':null,x.p?'Chuva: '+nf(x.p)+' mm':null].filter(Boolean)}}}),plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>'Temperatura: '+nf(c.raw)+' °C',afterLabel:c=>{const x=H[c.dataIndex];return [x.hr!=null?'Humidade: '+nf(x.hr,0)+' %':null,x.p?'Chuva: '+nf(x.p)+' mm':null].filter(Boolean)}}}}}}));
  tiraChuva($('#chEstR'),lab,H.map(x=>x.p||0),i=>H[i].hr!=null?'Humidade: '+nf(H[i].hr,0)+' %':'',xR)}
 else{const n=PN.per==='7d'?7:30,l=lastDay(se.id);if(!l)return;const d=days(se.id,addD(l,-(n-1)),l),lab=d.map(x=>pd(x.data).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'}));
  charts.push(new Chart(el,{type:'line',data:{labels:lab,datasets:[
   {label:'Máxima',data:d.map(x=>x.tmax),borderColor:VERM,backgroundColor:'rgba(232,100,47,.10)',fill:'+1',pointRadius:n>7?0:3,pointBackgroundColor:VERM},
   {label:'Mínima',data:d.map(x=>x.tmin),borderColor:AZUL,pointRadius:n>7?0:3,pointBackgroundColor:AZUL}]},
   options:{...opt({callbacks:{label:c=>c.dataset.label+': '+nf(c.raw)+' °C'}})}}));
  tiraChuva($('#chEstR'),lab,d.map(x=>x.chuva||0),null,xR)}
}
function drawMeteo(){tema();
 const est=S.estacoes.get(metEst);if(!est||!window.Chart)return;const last=lastDay(est.id);if(!last)return;
 const d=days(est.id,addD(last,-(metDays-1)),last),lab=d.map(x=>pd(x.data).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'}));
 const g=css('--line'),mu=css('--mute');
 const X={ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:12},grid:{display:false}};
 const opt=(y,tt)=>({responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu}},tooltip:tt||{}},scales:{x:X,y:{...eixoY(44),ticks:{color:mu},grid:{color:g},...y}}});
 const t=$('#chT');if(t)charts.push(new Chart(t,{type:'line',data:{labels:lab,datasets:[
  {label:'Máxima',data:d.map(x=>x.tmax),borderColor:VERM,backgroundColor:'rgba(232,100,47,.10)',fill:'+2',pointHoverBackgroundColor:VERM},
  {label:'Média',data:d.map(x=>x.tmed),borderColor:css('--pear'),borderWidth:2.5,pointHoverBackgroundColor:css('--pear')},
  {label:'Mínima',data:d.map(x=>x.tmin),borderColor:AZUL,pointHoverBackgroundColor:AZUL}]},
  options:opt({ticks:{color:mu,callback:v=>v+'°'}},{callbacks:{label:c=>c.dataset.label+': '+nf(c.raw)+' °C'}})}));
 const h=$('#chH');if(h)charts.push(new Chart(h,{type:'line',data:{labels:lab,datasets:[{label:'Humidade relativa média',data:d.map(x=>x.hr),borderColor:VERDE,backgroundColor:'rgba(75,141,22,.10)',fill:'start',pointHoverBackgroundColor:VERDE}]},
  options:{...opt({suggestedMin:50,max:100,ticks:{color:mu,callback:v=>v+'%',maxTicksLimit:5}},{callbacks:{label:c=>'Humidade: '+nf(c.raw,0)+' %'}}),plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>'Humidade: '+nf(c.raw,0)+' %'}}}}}));
 const m=$('#chM');if(m)charts.push(new Chart(m,{type:'bar',data:{labels:lab,datasets:[{label:'Humectação',data:d.map(x=>x.molh),backgroundColor:'rgba(168,200,36,.75)',hoverBackgroundColor:'#a8c824',borderRadius:3}]},
  options:{...opt({beginAtZero:true,suggestedMax:24,ticks:{color:mu,maxTicksLimit:4,callback:v=>v+' h'}}),plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>'Folha molhada: '+nf(c.raw,0)+' h'}}}}}));
}
function drawChuva(onOpen){tema();
 const el=$('#chChuva'),est=S.estacoes.get(metEst);if(!el||!est||!window.Chart)return;const last=lastDay(est.id);if(!last)return;
 const D=chuvaDados(est.id,last),g=css('--line'),mu=css('--mute');
 const ds=[{label:D.leg?D.leg[0]:'Chuva mm',data:D.A,backgroundColor:'rgba(43,136,184,.8)',hoverBackgroundColor:'#2b88b8',borderRadius:4,borderSkipped:'bottom',maxBarThickness:34}];
 if(D.B)ds.push({label:D.leg[1],data:D.B,backgroundColor:'rgba(128,128,128,.35)',hoverBackgroundColor:'rgba(128,128,128,.55)',borderRadius:4,borderSkipped:'bottom',maxBarThickness:34});
 charts.push(new Chart(el,{type:'bar',data:{labels:D.lab,datasets:ds},options:{responsive:true,maintainAspectRatio:false,locale:'pt-PT',
  interaction:{mode:'index',intersect:false},
  plugins:{legend:{display:!!D.B,labels:{color:mu,boxWidth:12}},tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${c.raw==null?'sem dados':String(c.raw).replace('.',',')+' mm'}`}}},
  scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true},grid:{display:false}},y:{beginAtZero:true,suggestedMax:CH.v==='dia'?2:CH.v==='mes'?10:50,ticks:{color:mu},grid:{color:g},title:{display:true,text:D.un,color:mu}}},
  onClick:(e,els,ch)=>{const p=ch.getElementsAtEventForMode(e,'index',{intersect:false},false);if(p.length&&D.keys){chuvaAbrir(p[0].index);onOpen&&setTimeout(onOpen,0)}},
  onHover:(e,els)=>{e.native&&(e.native.target.style.cursor=D.keys&&els.length?'pointer':'default')}}}));
}
// temperatura e chuva hora a hora de um dia (cartão «O dia, hora a hora» da Meteorologia)
function drawDia(){tema();
 const el=$('#chDia'),est=S.estacoes.get(metEst);if(!el||!est||!window.Chart)return;const last=lastDay(est.id);if(!last)return;
 const D=diaDados(est.id,last),H=D.H;if(!H.some(Boolean))return;
 const g=css('--line'),mu=css('--mute'),lab=[...Array(24)].map((_,i)=>pad(i)+'h');
 charts.push(new Chart(el,{data:{labels:lab,datasets:[
  {type:'line',label:'Temperatura',data:H.map(x=>x?x.t:null),borderColor:VERM,backgroundColor:'rgba(232,100,47,.10)',borderWidth:2.5,fill:'start',spanGaps:false,pointRadius:2,pointHoverBackgroundColor:VERM,yAxisID:'y'},
  {type:'bar',label:'Chuva',data:H.map(x=>x?+(x.p||0).toFixed(1):null),backgroundColor:'rgba(43,136,184,.8)',hoverBackgroundColor:'#2b88b8',borderRadius:3,borderSkipped:'bottom',maxBarThickness:18,yAxisID:'y1'}]},
  options:{responsive:true,maintainAspectRatio:false,locale:'pt-PT',interaction:{mode:'index',intersect:false},
   plugins:{legend:{labels:{color:mu,boxWidth:12}},tooltip:{callbacks:{
    label:c=>c.dataset.label+': '+nf(c.raw,c.datasetIndex?1:1)+(c.datasetIndex?' mm':' °C'),
    afterBody:it=>{const x=H[it[0].dataIndex];if(!x)return '';
     return [x.hr!=null?'Humidade: '+nf(x.hr,0)+' %':null,x.v!=null?'Vento: '+nf(x.v)+' km/h'+(x.g!=null?' (rajada '+nf(x.g)+')':''):null,
      x.rad!=null?'Radiação: '+nf(x.rad,0)+' W/m²':null,x.w!=null?'Folha: '+nf(x.w,0)+' %':null].filter(Boolean)}}}},
   scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:12},grid:{display:false}},
    y:{...eixoY(44),ticks:{color:mu,callback:v=>v+'°'},grid:{color:g}},
    y1:{position:'right',beginAtZero:true,suggestedMax:2,ticks:{color:mu,maxTicksLimit:4,callback:v=>v+' mm'},grid:{display:false}}}}}));
}
function drawModelos(){tema();
 const est=stationOf(),M=models(est);if(!M.ok||!window.Chart)return;
 const lab=M.d30.map(x=>pd(x.data).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'})),g=css('--line'),mu=css('--mute');
 const ti=i=>pd(M.d30[i].data).toLocaleDateString('pt-PT',{weekday:'short',day:'2-digit',month:'short'});
 const o=(y,cb)=>({responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},
  plugins:{legend:{display:false},tooltip:{callbacks:{title:it=>ti(it[0].dataIndex),...cb}}},
  scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:10},grid:{display:false}},y:{...eixoY(44),beginAtZero:true,ticks:{color:mu,maxTicksLimit:6},grid:{color:g},...y}}});
 const lim=(data,lab_,col)=>({type:'line',label:lab_,data,borderColor:col||mu,borderWidth:1.5,borderDash:[5,4],pointRadius:0,pointHoverRadius:0,spanGaps:true,stepped:'middle',tension:0});
 const pc=[css('--ok'),css('--amber'),'#ef8a24',css('--alert')],NV=['Sem infeção','Leve','Moderada','Grave'];
 const a=$('#chPed');if(a){const need=M.ped.map(x=>x.need??(x.T!=null&&x.T>=P.ped.tmin?interp(P.pirina,x.T):null));
  charts.push(new Chart(a,{data:{labels:lab,datasets:[{type:'bar',label:'Horas húmidas',data:M.ped.map(x=>x.W),backgroundColor:M.ped.map(x=>pc[x.n]),hoverBackgroundColor:M.ped.map(x=>pc[x.n])},lim(need,'Mínimo para infeção leve')]},
   options:o({title:{display:true,text:'horas',color:mu,font:{size:11}}},{label:c=>c.datasetIndex?'Mínimo p/ infeção leve: '+nf(c.raw,0)+' h':'Horas húmidas: '+nf(c.raw,0)+' h',
    afterBody:it=>{const x=M.ped[it[0].dataIndex];return [x.T!=null?'Temperatura média: '+nf(x.T)+' °C':null,x.W?'Risco: '+NV[x.n]:null].filter(Boolean)}})}))}
 const b=$('#chSte');if(b)charts.push(new Chart(b,{data:{labels:lab,datasets:[
   {type:'bar',label:'Índice diário',data:M.stem.map(x=>+x.i.toFixed(2)),backgroundColor:'rgba(168,200,36,.75)',hoverBackgroundColor:'#a8c824',order:2},
   {type:'line',label:`Soma de ${P.stemph.acum} dias`,data:M.stemAc.map(x=>+x.toFixed(2)),borderColor:css('--alert'),borderWidth:2,pointHoverBackgroundColor:css('--alert'),order:1},
   lim(M.d30.map(()=>M.stemLim?.a??P.stemph.alerta),'Atenção',css('--amber'))]},
  options:o({},{label:c=>c.datasetIndex===2?'Atenção: soma ≥ '+nf(c.raw,2):c.dataset.label+': '+nf(c.raw,2),afterBody:it=>{const v=M.stemAc[it[0].dataIndex];const L=M.stemLim||P.stemph;return v>=(L.g??L.grave)?'Risco elevado':v>=(L.a??L.alerta)?'Em alerta':''}})}));
 const c=$('#chFog');if(c){const fc=[css('--ok'),css('--amber'),css('--alert')],FN=['0–1 condições','2 condições (risco moderado)','3 condições (infeção)'];
  charts.push(new Chart(c,{data:{labels:lab,datasets:[{type:'bar',label:'EIP',data:M.mb.map(z=>z?Math.round(z.eip):null),backgroundColor:M.mb.map(z=>fc[z?.lv||0]),hoverBackgroundColor:M.mb.map(z=>fc[z?.lv||0])},lim(M.mb.map(()=>100),'EIP 100',mu)]},
   options:o({suggestedMax:120},{label:c=>c.datasetIndex?'Inóculo suficiente a partir de 100':'Potencial epifítico (EIP): '+nf(c.raw,0),afterBody:it=>{const z=M.mb[it[0].dataIndex];return z?[FN[z.lv||0],'Molhagem: '+(z.W?'sim':'não')+' · T média: '+nf(z.tmed)+' °C']:'Sem flores abertas'}})}))}
 const d_=$('#chF4c');if(d_&&M.f4c){const cor=z=>css(z&&z.n>=P.f4c.a?'--amber':'--ok');
  charts.push(new Chart(d_,{data:{labels:lab,datasets:[
    {type:'bar',label:'Regras positivas',data:M.f4c.map(z=>z?z.n:null),backgroundColor:M.f4c.map(cor),hoverBackgroundColor:M.f4c.map(cor),minBarLength:2},
    lim(M.d30.map(()=>P.f4c.a),'Atenção',css('--amber'))]},
   options:o({suggestedMax:8,ticks:{stepSize:1}},{label:c=>c.datasetIndex?'Atenção a partir de '+P.f4c.a+' regras':'Regras positivas: '+nf(c.raw,0)+' de '+F4C.length,
    afterBody:it=>{const z=M.f4c[it[0].dataIndex];if(!z)return 'Sem dados dos 4 dias';
     return z.n?z.pos.map(i=>'· '+F4C[i][0]+' + '+F4C[i][1]):'Nenhuma regra positiva'}})}))}
}
function drawHero(){tema();
 const est=stationOf(),M=models(est),el=$('#chHero');if(!M.ok||!el||!window.Chart)return;
 const d=M.d30.slice(-14),lab=d.map(x=>pd(x.data).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'})),g=css('--line'),mu=css('--mute');
 charts.push(new Chart(el,{data:{labels:lab,datasets:[{type:'line',label:'T máx °C',data:d.map(x=>x.tmax),borderColor:'#e8642f',pointRadius:0,tension:.3,borderWidth:2.5},{type:'line',label:'T mín °C',data:d.map(x=>x.tmin),borderColor:'#2b88b8',pointRadius:0,tension:.3,borderWidth:2.5},{type:'bar',label:'Chuva mm',data:d.map(x=>x.chuva),backgroundColor:'rgba(168,200,36,.7)',yAxisID:'y2',borderRadius:4}]},
  options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}}},scales:{x:{ticks:{color:mu,maxRotation:0},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g}},y2:{position:'right',ticks:{color:mu},grid:{display:false},beginAtZero:true,suggestedMax:10}}}}));
}
function drawFrioAll(){tema();
 const el=$('#chFrioAll');if(!el||!window.Chart)return;const F=frioData(frEst);if(!F)return;
 const g=css('--line'),mu=css('--mute'),pal=[css('--leaf'),'#a8c824','#2b88b8','#d9442a','#f0b20a'];
 const labels=F.cs.rows.map(r=>pd(r.d).toLocaleDateString('pt-PT',{day:'2-digit',month:'short'}));
 charts.push(new Chart(el,{data:{labels,datasets:[...CHILL.map((m,i)=>({type:'line',label:m.t,data:F.cs.rows.map(r=>+(Math.min(100,r[m.k]/necOf(m.k)*100)).toFixed(1)),borderColor:pal[i],borderWidth:m.k==='dyn'?3:2,pointRadius:0,tension:.2})),{type:'line',label:'Objetivo',data:labels.map(()=>100),borderColor:mu,borderDash:[6,4],pointRadius:0}]},
  options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}},tooltip:{callbacks:{label:c=>c.dataset.label+': '+c.formattedValue+' %'}}},scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:8},grid:{display:false}},y:{min:0,max:105,ticks:{color:mu,callback:v=>v+' %'},grid:{color:g}}}}}));
}
function drawFrio(){tema();
 const el=$('#chFrio');if(!el||!window.Chart)return;const est=S.estacoes.get(frEst);if(!est)return;
 const last=lastDay(est.id),ly=+last.slice(0,4),cy=last>=seasonStart(ly)?ly:ly-1;
 const seasons=[];for(let y=cy;y>=cy-7;y--){const s_=chillSeason(est.id,y);if(s_&&(y===cy||s_.ok))seasons.push(s_)}
 const n=Math.max(...seasons.map(s_=>s_.rows.length)),labels=[];let d=seasonStart(2001);for(let i=0;i<n;i++){labels.push(pd(d).toLocaleDateString('pt-PT',{day:'2-digit',month:'short'}));d=addD(d,1)}
 const g=css('--line'),mu=css('--mute'),nec=necOf(frMod);
 const ds=seasons.map((s_,i)=>({type:'line',label:s_.label,data:s_.rows.map(r=>+r[frMod].toFixed(1)),borderColor:i===0?'#d9442a':`rgba(${i%2?'75,141,22':'43,136,184'},${Math.max(.25,.8-i*.1)})`,borderWidth:i===0?3:1.5,pointRadius:0,tension:.2}));
 if(nec)ds.push({type:'line',label:'Necessidade',data:labels.map(()=>nec),borderColor:mu,borderDash:[6,4],pointRadius:0});
 charts.push(new Chart(el,{data:{labels,datasets:ds},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}}},scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:8},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g},beginAtZero:true}}}}));
}
function drawPrev(){tema();
 const p=PV();if(!p||!window.Chart)return;const g=css('--line'),mu=css('--mute');
 const lab=p.h.time.slice();const fmt=t=>{const h=t.slice(11,13);return h==='00'?pd(t).toLocaleDateString('pt-PT',{weekday:'short',day:'2-digit'}):h+'h'};
 const tt={callbacks:{title:it=>pd(p.h.time[it[0].dataIndex]).toLocaleDateString('pt-PT',{weekday:'short',day:'2-digit'})+' '+p.h.time[it[0].dataIndex].slice(11,16)}};
 const X={ticks:{color:mu,maxRotation:0,autoSkip:false,callback:(v,i)=>{const h=lab[i].slice(11,13);return h==='00'?(TLM()?['dom','seg','ter','qua','qui','sex','sáb'][pd(lab[i]).getDay()]:pd(lab[i]).toLocaleDateString('pt-PT',{weekday:'short',day:'2-digit'})):h==='12'&&!TLM()?'12h':null}},grid:{color:c=>String(p.h.time[c.index]||'').endsWith('00:00')?g:'transparent'}};
 const a=$('#chPv1');if(a)charts.push(new Chart(a,{type:'line',data:{labels:lab,datasets:[{label:'Temperatura',data:p.h.t,borderColor:VERM,backgroundColor:'rgba(232,100,47,.08)',fill:'start',borderWidth:2.5,pointHoverBackgroundColor:VERM}]},
  options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{display:false},tooltip:{...tt,callbacks:{...tt.callbacks,label:c=>'Temperatura: '+nf(c.raw)+' °C'}}},scales:{x:{...X,ticks:{...X.ticks,display:false}},y:{...eixoY(44),ticks:{color:mu,callback:v=>v+'°'},grid:{color:g}}}}}));
 tiraChuva($('#chPv1R'),lab,p.h.p,i=>p.h.pp?.[i]!=null?'Probabilidade: '+nf(p.h.pp[i],0)+' %':'',X,tt.callbacks.title);
 const b=$('#chPv2');if(b)charts.push(new Chart(b,{data:{labels:lab,datasets:[{type:'line',label:'Humidade %',data:p.h.hr,borderColor:VERDE,pointHoverBackgroundColor:VERDE},{type:'line',label:'Prob. folha molhada %',data:p.h.lw,borderColor:'#a8c824',backgroundColor:'rgba(168,200,36,.25)',fill:true,pointRadius:0,tension:.3}]},
  options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}},tooltip:tt},scales:{x:X,y:{...eixoY(44),min:0,max:100,ticks:{color:mu,callback:v=>v+'%'},grid:{color:g}}}}}));
}
function drawComp(){tema();
 const el=$('#chComp');if(!el||!window.Chart)return;const C=compData();if(!C||!C.list.length)return;
 const sel=CP.anos||C.list.slice(0,6).map(x=>x.Y);const g=css('--line'),mu=css('--mute');
 const pal=['#d9442a',css('--leaf'),'#2b88b8','#a8c824','#f0b20a','#8a6bbf','#2fa39a','#9a6b3f'];
 const labels=[];let d=C.ag?'2001-10-01':'2001-01-01';for(let i=0;i<366;i++){labels.push(pd(d).toLocaleDateString('pt-PT',{day:'2-digit',month:'short'}));d=addD(d,1)}
 const series=C.list.filter(x=>sel.includes(x.Y)).map((x,j)=>{const arr=Array(366).fill(null);
  if(C.V.agg==='sum'){let acc=0;const by=new Map(x.days.map(o=>[o.i,o.v]));const lastI=Math.max(...x.days.map(o=>o.i)),firstI=Math.min(...x.days.map(o=>o.i));for(let i=firstI;i<=lastI;i++){acc+=by.get(i)||0;arr[i]=+acc.toFixed(1)}}
  else{const by=new Map(x.days.map(o=>[o.i,o.v]));for(let i=0;i<366;i++){const w=[];for(let k=i-3;k<=i+3;k++)if(by.has(k))w.push(by.get(k));if(by.has(i)&&w.length)arr[i]=+(sum(w)/w.length).toFixed(1)}}
  return{type:'line',label:x.label,data:arr,borderColor:pal[j%pal.length],borderWidth:j===0?3:1.6,pointRadius:0,tension:.2,spanGaps:false}});
 charts.push(new Chart(el,{data:{labels,datasets:series},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:mu,boxWidth:12}},tooltip:{callbacks:{label:c=>c.dataset.label+': '+c.formattedValue+' '+C.V.u}}},scales:{x:{ticks:{color:mu,maxRotation:0,autoSkip:true,maxTicksLimit:12},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g},beginAtZero:C.V.agg==='sum'}}}}));
}
function drawMod(m){tema();
 if(!window.Chart)return;const g=css('--line'),mu=css('--mute');
 const o={responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:mu,boxWidth:12}}},scales:{x:{ticks:{color:mu},grid:{display:false}},y:{ticks:{color:mu},grid:{color:g},beginAtZero:true}}};
 const pal=[css('--leaf'),'#a8c824','#2b88b8','#e8642f','#8a6bbf','#f0b20a','#2fa39a'];
 if(m.id==='producoes'&&$('#chAno')){
  const A=serieProducoes();
  charts.push(new Chart($('#chAno'),{data:{labels:A.map(o=>o.ano),datasets:[
   {type:'bar',label:'Produção (t)'+(A.some(o=>o.parcial)?' · '+A.filter(o=>o.parcial).map(o=>o.ano).join(', ')+' parcial':''),data:A.map(o=>o.kg==null?null:+(o.kg/1000).toFixed(1)),backgroundColor:pal[0],yAxisID:'y',order:2},
   {type:'line',label:'t/ha',data:A.map(o=>o.tha!=null?+o.tha.toFixed(1):null),borderColor:pal[3],borderWidth:2,pointRadius:3,tension:.25,yAxisID:'y1',order:1}]},
   options:{...o,scales:{...o.scales,y:{...o.scales?.y,position:'left',title:{display:true,text:'t'}},
    y1:{position:'right',grid:{drawOnChartArea:false},title:{display:true,text:'t/ha'}}}}}));
 }
 if(m.id==='producoes'&&$('#chProd')){
  const ps=all('parcelas').filter(p=>!flt.parcela||p.id===flt.parcela),A=serieProducoes(),anos=A.map(o=>o.ano);
  charts.push(new Chart($('#chProd'),{type:'bar',data:{labels:anos,datasets:ps.map((p,i)=>({label:p.nome,backgroundColor:pal[i%7],data:A.map(a=>aReal(p)&&a.parc.get(p.id)!=null&&!a.falta.has(p.id)?a.parc.get(p.id)/1000/aReal(p):null)}))},options:o}));
 }
 if(m.id==='adubacoes'&&$('#chAdu')){
  const r=rowsOf(MOD.adubacoes),ps=all('parcelas').filter(p=>r.some(x=>x.parcela===p.id));
  charts.push(new Chart($('#chAdu'),{type:'bar',data:{labels:ps.map(p=>p.nome),datasets:[['n','N'],['p','P₂O₅'],['k','K₂O'],['ca','CaO']].map(([k,l],i)=>({label:l,backgroundColor:pal[i],data:ps.map(p=>{const a=r.filter(x=>x.parcela===p.id).map(x=>uniAdu(x,k)).filter(x=>x!=null);return a.length?sum(a):null})}))},options:o}));
 }
}
export {drawPainel,drawMeteo,drawChuva,drawDia,drawModelos,drawHero,drawFrioAll,drawFrio,drawPrev,drawComp,drawMod};
