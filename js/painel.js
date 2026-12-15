import {comentCard} from './comentarios.js';
import {$,MOD,addD,esc,fdate,fn,pad,pd,sum,today,year} from './util.js';
import {S,all,cfg,days,lastDay,stationOf,wet} from './dados.js';
import {LV,P,alertsFor,col,dhDay,et0,models,riskCalCard,stemIdx} from './modelos.js';
import {alertCard} from './alertas.js';
import {MPP,ORTO,aReal,geoOf,mCol,mParcs,mapBounds,o2px,polys} from './parcelas.js';
import {PV,WTXT,fcTxt,frioData,necOf,prevAlerts,prevAnalysis,prevStrip,updTxt} from './meteo.js';
import {emptyBox,pname,render} from './main.js';
/* ---------- Painel ---------- */
function nowOf(est){
 const d=all('meteo').filter(x=>x.est===est.id).sort((a,b)=>a.data<b.data?1:-1)[0];if(!d)return null;
 const h=(d.h||[]).filter(Boolean);const lh=h[h.length-1];
 return{d,t:lh?.t??d.tmed,hr:lh?.hr??d.hr,hora:lh?pad(lh.h)+':00':null,chuva:d.chuva,tmin:d.tmin,tmax:d.tmax,v:lh?.v};
}
const PN={per:'24h',est:null};
const porNome=L=>[...L].sort((a,b)=>String(a.nome||a.id).localeCompare(String(b.nome||b.id),'pt'));
// dias previstos convertidos para o formato das leituras (para aplicar os mesmos modelos)
function prevDays(){const p=PV();if(!p)return[];return p.d.time.map((dt,i)=>{const h=[];p.h.time.forEach((t,k)=>{if(t.slice(0,10)===dt)h.push({h:+t.slice(11,13),t:p.h.t[k],hr:p.h.hr[k],p:p.h.p[k],w:p.h.lw?.[k]!=null?(p.h.lw[k]>=50?1:0):null})});return{data:dt,h,tmax:p.d.tmax[i],tmin:p.d.tmin[i],tmed:(p.d.tmax[i]+p.d.tmin[i])/2}}).filter(d=>d.data>=today())}
function riscos(M){const pv=prevDays(),s=P.stemph,f=P.fogo;
 const obsS=M.ok?M.stem.map(x=>x.i):[],obsF=M.ok?M.dh:[];
 const fS=pv.map(stemIdx),fF=pv.map(dhDay);
 const roll=(arr,n,i)=>sum(arr.slice(Math.max(0,i-n+1),i+1));
 const allS=[...obsS,...fS],allF=[...obsF,...fF],o=obsS.length;
 const stemPrev=pv.map((d,j)=>({d:d.data,v:roll(allS,s.acum,o+j)})),fogoPrev=pv.map((d,j)=>({d:d.data,v:roll(allF,f.dias,o+j)}));
 const lvS=v=>v>=s.grave?2:v>=s.alerta?1:0,L=f.lim,lvF=v=>v>=L[2]?2:v>=L[1]?1:0;
 return{stem:{v:M.ok?M.stemAc[M.stemAc.length-1]||0:null,hist:M.ok?M.stem.slice(-14).map((x,i,a)=>({d:x.d,v:M.stemAc[M.stemAc.length-a.length+i]})):[],prev:stemPrev,lv:lvS},
  fogo:{v:M.ok?M.dh4[M.dh4.length-1]||0:null,hist:M.ok?M.dh.slice(-14).map((x,i,a)=>({d:M.d30[M.d30.length-a.length+i].data,v:M.dh4[M.dh4.length-a.length+i]})):[],prev:fogoPrev,lv:lvF}}}
function last24(estId){const l=lastDay(estId);if(!l)return[];const out=[];for(const d of[addD(l,-1),l]){const x=S.meteo.get(estId+'_'+d);for(const h of (x?.h||[]))if(h&&h.t!=null)out.push({...h,data:d})}return out.slice(-24)}
function perStats(estId,per){
 if(per==='24h'){const H=last24(estId);if(!H.length)return null;const l=H[H.length-1];
  return{now:l.t,hora:pad(l.h)+':00',dia:l.data,tmin:Math.min(...H.map(x=>x.t)),tmax:Math.max(...H.map(x=>x.t)),hr:sum(H.map(x=>x.hr))/H.length,chuva:sum(H.map(x=>x.p||0)),v:Math.max(...H.map(x=>x.v||0)),molh:H.filter(wet).length,n:H.length}}
 const n=per==='7d'?7:30,l=lastDay(estId);if(!l)return null;const ds_=days(estId,addD(l,-(n-1)),l);if(!ds_.length)return null;const e=S.estacoes.get(estId);
 return{tmin:Math.min(...ds_.map(d=>d.tmin)),tmax:Math.max(...ds_.map(d=>d.tmax)),tmed:sum(ds_.map(d=>d.tmed))/ds_.length,hr:sum(ds_.map(d=>d.hr||0))/ds_.length,chuva:sum(ds_.map(d=>d.chuva||0)),molh:sum(ds_.map(d=>d.molh||0)),et0:sum(ds_.map(d=>et0(d,e?.lat)||0)),dch:ds_.filter(d=>d.chuva>=1).length,n:ds_.length,l}}
