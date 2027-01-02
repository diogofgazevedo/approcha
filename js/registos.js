import {feito,porLer,vir,uid,mais,resultadoObservado,$,BBCH,MOD,addD,det,esc,fdate,fenNorm,fn,novo,num,pd,sum,today,unTxt,year} from './util.js';
import {S,all,cfg,days,del,flt,put,putTodos,stationOf} from './dados.js';
import {seasonStart} from './meteo.js';
import {alertas,caixa,contaTags} from './conformidade.js';
import {anoColhido,balancoAdubacao,frioHistorico,origemTempo,porAno,resumoRegas} from './balancos.js';
import {calcular} from './unidades.js';
import {P,col,fen} from './modelos.js';
import {isDe,isTags,openFert,openTrat} from './tratamentos.js';
import {vColheita} from './colheita.js';
import {avisoFicou,blocoEntrega,vLotes} from './lotes.js';
import {receitaDe,vPagamentos} from './pagamentos.js';
import {openFrase} from './frase.js';
import {JUNTO,contaRega,dividir,parcsDe,parteDe} from './partilha.js';
import {blocoFotos,limparFotos} from './fotos.js';
import {barraAtiva} from './ativa.js';
import {acompanhar,ativar,ativas,ativasNoTopo,notaAtivas,retomado} from './memoria.js';
import {emCurso} from './curso.js';
import {vCustos,vMaquinas} from './custos.js';
import {aOf,aReal,mapCard} from './parcelas.js';
import {ename,pname,render,sujar,toast} from './main.js';
let curMod=null;
export const ondeTxt=x=>{const L=parcsDe(x);return L.length>1&&L.length===S.parcelas.size?'Todo o pomar':L.map(pname).join(', ')};
function cellVal(m,r,k){
 if(k==='sintomas'&&m.id==='registos'){
  const visto=resultadoObservado(r);
  return visto==null?'Não observado':visto?'Vi sintomas':'Não vi sintomas';
 }
 if(k==='_sig')return r.areaSig??null;
 if(m.id==='adubacoes'&&(k==='n'||k==='p'||k==='k'||k==='ca'))return uniAdu(r,k);
 if(k==='_isfim')return m.id==='tratamentos'?isDe(r).fim:'';
 if(k==='_receita')return receitaDe([r]).total;
 if(k==='_dose')return r.dose;
 if(k==='_n'||k==='_dmed'||k==='_pmed'){const c=calStats(r);return c?{_n:c.n,_dmed:c.dmed,_pmed:c.pmed}[k]:null}
 return r[k];
}
// Unidades fertilizantes de uma adubação: o que estiver escrito na ficha manda sempre. Faltando,
// calculam-se pela composição do adubo em "Adubos e adjuvantes" (% do rótulo × quantidade por
// hectare) — é só leitura, não se grava nada por cima do que foi registado. Assim basta pôr a
// composição uma vez em cada adubo para as 178 adubações do caderno darem unidades.
const _fd=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const uniAdu=(r,k)=>calcAdu(r,k).ha;
function calcAdu(r,k){
 const ficha=(r.pid&&S.insumos.get(r.pid))||all('insumos').find(x=>_fd(x.nome)===_fd(r.adubo));
 return calcular(r,k,ficha,areaParcela(r.parcela));
}
function cellHtml(m,r,k){
 const v=cellVal(m,r,k);const fdef=m.f.find(x=>x[0]===k);
 if(k==='_isfim')return isTags(r);
 if(k==='is'&&m.id==='produtos'&&(v==null||v===''))return r.isTipo?`<span class="tag t1" title="${esc(r.isNota||r.isTxt||'')}">${r.isTipo==='dispensado'?'não exigido':'por confirmar'}</span>`:'';
 if(k==='_receita')return v==null?'Por apurar':fn(v,2)+' €';
 if(k==='_dose')return v==null||v===''?'':fn(v,2)+' '+esc(r.un||'');
 if(k==='preco'&&(m.id==='produtos'||m.id==='insumos'))return v==null||v===''?'':fn(v,2)+' €';
 if(k==='_n')return v==null?'':fn(v,0);if(k==='_dmed')return v==null?'':fn(v,1)+' mm';if(k==='_pmed')return v==null?'':fn(v,0)+' g';
 if(k==='_sig')return v==null?'<span class="note" style="margin:0">sem desenho</span>':fn(v,2)+' ha';
 if(k==='valor'&&m.id==='despesas')return num(v)==null?'<span class="tag t1">por confirmar</span>':fn(v,2)+' €';
 if(k==='kg'&&m.id==='producoes'&&num(v)==null)return '<span class="tag t1">por confirmar</span>';
 if(!fdef)return esc(v);
 const ty=fdef[2];
 if(k==='data'&&r.porEntregar)return `<span class="tag t1">por entregar</span> apanha ${fdate(v)}`;
 if(ty==='date')return fdate(v);
 if(ty==='parcela')return esc(ondeTxt(r)||(['despesas','ocorrencias'].includes(m.id)?'Toda a exploração':''));
 if(ty==='estacao')return esc(ename(v));
 if(ty==='number')return v===''||v==null?'':fn(v,2);
 if(k==='estado'&&m.id==='trabalhos')return `<span class="tag ${v==='Planeado'?'t1':'t0'}">${esc(v||'Feito')}</span>`;
 if(k==='tipo'&&m.id==='despesas'&&r.estado==='Planeado')return esc(v||'Despesa')+' <span class="tag t1">Por pagar</span>';
 if(k==='limiar')return v==='Sim'?'<span class="tag t2">Sim</span>':esc(v);
 if(k==='prioridade')return `<span class="tag ${v==='Alta'?'t2':v==='Média'?'t1':'t9'}">${esc(v)}</span>`;
 if(ty==='textarea')return esc(String(v||'').slice(0,90));
 return esc(v);
}
const anoDe=(m,x)=>m.id==='producoes'?anoColhido(x):year(x[m.date]);
function rowsOf(m){
 let r=all(m.id);
 if(flt.q){const q=flt.q.toLowerCase();r=r.filter(x=>Object.values(x).some(v=>String(v).toLowerCase().includes(q))||ondeTxt(x).toLowerCase().includes(q))}
 if(flt.parcela&&m.f.some(f=>f[2]==='parcela'))r=r.filter(x=>parcsDe(x).includes(flt.parcela));
 if(flt.ano&&m.date)r=r.filter(x=>anoDe(m,x)===flt.ano);
 const k=flt.sort||m.date||m.cols[0];
 r.sort((a,b)=>{let x=cellVal(m,a,k),y=cellVal(m,b,k);if(k==='parcela'){x=ondeTxt(a);y=ondeTxt(b)}if(typeof x==='number'||typeof y==='number')return ((+x||0)-(+y||0))*flt.dir;return String(x??'').localeCompare(String(y??''),'pt')*flt.dir});
 return r;
}
const areaParcela=id=>aReal(S.parcelas.get(id));
const motivosTxt=m=>{const l=Object.entries(m||{});return l.length?' ('+l.map(([t,n])=>t+': '+n).join('; ')+')':''};
function resumoAdubacoes(r){
 const nutrientes=[['n','N'],['p','P₂O₅'],['k','K₂O'],['ca','CaO'],['mg','MgO']];
 const b=balancoAdubacao(r,nutrientes.map(([k])=>k),areaParcela,calcAdu);
 const base=b.anos>1?'Média anual ponderada':fn(b.area,2)+' ha';
 return nutrientes.filter(([k])=>b.valores[k].n||['n','p','k'].includes(k)).map(([k,nome])=>{
  const v=b.valores[k];
  const nota=v.n?fn(v.kg,1)+' kg · '+base+(v.faltam?' · '+v.faltam+' sem valor'+motivosTxt(v.motivos):'')+(b.semArea?' · '+b.semArea+' sem área ou ano':''):'Sem valores disponíveis';
  return [nome+(v.parcial&&v.n?' · parcial':''),v.ha==null?'—':fn(v.ha,1)+' kg/ha',nota];
 });
}
const semPeso=n=>n===1?'1 entrega sem peso':n+' entregas sem peso';
const toneladas=kg=>kg==null?'Por apurar':(kg/1000).toLocaleString('pt-PT',{minimumFractionDigits:1,maximumFractionDigits:1})+' t';
function resumoColheita(r){
 const anos=prodAnos(r),ult=anos.at(-1),varios=anos.length>1;
 const v=receitaDe(r);
 const kgs=r.map(x=>num(x.kg)).filter(k=>k!=null),kg=kgs.length?sum(kgs):null,falta=r.length-kgs.length;
 return [
  [(varios?'Produção acumulada':'Produção'+(ult?' · '+ult.ano:''))+(falta?' · parcial':''),r.length?toneladas(kg):'—',[varios?anos.length+' campanhas':'',falta?semPeso(falta):''].filter(Boolean).join(' · ')],
  ['Produtividade'+(ult?' · '+ult.ano:''),ult?.tha==null?ult?.parcial?'Por apurar':'—':fn(ult.tha,1)+' t/ha',ult?.parcial?semPeso(ult.semKg):ult?.area?fn(ult.area,2)+' ha em produção':ult?'Área incompleta':''],
  [v.emFalta&&v.comPreco?'Receita parcial':varios?'Receita acumulada':'Receita',!r.length?'—':v.total==null?'Por apurar':fn(v.total,2)+' €',
   (v.porLiq.length?'Recebido até agora: falta a liquidação de '+v.porLiq.join(', ')+' · ':'')+(v.previsto>.005&&v.previsto<v.total?fn(v.previsto,2)+' € pelos quilos e pelo preço · ':'')+(v.emFalta?(v.kgSemPreco?fn(v.kgSemPreco,1)+' kg sem preço · ':'')+(falta?semPeso(falta)+' · ':'')+v.comPreco+' de '+r.length+' registos com preço':'')]
 ];
}
function summaryOf(m,r){
 if(m.id==='parcelas')return [['Área total (P3)',fn(sum(r.map(aOf)),2)+' ha'],['Árvores',fn(sum(r.map(x=>x.arvores)),0)],['Parcelas',r.length]];
 if(m.id==='tratamentos'){const by={};r.forEach(x=>by[x.alvo]=(by[x.alvo]||0)+1);const top=Object.entries(by).sort((a,b)=>b[1]-a[1])[0];return [['Tratamentos',r.length],['Mais frequente',top?top[0].split(' (')[0]+' ('+top[1]+')':'–'],['IS ativos ou por confirmar',r.filter(x=>x.estado!=='Planeado'&&(o=>o.corre.length||o.falta.some(l=>l.sazonal))(isDe(x))).length]]}
 if(m.id==='regas'){const R=resumoRegas(r,id=>aOf(S.parcelas.get(id))),fora=R.semDados+R.semArea;
  return [['Regas',r.length,R.parcelas?R.parcelas+(R.parcelas===1?' parcela':' parcelas')+' · '+fn(R.area,2)+' ha regados':''],
   ['Água média',R.mm==null?'—':fn(R.mm,1)+' mm','Acumulada por parcela, ponderada pela área regada'+(fora?` · ${fora} ${fora===1?'rega':'regas'} sem dados para a conta`:'')],
   ['Volume total',R.m3==null?'—':fn(R.m3,0)+' m³',R.calculados?`${R.calculados} de ${r.length} calculadas por mm × área`:''],...(()=>{const F=all('fertirrega').filter(x=>x.estado!=='Planeado'&&num(x.agua)!=null&&(!flt.ano||year(x.data)===flt.ano)&&(!flt.parcela||parcsDe(x).includes(flt.parcela)));return F.length?[['Água nas fertirregas',fn(sum(F.map(x=>num(x.agua))),0)+' m³',`${F.length} ${F.length===1?'rega':'regas'} com adubo, à parte do volume total`]]:[]})()]}
 if(m.id==='adubacoes')return resumoAdubacoes(r);
 // escolhida uma parcela, conta só a parte dela: um registo pode valer para várias
 const parte=(c,L=r)=>{const v=L.filter(x=>num(x[c])!=null).map(x=>flt.parcela?parteDe(x,c,flt.parcela,areaParcela,[...S.parcelas.keys()]):num(x[c])),f=v.filter(y=>y==null).length;return{v:sum(v.filter(y=>y!=null)),nota:f?f+' por repartir: falta a área':flt.parcela?'A parte desta parcela, pela área':''}};
 if(m.id==='despesas'){const R=r.filter(feito),a=parte('valor',R),f=R.filter(x=>num(x.valor)==null).length;return [['Despesas',fn(a.v,2)+' €',[a.nota,f?f+' sem valor':''].filter(Boolean).join(' · ')],['Registos',r.length]]}
 if(m.id==='maquinas')return [['Gasóleo',fn(sum(r.map(x=>num(x.litros)||0)),0)+' L'],['Custo',fn(sum(r.map(x=>num(x.custo)||0)),2)+' €'],['Registos',r.length]];
 if(m.id==='ocorrencias')return [['Ocorrências',r.length],['Com fotografia',r.filter(x=>x.fotos?.length).length]];
 if(m.id==='trabalhos'){const feitos=r.filter(feito),h=parte('horas',feitos),c=parte('custo',feitos);return [['Horas',fn(h.v,Number.isInteger(h.v)?0:1)+' h',h.nota],['Custo',fn(c.v,0)+' €',c.nota],['Planeados',r.filter(x=>x.estado==='Planeado').length]]}
 if(m.id==='registos')return [['Observações',r.length],['Ataque que justifica tratar',r.filter(x=>x.limiar==='Sim').length],['Capturas',fn(sum(r.map(x=>x.armadilha)),0)]];
 if(m.id==='producoes')return resumoColheita(r);
 if(m.id==='calibres'){const cs=r.map(calStats).filter(Boolean);return [['Medições',r.length],['Frutos medidos',fn(sum(cs.map(c=>c.n)),0)],['Última média',cs.length?fn(calStats(r.slice().sort((a,b)=>a.data<b.data?1:-1).find(calStats)).pmed,0)+' g':'–']]}
 return [];
}
// No telemóvel cada registo ocupa duas linhas com o que identifica; a seta mostra os restantes campos e ações.
const RES={parcelas:['nome','variedade','area'],estacoes:['nome','local'],equipamentos:['nome','tipo','marca'],produtos:['nome','subst','_dose','is'],insumos:['nome','cat','_dose'],
 regas:['data','parcela','horas','mm'],adubacoes:['data','parcela','adubo'],trabalhos:['data','parcela','tipo','estado'],despesas:['data','tipo','valor','parcela'],ocorrencias:['data','tipo','parcela'],maquinas:['data','maquina','tipo','custo'],registos:['data','parcela','alvo','sintomas','estado'],calibres:['data','parcela','_dmed','_pmed'],producoes:['data','parcela','kg','palotes','categoria']};
