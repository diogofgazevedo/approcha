import {$,MOD,addD,esc,fdate,fn,novo,num,pd,sum,today,year} from './util.js';
import {S,all,flt,put} from './dados.js';
import {P,col,fen} from './modelos.js';
import {openFert,openTrat} from './tratamentos.js';
import {aOf,aReal,mapCard} from './parcelas.js';
import {ename,pname,render,toast} from './main.js';
let curMod=null;
function cellVal(m,r,k){
 if(k==='_sig')return r.areaSig??null;
 if(k==='_isfim')return r.is&&r.data?addD(r.data,+r.is):'';
 if(k==='_receita')return r.kg&&r.preco?r.kg*r.preco:null;
 if(k==='_dose')return r.dose;
 if(k==='_n'||k==='_dmed'||k==='_pmed'){const c=calStats(r);return c?{_n:c.n,_dmed:c.dmed,_pmed:c.pmed}[k]:null}
 return r[k];
}
function cellHtml(m,r,k){
 const v=cellVal(m,r,k);const fdef=m.f.find(x=>x[0]===k);
 if(k==='_isfim'){if(!v)return '';const on=v>=today();return `<span class="tag ${on?'t2':'t0'}">${on?'até ':''}${fdate(v)}</span>`}
 if(k==='_receita')return v==null?'':fn(v,0)+' €';
 if(k==='_dose')return v==null||v===''?'':fn(v,2)+' '+esc(r.un||'');
 if(k==='preco'&&(m.id==='produtos'||m.id==='insumos'))return v==null||v===''?'':fn(v,2)+' €';
 if(k==='_n')return v==null?'':fn(v,0);if(k==='_dmed')return v==null?'':fn(v,1)+' mm';if(k==='_pmed')return v==null?'':fn(v,0)+' g';
 if(k==='_sig')return v==null?'<span class="note" style="margin:0">sem desenho</span>':fn(v,2)+' ha';
 if(!fdef)return esc(v);
 const ty=fdef[2];
 if(ty==='date')return fdate(v);
 if(ty==='parcela')return esc(pname(v));
 if(ty==='estacao')return esc(ename(v));
 if(ty==='number')return v===''||v==null?'':fn(v,2);
 if(k==='estado'&&m.id==='trabalhos')return `<span class="tag ${v==='Planeado'?'t1':'t0'}">${esc(v||'Feito')}</span>`;
 if(k==='limiar')return v==='Sim'?'<span class="tag t2">Sim</span>':esc(v);
 if(k==='prioridade')return `<span class="tag ${v==='Alta'?'t2':v==='Média'?'t1':'t9'}">${esc(v)}</span>`;
 if(ty==='textarea')return esc(String(v||'').slice(0,90));
 return esc(v);
}
function rowsOf(m){
 let r=all(m.id);
 if(flt.q){const q=flt.q.toLowerCase();r=r.filter(x=>Object.values(x).some(v=>String(v).toLowerCase().includes(q))||pname(x.parcela).toLowerCase().includes(q))}
 if(flt.parcela&&m.f.some(f=>f[2]==='parcela'))r=r.filter(x=>x.parcela===flt.parcela);
 if(flt.ano&&m.date)r=r.filter(x=>year(x[m.date])===flt.ano);
 const k=flt.sort||m.date||m.cols[0];
 r.sort((a,b)=>{let x=cellVal(m,a,k),y=cellVal(m,b,k);if(k==='parcela'){x=pname(x);y=pname(y)}if(typeof x==='number'||typeof y==='number')return ((+x||0)-(+y||0))*flt.dir;return String(x??'').localeCompare(String(y??''),'pt')*flt.dir});
 return r;
}
function summaryOf(m,r){
 const area=sum(all('parcelas').map(aReal));
 if(m.id==='parcelas')return [['Área total (P3)',fn(sum(r.map(aOf)),2)+' ha'],['Árvores',fn(sum(r.map(x=>x.arvores)),0)],['Parcelas',r.length]];
 if(m.id==='tratamentos'){const by={};r.forEach(x=>by[x.alvo]=(by[x.alvo]||0)+1);const top=Object.entries(by).sort((a,b)=>b[1]-a[1])[0];return [['Tratamentos',r.length],['Mais frequente',top?top[0].split(' (')[0]+' ('+top[1]+')':'–'],['IS ativos',r.filter(x=>x.is&&addD(x.data,+x.is)>=today()).length]]}
 if(m.id==='regas')return [['Regas',r.length],['Dotação total',fn(sum(r.map(x=>x.mm)),0)+' mm'],['Volume total',fn(sum(r.map(x=>x.m3)),0)+' m³']];
 if(m.id==='adubacoes')return [['N',fn(sum(r.map(x=>x.n)),0)+' kg/ha'],['P₂O₅',fn(sum(r.map(x=>x.p)),0)+' kg/ha'],['K₂O',fn(sum(r.map(x=>x.k)),0)+' kg/ha']];
 if(m.id==='trabalhos')return [['Horas',fn(sum(r.map(x=>x.horas)),0)+' h'],['Custo',fn(sum(r.map(x=>x.custo)),0)+' €'],['Planeados',r.filter(x=>x.estado==='Planeado').length]];
 if(m.id==='registos')return [['Observações',r.length],['Acima do NEA',r.filter(x=>x.limiar==='Sim').length],['Capturas',fn(sum(r.map(x=>x.armadilha)),0)]];
 if(m.id==='producoes'){const kg=sum(r.map(x=>x.kg));const pa=flt.parcela?aReal(S.parcelas.get(flt.parcela)):area;return [['Produção',fn(kg/1000,1)+' t'],['Produtividade',pa?fn(kg/1000/pa,1)+' t/ha':'–'],['Receita',fn(sum(r.map(x=>(+x.kg||0)*(+x.preco||0))),0)+' €']]}
 if(m.id==='calibres'){const cs=r.map(calStats).filter(Boolean);return [['Medições',r.length],['Frutos medidos',fn(sum(cs.map(c=>c.n)),0)],['Última média',cs.length?fn(calStats(r.slice().sort((a,b)=>a.data<b.data?1:-1).find(calStats)).pmed,0)+' g':'–']]}
 if(m.id==='ideias')return [['Por fazer',r.filter(x=>x.estado!=='Feito').length],['Alta prioridade',r.filter(x=>x.prioridade==='Alta'&&x.estado!=='Feito').length],['Feitas',r.filter(x=>x.estado==='Feito').length]];
 return [];
}
function vMod(m){
 curMod=m;const r=rowsOf(m),hasP=m.f.some(f=>f[2]==='parcela');
 const anos=m.date?[...new Set(all(m.id).map(x=>year(x[m.date])).filter(Boolean))].sort().reverse():[];
 const heads=m.cols.map(k=>k==='_isfim'?'Fim do IS':k==='_receita'?'Receita':k==='_sig'?'Área real (mapa)':k==='_dose'?'Dose':k==='_n'?'Frutos':k==='_dmed'?'Diâmetro médio':k==='_pmed'?'Peso médio (estimado)':m.f.find(f=>f[0]===k)[1]);
 const sm=summaryOf(m,r);
 const intro={calibres:'Diâmetro dos frutos ao longo do crescimento: peso estimado e previsão do calibre à colheita',parcelas:'Unidades de gestão do pomar',estacoes:'Estações meteorológicas da exploração',tratamentos:'Caderno de campo fitossanitário com intervalos de segurança',insumos:'A sua base de dados de adubos e adjuvantes. Registe aqui ou escreva um nome novo na ficha de tratamento ou de fertirrega: na primeira vez que o usar fica guardado para as próximas. Com a composição (% de N, P₂O₅, K₂O…) a aplicação calcula as unidades fertilizantes.',produtos:'Biblioteca dos produtos que usa: dose, intervalo de segurança, limite de aplicações, grupo de resistência e preço. Confirme sempre o rótulo e o SIFITO (DGAV).',regas:'Registo de regas por parcela',adubacoes:'Fertilização e unidades fertilizantes',trabalhos:'Operações culturais feitas e planeadas',registos:'Estimativa de risco, armadilhas e estados fenológicos',producoes:'Colheitas, calibres e valorização',ideias:'Lista de funcionalidades a acrescentar à aplicação'}[m.id];
 return `<div class="top"><div><h1>${m.t}</h1><p>${intro}</p></div><div class="row">${m.id==='parcelas'?'<button class="btn" id="bPU">Importar do P3 / parcelário</button>':''}${m.id==='produtos'?'<a class="btn" href="#catalogo">Catálogo DGAV</a><a class="btn" href="#insumos">Adubos e adjuvantes</a>':''}${m.id==='insumos'?'<a class="btn" href="#fertirrega">Fertirrega</a><a class="btn" href="#tratamentos">Tratamentos</a>':''}<button class="btn" id="bCsv">Exportar CSV</button><button class="btn p" data-new="${m.id}">+ ${novo(m)}</button></div></div>
 ${sm.length?`<div class="grid k4" style="margin-bottom:16px">${sm.map(([l,v])=>`<div class="card kpi"><div class="l">${l}</div><div class="v">${esc(v)}</div></div>`).join('')}</div>`:''}
 ${m.id==='parcelas'?mapCard():''}
 <div class="card">
  <div class="row" style="margin-bottom:10px"><input id="fq" type="search" placeholder="Pesquisar…" value="${esc(flt.q)}" style="flex:2 1 200px">
  ${hasP?`<select id="fp" style="flex:1 1 150px"><option value="">Todas as parcelas</option>${all('parcelas').map(p=>`<option value="${esc(p.id)}" ${p.id===flt.parcela?'selected':''}>${esc(p.nome)}</option>`).join('')}</select>`:''}
  ${anos.length?`<select id="fa" style="flex:1 1 120px"><option value="">Todos os anos</option>${anos.map(a=>`<option ${a===flt.ano?'selected':''}>${a}</option>`).join('')}</select>`:''}</div>
  ${r.length?`<div class="scroll"><table class="stack"><thead><tr>${m.cols.map((k,i)=>`<th data-sort="${k}">${heads[i]}${(flt.sort||m.date||m.cols[0])===k?(flt.dir<0?' ↓':' ↑'):''}</th>`).join('')}<th></th></tr></thead>
  <tbody>${r.map(x=>`<tr>${m.cols.map(k=>`<td>${cellHtml(m,x,k)}</td>`).join('')}<td style="white-space:nowrap"><button class="btn sm" data-edit="${esc(x.id)}">Editar</button> <button class="btn sm" data-copy="${esc(x.id)}" title="Duplicar">Duplicar</button> <button class="btn sm x" data-del="${esc(x.id)}">Apagar</button></td></tr>`).join('')}</tbody></table></div>`
  :`<div class="empty"><h3>${all(m.id).length?'Nenhum resultado com estes filtros':'Ainda não há registos'}</h3><p>${all(m.id).length?'Altere a pesquisa ou os filtros.':'Clique em «+ '+novo(m)+'» para começar.'}</p></div>`}
 </div>
 ${m.id==='calibres'?calibreCard():''}
 ${m.id==='producoes'&&all('producoes').length?`<div class="card sec"><h2>Produtividade por parcela e ano (t/ha)</h2><div class="chart"><canvas id="chProd"></canvas></div></div>`:''}
 ${m.id==='adubacoes'&&all('adubacoes').length?`<div class="card sec"><h2>Unidades fertilizantes por parcela (${flt.ano||'todos os anos'})</h2><div class="chart"><canvas id="chAdu"></canvas></div></div>`:''}`;
}

