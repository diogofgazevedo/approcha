// Calendário de apresentação. Nunca altera a campanha contabilística nem os modelos.
export const FASES = ['Inverno','Primavera','Verão','Colheita','Pós-colheita'];

function diaValido(d,ano){
 if(typeof d!=='string'||!/^\d{4}-\d\d-\d\d$/.test(d)||d.slice(0,4)!==ano)return false;
 const t=Date.parse(d+'T12:00:00Z');
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d;
}
function mais(d,n){
 const dt=new Date(d+'T12:00:00Z');
 dt.setUTCDate(dt.getUTCDate()+n);
 return dt.toISOString().slice(0,10);
}
const maior=(a,b)=>a>b?a:b;
const curta=d=>d.slice(8)+'/'+d.slice(5,7);
const valor=x=>x==null||String(x).trim()===''?null:Number(String(x).trim().replace(',','.'));
const valido=x=>Number.isFinite(valor(x))&&valor(x)>=0;
const soma=(rs,k)=>rs.reduce((s,r)=>s+valor(r[k]),0);
const nf=(n,dec=1)=>Number(n).toLocaleString('pt-PT',{maximumFractionDigits:dec});
const kg=n=>nf(n,1)+' kg';
const maisRecente=rs=>rs.reduce((m,r)=>r.data>m?r.data:m,'');
const parcelas=rs=>new Set(rs.map(r=>r.parcela).filter(Boolean)).size;
const nParc=n=>n===1?'1 parcela':n+' parcelas';
const contagem=(n,s,p)=>n+' '+(n===1?s:p);

// As datas observadas têm prioridade. A duração da apanha é só uma convenção para
// a apresentação. Cada novo registo de fruta prolonga o destaque por mais 7 dias.
export function fasePainel(hoje,marcos={},producoes=[]){
 const y=String(hoje).slice(0,4);
 if(!diaValido(hoje,y))throw new Error('Data de referência inválida');
 const base={pv:'03-05',fi:'03-30',pf:'04-10',ff:'04-25',col:'08-20',frio:'10-15'};
 const datas={},obs={};
 for(const k of Object.keys(base)){
  const d=marcos[k];
  const ok=diaValido(d,y);
  datas[k]=ok?d:y+'-'+base[k];
  obs[k]=ok&&!!marcos.obs?.[k];
 }
 const flores=['pv','fi','pf','ff'];
 const lidas=flores.filter(k=>obs[k]&&datas[k]<=hoje);
 const inicio=lidas.reduce((min,k)=>datas[k]<min?datas[k]:min,datas.pv);
 const verao=maior(y+'-06-01',mais(datas.ff,1));
 const lotes=producoes.filter(r=>diaValido(r.data,y)&&r.data>=y+'-06-01'&&r.data<=hoje&&valor(r.kg)>0);
 const dias=lotes.map(r=>r.data).sort();
 const col=dias.length && (!obs.col||dias[0]<datas.col)?dias[0]:datas.col;
 const pos=dias.length?maior(mais(col,21),mais(dias[dias.length-1],8)):mais(col,21);
 const frio=maior(datas.frio,pos);
 const id=hoje<inicio||hoje>=frio?0:hoje>=pos?4:hoje>=col?3:hoje>=verao?2:1;
 const inicioLido=!!dias.length||obs.col;
 const fonte=['Frio acumulado e poda',lidas.length?'Observação de campo':'Calendário de referência','Calendário de referência',dias.length?'Produção registada':obs.col?'Data observada':'Data prevista','Transição estimada'][id];
 const legenda=[
  'Contagem de frio desde '+curta(datas.frio),
  lidas.length?'Última observação a '+curta(lidas.map(k=>datas[k]).sort().at(-1)):'Abrolhamento previsto a '+curta(datas.pv),
  (inicioLido?'Colheita a ':'Colheita prevista a ')+curta(col),
  (dias.length?'Início a ':obs.col?'Início observado a ':'Início previsto a ')+curta(col),
  'Balanço desde '+curta(pos)
 ][id];
 return {id,nome:FASES[id],legenda,fonte,datas,obs,lidas,lotes,col,pos,frio};
}

