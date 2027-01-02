import {$,MOD,PARADO,horaLida,addD,det,esc,etq,fdate,fn,num,pad,pd,sum,today,year} from './util.js';
import {S,all,cfg,days,lastDay,stationOf,wet} from './dados.js';
import {PRIORIDADES,aVista,destaques,fotoPainel,fasePainel,tempoCompacto,faixaEpoca} from './epocas.js';
import {fen,fenObs,INCUB,LV,P,alertsFor,col,confObs,dhDay,et0,lembretes,models,riskCalCard,stemIdx} from './modelos.js';
import {alertCard,alertOn,treatAlerts} from './alertas.js';
import {MPP,ORTO,aReal,geoOf,mCol,mParcs,mapBounds,o2px,polys} from './parcelas.js';
import {seasonStart,setMetEst,setMetDia,setFrEst,setFrMod,PV,WTXT,fcTxt,frioData,necOf,prevAlerts,prevAnalysis,prevStrip,updTxt} from './meteo.js';
import {openFrase} from './frase.js';
import {resumoDia} from './dia.js';
import {REDE,emptyBox,pname,render} from './main.js';
import {faltaPlaneado,stockBaixo} from './stock.js';
import {ondeTxt} from './registos.js';
import {isAtivos,isFalta} from './tratamentos.js';
/* ---------- Painel ---------- */
// equipamentos com inspeção, seguro ou revisão a caducar nos próximos 30 dias (ou já caducados)
// A estação escolhida nas Definições é a base de tudo o que a app calcula: modelos, horas de frio,
// previsão. Quando ela se cala, os dias passam a ser estimativa do ERA5 e os cartões continuam a
// aparecer como se nada fosse — a MeteoPóvoa esteve dois dias morta sem ninguém dar por isso. A app
// não troca de estação sozinha (a escolha é do produtor): avisa que a outra está a medir e leva às
// Definições. O sinal é o do tempo atual: o config/agora guarda a última leitura válida com a sua hora, e uma
// estação que tenha ficado para trás da resposta mais recente em mais de 2 h está calada.
const estViva=id=>{const A=S.config.get('agora'),o=A?.[id];if(!o?.ts)return false;
 // com as duas caladas a resposta mais recente também envelhece: aí conta o relógio, porque a falha ficou registada
 const falhou=(A.erros||[]).some(x=>x.startsWith(id+':'));return (falhou?Date.now():Date.parse(A.lido))/1000-o.ts<=7200};
