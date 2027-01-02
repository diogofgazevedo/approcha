// Definições > Estado do sistema. Só lê o que as tarefas já gravam em config/ (agora, sync, previsao, vigia, alertas,
// copia, estado); não pede nada a nenhum serviço nem mostra chaves. `estadoSistema` é pura (testes/estado.mjs).
import {PARADO,esc,fn,horaLida} from './util.js';

const MIN=60000,H=60*MIN;
const hora=ms=>new Date(ms).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const lisboa=ms=>new Date(ms).toLocaleDateString('sv-SE',{timeZone:'Europe/Lisbon'});
const lapso=ms=>{const m=Math.max(0,Math.round(ms/MIN));return m<1?'agora mesmo':m<120?`há ${m} min`:m<2880?`há ${Math.round(m/60)} h`:`há ${Math.round(m/1440)} dias`};
const tam=b=>b>=1e9?fn(b/1e9,2)+' GB':b>=1e6?fn(b/1e6,b>=1e7?0:1)+' MB':fn(b/1e3,0)+' KB';
const SENS=[['t','temperatura'],['hr','humidade'],['chuvaDia','chuva'],['v','vento'],['rad','radiação'],['pres','pressão']];

// s: 0 em dia · 1 atenção · 2 problema · 9 só informação
export function estadoSistema({config={},estacoes=[],rede={},fila={erros:[],conflitos:[]},agora=Date.now()}){
 const c=k=>config[k]||null,ms=x=>{const n=typeof x==='number'?x*1000:Date.parse(x||'');return Number.isFinite(n)&&n>0?n:null};
 const idade=(n,t,lim,falta)=>{if(!t)return{n,v:falta||'Sem registo',s:lim?1:9};const i=agora-t;return{n,v:lapso(i),d:hora(t),s:i<lim[0]*H?0:i<lim[1]*H?1:2}};
 const ag=c('agora'),sy=c('sync'),es=c('estado'),vg=c('vigia'),cp=c('copia'),hoje=lisboa(agora);

 const est=estacoes.filter(e=>e.ecowitt||e.wu||ag?.[e.id]).map(e=>{
  // cada sensor conta pela sua própria hora: ter um valor guardado não quer dizer que esteja a medir
  const a=ag?.[e.id],n=e.nome||e.id,f=a?.folha,L=a?SENS.map(([k,nome])=>({nome,t:a[k]==null?0:horaLida(a,k)*1000})):[];
  if(a&&(f?.canais?.length||e.canalFolha))L.push({nome:'humectação foliar',t:f?.valor==null?0:(f.ts??a.ts)*1000});
  const t=Math.max(0,...L.map(x=>x.t));
  if(!t)return{n,v:'Não está a responder',s:2,d:a?'Os dados em falta vêm da estação vizinha ou de uma estimativa.':'Sem leitura do tempo atual.'};
  const l=idade(n,t,[2,3]),mede=x=>x.t&&agora-x.t<=PARADO,tem=L.filter(mede),falta=new Map();
  for(const x of L)if(!mede(x)){const q=x.t?' desde '+hora(x.t):'';falta.set(q,[...falta.get(q)||[],x.nome])}
  return{...l,v:'Última leitura '+l.v,s:Math.max(l.s,falta.size?1:0),d:(falta.size?'Sem leitura de '+[...falta].map(([q,ns])=>ns.join(', ')+q).join('; ')+'. ':'')+(tem.length?'A medir: '+tem.map(x=>x.nome).join(', ')+'.':'Nenhum sensor a medir.')}});

 const ult=sy?Math.max(0,...Object.values(sy).map(x=>ms(x?.last)||0)):0,erros=[...new Set(Object.values(sy||{}).map(x=>x?.erro).filter(Boolean))];
 const faltam=Math.max(0,...Object.values(sy||{}).map(x=>+x?.emFalta||0));
 const sinc=[idade('Tempo atual',ms(ag?.lido),[2,3]),idade('Histórico das estações',ult,[3,6]),idade('Previsão',ms(c('previsao')?.atualizado),[3,6])];
 if(ag?.erros?.length){sinc[0].s=Math.max(1,sinc[0].s);sinc[0].d+=' · última tentativa com falhas: '+ag.erros.map(e=>{const i=e.indexOf(':');const k=e.slice(0,i).split(' ')[0];return(estacoes.find(x=>x.id===k)?.nome||k)+e.slice(i)}).join('; ')}
 if(erros.length){sinc[1].s=Math.max(1,sinc[1].s);sinc[1].d=(sinc[1].d||'')+' · '+erros.join('; ')}
 if(faltam)sinc[1].d=(sinc[1].d||'')+` · ${faltam} dias antigos por descarregar`;
 const ps=(es?.passagens||[]).map(m=>m*MIN).filter(t=>agora-t<24*H&&t<=agora+5*MIN).sort((a,b)=>a-b);
 if(ps.length){const gap=Math.max(...ps.map((t,i)=>(ps[i+1]||agora)-t));sinc.push({n:'Passagens nas últimas 24 h',v:String(ps.length),s:9,d:`Maior intervalo: ${Math.round(gap/MIN)} min. O GitHub atrasa ou salta parte das execuções marcadas.`})}
 sinc.push(ag?.origem==='worker'?{n:'Quem lê o tempo atual',v:'Cloudflare',s:9,d:'O GitHub fica de reserva.'}:{n:'Quem lê o tempo atual',v:'GitHub',s:9,d:'O Worker da Cloudflare ainda não envia dados à app.'});

 const md=hoje.slice(5),epoca=md>='03-01'&&md<='08-31',al=[],probs=Object.values(vg?.prob||{});
 al.push(epoca?{...idade('Alertas de tratamento',ult,[3,6]),v:`${c('alertas')?.lista?.length||0} ativos`}:{n:'Alertas de tratamento',v:'Fora de época',s:9,d:'Calculados de 1 de março a 31 de agosto.'});
 al.push({...idade('Vigilância das falhas',ms(vg?.visto),[3,6])});
 for(const p of probs)al.push({n:'Problema em aberto',v:p.txt||p.nome||'?',s:p.n>=2?2:1,d:p.desde?'Desde '+hora(Date.parse(p.desde)):''});

 // notificações: só quando há aparelhos com elas ligadas (js/avisos.js)
 const pu=c('push'),apar=Object.keys(config).filter(k=>k.startsWith('push_'));
 if(apar.length){const D=apar.map(k=>pu?.disp?.[k]),mau=D.filter(d=>d?.ok===false).length,u=Math.max(0,...D.map(d=>d?.ok?ms(d.em)||0:0));
  al.push({n:'Notificações',v:apar.length+(apar.length>1?' aparelhos':' aparelho'),s:mau?2:0,d:mau?`${mau===1?'Um aparelho recusou':mau+' aparelhos recusaram'} o último envio: veja em Definições, nesse aparelho.`:u?'Último envio aceite a '+hora(u)+'.':'Ainda sem nenhum envio.'})}

 const fc=ms(cp?.feita),cop=fc?[{...idade('Última cópia completa',fc,[30,50])},{n:'Recuperação testada',v:cp.ensaiada?hora(Date.parse(cp.ensaiada)):'Não',s:cp.ensaiada?0:1,d:`${fn(cp.documentos,0)} documentos repostos numa base vazia e comparados um a um.`},{n:'Ficheiro cifrado',v:tam(cp.bytes||0),s:9,d:cp.ate?`Guardado até ${cp.ate.split('-').reverse().join('/')}.`:''}]
  :[{n:'Cópias automáticas',v:'Ainda não há nenhuma',s:1,d:'Até lá, use «Exportar cópia de segurança» em Definições.'}];

 const ap=[{n:'Ligação',v:rede.offline?'Sem rede':'Ligado',s:rede.offline?1:0,d:rede.offline?'A mostrar os dados guardados no aparelho.':''},{n:'Registos por sincronizar',v:String((rede.n||0)-(rede.erros||0)),s:rede.n>(rede.erros||0)?1:0,d:rede.n>(rede.erros||0)?(rede.offline?'Guardados no aparelho. Seguem quando houver rede.':rede.aEnviar?'A sincronizar agora.':'Guardados no aparelho, à espera de vez.')+' Ainda não estão na base nem nas cópias de segurança.':'Está tudo sincronizado.'},
  ...(rede.erros?[{n:'Erro de sincronização',v:rede.erros+(rede.erros>1?' registos não aceites':' registo não aceite'),s:2,d:'Estão só neste aparelho. Veja em baixo.'}]:[]),...(fila.conflitos.length?[{n:'Mudados em dois aparelhos',v:String(fila.conflitos.length),s:1,d:'Falta escolher o valor certo. Veja em baixo.'}]:[])];

 // consumos: {t, usado, lim, un, como, d}; como = contado | estimado | indisponível
 const L=[],doDia=es?.dia===hoje?es:null,doMes=es?.mes===hoje.slice(0,7)?es:null;
 if(doMes){const dias=Math.max(.5,(agora-ms(doMes.desde))/864e5),[y,m]=hoje.split('-').map(Number),nd=new Date(y,m,0).getDate();
  const proj=dias>=1?doMes.rede+doMes.rede/dias*Math.max(0,nd-+hoje.slice(8)):null;
  L.push({t:'Supabase · tráfego do mês',usado:doMes.rede,lim:5e9,un:tam,como:'estimado',proj,d:`Contado desde ${hora(ms(doMes.desde))}, só nas sincronizações: o uso da app nos telemóveis não entra.`})}
 else L.push({t:'Supabase · tráfego do mês',lim:5e9,un:tam,como:'indisponível',d:'Aparece depois da próxima sincronização.'});
 L.push(cp?.conteudo?{t:'Supabase · espaço',usado:cp.conteudo,lim:5e8,un:tam,como:'estimado',d:'Tamanho dos documentos na última cópia; a base ocupa um pouco mais, com os índices.'}:{t:'Supabase · espaço',lim:5e8,un:tam,como:'indisponível',d:'Aparece depois da primeira cópia automática.'});
 const nd=x=>fn(x,0);
 L.push(doDia?{t:'Weather Underground · pedidos de hoje',usado:doDia.wu,lim:1500,un:nd,como:'contado',d:'Dias antigos em falta.'}:{t:'Weather Underground · pedidos de hoje',lim:1500,un:nd,como:'indisponível',d:'Aparece depois da próxima sincronização.'});
 if(doDia)L.push({t:'Open-Meteo · pedidos de hoje',usado:doDia.completas*5,lim:1e4,un:nd,como:'estimado',d:'Cerca de 5 por sincronização. O plano gratuito é só para uso não comercial: autorização por confirmar.'},
  {t:'Ecowitt · pedidos de hoje',usado:doDia.ec,un:nd,como:'contado',d:'Só os do histórico. Limite da Ecowitt por confirmar.'});
 L.push({t:'GitHub · minutos das tarefas',como:'sem limite',d:'Enquanto o repositório for público. A cópia diária corre num repositório privado, com franquia própria.'},
  {t:'Cloudflare · site e Worker',como:'indisponível',d:'Consumo ainda não ligado. O Worker faz 96 passagens por dia; o limite gratuito é de 100 000 pedidos.'});
 for(const x of L)if(x.usado!=null&&x.lim){x.p=x.usado/x.lim;x.s=Math.max(x.p,(x.proj||0)/x.lim)>=.9?2:Math.max(x.p,(x.proj||0)/x.lim)>=.7?1:0}else x.s=9;

 const secs=[{t:'Estações e sensores',l:est.length?est:[{n:'Estações',v:'Nenhuma com ligação automática',s:9}]},{t:'Sincronizações',l:sinc},{t:'Alertas e falhas',l:al},{t:'Cópias de segurança',l:cop},{t:'Este aparelho',l:ap}];
 const ver=[...secs.flatMap(x=>x.l),...L.map(x=>({...x,n:x.t}))].filter(x=>x.s===1||x.s===2);
 return{secs,limites:L,ver,pior:ver.some(x=>x.s===2)?2:ver.length?1:0};
}

