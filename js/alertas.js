import {ALVOS,addD,esc,fdate,fn,pad,pd,sum,today} from './util.js';
import {all,days,stationOf} from './dados.js';
import {DOEN,P,fen,janelaCorte,lembretes,models,riskCal} from './modelos.js';
import {alvoDe,tratAll} from './tratamentos.js';
import {lavados,parcelasTratadas} from './aplicacoes.js';
import {PV,prevAnalysis} from './meteo.js';
import {pname} from './main.js';
// alertas só na época ativa do pomar: da pré-floração (início de março) ao fim de agosto
const alertOn=(d=today())=>d.slice(5)>=P.trat.epoca[0]&&d.slice(5)<=P.trat.epoca[1];
// Lembretes de observação: entram na lista de alertas; no Painel quem os mostra
// é o cartão "Ir ver no pomar" (lembCard), por isso o alertCard deixa-os de fora.
function obsAlerts(){const est=stationOf();let L=[];try{L=lembretes(est)}catch(e){console.warn('obsAlerts',e)}
 return L.map(a=>({id:`obs:${a.key}`,n:a.lv===2?1:0,tipo:'obs',t:`${a.nome}: ir ver no pomar`,
  s:`Houve infeção a ${fdate(a.ini)}${a.fim!==a.ini?' (até '+fdate(a.fim)+')':''} e os sintomas já se deviam ver${a.k==='fogo'&&a.sint?' (desde '+fdate(a.sint)+', pelo Maryblyt)':' (de '+fdate(a.de)+' a '+fdate(a.ate)+')'}. Vá ver e registe o que encontrou — mesmo que esteja limpo.`,
  dia:a.de,key:a.key}))}