function vPainel(){
 const est=stationOf(),M=models(est),c=cfg(),y=String(new Date().getFullYear());
 const ests=all('estacoes');
 const area=sum(all('parcelas').map(aReal));
 const kg=sum(all('producoes').filter(p=>year(p.data)===y).map(p=>p.kg));
 const al=alertsFor(M);
 const F=est?frioData(est.id):null;
 const dia=new Date().toLocaleDateString('pt-PT',{weekday:'long',day:'numeric',month:'long'});
 const plan=all('trabalhos').filter(t=>t.estado==='Planeado').sort((a,b)=>a.data<b.data?-1:1).slice(0,5);
 const isAt=all('tratamentos').filter(t=>t.estado!=='Planeado'&&t.is&&addD(t.data,+t.is)>=today()).sort((a,b)=>addD(a.data,+a.is)<addD(b.data,+b.is)?1:-1);
 const recent=[...all('tratamentos').map(x=>({...x,_m:'Tratamento',_d:x.produto})),...all('fertirrega').map(x=>({...x,_m:'Fertirrega',_d:x.adubo})),...all('regas').map(x=>({...x,_m:'Rega',_d:(x.mm?fn(x.mm)+' mm':fn(x.horas)+' h')})),...all('adubacoes').map(x=>({...x,_m:'Adubação',_d:x.adubo})),...all('trabalhos').filter(t=>t.estado!=='Planeado').map(x=>({...x,_m:'Trabalho',_d:x.tipo})),...all('registos').map(x=>({...x,_m:'Observação',_d:x.alvo&&x.alvo!=='—'?x.alvo:x.estado}))].sort((a,b)=>a.data<b.data?1:-1).slice(0,6);
 const RK=riscos(M),dn=d=>d===today()?'Hoje':d===addD(today(),1)?'Amanhã':pd(d).toLocaleDateString('pt-PT',{weekday:'short'}).replace('.','');
 const rcard=(id,t,R,unit,sub,extra,off,thr=[1,2])=>{const lv=R.v==null||off?9:R.lv(R.v),pmax=R.prev.reduce((m,x)=>Math.max(m,R.lv(x.v)),0),pfirst=R.prev.find(x=>R.lv(x.v)>=1);
  return `<div class="card risk"><div class="row" style="justify-content:space-between;align-items:flex-start"><div class="l">${t}</div><a class="btn sm" href="#modelos">Modelo</a></div>
   <div class="rg">${gauge(R.v,thr[0],thr[1],unit,lv)}<div><div class="v" style="color:${col(lv)}">${off?'Fora da floração':lv===9?'Sem dados':['Risco baixo','Risco moderado','Risco elevado'][lv]}</div>
   <p class="note" style="margin:4px 0 0">${R.v!=null?`<b>${unit?'':'Índice '}${fn(R.v,unit==='GH'?0:2)} ${unit}</b> · ${sub}`:sub}${extra?' · '+extra:''}</p></div></div>
   <div class="chart" style="height:120px;margin-top:8px"><canvas id="ch_${id}"></canvas></div>
   ${R.prev.length?`<div class="rprev">${R.prev.map(x=>`<span title="${fn(x.v,unit==='GH'?0:2)} ${unit}"><i class="dot" style="background:${col(R.lv(x.v))}"></i>${dn(x.d)}</span>`).join('')}</div>
   <p class="note" style="margin:4px 0 0">${pfirst?`Previsão: risco ${pmax>=2?'elevado':'moderado'} a partir de <b>${dn(pfirst.d).toLowerCase()}</b>`:'Previsão: sem risco nos próximos dias'}</p>`:''}</div>`};
 const outros=al.filter(a=>!['Estenfiliose','Fogo bacteriano','Pedrado'].includes(a.t));
 // estações
 const per=PN.per,se=S.estacoes.get(PN.est)||est;
 const stTile=e=>{const z=perStats(e.id,per);if(!z)return `<div class="sttile"><b>${esc(e.nome)}</b><p class="note">Sem leituras</p></div>`;
  return `<div class="sttile${e.id===se?.id?' on':''}" data-pest="${esc(e.id)}"><div class="row" style="justify-content:space-between"><b>${esc(e.nome)}</b>${per==='24h'?`<span class="note" style="margin:0">${z.dia!==today()?fdate(z.dia)+' ':''}${z.hora}</span>`:`<span class="note" style="margin:0">até ${fdate(z.l)}</span>`}</div>
   ${per==='24h'?`<div class="stbig">${fn(z.now)}°</div>`:`<div class="stbig">${fn(z.tmed)}° <span class="note" style="margin:0;font-size:13px">média</span></div>`}
   <div class="stm"><span>Mín <b>${fn(z.tmin)}°</b></span><span>Máx <b>${fn(z.tmax)}°</b></span><span>Chuva <b>${fn(z.chuva,1)} mm</b></span><span>HR <b>${fn(z.hr,0)} %</b></span>
   ${per==='24h'?`<span>Vento máx. <b>${fn(z.v,0)} km/h</b></span><span>Humectação <b>${z.molh} h</b></span>`:`<span>Humectação <b>${fn(z.molh,0)} h</b></span><span>ET₀ <b>${fn(z.et0,0)} mm</b></span><span>Dias com chuva <b>${z.dch}</b></span>`}</div></div>`};
 const sy=S.config.get('sync');const lastSync=sy?Object.values(sy).map(x=>x&&x.last).filter(Boolean).sort().pop():null;
 const ped=M.ok?M.ped.slice(-3).reduce((m,x)=>x.n>m.n?x:m,{n:0}):null;
 const dyn=F?Math.min(100,F.now.dyn/necOf('dyn')*100):null;
 const bal=M.ok?Math.max(0,M.etc7-M.chuva7*0.8):null;
 const ind=[
  ['frio','Frio acumulado',F?fn(dyn,0)+' %':'–',F?`${fn(F.now.dyn,1)} de ${fn(necOf('dyn'),0)} porções · ${fcTxt(F.fc('dyn'))}`:'Sem dados horários',null],
  ['modelos','Pedrado',ped?LV[ped.n]:'–',ped?(ped.n?`Infeção a ${fdate(ped.d)}`:'Sem infeção nos últimos 3 dias'):'Sem dados',ped?(ped.n>=2?2:ped.n?1:0):9],
  ...(M.frutos?[['modelos','Bichado',M.gdB!=null?fn(M.gdB,0)+' GD':'–',M.gdB!=null?'desde o biofix '+fdate(M.biofix):'Defina o biofix em Definições',null]]:[]),
  ...(M.psilaOn?[['modelos','Psila',fn(M.gdP,0)+' GD','graus-dia desde 1 de janeiro',null]]:[]),
  ['modelos','Rega · 7 dias',bal!=null?fn(bal,0)+' mm':'–',M.ok?`ETc ${fn(M.etc7,0)} mm · chuva ${fn(M.chuva7,0)} mm`:'Sem dados',null]];
 return `${heroCard()}
 ${alertCard()}
 ${comentCard('painel')}
 ${prevCard()}
 ${riskCalCard()}
 ${outros.length?`<div class="row" style="margin-top:10px;gap:8px">${outros.map(a=>`<a class="tag t${a.n===9?9:a.n>=2?2:a.n}" href="#modelos" style="white-space:normal;font-weight:500;padding:6px 10px;text-decoration:none"><b>${a.t}</b> · ${esc(a.s)}</a>`).join('')}</div>`:''}
 <div class="row" style="justify-content:space-between;align-items:center;margin:24px 0 12px"><h2 class="sec-h" style="margin:0">Estações meteorológicas</h2>
  <div class="seg" role="tablist">${[['24h','Últimas 24 h'],['7d','7 dias'],['30d','Último mês']].map(([k,l])=>`<button class="${k===per?'on':''}" data-pper="${k}" role="tab" aria-selected="${k===per}">${l}</button>`).join('')}</div></div>
 ${ests.length?`<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">${ests.map(stTile).join('')}</div>
  <div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><h2>${esc(se?.nome||'')} · ${per==='24h'?'últimas 24 horas':per==='7d'?'últimos 7 dias':'último mês'}</h2><a class="btn sm" href="#meteo">Meteorologia</a></div>
  <div class="chart" style="height:210px;margin-top:8px"><canvas id="chEst" aria-label="Temperatura"></canvas></div><div class="chart" style="height:96px"><canvas id="chEstR" aria-label="Chuva"></canvas></div>${ests.length>1?'<p class="note" style="margin:4px 0 0">Toque numa estação para ver o gráfico dela.</p>':''}</div>`:emptyBox('Sem estações','Registe a estação meteorológica.','<button class="btn p" data-new="estacoes">+ Nova estação</button>')}
 <h2 class="sec-h">Outros indicadores</h2>
 <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">${ind.map(([h,l,v,s_,lv])=>`<a class="card tile kpi" href="#${h}"><div class="row" style="justify-content:space-between"><span class="l">${l}</span>${lv!=null?`<i class="dot" style="background:${col(lv)};margin:0"></i>`:''}</div><div class="v">${v}</div><div class="s">${s_}</div></a>`).join('')}</div>
 <div class="grid c3 sec">
  <div class="card"><h2>Trabalhos planeados</h2><div class="steps" style="margin-top:12px">${plan.length?plan.map(t=>`<div class="step"><span><b>${esc(t.tipo)}</b><br><span class="note" style="margin:0">${esc(pname(t.parcela))}</span></span><span>${fdate(t.data)}</span></div>`).join(''):'<p class="note">Nada planeado.</p>'}</div><button class="btn sm" data-new="trabalhos" style="margin-top:12px">+ Planear trabalho</button></div>
  <div class="card"><h2>Intervalos de segurança</h2><div class="steps" style="margin-top:12px">${isAt.length?isAt.slice(0,5).map(t=>`<div class="step"><span><b>${esc(t.produto)}</b><br><span class="note" style="margin:0">${esc(pname(t.parcela))}</span></span><span class="tag t2">até ${fdate(addD(t.data,+t.is))}</span></div>`).join(''):'<p class="note">Nenhum intervalo de segurança ativo: pode colher.</p>'}</div><button class="btn sm" data-new="tratamentos" style="margin-top:12px">+ Registar tratamento</button></div>
  <div class="card"><h2>Exploração ${y}</h2><div class="steps" style="margin-top:12px">
   ${[['Área',fn(area,2)+' ha · '+all('parcelas').length+' parcelas','parcelas'],['Produção',fn(kg/1000,1)+' t'+(area?' · '+fn(kg/1000/area,1)+' t/ha':''),'producoes'],['Tratamentos',all('tratamentos').filter(t=>t.estado!=='Planeado'&&year(t.data)===y).length+' registos','tratamentos'],['Regas',fn(sum(all('regas').filter(r=>year(r.data)===y).map(r=>r.mm)),0)+' mm','regas'],['Azoto (N)',area?fn(sum(all('adubacoes').filter(a=>year(a.data)===y).map(a=>(+a.n||0)*(S.parcelas.get(a.parcela)?.area||0)))/area,0)+' kg/ha':'–','adubacoes']].map(([l,v,h])=>`<a class="step tile" href="#${h}"><span>${l}</span><b>${esc(v)}</b></a>`).join('')}</div></div>
 </div>
 <div class="card sec"><div class="row" style="justify-content:space-between"><h2>Últimos registos de campo</h2>
  <div class="row">${['tratamentos','fertirrega','regas','adubacoes','registos','trabalhos'].map(k=>`<button class="btn sm" data-new="${k}">+ ${MOD[k].sing}</button>`).join('')}</div></div>
  ${recent.length?`<div class="scroll" style="margin-top:10px"><table class="stack"><thead><tr><th>Data</th><th>Tipo</th><th>Parcela</th><th>Detalhe</th></tr></thead><tbody>${recent.map(r=>`<tr><td>${fdate(r.data)}</td><td>${r._m}</td><td>${esc(pname(r.parcela))}</td><td>${esc(r._d)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="note">Ainda sem registos. Use os botões acima para começar o caderno de campo.</p>'}
 </div>`;
}
/* ---------- novo design: faixa do painel, mostradores, previsão por dia, animações ---------- */
function heroBg(){
 const W2=ORTO.w/2,H2=ORTO.h/2;let[x0,y0,x1,y1]=mapBounds().map(v=>v/2);
 const cx=(x0+x1)/2,cy=(y0+y1)/2,w=Math.max(x1-x0,260)*1.25,h=Math.max(y1-y0,200)*1.15;x0=cx-w*.35;x1=cx+w*.65;y0=cy-h/2;y1=cy+h/2;
 const pth=r=>'M'+r.map(([a,b])=>o2px(a,b).map(v=>(v/2).toFixed(1)).join(' ')).join('L')+'Z';
 const ps=mParcs().map(p=>{const g=geoOf(p);if(g)return `<path d="${polys(g).map(pl=>pl.map(pth).join('')).join('')}" fill="${mCol(p)}" fill-opacity=".22" stroke="${mCol(p)}" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  if(p.lat==null)return '';const[x,y]=o2px(+p.lon,+p.lat).map(v=>v/2);return `<circle cx="${x}" cy="${y}" r="${(Math.sqrt(Math.max(+p.area||.1,.02)*1e4/Math.PI)/MPP/2).toFixed(1)}" fill="${mCol(p)}" fill-opacity=".2" stroke="${mCol(p)}" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/>`}).join('');
 return `<svg viewBox="${x0.toFixed(0)} ${y0.toFixed(0)} ${(x1-x0).toFixed(0)} ${(y1-y0).toFixed(0)}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="drift"><image href="${ORTO.sm}" x="0" y="0" width="${W2}" height="${H2}"/>${ps}</g></svg>`}
function heroCard(){
 const c=cfg(),ests=all('estacoes'),e=ests.find(x=>x.id===AG.est)||stationOf()||ests[0],o=e?agoraOf(e):null;
 const dia=new Date().toLocaleDateString('pt-PT',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,x=>x.toUpperCase());
 const ms=o?.ts?o.ts*(o.src==='live'?1000:1):null,hh=ms?new Date(ms).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}):'',ag=ms?Math.round((Date.now()-ms)/60000):null;
 const agT=ag==null?'':ag<60?`há ${Math.max(0,ag)} min`:`há ${Math.floor(ag/60)} h${ag%60?' '+String(ag%60).padStart(2,'0')+' min':''}`;
 const seg=ests.length>1?`<div class="phs" role="tablist" aria-label="Estação">${porNome(ests).map(x=>`<button class="${x.id===e.id?'on':''}" data-agest="${esc(x.id)}" role="tab" aria-selected="${x.id===e.id}">${esc(x.nome||x.id)}</button>`).join('')}</div>`:'';
 const box=(l,v,s_,cls='')=>`<div class="phb ${cls}"><span class="l">${l}</span><b>${v}</b>${s_?`<span class="s">${s_}</span>`:''}</div>`;
 const cmp=o?.dir!=null?`<svg class="cmp" viewBox="0 0 48 48" width="52" height="52" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1.5"/><text x="24" y="9.5" text-anchor="middle" font-size="7" fill="currentColor" font-family="Inter">N</text><g style="transform:rotate(${(+o.dir+180)%360}deg)"><path d="M24 10 L30 30 L24 26 L18 30 Z" fill="#c8d43f" stroke="#1f4a2c" stroke-width="1.2" stroke-linejoin="round"/></g></svg>`:'';
 const body=o?`<div class="phnow"><div class="phT"><span class="cu">${fn(o.t,1)}</span><small>°C</small></div>
  <div class="phq${ag>150?' old':''}">${esc(e.nome||e.id)} · medido às <b>${hh}</b>${o.dia&&o.dia!==today()?' de '+fdate(o.dia):''} · ${agT}${o.orv!=null?' · orvalho '+fn(o.orv,1)+' °C':''}</div></div>
  <div class="phg">${box('Humidade',o.hr!=null?`<span class="cu">${fn(o.hr,0)}</span> %`:'–','')}
   ${box('Chuva hoje',o.chuvaDia!=null?`<span class="cu">${fn(o.chuvaDia,1)}</span> mm`:'–',o.chuvaTaxa>0?`a chover ${fn(o.chuvaTaxa,1)} mm/h`:o.chuva1h?fn(o.chuva1h,1)+' mm na última hora':'')}
   ${box('Máx. / mín. hoje',`${o.tmax!=null?fn(o.tmax,1):'–'}° / ${o.tmin!=null?fn(o.tmin,1):'–'}°`,o.tmaxH?`às ${esc(o.tmaxH)} · às ${esc(o.tminH||'')}`:'')}
   <div class="phb w">${cmp}<div><span class="l">Vento</span><b>${o.v!=null?fn(o.v,0)+' km/h':'–'}${o.dir!=null?' '+cardOf(o.dir):''}</b><span class="s">${o.raj!=null?'rajada '+fn(o.raj,0):''}${o.rajMax!=null?' · máx. '+fn(o.rajMax,0):''}</span></div></div>${frioBox(e)}</div>
  <div class="phf">${o.src==='live'?'Leitura direta da estação (Ecowitt)':'Sem leitura direta de hoje: último registo horário'} · nova medição de hora a hora${e.wu?` · ao minuto: <a href="https://www.wunderground.com/dashboard/pws/${encodeURIComponent(e.wu)}" target="_blank" rel="noopener">Weather Underground ↗</a>`:''}</div>`
  :`<div class="phnow"><p style="margin:0;color:var(--hm)">${e?'Ainda não há leituras desta estação.':'Registe uma estação meteorológica para ver o tempo aqui.'}</p></div>`;
 return `<section class="phero" id="phero"><div class="phc">
 <div class="phh"><div>${(c.nome||'AppRocha')==='AppRocha'?`<h1 class="phlogo"><img class="lgf" src="img/logo.png" alt="AppRocha" width="900" height="322"><span><img src="img/icon.png" alt="" width="56" height="56">App<em>Rocha</em></span></h1>`:`<h1>${esc(c.nome)}</h1>`}<p>${dia}</p></div>${seg}</div>${body}
 ${ests.length>1?`<div class="phdots" aria-hidden="true">${ests.map(x=>`<i class="${x.id===e?.id?'on':''}"></i>`).join('')}</div>`:''}</div></section>`}
// horas de frio entre 0 e 7,2 °C (Couto, 1979: 500–550 h para a Rocha), da estação escolhida no topo do Painel
function frioBox(e){let F=null;try{F=frioData(e.id)}catch(_){}if(!F)return '';
 const hf=F.now.hf0,nec=necOf('hf0'),pct=Math.min(100,hf/nec*100),R_=F.cs.rows,l=R_[R_.length-1],inc=l.d===today()&&R_.length>1?l.hf0-R_[R_.length-2].hf0:null,fc=F.fc('hf0');
 const med=F.avgAt('hf0'),dif=med?hf-med.v:null;
 return `<a class="phb fr" href="#frio" title="Horas de frio entre 0 e 7,2 °C (Couto, 1979): ver todos os modelos"><span class="l">Horas de frio 0–7,2 °C</span>
 <b><span class="cu">${fn(hf,0)}</span> h <small>de ${fn(nec,0)}</small></b><span class="phbar" role="img" aria-label="${fn(pct,0)} % da necessidade"><i style="width:${pct.toFixed(1)}%"></i></span>
 <span class="s">${fn(pct,0)} % desde ${fdate(F.cs.from).slice(0,5)}${inc!=null?` · +${inc} h hoje`:''}${dif!=null?` · ${dif>=0?'+':'−'}${fn(Math.abs(dif),0)} h que a média`:''}${fc?.done?' · atingido':fc&&!fc.never&&!fc.wait&&fc.d?' · previsto ≈ '+fdate(fc.d).slice(0,5):''}</span></a>`}
function heroBind(){const h=$('#phero');if(!h)return;let x0=null,y0=null;
 h.addEventListener('pointerdown',e=>{if(e.target.closest('button,a'))return;x0=e.clientX;y0=e.clientY});
 h.addEventListener('pointerup',e=>{if(x0==null)return;const dx=e.clientX-x0,dy=e.clientY-y0;x0=null;if(Math.abs(dx)<50||Math.abs(dy)>Math.abs(dx))return;
  const ests=porNome(all('estacoes'));if(ests.length<2)return;const cur=ests.findIndex(x=>x.id===(AG.est||stationOf()?.id));AG.est=ests[(cur+(dx<0?1:-1)+ests.length)%ests.length].id;render()})}
// mostrador semicircular: verde até ao alerta, âmbar até ao grave, vermelho depois
function gauge(v,a,g,unit,lv){const mx=g*1.6,F=x=>Math.max(0,Math.min(1,x/mx)),P=f=>{const t=Math.PI*(1-f);return[(100+80*Math.cos(t)).toFixed(1),(100-80*Math.sin(t)).toFixed(1)]};
 const arc=(f0,f1,c)=>{const[a0,b0]=P(f0),[a1,b1]=P(f1);return `<path d="M${a0} ${b0} A80 80 0 0 1 ${a1} ${b1}" fill="none" stroke="${c}" stroke-width="16" stroke-linecap="butt"/>`};
 const ang=-90+180*F(v??0);
 return `<svg class="gauge" viewBox="0 0 200 136" role="img" aria-label="${v==null?'sem dados':fn(v,unit==='GH'?0:2)+' '+unit}">${arc(0,F(a),'var(--ok)')}${arc(F(a),F(g),'var(--amber)')}${arc(F(g),1,'var(--alert)')}
 ${v!=null?`<g class="nd" style="transform:rotate(${ang.toFixed(1)}deg)"><path d="M100 36 L105 100 L95 100 Z" fill="var(--ink)"/></g><circle cx="100" cy="100" r="9" fill="var(--ink)"/>`:''}
 <text x="100" y="133" text-anchor="middle" fill="${col(lv)}">${v==null?'–':fn(v,unit==='GH'?0:1)}</text></svg>`}
// previsão: escolher um dia e ver as horas
let PVD=0;
function pdayDet(){const p=PV(),el=$('#pdet');if(!p||!el)return;const i=Math.min(PVD,p.d.time.length-1),d=p.d.time[i],A=prevAnalysis(p)[i]||{};
 const ix=p.h.time.map((t,k)=>t.slice(0,10)===d?k:-1).filter(k=>k>=0);if(!ix.length){el.innerHTML='';return}
 const T=ix.map(k=>p.h.t[k]),R=ix.map(k=>p.h.p[k]||0),tmn=Math.min(...T)-1,tmx=Math.max(...T)+1,rmx=Math.max(4,...R),n=ix.length;
 const X=k=>(k+.5)*240/n,Y=t=>8+(1-(t-tmn)/(tmx-tmn||1))*70;
 const bars=R.map((r,k)=>r>0?`<rect x="${(k*240/n+.6).toFixed(2)}" y="${(100-r/rmx*40).toFixed(1)}" width="${(240/n-1.2).toFixed(2)}" height="${(r/rmx*40).toFixed(1)}" fill="var(--blue)" opacity=".55" class="pdbar" style="animation-delay:${(.25+k*.015).toFixed(3)}s"/>`:'').join('');
 const win=(A.blocos||[]).map(b=>{const k0=ix.findIndex(k=>+p.h.time[k].slice(11,13)===b[0]),k1=ix.findIndex(k=>+p.h.time[k].slice(11,13)===b[1]);return k0<0||k1<0?'':`<rect x="${(k0*240/n).toFixed(1)}" y="0" width="${((k1-k0+1)*240/n).toFixed(1)}" height="100" fill="var(--ok)" opacity=".1"/>`}).join('');
 const lbl=[0,3,6,9,12,15,18,21].map(h=>{const k=ix.findIndex(q=>+p.h.time[q].slice(11,13)===h);return `<span>${pad(h)}h<br><b style="color:var(--ink)">${k>=0?fn(T[k],0)+'°':''}</b></span>`}).join('');
 const dn_=i===0?'Hoje':i===1?'Amanhã':pd(d).toLocaleDateString('pt-PT',{weekday:'long',day:'numeric',month:'long'});
 el.innerHTML=`<div class="pdet"><div class="pdh"><h3>${dn_.replace(/^./,x=>x.toUpperCase())} · ${WTXT(p.d.wc[i])}</h3><span class="note" style="margin:0">nascer ${esc(p.d.sr[i]||'')} · pôr do sol ${esc(p.d.ss[i]||'')}</span></div>
 <svg class="pdsvg" viewBox="0 0 240 100" preserveAspectRatio="none" aria-hidden="true">${win}${bars}<polyline points="${T.map((t,k)=>X(k).toFixed(1)+','+Y(t).toFixed(1)).join(' ')}" fill="none" stroke="var(--alert)" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>
 <div class="pdx">${lbl}</div>
 <div class="pdk"><span><i class="dot" style="display:inline-block;background:var(--alert);margin:0 4px 0 0;vertical-align:middle"></i>Temperatura</span><span><i class="dot" style="display:inline-block;background:var(--blue);margin:0 4px 0 0;vertical-align:middle"></i>Chuva <b>${fn(p.d.p[i],1)} mm</b> (${p.d.pp[i]??0} %)</span><span>Rajada máx. <b>${fn(p.d.g[i],0)} km/h</b></span><span>Humectação <b>${A.wet??0} h</b></span>
 <span>Janelas de tratamento: ${(A.blocos||[]).length?A.blocos.map(b=>`<span class="tag t0">${pad(b[0])}–${pad(b[1]+1)} h</span>`).join(' '):'<b>nenhuma</b>'}</span>${A.geada?`<span class="tag t2">Geada ${A.geada} h</span>`:''}</div></div>`}
function pdayBind(){document.querySelectorAll('[data-pday]').forEach(b=>b.onclick=()=>{PVD=+b.dataset.pday;document.querySelectorAll('[data-pday]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)});pdayDet()});pdayDet()}
// números que sobem ao abrir uma página
function countUp(root){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const re=/-?\d{1,3}(?:[\s  .]\d{3})*(?:,\d+)?|-?\d+(?:,\d+)?/;
 root.querySelectorAll('.kpi .v,.cu,.stbig').forEach(el=>{const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let t;while((t=w.nextNode())&&!re.test(t.data));if(!t)return;
  const m=t.data.match(re),raw=m[0],v=parseFloat(raw.replace(/[\s  .]/g,'').replace(',','.'));if(!isFinite(v)||Math.abs(v)<1.5)return;
  const dec=(raw.split(',')[1]||'').length,pre=t.data.slice(0,m.index),post=t.data.slice(m.index+raw.length),t0=performance.now(),D=900;
  const step=now=>{const k=Math.min(1,(now-t0)/D),e=1-Math.pow(1-k,3);t.data=pre+(v*e).toLocaleString('pt-PT',{minimumFractionDigits:dec,maximumFractionDigits:dec})+post;if(k<1)requestAnimationFrame(step);else t.data=pre+raw+post};
  requestAnimationFrame(step)})}
let animR=null;
function animIn(r){if(r===animR)return;animR=r;const m=$('#main');m.classList.remove('vin');void m.offsetWidth;m.classList.add('vin');countUp(m);const t=++animT;setTimeout(()=>{if(t===animT)m.classList.remove('vin')},1300)}
let animT=0;
/* ---------- Tempo atual das estações (config/agora, escrito pela sincronização Ecowitt) ---------- */
const AG={est:null};
const CARD=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSO','SO','OSO','O','ONO','NO','NNO'],cardOf=d=>d==null?'':CARD[Math.round(((+d%360)+360)%360/22.5)%16];
function agoraOf(e){const A=S.config.get('agora'),o=A?.[e.id];
 if(o&&o.ts&&o.dia===today())return{...o,src:'live'};
 const n=nowOf(e);if(!n)return null;// sem leitura de hoje: última hora registada
 return{t:n.t,hr:n.hr,chuvaDia:n.chuva,tmax:n.tmax,tmin:n.tmin,v:n.v,ts:n.hora?+new Date(n.d.data+'T'+n.hora):null,src:'hora',dia:n.d.data}}
function agoraCard(){
 const ests=all('estacoes');if(!ests.length)return '';
 const e=ests.find(x=>x.id===AG.est)||stationOf()||ests[0],o=agoraOf(e);
 const ms=o?.ts?o.ts*(o.src==='live'?1000:1):null,hhT=ms?new Date(ms).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}):'',agoM=ms?Math.round((Date.now()-ms)/60000):null;
 const agoTx=agoM==null?'':agoM<60?`há ${Math.max(0,agoM)} min`:`há ${Math.floor(agoM/60)} h${agoM%60?' '+String(agoM%60).padStart(2,'0')+' min':''}`;
 const quando=ms?`<span class="agq${agoM>150?' old':''}">Medido às <b>${hhT}</b>${o.dia&&o.dia!==today()?' de '+fdate(o.dia):''} · ${agoTx}</span>`:'';
 const seg=ests.length>1?`<div class="seg" role="tablist" aria-label="Estação">${porNome(ests).map(x=>`<button class="${x.id===e.id?'on':''}" data-agest="${esc(x.id)}" role="tab" aria-selected="${x.id===e.id}">${esc(x.nome||x.id)}</button>`).join('')}</div>`:'';
 const head=`<div class="row" style="justify-content:space-between;align-items:center"><div><h2 style="margin:0">Agora nas estações</h2><p class="note" style="margin:2px 0 0">${esc(e.nome||e.id)}</p>${quando}</div>${seg}</div>`;
 if(!o)return `<div class="card ag">${head}<p class="note">Ainda não há leituras desta estação.</p></div>`;
 const ago=o.ts?Math.round((Date.now()-o.ts*(o.src==='live'?1000:1))/60000):null,old=ago!=null&&ago>150;
 const hh=o.ts?new Date(o.ts*(o.src==='live'?1000:1)).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}):'';
 const agoT=ago==null?'':ago<60?`há ${Math.max(0,ago)} min`:`há ${Math.floor(ago/60)} h ${ago%60?String(ago%60).padStart(2,'0')+' min':''}`;
 const dir=o.dir!=null?`<svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="var(--line)" stroke-width="2"/><text x="24" y="9" text-anchor="middle" font-size="7" fill="var(--mute)">N</text><g transform="rotate(${(+o.dir+180)%360} 24 24)"><path d="M24 10 L30 30 L24 26 L18 30 Z" fill="var(--pear)" stroke="#1f4a2c" stroke-width="1.5" stroke-linejoin="round"/></g></svg>`:'';
 const chuva=o.chuvaTaxa>0?`<span class="tag t1">a chover ${fn(o.chuvaTaxa,1)} mm/h</span>`:'';
 const box=(l,v,s_)=>`<div class="agb"><span class="l">${l}</span><b>${v}</b>${s_?`<span class="s">${s_}</span>`:''}</div>`;
 return `<div class="card ag">${head}
 <div class="agw"><div class="agt"><div class="agT">${o.t!=null?fn(o.t,1)+'<small>°C</small>':'–'}</div><div class="note" style="margin:0">${o.sens!=null&&Math.abs(o.sens-o.t)>=1?'sensação '+fn(o.sens,0)+' °C · ':''}${o.orv!=null?'orvalho '+fn(o.orv,1)+' °C':''}</div></div>
 <div class="agg">${box('Humidade',o.hr!=null?fn(o.hr,0)+' %':'–','')}
  ${box('Chuva hoje',o.chuvaDia!=null?fn(o.chuvaDia,1)+' mm':'–',chuva||(o.chuva1h?fn(o.chuva1h,1)+' mm na última hora':''))}
  ${box('Máx. / mín. hoje',`${o.tmax!=null?fn(o.tmax,1):'–'}° / ${o.tmin!=null?fn(o.tmin,1):'–'}°`,o.tmaxH?`máx. às ${esc(o.tmaxH)} · mín. às ${esc(o.tminH||'')}`:'')}
  <div class="agb agv">${dir}<div><span class="l">Vento</span><b>${o.v!=null?fn(o.v,0)+' km/h':'–'}${o.dir!=null?' '+cardOf(o.dir):''}</b><span class="s">${o.raj!=null?'rajada '+fn(o.raj,0)+' km/h':''}${o.rajMax!=null?' · máx. hoje '+fn(o.rajMax,0):''}${o.dir!=null?' · '+fn(o.dir,0)+'°':''}</span></div></div></div></div>
 <p class="note" style="margin:10px 0 0">${o.src==='live'?'Leitura direta da estação (Ecowitt)':'Sem leitura direta de hoje: último registo horário'}${old?' · <b>desatualizado</b>':''} · nova medição de hora a hora${e.wu?` · ao minuto: <a href="https://www.wunderground.com/dashboard/pws/${encodeURIComponent(e.wu)}" target="_blank" rel="noopener">Weather Underground ↗</a>`:''}</p></div>`}
function prevCard(){
 const p=PV();if(!p)return `<div class="card sec"><h2>Previsão · Póvoa (Cadaval)</h2><p class="note">A previsão chega com a próxima sincronização.</p></div>`;
 const A=prevAnalysis(p),al=prevAlerts(p,A);
 return `<div class="card sec"><div class="row" style="justify-content:space-between"><div><h2>Previsão · ${esc(p.local)}</h2><p class="note" style="margin:2px 0 0">Próximos 7 dias · atualizada ${esc(updTxt(p))}</p></div><a href="#previsao" class="btn sm p">Previsão detalhada</a></div>
 ${prevStrip(p,true)}
 <div class="row" style="margin-top:12px;gap:8px">${al.map(([n,t,s_])=>`<span class="tag t${n}" style="white-space:normal;font-weight:500;padding:6px 10px"><b>${t}</b> · ${esc(s_)}</span>`).join('')}</div></div>`;
}
function vPrev(){
 const p=PV();const head=`<div class="top"><div><h1>Previsão do tempo</h1><p>${p?esc(p.local)+' · '+fn(p.lat,3)+' N, '+fn(Math.abs(p.lon),3)+' O':'Póvoa (Cadaval)'}</p></div></div>`;
 if(!p)return head+emptyBox('Sem previsão','A previsão é atualizada com a sincronização automática (a cada 2 horas).','');
 const A=prevAnalysis(p),al=prevAlerts(p,A),top=al.filter(a=>a[0]>=1)[0];
 const mods=Object.entries(p.mod||{}).filter(([k,v])=>v&&Array.isArray(v.p));
 return head+`
 <div class="hero" style="grid-template-columns:minmax(0,1fr)"><div><div style="opacity:.8;font-size:14px">Hoje · ${WTXT(p.d.wc[0])} · nascer do sol ${esc(p.d.sr[0])} · pôr do sol ${esc(p.d.ss[0])}</div>
  <h1 style="margin-top:8px">${top?esc(top[1]+' · '+top[2].split(':')[0]):'Semana sem avisos para o pomar'}</h1>
  <div class="kp" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr))"><div><b>${fn(sum(p.d.p),0)} mm</b><span>Chuva prevista em 7 dias</span></div><div><b>${fn(Math.min(...p.d.tmin),0)}° / ${fn(Math.max(...p.d.tmax),0)}°</b><span>Mínima e máxima da semana</span></div><div><b>${fn(sum(p.d.et0),0)} mm</b><span>ET₀ prevista</span></div><div><b>${sum(A.map(D=>D.blocos.reduce((a,b)=>a+b[1]-b[0]+1,0)))} h</b><span>Horas favoráveis a tratamentos</span></div></div></div></div>
 <div class="card">${prevStrip(p,false)}</div>
 <div class="card sec"><h2>Avisos para o pomar</h2><div class="alerts" style="margin-top:12px">${al.map(([n,t,s_])=>`<div class="al"><i class="dot" style="background:${col(n)}"></i><div><b>${t}</b><span>${esc(s_)}</span></div></div>`).join('')}</div></div>
 <div class="card sec"><h2>Hora a hora: temperatura e chuva</h2><div class="chart" style="height:220px"><canvas id="chPv1" aria-label="Temperatura prevista"></canvas></div><div class="chart" style="height:110px"><canvas id="chPv1R" aria-label="Chuva prevista"></canvas></div></div>
 <div class="card sec"><h2>Humidade e folha molhada</h2><p class="note">A probabilidade de folha molhada e a humidade alimentam a previsão de pedrado.</p><div class="chart" style="height:240px"><canvas id="chPv2"></canvas></div></div>
 <div class="card sec"><h2>Janelas de tratamento e risco por dia</h2><p class="note">Janela favorável: entre as 6 h e as 21 h, 5–25 °C, vento &lt; 15 km/h, rajadas &lt; 30 km/h e sem chuva (probabilidade &lt; 30 %) nas 4 horas seguintes.</p>
 <div class="scroll"><table class="stack"><thead><tr><th>Dia</th><th>Janelas favoráveis</th><th class="n">Humectação</th><th>Pedrado</th><th class="n">Geada</th><th class="n">ET₀</th></tr></thead><tbody>${p.d.time.map((t,i)=>{const D=A[i];return `<tr><td><b>${pd(t).toLocaleDateString('pt-PT',{weekday:'short',day:'2-digit',month:'2-digit'})}</b></td><td>${D.blocos.length?D.blocos.map(b=>`<span class="tag t0" style="margin:2px">${pad(b[0])}–${pad(b[1]+1)} h</span>`).join(''):'<span class="note" style="margin:0">nenhuma</span>'}</td><td class="n">${D.wet} h</td><td><span class="tag ${D.ped>=2?'t2':D.ped?'t1':'t0'}">${LV[D.ped]}</span></td><td class="n">${D.geada?`<span class="tag t2">${D.geada} h</span>`:'–'}</td><td class="n">${fn(p.d.et0[i],1)} mm</td></tr>`}).join('')}</tbody></table></div></div>
 ${mods.length?`<div class="card sec"><h2>Comparação entre modelos</h2><p class="note">Chuva diária (mm) e máximas/mínimas de cada modelo. Quando os modelos divergem, a previsão é mais incerta.</p>
 <div class="scroll"><table><thead><tr><th>Modelo</th>${p.d.time.map(t=>`<th class="n">${pd(t).toLocaleDateString('pt-PT',{weekday:'short',day:'2-digit'})}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>
 ${mods.map(([k,v])=>`<tr><td><b>${esc(k)}</b></td>${v.p.map((x,i)=>`<td class="n">${fn(x,1)}<br><span class="note" style="margin:0">${fn(v.tmax?.[i],0)}°/${fn(v.tmin?.[i],0)}°</span></td>`).join('')}<td class="n"><b>${fn(sum(v.p),0)} mm</b></td></tr>`).join('')}
 <tr><td><b>Diferença</b></td>${p.d.time.map((t,i)=>{const xs=mods.map(([k,v])=>v.p[i]).filter(x=>x!=null);const dlt=xs.length?Math.max(...xs)-Math.min(...xs):0;return `<td class="n"><span class="tag ${dlt>=5?'t2':dlt>=2?'t1':'t0'}">${fn(dlt,1)}</span></td>`}).join('')}<td></td></tr></tbody></table></div></div>`:''}
 <p class="note">Fonte: ${esc(p.fonte)} · atualizada ${esc(updTxt(p))}. Pode passar a usar a Meteoblue com uma chave de API.</p>`;
}
export {nowOf,PN,prevDays,riscos,last24,perStats,vPainel,heroBg,heroCard,frioBox,heroBind,gauge,PVD,pdayDet,pdayBind,countUp,animR,animIn,AG,CARD,cardOf,agoraOf,agoraCard,prevCard,vPrev};