function estAviso(){
 const e=stationOf();if(!e||estViva(e.id))return[];
 const viva=all('estacoes').find(x=>x.id!==e.id&&estViva(x.id));
 const ult=lastDay(e.id);
 return[[`<b>${esc(e.nome||e.id)}</b> · não está a responder${viva?` — a ${esc(viva.nome||viva.id)} está a medir`:''}`,
  viva?'trocar':(ult?'desde '+fdate(ult):'sem dados'),'definicoes','t2']];
}
const eqAvisos=()=>all('equipamentos').flatMap(x=>[['ipp','inspeção'],['seguro','seguro'],['revisao','revisão']].filter(([k])=>x[k]&&x[k]<=addD(today(),30)).map(([k,l])=>[x,l,x[k]])).sort((a,b)=>a[2]<b[2]?-1:1);
function nowOf(est){
 const d=all('meteo').filter(x=>x.est===est.id).sort((a,b)=>a.data<b.data?1:-1)[0];if(!d)return null;
 const h=(d.h||[]).filter(Boolean);const lh=h[h.length-1];
 return{d,t:lh?.t??d.tmed,hr:lh?.hr??d.hr,hora:lh?pad(lh.h)+':00':null,chuva:d.chuva,tmin:d.tmin,tmax:d.tmax,v:lh?.v};
}
const PN={per:'24h',est:null};
const porNome=L=>[...L].sort((a,b)=>String(a.nome||a.id).localeCompare(String(b.nome||b.id),'pt'));
// dias previstos convertidos para o formato das leituras (para aplicar os mesmos modelos)
function prevDays(){const p=PV();if(!p)return[];return p.d.time.map((dt,i)=>{const h=[];p.h.time.forEach((t,k)=>{if(t.slice(0,10)===dt)h.push({h:+t.slice(11,13),t:p.h.t[k],hr:p.h.hr[k],p:p.h.p[k],w:p.h.lw?.[k]!=null?(p.h.lw[k]>=50?100:0):null,v:p.h.w?.[k],g:p.h.g?.[k],rad:p.h.rad?.[k]})});return{data:dt,h,tmax:p.d.tmax[i],tmin:p.d.tmin[i],tmed:(p.d.tmax[i]+p.d.tmin[i])/2}}).filter(d=>d.data>=today())}
function riscos(M){const pv=prevDays(),s=P.stemph,f=P.fogo;
 const obsS=M.ok?M.stem.map(x=>x.i):[],obsF=M.ok?M.dh:[];
 const fS=pv.map(stemIdx),fF=pv.map(dhDay);
 const roll=(arr,n,i)=>sum(arr.slice(Math.max(0,i-n+1),i+1));
 const allS=[...obsS,...fS],allF=[...obsF,...fF],o=obsS.length;
 const stemPrev=pv.map((d,j)=>({d:d.data,v:roll(allS,s.acum,o+j)})),fogoPrev=pv.map((d,j)=>({d:d.data,v:roll(allF,f.dias,o+j)}));
 const sl=M.stemLim||{a:s.alerta,g:s.grave};
 const lvS=v=>v>=sl.g?2:v>=sl.a?1:0,L=f.lim,lvF=v=>v>=L[2]?2:v>=L[1]?1:0;
 return{stem:{a:sl.a,g:sl.g,v:M.ok?M.stemAc[M.stemAc.length-1]||0:null,hist:M.ok?M.stem.slice(-14).map((x,i,a)=>({d:x.d,v:M.stemAc[M.stemAc.length-a.length+i]})):[],prev:stemPrev,lv:lvS},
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
 const dia=new Date().toLocaleDateString('pt-PT',{weekday:'long',day:'numeric',month:'long'});
 const plan=all('trabalhos').filter(t=>t.estado==='Planeado').sort((a,b)=>a.data<b.data?-1:1);
 const isAt=isAtivos(),isPor=isAt.filter(l=>l.falta),isCo=isAt.filter(l=>!l.falta),ondeIS=l=>l.ids.length&&l.ids.length<all('parcelas').length?' · '+esc(l.ids.map(pname).join(', ')):'';
 const recent=[...all('tratamentos').map(x=>({...x,_m:'Tratamento',_d:x.produto})),...all('fertirrega').map(x=>({...x,_m:'Fertirrega',_d:x.adubo})),...all('regas').map(x=>({...x,_m:'Rega',_d:(x.mm?fn(x.mm)+' mm':fn(x.horas)+' h')})),...all('adubacoes').map(x=>({...x,_m:'Adubação',_d:x.adubo})),...all('trabalhos').filter(t=>t.estado!=='Planeado').map(x=>({...x,_m:'Trabalho',_d:x.tipo})),...all('registos').map(x=>({...x,_m:'Observação',_d:x.alvo&&x.alvo!=='—'?x.alvo:x.estado}))].sort((a,b)=>a.data<b.data?1:-1).slice(0,6);
 const RK=riscos(M),dn=d=>d===today()?'Hoje':d===addD(today(),1)?'Amanhã':pd(d).toLocaleDateString('pt-PT',{weekday:'short'}).replace('.','');
 const sy=S.config.get('sync');const lastSync=sy?Object.values(sy).map(x=>x&&x.last).filter(Boolean).sort().pop():null;
 const ped=M.ok?M.ped.slice(-3).reduce((m,x)=>x.n>m.n?x:m,{n:0}):null;
 const bal=M.ok?Math.max(0,M.etc7-M.chuva7*0.8):null;
 // resumo: o essencial, cada bloco leva à página com o detalhe
 // riscos: os mesmos estados da página Modelos (alertsFor), com uma frase curta
 const curta=t=>{t=String(t||'').split(/\s[·(]|\.\s/)[0];return t.length>70?t.slice(0,68)+'…':t};
 const rk=al.map(a=>['modelos',a.t,a.n===9?'Inativo':a.n>=2?'Risco alto':a.n===1?'Atenção':'Baixo',a.n===9?'Fora de época · '+((String(a.s).match(/\(([^)]*)\)/)||[])[1]||'').replace(/^conta-se /,''):curta(a.s),a.n===9?9:Math.min(a.n,2)]);
 const prox=[...plan.filter(t=>t.data>addD(today(),7)).slice(0,3).map(t=>[`<b>${esc(t.tipo)}</b> · ${esc(ondeTxt(t))}`,fdate(t.data),'trabalhos','t1']),
  ...isPor.slice(0,3).map(l=>[`<b>${esc(l.p.nome)}</b> · intervalo de segurança${ondeIS(l)}`,isFalta([l]),'tratamentos','t2']),
  ...(isPor.length>3?[[`<b>Mais ${isPor.length-3}</b> com o intervalo de segurança por confirmar`,'ver','tratamentos','t2']]:[]),
  ...isCo.slice(0,3).map(l=>[`<b>${esc(l.p.nome)}</b> · intervalo de segurança${ondeIS(l)}`,'até '+fdate(l.fim),'tratamentos','t2']),
  ...estAviso(),
  ...all('equipamentos').filter(x=>num(x.revh)!=null&&num(x.horas)!=null&&num(x.horas)>=num(x.revh)-20).slice(0,3).map(x=>{const f=num(x.revh)-num(x.horas);return[`<b>${esc(x.nome)}</b> · revisão às ${fn(num(x.revh),0)} h`,f>0?'faltam '+fn(f,0)+' h':f<0?'passaram '+fn(-f,0)+' h':'é agora','equipamentos',f>0?'t1':'t2']}),
  ...eqAvisos().slice(0,3).map(([x,l,d])=>[`<b>${esc(x.nome)}</b> · ${l} ${d<today()?'caducou':'caduca'}`,fdate(d),'equipamentos',d<today()?'t2':'t1']),
  ...seguro(()=>faltaPlaneado().filter(r=>r.falta).slice(0,3).map(r=>[`<b>${esc(r.nome)}</b> · não chega para o que está planeado`,`faltam ${fn(r.falta,r.falta<10?2:1)} ${r.u}`,'stock','t2']),'stock')||[],
  ...stockBaixo().slice(0,3).map(r=>[`<b>${esc(r.nome)}</b> · stock ${r.estado===2?'acabou':'baixo'} (${fn(Math.max(0,r.q),1)} ${r.u})`,r.estado===2?'comprar':'pouco','stock',r.estado===2?'t2':'t1'])];
 const ativos=alertOn();
 const fase=seguro(faseHoje,'prioridades')?.id??0,pri=PRIORIDADES[fase];
 // na colheita, o que ainda está em intervalo de segurança vem antes do resto
 if(fase===3)prox.sort((a,b)=>(b[2]==='tratamentos')-(a[2]==='tratamentos'));
 const aviso=rk.some(x=>x[4]===1||x[4]===2);
 const blocos={
 epoca:()=>seguro(destaquePainel,'epoca'),
 previsao:prevCard,
 riscos:()=>`<div class="row" style="justify-content:space-between;align-items:center;margin:22px 0 10px"><h2 class="sec-h" style="margin:0">Riscos</h2><a class="btn sm" href="#modelos">Ver modelos e calendário</a></div>
 <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">${rk.map(([h,l,v,s_,lv])=>`<a class="card tile kpi" href="#${h}"><div class="row" style="justify-content:space-between"><span class="l">${l}</span>${lv!=null?`<i class="dot" style="background:${col(lv)};margin:0"></i>`:''}</div><div class="v">${v}</div><div class="s">${s_}</div></a>`).join('')}</div>`,
 agenda:()=>`<div class="card sec"><div class="row" style="justify-content:space-between"><h2>Próximos dias no pomar</h2><a class="btn sm" href="#caderno">Caderno de campo</a></div>
  ${prox.length?`<div class="steps" style="margin-top:12px">${prox.map(([t,d,h,c_])=>`<a class="step" href="#${h}" style="text-decoration:none;color:inherit"><span>${t}</span><span class="tag ${c_}">${d}</span></a>`).join('')}</div>`:'<p class="note">Sem trabalhos planeados nem intervalos de segurança a decorrer.</p>'}
  <div class="row" style="margin-top:12px;gap:6px">${pri.novos.map(k=>`<button class="btn sm" data-new="${k}">+ ${MOD[k].sing}</button>`).join('')}<a class="btn sm" href="#stock">Ver stock</a></div></div>`};
 return `${heroCard()}
 ${resumoDia(REDE.n,ativos?treatAlerts().length:0)}
 ${ativos?`<div id="alCard">${alertCard()}</div>`:''}
 <div id="pHoje"></div>
 ${lembCard()}
 ${ativos?'':alertCard()}
 ${pri.ordem.filter(k=>aVista(k,aviso)).map(k=>blocos[k]()).join('\n')}
 ${det('painelMais','Ver mais',`${pri.ordem.filter(k=>!aVista(k,aviso)).map(k=>blocos[k]()).join('\n')}<div id="pRec"></div>`,(aviso?'época':'época, riscos')+' e últimos registos')}`;
}

/* ---------- Lembretes de observação ---------- */
// Depois de uma infeção, o modelo só se confirma indo ver. Aqui fica o que está à espera de confirmação.
function lembCard(){
 const est=stationOf();let L0=[];try{L0=lembretes(est)}catch(e){console.error(e)}
 if(!L0.length)return '';
 // uma ida ao pomar responde a todas as infeções da mesma doença: um cartão por doença, com a mais forte à frente
 const L=[...L0.reduce((m,a)=>m.set(a.k,[...(m.get(a.k)||[]),a]),new Map()).values()];
 const dn=d=>d===today()?'hoje':d===addD(today(),-1)?'ontem':fdate(d).slice(0,5);
 return `<div class="card alc"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">Ir ver no pomar <span class="alnum">${L.length}</span></h2><a class="btn sm" href="#registos">Observações</a></div>
 ${(I=>`<div class="all">${I.slice(0,2).join('')}</div>${I.length>2?`<details class="mais lembMais"><summary>Ver mais ${I.length-2}</summary><div class="all">${I.slice(2).join('')}</div></details>`:''}`)(L.map(G=>{const a=G[0],quando=x=>fdate(x.ini).slice(0,5)+(x.fim!==x.ini?' a '+fdate(x.fim).slice(0,5):''),lista=G.map(quando).join(' e ');
  const nota=`Confirmar ${G.length>1?'as infeções':'a infeção'} de ${a.nome.toLowerCase()} de ${G.map(x=>fdate(x.ini)+(x.fim!==x.ini?' a '+fdate(x.fim):'')).join(' e ')}.`;
  const ver={ped:'manchas escuras nas folhas e nos frutos',stem:'manchas castanhas nas folhas e nos frutos',fogo:'rebentos secos, como queimados'}[a.k];
  return `<div class="alr n${a.lv===2?1:0}"><span class="ali t${a.lv===2?1:0}"><svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg></span>
  <div class="alt"><b>${a.nome}: ir ver ao pomar</b><span>Procure ${ver}. Diga o que viu, mesmo que esteja limpo.</span><details class="mais"><summary>Porquê</summary><p>O tempo foi favorável à doença em ${lista}${a.lv===2?', com infeção forte':''}. É agora que os sintomas se devem ver${a.k==='fogo'&&a.sint?`, desde ${dn(a.sint)}`:`, de ${dn(G.map(x=>x.de).sort()[0])} a ${dn(G.map(x=>x.ate).sort().pop())}`}.</p></details></div>
  <div class="albt">
   <button class="btn sm p" data-lbalvo="${esc(a.alvo)}" data-lbnota="${esc(nota)}">Registar</button>
   <button class="btn sm" data-lbalvo="${esc(a.alvo)}" data-lbniv="0" data-lbnota="${esc(nota+' Sem sintomas.')}">Está limpo</button>
   <button class="btn sm" data-lbx="${esc(G.map(x=>x.key).join(' '))}" aria-label="Dispensar este lembrete" title="Dispensar">×</button></div></div>`}))}
</div>`}
// Acerto dos modelos com o que se viu no pomar (página Modelos)
function confCard(){
 const est=stationOf(),y=String(new Date().getFullYear());let R=[];try{R=confObs(est,y)}catch(e){console.error(e)}
 const tot=R.reduce((a,x)=>a+x.n,0);
 if(!tot)return `<div class="card"><h2>Acerto dos modelos</h2><p class="note">Ainda não há infeções de ${y} com a janela de sintomas fechada. À medida que forem aparecendo, a app pede-lhe para ir ver e conta aqui quantas se confirmaram.</p></div>`;
 return `<div class="card"><h2>Acerto dos modelos em ${y}</h2>
 <p class="note">De cada infeção assinalada, o que se viu depois no pomar. É isto que diz se os limiares estão certos para a Póvoa — e o "estava limpo" conta tanto como o "vi".</p>
 <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));margin-top:10px">
 ${R.filter(x=>x.n).map(x=>`<div class="card tile kpi"><span class="l">${x.nome}</span>
  <div class="v">${x.sim} <small style="font-size:16px;color:var(--mute)">de ${x.n}</small></div>
  <span class="s" style="display:block">${x.sim+x.limpo?`com sintomas${x.limpo?` · ${x.limpo} sem nada`:''}`:'ainda sem resposta'}${x.por?` · ${x.por} por ver`:''}</span></div>`).join('')}</div>
 <p class="note" style="margin:10px 0 0">Conta só as infeções cuja janela de sintomas já fechou. "Por ver" são as que ficaram sem resposta — essas não dizem nada ao modelo.</p></div>`}
/* ---------- novo design: faixa do painel, mostradores, previsão por dia, animações ---------- */
function heroBg(){
 const W2=ORTO.w/2,H2=ORTO.h/2;let[x0,y0,x1,y1]=mapBounds().map(v=>v/2);
 const cx=(x0+x1)/2,cy=(y0+y1)/2,w=Math.max(x1-x0,260)*1.25,h=Math.max(y1-y0,200)*1.15;x0=cx-w*.35;x1=cx+w*.65;y0=cy-h/2;y1=cy+h/2;
 const pth=r=>'M'+r.map(([a,b])=>o2px(a,b).map(v=>(v/2).toFixed(1)).join(' ')).join('L')+'Z';
 const ps=mParcs().map(p=>{const g=geoOf(p);if(g)return `<path d="${polys(g).map(pl=>pl.map(pth).join('')).join('')}" fill="${mCol(p)}" fill-opacity=".22" stroke="${mCol(p)}" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  if(p.lat==null)return '';const[x,y]=o2px(+p.lon,+p.lat).map(v=>v/2);return `<circle cx="${x}" cy="${y}" r="${(Math.sqrt(Math.max(+p.area||.1,.02)*1e4/Math.PI)/MPP/2).toFixed(1)}" fill="${mCol(p)}" fill-opacity=".2" stroke="${mCol(p)}" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/>`}).join('');
 return `<svg viewBox="${x0.toFixed(0)} ${y0.toFixed(0)} ${(x1-x0).toFixed(0)} ${(y1-y0).toFixed(0)}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="drift"><image href="${ORTO.sm}" x="0" y="0" width="${W2}" height="${H2}"/>${ps}</g></svg>`}
function estDoPainel(){
 return all('estacoes').find(e=>e.id===AG.est)||stationOf()||all('estacoes')[0];
}
function marcosPainel(y){
 const marcos={obs:{},frio:seasonStart(y)};
 for(const k of ['pv','fi','pf','ff','col']){
  marcos[k]=fen(k,y);
  marcos.obs[k]=fenObs(k,y);
 }
 return marcos;
}
const faseHoje=()=>fasePainel(today(),marcosPainel(+today().slice(0,4)),all('producoes'));
function heroCard(){
 const hoje=today();
 const foto=seguro(()=>fotoPainel(hoje,faseHoje()),"fotografia")||"inverno";
 const e=estDoPainel(),o=e?agoraOf(e):null;
 const ms=o?.ts?o.ts*(o.src==='live'?1000:1):null;
 return tempoCompacto({
  hoje,foto,nome:cfg().nome,estacoes:porNome(all('estacoes')),est:e,o,
  hora:ms?new Date(ms).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}):'',
  idade:ms?Math.round((Date.now()-ms)/60000):null,direcao:o?.dir!=null?cardOf(o.dir):'',
  logo:'img/logo.png',icone:'img/icon.png',origem:o?.src==='live'?'Ecowitt':'Último registo horário',
  urlWU:e?.wu?'https://www.wunderground.com/dashboard/pws/'+encodeURIComponent(e.wu):''
 });
}
// O Painel é uma só template string: um erro numa faixa deitava abaixo o Painel inteiro. Aqui a faixa
// da época falha sozinha (fica vazia e o erro vai para a consola) e o resto continua.
function seguro(f,nome){try{return f()}catch(e){console.error('Painel · '+nome,e);return ''}}
function destaquePainel(){
 const hoje=today(),y=+hoje.slice(0,4),e=estDoPainel(),o=e?agoraOf(e):null;
 const marcos=marcosPainel(y);
 const meteo=e?days(e.id,addD(hoje,-6),hoje):[];
 // A leitura direta substitui o parcial do próprio dia, sem somar a chuva em duplicado.
 if(o?.src==='live'&&o.dia===hoje&&o.chuvaDia!=null&&o.chuvaDia!=='')
  meteo.push({data:hoje,chuva:o.chuvaDia});
 const ctx={hoje,marcos,meteo,parcela:pname,nParcelas:all('parcelas').length,
  producoes:all('producoes'),registos:all('registos'),regas:all('regas'),
  trabalhos:all('trabalhos'),calibres:all('calibres')};
 const fase=fasePainel(hoje,marcos,ctx.producoes);
 if(fase.id===0&&e){
  const F=frioData(e.id);
  if(F?.cs.from===seasonStart(hoje<marcos.frio?y-1:y)&&F.cs.nh>0&&F.now.d<=hoje){
   ctx.frio=F.now.hf0;
   ctx.necessidade=necOf('hf0');
   if(F.miss||F.now.d<addD(hoje,-1))ctx.frioParcial=F.now.d;
   else ctx.media=F.avgAt('hf0')?.v;
  }
 }
 return faixaEpoca(destaques(ctx,fase));
}
// O painel volta a calcular a época ao mudar o dia, e tira os valores que passam dos 90 min, mesmo se a página ficar
// aberta: com tudo parado não chega nenhum dado novo que o fizesse desenhar outra vez.
let viragem;
function ligarEpoca(h){
 clearTimeout(viragem);
 const est=estDoPainel(),ate=(est&&agoraOf(est)?.ate)||Infinity;
 const atualizar=()=>{
  if(!h.isConnected)return;
  const mudou=h.dataset.dia!==today()||Date.now()>ate;
  if(!document.hidden&&mudou&&!document.querySelector('dialog[open]')){
   render();
   return;
  }
  const d=new Date();
  const ateAmanha=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1,0,0,1)-d;
  viragem=setTimeout(atualizar,mudou?60000:Math.min(ateAmanha,ate-d+1000));
 };
 atualizar();
 const e=estDoPainel();
 if(e)document.querySelectorAll('.ep-lig').forEach(l=>l.addEventListener('click',()=>{
  if(l.hash==='#meteo'){setMetEst(e.id);setMetDia(null)}
  if(l.hash==='#frio'){setFrEst(e.id);setFrMod('hf0')}
 }));
}
// horas de frio entre 0 e 7,2 °C (Couto, 1979: 500–550 h para a Rocha), da estação escolhida no topo do Painel
function frioBox(e){let F=null;try{F=frioData(e.id)}catch(_){}if(!F)return '';
 const hf=F.now.hf0,nec=necOf('hf0'),pct=Math.min(100,hf/nec*100),R_=F.cs.rows,l=R_[R_.length-1],inc=l.d===today()&&R_.length>1?l.hf0-R_[R_.length-2].hf0:null,fc=F.fc('hf0');
 const med=F.avgAt('hf0'),dif=med?hf-med.v:null;
 return `<a class="phb fr" href="#frio" title="Horas de frio entre 0 e 7,2 °C (Couto, 1979): ver todos os modelos"><span class="l">Horas de frio 0–7,2 °C</span>
 <b><span class="cu">${fn(hf,0)}</span> h <small>de ${fn(nec,0)}</small></b><span class="phbar" role="img" aria-label="${fn(pct,0)} % da necessidade"><i style="width:${pct.toFixed(1)}%"></i></span>
 <span class="s">${fn(pct,0)} % desde ${fdate(F.cs.from).slice(0,5)}${inc!=null?` · +${inc} h hoje`:''}${dif!=null?` · ${dif>=0?'+':'−'}${fn(Math.abs(dif),0)} h que a média`:''}${fc?.done?' · atingido':fc&&!fc.never&&!fc.wait&&fc.d?' · previsto ≈ '+fdate(fc.d).slice(0,5):''}</span></a>`}
function heroBind(){const h=$('#phero');if(!h)return;ligarEpoca(h);let x0=null,y0=null;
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
function pdayBind(){document.querySelectorAll('[data-pday]').forEach(b=>b.onclick=()=>{PVD=+b.dataset.pday;if(!$('#pdet')){location.hash='previsao';return}document.querySelectorAll('[data-pday]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)});pdayDet()});pdayDet()}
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
// Leitura para mostrar. Um valor medido há mais de 90 min, ou noutro dia, já não é o tempo de agora: fica em branco e à vista
// a hora da última medição. Conta sempre o relógio, para valer também quando os sensores param todos ao mesmo tempo.
const AGORA=['t','hr','orv','sens','chuvaDia','chuva1h','chuvaTaxa','v','raj','dir','pres','rad','uvi'];
function agoraOf(e){const A=S.config.get('agora'),o=A?.[e.id],ja=Date.now(),hoje=today();
 if(o&&o.ts&&o.dia===hoje){
  const r={...o,src:'live',ate:Infinity};
  for(const k of AGORA)if(o[k]!=null){const ms=horaLida(o,k)*1000;if(ja-ms>PARADO||new Date(ms).toDateString()!==new Date(ja).toDateString())r[k]=null;else r.ate=Math.min(r.ate,ms+PARADO)}
  return r}
 const n=nowOf(e);if(!n)return null;// sem leitura de hoje: última hora registada
 const ts=n.hora?+new Date(n.d.data+'T'+n.hora):null,velho=ts==null||ja-ts>PARADO;
 return{t:velho?null:n.t,hr:velho?null:n.hr,chuvaDia:n.chuva,tmax:n.tmax,tmin:n.tmin,v:velho?null:n.v,ts,src:'hora',dia:n.d.data,ate:velho?Infinity:ts+PARADO}}
function agoraCard(){
 const ests=all('estacoes');if(!ests.length)return '';
 const e=ests.find(x=>x.id===AG.est)||stationOf()||ests[0],o=agoraOf(e);
 const ms=o?.ts?o.ts*(o.src==='live'?1000:1):null,hhT=ms?new Date(ms).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'}):'',agoM=ms?Math.round((Date.now()-ms)/60000):null;
 const agoTx=agoM==null?'':agoM<60?`há ${Math.max(0,agoM)} min`:`há ${Math.floor(agoM/60)} h${agoM%60?' '+String(agoM%60).padStart(2,'0')+' min':''}`;
 const quando=ms?`<span class="agq${agoM>150?' old':''}">${etq(agoM>150?'velho':'med')} às <b>${hhT}</b>${o.dia&&o.dia!==today()?' de '+fdate(o.dia):''} · ${agoTx}</span>`:'';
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
const pVelha=p=>Date.now()-Date.parse(p.atualizado)>12*36e5;
function prevCard(){
 const p=PV();if(!p)return `<div class="card sec"><h2>Previsão · Póvoa (Cadaval)</h2><p class="note">A previsão chega com a próxima sincronização.</p></div>`;
 const A=prevAnalysis(p),al=prevAlerts(p,A);
 return `<div class="card sec"><div class="row" style="justify-content:space-between"><div><h2>Previsão · ${esc(p.local)} ${etq(pVelha(p)?'velho':'prev')}</h2><p class="note" style="margin:2px 0 0">Próximos 7 dias · atualizada ${esc(updTxt(p))}</p></div><a href="#previsao" class="btn sm p">Previsão detalhada</a></div>
 ${prevStrip(p,true)}</div>`;
}
// ---- Acerto das previsões ----------------------------------------------------
// O sync guarda todos os dias (config/prevhist) o que cada modelo previa para os 7 dias
// seguintes. Aqui compara-se com o que a estação acabou por medir.
const FSRC=[['P','Open-Meteo (a que a app usa)'],['E','ECMWF'],['M','Météo-France'],['I','DWD ICON']];
function acertoPrev(estId){
 const h=S.config.get('prevhist');if(!h||!h.dias)return null;
 const ac={},dias=new Set();
 for(const [d,reg] of Object.entries(h.dias)){
  const o=S.meteo.get(estId+'_'+d),H=(o?.h||[]).filter(x=>x&&x.t!=null);
  if(H.length<20)continue;// dia incompleto não serve de juiz
  const T=H.map(x=>x.t),real=[Math.max(...T),Math.min(...T),sum(H.map(x=>x.p||0))];
  dias.add(d);
  for(const [lead,linha] of Object.entries(reg))for(const [sig,v] of Object.entries(linha)){
   const k=sig+'|'+lead,a=ac[k]||(ac[k]={src:sig,lead:+lead,n:0,tmax:0,tmin:0,nt:0,chuva:0,nc:0,ok:0});
   a.n++;
   if(v[0]!=null&&v[1]!=null){a.tmax+=Math.abs(v[0]-real[0]);a.tmin+=Math.abs(v[1]-real[1]);a.nt++}
   if(v[2]!=null){a.chuva+=Math.abs(v[2]-real[2]);a.nc++;if((v[2]>=1)===(real[2]>=1))a.ok++}}}
 const L=Object.values(ac).filter(a=>a.nt||a.nc);
 if(!L.length)return{dias:dias.size,linhas:[]};
 for(const a of L){a.eTmax=a.nt?a.tmax/a.nt:null;a.eTmin=a.nt?a.tmin/a.nt:null;
  a.eChuva=a.nc?a.chuva/a.nc:null;a.acerto=a.nc?a.ok/a.nc*100:null}
 return{dias:dias.size,linhas:L};
}
function acertoCard(estId){
 const A=acertoPrev(estId);
 const intro='<p class="note">Todos os dias fica guardado o que cada modelo previa para os 7 dias seguintes. Aqui compara-se com o que a estação mediu: <b>erro médio</b> das máximas e mínimas, erro da chuva e quantas vezes acertou em <b>choveu ou não choveu</b> (1 mm). Quanto mais dias passarem, mais fiável fica esta conta.</p>';
 if(!A)return `<div class="card sec"><h2>As previsões têm acertado?</h2>${intro}<p class="note">Ainda não há previsões guardadas. A sincronização começa a guardá-las na próxima atualização, e daqui a uma semana já há com que comparar.</p></div>`;
 if(!A.linhas.length)return `<div class="card sec"><h2>As previsões têm acertado?</h2>${intro}<p class="note">Já se guardam previsões, mas ainda não há dias medidos para comparar. Volte dentro de dois ou três dias.</p></div>`;
 const num=(v,u,c)=>v==null?'<span class="note" style="margin:0">—</span>':`<span class="tag ${c(v)}">${fn(v,1)}${u}</span>`;
 const cT=v=>v<=1.5?'t0':v<=3?'t1':'t2',cC=v=>v<=2?'t0':v<=6?'t1':'t2',cA=v=>v>=80?'t0':v>=60?'t1':'t2';
 const lead=[1,2,3,4,5,6,7].map(l=>A.linhas.find(a=>a.src==='P'&&a.lead===l)).filter(Boolean);
 const porMod=FSRC.map(([sig,nome])=>{const L=A.linhas.filter(a=>a.src===sig&&a.lead<=3);
  if(!L.length)return null;const w=(k,nk)=>{const n=sum(L.map(a=>a[nk]));return n?sum(L.map(a=>a[k]*a[nk]))/n:null};
  return{nome,n:sum(L.map(a=>a.n)),eTmax:w('eTmax','nt'),eTmin:w('eTmin','nt'),eChuva:w('eChuva','nc'),
   acerto:(()=>{const n=sum(L.map(a=>a.nc));return n?sum(L.map(a=>a.ok))/n*100:null})()}}).filter(Boolean);
 const melhor=porMod.filter(m=>m.eTmax!=null).sort((a,b)=>(a.eTmax+a.eTmin)-(b.eTmax+b.eTmin))[0];
 return `<div class="card sec"><h2>As previsões têm acertado?</h2>${intro}
  <p class="note"><b>${A.dias}</b> ${A.dias===1?'dia já comparado':'dias já comparados'}.${melhor?` Nos 3 primeiros dias, quem tem errado menos nas temperaturas é o <b>${esc(melhor.nome)}</b>.`:''}</p>
    ${det('acLead','Ver o erro por antecedência (Open-Meteo, a que a app usa)',`<div class="scroll"><table class="stack"><thead><tr><th>Antecedência</th><th class="n">Erro T máx</th><th class="n">Erro T mín</th><th class="n">Erro chuva</th><th class="n">Acertou se choveu</th><th class="n">Dias</th></tr></thead><tbody>
  ${lead.map(a=>`<tr><td><b>${a.lead} ${a.lead===1?'dia':'dias'} antes</b></td><td class="n">${num(a.eTmax,' °C',cT)}</td><td class="n">${num(a.eTmin,' °C',cT)}</td><td class="n">${num(a.eChuva,' mm',cC)}</td><td class="n">${num(a.acerto,' %',cA)}</td><td class="n">${a.n}</td></tr>`).join('')||'<tr><td colspan="6" class="note">Sem dados.</td></tr>'}
  </tbody></table></div>`)}
    ${det('acMod','Ver qual o modelo que acerta mais (1 a 3 dias)',`<div class="scroll"><table class="stack"><thead><tr><th>Modelo</th><th class="n">Erro T máx</th><th class="n">Erro T mín</th><th class="n">Erro chuva</th><th class="n">Acertou se choveu</th><th class="n">Comparações</th></tr></thead><tbody>
  ${porMod.map(m=>`<tr><td><b>${esc(m.nome)}</b></td><td class="n">${num(m.eTmax,' °C',cT)}</td><td class="n">${num(m.eTmin,' °C',cT)}</td><td class="n">${num(m.eChuva,' mm',cC)}</td><td class="n">${num(m.acerto,' %',cA)}</td><td class="n">${m.n}</td></tr>`).join('')}
  </tbody></table></div>`)}</div>`;
}
function vPrev(){
 const p=PV();const head=`<div class="top"><div><h1>Previsão do tempo</h1><p>${p?etq(pVelha(p)?'velho':'prev')+' ':''}${p?esc(p.local)+' · '+fn(p.lat,3)+' N, '+fn(Math.abs(p.lon),3)+' O':'Póvoa (Cadaval)'}</p></div></div>`;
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
 ${det('prevMod','Ver a chuva prevista por modelo',`<div class="scroll"><table><thead><tr><th>Modelo</th>${p.d.time.map(t=>`<th class="n">${pd(t).toLocaleDateString('pt-PT',{weekday:'short',day:'2-digit'})}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>
 ${mods.map(([k,v])=>`<tr><td><b>${esc(k)}</b></td>${v.p.map((x,i)=>`<td class="n">${fn(x,1)}<br><span class="note" style="margin:0">${fn(v.tmax?.[i],0)}°/${fn(v.tmin?.[i],0)}°</span></td>`).join('')}<td class="n"><b>${fn(sum(v.p),0)} mm</b></td></tr>`).join('')}
 <tr><td><b>Diferença</b></td>${p.d.time.map((t,i)=>{const xs=mods.map(([k,v])=>v.p[i]).filter(x=>x!=null);const dlt=xs.length?Math.max(...xs)-Math.min(...xs):0;return `<td class="n"><span class="tag ${dlt>=5?'t2':dlt>=2?'t1':'t0'}">${fn(dlt,1)}</span></td>`}).join('')}<td></td></tr></tbody></table></div>`,`${mods.length} modelos`)}</div>`:''}
 ${acertoCard((stationOf()||{}).id)}
 <p class="note">Fonte: ${esc(p.fonte)} · atualizada ${esc(updTxt(p))}. Pode passar a usar a Meteoblue com uma chave de API.</p>`;
}
export {acertoPrev,acertoCard,lembCard,confCard,nowOf,PN,prevDays,riscos,last24,perStats,vPainel,heroBg,heroCard,frioBox,heroBind,gauge,PVD,pdayDet,pdayBind,countUp,animR,animIn,AG,CARD,cardOf,agoraOf,agoraCard,prevCard,vPrev};