function treatAlerts(){const ob=obsAlerts();if(!alertOn())return ob;
 const out=[],t0=today(),est=stationOf(),M=est?models(est):{ok:false},p=PV(),A=p?prevAnalysis(p):[];
 const dnm=d=>d===t0?'hoje':d===addD(t0,1)?'amanhã':pd(d).toLocaleDateString('pt-PT',{weekday:'long',day:'numeric',month:'numeric'});
 const T=tratAll(),feitos=T.filter(x=>x.estado==='Realizado'&&x.data<=t0).sort((a,b)=>a.data<b.data?1:-1);
 const todas=all('parcelas').map(x=>x.id),trata=(x,re)=>parcelasTratadas(x,s=>re.test(s),todas);
 const onde=ids=>ids.length&&ids.length<todas.length?ids.map(pname).map(esc).join(', '):'';
 const prods=x=>x.produtos.map(q=>q.nome).filter(Boolean).join(' + ')||'tratamento';
 const chuvaDesde=d=>est?sum(days(est.id,addD(d,1),t0).map(x=>x.chuva||0)):0;
 // último tratamento contra a doença em alguma das parcelas `ids`
 const estado=(re,ids)=>{let duv=false;const lt=feitos.find(x=>{const p=trata(x,re);if(!p)return false;const tem=l=>!ids.length||l.some(id=>ids.includes(id));duv=!tem(p.certas);return !duv||tem(p.duvida)&&p.duvida.length>0});if(!lt)return{lt:null};
  return{lt,duv,dias:Math.round((pd(t0)-pd(lt.data))/864e5),mm:chuvaDesde(lt.data)}};
 // passagens com parcelas por esclarecer: um só alerta por passagem, com os alvos e as parcelas em causa
 const conf=new Map(),junta=(x,k,nome,ids,chuva)=>{const o=conf.get(x.id)||{x,nomes:new Set(),ids:new Set(),chuva:false};if(nome)o.nomes.add(nome);ids.forEach(id=>o.ids.add(id));o.chuva=o.chuva||!!chuva;conf.set(x.id,o)};
 // 1) risco das doenças (calendário de risco): só dias na época da doença, nas parcelas sem tratamento a proteger
 let RCa=null;try{RCa=riskCal(est)}catch(_){}
 if(RCa)for(const [ri,[k,nome,re]] of DOEN.entries()){const r=RCa.rows[ri];
  // o que já está planeado não se repete aqui (o alerta do plano chega), mas só nas parcelas do plano
  const PL=T.filter(x=>x.estado==='Planeado'&&x.data>=t0).map(x=>trata(x,re)?.certas).filter(Boolean);
  if(PL.length&&!todas.length)continue;
  const plan=new Set(PL.flat()),resta=c=>c.falta.filter(id=>!plan.has(id));
  const risco=c=>c.d>=addD(t0,-2)&&c.on&&c.lv>=1&&c.lv<9&&!c.prot,semNada=c=>resta(c).filter(id=>!c.duvida.includes(id));
  for(const c of r.cells.filter(risco))for(const q of c.conf){const ids=q.duvida.filter(id=>resta(c).includes(id)),x=feitos.find(z=>z.id===q.id);if(x&&ids.length)junta(x,k,nome,ids)}
  const c=r.cells.find(c=>risco(c)&&(!todas.length||semNada(c).length));if(!c)continue;
  const falta=semNada(c),so=onde(falta);
  const E=estado(re,falta),ult=(so?` Parcelas sem proteção: ${so}.`:'')+(E.lt?` Último tratamento a ${fdate(E.lt.data)} (${esc(prods(E.lt))}${E.duv?', com parcelas por confirmar':''})${E.mm>=P.trat.lavagem?`, lavado por ${fn(E.mm,0)} mm de chuva`:`, há ${E.dias} dias`}.`:' Sem tratamento registado para esta doença.');
  out.push({id:`risco:${k}:${c.lv}`,n:c.lv,tipo:'risco',...simples(k,nome,c,t0,ult,dnm),t:`${nome}: tratar`,s:`${c.d===t0?'Hoje':c.d<t0?fdate(c.d).slice(0,5):dnm(c.d).replace(/^./,x=>x.toUpperCase())}: ${c.info}${ult}`,dia:c.d})}
 // 2) chuva que lavou um tratamento recente
 // cada alvo da mistura conta por si: uma passagem posterior só dispensa o que ela própria tratou, nas parcelas onde foi
 const pragas=ALVOS.filter(a=>!DOEN.some(([, ,re])=>re.test(a))&&!/^(Monda|Regulador|Herbicida|Outro)/.test(a));
 const alvos=[...DOEN.map(([k,nome,re])=>({k,nome,serve:s=>re.test(s)})),
  ...pragas.map(a=>({k:a,nome:a.split(' (')[0],serve:(s,p)=>p?alvoDe(p.ini||p.alvo||'')===a:s===a}))];
 const conhecido=x=>alvos.some(a=>parcelasTratadas(x,a.serve,todas));
 const semAlvo=new Set(feitos.filter(x=>x.data>=addD(t0,-P.trat.janela)&&!conhecido(x))),base={todas,desde:addD(t0,-P.trat.janela),chuva:chuvaDesde,limite:P.trat.lavagem};
 const L2=[...lavados({...base,feitos,alvos}),
  // sem alvo conhecido (herbicidas, reguladores, fichas incompletas): vale a última passagem que não foi contra uma doença
  ...lavados({...base,feitos:feitos.filter(x=>!DOEN.some(([, ,re])=>trata(x,re))),alvos:[{k:'outro',nome:'',serve:()=>true}]}).filter(o=>semAlvo.has(o.x))];
 for(const {x,mm,alvos:av,produtos,parcelas:abertas,porConfirmar} of L2){
  // o que depende de uma passagem por esclarecer não é para repetir: é para confirmar
  for(const c of porConfirmar)junta(c.passagem,c.k,c.nome,[c.id],chuvaDesde(c.passagem.data)>=P.trat.lavagem);
  const parcelas=abertas.filter(id=>!porConfirmar.some(c=>c.id===id));if(abertas.length&&!parcelas.length)continue;
  const nomes=av.map(a=>a.nome).filter(Boolean).join(', ')||(x.alvo||'').split(' (')[0],so=onde(parcelas);
  out.push({id:`lav:${x.id}`,n:1,tipo:'lavagem',t:'Chuva lavou o tratamento',s:`${fn(mm,0)} mm de chuva desde ${fdate(x.data)} sobre ${esc(produtos.join(' + ')||'tratamento')}${nomes?' ('+esc(nomes)+')':''}${so?', em '+so:''}. Verifique se é preciso repetir.`,dia:x.data,trat:x.id})}
 for(const {x,nomes,ids,chuva} of conf.values())out.push({id:`conf:${x.id}`,n:1,tipo:'confirmar',t:'Proteção por confirmar',
  s:`O tratamento de ${fdate(x.data)} (${esc(prods(x))})${nomes.size?' contra '+esc([...nomes].join(', ').toLowerCase()):''} não diz se abrangeu ${ids.size>=todas.length?'todas as parcelas':esc([...ids].map(pname).join(', '))}. Indique as parcelas tratadas.${chuva?` Desde então choveram ${fn(chuvaDesde(x.data),0)} mm.`:''}`,dia:x.data,trat:x.id});
 // 3) tratamentos planeados: em atraso, hoje e amanhã
 for(const x of T.filter(x=>x.estado==='Planeado'&&x.data<=addD(t0,1)).sort((a,b)=>a.data<b.data?-1:1)){
  const i=p?p.d.time.indexOf(x.data):-1,bl=i>=0?A[i].blocos:[],jan=bl.length?` Melhor janela: ${bl.map(b=>pad(b[0])+'–'+pad(b[1]+1)+' h').join(', ')}.`:i>=0?' Sem boa janela prevista (vento ou chuva).':'';
  const q=x.data<t0?['atraso','Tratamento planeado em atraso',`Estava marcado para ${fdate(x.data)}`,2]:x.data===t0?['hoje','Tratamento planeado para hoje','Hoje',2]:['vespera','Tratamento planeado para amanhã','Amanhã',1];
  out.push({id:`plan:${x.id}:${q[0]}${q[0]==='atraso'?':'+t0:''}`,n:q[3],tipo:'plano',t:q[1],s:`${q[2]}${x.hora?' às '+esc(x.hora):''}: ${esc(prods(x))}${x.alvo?' contra '+esc(x.alvo.split(' (')[0].toLowerCase()):''}${x.parcelas.length?' · '+(x.parcelas.length>=all('parcelas').length&&x.parcelas.length>2?'todas as parcelas':x.parcelas.map(pname).map(esc).join(', ')):''}.${jan}`,dia:x.data,trat:x.id})}
 // 4) fogo bacteriano: granizo ou vento forte abrem feridas → cicatrizante nas 24 h seguintes (guia DGAV 2025)
 if(p)p.d.time.forEach((d,i)=>{if(d<t0||d>addD(t0,2))return;const y=d.slice(0,4);if(d<fen('pv',y)||d>fen('col',y))return;
  const gr=[96,99].includes(p.d.wc?.[i]),g=p.d.g?.[i]||0;if(!gr&&g<P.fogo.vento)return;
  out.push({id:`trauma:${d}`,n:1,tipo:'risco',t:'Fogo bacteriano: '+(gr?'granizo previsto':'vento forte previsto'),s:`${dnm(d).replace(/^./,x=>x.toUpperCase())}: ${gr?'trovoada com possível granizo':'rajadas até '+fn(g,0)+' km/h'}. As feridas abrem a porta à bactéria: aplique um cicatrizante (ou cobre) nas 24 h seguintes.`,dia:d})});
 // 5) janela para cortes, quando houve fogo bacteriano observado nos últimos 6 meses
 if(all('registos').some(r=>/fogo|erwin/i.test(r.alvo||'')&&r.data>=addD(t0,-180))){const jc=janelaCorte(est);
  if(jc)out.push({id:`corte:${jc}`,n:0,tipo:'corte',t:'Janela para cortes do fogo bacteriano',s:`${dnm(jc).replace(/^./,x=>x.toUpperCase())}: 3 dias sem chuva e sem chuva prevista nos 2 seguintes. Corte 50 cm abaixo dos sintomas, desinfete as ferramentas e queime o material.`,dia:jc})}
 return [...out,...ob].sort((a,b)=>b.n-a.n||(a.dia<b.dia?-1:1))}
