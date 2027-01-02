import {$,addD,det,esc,etq,fdate,fn,num,pad,pd,sum,today} from './util.js';
import {S,all,cfg,days,lastDay,put,putMany,stationOf,summarize,wet,WMIN,valorFolha,canalMedido} from './dados.js';
import {et0,gd,horas,pedHoras} from './modelos.js';
import {field} from './registos.js';
import {PVD} from './painel.js';
import {emptyBox,render,route,toast} from './main.js';
/* ---------- Meteorologia ---------- */
let metEst=null,metDays=30,metDia=null;
function vMeteo(){
 const ests=all('estacoes');
 if(!ests.length)return `<div class="top"><div><h1>Meteorologia</h1><p>Leituras das estações meteorológicas</p></div></div>`+emptyBox('Ainda não há estações','Registe a primeira estação meteorológica para importar leituras.','<button class="btn p" data-new="estacoes">+ Nova estação</button>');
 const est=S.estacoes.get(metEst)||stationOf();metEst=est.id;
 const last=lastDay(est.id);const ds_=last?days(est.id,addD(last,-(metDays-1)),last):[];
 return `<div class="top"><div><h1>Meteorologia</h1><p>${esc(est.nome)}${last?' · última leitura '+fdate(last):' · sem leituras'}</p></div>
  <div class="row"><select id="metEst" style="width:auto">${ests.map(e=>`<option value="${esc(e.id)}" ${e.id===est.id?'selected':''}>${esc(e.nome)}</option>`).join('')}</select>
  <select id="metDays" style="width:auto">${[[7,'7 dias'],[14,'14 dias'],[30,'30 dias'],[60,'60 dias'],[120,'120 dias'],[365,'1 ano'],[730,'2 anos'],[2555,'Todo o histórico']].map(([n,l])=>`<option value="${n}" ${n===metDays?'selected':''}>${l}</option>`).join('')}</select>
  <button class="btn" id="bImp">Importar CSV</button><button class="btn p" id="bDay">+ Leitura diária</button></div></div>
 ${sensorFolha(est)}
 ${syncBox(est)}
 ${ds_.length?`<div class="grid k4">
  <div class="card kpi"><div class="l">Temperatura média</div><div class="v">${fn(sum(ds_.map(d=>d.tmed))/ds_.length)} °C</div><div class="s">mín ${fn(Math.min(...ds_.map(d=>d.tmin)))} · máx ${fn(Math.max(...ds_.map(d=>d.tmax)))}</div></div>
  <div class="card kpi"><div class="l">Precipitação</div><div class="v">${fn(sum(ds_.map(d=>d.chuva)),0)} mm</div><div class="s">${ds_.filter(d=>d.chuva>=1).length} dias com chuva ≥ 1 mm</div></div>
  <div class="card kpi"><div class="l">Humectação foliar</div><div class="v">${fn(sum(ds_.map(d=>d.molh)),0)} h</div><div class="s">no período</div></div>
  <div class="card kpi"><div class="l">ET₀ acumulada</div><div class="v">${fn(sum(ds_.map(d=>et0(d,est.lat)||0)),0)} mm</div><div class="s">Hargreaves, lat. ${fn(est.lat??39.3,1)}°</div></div>
 </div>
 ${vChuva(est,last)}
 ${vDia(est,last)}
 <div class="card sec"><h2>Temperatura</h2><p class="note" style="margin:0 0 6px">Faixa entre a mínima e a máxima de cada dia; a chuva está no cartão Precipitação.</p><div class="chart"><canvas id="chT"></canvas></div></div>
 <div class="card sec"><h2>Humidade relativa e humectação</h2><p class="note" style="margin:0 0 6px">Humidade relativa média do dia</p><div class="chart" style="height:170px"><canvas id="chH"></canvas></div><p class="note" style="margin:10px 0 6px">Horas de folha molhada por dia</p><div class="chart" style="height:130px"><canvas id="chM"></canvas></div></div>
 <div class="card sec"><h2>Registo diário</h2><p class="note" style="margin:0">Os gráficos acima dão o período de relance; aqui ficam os valores de cada dia, para conferir um número. A data abre o dia hora a hora.</p>
 ${det('metTab','Ver os valores dia a dia',`<div class="scroll"><table><thead><tr><th>Data</th><th class="n">T mín</th><th class="n">T méd</th><th class="n">T máx</th><th class="n">HR %</th><th class="n">Chuva mm</th><th class="n">Humect. h</th><th class="n">ET₀ mm</th><th class="n">Horas</th><th>Fonte</th><th></th></tr></thead>
 <tbody>${[...ds_].reverse().slice(0,366).map(d=>`<tr><td>${(d.h||[]).some(Boolean)?`<a href="#meteo" data-metdia="${esc(d.data)}" title="Ver o dia hora a hora">${fdate(d.data)}</a>`:fdate(d.data)}</td><td class="n">${fn(d.tmin)}</td><td class="n">${fn(d.tmed)}</td><td class="n">${fn(d.tmax)}</td><td class="n">${fn(d.hr,0)}</td><td class="n">${fn(d.chuva)}</td><td class="n">${fn(d.molh,0)}</td><td class="n">${fn(et0(d,est.lat))}</td><td class="n">${hoursCell(d)}</td><td>${esc(d.fonte||'CSV / manual')}</td><td>${d._m?'':`<button class="btn sm x" data-delmet="${esc(d.id)}" aria-label="Apagar dia">Apagar</button>`}</td></tr>`).join('')}</tbody></table></div>`,`${Math.min(ds_.length,366)} dias`)}
 ${ds_.length>366?'<p class="note">A tabela mostra os últimos 366 dias; os gráficos mostram o período escolhido.</p>':''}${ds_.some(d=>d.demo)?'<p class="note">Inclui dados de exemplo gerados automaticamente — apague-os em Definições.</p>':''}</div>`
 :emptyBox('Sem leituras para esta estação','Importe o ficheiro CSV exportado da estação (dados horários) ou introduza leituras diárias.',`<div class="row" style="justify-content:center"><button class="btn p" id="bImp2">Importar CSV</button>${est.wu||est.ecowitt||est.wcloud?'':'<button class="btn" id="bDemo">Gerar 60 dias de exemplo</button>'}</div>`)}`;
}
// A percentagem instantânea tem o seu próprio relógio. A série horária
// usa o máximo de cada hora e nunca recebe valores inventados a partir da última leitura.
export function sensorFolha(est){
 const direta=S.config.get('agora')?.[est.id]?.folha;
 const hist=S.config.get('sync')?.[est.id]?.folha;
 const lista=direta?.canais?.length?direta.canais:hist?.canais||[];
 const canais=Array.from(new Set(lista.map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=8)));
 const fixo=/^[1-8]$/.test(String(est.canalFolha))?+est.canalFolha:null;
 // Uma estação que nunca teve sonda de folha não precisa de um cartão a dizer que não tem.
 // O cartão aparece quando há canal (detetado ou escolhido), quando a consulta deu erro, ou
 // quando a estação já mediu — assim uma sonda que se cale continua à vista.
 const ultimo=lastDay(est.id),mediu=ultimo&&days(est.id,addD(ultimo,-7),ultimo).some(d=>d.folha===1);
 if(!canais.length&&!fixo&&!hist?.erro&&!mediu)return '';
 const n=fixo||(canais.length===1?canais[0]:null);
 const pendente=!!direta&&(!!fixo!==!!direta.manual||!!fixo&&direta.canal!==fixo);
 const v=n&&n===direta?.canal&&!pendente?valorFolha(direta.valor):null;
 const ts=Number(direta?.ts)*1000,idade=(Date.now()-ts)/60000;
 const tem=v!=null&&ts>0&&Number.isFinite(idade)&&idade>=-5;
 const atual=tem&&idade<=90;
 const ambigua=!fixo&&canais.length>1;
 const data=tem?new Date(ts).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
 const tag=ambigua?'Escolher canal':pendente?'A sincronizar':atual?v>=WMIN?'Folha molhada':'Folha seca':tem?'Leitura antiga':n?'Sem leitura':'Sem sinal';
 const nota=ambigua?'Canais '+canais.slice(0,-1).join(', ')+' e '+canais.at(-1)+' detetados. Escolha um para as próximas leituras.':
  pendente?'A escolha entra em vigor na próxima sincronização.':
  tem?(atual?'Medido em ':'Última leitura em ')+data:
  n?'À espera de uma leitura válida deste canal.':'A deteção é automática em cada estação.';
 const titulo=n?'Canal '+n+(fixo?' · manual':' · automático'):'Ecowitt';
 const opcoes=Array.from(new Set([...canais,...(fixo?[fixo]:[])])).sort((a,b)=>a-b);
 const controlos=`<div class="row" style="align-items:center;margin-top:8px">
  <select id="folhaCanal" aria-label="Canal do sensor de humectação" style="flex:1 1 155px">
   <option value="">Automático</option>${opcoes.map(i=>`<option value="${i}" ${fixo===i?'selected':''}>Canal ${i}${canais.includes(i)?'':' · sem sinal'}</option>`).join('')}
  </select><button class="btn sm" id="folhaGuardar" disabled>Guardar canal</button></div>`;
 return `<section class="card" id="sensorFolha" style="margin-bottom:16px">
  <div class="row" style="align-items:center;justify-content:space-between"><h2 style="margin:0">Humectação foliar</h2>
   <span class="tag t${atual?v>=WMIN?1:0:9}">${tag}</span></div>
  <div class="row" style="align-items:center;gap:14px;margin-top:6px">
   ${tem?`<b style="font-size:26px">${fn(v,1)} %</b>`:''}<span>${titulo}</span></div>
  <p class="note" style="margin:4px 0">${nota}</p>
  ${hist?.erro?`<p class="note">${esc(hist.erro)}</p>`:''}
  ${ambigua?controlos:''}
  ${det('folha-'+est.id,ambigua?'Como se contam as horas':'Canal e cálculo das horas',
   (!ambigua&&opcoes.length?controlos:'')+`<p class="note">O sensor mede a água na folha. Conta uma hora de humectação se a leitura máxima atingir ${WMIN} % ou se chover pelo menos 0,2 mm. Nas horas sem leitura, a aplicação usa a chuva e a humidade relativa a partir de 90 %. Uma leitura com mais de 90 minutos é apresentada como antiga.</p>`)}
 </section>`;
}
export function ligarSensor(){
 const sel=$('#folhaCanal'),guardar=$('#folhaGuardar'),est=S.estacoes.get(metEst);
 if(!sel||!guardar||!est)return;
 sel.onchange=()=>guardar.disabled=sel.value===String(est.canalFolha||'');
 guardar.onclick=async()=>{
  const atual=S.estacoes.get(est.id);
  if(!atual||metEst!==est.id||!/^([1-8])?$/.test(sel.value))return;
  guardar.disabled=true;
  await put('estacoes',{...atual,canalFolha:sel.value?+sel.value:null});
 };
}