/* ---------- Calibre dos frutos: peso pelo diâmetro e previsão à colheita ---------- */
// Martins et al. (2009), pomares da Unirocha no Cadaval: peso (g) = (0,911 + 1,083/(0,124 + 1,23·d))·π/6·d³, d = diâmetro máximo em cm;
// crescimento logístico P = K/(1+e^-(λ+r·t)) com taxa relativa média r ≈ 0,053/dia (12 pomares do Oeste).
const CAL={r:0.0527,classes:[[0,55,'< 55'],[55,60,'55–60'],[60,65,'60–65'],[65,70,'65–70'],[70,75,'70–75'],[75,999,'75+']]};
const pesoD=mm=>{const d=mm/10;return(0.911+1.083/(0.124+1.23*d))*Math.PI/6*d*d*d};
const diamP=g=>{let a=5,b=120;for(let i=0;i<40;i++){const m=(a+b)/2;if(pesoD(m)<g)a=m;else b=m}return(a+b)/2};
function calStats(r){let v=String(r?.diam||'').split(/[^\d.,]+/).map(x=>+x.replace(',','.')).filter(x=>x>0);if(!v.length)return null;
 if(Math.max(...v)<15)v=v.map(x=>x*10);v=v.filter(x=>x>=5&&x<=120);if(!v.length)return null;
 const w=v.map(pesoD),cl=CAL.classes.map(([a,b,l])=>[l,v.filter(x=>x>=a&&x<b).length/v.length]);
 return{n:v.length,dmed:sum(v)/v.length,pmed:sum(w)/w.length,cl}}