const UNR={is:' dias de IS',horas:' h',mm:' mm',kg:' kg',palotes:' palotes',area:' ha'};
const ALS=new Set(['producoes','registos','regas','adubacoes','trabalhos','calibres','despesas','ocorrencias','maquinas']);
const cel=(m,x,k)=>{const al=k===m.cols[0]&&ALS.has(m.id)?contaTags(alertas(m.id,x)):'',i=(RES[m.id]||m.cols.slice(0,3)).indexOf(k),h=k==='_dose'?cellHtml(m,x,k).replace(/\/hL\b/,'/100 L'):cellHtml(m,x,k),u=UNR[k]&&h!==''&&!/[a-zA-Z²³]\s*$/.test(h.replace(/<[^>]*>/g,''))?UNR[k]:'';
 return `<td${i<0||!x[k]&&!/^_/.test(k)&&x[k]!==0&&!(k==='parcela'&&parcsDe(x).length)||x[k]==='—'?'':` class="k${i?'':' k0'}"${u?` data-u="${u}"`:''}`}>${h}${al?' '+al:''}</td>`};
function vMod(m){
 curMod=m;const r=rowsOf(m),hasP=m.f.some(f=>f[2]==='parcela');
 const anos=m.date?[...new Set(all(m.id).map(x=>anoDe(m,x)).filter(Boolean))].sort().reverse():[];
 const heads=m.cols.map(k=>k==='_isfim'?'Fim do IS':k==='_receita'?'Receita':k==='_sig'?'Área real (mapa)':k==='_dose'?'Dose':k==='_n'?'Frutos':k==='_dmed'?'Diâmetro médio':k==='_pmed'?'Peso médio (estimado)':m.f.find(f=>f[0]===k)[1]);
 const sm=summaryOf(m,r);
 const filtros=`<div class="row" style="margin-bottom:10px"><input id="fq" type="search" placeholder="Pesquisar…" value="${esc(flt.q)}" style="flex:2 1 200px">
  ${hasP?`<select id="fp" style="flex:1 1 150px"><option value="">Parcela: todas</option>${all('parcelas').map(p=>`<option value="${esc(p.id)}" ${p.id===flt.parcela?'selected':''}>${esc(p.nome)}</option>`).join('')}</select>`:''}
  ${anos.length?`<select id="fa" style="flex:1 1 120px"><option value="">Ano: todos</option>${anos.map(a=>`<option ${a===flt.ano?'selected':''}>${a}</option>`).join('')}</select>`:''}</div>`;
 const intro={ocorrencias:'Granizo, geada, estragos, análises e notas, com fotografia para mostrar ao seguro ou ao técnico',maquinas:'Gasóleo, horas do contador, revisões e avarias',despesas:'Gasóleo, peças, mão de obra e o resto: quanto custou cada parcela e cada quilo',calibres:'Diâmetro dos frutos ao longo do crescimento: peso estimado e previsão do calibre à colheita',parcelas:'Unidades de gestão do pomar',estacoes:'Estações meteorológicas da exploração',equipamentos:['Tratores, pulverizadores e alfaias','As datas da inspeção, do seguro e da revisão aparecem no Painel 30 dias antes de caducarem; os nomes são sugeridos nas fichas de tratamento e de trabalho.'],tratamentos:'Caderno de campo fitossanitário com intervalos de segurança',insumos:['A sua base de dados de adubos e adjuvantes','Registe aqui ou escreva um nome novo na ficha de tratamento ou de fertirrega: na primeira vez que o usar fica guardado para as próximas. Com a composição (% de N, P₂O₅, K₂O…) a aplicação calcula as unidades fertilizantes.'],produtos:'Os produtos que usa. Confirme sempre o rótulo e o SIFITO (DGAV).',regas:'Registo de regas por parcela',adubacoes:'Fertilização e unidades fertilizantes',trabalhos:'Operações culturais feitas e planeadas',registos:'Estimativa de risco, armadilhas e estados fenológicos',producoes:'Colheitas, calibres e valorização'}[m.id];
 const corpo=`${m.id==='producoes'?'':filtros}
  ${r.length?`<div class="scroll"><table class="stack lst"><thead><tr>${m.cols.map((k,i)=>`<th data-sort="${k}">${heads[i]}${(flt.sort||m.date||m.cols[0])===k?(flt.dir<0?' ↓':' ↑'):''}</th>`).join('')}<th></th></tr></thead>
  <tbody>${r.map(x=>`<tr>${m.cols.map(k=>cel(m,x,k)).join('')}<td class="acoes"><button class="btn sm" data-edit="${esc(x.id)}">Editar</button> <button class="btn sm" data-copy="${esc(x.id)}" title="Duplicar" aria-label="Duplicar"><span>Duplicar</span></button> <button class="btn sm x" data-del="${esc(x.id)}" title="Apagar" aria-label="Apagar"><span>Apagar</span></button> <button class="btn sm lm" data-abre aria-expanded="false" aria-label="Ver todos os campos"></button></td></tr>`).join('')}</tbody></table></div>`
  :`<div class="empty"><h3>${all(m.id).length?'Nenhum resultado com estes filtros':'Ainda não há registos'}</h3><p>${all(m.id).length?'Altere a pesquisa ou os filtros.':'Clique em «+ '+novo(m)+'» para começar.'}</p></div>`}`;
 return `<div class="top"><div><h1>${m.t}</h1>${Array.isArray(intro)?mais(...intro):`<p>${intro}</p>`}</div><div class="row">${m.id==='parcelas'?'<button class="btn" id="bPU">Importar do P3 / parcelário</button>':''}${m.id==='insumos'?'<button class="btn" id="bRot">Ler rótulo por fotografia</button><a class="btn" href="#fertirrega">Fertirrega</a>':''}${['regas','trabalhos'].includes(m.id)?`<button class="btn" data-comecar="${m.id}">Começar agora</button>`:''}<button class="btn p" data-new="${m.id}">+ ${novo(m)}</button></div></div>
 ${m.id==='producoes'?filtros:''}
 ${m.id==='parcelas'?mapCard()+'<i id="pomaresAqui" hidden></i>':''}
 ${sm.length?`<div class="grid k4${['adubacoes','producoes'].includes(m.id)?' resumo-registos':''}" style="margin-bottom:16px">${sm.map(([l,v,nota])=>`<div class="card kpi"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div>${nota?`<div class="s">${esc(nota)}</div>`:''}</div>`).join('')}</div>`:''}
 ${m.id==='producoes'?vLotes()+vPagamentos()+vColheita()+prodCards():m.id==='despesas'?vCustos():m.id==='maquinas'?vMaquinas():''}
 ${m.id==='parcelas'?`<div class="card">${det('tbParc','Ver as parcelas em tabela',corpo,r.length+' parcelas')}</div>`:`<div class="card">${corpo}</div>`}
 ${m.id==='parcelas'&&all('producoes').length?prodParc():''}
 ${m.id==='calibres'?calibreCard():''}
 ${m.id==='producoes'&&all('producoes').length?`<div class="card sec"><h2>Produtividade por parcela e ano (t/ha)</h2><div class="chart"><canvas id="chProd"></canvas></div></div>`:''}
 ${m.id==='adubacoes'&&all('adubacoes').length?`<div class="card sec"><h2>Unidades por hectare e parcela · ${flt.ano||'acumulado de todos os anos'}</h2><div class="chart"><canvas id="chAdu"></canvas></div></div>`:''}
 <details class="expo"><summary>Exportar</summary><div class="row"><button class="btn sm" id="bCsv">Tabela para Excel (CSV)</button></div></details>`;
}