function hoursCell(d){const n=(d.h||[]).filter(Boolean).length;if(!n)return 'diário';const full=d.data<today()?24:new Date().getHours()+1;const viz=d.viz?` <span class="note" title="Horas medidas pela estação vizinha">(${d.viz} da vizinha)</span>`:'';const est=(d.h||[]).filter(x=>x?.e).length;return (n>=full?String(n):`<span class="tag t1" title="Horas em falta">${n}/${full}</span>`)+viz+(est?' '+etq('est',est+(est===1?' hora reconstruída':' horas reconstruídas')+' pelo ERA5'):'')}
function syncBox(est){
 const s=S.config.get('sync')?.[est.id];const src=[est.ecowitt&&'Ecowitt',est.wu&&'Weather Underground',est.wcloud&&'Weathercloud'].filter(Boolean);
 if(!src.length)return `<div class="card" style="margin-bottom:16px"><b>Sincronização automática não configurada</b><p class="note" style="margin-top:4px">Edite a estação em <a href="#estacoes">Estações</a> e indique o MAC Ecowitt, o ID Weather Underground e/ou o ID Weathercloud.</p></div>`;
 const age=s?.last?(Date.now()-Date.parse(s.last))/36e5:null;const n=age==null?9:age<2?0:age<6?1:2;
 return `<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><b>Sincronização automática · ${esc(src.join(' + '))}</b><span class="tag t${n}">${age==null?'Ainda sem sincronização':age<2?'Em dia':'Atrasada'}</span></div><p class="note" style="margin-top:4px">${s?.last?'Última: '+esc(new Date(s.last).toLocaleString('pt-PT'))+' via '+esc(s.fonte||'?')+(s.emFalta?' · '+esc(s.emFalta)+' dias antigos ainda por descarregar':'')+(s.viz?' · em falta na estação: '+esc(s.viz):'')+(s.era5?' · '+esc(s.era5)+' (estimado, corrigido pela estação)':'')+(s.era5h?' · '+esc(s.era5h)+' (temperatura, humidade e chuva, aferidas pela estação)':'')+(s.dif?' · a WU não bateu certo com a Ecowitt: '+esc(s.dif):'')+(s.erro?' · aviso: '+esc(s.erro):''):'Os dados chegam de hora a hora; a fonte principal é usada e as horas em falta são preenchidas com as outras.'}</p></div>`;
}

/* ---------- Precipitação: ano hidrológico (out–set), mês e dia ---------- */
const MESL=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const CH={v:'ano',ano:null,mes:null,dia:null};
const anoHid=s=>{const d=pd(s);return d.getMonth()>=9?d.getFullYear():d.getFullYear()-1}; // ano em que começa (1 de outubro)
const chuvaD=d=>d?.chuva!=null?d.chuva:(d?.h||[]).reduce((a,x)=>a+(x?.p||0),0);
function chuvaDados(est,last){
 if(!CH.dia||CH.dia>last)CH.dia=last;if(!CH.mes||CH.mes>last.slice(0,7))CH.mes=last.slice(0,7);if(CH.ano==null||CH.ano>anoHid(last))CH.ano=anoHid(last);
 if(CH.v==='ano'){
  const ini=`${CH.ano}-10-01`,fim=`${CH.ano+1}-09-30`,iniA=`${CH.ano-1}-10-01`,fimA=`${CH.ano}-09-30`;
  const cur=days(est,ini,fim),ant=days(est,iniA,fimA);
  const meses=[...Array(12)].map((_,i)=>{const m=(9+i)%12,y=m>=9?CH.ano:CH.ano+1;return `${y}-${pad(m+1)}`});
  const tot=(L,k)=>sum(L.filter(d=>d.data.slice(0,7)===k).map(chuvaD));
  const temC=k=>cur.some(d=>d.data.slice(0,7)===k),temA=k=>ant.some(d=>d.data.slice(0,7)===k);
  const lab=meses.map(k=>MES[+k.slice(5)-1]);
  const A=meses.map(k=>temC(k)?+tot(cur,k).toFixed(1):null),B=meses.map(k=>{const k0=(+k.slice(0,4)-1)+k.slice(4);return temA(k0)?+tot(ant,k0).toFixed(1):null});
  // comparação na mesma data do ano anterior
  const ate=cur.length?cur[cur.length-1].data:null,ateA=ate?(+ate.slice(0,4)-1)+ate.slice(4):null;
  const total=sum(cur.map(chuvaD)),totA=ate?sum(ant.filter(d=>d.data<=ateA).map(chuvaD)):null;
  return {tit:`Ano hidrológico ${CH.ano}/${String(CH.ano+1).slice(2)}`,sub:'1 de outubro a 30 de setembro',lab,keys:meses,A,B,
   leg:[`${CH.ano}/${String(CH.ano+1).slice(2)}`,`${CH.ano-1}/${String(CH.ano).slice(2)}`],
   kpi:[[fn(total,0)+' mm',ate?'até '+fdate(ate):'sem leituras'],[totA!=null&&ant.length?fn(totA,0)+' mm':'—','mesmo período do ano anterior'],[String(cur.filter(d=>chuvaD(d)>=1).length),'dias com chuva ≥ 1 mm']],
   prev:days(est,`${CH.ano-1}-10-01`,`${CH.ano}-09-30`).length>0,next:CH.ano<anoHid(last),un:'mm por mês'};
 }
 if(CH.v==='mes'){
  const [y,m]=CH.mes.split('-').map(Number),n=new Date(y,m,0).getDate();
  const L=days(est,`${CH.mes}-01`,`${CH.mes}-${pad(n)}`),by=new Map(L.map(d=>[d.data,d]));
  const keys=[...Array(n)].map((_,i)=>`${CH.mes}-${pad(i+1)}`);
  const A=keys.map(k=>by.has(k)?+chuvaD(by.get(k)).toFixed(1):null),mx=L.length?L.reduce((a,d)=>chuvaD(d)>chuvaD(a)?d:a):null;
  const pm=`${m===1?y-1:y}-${pad(m===1?12:m-1)}`;
  return {tit:`${MESL[m-1][0].toUpperCase()+MESL[m-1].slice(1)} de ${y}`,sub:'precipitação diária',lab:keys.map(k=>String(+k.slice(8))),keys,A,
   kpi:[[fn(sum(L.map(chuvaD)),0)+' mm','total do mês'],[String(L.filter(d=>chuvaD(d)>=1).length),'dias com chuva ≥ 1 mm'],[mx&&chuvaD(mx)>0?fn(chuvaD(mx),1)+' mm':'—',mx&&chuvaD(mx)>0?'máximo, a '+fdate(mx.data):'máximo diário']],
   prev:days(est,`${pm}-01`,`${pm}-31`).length>0,next:CH.mes<last.slice(0,7),un:'mm por dia'};
 }
 const d=days(est,CH.dia,CH.dia)[0],H=d?.h||[];
 const A=[...Array(24)].map((_,i)=>H[i]?+(H[i].p||0).toFixed(1):null),mx=A.reduce((a,v,i)=>v!=null&&v>(A[a]??-1)?i:a,0);
 return {tit:fdate(CH.dia),sub:H.some(Boolean)?'precipitação horária':'sem dados horários para este dia',lab:[...Array(24)].map((_,i)=>pad(i)+'h'),keys:null,A,
  kpi:[[d?fn(chuvaD(d),1)+' mm':'—','total do dia'],[String(A.filter(v=>v>=0.2).length),A.filter(v=>v>=0.2).length===1?'hora com chuva':'horas com chuva'],[A[mx]>0?fn(A[mx],1)+' mm/h':'—',A[mx]>0?'intensidade máxima, às '+pad(mx)+'h':'intensidade máxima']],
  prev:days(est,addD(CH.dia,-1),addD(CH.dia,-1)).length>0,next:CH.dia<last,un:'mm por hora'};
}
function vChuva(est,last){
 if(!last)return '';const D=chuvaDados(est.id,last);
 const seg=`<div class="seg" role="tablist" aria-label="Escala da precipitação">${[['ano','Ano hidrológico'],['mes','Mensal'],['dia','Diário']].map(([k,t])=>`<button class="${CH.v===k?'on':''}" data-chv="${k}" role="tab" aria-selected="${CH.v===k}">${t}</button>`).join('')}</div>`;
 const nav=`<div class="row" style="gap:6px;align-items:center"><button class="btn sm" data-chnav="-1" ${D.prev?'':'disabled'} aria-label="Período anterior">‹</button><b style="min-width:10ch;text-align:center">${esc(D.tit)}</b><button class="btn sm" data-chnav="1" ${D.next?'':'disabled'} aria-label="Período seguinte">›</button></div>`;
 return `<div class="card sec"><div class="row" style="justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="margin:0">Precipitação</h2>${seg}</div>
  <div class="row" style="justify-content:space-between;align-items:center;margin:12px 0 4px;flex-wrap:wrap;gap:8px">${nav}<span class="note" style="margin:0">${esc(D.sub)}${CH.v!=='dia'?' · toque numa barra para ver o detalhe':''}</span></div>
  <div class="grid k3" style="margin:10px 0">${D.kpi.map(([v,l])=>`<div class="kpi"><div class="v" style="font-size:22px">${v}</div><div class="s">${esc(l)}</div></div>`).join('')}</div>
  <div class="chart" style="height:240px"><canvas id="chChuva" aria-label="Gráfico de precipitação, ${esc(D.un)}"></canvas></div></div>`;
}
function chuvaNav(dir){
 if(CH.v==='ano')CH.ano+=dir;
 else if(CH.v==='mes'){const [y,m]=CH.mes.split('-').map(Number),t=new Date(y,m-1+dir,1);CH.mes=`${t.getFullYear()}-${pad(t.getMonth()+1)}`}
 else CH.dia=addD(CH.dia,dir);
}
function chuvaAbrir(i){// do ano para o mês, do mês para o dia
 const est=S.estacoes.get(metEst);const D=est&&chuvaDados(est.id,lastDay(est.id));if(!D?.keys?.[i])return;
 if(CH.v==='ano'){CH.mes=D.keys[i];CH.v='mes'}else if(CH.v==='mes'){CH.dia=D.keys[i];CH.v='dia'}
}