// O alerta dito em poucas palavras, para o ecrã Hoje: `tt` título, `c` o que fazer, `q` o porquê, com os números do modelo.
function simples(k,nome,c,t0,ult,dnm){
 const i=String(c.info),q=c.d===t0?'Hoje':c.d<t0?'A '+fdate(c.d).slice(0,5):dnm(c.d).replace(/^./,x=>x.toUpperCase()),cura=(i.match(/Um fungicida curativo[^.]*/)||[])[0];
 let tt=`${nome}: tratar`,o=c.d>t0?'espera-se tempo que ajuda a doença.':'o tempo ajudou a doença.',u=ult;
 if(k==='fogo'&&/^<b>Risco alto nos rebentos/.test(i))o='granizo ou vento forte abriu feridas e o tempo ajuda a doença. Trate nas 24 horas seguintes.';
 else if(k==='fogo'&&/^Há feridas abertas/.test(i)){tt=`${nome}: vigiar`;o='há feridas recentes e o tempo ajuda a doença. Procure rebentos secos ou escurecidos.';u=''}
 else if(k==='fogo'&&/^<b>Inverno/.test(i)){tt=`${nome}: vigiar os ramos`;o='o inverno ameno e húmido ajuda a doença. Corte os ramos doentes quando o tempo estiver seco.';u=''}
 return{tt,c:`${q}: ${o}${cura?' '+cura+'.':''}${u}`,q:i+(u?'':ult)}}