/* ---------- Produções: o que cada ano deu, e o que havia à volta ---------- */
// Área em produção de um ano: só as parcelas que deram fruta. Dividir sempre pela área toda
// enganava os primeiros anos, em que metade do pomar ainda era de plantação nova.
// Um registo pode ser uma entrega de fruta (uma guia, com palotes e recibo) ou o total de um ano
// vindo do mapa de produção — os totais antigos chegaram assim, sem o detalhe das entregas.
function prodAnos(lotes=all('producoes')){
 return porAno(lotes,areaParcela);
}
const serieProducoes=()=>prodAnos(all('producoes').filter(x=>!flt.parcela||x.parcela===flt.parcela));
// O que acompanhou o ano: as voltas de tratamento, a chuva do ciclo (set–ago) e as horas abaixo
// de 7,2 °C no repouso anterior. Não explica nada sozinho — é o que havia à volta, para comparar.
function prodCtx(anos){
 const est=stationOf()?.id;
 const T=all('tratamentos').filter(x=>x.estado!=='Planeado'&&(!flt.parcela||x.parcelas?.includes(flt.parcela)||x.parcela===flt.parcela));
 return anos.map(o=>{
  const y=+o.ano;
  const volt=new Set(T.filter(x=>x.data&&+x.data.slice(0,4)===y&&+x.data.slice(5,7)<=8).map(x=>x.data)).size;
  const chuvaDias=est?days(est,(y-1)+'-09-01',y+'-08-31').filter(d=>num(d.chuva)!=null):[];
  const chuva=chuvaDias.length>300?sum(chuvaDias.map(d=>num(d.chuva))):null;
  const F=frioHistorico(est?days(est,seasonStart(y-1),y+'-02-28'):[]);
  return {...o,volt,chuva,origemChuva:origemTempo(chuvaDias),frio:F.valor,origemFrio:F.origem,cobertura:F.dias};
 });
}
/* ---------- A produção de cada parcela (página Parcelas) ---------- */
// Cada pomar com a sua história: as barras são os t/ha de cada ano, à mesma escala em todas as
// parcelas, para se poderem comparar de relance. Ordenadas pela produtividade do último ano, que é
// a pergunta que se faz à frente do mapa: qual é que está a dar mais por hectare?
function prodParc(){
 const A=prodAnos();if(!A.length)return '';
 const anos=A.map(o=>o.ano),ultA=anos[anos.length-1];
 const PL=all('parcelas').map(p=>{const ar=aReal(p)||0;
  const serie=A.map(o=>{const kg=o.parc.get(p.id)||0;const parcial=o.falta.has(p.id);return{ano:o.ano,kg,parcial,tha:ar&&kg&&!parcial?kg/1000/ar:null}});
  return {p,ar,serie,comF:serie.filter(s=>s.kg>0)}}).filter(x=>x.comF.length);
 if(!PL.length)return '';
 const mx=Math.max(...PL.flatMap(x=>x.comF.map(s=>s.tha||0)),0.1);
 const totU=A[A.length-1].kg;
 const ordem=x=>{const u=x.comF[x.comF.length-1];return[u.ano===ultA?0:1,-(u.tha||0)]};
 PL.sort((a,b)=>{const[x1,y1]=ordem(a),[x2,y2]=ordem(b);return x1-x2||y1-y2});
 const med=L=>L.length?sum(L.map(s=>s.tha||0))/L.length:null;
 const cards=PL.map(x=>{
  const u=x.comF[x.comF.length-1],mel=x.comF.slice().sort((a,b)=>(b.tha||0)-(a.tha||0))[0];
  const barras=x.serie.map(s=>{const h=s.tha?Math.max(3,Math.round(s.tha/mx*100)):0,i=anos.indexOf(s.ano);
   return s.kg?`<rect x="${i*10+1}" y="${100-h}" width="8" height="${h}" rx="1.5" fill="var(--pear)" opacity="${s.ano===ultA?1:0.5}"><title>${s.ano}: ${fn(s.kg/1000,1)} t${s.tha?' · '+fn(s.tha,1)+' t/ha':s.parcial?' · parcial, com entregas sem peso':''}</title></rect>`
    :`<rect x="${i*10+1}" y="98" width="8" height="2" fill="var(--line)"><title>${s.ano}: ${s.parcial?'entregas sem peso':'sem colheita'}</title></rect>`}).join('');
  const L=[];
  if(mel&&mel.ano!==u.ano&&mel.tha)L.push(`Melhor ano: <b>${mel.ano}</b>, com ${fn(mel.tha,1)} t/ha`);
  if(x.comF.length>=6&&+u.ano-Number(x.comF.at(-6).ano)===5){const a3=med(x.comF.slice(-3)),b3=med(x.comF.slice(-6,-3));
   if(a3&&b3){const v=(a3-b3)/b3;L.push(`Últimos 3 anos: ${fn(a3,1)} t/ha, ${Math.abs(v)<0.03?'o mesmo que':(v>0?'mais ':'menos ')+fn(Math.abs(v)*100,0)+' % do que'} nos 3 anteriores`)}}
  if(x.comF[0].ano!==anos[0])L.push(`Primeira colheita em <b>${x.comF[0].ano}</b>`);
  if(u.ano===ultA&&totU&&!A[A.length-1].parcial)L.push(`${fn(u.kg/totU*100,0)} % da colheita de ${ultA}`);
  return `<article class="ppc"><div class="pph"><b>${esc(x.p.nome)}</b><span class="note">${x.ar?fn(x.ar,2)+' ha':'sem área'}</span></div>
   <div class="ppv${u.ano===ultA?'':' s'}">${fn(u.kg/1000,1)} t${u.tha?` <span class="note">· ${fn(u.tha,1)} t/ha</span>`:u.parcial?' <span class="note">· parcial</span>':''}</div>
   ${u.ano===ultA?'':`<div class="note ppy">última colheita em ${u.ano}</div>`}
   <svg class="ppb" viewBox="0 0 ${anos.length*10} 100" preserveAspectRatio="none" role="img" aria-label="Produtividade de ${esc(x.p.nome)} por ano">${barras}</svg>
   <div class="row ppa"><span class="note">${anos[0]}</span><span class="note">${ultA}</span></div>
   ${L.length?`<ul class="ppn note">${L.map(t=>`<li>${t}</li>`).join('')}</ul>`:''}</article>`}).join('');
 return `<div class="card sec"><h2 style="margin-bottom:4px">A produção de cada parcela</h2>
  <p class="note" style="margin:0 0 12px">${PL.length} pomares com colheita registada, de ${anos[0]} a ${ultA}. As barras são os t/ha de cada ano, à mesma escala em todas as parcelas: a mais alta de todas é ${fn(mx,1)} t/ha. O número grande é a colheita de ${ultA}; a ordem é a dos t/ha desse ano.</p>
  <div class="ppl">${cards}</div>
  <p class="note">Os traços rasos são anos sem colheita nessa parcela — plantação nova ou pomar ainda a entrar em produção. Toque numa barra para ver o ano. O quadro completo, parcela a parcela e ano a ano, está na página <a href="#producoes">Produções</a>.</p></div>`;
}