/* ---------- Horas de frio ---------- */
const CHILL=[
 {k:'hf',t:'Horas < 7,2 °C',u:'HF',def:550,src:'550 h abaixo de 7 °C entre 15 de outubro e 15 de fevereiro: valor do Caderno de Especificações da Pera Rocha do Oeste (DGADR, a partir de Couto, 1979). Outros autores indicam 550–800 h; um estudo em câmara a 3 °C aponta ≈ 750 h.',d:'Modelo clássico (Weinberger): cada hora abaixo de 7,2 °C conta 1.'},
 {k:'hf0',t:'Horas 0–7,2 °C',u:'HF',def:550,src:'Couto (1979): a Rocha precisa em média de 500 a 550 horas entre 0 e 7,2 °C, de outubro a meados de fevereiro. É o modelo mostrado no Painel.',d:'Só conta horas entre 0 e 7,2 °C; as horas abaixo de zero não acumulam frio eficaz.'},
 {k:'utah',t:'Unidades Utah',u:'UF',def:550,src:'Equivalente às 550 h de frio (cada hora entre 2,5 e 9,1 °C vale 1 UF). Em invernos amenos o modelo Utah subestima o frio útil.',d:'Richardson et al. (1974): pesos de −1 a 1 por hora; temperaturas acima de 16 °C anulam frio. Acumulado não desce abaixo de zero.'},
 {k:'dyn',t:'Modelo Dinâmico',u:'porções',def:30,src:'≈ 30 porções: mediana de 31 CP para pereira (Fernandez et al., Agric. For. Meteorol. 2021); 750 h a 3 °C correspondem a cerca de 27–30 CP.',d:'Fishman & Erez (1987): acumula «porções» em dois passos; o calor moderado entre períodos frios não anula as porções já fixadas. Recomendado para climas amenos como o do Oeste.'},
 {k:'gdh',t:'Graus-hora de crescimento',u:'GDH',def:11800,src:'≈ 11 800 GDH depois de satisfeito o frio, até à floração: mediana para pereira (Fernandez et al., 2021). Estimativa grosseira para a Rocha.',d:'Anderson et al. (1986), base 4,5 °C, ótimo 25 °C, máx. 36 °C. Só começa a contar depois de atingida a necessidade de frio do Modelo Dinâmico; o objetivo corresponde à floração.'}];