// ajusta K e λ com r fixo (mínimos quadrados) e prevê o peso médio na data de colheita
function calPrev(pts,alvo){const y0=alvo.slice(0,4),t=d=>Math.round((pd(d)-pd(y0+'-01-01'))/864e5),r=CAL.r;
 if(pts.length<2||t(pts[pts.length-1].d)-t(pts[0].d)<10)return null;const mx=Math.max(...pts.map(p=>p.p));let best=null;
 for(let K=Math.ceil(mx*1.01);K<=400;K++){const ls=pts.map(p=>Math.log(p.p/(K-p.p))-r*t(p.d)),l=sum(ls)/ls.length;
  const e=sum(pts.map(p=>(K/(1+Math.exp(-(l+r*t(p.d))))-p.p)**2));if(!best||e<best.e)best={K,l,e}}
 const P=best.K/(1+Math.exp(-(best.l+r*t(alvo))));return{K:best.K,P,d:diamP(P),limite:best.K>=400||best.K<=Math.ceil(mx*1.01)+1}}
function calibreCard(){const y=String(new Date().getFullYear()),col=fen('col',y),rs=all('calibres').filter(x=>year(x.data)===y&&calStats(x));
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
function field(f,rec){
 const[k,l,ty,req,opt]=f;const v=rec[k]??(ty==='date'?today():typeof opt==='string'||typeof opt==='number'?opt:'');
 const id='f_'+k,rq=req?'required':'';
 if(ty==='textarea')return `<label class="w" for="${id}">${l}<textarea id="${id}" name="${k}">${esc(v)}</textarea></label>`;
 if(ty==='select'){const o=Array.isArray(opt)?opt:[];return `<label for="${id}">${l}<select id="${id}" name="${k}" ${rq}>${req?'':'<option value=""></option>'}${o.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`}
 if(ty==='parcela'||ty==='estacao'){const src=all(ty==='parcela'?'parcelas':'estacoes');return `<label for="${id}">${l}<select id="${id}" name="${k}" ${rq}><option value="">${src.length?'— escolher —':'— registe primeiro em '+(ty==='parcela'?'Parcelas':'Estações')+' —'}</option>${src.map(x=>`<option value="${esc(x.id)}" ${x.id===v?'selected':''}>${esc(x.nome)}</option>`).join('')}</select></label>`}
 return `<label for="${id}">${l}<input id="${id}" name="${k}" type="${ty==='number'?'number':ty}" ${ty==='number'?'step="any" inputmode="decimal"':''} value="${esc(v)}" ${rq}></label>`;
}
// tamanho das amostras para estimar o risco (Clemente, 2001, proteção integrada da pereira Rocha no Oeste)
const AMOST=[[/psila/i,'Psila: observar 100 lançamentos e fazer a técnica das pancadas em 50 ramos.'],[/bichado/i,'Bichado: armadilha sexual (contar pelo menos 1 vez por semana) e observar 1000 frutos.'],[/afíd/i,'Afídeos: observar 100 lançamentos.'],[/aranhiço/i,'Aranhiço vermelho: observar 100 folhas.'],[/cochonilha/i,'Cochonilha de S. José: observação dirigida.'],[/hoplocampa/i,'Hoplocampa: observar 100 corimbos e usar armadilha cromotrópica.'],[/mosca/i,'Mosca do Mediterrâneo: armadilha sexual.'],[/zeuzera/i,'Zeuzera (broca): observar 100 árvores.']];
function openForm(mid,rec={},copy=false){
 if(mid==='tratamentos')return openTrat(rec||{},copy);
 if(mid==='fertirrega')return openFert(rec||{},copy);
 const m=MOD[mid];if(copy){rec={...rec};delete rec.id;delete rec.geo;delete rec.areaSig;if(m.date)rec[m.date]=today()}
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>${rec.id?'Editar '+m.sing:novo(m)}</h2><button type="button" class="btn sm" id="fx" aria-label="Fechar">Fechar</button></div>
 <div class="fg">${m.f.map(f=>field(f,rec)).join('')}</div>
 <div class="row" style="justify-content:flex-end"><button type="button" class="btn" id="fc">Cancelar</button><button class="btn p" id="fs" value="ok">Guardar</button></div>`;
 const close=()=>{$('#dlg').close();render()};
 $('#fx').onclick=close;$('#fc').onclick=close;
 $('#frm').onsubmit=async e=>{e.preventDefault();if(!$('#frm').reportValidity())return;
  const o={...(copy?{}:rec)};for(const f of m.f){const el=$('#frm').elements[f[0]];if(!el)continue;o[f[0]]=f[2]==='number'?num(el.value):el.value.trim()}
  $('#dlg').close();await put(mid,o);toast('Registo guardado')};
 $('#dlg').showModal();
 if(mid==='registos'){const sl=$('#f_alvo');if(sl){const n=document.createElement('p');n.className='note';n.style.gridColumn='1/-1';n.style.margin='0';sl.closest('label').after(n);
  const up=()=>{const a=AMOST.find(([re])=>re.test(sl.value));n.textContent=a?'Amostra recomendada: '+a[1]+' (Clemente, 2001)':''};sl.addEventListener('change',up);up()}}
 if(mid==='calibres'){const t=$('#f_diam');if(t)t.placeholder='Ex.: 52 55 49 58 61 50 …  (20 a 50 frutos marcados ou ao acaso, diâmetro máximo em mm)'}
}
const setCurMod=v=>(curMod=v);
export {curMod,cellVal,cellHtml,rowsOf,summaryOf,vMod,CAL,pesoD,diamP,calStats,calPrev,calibreCard,field,AMOST,openForm,setCurMod};