function alertCard(){const L=treatAlerts().filter(a=>a.tipo!=='obs');
 const ic={risco:'M12 3l9 16H3z M12 10v4 M12 17h.01',lavagem:'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',plano:'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5',confirmar:'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7 M12 16.5h.01 M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18',corte:'M6 6a3 3 0 1 0 0 .1 M6 18a3 3 0 1 0 0 .1 M8.5 7.5L20 18 M8.5 16.5L20 6'};
 if(!L.length)return `<div class="card alc ok"><div class="row" style="gap:12px;align-items:center"><span class="ali t0"><svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg></span><div><h2 style="margin:0">${alertOn()?'Sem alertas de tratamento':'Alertas em pausa até março'}</h2><p class="note" style="margin:2px 0 0">${!alertOn()?'Os alertas estão desligados fora da época: voltam a 1 de março (pré-floração) e acompanham o pomar até ao fim de agosto.':'Nenhuma doença em risco sem proteção, nenhum tratamento lavado e nada planeado para hoje ou amanhã.'}</p></div></div></div>`;
 return `<div class="card alc"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">Alertas de tratamento <span class="alnum">${L.length}</span></h2><a class="btn sm" href="#tratamentos">Tratamentos</a></div>
 <div class="all">${L.map(a=>`<div class="alr n${a.n}"><span class="ali t${a.n}"><svg viewBox="0 0 24 24"><path d="${ic[a.tipo]}"/></svg></span><div class="alt"><b>${a.tt||a.t}</b><span>${a.c||a.s}</span>${a.q?`<details class="mais"><summary>Porquê</summary><p>${a.q}</p></details>`:''}</div>
  ${a.tipo==='corte'?'<a class="btn sm" href="#modelos">Ver</a>':a.tipo==='confirmar'?`<button class="btn sm p" data-conf="${esc(a.trat)}">Confirmar parcelas</button>`:`<button class="btn sm${a.tipo==='plano'?'':' p'}" data-alr="${a.trat?esc(a.trat):''}" data-cp="${a.tipo==='lavagem'?1:''}">${a.tipo==='plano'?'Abrir':a.tipo==='lavagem'?'Repetir':'Registar'}</button>`}</div>`).join('')}</div>
 <p class="note" style="margin:8px 0 0">Um tratamento protege ${P.trat.prot} dias, ou até ${P.trat.lavagem} mm de chuva.</p></div>`}
export {alertOn,treatAlerts,obsAlerts,alertCard};