let frEst=null,frMod='dyn';
const necOf=k=>{const v=num(cfg()['nec_'+k]);return v!=null&&v>0?v:CHILL.find(m=>m.k===k).def};
const utahW=t=>t<=1.4?0:t<=2.4?0.5:t<=9.1?1:t<=12.4?0.5:t<=15.9?0:t<=18?-0.5:-1;
const gdhH=t=>t<=4.5||t>=36?0:t<=25?12.5*(1+Math.cos(Math.PI+Math.PI*(t-4.5)/20.5)):20.5*(1+Math.cos(Math.PI/2+Math.PI/2*(t-25)/11));
function seasonStart(y){const[dd,mm]=(cfg().frioIni||'15-10').split('-').map(Number);return y+'-'+pad(mm||10)+'-'+pad(dd||15)}
// calcula uma época (início → 30 abr seguinte ou hoje), devolve série diária acumulada por modelo
function chillSeason(est,y){
 const from=seasonStart(y),to=(y+1)+'-04-30',ds_=days(est,from,to);if(!ds_.length)return null;const needDyn=necOf('dyn');
 const e0=4153.5,e1=12888.8,a0=139500,a1=2.567e18,slp=1.6,tm=277,aa=a0/a1,ee=e1-e0;
 let inter=0,acc={hf:0,hf0:0,utah:0,dyn:0,gdh:0},out=[],nh=0;
 let cur=from;const map=new Map(ds_.map(d=>[d.data,d]));const last=ds_[ds_.length-1].data;
 while(cur<=last){const d=map.get(cur);
  for(const x of (d?.h||[])){if(!x||x.t==null)continue;const t=x.t;nh++;
   if(t<7.2)acc.hf++;if(t>=0&&t<7.2)acc.hf0++;acc.utah=Math.max(0,acc.utah+utahW(t));if(acc.dyn>=needDyn)acc.gdh+=gdhH(t);
   const T=t+273.15,ft=slp*tm*(T-tm)/T,sr=Math.exp(ft),xi=sr/(1+sr),xs=aa*Math.exp(ee/T),ak=a1*Math.exp(-e1/T);
   const xv=xs-(xs-inter)*Math.exp(-ak);let dl=0;if(xv>=1){dl=xi*xv}inter=xv-dl;acc.dyn+=dl}
  out.push({d:cur,n:(d?.h||[]).filter(Boolean).length,...acc});cur=addD(cur,1)}
 const cov=out.filter(r=>r.n>=20).length/out.length;
 return{y,label:y+'/'+String(y+1).slice(2),from,rows:out,nh,cov,ok:cov>=0.9&&ds_[0].data<=addD(from,3)};
}
function frioData(estId){
 const last=lastDay(estId);if(!last)return null;
 const ly=+last.slice(0,4),cy=last>=seasonStart(ly)?ly:ly-1;
 const seasons=[];for(let y=cy;y>=cy-7;y--){const s_=chillSeason(estId,y);if(s_)seasons.push(s_)}
 if(!seasons.length||seasons[0].y!==cy)return null;
 const cs=seasons[0],now=cs.rows[cs.rows.length-1],dayN=cs.rows.length;
 const ok=seasons.slice(1).filter(s_=>s_.ok);
 const sameDate=s_=>s_.rows[Math.min(dayN,s_.rows.length)-1];
 const miss=cs.rows.filter(r=>r.n<20&&r.d<today()).length;
 // previsão: ao valor atual soma o incremento diário médio das épocas anteriores completas
 const fc=k=>{const tgt=necOf(k);if(now[k]>=tgt){const r=cs.rows.find(r=>r[k]>=tgt);return{done:true,d:r.d}}
  if(k==='gdh'&&now.dyn<necOf('dyn'))return{wait:true};
  const hist=ok.filter(s_=>s_.rows.length>dayN+5);if(!hist.length)return null;
  let v=now[k],i=dayN;const maxN=Math.max(...hist.map(s_=>s_.rows.length));
  while(i<maxN){const inc=hist.filter(s_=>s_.rows[i]).map(s_=>s_.rows[i][k]-s_.rows[i-1][k]);if(!inc.length)break;
   v+=sum(inc)/inc.length;i++;if(v>=tgt)return{d:addD(cs.from,i-1),n:hist.length}}
  return{never:true}};
 const avgAt=k=>{const pv=ok.filter(s_=>s_.rows.length>=dayN);return pv.length?{v:sum(pv.map(s_=>sameDate(s_)[k]))/pv.length,n:pv.length}:null};
 const reached=(s_,k)=>s_.rows.find(r=>r[k]>=necOf(k))?.d||null;
 return{seasons,cs,now,dayN,ok,sameDate,miss,fc,avgAt,reached};
}
const dg=k=>k==='dyn'?1:0;
const fcTxt=f=>!f?'Previsão quando houver épocas anteriores completas':f.done?'Atingido a '+fdate(f.d):f.wait?'Começa quando o frio estiver satisfeito':f.never?'Não atingido nas épocas anteriores até 30/04':'Previsto ≈ '+fdate(f.d);
function vFrio(){
 const tab=route()==='frio-detalhe'?'det':'res';
 const ests=all('estacoes');
 const tabs=`<div class="row" role="tablist" style="margin:-8px 0 18px;border-bottom:1px solid var(--line)">${[['frio','Resumo','res'],['frio-detalhe','Detalhe por modelo','det']].map(([h,l,k])=>`<a role="tab" aria-selected="${k===tab}" href="#${h}" style="padding:10px 14px;text-decoration:none;font-weight:600;border-bottom:3px solid ${k===tab?'var(--arG)':'transparent'};color:${k===tab?'var(--ink)':'var(--mute)'};margin-bottom:-1px">${l}</a>`).join('')}</div>`;
 const head=`<div class="top"><div><h1>Horas de frio</h1><p>Acumulação de frio invernal e calor de pré-floração, por época</p></div>`;
 if(!ests.length)return head+'</div>'+tabs+emptyBox('Sem estações','Registe uma estação e os seus dados horários.','');
 const est=S.estacoes.get(frEst)||stationOf();frEst=est.id;
 const ctl=`<div class="row"><select id="frEst" aria-label="Estação" style="width:auto">${ests.map(e=>`<option value="${esc(e.id)}" ${e.id===est.id?'selected':''}>${esc(e.nome)}</option>`).join('')}</select>
  ${tab==='det'?`<select id="frMod" aria-label="Modelo" style="width:auto">${CHILL.map(m=>`<option value="${m.k}" ${m.k===frMod?'selected':''}>${m.t}</option>`).join('')}</select>`:''}</div></div>`;
 const F=frioData(est.id);
 if(!F)return head+ctl+tabs+emptyBox('Sem dados horários nesta época','As horas de frio precisam de leituras horárias de temperatura desde o início da contagem.','');
 const sub=`${esc(est.nome)} · época ${F.cs.label} · ${fdate(F.cs.from)} a ${fdate(F.now.d)}${F.miss?` · ${F.miss} ${F.miss>1?'dias':'dia'} com horas em falta`:''}`;
 const foot=`<p class="note">Os valores de referência são aproximados: a necessidade de frio da Rocha varia com o clone, o porta-enxerto e o método de estudo. Ajuste-os em Definições.${F.ok.length?'':' As comparações e previsões aparecem quando houver épocas anteriores completas (o histórico ainda está a ser descarregado).'}</p>`;
 return head+ctl+tabs+(tab==='res'?frioResumo(F,sub):frioDetalhe(F,sub))+foot;
}
function frioResumo(F,sub){
 const{now}=F;const d=CHILL.find(m=>m.k==='dyn'),pd_=Math.min(100,now.dyn/necOf('dyn')*100);
 const cards=CHILL.map(m=>{const t=necOf(m.k),v=now[m.k],pc=Math.min(100,v/t*100),f=F.fc(m.k),a=F.avgAt(m.k);
  return `<a href="#frio-detalhe" data-frmod="${m.k}" class="card" style="text-decoration:none;display:block">
   <div class="row" style="justify-content:space-between"><h3>${m.t}</h3><span class="tag ${pc>=100?'t0':pc>=60?'t1':'t9'}">${fn(pc,0)} %</span></div>
   <div style="font:600 30px/1.1 Outfit,sans-serif;margin-top:8px">${fn(v,dg(m.k))} <span style="font-size:16px;color:var(--mute)">/ ${fn(t,dg(m.k))} ${m.u}</span></div>
   <div class="bar" style="margin:10px 0"><i style="width:${pc}%;background:${pc>=100?'var(--ok)':'var(--pear)'}"></i></div>
   <div style="font-size:14px">${pc>=100?'Necessidade satisfeita':'Faltam <b>'+fn(t-v,dg(m.k))+' '+m.u+'</b>'}</div>
   <div class="note" style="margin-top:4px">${fcTxt(f)}${a?` · média à mesma data ${fn(a.v,dg(m.k))}`:''}</div></a>`}).join('');
 return `<div class="hero" style="grid-template-columns:minmax(0,1fr)"><div><div style="opacity:.8;font-size:14px">${sub}</div>
  <h1 style="margin-top:8px">${pd_>=100?'Necessidade de frio satisfeita':`Frio a ${fn(pd_,0)} % do objetivo`}</h1>
  <div style="margin-top:6px;opacity:.85">Referência: Modelo Dinâmico, ${fn(now.dyn,1)} de ${fn(necOf('dyn'),1)} porções · ${fcTxt(F.fc('dyn'))}</div></div></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(160px,46%),1fr))" data-frio>${cards}</div>
  <div class="card sec"><h2>Progresso de todos os modelos</h2><p class="note">Percentagem da necessidade atingida em cada dia da época atual. Toque num modelo acima para ver o detalhe.</p><div class="chart" style="height:300px"><canvas id="chFrioAll"></canvas></div></div>`;
}
function frioDetalhe(F,sub){
 const M=CHILL.find(m=>m.k===frMod),k=frMod,t=necOf(k),v=F.now[k],pc=Math.min(100,v/t*100),f=F.fc(k),a=F.avgAt(k),c=cfg();
 // acumulado por mês na época atual
 const byM={};let prevV=0;for(const r of F.cs.rows){const mk=r.d.slice(0,7);byM[mk]=(byM[mk]||0)+(r[k]-prevV);prevV=r[k]}
 const mx=Math.max(1,...Object.values(byM));
 const last=F.cs.rows.slice(-21).reverse();
 return `<div class="hero" style="grid-template-columns:minmax(0,1fr)"><div><div style="opacity:.8;font-size:14px">${sub}</div>
  <h1 style="margin-top:8px">${M.t}: ${fn(v,dg(k))} ${M.u}</h1>
  <div style="margin-top:6px;opacity:.85">${fn(pc,0)} % da necessidade (${fn(t,dg(k))} ${M.u})${pc<100?', faltam '+fn(t-v,dg(k)):''} · ${fcTxt(f)}${a?` · ${v>=a.v?'acima':'abaixo'} da média de ${a.n} épocas à mesma data (${fn(a.v,dg(k))})`:''}</div>
  <div class="bar" style="margin-top:14px;background:rgba(255,255,255,.15)"><i style="width:${pc}%"></i></div></div></div>
 <div class="grid c2">
  <div class="card"><h2>Época atual e anteriores</h2><p class="note">Acumulado diário desde ${(c.frioIni||'15-10').replace('-','/')}; linha tracejada = necessidade.</p><div class="chart" style="height:320px"><canvas id="chFrio"></canvas></div></div>
  <div class="card"><h2>Sobre o modelo</h2><p style="font-size:15px">${M.d}</p><h3 style="margin-top:14px">Necessidade usada</h3><p style="font-size:15px;margin:6px 0">${fn(t,dg(k))} ${M.u}</p><p class="note">${M.src}</p></div>
 </div>
 <div class="grid c2e sec" style="align-items:start">
  <div class="card"><h2>Acumulado por mês</h2><p class="note">Época ${F.cs.label}</p><div class="steps" style="margin-top:10px">${Object.entries(byM).map(([mk,val])=>`<div><div class="row" style="justify-content:space-between;font-size:14px"><span>${pd(mk+'-01').toLocaleDateString('pt-PT',{month:'long',year:'numeric'})}</span><b>${fn(val,dg(k))} ${M.u}</b></div><div class="bar"><i style="width:${Math.max(0,val)/mx*100}%"></i></div></div>`).join('')}</div></div>
  <div class="card"><h2>Últimos 21 dias</h2><p class="note" style="margin:0">O acumulado de cada dia; o gráfico de cima mostra a época toda.</p>
   ${det('frioTab','Ver os valores dia a dia',`<div class="scroll"><table><thead><tr><th>Dia</th><th class="n">No dia</th><th class="n">Acumulado</th><th class="n">Horas</th></tr></thead><tbody>${last.map((r,i)=>{const prev=F.cs.rows[F.cs.rows.indexOf(r)-1];const dv=r[k]-(prev?prev[k]:0);return `<tr><td>${fdate(r.d)}</td><td class="n">${fn(dv,dg(k)||1)}</td><td class="n">${fn(r[k],dg(k))}</td><td class="n">${r.n<20?`<span class="tag t1">${r.n}/24</span>`:r.n}</td></tr>`}).join('')}</tbody></table></div>`,'21 dias')}</div>
 </div>
 <div class="card sec"><h2>Comparação entre épocas</h2><p class="note">Valor à mesma data (dia ${F.dayN} da época), total até 30 de abril e data em que a necessidade foi atingida.</p>
 <div class="scroll"><table class="stack"><thead><tr><th>Época</th><th class="n">À mesma data</th><th class="n">Total da época</th><th>Necessidade atingida</th><th class="n">Dias com dados</th></tr></thead>
 <tbody>${F.seasons.map(s_=>{const cur=s_===F.cs,okS=cur||s_.ok,z=s_.rows[s_.rows.length-1],rd=okS?F.reached(s_,k):null;
  return `<tr><td><b>${s_.label}</b></td><td class="n">${okS?fn(F.sameDate(s_)[k],dg(k)):'–'}</td><td class="n">${cur?'em curso':okS?fn(z[k],dg(k)):'–'}</td><td>${rd?fdate(rd):okS?(cur?'ainda não':'não atingida'):'–'}</td><td class="n">${s_.rows.filter(r=>r.n>=20).length}${okS?'':' <span class="tag t1">incompleta</span>'}</td></tr>`}).join('')}</tbody></table></div></div>`;
}