function prodCards(){
 const A=serieProducoes();if(!A.length)return '';
 const C=prodCtx(A),ult=C[C.length-1];
 const PL=all('parcelas').filter(p=>A.some(o=>o.parc.get(p.id)||o.falta.has(p.id)));
 const anosT=A.map(o=>o.ano);
 const tab=`<div class="scroll"><table class="stack"><thead><tr><th>Ano</th><th class="n">Produção</th><th class="n">Área em produção</th><th class="n">t/ha</th><th class="n">Variação</th><th class="n">Registos</th></tr></thead><tbody>
  ${A.slice().reverse().map(o=>`<tr><td data-l="Ano"><b>${o.ano}</b></td><td class="n" data-l="Produção">${toneladas(o.kg)}${o.parcial?` <span class="tag t1" title="${semPeso(o.semKg)}">parcial</span>`:''}</td>
   <td class="n" data-l="Área">${o.area?fn(o.area,2)+' ha':'–'}</td><td class="n" data-l="t/ha">${o.tha!=null?fn(o.tha,1):'–'}</td>
   <td class="n" data-l="Variação">${o.var!=null?`<span class="tag ${o.var>=0?'t0':'t2'}">${o.var>0?'+':''}${fn(o.var*100,Math.abs(o.var)<0.1?1:0)} %</span>`:''}</td>
   <td class="n" data-l="Registos">${o.ent?o.ent+(o.ent>1?' entregas':' entrega')+(o.tot?' + total do ano':''):'total do ano'}</td></tr>`).join('')}
  </tbody></table></div>`;
 const mat=`<div class="scroll"><table><thead><tr><th>Parcela</th><th class="n">ha</th>${anosT.map(a=>`<th class="n">${a}</th>`).join('')}</tr></thead><tbody>
  ${PL.map(p=>{const ar=aReal(p);return `<tr><td>${esc(p.nome)}</td><td class="n">${ar?fn(ar,2):''}</td>
   ${A.map(o=>{const kg=o.parc.get(p.id);return `<td class="n">${kg?fn(kg/1000,1)+(o.falta.has(p.id)?' *':''):o.falta.has(p.id)?'<span class="note">por apurar</span>':'<span class="note">–</span>'}</td>`}).join('')}</tr>`}).join('')}
  <tr><td><b>Total</b></td><td class="n"><b>${fn(sum(PL.map(aReal)),2)}</b></td>${A.map(o=>`<td class="n"><b>${o.kg==null?'por apurar':fn(o.kg/1000,1)+(o.parcial?' *':'')}</b></td>`).join('')}</tr>
  </tbody></table></div><p class="note">Toneladas por parcela.${A.some(o=>o.parcial)?' * parcial: há entregas sem peso.':''} O Montes Claros está dentro do Barroncão, como no resto da app.</p>`;
 const temCtx=!!stationOf();
 const ctx=`<div class="scroll"><table class="stack"><thead><tr><th>Ano</th><th class="n">t/ha</th><th class="n">Voltas de tratamento</th><th class="n">Chuva do ciclo</th><th class="n">Horas &lt; 7,2 °C</th></tr></thead><tbody>
  ${C.slice().reverse().map(o=>`<tr><td data-l="Ano"><b>${o.ano}</b></td><td class="n" data-l="t/ha">${o.tha!=null?fn(o.tha,1):'–'}</td>
   <td class="n" data-l="Voltas">${o.volt||'–'}</td><td class="n" data-l="Chuva">${o.chuva!=null?fn(o.chuva,0)+' mm · '+o.origemChuva:'<span class="note">sem dados</span>'}</td>
   <td class="n" data-l="Frio">${o.frio!=null?fn(o.frio,0)+' h · '+o.origemFrio:'<span class="note">'+(o.cobertura?'Cobertura insuficiente':'Sem dados')+'</span>'}</td></tr>`).join('')}
  </tbody></table></div><p class="note">As voltas são os dias com tratamento até agosto. A chuva é de 1 de setembro do ano anterior a 31 de agosto. As horas de frio contam-se da data de início do frio (Definições) a 28 de fevereiro, com mais de 100 dias e 1500 horas válidas. A indicação ERA5 identifica valores reconstruídos ou complementados por estimativas; «estação vizinha», horas em que a estação esteve parada e se usou a outra.</p>`;
 return `<div class="card sec"><h2 style="margin-bottom:4px">Produção por ano · ${flt.parcela?esc(pname(flt.parcela)):"Toda a exploração"}</h2>
  <p class="note" style="margin:0 0 10px">${A.length>1?A.length+' campanhas de '+A[0].ano+' a '+ult.ano+'. ':''}${ult.parcial?`Em ${ult.ano} o total é <b>parcial</b> (${ult.kg==null?'':toneladas(ult.kg)+' conhecidas, '}${semPeso(ult.semKg)}): sem t/ha nem comparação até se completar. `:''}${ult.tha!=null?'Em '+ult.ano+' foram <b>'+toneladas(ult.kg)+'</b> ('+fn(ult.tha,1)+' t/ha)'+(ult.var==null?'':Math.abs(ult.var)<0.005?', praticamente o mesmo que em '+A[A.length-2].ano:', '+(ult.var>=0?'mais':'menos')+' '+fn(Math.abs(ult.var)*100,Math.abs(ult.var)<0.1?1:0)+' % do que em '+A[A.length-2].ano)+'.':''}</p>
  <div class="chart"><canvas id="chAno"></canvas></div>
  ${det('prodAno','Os números por ano',tab)}
  ${det('prodPar','Produção de cada parcela, ano a ano',mat)}
  ${temCtx?det('prodCtx','O que havia à volta de cada ano',ctx):''}
  <p class="note">A comparação abrange todos os anos da seleção de parcelas. O filtro de ano e a pesquisa aplicam-se aos indicadores de topo e à lista.</p>
 </div>`;
}

/* ---------- Calibre dos frutos: peso pelo diâmetro e previsão à colheita ---------- */
// Martins et al. (2009), pomares da Unirocha no Cadaval: peso (g) = (0,911 + 1,083/(0,124 + 1,23·d))·π/6·d³, d = diâmetro máximo em cm;
// crescimento logístico P = K/(1+e^-(λ+r·t)) com taxa relativa média r ≈ 0,053/dia (12 pomares do Oeste).
const CAL={r:0.0527,classes:[[0,55,'< 55'],[55,60,'55–60'],[60,65,'60–65'],[65,70,'65–70'],[70,75,'70–75'],[75,999,'75+']]};
const pesoD=mm=>{const d=mm/10;return(0.911+1.083/(0.124+1.23*d))*Math.PI/6*d*d*d};
const diamP=g=>{let a=5,b=120;for(let i=0;i<40;i++){const m=(a+b)/2;if(pesoD(m)<g)a=m;else b=m}return(a+b)/2};
// «51,5/52/52,5», «52 55 49», «52,55,49»
export const diametros=t=>(String(t||'').match(/\d+(?:[.,]\d+)*/g)||[]).flatMap(x=>(x.match(/[.,]/g)||[]).length>1?x.split(/[.,]/).map(Number):[+x.replace(',','.')]).filter(x=>x>0);
function calStats(r){let v=diametros(r?.diam);if(!v.length)return null;
 // nunca se adivinha a unidade: os registos antigos sem ela, com números de centímetros, ficam em mm e por confirmar
 if(r.und==='cm')v=v.map(x=>x*10);const duvida=!r.und&&Math.max(...v)<15;v=v.filter(x=>x>=5&&x<=120);if(!v.length)return null;
 const w=v.map(pesoD),cl=CAL.classes.map(([a,b,l])=>[l,v.filter(x=>x>=a&&x<b).length/v.length]);
 return{duvida,n:v.length,dmed:sum(v)/v.length,pmed:sum(w)/w.length,cl}}
// ajusta K e λ com r fixo (mínimos quadrados) e prevê o peso médio na data de colheita
function calPrev(pts,alvo){const y0=alvo.slice(0,4),t=d=>Math.round((pd(d)-pd(y0+'-01-01'))/864e5),r=CAL.r;
 if(pts.length<2||t(pts[pts.length-1].d)-t(pts[0].d)<10)return null;const mx=Math.max(...pts.map(p=>p.p));let best=null;
 for(let K=Math.ceil(mx*1.01);K<=400;K++){const ls=pts.map(p=>Math.log(p.p/(K-p.p))-r*t(p.d)),l=sum(ls)/ls.length;
  const e=sum(pts.map(p=>(K/(1+Math.exp(-(l+r*t(p.d))))-p.p)**2));if(!best||e<best.e)best={K,l,e}}
 const P=best.K/(1+Math.exp(-(best.l+r*t(alvo))));return{K:best.K,P,d:diamP(P),limite:best.K>=400||best.K<=Math.ceil(mx*1.01)+1}}