// Só apresentação. Os intervalos entre marcos não são observações de campo.
export function fotoPainel(hoje,fase){
 const {id,datas,obs,col}=fase;
 if(id===0)return 'inverno';
 if(id===4)return 'linhas';
 if(id===3)return 'carga';
 if(id===2)return hoje>=mais(col,-28)?'pera':'tres';
 if(hoje>=datas.ff&&(obs.ff||!obs.fi||datas.fi<datas.ff)&&(!obs.pf||datas.pf<datas.ff))
  return hoje>=mais(datas.ff,10)?'jovem':'frutinho';
 if(hoje>=datas.fi||(obs.pf&&hoje>=datas.pf))return 'fim';
 return 'gomos';
}

// O que vem primeiro no Painel em cada época. Só ordem e atalhos: não toca em alertas, limiares nem modelos.
// Os alertas ativos e os lembretes ficam sempre no topo, seja qual for a época.
export const PRIORIDADES=[
 {ordem:['epoca','agenda','previsao','riscos'],novos:['trabalhos','registos','tratamentos']},   // Inverno: frio e poda
 {ordem:['riscos','epoca','previsao','agenda'],novos:['registos','tratamentos','trabalhos']},   // Primavera: doenças e floração
 {ordem:['epoca','previsao','riscos','agenda'],novos:['regas','calibres','tratamentos']},       // Verão: rega e calibre
 {ordem:['epoca','agenda','previsao','riscos'],novos:['producoes','calibres','registos']},      // Colheita: apanha e intervalos de segurança
 {ordem:['epoca','agenda','previsao','riscos'],novos:['adubacoes','trabalhos','producoes']}     // Pós-colheita: balanço e adubação
];

// À vista: alertas, tempo e o que há para fazer. A época e os últimos registos ficam em «Ver mais».
// Os riscos só vão para lá quando estão todos baixos ou fora de época: um risco em atenção ou alto nunca fica escondido.
export const aVista=(k,aviso)=>k==='previsao'||k==='agenda'||(k==='riscos'&&aviso);