/* ---------- Previsão (Open-Meteo, Póvoa – Cadaval) ---------- */
const WTXT=c=>c===0?'Céu limpo':c<=2?'Pouco nublado':c===3?'Nublado':c<=48?'Nevoeiro':c<=57?'Chuvisco':c<=67?'Chuva':c<=77?'Neve':c<=82?'Aguaceiros':'Trovoada';
function wIcon(c,sz=40){
 // ícones de linha com as cores da app (estilo B); animações e cores do modo escuro em estilo.css (.wi .b-*)
 const st='fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
 const sun=(x,y,r)=>`<g ${st} class="b-sun"><g class="wi-rays" style="transform-origin:${x}px ${y}px">${[...Array(8)].map((_,i)=>{const a=i*Math.PI/4;return `<line x1="${(x+Math.cos(a)*(r+3)).toFixed(1)}" y1="${(y+Math.sin(a)*(r+3)).toFixed(1)}" x2="${(x+Math.cos(a)*(r+6)).toFixed(1)}" y2="${(y+Math.sin(a)*(r+6)).toFixed(1)}"/>`}).join('')}</g><circle class="wi-glow" style="transform-origin:${x}px ${y}px" cx="${x}" cy="${y}" r="${r}"/></g>`;
 const cl=(d,cls='')=>`<g class="wi-cl ${cls}"><path class="b-cl${d?' d':''}" d="M14 35h19a7 7 0 0 0 .5-14 9 9 0 0 0-17 2.5A6 6 0 0 0 14 35z" ${st}/></g>`;
 const dr=n=>`<g ${st} class="b-dr">${[...Array(n)].map((_,i)=>`<line class="wi-dr" style="animation-delay:${(i*.3).toFixed(2)}s" x1="${18+i*6}" y1="39" x2="${16+i*6}" y2="44"/>`).join('')}</g>`;
 let g;
 if(c===0)g=sun(24,24,8);
 else if(c<=2)g=sun(17,16,6)+cl(0);
 else if(c===3)g=cl(0,'wi-back')+cl(1);
 else if(c<=48)g=cl(0)+`<g ${st} class="b-fog"><line class="wi-fog" x1="10" y1="40" x2="38" y2="40"/><line class="wi-fog b" x1="15" y1="45" x2="33" y2="45"/></g>`;
 else if(c<=57)g=cl(0)+dr(2);
 else if(c<=67)g=cl(1)+dr(3);
 else if(c<=77)g=cl(0)+`<g ${st} class="b-sn">${[18,24,30].map((x,i)=>`<path class="wi-sn" style="animation-delay:${i*.5}s" d="M${x} 39v5M${x-2.2} 41.5h4.4"/>`).join('')}</g>`;
 else if(c<=82)g=sun(15,14,5)+cl(1)+dr(2);
 else g=cl(1)+`<path class="wi-bolt b-bolt" d="M25 33l-5 8h5l-2 6 7-9h-5l3-5z" ${st} stroke-width="1.8"/>`;
 return `<svg class="wi" viewBox="0 0 48 48" width="${sz}" height="${sz}" role="img" aria-label="${WTXT(c)}" style="overflow:visible">${g}</svg>`;
}