const NOME=['Em dia','Atenção','Problema'];
const tag=s=>s===9?'':`<span class="tag t${s}">${NOME[s]}</span>`;
export function vEstado(D){
 const E=estadoSistema(D);
 return `<div class="top"><div><h1>Estado do sistema</h1><p>Estações, sincronizações, cópias e limites gratuitos.</p></div></div>
 <div class="card esR"><span class="tag t${E.pior}">${NOME[E.pior]}</span><div><b>${E.pior?E.ver.length+(E.ver.length>1?' pontos a ver':' ponto a ver'):'Tudo a funcionar'}</b>${E.pior?`<p class="note">${E.ver.slice(0,4).map(x=>esc(x.n)).join(' · ')}${E.ver.length>4?' · …':''}</p>`:''}</div></div>
 <div class="esG">${E.secs.map(x=>`<section class="card"><h2>${x.t}</h2><ul class="esL">${x.l.map(i=>`<li><div class="esC"><span>${esc(i.n)}</span>${tag(i.s)}</div><b>${esc(i.v)}</b>${i.d?`<p class="note">${esc(i.d)}</p>`:''}</li>`).join('')}</ul></section>`).join('')}
 <section class="card esW"><h2>Consumos e limites gratuitos</h2><ul class="esL">${E.limites.map(x=>`<li><div class="esC"><span>${esc(x.t)}</span><span class="note">${x.como}</span></div>${x.usado!=null?`<b>${x.un(x.usado)}${x.lim?` <small>de ${x.un(x.lim)}</small>`:''}</b>${x.lim?`<div class="bar esB${x.s}" role="img" aria-label="${fn(x.p*100,x.p<.1?1:0)} % do limite"><i style="width:${Math.min(100,Math.max(1,x.p*100)).toFixed(1)}%"></i></div>`:''}`:x.lim?`<b><small>limite de ${x.un(x.lim)}</small></b>`:''}<p class="note">${x.proj?`A este ritmo, cerca de ${x.un(x.proj)} até ao fim do mês. `:''}${esc(x.d)}</p></li>`).join('')}</ul></section></div>`;
}