// Os valores em falta ficam por preencher. Um total só se apresenta com o âmbito indicado.
export function destaques(ctx,e=fasePainel(ctx.hoje,ctx.marcos,ctx.producoes)){
 const {hoje,trabalhos=[],regas=[],calibres=[],registos=[],meteo=[],frio,necessidade,media}=ctx;
 const ano=hoje.slice(0,4);
 const desde=(rs,d)=>rs.filter(r=>r.data>=d&&r.data<=hoje);
 const semana=desde(meteo,mais(hoje,-6));
 const vistos=new Map(semana.filter(r=>valido(r.chuva)).map(r=>[r.data,r]));
 const chuva=[...vistos.values()];
 const card=(nome,valor,nota,via,info,barra)=>({nome,valor,nota,via,info,barra});
 const vazio='Sem registos';
 const ch=card('Chuva · 7 dias',chuva.length?nf(soma(chuva,'chuva'))+' mm':'—',chuva.length===7?'Inclui o dia de hoje':chuva.length?'Parcial · '+chuva.length+' de 7 dias':'Sem leituras','meteo','Precipitação da estação selecionada, desde '+curta(mais(hoje,-6))+' até hoje. Um dia sem leitura não é contado como um dia seco.');
 const ult=(rs,label,via,txt)=>{
  const d=maisRecente(desde(rs,ano+'-01-01'));
  const ps=parcelas(rs.filter(r=>r.data===d));
  return card(label,d?curta(d):'—',!d?vazio:ps?nParc(ps):'No pomar',via,txt);
 };
 const semPrecos='Sem preço registado';
 let linhas;
 if(e.id===0){
  const n=valor(frio),meta=valor(necessidade),val=valido(frio);
  const delta=val&&valido(media)?n-valor(media):null;
  const poda=trabalhos.filter(t=>t.tipo==='Poda'&&t.estado==='Planeado'&&t.data>=hoje).sort((a,b)=>a.data.localeCompare(b.data))[0];
  const progresso=val&&meta>0?Math.min(100,n*100/meta):null;
  const detalhe=delta===null?'Sem média comparável':delta===0?'Igual à média':nf(Math.abs(delta))+' h '+(delta>0?'acima':'abaixo')+' da média';
  linhas=[card('Horas de frio',val?nf(n)+' h':'—',val?(meta>0?'Meta de '+nf(meta)+' h':'Sem meta definida'):'Sem leituras','frio','Acumulação entre 0 e 7,2 °C desde o início da época de frio. '+(val?detalhe+' para a mesma altura.':'Sem dados desta época.'),progresso),
   ch,card('Próxima poda',poda?curta(poda.data):'—',poda?((poda.parcelas?.length>1?poda.parcelas.length+' parcelas':ctx.parcela?.(poda.parcela||poda.parcelas?.[0]))||'Planeada'):'Sem data marcada','trabalhos','Primeiro trabalho de poda planeado, de hoje em diante. As intervenções já concluídas ficam no caderno.')];
  if(val&&delta!==null)linhas[0].nota=(meta>0?'Meta de '+nf(meta)+' h · ':'')+detalhe.toLowerCase();
  if(val&&ctx.frioParcial)linhas[0].nota='Parcial · até '+curta(ctx.frioParcial);
 }else if(e.id===1){
  const fen={pv:'Ponta verde',fi:'Início da floração',pf:'Plena floração',ff:'Fim da floração'};
  const etapa=e.lidas.slice().sort((a,b)=>e.datas[a].localeCompare(e.datas[b])).at(-1);
  const observadas=desde(registos,mais(hoje,-6));
  linhas=[card(etapa?'Fase observada':'Plena floração',etapa?fen[etapa]:curta(e.datas.pf),etapa?'Em '+curta(e.datas[etapa]):'Data de referência','definicoes','As datas observadas da campanha têm prioridade. Uma referência do calendário não confirma o estado do pomar.'),
   card('Observações · 7 dias',observadas.length?String(observadas.length):'—',observadas.length?(parcelas(observadas)?nParc(parcelas(observadas)):'No pomar'):vazio,'registos','Registos de observação de campo nos últimos sete dias. A ausência de registos não permite concluir que a parcela esteja limpa.'),ch];
 }else if(e.id===2){
  linhas=[ult(regas,'Última rega','regas','Última data com rega registada este ano e número de parcelas abrangidas nesse dia.'),ult(calibres,'Medição de calibre','calibres','Data da última medição de calibre e número de parcelas com medições nesse dia.'),ch];
 }else{
  const P=e.lotes, D=P.filter(r=>r.data===hoje),sp=ctx.producoes.filter(r=>diaValido(r.data,ano)&&r.data>=ano+'-06-01'&&r.data<=hoje&&!r.tot&&(r.kg==null||r.kg==='')).length;
  const total=card('Fruta registada',P.length?kg(soma(P,'kg')):'—',[P.length?contagem(P.length,'lote','lotes'):sp?'':vazio,sp?'parcial, '+contagem(sp,'entrega','entregas')+' sem peso':''].filter(Boolean).join(' · '),'producoes','Soma dos quilogramas das colheitas registadas neste ano, de junho até à data selecionada.');
  const cont=parcelas(P);
  const loc=card('Parcelas com fruta',cont?String(cont):'—',cont&&ctx.nParcelas?'de '+ctx.nParcelas+' parcelas':cont?'Com registo':vazio,'producoes','Parcelas distintas com colheitas registadas. Uma entrada parcial não significa que a parcela já esteja colhida por inteiro.');
  if(e.id===3){
   linhas=[card('Colhido hoje',D.length?kg(soma(D,'kg')):'—',D.length?nParc(parcelas(D)):vazio,'producoes','Quantidade registada com a data de hoje. Sem registos, o total do dia fica em aberto.'),total,loc];
  }else{
   const V=P.filter(r=>valido(r.preco)), parcial=V.length!==P.length||sp>0;
   linhas=[total,loc,card(!V.length?'Receita':parcial?'Receita parcial':'Receita registada',V.length?nf(V.reduce((s,r)=>s+valor(r.kg)*valor(r.preco),0),2)+' €':'—',P.length?V.length+' de '+P.length+' lotes com preço':vazio,'producoes','Quantidade multiplicada pelo preço por kg de cada lote que tem preço registado. '+(V.length?'Os custos não foram deduzidos.':semPrecos+'.'))];
  }
 }
 return {...e,linhas};
}