const PV=()=>{const p=S.config.get('previsao');return p&&p.d&&Array.isArray(p.d.time)&&p.h&&Array.isArray(p.h.time)?p:null};
function prevAnalysis(p){
 const H=p.h,n=H.time.length,days=p.d.time.map(()=>({geada:0,wet:0,wt:[],jan:[]}));
 for(let i=0;i<n;i++){const k=p.d.time.indexOf(H.time[i].slice(0,10));if(k<0)continue;const D=days[k],t=H.t[i];
  if(t<=0)D.geada++;
  const w=(H.lw?.[i]??0)>=50||(H.hr[i]??0)>=92||(H.p[i]??0)>=0.2;if(w){D.wet++;D.wt.push(t)}
  const hh=+H.time[i].slice(11,13);const past=k===0&&H.time[i].slice(0,10)===today()&&hh<new Date().getHours();
  let ok=!past&&hh>=6&&hh<=20&&t>=5&&t<=25&&(H.w[i]??99)<15&&(H.g[i]??99)<30;
  for(let j=i;j<Math.min(n,i+4)&&ok;j++)if((H.p[j]??0)>0.1||(H.pp[j]??0)>=30)ok=false;
  if(ok)D.jan.push(hh)}
 let PDf={};try{const e_=stationOf();if(e_)PDf=pedHoras(horas(e_,addD(today(),-6),p.d.time[p.d.time.length-1]))}catch(_){}
 for(const [k_,D] of days.entries()){const T=D.wt.length?sum(D.wt)/D.wt.length:null;const z=PDf[p.d.time[k_]];D.ped=z?.n||0;D.T=z?.Ti??T;
  const bl=[];for(const h of D.jan){const l=bl[bl.length-1];if(l&&h===l[1]+1)l[1]=h;else bl.push([h,h])}D.blocos=bl}
 return days;
}
function prevAlerts(p,A){
 const out=[],dn=i=>i===0?'Hoje':i===1?'Amanhã':pd(p.d.time[i]).toLocaleDateString('pt-PT',{weekday:'long'}).replace(/^./,c=>c.toUpperCase());
 const fr=A.findIndex(D=>D.geada>0);if(fr>=0)out.push([2,'Geada',`${dn(fr)}: ${A[fr].geada} h com temperatura ≤ 0 °C (mín. ${fn(p.d.tmin[fr])} °C)`]);
 const pe=A.findIndex(D=>D.ped>=1);if(pe>=0)out.push([A[pe].ped>=2?2:1,'Pedrado previsto',`${dn(pe)}: ${A[pe].wet} h de humectação a ${fn(A[pe].T)} °C, infeção ${['','leve','moderada','grave'][A[pe].ped]}`]);
 const rn=p.d.p.findIndex(x=>x>=10);if(rn>=0)out.push([1,'Chuva forte',`${dn(rn)}: ${fn(p.d.p[rn])} mm (probabilidade ${p.d.pp[rn]??'–'} %)`]);
 const gu=p.d.g.findIndex(x=>x>=50);if(gu>=0)out.push([1,'Vento forte',`${dn(gu)}: rajadas até ${fn(p.d.g[gu],0)} km/h`]);
 const jn=A.findIndex(D=>D.blocos.some(b=>b[1]-b[0]>=2));
 if(jn>=0){const b=A[jn].blocos.find(b=>b[1]-b[0]>=2);out.push([0,'Janela de tratamento',`${dn(jn)} das ${pad(b[0])}:00 às ${pad(b[1]+1)}:00 (vento fraco e sem chuva nas 4 h seguintes)`])}
 else out.push([1,'Janela de tratamento','Sem janelas favoráveis nos próximos 7 dias']);
 return out;
}
function prevStrip(p,compact){
 return `<div class="scroll" style="margin-top:12px"><div style="display:grid;grid-template-columns:repeat(${p.d.time.length},minmax(${compact?96:110}px,1fr));gap:8px">${p.d.time.map((t,i)=>`<button type="button" class="pday${i===PVD?' on':''}" style="--i:${i}" data-pday="${i}" aria-pressed="${i===PVD}">
  <div style="font-weight:600;font-size:14px">${i===0?'Hoje':i===1?'Amanhã':pd(t).toLocaleDateString('pt-PT',{weekday:'short'}).replace('.','')}</div><div class="note" style="margin:0">${pd(t).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'})}</div>
  <div style="margin:6px auto 2px;width:44px" title="${WTXT(p.d.wc[i])}">${wIcon(p.d.wc[i],56)}</div>
  <div style="font:600 18px Outfit,sans-serif"><span style="color:var(--alert)">${fn(p.d.tmax[i],0)}°</span> <span style="color:var(--blue)">${fn(p.d.tmin[i],0)}°</span></div>
  <div style="font-size:13px;color:${p.d.p[i]>=1?'var(--blue)':'var(--mute)'};margin-top:4px">${fn(p.d.p[i],1)} mm · ${p.d.pp[i]??0} %</div>
  <div style="font-size:13px;color:var(--mute)">Rajada ${fn(p.d.g[i],0)} km/h</div></button>`).join('')}</div></div>${compact?'':'<div id="pdet"></div>'}`;
}
const updTxt=p=>new Date(p.atualizado).toLocaleString('pt-PT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});

/* ---------- Comparar anos ---------- */
const CPV=[
 {k:'tmed',t:'Temperatura média',u:'°C',agg:'mean',f:d=>d.tmed},
 {k:'tmax',t:'Temperatura máxima',u:'°C',agg:'mean',f:d=>d.tmax},
 {k:'tmin',t:'Temperatura mínima',u:'°C',agg:'mean',f:d=>d.tmin},
 {k:'chuva',t:'Precipitação',u:'mm',agg:'sum',f:d=>d.chuva},
 {k:'hr',t:'Humidade relativa',u:'%',agg:'mean',f:d=>d.hr},
 {k:'molh',t:'Horas de humectação',u:'h',agg:'sum',f:d=>d.molh},
 {k:'et0',t:'ET₀ (Hargreaves)',u:'mm',agg:'sum',f:(d,e)=>et0(d,e.lat)},
 {k:'gd10',t:'Graus-dia base 10 °C',u:'GD',agg:'sum',f:d=>gd(d,10,31)},
 {k:'hf',t:'Horas abaixo de 7,2 °C',u:'h',agg:'sum',f:d=>(d.h||[]).filter(x=>x&&x.t!=null&&x.t<7.2).length},
 {k:'geada',t:'Horas de geada (≤ 0 °C)',u:'h',agg:'sum',f:d=>(d.h||[]).filter(x=>x&&x.t!=null&&x.t<=0).length},
 {k:'quente',t:'Horas acima de 30 °C',u:'h',agg:'sum',f:d=>(d.h||[]).filter(x=>x&&x.t!=null&&x.t>30).length}];
const CP={est:null,v:'tmed',per:'civil',anos:null};
const MES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
function compData(){
 const est=S.estacoes.get(CP.est)||stationOf();if(!est)return null;CP.est=est.id;
 const V=CPV.find(v=>v.k===CP.v),ag=CP.per==='agricola';
 const ds_=all('meteo').filter(d=>d.est===est.id&&d.data);
 const years={};// ano -> {m:[12 arrays], days:[{i,v}]}
 for(const d of ds_){const y=+d.data.slice(0,4),mo=+d.data.slice(5,7)-1;const Y=ag?(mo>=9?y+1:y):y;
  const idx=ag?(mo+3)%12:mo;const val=V.f(d,est);if(val==null||!isFinite(val))continue;
  const yr=years[Y]=years[Y]||{m:Array.from({length:12},()=>[]),days:[]};yr.m[idx].push(val);
  const start=ag?pd((Y-1)+'-10-01'):pd(Y+'-01-01');yr.days.push({i:Math.round((pd(d.data)-start)/864e5),v:val})}
 const lab=Y=>ag?(Y-1)+'/'+String(Y).slice(2):String(Y);
 const list=Object.keys(years).sort().reverse().map(Y=>{const yr=years[Y];yr.days.sort((a,b)=>a.i-b.i);
  const dim=i=>{const mo=ag?(i+9)%12:i,yy=ag?(mo>=9?Y-1:+Y):+Y;return new Date(yy,mo+1,0).getDate()};
  const m=yr.m.map((a,i)=>a.length?{v:V.agg==='sum'?sum(a):sum(a)/a.length,cov:a.length/dim(i)}:null);
  const nd=yr.days.length,tot=V.agg==='sum'?sum(yr.days.map(x=>x.v)):sum(yr.days.map(x=>x.v))/Math.max(1,nd);
  return{Y,label:lab(Y),m,nd,tot,days:yr.days}});
 return{est,V,ag,list};
}
function vComp(){
 const ests=all('estacoes');const C=compData();
 const head=`<div class="top"><div><h1>Comparar anos</h1><p>Compare qualquer variável entre todos os anos com registos</p></div>`;
 if(!C)return head+'</div>'+emptyBox('Sem estações','Registe uma estação primeiro.','');
 const{est,V,ag,list}=C;
 const ctl=`<div class="row"><select id="cpEst" aria-label="Estação" style="width:auto">${ests.map(e=>`<option value="${esc(e.id)}" ${e.id===est.id?'selected':''}>${esc(e.nome)}</option>`).join('')}</select>
 <select id="cpVar" aria-label="Variável" style="width:auto">${CPV.map(v=>`<option value="${v.k}" ${v.k===V.k?'selected':''}>${v.t}</option>`).join('')}</select>
 <select id="cpPer" aria-label="Período" style="width:auto"><option value="civil" ${!ag?'selected':''}>Ano civil (jan–dez)</option><option value="agricola" ${ag?'selected':''}>Ano agrícola (out–set)</option></select></div></div>`;
 if(!list.length)return head+ctl+emptyBox('Sem dados','Ainda não há leituras para esta estação.','');
 const sel=CP.anos||list.slice(0,6).map(x=>x.Y);
 const cur=list[0],prevs=list.slice(1);
 const full=prevs.filter(x=>x.nd>=330);
 const mM=arr=>Array.from({length:12},(_,i)=>{const a=arr.map(x=>x.m[i]).filter(c=>c&&c.cov>=0.8);return a.length?sum(a.map(c=>c.v))/a.length:null});
 const meanM=mM(list),meanPrev=mM(prevs);
 const meanTot=full.length?sum(full.map(x=>x.tot))/full.length:null;
 // ano em curso face à média dos anos anteriores, nos meses completos
 const cmp=cur.m.map((c,i)=>c&&c.cov>=0.8&&meanPrev[i]!=null?c.v-meanPrev[i]:null).filter(x=>x!=null);
 const dlt=cmp.length?(V.agg==='sum'?sum(cmp):sum(cmp)/cmp.length):null;
 const lo=i=>Math.min(...list.map(x=>x.m[i]?.v).filter(x=>x!=null)),hi=i=>Math.max(...list.map(x=>x.m[i]?.v).filter(x=>x!=null));
 const heat=(v,i)=>{if(v==null)return '';const a=lo(i),b=hi(i);if(b<=a)return '';const t=(v-a)/(b-a);const warm=['chuva','hr','molh','hf','geada'].includes(V.k)?'37,99,168':'198,58,34';return `background:rgba(${warm},${(0.08+t*0.42).toFixed(2)})`};
 const months=ag?[...MES.slice(9),...MES.slice(0,9)]:MES;
 const dg_=V.u==='°C'||V.u==='mm'?1:0;
 return head+ctl+`
 <div class="hero" style="grid-template-columns:minmax(0,1fr)"><div><div style="opacity:.8;font-size:14px">${esc(est.nome)} · ${list.length} ${ag?'anos agrícolas':'anos'} com registos (${list[list.length-1].label} a ${list[0].label})</div>
  <h1 style="margin-top:8px">${dlt==null?`${V.t} em ${cur.label}`:`${V.t}: ${cur.label} ${dlt>=0?'acima':'abaixo'} da média`}</h1>
  ${dlt==null?'<div style="margin-top:6px;opacity:.85">Ainda sem anos anteriores com meses completos para comparar</div>':''}${dlt!=null?`<div style="margin-top:6px;opacity:.85">${dlt>=0?'+':'−'}${fn(Math.abs(dlt),dg_)} ${V.u} ${V.agg==='sum'?'acumulados':'em média por mês'} face à média dos anos anteriores, nos ${cmp.length} meses completos</div>`:''}
  <div class="kp" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">
   <div><b>${fn(cur.tot,dg_)} ${V.u}</b><span>${cur.label} até agora (${cur.nd} dias)</span></div>
   <div><b>${meanTot!=null?fn(meanTot,dg_)+' '+V.u:'–'}</b><span>Média dos anos anteriores completos (${full.length})</span></div>
   ${full.length>=2?(()=>{const mx=full.reduce((a,b)=>b.tot>a.tot?b:a),mn=full.reduce((a,b)=>b.tot<a.tot?b:a);return `<div><b>${mx.label}</b><span>Ano mais alto: ${fn(mx.tot,dg_)} ${V.u}</span></div><div><b>${mn.label}</b><span>Ano mais baixo: ${fn(mn.tot,dg_)} ${V.u}</span></div>`})():''}
  </div></div></div>
 <div class="card"><div class="row" style="justify-content:space-between"><h2>${V.agg==='sum'?'Acumulado ao longo do ano':'Evolução ao longo do ano (média móvel de 7 dias)'}</h2></div>
  <div class="row" style="margin:10px 0">${list.map(x=>`<button class="btn sm" data-cpano="${x.Y}" aria-pressed="${sel.includes(x.Y)}" style="${sel.includes(x.Y)?'background:var(--side);color:#fff;border-color:transparent':''}">${x.label}</button>`).join('')}<button class="btn sm" id="cpAll">Repor</button></div>
  <div class="chart" style="height:340px"><canvas id="chComp"></canvas></div></div>
 <div class="card sec"><h2>Valores mensais por ano</h2><p class="note">${V.agg==='sum'?'Total':'Média'} de cada mês; cor mais forte = valor mais alto nesse mês entre todos os anos. * = mês com menos de 80 % dos dias registados.</p>
  
  ${det('cmpTab','Ver os valores de cada mês',`<div class="scroll"><table><thead><tr><th>${ag?'Ano agrícola':'Ano'}</th>${months.map(m=>`<th class="n">${m}</th>`).join('')}<th class="n">${V.agg==='sum'?'Total':'Média'}</th><th class="n">Dias</th></tr></thead>
  <tbody>${list.map(x=>`<tr><td><b>${x.label}</b></td>${x.m.map((c,i)=>`<td class="n" style="${c?heat(c.v,i):''}">${c?fn(c.v,dg_)+(c.cov<0.8?'*':''):''}</td>`).join('')}<td class="n"><b>${fn(x.tot,dg_)}</b>${x.nd<330?'*':''}</td><td class="n">${x.nd}</td></tr>`).join('')}
  <tr><td><b>Média de todos</b></td>${meanM.map(v=>`<td class="n"><b>${v==null?'':fn(v,dg_)}</b></td>`).join('')}<td class="n"><b>${meanTot!=null?fn(meanTot,dg_):''}</b></td><td></td></tr></tbody></table></div>`,`${list.length} anos`)}</div>
 <p class="note">Os anos vão aparecendo à medida que o histórico das estações é descarregado. A média usa apenas meses com pelo menos 80 % dos dias registados e anos com pelo menos 330 dias.</p>`;
}

/* ---------- O dia, hora a hora ---------- */
// O tempo instantâneo da estação, hora a hora. Nos últimos 7 dias as leituras são da Ecowitt
// (registos de 30 min agregados por hora); nos dias mais antigos são do Weather Underground.
function diaDados(estId,last){
 const dia=metDia&&metDia<=last&&days(estId,metDia,metDia).length?metDia:last;   // mudar de estação volta ao último dia
 const d=days(estId,dia,dia)[0]||null;
 const H=[...Array(24)].map((_,i)=>(d?.h||[]).find(x=>x&&x.h===i)||null);
 const sem=[...Array(7)].map((_,i)=>addD(last,-6+i));
 const comDados=new Set(days(estId,sem[0],last).map(x=>x.data));
 return {dia,d,H,sem,comDados,tem:k=>H.some(x=>x&&x[k]!=null),
  prev:days(estId,addD(dia,-1),addD(dia,-1)).length>0,next:dia<last};
}
const nomeEst=x=>{const id=x?.viz||x?.pviz;return S.estacoes.get(id)?.nome||id||'estação vizinha'};
function vDia(est,last){
 if(!last)return '';
 const D=diaDados(est.id,last),hs=D.H.filter(Boolean);
 const sem=`<div class="seg" role="tablist" aria-label="Últimos 7 dias">${D.sem.map(k=>{const on=k===D.dia;
  return `<button class="${on?'on':''}" data-metdia="${esc(k)}" role="tab" aria-selected="${on}" ${D.comDados.has(k)?'':'disabled'}>${esc(pd(k).toLocaleDateString('pt-PT',{weekday:'short'}).replace('.',''))} ${+k.slice(8)}</button>`}).join('')}</div>`;
 const nav=`<div class="row" style="gap:6px;align-items:center"><button class="btn sm" data-dianav="-1" ${D.prev?'':'disabled'} aria-label="Dia anterior">‹</button><b style="min-width:12ch;text-align:center">${esc(fdate(D.dia))}</b><button class="btn sm" data-dianav="1" ${D.next?'':'disabled'} aria-label="Dia seguinte">›</button></div>`;
 const head=`<div class="card sec" id="cardDia"><div class="row" style="justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="margin:0">O dia, hora a hora</h2><div class="scroll">${sem}</div></div>
  <div class="row" style="justify-content:space-between;align-items:center;margin:12px 0 4px;flex-wrap:wrap;gap:8px">${nav}<span class="note" style="margin:0">${hs.length?esc(D.d.fonte||'CSV / manual')+' · '+hs.length+(hs.length===1?' hora':' horas'):'sem dados horários'}</span></div>`;
 if(!hs.length)return head+`<p class="note">Este dia só tem o resumo diário, sem leituras hora a hora.${D.sem.includes(D.dia)?'':' Os últimos 7 dias estão sempre hora a hora.'}</p></div>`;
 const t=hs.map(x=>x.t).filter(v=>v!=null),vv=hs.map(x=>x.v).filter(v=>v!=null),gg=hs.map(x=>x.g).filter(v=>v!=null);
 const chuva=sum(hs.map(x=>x.p||0)),molh=hs.filter(wet).length;
 const medidas=hs.filter(x=>canalMedido(D.d,x)).length;
 const outras=hs.filter(x=>valorFolha(x.w)!=null&&!canalMedido(D.d,x)).length;
 const estimadas=hs.length-medidas-outras;
 const cobertura=[medidas?medidas+' h com sensor':'',outras?outras+' h com valor registado':'',estimadas?estimadas+' h estimadas':''].filter(Boolean).join(' · ');
 const kpi=[[fn(sum(t)/t.length)+' °C',`mín ${fn(Math.min(...t))} · máx ${fn(Math.max(...t))}`,'Temperatura'],
  [fn(chuva,1)+' mm',`${hs.filter(x=>(x.p||0)>=0.2).length} h com chuva`,'Chuva'],
  [vv.length?fn(Math.max(...vv))+' km/h':'—',gg.length?'rajada '+fn(Math.max(...gg))+' km/h':'média horária mais alta','Vento'],
  [molh+' h',cobertura,'Folha molhada']];
 const nViz=hs.filter(x=>x.viz).length,nEra=hs.filter(x=>x.e).length,nPviz=hs.filter(x=>x.pviz).length,nomeViz=esc(nomeEst(hs.find(x=>x.viz||x.pviz)));
 const col=[['h','Hora',x=>pad(x.h)+'h'+(x.viz?' '+etq('viz'):x.e?' '+etq('est','reconstrução ERA5: a estação não mediu esta hora'):x.fc?' '+etq('prev'):''),''],['t','T °C',x=>fn(x.t),'n'],['hr','HR %',x=>fn(x.hr,0),'n'],['p','Chuva mm',x=>fn(x.p,1),'n'],
  ['v','Vento km/h',x=>fn(x.v),'n'],['g','Rajada km/h',x=>fn(x.g),'n'],['rad','Rad. W/m²',x=>fn(x.rad,0),'n'],['w','Folha',x=>{
   const n=canalMedido(D.d,x),v=valorFolha(x.w);
   return n?fn(v,1)+' % · C'+n:v==null?'Estimada':fn(v,1)+' (reg.)';
  },'n']]
  .filter(([k])=>k==='h'||D.tem(k));
 return head+`<div class="grid k4" style="margin:10px 0">${kpi.map(([v,l,t_])=>`<div class="kpi"><div class="l">${esc(t_)}</div><div class="v" style="font-size:22px">${v}</div><div class="s">${esc(l)}</div></div>`).join('')}</div>
  <div class="chart" style="height:240px"><canvas id="chDia" aria-label="Temperatura e chuva hora a hora"></canvas></div>
  ${det('diaTab','Ver as horas em tabela',`<div class="scroll" style="margin-top:12px"><table><thead><tr>${col.map(([,l,,c])=>`<th class="${c}">${esc(l)}</th>`).join('')}</tr></thead>
  <tbody>${hs.map(x=>`<tr${wet(x)?' style="background:color-mix(in srgb,var(--blue) 12%,transparent)"':''}>${col.map(([,,f,c])=>`<td class="${c}">${f(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,`${hs.length} ${hs.length===1?'hora':'horas'}`)}
  <p class="note">As horas a azul contam como folha molhada.${medidas?' A percentagem é o máximo horário e C indica o canal da Ecowitt.':''}${estimadas?' Nas horas estimadas usam-se a chuva e a humidade relativa.':''}${nViz?` ${nViz} ${nViz===1?'hora medida':'horas medidas'} pela ${nomeViz}, porque esta estação esteve parada.`:''}${nPviz?` A chuva da hora em que a estação voltou é a da ${nomeViz}: o contador trazia chuva acumulada.`:''}${nEra?` ${nEra} ${nEra===1?'hora estimada':'horas estimadas'} pelo ERA5.`:''}</p></div>`;
}

/* ---------- Leitura diária & importação ---------- */
function openDay(){
 const est=S.estacoes.get(metEst);if(!est)return;
 $('#frm').innerHTML=`<h2>Leitura diária · ${esc(est.nome)}</h2><p class="note">Para modelos mais precisos importe dados horários; a leitura diária substitui o dia se já existir.</p>
 <div class="fg">${[['data','Data','date'],['tmin','T mín (°C)','number'],['tmax','T máx (°C)','number'],['tmed','T média (°C)','number'],['hr','HR média (%)','number'],['chuva','Chuva (mm)','number'],['molh','Humectação foliar (h)','number']].map(f=>field(f,{})).join('')}</div>
 <div class="row" style="justify-content:flex-end"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p">Guardar</button></div>`;
 $('#fc').onclick=()=>{$('#dlg').close();render()};
 $('#frm').onsubmit=async e=>{e.preventDefault();const el=$('#frm').elements,o={est:est.id,data:el.data.value,h:[]};
  for(const k of['tmin','tmax','tmed','hr','chuva','molh'])o[k]=num(el[k].value);
  if(o.tmed==null&&o.tmin!=null&&o.tmax!=null)o.tmed=(o.tmin+o.tmax)/2;o.id=est.id+'_'+o.data;$('#dlg').close();await put('meteo',o);toast('Leitura guardada')};
 $('#dlg').showModal();
}
function parseCSV(txt,estId){
 const lines=txt.replace(/\r/g,'').split('\n').filter(l=>l.trim());if(lines.length<2)throw new Error('Ficheiro sem linhas de dados');
 const sep=[';','\t',','].find(s=>lines[0].includes(s))||',';
 const H=lines[0].split(sep).map(h=>h.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,''));
 const find=(...ks)=>H.findIndex(h=>ks.some(k=>h.includes(k)));
 const iD=find('data','date','time','hora'),iT=find('temp','tar','t_med','tmed'),iH=find('hr','humid','rh'),iP=find('chuva','prec','rain','pluv'),iW=find('molh','humect','wet','leaf'),iV=find('vento','wind');
 const iH2=H.findIndex((h,i)=>i!==iD&&(h==='hora'||h==='hour'));
 if(iD<0||iT<0)throw new Error('Não encontrei as colunas de data e temperatura');
 const byDay={};let n=0;
 for(const l of lines.slice(1)){
  const c=l.split(sep).map(x=>x.trim().replace(/^"|"$/g,''));let s=c[iD];if(iH2>=0)s+=' '+c[iH2];
  let m=s.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})[ T]?(\d{1,2})?/),Y,Mo,D,h;
  if(m){[,Y,Mo,D,h]=m}else{m=s.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})[ T]*(\d{1,2})?/);if(!m)continue;[,D,Mo,Y,h]=m}
  const data=Y+'-'+pad(+Mo)+'-'+pad(+D);h=+(h||0);const t=num(c[iT]);if(t==null)continue;
  const p=iP>=0?num(c[iP]):null,w=iW>=0?num(c[iW]):null;
  const k=data;byDay[k]=byDay[k]||{id:estId+'_'+data,est:estId,data,h:Array(24).fill(null)};
  const o=byDay[k].h[h]||{h,t:0,hr:null,p:0,w:null,v:null,_n:0};
  o._n++;o.t+=(t-o.t)/o._n;if(iH>=0){const v=num(c[iH]);if(v!=null)o.hr=v}if(p!=null)o.p+=p;if(w!=null)o.w=(o.w||0)+w;if(iV>=0)o.v=num(c[iV]);
  byDay[k].h[h]=o;n++;
 }
 const out=Object.values(byDay).map(d=>{d.h=d.h.map(x=>x?{h:x.h,t:+x.t.toFixed(2),hr:x.hr,p:+x.p.toFixed(2),w:x.w,v:x.v}:null);return summarize(d)});
 return{out,n};
}
function openImport(){
 const est=S.estacoes.get(metEst);if(!est)return;
 $('#frm').innerHTML=`<h2>Importar dados · ${esc(est.nome)}</h2>
 <p class="note">CSV exportado da estação (separador ; , ou tab). Colunas reconhecidas: <b>data/hora</b>, <b>temperatura</b>, <b>humidade</b> (HR), <b>chuva/precipitação</b>, <b>molhamento/humectação</b> (minutos ou 0/1 por registo), vento. Registos de 10, 15 ou 60 minutos são agregados por hora.</p>
 <div class="fg"><label class="w" for="impF">Ficheiro<input type="file" id="impF" accept=".csv,.txt"></label>
 <label class="w" for="impT">ou cole aqui o conteúdo<textarea id="impT" class="mono" placeholder="data;temperatura;hr;chuva;molhamento&#10;2026-04-02 07:00;11.4;94;0.2;60"></textarea></label></div>
 <p id="impMsg" class="note"></p>
 <div class="row" style="justify-content:flex-end"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p">Importar</button></div>`;
 $('#fc').onclick=()=>{$('#dlg').close();render()};
 $('#impF').onchange=async e=>{const f=e.target.files[0];if(f)$('#impT').value=await f.text()};
 $('#frm').onsubmit=async e=>{e.preventDefault();
  try{const{out,n}=parseCSV($('#impT').value,est.id);if(!out.length)throw new Error('Nenhuma linha válida');
   $('#impMsg').textContent=`A guardar ${out.length} dias (${n} registos)…`;
   await putMany('meteo',out.map(d=>({...d,_upd:Date.now()})));$('#dlg').close();render();toast(`${out.length} dias importados`)}
  catch(err){$('#impMsg').textContent='Erro: '+err.message}};
 $('#dlg').showModal();
}
function demoData(estId){
 // dados sintéticos para experimentar os modelos — marcados com demo:true
 const out=[],end=today();let seed=7;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
 for(let i=59;i>=0;i--){const data=addD(end,-i),dd=pd(data),doy=(dd-new Date(dd.getFullYear(),0,0))/864e5;
  const base=15-7*Math.cos(2*Math.PI*(doy-20)/365)+(rnd()-.5)*4,rainy=rnd()<.3,h=[];
  for(let k=0;k<24;k++){const t=base+6*Math.sin((k-9)*Math.PI/12)+(rnd()-.5);const hr=Math.min(100,(rainy?88:65)-2.2*(t-base)+rnd()*8);const p=rainy&&k>3&&k<14&&rnd()<.5?+(rnd()*2.5).toFixed(1):0;
   h.push({h:k,t:+t.toFixed(1),hr:Math.round(hr),p,w:(p>0||hr>=92)?60:0,v:+(rnd()*4).toFixed(1)})}
  out.push(summarize({id:estId+'_'+data,est:estId,data,h,demo:true,_upd:Date.now()}))}
 return out;
}
const setMetEst=v=>(metEst=v);
const setMetDia=v=>(metDia=v);
const diaNav=dir=>{const est=S.estacoes.get(metEst),l=est&&lastDay(est.id);if(l)metDia=addD(diaDados(est.id,l).dia,dir)};
const setMetDays=v=>(metDays=v);
const setFrMod=v=>(frMod=v);
const setFrEst=v=>(frEst=v);
export {metEst,metDays,metDia,setMetDia,diaDados,diaNav,vDia,vMeteo,CH,chuvaDados,chuvaNav,chuvaAbrir,hoursCell,syncBox,CHILL,frEst,frMod,necOf,utahW,gdhH,seasonStart,chillSeason,frioData,dg,fcTxt,vFrio,frioResumo,frioDetalhe,WTXT,wIcon,PV,prevAnalysis,prevAlerts,prevStrip,updTxt,CPV,CP,MES,compData,vComp,openDay,parseCSV,openImport,demoData,setMetEst,setMetDays,setFrMod,setFrEst};