function calibreCard(){const y=String(new Date().getFullYear()),col=fen('col',y),rs=all('calibres').filter(x=>year(x.data)===y&&calStats(x)&&!calStats(x).duvida);
 const ps=all('parcelas').filter(p=>rs.some(x=>x.parcela===p.id));
 const intro=`<p class="note">Meça o diâmetro máximo de 20 a 50 frutos por parcela (craveira), de 2 em 2 semanas desde o vingamento. O peso calcula-se pelo diâmetro (Martins et al., ${'<a href="https://repositorio.ipcb.pt/handle/10400.11/257" target="_blank" rel="noopener">Actas Port. Hortic. 11, 2009</a>'}, pomares do Cadaval) e a previsão usa uma curva de crescimento logística ajustada às suas medições, até à colheita prevista a ${fdate(col)} (Definições).</p>`;
 if(!ps.length)return `<div class="card sec"><h2>Previsão do calibre à colheita (${y})</h2>${intro}<p class="note">Ainda não há medições deste ano.</p></div>`;
 const row=p=>{const ms=rs.filter(x=>x.parcela===p.id).sort((a,b)=>a.data<b.data?-1:1),l=ms[ms.length-1],c=calStats(l);
  const pts=ms.map(x=>({d:x.data,p:calStats(x).pmed}));const pr=l.data<col?calPrev(pts,col):null;
  const cls=pr?CAL.classes.find(([a,b])=>pr.d>=a&&pr.d<b)[2]:null;
  return `<tr><td>${esc(p.nome)}</td><td>${fdate(l.data)}</td><td>${c.n}</td><td>${fn(c.dmed,1)} mm · ${fn(c.pmed,0)} g</td><td>${c.cl.filter(x=>x[1]>0).map(x=>`${x[0]}: ${fn(x[1]*100,0)} %`).join(' · ')}</td>
   <td>${pr?`<b>${fn(pr.P,0)} g · ${fn(pr.d,0)} mm</b> (${cls})${pr.limite?' <span class="tag t1">pouco seguro</span>':''}`:l.data>=col?'colheita passada':'<span class="note" style="margin:0">precisa de 2 medições com 10 dias ou mais de intervalo</span>'}</td></tr>`};
 return `<div class="card sec"><h2>Previsão do calibre à colheita (${y})</h2>${intro}
 <div class="scroll"><table class="stack"><thead><tr><th>Parcela</th><th>Última medição</th><th>Frutos</th><th>Média</th><th>Calibres (mm)</th><th>Previsão a ${fdate(col).slice(0,5)}</th></tr></thead><tbody>${ps.map(row).join('')}</tbody></table></div>
 <p class="note">Estimativa: a taxa de crescimento usada (0,053/dia) é a média de 12 pomares do Oeste; a carga, a rega e o tempo mudam o resultado. Com mais medições a previsão fica mais segura.</p></div>`}