// O mesmo cartão é usado na experiência local e na proposta de integração.
const seguro=x=>String(x??'').replace(/[<>&"']/g,t=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[t]));
const pictos={
 frio:'M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4M20 14l-4 1 1 4M4 14l4 1-1 4M20 10l-4-1 1-4',
 meteo:'M6 15a4.5 4.5 0 0 1-.2-9A6.2 6.2 0 0 1 17.4 8a3.7 3.7 0 0 1 .5 7M9 14l-1 4M13 16l-1 5M17 14l-1 4',
 trabalhos:'M7 3v4m10-4v4M3 10h18M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 15l3 3 5-5',
 regas:'M12 2S5 10 5 15a7 7 0 0 0 14 0C19 10 12 2 12 2ZM8.5 15A4 4 0 0 0 12 19',
 registos:'M3 6h7l2 2 2-2h7v14h-7l-2 2-2-2H3ZM12 8v14M6 10h3m-3 4h3m6-4h3m-3 4h3',
 definicoes:'M4 19C1 7 12 8 20 3c1 10-1 17-11 16M3 22l13-13',
 producoes:'M2 9h20l-3 11H5ZM7 9l4-6m6 6-4-6M9 13l.5 3m5.5-3-.5 3',
 calibres:'M3 15 15 3l6 6L9 21ZM7 11l3 3m0-6 2 2m1-5 3 3M4 14l2 2',
 dinheiro:'M4 10h11M4 14h10m5-9a7 7 0 0 0-5-2C4 3 4 21 14 21q3 0 5-2',
 vento:'M3 8h11a3 3 0 1 0-3-3M3 12h16a2.5 2.5 0 1 0-2-4M3 16h10a3 3 0 1 1-3 3',
 temp:'M9 14V5a3 3 0 1 1 6 0v9a5 5 0 1 1-6 0ZM12 9v8m5-11h3m-3 4h2',
 seta:'m9 6 6 6-6 6',
};
function iconeEp(k){return `<svg class="ep-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${pictos[k]||pictos.registos}"/></svg>`}

// Paisagem vetorial, com a mesma geometria em todas as épocas.
function vistaPomar(id){
 const arvore=(x,y,n)=>{
  const flores=[[0,-58],[18,-49],[-12,-38],[13,-32],[-21,-52]];
  const copa=id?`<path fill="var(--ep-folha)" d="M-25-30Q-42-43-26-58Q-25-74-10-73Q-2-89 13-75Q31-71 29-56Q44-34 25-26Q5-15-25-30Z"/>`:'';
  const frutos=id===1||id===3?flores.map(([a,b])=>`<circle cx="${a}" cy="${b}" r="${id===1?3.3:4.2}" fill="${id===1?'#fff5ee':'#ffc637'}"/>`).join(''):'';
  return `<g transform="translate(${x} ${y}) scale(${n})">${copa}<path d="M-2 0L0-56M0-15L-20-41M0-25L19-46M-10-28L-25-30M-1-36L-16-56M-11-49L-10-63M0-45L13-64M8-34L26-33M11-38L11-50M0-52L-5-70" stroke="var(--ep-bosque)" stroke-linecap="round" stroke-width="2.7" fill="none"/>${frutos}</g>`;
 };
 return `<svg class="ep-vista" viewBox="0 0 320 110" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
 <circle cx="213" cy="50" r="31" fill="var(--ep-sol)"/>
 <path d="M15 110Q91 47 146 67T268 56Q292 41 320 38V110" fill="var(--ep-bosque)" opacity=".15"/>
 <path d="M0 110Q75 79 174 95Q243 61 320 70V110" fill="var(--ep-bosque)" opacity=".22"/>
 <path d="M43 110Q104 90 170 103T320 87V110" fill="var(--ep-bosque)" opacity=".26"/>
 ${[[52,103,.28],[84,99,.38],[121,99,.51],[167,100,.68],[222,105,.9],[291,109,1.18]].map(p=>arvore(...p)).join('')}
 </svg>`;
}

export function faixaEpoca(e){
 return `<section class="ep-faixa ep-${e.id}" aria-labelledby="ep-nome">
  <div class="ep-head">${vistaPomar(e.id)}
  <div class="ep-leg"><span>${seguro(e.fonte)}</span></div>
  <h2 id="ep-nome">${e.nome}</h2><p>${seguro(e.legenda)}</p></div>
  <div class="ep-grelha">${e.linhas.map((r,i)=>`<a class="ep-lig" data-ep-item="${i}" href="#${r.via}" title="${seguro(r.info)}"><span class="ep-pista">${iconeEp(r.nome.includes('Receita')?'dinheiro':r.via)}${seguro(r.nome)}${iconeEp('seta')}</span>
  <b>${seguro(r.valor)}</b>${r.barra!=null?`<span class="ep-fundo" role="img" aria-label="${nf(r.barra,0)} %"><i style="width:${r.barra}%"></i></span>`:''}<small>${seguro(r.nota)}</small></a>`).join('')}</div>
 </section>`;
}

export function tempoCompacto({foto="inverno",hoje,nome,estacoes,est,o,hora,idade,direcao,logo,icone,origem,urlWU}){
 const dia=new Intl.DateTimeFormat('pt-PT',{weekday:'long',day:'numeric',month:'long'}).format(new Date(hoje+'T12:00:00'));
 const nomeDia=dia.charAt(0).toUpperCase()+dia.slice(1);
 const ler=(v,un='',d=1)=>Number.isFinite(valor(v))?nf(valor(v),d)+un:'—';
 const med=(ico,label,valor,nota)=>`<div><span>${iconeEp(ico)}${label}</span><b>${valor}</b>${nota?`<small>${nota}</small>`:''}</div>`;
 const horaAntiga=o?.dia&&o.dia!==hoje;
 const idadeTxt=idade==null?'':idade<60?'há '+Math.max(0,idade)+' min':'há '+Math.floor(idade/60)+' h';
 const marca=!nome||nome==='AppRocha'?`<img src="${logo}" class="ep-logo" alt="AppRocha"><span class="ep-escuro"><img src="${icone}" alt="">AppRocha</span>`:seguro(nome);
 const detalhes=o?[
   o.orv!=null?'Orvalho '+ler(o.orv,' °C'):'',
   o.tminH?'Mín. às '+seguro(o.tminH):'',
   o.tmaxH?'Máx. às '+seguro(o.tmaxH):'',
   o.chuva1h!=null?ler(o.chuva1h,' mm')+' na última hora':'',
   o.chuvaTaxa>0?ler(o.chuvaTaxa,' mm/h'):'',
   o.rajMax!=null?'Rajada máxima de '+ler(o.rajMax,' km/h'):'',
   urlWU?`<a href="${seguro(urlWU)}" rel="noopener" target="_blank">Weather Underground</a>`:''
 ].filter(Boolean):[];
 return `<section id="phero" data-foto="${seguro(foto)}" data-dia="${seguro(hoje)}" class="ep-tempo" aria-label="Meteorologia">
 <div class="ep-top"><h1>${marca}</h1><p>${nomeDia}</p>${estacoes.length>1?`<div class="ep-est" role="group" aria-label="Estação">${estacoes.map(s=>`<button type="button" aria-pressed="${s.id===est?.id}" data-agest="${seguro(s.id)}">${seguro(s.nome||s.id)}</button>`).join('')}</div>`:''}</div>
 ${o?`<div class="ep-meteo">
 <div class="ep-grande"><b>${ler(o.t)}<small> °C</small></b><small>${seguro(est?.nome)}</small></div>
 ${med('regas','Humidade',ler(o.hr,' %',0))}
 ${med('meteo',horaAntiga?'Chuva do dia':'Chuva hoje',ler(o.chuvaDia,' mm'))}
 ${med('temp','Mín. / máx.',ler(o.tmin,'°')+' / '+ler(o.tmax,'°'))}
 ${med('vento','Vento',ler(o.v,' km/h',0)+(direcao?' '+seguro(direcao):''),o.raj!=null?'Rajada '+ler(o.raj,' km/h',0):'')}
 </div><div class="ep-nota"><span class="${horaAntiga||idade>150?'ep-antiga':''}">${seguro(origem)}${hora?' · '+seguro(hora):''}${horaAntiga?' de '+curta(o.dia):''}${idadeTxt?' · '+idadeTxt:''}${horaAntiga||idade>150?' · desatualizada':''}</span>
 ${detalhes.length?`<details><summary>Detalhes</summary><div>${detalhes.join(' · ')}</div></details>`:''}</div>`:`<p class="ep-falta">${est?'Ainda não há leituras desta estação.':'Registe uma estação meteorológica para consultar o tempo.'}</p>`}
 </section>`;
}