/* ---------- Formulários ---------- */
// sugestões dos equipamentos registados (texto livre continua a ser aceite)
const eqList=()=>`<datalist id="eqlist">${all('equipamentos').sort((a,b)=>String(a.nome).localeCompare(String(b.nome),'pt')).map(x=>`<option value="${esc(x.nome)}">${esc(x.tipo||'')}</option>`).join('')}</datalist>`;
// podem ser negativos e o teclado decimal do iPhone não tem o sinal
const SINAL=new Set(['lat','lon','alt']);
function field(f,rec){
 const[k,l,ty,req,opt]=f;let v=rec[k]??(ty==='date'&&req?today():typeof opt==='string'||typeof opt==='number'?opt:'');
 const id='f_'+k,rq=req?'required':'';
 if(ty==='textarea')return `<label class="w" for="${id}">${l}<textarea id="${id}" name="${k}">${esc(v)}</textarea></label>`;
 if(ty==='select'){const o=Array.isArray(opt)?opt:[];if(o===BBCH)v=fenNorm(v);return `<label for="${id}">${l}<select id="${id}" name="${k}" ${rq}>${req?'':'<option value=""></option>'}${o.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`}
 if(ty==='parcela'||ty==='estacao'){const src=all(ty==='parcela'?'parcelas':'estacoes');return `<label for="${id}">${l}<select id="${id}" name="${k}" ${rq}><option value="">${src.length?'— escolher —':'— registe primeiro em '+(ty==='parcela'?'Parcelas':'Estações')+' —'}</option>${src.map(x=>`<option value="${esc(x.id)}" ${x.id===v?'selected':''}>${esc(x.nome)}</option>`).join('')}</select></label>`}
 if(ty==='quem')return `<label for="${id}">${l}<input id="${id}" name="${k}" list="quemlist" autocomplete="off" autocapitalize="words" value="${esc(v)}"></label><datalist id="quemlist">${[...new Set(all('trabalhos').map(x=>x.quem).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt')).map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`;
 if(ty==='equip')return `<label for="${id}">${l}<input id="${id}" name="${k}" list="eqlist" autocomplete="off" value="${esc(v)}"></label>${eqList()}`;
 return `<label for="${id}">${l}<input id="${id}" name="${k}" ${ty!=='number'?`type="${ty}"`:SINAL.has(k)?'type="number" step="any"':'type="text" inputmode="decimal" autocomplete="off"'} value="${esc(ty==='number'&&!SINAL.has(k)?vir(v):v)}" ${rq}></label>`;
}
// tamanho das amostras para estimar o risco (Clemente, 2001, proteção integrada da pereira Rocha no Oeste)
const AMOST=[[/psila/i,'Psila: observar 100 lançamentos e fazer a técnica das pancadas em 50 ramos.'],[/bichado/i,'Bichado: armadilha sexual (contar pelo menos 1 vez por semana) e observar 1000 frutos.'],[/afíd/i,'Afídeos: observar 100 lançamentos.'],[/aranhiço/i,'Aranhiço vermelho: observar 100 folhas.'],[/cochonilha/i,'Cochonilha de S. José: observação dirigida.'],[/hoplocampa/i,'Hoplocampa: observar 100 corimbos e usar armadilha cromotrópica.'],[/mosca/i,'Mosca do Mediterrâneo: armadilha sexual.'],[/zeuzera/i,'Zeuzera (broca): observar 100 árvores.']];
// registo rápido: campos essenciais à vista, o resto em "Mais detalhes"; lembra os últimos valores
const QUICK={insumos:['nome','cat','comp','n','p','k','dose','un','preco'],produtos:['nome','subst','tipo','dose','un','is'],equipamentos:['nome','tipo','marca','ipp','seguro','revisao'],regas:['horas','mm'],adubacoes:['adubo','tipo','qtd','un'],trabalhos:['tipo','estado','quem','pessoas','horas'],despesas:['tipo','valor','fornecedor'],ocorrencias:['tipo','estragos','notas'],maquinas:['tipo','maquina','horas','litros','custo'],registos:['estado','alvo','sintomas','nivel'],calibres:['diam','und'],producoes:['palotes','kg','calibre','categoria']};
const MULTI=new Set(['regas','adubacoes','registos','producoes']); // um registo por parcela escolhida; trabalhos e despesas são um só (JUNTO)
const NOMEM=new Set(['und','data','notas','diam','kg','nivel','sintomas','limiar','armadilha','mm','m3','qtd','palotes','rec','valor','fatura','custo','horas','fotos','estragos','litros','prox','proxh','apanha','preco','hora']);
const ultGet=mid=>{try{return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('ar_ult')||'{}')[mid]||{}).filter(([k])=>!NOMEM.has(k)))}catch(e){return {}}};
const ultSet=(mid,o)=>{try{const a=JSON.parse(localStorage.getItem('ar_ult')||'{}');a[mid]=o;localStorage.setItem('ar_ult',JSON.stringify(a))}catch(e){}};
function qField(f,rec,multi){
 const[k,l,ty,req,opt]=f,id='f_'+k;
 if(ty==='parcela'){const src=all('parcelas');if(!src.length)return field(f,rec);const cur=multi?(rec._parcs||[]):[rec[k]];
  return `<div class="w qf"><div class="tl">${multi?`Onde? <span class="note" style="margin:0">${multi==='geral'?'nenhuma = toda a exploração':'pode escolher várias'}</span>`:'Onde?'}</div><div class="chips">${src.map(x=>`<label class="chip"><input type="${multi?'checkbox':'radio'}" name="${k}" value="${esc(x.id)}" ${cur.includes(x.id)?'checked':''} ${!multi&&req?'required':''}>${esc(x.nome)}</label>`).join('')}${multi&&src.length>1?'<button type="button" class="chip qall">Todas</button>':''}</div></div>`}
 if(ty==='select'&&Array.isArray(opt)&&opt.length<=12){const v=rec[k]??(k==='estado'&&opt.includes('Feito')?'Feito':k==='estado'&&opt.includes('Paga')?'Paga':'');
  return `<div class="w qf"><div class="tl">${l}</div><div class="chips">${opt.map((x,i)=>`<label class="chip"><input type="radio" name="${k}" value="${esc(x)}" ${x===v?'checked':''} ${req&&!i?'required':''}>${esc(k==='un'?unTxt(x):x==='Planeado'&&opt[0]==='Paga'?'Por pagar':x)}</label>`).join('')}</div></div>`}
 if(ty==='date'&&req){const v=rec[k]||today(),on=d=>v===d?'on':'';
  return `<div class="w qf qd"><div class="tl">${l==='Data'?'Quando?':l}</div><div class="chips"><button type="button" class="chip ${on(today())}" data-qd="0">Hoje</button><button type="button" class="chip ${on(addD(today(),-1))}" data-qd="-1">Ontem</button><input id="${id}" name="${k}" type="date" value="${esc(v)}" ${req?'required':''}></div></div>`}
 return field(f,rec);
}
function openForm(mid,rec={},copy=false){
 if(mid==='tratamentos')return openTrat(rec||{},copy);
 if(mid==='fertirrega')return openFert(rec||{},copy);
 const m=MOD[mid],novoR=!rec?.id||copy;rec=rec||{};
 if(copy){rec={...rec};delete rec.id;delete rec.geo;delete rec.colhida;delete rec.areaSig;delete rec.apanha;for(const k of['curso','lote','desde','acum','pausa','alertas','rev','faltam','porLer','conflito','semDado','m3Tot','totId','der','frase','kgTot','palotesTot','fotos','deb','hora',...(mid==='producoes'?['preco','rec','colh','kgRep','porEntregar']:[])])delete rec[k];if(m.date)rec[m.date]=today()}
 const junto=JUNTO.has(mid),multi=junto?['despesas','ocorrencias'].includes(mid)?'geral':true:novoR&&MULTI.has(mid)&&m.f.some(f=>f[2]==='parcela');
 let usouA=false;if(!rec.id&&!copy&&!Object.keys(rec).length){const u=ultGet(mid);rec={...u};delete rec._parcs;delete rec.parcela;
  // custos e ocorrências podem ser da exploração toda: aí não se adivinha a parcela
  const A=multi==='geral'?[]:ativas();if(multi)rec._parcs=A;else if(A.length===1&&m.f.some(f=>f[2]==='parcela'))rec.parcela=A[0];usouA=A.length>0&&(!!multi||!!rec.parcela)}
 else if(multi)rec._parcs=parcsDe(rec);
 delete rec._novo;
 if(mid==='registos'){
  rec={...rec};
  if(novoR&&copy){delete rec.nivel;delete rec.limiar;delete rec.sintomas}
  if(novoR&&!copy&&rec.nivel==null&&!rec.sintomas)delete rec.limiar;
  if(!rec.sintomas&&resultadoObservado(rec)!=null)rec.sintomas=resultadoObservado(rec)?'Vi sintomas':'Não vi sintomas';
 }
 const fotos=['registos','ocorrencias','maquinas'].includes(mid)&&blocoFotos(rec,mid==='registos'&&novoR);
 const entr=mid==='producoes'&&novoR&&multi&&blocoEntrega();
 const q=QUICK[mid],ess=f=>!q||f[3]||f[2]==='date'||f[2]==='parcela'||q.includes(f[0]);
 const A=m.f.filter(ess),B=m.f.filter(f=>!ess(f));
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>${rec.id?'Editar '+m.sing:novo(m)}</h2><button type="button" class="btn sm" id="fx" aria-label="Fechar">Fechar</button></div>
 ${fotos&&mid==='registos'?fotos.html:''}<div class="fg qfg">${A.map(f=>qField(f,rec,multi)).join('')}</div>
 ${B.length?`<details class="tmore"><summary>Mais detalhes <span class="note" style="margin:0">— ${B.slice(0,5).map(f=>f[1].split(' (')[0].toLowerCase()).join(', ')}${B.length>5?' e mais '+(B.length-5):''}</span></summary><div class="fg">${B.map(f=>field(f,rec)).join('')}</div></details>`:''}
 ${mid==='producoes'&&multi?'<div class="qf" id="colL" hidden></div>':''}${entr?entr.html:''}${mid==='regas'?'<p class="note" id="regaN" aria-live="polite"></p><button type="button" class="btn" id="regaA">Levou adubo? Juntar</button>':''}${mid==='adubacoes'?'<p class="note" id="aduN" aria-live="polite"></p>':''}${novoR&&(mid==='regas'||mid==='adubacoes')?'<div class="qf" id="repQ" hidden><div class="tl"></div><div class="chips"><label class="chip"><input type="radio" name="_rep" value="total" checked>No total, a repartir</label><label class="chip"><input type="radio" name="_rep" value="cada">Em cada parcela</label></div></div>':''}${fotos&&mid!=='registos'?fotos.html:''}
 ${!novoR&&rec.faltam?.length?`<p class="note">Faltava completar: <b>${esc(rec.faltam.join(', '))}</b>.</p>`:''}
 ${!novoR&&ALS.has(mid)?caixa(alertas(mid,rec)):''}
 ${rec.id&&!copy?'<div class="row apagaF"><button type="button" class="btn sm x" data-apaga>Apagar este registo</button></div>':''}
 <div class="row qbt"><button type="button" class="btn" id="fc">Cancelar</button>${novoR?'<button class="btn" id="fs2" value="mais">Guardar e registar outro</button>':''}<button class="btn p" id="fs" value="ok">Guardar</button></div>`;
 const F=$('#frm'),close=()=>{$('#dlg').close();render()};
 $('#fx').onclick=close;$('#fc').onclick=close;ligarApagar(F,mid,rec.id);
 if(usouA){const cb=F.querySelector('input[name=parcela]');cb?.closest('.chips')?.insertAdjacentHTML('beforebegin',notaAtivas());ativasNoTopo()}
 if(novoR&&!copy)porCostume(mid,F);
 acompanhar(mid,rec.id,(rec.id?'Editar ':'')+m.sing,()=>[...F.elements].filter(e=>e.name&&e.type!=='file').map(e=>/radio|checkbox/.test(e.type)?[e.name,e.value,e.checked]:[e.name,e.value]));
 F.querySelectorAll('[data-qd]').forEach(b=>b.onclick=()=>{const i=F.querySelector('.qd input');i.value=addD(today(),+b.dataset.qd);F.querySelectorAll('[data-qd]').forEach(x=>x.classList.toggle('on',x===b))});
 F.querySelector('.qd input')?.addEventListener('input',e=>F.querySelectorAll('[data-qd]').forEach(x=>x.classList.toggle('on',addD(today(),+x.dataset.qd)===e.target.value)));
 const qa=F.querySelector('.qall');if(qa)qa.onclick=()=>{const cb=[...F.querySelectorAll('input[name=parcela]')],t=!cb.every(x=>x.checked);cb.forEach(x=>x.checked=t)};
 let mais=false;F.querySelectorAll('button[value]').forEach(b=>b.addEventListener('click',()=>mais=b.value==='mais'));
 let aGuardar=false;
 F.onsubmit=async e=>{e.preventDefault();if(aGuardar||!F.reportValidity())return;aGuardar=true;try{await guardar()}finally{aGuardar=false}};
 const guardar=async()=>{
  const parcs=multi?[...F.querySelectorAll('input[name=parcela]:checked')].map(x=>x.value):null;
  const o={...(copy?{}:rec)};delete o._parcs;
  for(const f of m.f){if(f[2]==='parcela'&&multi)continue;const el=F.elements[f[0]];if(!el)continue;const v=el.value??'';o[f[0]]=f[2]==='number'?num(v):String(v).trim()}
  // um registo antigo, de quando a data era uma só, continua a valer como dia de apanha enquanto não se escrever outro
  if(mid==='producoes'&&!o.apanha&&rec.id&&!copy&&!Object.hasOwn(rec,'apanha')&&num(rec.kg)!=null)delete o.apanha;
  const u={};for(const f of m.f)if(!NOMEM.has(f[0])&&f[2]!=='parcela'&&o[f[0]]!=null&&o[f[0]]!=='')u[f[0]]=o[f[0]];
  if(mid==='trabalhos'||mid==='despesas')delete u.estado;ultSet(mid,u);if(!rec.id||copy)ativar(multi?parcs:[o.parcela]);
  if(rec.curso&&num(o.horas)!=null)for(const k of['curso','lote','desde','acum','pausa'])delete o[k];
  {const m=porLer(F,copy?null:rec.porLer);if(m)o.porLer=m;else delete o.porLer}
  // quilos corrigidos à mão deixam de ser a parte de um total
  if(mid==='producoes'&&rec.id&&!copy){if(num(o.kg)!==num(rec.kg)){delete o.kgTot;delete o.kgRep}if(num(o.palotes)!==num(rec.palotes))delete o.palotesTot}
  let R,faltaRep=[];
  if(junto)R=[{...o,parcelas:parcs,parcela:parcs.length===1?parcs[0]:''}];
  else if(!multi)R=[o];
  else{const k=campoTotal(mid,o),rep=k&&parcs.length>1&&F.elements._rep?.value!=='cada'?dividir(o[k],parcs,areaParcela):null;
   if(k&&parcs.length>1&&F.elements._rep?.value!=='cada'&&!rep){if(k==='m3'){o.m3Tot=o.m3;o.totId=uid();faltaRep=['m³ de cada parcela']}o.notas=[o.notas,`${fn(o[k],2)} ${k==='m3'?'m³':o.un} no total: falta a área de alguma parcela para repartir`].filter(Boolean).join(' · ')}
   const C=mid==='producoes'&&parcs.length>1,sl=C&&$('#colL').dataset.solto;
   if(sl&&parcs.every(p=>['kg','pal'].every(k=>num(F.elements[`_${k}_${p}`]?.value)==null)))o.notas=[o.notas,sl+' no total, por repartir'].filter(Boolean).join(' · ');
   R=(parcs.length?parcs:['']).map((p,i)=>({...o,parcela:p,...(C?{kg:num(F.elements['_kg_'+p]?.value),palotes:num(F.elements['_pal_'+p]?.value)}:{}),...(k&&parcs.length>1&&F.elements._rep?.value!=='cada'?{[k]:rep?rep[i]:null}:{})}))}
  if(mid==='regas')R=R.map(x=>regaDe(x,rec.id&&!copy?rec:null));
  // apanhadas juntas em várias parcelas: um só lote, que se fecha de uma vez
  if(mid==='producoes'&&novoR&&R.length>1){const colh=uid();for(const x of R)x.colh=colh}
  for(const x of R)if(x.porEntregar&&(x.data!==rec.data||num(x.kg)!=null||x.rec))delete x.porEntregar;
  // continua por completar enquanto o que faltava não estiver escrito
  for(const x of R){const f=[...new Set([...(copy?[]:rec.faltam||[]).filter(t=>aindaFalta(mid,t,x,rec)),...faltaRep])];if(f.length){x.rev=1;x.faltam=f}else{delete x.rev;delete x.faltam}}
  if(entr)R=entr.separar(F,R);
  // cada registo tem o seu identificador e as suas cópias das fotografias: mexer num não toca nos outros
  const I=fotos?R.flatMap(x=>fotos.guardar(x)):[];
  // só a fotografia: guarda-se, e o resto escreve-se depois
  if(mid==='registos'&&novoR)for(const x of R)if(x.fotos?.length&&soFoto(x,rec)){x.rev=1;x.faltam=[...new Set([...(x.faltam||[]),'o que se viu'])]}
  $('#dlg').close();
  await putTodos([...I,...R.map(x=>[mid,x])]);
  if(mid==='maquinas')await atualizaMaquina(o,rec);
  {const al=alertas(mid,R[0]);toast((parcs?.length>1&&R.length>1?parcs.length+' registos guardados (um por parcela)':'Registo guardado')+avisoFicou(R)+(al.length?' · '+al[0].t:''))}
  if(mais)setTimeout(()=>openForm(mid),60)};
 if(fotos)fotos.ligar(F);if(entr)entr.ligar(F);
 // rega com adubo é uma fertirrega: segue para essa ficha com o que já se escreveu, e fica um só registo
 if($('#regaA'))$('#regaA').onclick=()=>{const v=k=>F.elements[k]?.value??'',ids=multi?[...F.querySelectorAll('input[name=parcela]:checked')].map(x=>x.value):[F.querySelector('input[name=parcela]:checked')?.value??rec.parcela].filter(Boolean),h=num(v('horas')),areas=ids.map(areaParcela),sa=areas.every(a=>a>0)?sum(areas):null,cada=F.elements._rep?.value==='cada'?ids.length:1;
  let agua=num(v('m3')),calc=!!rec.deb&&agua===num(rec.m3);if(agua!=null)agua*=cada;else if(num(v('mm'))!=null&&sa)agua=Math.round(num(v('mm'))*sa*1000)/100;
  const r={data:v('data'),hora:v('hora'),parcelas:ids,horas:h,agua,notas:v('notas'),estado:'Realizado',adubos:[{}],...(calc?{aguaDeb:1}:{})};
  $('#dlg').close();setTimeout(()=>openFert(r,false,novoR?null:rec),40)};
 // colheita em várias parcelas: uma linha de palotes e quilos para cada uma
 if(mid==='producoes'&&multi){const C=$('#colL');F.querySelector('input[name=parcela]')?.closest('.qf').after(C);C.classList.add('w');const K=[['pal','palotes','Palotes'],['kg','kg','Quilos']],um=K.map(([,k])=>$('#f_'+k)).filter(Boolean),V={},le=()=>C.querySelectorAll('input').forEach(i=>V[i.name]=i.value);
  const ids=()=>[...F.querySelectorAll('input[name=parcela]:checked')].map(x=>x.value);let tinha=ids(),soma=null;
  // o que já se escreveu acompanha a parcela quando se juntam ou se tiram outras
  const ver=()=>{le();const T=ids(),solto=[];
   for(const[c,k,t]of K){const e=$('#f_'+k);if(!e)continue;const n=p=>`_${c}_${p}`;
    if(tinha.length<2&&T.length>1){if(e.value!==''&&e.value!==soma?.[k]){if(tinha.length)V[n(tinha[0])]=e.value;else V[n('')]=e.value}else if(tinha.length)delete V[n(tinha[0])];e.value=''}
    if(tinha.length>1&&T.length===1){e.value=V[n(T[0])]||V[n('')]||''}
    if(tinha.length>1&&!T.length){const v=tinha.map(p=>num(V[n(p)])).filter(x=>x!=null);e.value=V[n('')]||(v.length?String(sum(v)):'');soma={...soma,[k]:V[n('')]?null:e.value}}
    if(!tinha.length&&T.length===1&&e.value!==''&&e.value===soma?.[k])e.value=V[n(T[0])]||'';
    if(T.length>1&&V[n('')])solto.push(V[n('')]+' '+t.toLowerCase())}
   tinha=T;const v=T.length>1;C.hidden=!v;um.forEach(e=>e.closest('label').hidden=v);
   C.innerHTML=v?`<div class="tl">Quanto em cada uma? <span class="note" style="margin:0">${solto.length?`escreveu ${esc(solto.join(' e '))} antes de escolher as parcelas: reparta aqui`:'os quilos podem vir depois, com o recibo'}</span></div>${T.map(p=>`<div class="colP"><b>${esc(pname(p))}</b>${K.map(([k,,t])=>`<label>${t}<input name="_${k}_${esc(p)}" autocomplete="off" inputmode="decimal" value="${esc(V[`_${k}_${p}`]||'')}"></label>`).join('')}</div>`).join('')}`:'';
   C.dataset.solto=v?solto.join(' e '):''};
  F.querySelectorAll('input[name=parcela]').forEach(c=>c.addEventListener('change',ver));F.querySelector('.qall')?.addEventListener('click',()=>setTimeout(ver,0));if(tinha.length>1){tinha=[];ver()}}
 if(mid==='regas'||mid==='adubacoes'){const ver=()=>{const v=k=>num(F.elements[k]?.value),ids=multi?[...F.querySelectorAll('input[name=parcela]:checked')].map(x=>x.value):[F.querySelector('input[name=parcela]:checked')?.value].filter(Boolean);
  const o={un:F.elements.un?.value,qtd:v('qtd'),m3:v('m3')},k=campoTotal(mid,o),q=$('#repQ');
  if(q){q.hidden=!(k&&ids.length>1);if(k)q.querySelector('.tl').textContent=`${fn(o[k],2)} ${k==='m3'?'m³':o.un} é…`}
  const an=$('#aduN');if(an){const a=ids.map(areaParcela),q=num(o.qtd),u=/^(kg|L|g|mL)\/ha$/.exec(o.un||'');an.innerHTML=u&&q>0&&ids.length&&a.every(x=>x>0)?`Gasta <b>${fn(q*sum(a),1)} ${u[1]}</b> no total, em ${fn(sum(a),2)} ha`:''}
  const n=$('#regaN');if(n){const h=v('horas'),usa=h>0&&(rec.deb&&v('mm')===num(rec.mm)&&v('m3')===num(rec.m3)||v('mm')==null&&v('m3')==null),c=ids.map(i=>[i,contaRega(h,num(S.parcelas.get(i)?.debito),areaParcela(i))]),sem=c.filter(x=>!x[1]).map(x=>pname(x[0]));
   n.textContent=!usa||!ids.length?'':[...c.filter(x=>x[1]).slice(0,4).map(([i,x])=>`${pname(i)}: ${fn(x.m3,1)} m³${x.mm!=null?' · '+fn(x.mm,1)+' mm':''}`),sem.length?`sem débito na ficha: ${sem.join(', ')}. Escreva-o uma vez em Pomares › Ficha e a app passa a fazer a conta`:''].filter(Boolean).join(' · ')}};
  F._arControl?.abort();const sinal=(F._arControl=new AbortController()).signal;F.addEventListener('input',ver,{signal:sinal});F.addEventListener('change',ver,{signal:sinal});F.querySelector('.qall')?.addEventListener('click',()=>setTimeout(ver,0));ver()}
 $('#dlg').showModal();
 if(mid==='registos'){const sl=$('#f_alvo');if(sl){const n=document.createElement('p');n.className='note';n.style.gridColumn='1/-1';n.style.margin='0';sl.closest('label').after(n);
  const up=()=>{const a=AMOST.find(([re])=>re.test(sl.value));n.textContent=a?'Amostra recomendada: '+a[1]+' (Clemente, 2001)':''};sl.addEventListener('change',up);up()}}
 if(mid==='calibres'){const t=$('#f_diam');if(t)t.placeholder='Ex.: 52 55 49 58 61 50 …  (20 a 50 frutos marcados ou ao acaso, diâmetro máximo)'}
}
// O total escrito uma vez para várias parcelas: m³ de uma rega, kg ou L de um adubo (kg/ha e L/ha já são por hectare)
const campoTotal=(mid,o)=>mid==='regas'&&num(o.m3)!=null?'m3':mid==='adubacoes'&&['kg','L'].includes(o.un)&&num(o.qtd)!=null?'qtd':'';
// o que faltava num registo entrado por frase ainda falta? O que só pede uma confirmação fica confirmado ao guardar a ficha.
// o inimigo e o estado que a ficha trouxe da última vez não contam como escritos agora
const soFoto=(x,antes={})=>!['alvo','sintomas','estado','nivel','armadilha','notas'].some(k=>x[k]!=null&&x[k]!==''&&x[k]!=='—'&&x[k]!==antes[k]);
export function aindaFalta(mid,t,x,antes){if(t==='o que se viu')return soFoto(x);const sem=(...k)=>k.every(k=>num(x[k])==null),f=fold_(t);
 if(mid==='regas'&&/^(duracao|quantidade)/.test(f))return sem('horas','mm','m3');
 if(/^m³ de cada/.test(f))return num(x.m3)==null;
 if(f==='palotes que ficaram')return sem('palotes');if(f==='parcela')return !x.parcela&&!x.parcelas?.length;
 if(/^data .*nao existe/.test(f))return x.data===antes?.data;
 if(/^(horas|duracao)$/.test(f))return sem('horas');
 if(/^quilos|^quantidade de cada/.test(f))return sem('kg');
 if(/^quantidade/.test(f))return mid==='trabalhos'?sem('horas'):mid==='producoes'?sem('kg','palotes'):sem('qtd');
 if(f==='adubo')return !x.adubo;if(f==='maquina')return !x.maquina;if(f==='diametros')return !x.diam;if(/^praga/.test(f))return !x.alvo||x.alvo==='—';
 return false}
const fold_=s=>String(s).toLowerCase().replace(/[áàâã]/g,'a').replace(/[éê]/g,'e').replace(/í/g,'i').replace(/[óôõ]/g,'o').replace(/ú/g,'u').replace(/ç/g,'c');
// Horas × débito da parcela. Só preenche o que não foi escrito; `deb` diz com que débito se fez a conta, e mudando as horas refaz-se.
export function regaDe(x,antes=null){
 // `der`: o valor que saiu de outro (mm de m³, ou ao contrário). Corrigido um, refaz-se o que dele dependia; o que foi escrito à mão não.
 const o={...x},auto=k=>!!antes&&num(o[k])===num(antes[k])&&(!!antes.deb||antes.der===k),escrito=k=>num(o[k])!=null&&!auto(k);
 if(o.m3Tot!=null){if(num(o.m3)==null){delete o.deb;return o}delete o.m3Tot;delete o.totId}
 if(escrito('mm')||escrito('m3')){const ha=areaParcela(o.parcela),d=escrito('mm')&&escrito('m3')?'':escrito('m3')?'mm':'m3',tinha=num(antes?.[d])!=null;delete o.deb;delete o.der;
  if(d&&tinha){const v=ha>0?Math.round((d==='mm'?o.m3/(ha*10):o.mm*ha*10)*100)/100:null;o[d]=v;if(v!=null)o.der=d}return o}
 if(antes?.deb&&num(o.horas)===num(antes.horas)&&o.parcela===antes.parcela&&num(o.mm)===num(antes.mm)&&num(o.m3)===num(antes.m3))return o;
 const deb=num(S.parcelas.get(o.parcela)?.debito),c=contaRega(num(o.horas),deb,areaParcela(o.parcela));
 if(!c){if(antes?.deb){o.mm=null;o.m3=null}delete o.deb;return o}
 return {...o,m3:c.m3,...(c.mm!=null?{mm:c.mm}:{}),deb};
}
// a revisão seguinte e as horas passam para a ficha da máquina, de onde saem os avisos do Painel. Se a ficha tinha as horas
// deste registo e elas foram corrigidas, fica a leitura mais alta das que restam.
export async function atualizaMaquina(o,antes={}){
 if(!o.maquina)return;const e=all('equipamentos').filter(y=>y.nome===o.maquina);if(e.length!==1)return;const n={...e[0]},h=num(o.horas);
 if(o.prox&&o.prox!==antes.prox)n.revisao=o.prox;
 if(num(o.proxh)!=null&&num(o.proxh)!==num(antes.proxh))n.revh=num(o.proxh);
 if(h>(num(n.horas)||0))n.horas=h;
 else if(num(antes.horas)!=null&&h!==num(antes.horas)&&num(n.horas)===num(antes.horas)){const L=all('maquinas').filter(y=>y.maquina===o.maquina&&num(y.horas)!=null).map(y=>num(y.horas));if(L.length)n.horas=Math.max(...L)}
 if(n.revisao!==e[0].revisao||n.revh!==e[0].revh||n.horas!==e[0].horas)await put('equipamentos',n)}
// Abre a ficha certa de um registo, seja de que tipo for
// apagar de dentro da ficha: o mesmo que na lista, com «Anular»
export function ligarApagar(F,mid,id){const b=F.querySelector('[data-apaga]');if(b)b.onclick=()=>{const x=S[mid].get(id);$('#dlg').close();if(x){del(mid,id);limparFotos(mid,x)}}}
// voltar a pôr numa ficha o que ficou a meio. As parcelas primeiro: há campos que só aparecem depois delas
export function repor(L){const F=$('#frm'),diz=(e,...t)=>t.forEach(n=>e.dispatchEvent(new Event(n,{bubbles:true}))),P=L.filter(c=>c[0]==='parcela'),R=L.filter(c=>c[0]!=='parcela');
 for(const c of[...P,...R]){const T=[...F.querySelectorAll('[name]')].filter(e=>e.name===c[0]);if(c.length>2){const e=T.find(e=>e.value===c[1]);if(e&&e.checked!==c[2]){e.checked=c[2];if(c[2]||e.type==='checkbox')diz(e,'change')}}
  else if(T[0]&&T[0].value!==c[1]){T[0].value=c[1];diz(T[0],'input','change')}}}
export function abrirFicha(mid,id){const x=S[mid]?.get(id);if(x)openForm(mid,x);else toast('Esse registo já não existe')}
// folha "Registar": um toque para cada tipo de atividade + repetir as últimas
const QK=[['tratamentos','Tratamento','tratar'],['trabalhos','Trabalho','caderno'],['registos','Observação','riscos'],['calibres','Calibre','colheita'],['regas','Rega','tempo'],['adubacoes','Adubação','caderno'],['fertirrega','Fertirrega','caderno'],['producoes','Colheita','colheita'],['despesas','Despesa','armazem'],['ocorrencias','Ocorrência','riscos'],['maquinas','Máquina','armazem']];
// os seis do dia a dia à frente, com o nome que se lhes dá no pomar
const Q6=[['regas','Rega'],['tratamentos','Tratamento'],['trabalhos','Trabalho'],['producoes','Colheita'],['registos','Vi algo'],['despesas','Gasto']];
// «Do costume»: os valores que mais se usaram, para tocar em vez de escrever. Nunca se preenchem sozinhos.
const COST={regas:['horas'],trabalhos:['tipo','horas'],producoes:['palotes'],despesas:['valor']};
function costume(mid,k){const n=new Map();for(const x of all(mid).filter(x=>x.data&&x.estado!=='Planeado'&&x.data<=today()).sort((a,b)=>b.data.localeCompare(a.data)).slice(0,80)){const v=k==='tipo'?x[k]:num(x[k]);if(v!=null&&v!=='')n.set(v,(n.get(v)||0)+1)}
 return[...n].filter(([,c])=>c>1).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([v])=>v).sort((a,b)=>typeof a==='number'?a-b:0)}
function porCostume(mid,F){for(const k of COST[mid]||[]){const e=F.elements[k],L=costume(mid,k),u={horas:' h',valor:' €'}[k]||'';if(!e?.tagName||!L.length)continue;
  (e.closest('label')||e).insertAdjacentHTML('afterend',`<div class="cost" role="group" aria-label="Do costume"><span class="note">Do costume</span>${L.map(v=>`<button type="button" class="chip" data-cost="${k}" data-v="${esc(typeof v==='number'?vir(v):v)}">${esc(typeof v==='number'?fn(v,Number.isInteger(v)?0:2)+u:v)}</button>`).join('')}</div>`)}
 F.querySelectorAll('[data-cost]').forEach(b=>b.onclick=()=>{const e=F.elements[b.dataset.cost];e.value=b.dataset.v;for(const t of['input','change'])e.dispatchEvent(new Event(t,{bubbles:true}));sujar()})}
function openQuick(NIC){
 const rec=[];for(const[mid]of QK){if(!S[mid])continue;const L=all(mid).filter(x=>x.data&&x.estado!=='Planeado'&&x.data<=today()).sort((a,b)=>(b.data||'').localeCompare(a.data||''));if(L[0])rec.push([mid,L[0]])}
 rec.sort((a,b)=>(b[1].data||'').localeCompare(a[1].data||''));
 const desc=(mid,x)=>mid==='tratamentos'?(x.produto||x.produtos?.map(p=>p.nome).join(' + ')||'Tratamento'):mid==='trabalhos'?x.tipo||'Trabalho':mid==='adubacoes'?x.adubo||'Adubação':mid==='despesas'?x.tipo||'Despesa':mid==='ocorrencias'?x.tipo||'Ocorrência':mid==='maquinas'?[x.tipo,x.maquina].filter(Boolean).join(' · ')||'Máquina':mid==='registos'?(x.alvo&&x.alvo!=='—'?x.alvo.split(' (')[0]:x.estado||'Observação'):MOD[mid].sing[0].toUpperCase()+MOD[mid].sing.slice(1);
 const onde=x=>(x.parcelas?.length?x.parcelas:x.parcela?[x.parcela]:[]).map(pname).join(', ');
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>O que fez hoje?</h2><button type="button" class="btn sm" id="fx" aria-label="Fechar">Fechar</button></div>
 ${barraAtiva()}
 <div class="qgrid q6">${Q6.map(([mid,t])=>`<button type="button" class="qbtn" data-q="${mid}"><svg viewBox="0 0 24 24">${mid==='tratamentos'?NIC.tratar:`<path d="${MOD[mid].ic}"/>`}</svg><span>${t}</span></button>`).join('')}</div>
 <button type="button" class="qbtn qfat" id="qfz"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg><span>Ditar ou escrever numa frase</span></button>
 <div class="row qcom"><button type="button" class="btn" data-comecar="regas">Começar rega</button><button type="button" class="btn" data-comecar="trabalhos">Começar trabalho</button><button type="button" class="btn" data-comecar="tratamentos">Começar tratamento</button></div>
 <div class="tl" style="margin-top:18px">Outros registos</div><div class="qgrid qout">${QK.filter(([mid])=>!Q6.some(q=>q[0]===mid)).map(([mid,t])=>`<button type="button" class="qbtn" data-q="${mid}"><svg viewBox="0 0 24 24"><path d="${MOD[mid].ic}"/></svg><span>${t}</span></button>`).join('')}
 <a class="qbtn qfat" href="#stock"><svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6"/></svg><span>Chegou uma fatura? Dar entrada no stock</span></a></div>
 ${rec.length?`<div class="tl" style="margin-top:18px">Repetir para hoje <span class="note" style="margin:0">— abre já preenchido, é só confirmar</span></div><div class="qrep">${rec.slice(0,4).map(([mid,x])=>`<button type="button" class="qr" data-qr="${mid}" data-id="${esc(x.id)}"><b>${esc(desc(mid,x))}</b><span>${esc(MOD[mid].sing)} · ${fdate(x.data)}${onde(x)?' · '+esc(onde(x)):''}</span></button>`).join('')}</div>`:''}`;
 const F=$('#frm');$('#fx').onclick=()=>$('#dlg').close();
 F.onsubmit=e=>e.preventDefault();
 F.querySelector('a.qfat').onclick=()=>$('#dlg').close();
 $('#qfz').onclick=()=>{$('#dlg').close();setTimeout(()=>openFrase(),40)};
 F.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{$('#dlg').close();setTimeout(()=>openForm(b.dataset.q),40)});
 F.querySelectorAll('[data-qr]').forEach(b=>b.onclick=()=>{const mid=b.dataset.qr,x=S[mid].get(b.dataset.id);$('#dlg').close();setTimeout(()=>mid==='tratamentos'?openTrat(x,'hoje'):openForm(mid,x,true),40)});
 $('#dlg').showModal();
}
const setCurMod=v=>(curMod=v);
export {eqList,curMod,cellVal,uniAdu,cellHtml,rowsOf,summaryOf,vMod,prodAnos,serieProducoes,prodParc,CAL,pesoD,diamP,calStats,calPrev,calibreCard,field,AMOST,openForm,openQuick,setCurMod};
