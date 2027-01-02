import {caderno,hoje,ligarCaderno,recentes,pomares,selecionarPomar} from './caderno.js';
import {openFrase} from './frase.js';
import * as memoria from './memoria.js';
import {vEstado} from './estado.js';
import {conflitos,vSinc} from './sinc.js';
import {afterAvisos,desligar,rever,vAvisos} from './avisos.js';
import {$,COLS,MOD,MODS,esc,today,detSet} from './util.js';
import {sessao,entrar,sair,abrirBD} from './bd.js';
import {DB,DES,S,all,cfg,del,expandMeteo,flt,loadLocal,mode,put,putMany,saveLocal,setDB,setMode} from './dados.js';
import {FEN,P,rcBind,vModelos} from './modelos.js';
import {treatAlerts} from './alertas.js';
import {barraAtiva,openAtiva} from './ativa.js';
import {curMod,ondeTxt,openForm,openQuick,rowsOf,vMod} from './registos.js';
import {limparFotos} from './fotos.js';
import {vStock,afterStock} from './stock.js';
import {vRevisao} from './revisao.js';
import {alertas,alertasTxt} from './conformidade.js';
import {vOrc,afterOrc} from './orcamentos.js';
import {afterCat,afterFert,afterTrat,loadCat,openConfirmar,openTrat,precisaCat,vCat,vFert,vTrat} from './tratamentos.js';
import {afterMapa,openPU,vMapa} from './parcelas.js';
import {sensorFolha,CH,chuvaNav,CHILL,CP,demoData,diaNav,ligarSensor,metEst,openDay,openImport,setFrEst,setFrMod,setMetDays,setMetDia,setMetEst,vComp,vFrio,vMeteo} from './meteo.js';
import {AG,PN,animIn,heroBind,pdayBind,vPainel,vPrev} from './painel.js';
import {drawChuva,drawComp,drawDia,drawFrio,drawFrioAll,drawMeteo,drawMod,drawModelos,drawPainel,drawPrev} from './graficos.js';
// tabelas no telemóvel: cada célula guarda o título da sua coluna
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})
/* ================= interface ================= */
const LOGO=`<svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><defs><linearGradient id="lgP" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="#e4e77a"/><stop offset=".55" stop-color="#c3cc3c"/><stop offset="1" stop-color="#8f9d22"/></linearGradient><linearGradient id="lgL" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#4f8a3a"/><stop offset="1" stop-color="#8cc157"/></linearGradient></defs>
<circle cx="24" cy="24" r="23" fill="#2c6141"/><circle cx="24" cy="24" r="23" fill="none" stroke="rgba(255,255,255,.12)"/>
<ellipse cx="25" cy="41.5" rx="8" ry="1.6" fill="rgba(0,0,0,.22)"/>
<path d="M24 13c-3.4 0-4.3 3.3-4.3 6 0 2.9-4.6 4.9-5.6 9.7C12.9 35 17.6 40.6 24 40.6s11.1-5.6 9.9-11.9c-1-4.8-5.6-6.8-5.6-9.7 0-2.7-.9-6-4.3-6z" fill="url(#lgP)"/>
<path d="M28.3 19c0 2.9 4.6 4.9 5.6 9.7 1.2 6.3-3.5 11.9-9.9 11.9 4.2-1.4 7-5.6 6.2-10.9-.6-4-3.2-6.6-3.2-9.8 0-2.2-.4-4.6-2-5.8 2.4.6 3.3 3 3.3 4.9z" fill="rgba(90,100,20,.35)"/>
<ellipse cx="19.4" cy="30" rx="1.9" ry="4.6" fill="#fff" opacity=".38" transform="rotate(12 19.4 30)"/>
<g fill="#9a7a2e" opacity=".55"><circle cx="27" cy="33" r=".7"/><circle cx="29.5" cy="29" r=".55"/><circle cx="25" cy="36.5" r=".6"/><circle cx="22.4" cy="24" r=".5"/><circle cx="30" cy="34.5" r=".5"/></g>
<path d="M24 13.2c-.1-2.6.6-4.8 2.4-6.4" stroke="#6b4a26" stroke-width="1.6" fill="none" stroke-linecap="round"/>
<path d="M25.6 9.4c2.2-3.6 6.6-4.5 9.6-3-1.9 3.8-6 5.1-9.6 3z" fill="url(#lgL)"/><path d="M25.6 9.4c3-1.1 5.8-2 9.6-3" stroke="#3d6e2c" stroke-width=".6" fill="none"/></svg>`;
const ROUTES_X=[['catalogo','Catálogo DGAV','Caderno de campo','M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4zM8 9h8M8 13h6']];
const ROUTES=[['painel','Painel','Exploração','M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z'],['mapa','Mapa','Exploração','M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14'],['meteo','Meteorologia','Monitorização','M7 18a4 4 0 0 1 0-8 5 5 0 0 1 9.6-1.5A3.5 3.5 0 1 1 17 18z'],['modelos','Modelos de risco','Monitorização','M3 20h18M6 16l4-5 3 3 5-7'],['previsao','Previsão','Monitorização','M12 3v2M5.6 5.6l1.4 1.4M3 12h2M17 12a5 5 0 1 0-9.9 1M8 19h9a3 3 0 0 0 0-6 4.5 4.5 0 0 0-8.7 1.5A2.3 2.3 0 0 0 8 19z'],['comparar','Comparar anos','Monitorização','M4 20V10M10 20V4M16 20v-8M22 20H2'],['frio','Horas de frio','Monitorização','M12 2v20M4.9 7l14.2 10M4.9 17L19.1 7M9 4l3 2 3-2M9 20l3-2 3 2']];
let ALN=0;const TABS=['painel','parcelas','caderno'],TABN={painel:'Hoje',parcelas:'Pomares',caderno:'Caderno'};
const ICD='M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 12h2M18 12h2M12 4v2M12 18v2';
// Menu lateral: poucos temas; cada tema abre a primeira página e mostra as restantes como separadores no topo
// Cada separador é [rota,nome] ou [rota,nome,[[rota,tipo],…]]: ecrãs parecidos ficam num só separador, com um filtro por tipo.
// As rotas antigas mantêm-se todas, para as ligações e os favoritos continuarem a abrir.
const HUBS=[
 ['painel','Hoje',[['painel','Painel']]],
 ['pomar','Pomares',[['parcelas','Pomares',[['parcelas'],['mapa']]]]],
 ['tempo','Meteorologia',[['meteo','Meteorologia'],['previsao','Previsão'],['frio','Histórico do tempo',[['frio','Horas de frio'],['comparar','Comparar anos']]]]],
 ['riscos','Riscos',[['modelos','Modelos de risco']]],
 ['tratar','Tratamentos',[['tratamentos','Tratamentos'],['produtos','Produtos',[['produtos','Fitofármacos'],['insumos','Adubos e adjuvantes'],['catalogo','Catálogo DGAV']]]]],
 ['armazem','Stock',[['stock','Stock'],['orcamentos','Orçamentos'],['despesas','Custos',[['despesas','Despesas'],['maquinas','Máquinas']]]]],
 ['caderno','Caderno de campo',[['caderno','Cronologia'],['trabalhos','Trabalhos e observações',[['trabalhos','Trabalhos'],['registos','Observações'],['ocorrencias','Ocorrências']]],['regas','Rega e adubação',[['regas','Regas'],['fertirrega','Fertirrega'],['adubacoes','Adubações']]]]],
 ['colheita','Colheita',[['producoes','Produções'],['calibres','Calibres']]],
 ['definicoes','Definições',[['definicoes','Definições'],['estado','Estado do sistema'],['estacoes','Estações'],['equipamentos','Equipamentos']]]
];
// ícones do menu (traço + preenchimento suave .f), um por tema
const NIC={
 painel:'<path class="f" d="M3.5 15.5a8.5 8.5 0 0 1 17 0z"/><path d="M3.5 15.5a8.5 8.5 0 0 1 17 0"/><path d="M12 15.5l4.2-4.2"/><circle cx="12" cy="15.5" r="1.3"/><path d="M3.5 19.5h17M7 12l-1-1M12 9.5V8M17 12l1-1"/>',
 pomar:'<circle class="f" cx="8.5" cy="9" r="5"/><path d="M8.5 14v6.5M8.5 16.5l-2-1.5M8.5 15l2-1.6"/><circle class="f" cx="17" cy="11.5" r="3.5"/><path d="M17 15v5.5M2.5 20.5h19"/>',
 tempo:'<circle class="f" cx="9" cy="8.5" r="3.2"/><path d="M9 2.6v1.2M3.1 8.5h1.2M4.8 4.3l.9.9M13.2 4.3l-.9.9"/><path class="f" d="M8.5 20.5h9a3.6 3.6 0 0 0 .3-7.2 5.2 5.2 0 0 0-9.9 1.4 2.9 2.9 0 0 0 .6 5.8z"/>',
 riscos:'<path class="f" d="M4.5 19.5C4.5 10.5 10 4.8 20 3.8c0 9.6-5.5 15.7-15.5 15.7z"/><path d="M4.5 19.5l7.5-7.5"/><circle cx="14.6" cy="8.6" r="1" fill="currentColor" stroke="none"/><circle cx="10.6" cy="14.6" r="1" fill="currentColor" stroke="none"/><circle cx="16.4" cy="12.6" r=".8" fill="currentColor" stroke="none"/>',
 tratar:'<path class="f" d="M6 11h6.5v9a1.5 1.5 0 0 1-1.5 1.5H7.5A1.5 1.5 0 0 1 6 20z"/><path d="M7.5 11V7.8h3.5V11M7.5 7.8L6.6 4.5h6.4v3.3h-2M9 15h1.5"/><path d="M16 5.2h.01M18.8 3.8h.01M18.8 7.2h.01M21.4 5.6h.01M16.2 9h.01M21 9.6h.01" stroke-width="2.4"/>',
 armazem:'<path class="f" d="M3.5 8.2L12 3.5l8.5 4.7v11.3h-17z"/><path d="M3.5 8.2L12 3.5l8.5 4.7v11.3h-17zM7 19.5v-7h10v7M7 15.5h10"/>',
 caderno:'<path class="f" d="M4.5 3h9.5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4.5z"/><path d="M4.5 3h9.5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4.5zM7.8 3v18M10.5 8h3M10.5 11.5h3"/><path d="M19.3 6.2l1.6 1.6-6.2 6.2-2.2.6.6-2.2z"/>',
 colheita:'<path class="f" d="M12 7.2c-2 0-3.1 1.5-3.1 3.3 0 1.5-2.6 2.6-2.6 5.6a5.7 5.7 0 0 0 11.4 0c0-3-2.6-4.1-2.6-5.6 0-1.8-1.1-3.3-3.1-3.3z"/><path d="M12 7.2V4.4"/><path class="f" d="M12 5.2c1-1.9 3.1-2.6 4.8-2.2-.4 1.8-2.6 2.8-4.8 2.2z"/><path d="M10 12.5c-.8.6-1.4 1.6-1.5 2.8"/>',
 definicoes:'<path class="f" d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'};
const NTAB={caderno:'caderno',parcelas:'pomar',trabalhos:'caderno',painel:'painel',previsao:'tempo',modelos:'riscos',tratamentos:'tratar'};
const semDet=r=>r==='frio-detalhe'?'frio':r,rotasDe=x=>x[2]||[x];
const hubDe=r=>HUBS.find(h=>h[2].some(x=>rotasDe(x).some(y=>y[0]===semDet(r))))||HUBS[0];
function icone(id){return (ROUTES.find(x=>x[0]===id)||ROUTES_X.find(x=>x[0]===id))?.[3]||MODS.find(m=>m.id===id)?.ic||(id==='definicoes'?ICD:'')}
function subNav(r){
 const h=hubDe(r),c=semDet(r),sep=h[2].find(x=>rotasDe(x).some(y=>y[0]===c));
 const lig=(L,cls,nome,at)=>`<div class="${cls}" role="tablist" aria-label="${nome}">${L.map(([id,t])=>`<a role="tab" href="#${id}" class="${id===at?'on':''}" aria-selected="${id===at}">${t}</a>`).join('')}</div>`;
 return (h[2].length>1?lig(h[2],'subnav',h[1],sep?.[0]):'')+(sep?.[2]?.[0][1]?lig(sep[2],'tipos '+sep[0],sep[1],c):'');
}
function navHtml(cur){
 const hub=hubDe(cur);
 let h=`<div class="full" id="navfull"><a href="#painel" class="brand" style="padding:4px 6px 18px;min-height:0"><img src="img/logo.png" alt="AppRocha" width="157"></a>`;
 for(const [k,t,subs] of HUBS){const id=subs[0][0];h+=`<a href="#${id}" class="${k===hub[0]?'on':''}"${k===hub[0]?' aria-current="page"':''}><svg viewBox="0 0 24 24">${NIC[k]}</svg>${t}${k==='tratar'&&ALN?`<span class="nbadge" title="Alertas de tratamento">${ALN}</span>`:''}</a>`}
 h+=`<div class="status">Dados: ${esc(mode)}</div></div>`;
 h+=`<div class="tabs">${TABS.map(id=>`${id==="caderno"?'<button id="regCentro" type="button"><strong>+</strong>Registar</button>':""}<a href="#${id}" class="${NTAB[id]===hub[0]?'on':''}" ${NTAB[id]===hub[0]?'aria-current="page"':''}><svg viewBox="0 0 24 24">${NIC[NTAB[id]]}</svg>${TABN[id]}${id==='tratamentos'&&ALN?`<span class="tbadge">${ALN}</span>`:''}</a>`).join('')}<button type="button" id="navmore" aria-expanded="false" aria-controls="navfull" class="${TABS.some(id=>NTAB[id]===hub[0])?'':'on'}"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>Mais${ALN?`<span class="tbadge">${ALN}</span>`:""}</button></div>`;
 return h;
}
let charts=[];
function killCharts(){charts.forEach(c=>c.destroy());charts=[]}
const css=v=>{const e=document.createElement('span');e.style.color=`var(${v})`;document.body.appendChild(e);const c=getComputedStyle(e).color;e.remove();return c||'#888'};
// transições: menu desliza até ao tema novo; páginas do mesmo tema entram de lado, temas novos sobem
let ULT_R=null;const MOV=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
function direcao(de,para){if(!de)return 'up';const h=hubDe(para),L=h[2].flatMap(rotasDe),f=semDet;if(hubDe(de)!==h)return 'up';const i=L.findIndex(x=>x[0]===f(de)),j=L.findIndex(x=>x[0]===f(para));return i<0||j<0||i===j?'up':j>i?'r':'l'}
function deslizaMenu(antes){const a=$('#navfull a.on');if(!a||!antes||!MOV()||!a.animate)return;const d=antes.top-a.getBoundingClientRect().top;if(Math.abs(d)<2||antes.width<10)return;
 a.animate([{transform:`translateY(${d}px)`,boxShadow:'0 0 0 rgba(0,0,0,0)'},{transform:'translateY(0)'}],{duration:420,easing:'cubic-bezier(.3,1.35,.5,1)'})}
addEventListener('click',e=>{const b=e.target.closest?.('[data-abre]');if(!b)return;const a=b.closest('tr').classList.toggle('ab');b.setAttribute('aria-expanded',a);b.setAttribute('aria-label',a?'Ver menos':'Ver todos os campos')});
function route(){const r=(location.hash||'#painel').slice(1);return ['caderno',...ROUTES.map(x=>x[0]),...MODS.map(m=>m.id),'definicoes','estado','frio-detalhe','catalogo','stock','orcamentos'].includes(r)?(r==='entradas'?'stock':r):'painel'}
// Os desenhos automáticos (dados que chegam, gravações que acabam) esperam enquanto se usa uma lista ou um campo,
// ou com o dedo no ecrã: refazer a página nesse instante trocava o elemento e a escolha perdia-se.
const USO={campo:null,dedo:false,tc:0,td:0,espera:0};
const emUso=()=>USO.dedo||!!USO.campo?.isConnected;
const livre=()=>{clearTimeout(USO.tc);USO.campo=null;if(USO.espera)renderCalmo()};
const levantou=()=>{USO.dedo=false;if(USO.espera)renderCalmo()};
function renderCalmo(){clearTimeout(USO.espera);USO.espera=0;if(emUso())USO.espera=setTimeout(renderCalmo,250);else render()}
const campoDe=e=>e.target.closest?.('#main :is(select,textarea,input:not([type=checkbox],[type=radio],[type=button],[type=submit]))');
for(const ev of ['focusin','input','pointerdown'])document.addEventListener(ev,e=>{const c=campoDe(e);if(c){USO.campo=c;clearTimeout(USO.tc);USO.tc=setTimeout(livre,20000)}},true);   // esquecido em foco: 20 s e segue
document.addEventListener('pointerdown',()=>{USO.dedo=true;clearTimeout(USO.td);USO.td=setTimeout(levantou,1500)},true);
for(const ev of ['pointerup','pointercancel'])document.addEventListener(ev,()=>{clearTimeout(USO.td);USO.td=setTimeout(levantou,40)},true);
for(const ev of ['change','focusout','submit'])document.addEventListener(ev,()=>setTimeout(livre,0),true);
// Com o ecrã aberto e tudo parado não chega nenhum dado que o mande desenhar: o relógio também conta (90 min, «há 2 h», …).
const htmlEstado=()=>vEstado({config:Object.fromEntries(S.config),estacoes:all('estacoes'),rede:REDE,fila:{erros:DB?.recusados?.()||[],conflitos:conflitos()}});
const sinalFolha=h=>/class="tag t\d">[^<]*/.exec(h||'')?.[0];
function passarTempo(){
 if(LOGIN||document.hidden||document.querySelector('dialog[open]'))return;
 const r=route(),m=$('#main');if(m.dataset.vista!==r)return;
 if(r==='estado'){const n=document.createElement('div');n.innerHTML=htmlEstado();n.querySelector('.esR')?.insertAdjacentHTML('afterend','<div class="esS">'+vSinc()+'</div>');for(const s of ['.esR','.esS','.esG']){const a=m.querySelector(s),b=n.querySelector(s);if(a&&b&&a.innerHTML!==b.innerHTML)a.innerHTML=b.innerHTML}}
 else if(r==='meteo'){const c=$('#sensorFolha'),e=c&&S.estacoes.get(metEst);if(e&&sinalFolha(c.innerHTML)!==sinalFolha(sensorFolha(e)))renderCalmo()}
}
setInterval(passarTempo,30000);document.addEventListener('visibilitychange',passarTempo);
function render(){
 if(document.querySelector('dialog[open]'))return; // não refazer com formulário aberto
 DES.falta=false;
 document.body.classList.toggle('login',LOGIN);
 if(LOGIN){delete $('#main').dataset.vista;$('#main').onclick=null;$('#nav').classList.remove('open');$('#nav').innerHTML='';killCharts();$('#main').innerHTML=vLogin();ligarLogin();return}
 const r=route();try{ALN=treatAlerts().length}catch(e){ALN=0}$('#nav').classList.remove('open');const pill=$('#navfull a.on')?.getBoundingClientRect();$('#nav').innerHTML=navHtml(r==='frio-detalhe'?'frio':r);deslizaMenu(pill);killCharts();
 if(!$('#fab')){document.body.insertAdjacentHTML('beforeend','<button type="button" id="fab" aria-label="Registar atividade"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>Registar</span></button>');$('#fab').onclick=()=>openQuick(NIC)}
 $('#regCentro').onclick=()=>openQuick(NIC);
 const m=$('#main');
 if(r==='painel'){
  m.innerHTML=vPainel();
  $('#phero')?.insertAdjacentHTML('afterend',`<section class="arQuick" aria-label="Registo rápido">
   <button id="arFrase"><svg viewBox="0 0 24 24"><path d="M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/></svg>Ditar ou escrever</button>
   <button id="arTrat"><svg viewBox="0 0 24 24">${NIC.tratar}</svg>Tratamento</button>
   <button id="arPerg"><svg viewBox="0 0 24 24"><path d="M4 5h16v11H11l-4 4v-4H4zM9.8 9a2.2 2.2 0 1 1 3 2c-.6.3-.8.6-.8 1.1M12 13.9v.1"/></svg>Perguntar</button>
   <button id="arLer"><svg viewBox="0 0 24 24"><path d="M3 6h4l2-3h6l2 3h4v14H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg>Ler rótulo</button>
  </section>${barraAtiva()}`);
  if($('#arTrat')){
   $('#arTrat').onclick=()=>openTrat();
   $('#arPerg').onclick=()=>import('./perguntar.js').then(m=>m.openPerguntar());
   $('#arFrase').onclick=()=>openFrase();
   document.getElementById("arLer").onclick=()=>import("./rotulo.js").then(m=>m.openRotulo());
  }
 }
 else if(r==='caderno')m.innerHTML=caderno();
 else if(r==='meteo')m.innerHTML=vMeteo();
 else if(r==='modelos')m.innerHTML=vModelos();
 else if(r==='frio'||r==='frio-detalhe')m.innerHTML=vFrio();
 else if(r==='comparar')m.innerHTML=vComp();
 else if(r==='previsao')m.innerHTML=vPrev();
 else if(r==='definicoes')m.innerHTML=vDef();
 else if(r==='estado'){m.innerHTML=htmlEstado();m.querySelector('.esR')?.insertAdjacentHTML('afterend','<div class="esS">'+vSinc()+'</div>')}
 else if(r==='tratamentos')m.innerHTML=vTrat();
 else if(r==='fertirrega')m.innerHTML=vFert();
 else if(r==='catalogo')m.innerHTML=vCat(vRevisao);
 else if(r==='stock')m.innerHTML=vStock();
 else if(r==='orcamentos')m.innerHTML=vOrc();
 else if(r==='mapa')m.innerHTML=vMapa();
 else m.innerHTML=vMod(MOD[r]);
 m.dataset.vista=r;
 m.insertAdjacentHTML('afterbegin',`<header class="diBar"><a href="#painel"><img src="img/logo.png" alt="AppRocha"></a><span>${hubDe(r)[1]}</span>
 <button class="btn p" id="diNovo">＋ Registar</button></header>${subNav(r)}`);
 for(const tab of m.querySelectorAll('.subnav .on,.tipos .on'))tab.parentElement.scrollLeft=Math.max(0,tab.offsetLeft-tab.parentElement.offsetLeft-16);
 $('#diNovo').onclick=()=>openQuick(NIC);
 for(const b of m.querySelectorAll('[data-voz]'))b.onclick=()=>openFrase();
 if(r==='painel'){
  const h=$('#phero'),hora=new Date().getHours();
  const titulo=hora<12?'Bom dia':hora<19?'Boa tarde':'Boa noite';
  const data=h?.querySelector('.ep-top p');
  if(h&&data){
   const marca=h.querySelector('h1'),nome=marca.querySelector('img')?'':marca.textContent;
   h.insertAdjacentHTML('beforebegin',`<div class="diDiaHoje"><h1>${titulo}${nome?', '+esc(nome):''}</h1><p>${esc(data.textContent)}</p></div>`);
   marca.remove();data.remove();
  }
  $('#pRec').innerHTML=recentes();$('#pHoje').innerHTML=hoje();
 }
 if(r==='parcelas'){
  m.querySelector('#pomaresAqui')?.insertAdjacentHTML('afterend',pomares());
  for(const a of m.querySelectorAll('[data-historia]'))a.onclick=()=>selecionarPomar(a.dataset.historia);
 }
 if(r==='stock'){
  m.querySelector('.top').insertAdjacentHTML('beforeend','<div class="row"><a class="btn" href="#produtos">Fitofármacos</a><a class="btn" href="#insumos">Adubos</a><button class="btn p" id="diRot">Ler rótulo de adubo</button></div>');
  $('#diRot').onclick=()=>import('./rotulo.js').then(mod=>mod.openRotulo());
 }
 ligarCaderno(m,openForm);
 const nova=r!==ULT_R;window.__novaPag=nova;if(nova){m.dataset.dir=direcao(ULT_R,r);ULT_R=r}
 after(r);animIn(r);window.__novaPag=false;
}
const pname=id=>S.parcelas.get(id)?.nome||(id?'(parcela removida)':'');
const ename=id=>S.estacoes.get(id)?.nome||'';
function emptyBox(t,s,btn){return `<div class="card empty"><h3>${t}</h3><p>${s}</p>${btn||''}</div>`}
window.treatAlerts=treatAlerts;treatAlerts.P=P;treatAlerts.render=()=>render();

/* ---------- Definições ---------- */
function vDef(){
 const c=cfg(),ests=all('estacoes');
 const counts=COLS.filter(x=>x!=='config').map(x=>[x,S[x].size]);
 const y0=+new Date().toISOString().slice(0,4);
 return `<div class="top"><div><h1>Definições</h1><p>Exploração, modelos e dados</p></div></div>
 <form id="cfgF" class="card"><h2>Exploração e campanha</h2>
 <div class="fg">
  <label for="c_nome">Nome da exploração<input id="c_nome" name="nome" value="${esc(c.nome||'')}"></label>
  <label for="c_est">Estação ativa nos modelos<select id="c_est" name="estacao">${ests.map(e=>`<option value="${esc(e.id)}" ${e.id===(c.estacao||ests[0]?.id)?'selected':''}>${esc(e.nome)}</option>`).join('')||'<option value="">— sem estações —</option>'}</select></label>
  <label for="c_fru">Início dos frutos / vingamento (dia-mês)<input id="c_fru" name="frutoIni" placeholder="15-04" value="${esc(c.frutoIni||'15-04')}"></label>
  ${FEN.map(([k,t,d])=>`<label for="c_f_${k}">${t} (dia-mês)<input id="c_f_${k}" name="fen_${k}" placeholder="${d}" value="${esc(c['fen_'+k]||d)}"></label>`).join('')}
  </div><h2 style="margin-top:18px">Fenologia observada</h2>
  <p class="note">As datas de cima são médias da região. Quando puser aqui as datas <b>deste pomar</b>, os modelos passam a usá-las nesse ano — e a duração da floração é o que mais pesa no fogo bacteriano.</p>
  ${[y0,y0-1,y0-2].map(y=>`<details class="anoF" ${y===y0?'open':''}><summary>${y}<span>${FEN.filter(([k])=>c['fen_'+k+'_'+y]).length} de ${FEN.length} datas</span></summary><div class="fg">${FEN.map(([k,t])=>`<label for="c_fo_${k}_${y}">${t} ${y}<input id="c_fo_${k}_${y}" type="date" name="fen_${k}_${y}" value="${esc(c['fen_'+k+'_'+y]||'')}"></label>`).join('')}</div></details>`).join('')}
  <h2 style="margin-top:18px">Outros modelos</h2>
  <div class="fg">
  <label for="c_bio">Bichado: dia em que começaram as capturas seguidas na armadilha<input id="c_bio" type="date" name="biofix" value="${esc(c.biofix||'')}"></label>
  <label for="c_fri">Início da contagem de frio (dia-mês)<input id="c_fri" name="frioIni" placeholder="15-10" value="${esc(c.frioIni||'15-10')}"></label>
  ${CHILL.map(m=>`<label for="c_n_${m.k}">Necessidade · ${m.t} (${m.u})<input id="c_n_${m.k}" type="number" step="any" name="nec_${m.k}" value="${esc(c['nec_'+m.k]||'')}" placeholder="${m.def} (referência)"></label>`).join('')}
 </div><div class="salvar" id="cfgSalvar"><button class="btn p">Guardar definições</button><span class="av">Por guardar</span></div></form>
 ${SUPA?vAvisos():''}
 <div class="card sec"><h2>Dados guardados</h2><p class="note" style="margin-bottom:10px">${SUPA?'Guardados no Supabase: ficam disponíveis em qualquer dispositivo onde entre com a sua conta.':DB?'Guardados na base de dados da aplicação: ficam disponíveis em qualquer dispositivo e para quem partilhar a aplicação com permissão de edição.':'A base de dados partilhada não está disponível nesta vista: os dados ficam apenas neste navegador.'}</p>
  <div class="grid k4">${counts.map(([k,n])=>`<div class="kpi"><div class="l">${MOD[k]?.t||'Dias meteorológicos'}</div><div class="v" style="font-size:24px">${n}</div></div>`).join('')}</div>
  <div class="row" style="margin-top:14px"><button class="btn" id="bBk">Exportar cópia de segurança (JSON)</button><button class="btn" id="bRs">Restaurar cópia</button>${SUPA?'<button class="btn" id="bSair">Terminar sessão</button>':''}${all('meteo').some(d=>d.demo)?'<button class="btn x" id="bDemoX">Apagar dados meteorológicos de exemplo</button>':''}</div>
  <input type="file" id="rsF" accept=".json" hidden>
 </div>
 <div class="card sec"><h2>Catálogo de fertilizantes</h2>
  <p class="note" style="margin-bottom:10px">357 fichas técnicas (COMPO EXPERT, TIMAC AGRO, Fertinagro, Asfertglobal) para ajudar a reconhecer rótulos. Mostra primeiro o que vai criar, não repete nem altera as fichas já importadas e pode ser desfeito.</p>
  <div class="row"><button class="btn" id="bCatF">Ver o que há para importar</button><button class="btn" id="bCatG">Gerir o catálogo</button></div>
 </div>
 <div class="card sec"><h2>Importar o caderno de campo</h2>
  <p class="note" style="margin-bottom:10px">Os Excel de 2016 a 2026: tratamentos, calibres e produções (as entregas de fruta e os totais por ano). Mostra primeiro o que vai criar, não repete o que já está na app e pode-se carregar as vezes que for preciso.</p>
  <div class="row"><button class="btn" id="bHist">Ver o que há para importar</button></div>
 </div>
 `;
}

/* ---------- exportação ---------- */
async function saveFile(name,text,type){
 try{const d=await window.claude?.use?.('downloads');if(d){await d.save({filename:name,data:new Blob([text],{type})});return}}catch(e){if(e?.code!=='not_granted'){toast('Transferência cancelada');return}}
 if(!window.claude){try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return}catch(e){}}
 try{await navigator.clipboard.writeText(text);toast('Copiado para a área de transferência')}catch(e){toast('Não foi possível exportar nesta vista')}
}
function csvOf(m){
 const r=rowsOf(m),ks=m.f.map(f=>f[0]);
 const q=v=>{v=v==null?'':String(v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const al=['producoes','registos','regas','adubacoes','trabalhos','calibres','despesas','ocorrencias','maquinas'].includes(m.id);
 return [[...m.f.map(f=>f[1]),...(al?['Alertas']:[])].join(';'),...r.map(x=>[...ks.map(k=>{const ty=m.f.find(f=>f[0]===k)[2];return q(ty==='parcela'?ondeTxt(x)||(['despesas','ocorrencias'].includes(m.id)?'Toda a exploração':''):ty==='estacao'?ename(x[k]):x[k])}),...(al?[q(alertasTxt(alertas(m.id,x)))]:[])].join(';'))].join('\n');
}

/* ---------- eventos ---------- */
function after(r){
 // tabelas atrás de um clique: guardar o que ficou aberto, para o render seguinte não as fechar
 document.querySelectorAll('[data-det]').forEach(d=>d.ontoggle=()=>detSet(d.dataset.det,d.open));
 if(r==='painel'){drawPainel();document.querySelectorAll('[data-pper]').forEach(b=>b.onclick=()=>{PN.per=b.dataset.pper;render()});document.querySelectorAll('[data-pest]').forEach(b=>b.onclick=()=>{PN.est=b.dataset.pest;render()});document.querySelectorAll('[data-agest]').forEach(b=>b.onclick=()=>{AG.est=b.dataset.agest;render()});heroBind();
  document.querySelectorAll('[data-lbalvo]').forEach(b=>b.onclick=()=>openForm('registos',{data:today(),alvo:b.dataset.lbalvo,notas:b.dataset.lbnota||'',...(b.dataset.lbniv!=null?{nivel:+b.dataset.lbniv}:{})}));
  document.querySelectorAll('[data-lbx]').forEach(b=>b.onclick=async()=>{const c=cfg();
   await put('config',{...c,id:'geral',lembVisto:[...new Set([...(c.lembVisto||[]),...b.dataset.lbx.split(' ')])].slice(-80)});toast('Lembrete dispensado')});
  rcBind();document.querySelectorAll('.alc [data-conf]').forEach(b=>b.onclick=()=>openConfirmar(b.dataset.conf));document.querySelectorAll('[data-alr]').forEach(b=>b.onclick=()=>{const id=b.dataset.alr,x=id&&all('tratamentos').find(t=>t.id===id);openTrat(x||{},!!(x&&b.dataset.cp))})}
 if(r==='painel'||r==='previsao')pdayBind();
 if(r==='meteo'){ligarSensor();drawMeteo();drawChuva(render);drawDia();
  document.querySelectorAll('[data-metdia]').forEach(b=>b.onclick=e=>{e.preventDefault();setMetDia(b.dataset.metdia);render();setTimeout(()=>$('#cardDia')?.scrollIntoView({behavior:'smooth',block:'start'}),60)});
  document.querySelectorAll('[data-dianav]').forEach(b=>b.onclick=()=>{diaNav(+b.dataset.dianav);render()});
  document.querySelectorAll('[data-chv]').forEach(b=>b.onclick=()=>{CH.v=b.dataset.chv;render()});
  document.querySelectorAll('[data-chnav]').forEach(b=>b.onclick=()=>{chuvaNav(+b.dataset.chnav);render()});
  $('#metEst')&&($('#metEst').onchange=e=>{setMetEst(e.target.value);render()});
  $('#metDays')&&($('#metDays').onchange=e=>{setMetDays(+e.target.value);render()});
  for(const b of['#bImp','#bImp2'])$(b)&&($(b).onclick=openImport);
  $('#bDay')&&($('#bDay').onclick=openDay);
  $('#bDemo')&&($('#bDemo').onclick=async()=>{toast('A gerar dados de exemplo…');await putMany('meteo',demoData(metEst))});
 }
 if(r==='modelos'){drawModelos();rcBind()}
 if(r==='previsao')drawPrev();
 if(r==='catalogo')afterCat();
 if(r==='stock')afterStock();
 if(r==='orcamentos')afterOrc();
 if(r==='mapa'){afterMapa(true);$('#bPU')&&($('#bPU').onclick=openPU)}
 if(r==='parcelas')afterMapa(false);
 if(r==='tratamentos'||r==='produtos'||r==='painel'&&precisaCat()||(r==='caderno'||r==='producoes')&&all('tratamentos').length)loadCat(); // os alertas precisam do catálogo
 if(r==='comparar'){drawComp();for(const[id,k]of[['cpEst','est'],['cpVar','v'],['cpPer','per']])$('#'+id)&&($('#'+id).onchange=e=>{CP[k]=e.target.value;if(k!=='v')CP.anos=null;render()});
  document.querySelectorAll('[data-cpano]').forEach(b=>b.onclick=()=>{const a=b.dataset.cpano;CP.anos=CP.anos||[];CP.anos=CP.anos.includes(a)?CP.anos.filter(x=>x!==a):[...CP.anos,a];render()});
  $('#cpAll')&&($('#cpAll').onclick=()=>{CP.anos=null;render()})}
 if(r==='frio'||r==='frio-detalhe'){drawFrio();drawFrioAll();document.querySelectorAll('[data-frmod]').forEach(a=>a.onclick=()=>{setFrMod(a.dataset.frmod)});$('#frEst')&&($('#frEst').onchange=e=>{setFrEst(e.target.value);render()});$('#frMod')&&($('#frMod').onchange=e=>{setFrMod(e.target.value);render()})}
 if(MOD[r]){drawMod(MOD[r]);$('#bPU')&&($('#bPU').onclick=openPU);$('#bPU2')&&($('#bPU2').onclick=openPU);
  const fq=$('#fq');if(fq){fq.oninput=()=>{flt.q=fq.value;const p=fq.selectionStart;render();const n=$('#fq');n.focus();n.setSelectionRange(p,p)}}
  $('#fp')&&($('#fp').onchange=e=>{flt.parcela=e.target.value;render()});
  $('#fa')&&($('#fa').onchange=e=>{flt.ano=e.target.value;render()});
  $('#bRot')&&($('#bRot').onclick=()=>import('./rotulo.js').then(m=>m.openRotulo()));
  $('#bCsv').onclick=()=>saveFile(r+'-'+today()+'.csv','﻿'+csvOf(MOD[r]),'text/csv');
  if(r==='tratamentos')afterTrat();
  if(r==='fertirrega')afterFert();
 }
 if(r==='definicoes'){
  // o formulário é longo: avisa que há alterações por guardar enquanto a barra anda colada ao fundo
 const cfgSuja=()=>$('#cfgSalvar')?.classList.add('suja');
 $('#cfgF').addEventListener('input',cfgSuja);$('#cfgF').addEventListener('change',cfgSuja);
 $('#cfgF').onsubmit=async e=>{e.preventDefault();const o={...cfg(),id:'geral'};for(const el of e.target.elements)if(el.name)o[el.name]=el.value;
  $('#cfgSalvar')?.classList.remove('suja');await put('config',o);toast('Definições guardadas')};
  afterAvisos();
  $('#bCatG')&&($('#bCatG').onclick=()=>import('./catfert.js').then(m=>m.openGestao()));
  $('#bCatF')&&($('#bCatF').onclick=()=>import('./catfert.js').then(m=>m.openCatFert()));
  $('#bHist')&&($('#bHist').onclick=()=>import('./historico.js').then(m=>m.openHist()).catch(()=>toast('Não foi possível abrir a importação. Ligue-se à rede e tente outra vez.')));
  const copia=f=>import('./copia.js').then(f).catch(()=>toast('Não foi possível abrir a cópia de segurança. Ligue-se à rede e tente outra vez.'));
  $('#bBk').onclick=e=>{const b=e.currentTarget;copia(m=>m.exportar(b))};
  $('#bRs').onclick=()=>$('#rsF').click();
  $('#bSair')&&($('#bSair').onclick=async()=>{await Promise.race([desligar().catch(()=>{}),new Promise(r=>setTimeout(r,4000))]);memoria.limpar();sair()});
  $('#rsF').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)copia(async m=>m.repor(await f.text()))};
  $('#bDemoX')&&($('#bDemoX').onclick=async()=>{const ds_=all('meteo').filter(d=>d.demo);for(const d of ds_){S.meteo.delete(d.id);if(DB){try{await DB.collection('meteo').doc(d.id).delete()}catch(e){}}}if(!DB)saveLocal();render();toast(ds_.length+' dias de exemplo apagados')});
 }
}
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-new],[data-edit],[data-copy],[data-del],[data-sort],[data-delmet]');if(!t)return;
 if(t.dataset.new)openForm(t.dataset.new);
 else if(t.dataset.edit)openForm(curMod.id,S[curMod.id].get(t.dataset.edit));
 else if(t.dataset.copy)openForm(curMod.id,S[curMod.id].get(t.dataset.copy),true);
 else if(t.dataset.del){const x=S[curMod.id].get(t.dataset.del);del(curMod.id,t.dataset.del);limparFotos(curMod.id,x)}
 else if(t.dataset.delmet)del('meteo',t.dataset.delmet);
 else if(t.dataset.sort){const k=t.dataset.sort;if(flt.sort===k)flt.dir*=-1;else{flt.sort=k;flt.dir=-1}render()}
});
let lastR=null;
window.addEventListener('hashchange',()=>{const r=route();if(r!==lastR){flt.q='';flt.sort=null;flt.dir=MOD[r]&&!MOD[r].date?1:-1;flt.estado='';lastR=r}render();window.scrollTo(0,0)});
// A dose habitual aparece sozinha ao escolher o produto: escrever por cima substitui-a, em vez de juntar «300» a «1,5».
// «1.250» escrito à mão são mil duzentos e cinquenta: passa a 1250 à vista, para se poder corrigir. Um valor que já lá estava
// com ponto («1.125») fica como está.
document.addEventListener('change',e=>{const i=e.target;if(!i.matches?.('input[inputmode=decimal]:not([type=number])')||/\.\d/.test(i.defaultValue))return;
 if(/^[1-9]\d{0,2}(\.\d{3})+$/.test(i.value.trim())){i.value=i.value.trim().replace(/\./g,'');i.dispatchEvent(new Event('input',{bubbles:true}))}},true);
{const DOSE='#frm :is([data-k=dose],[data-k=q])';let novo_=null;const sel=e=>{if(document.activeElement===e)e.select?.()};
document.addEventListener('focusin',e=>{const d=e.target.closest?.(DOSE);if(d){novo_=d;setTimeout(()=>sel(d),0)}});
document.addEventListener('click',e=>{if(novo_&&e.target===novo_)sel(novo_);novo_=null})}
// Uma ficha só se guarda uma vez de cada vez: enquanto a gravação não acaba, outro toque em «Guardar» não faz nada.
{const F=$('#frm');let f=null,corre=null;Object.defineProperty(F,'onsubmit',{configurable:true,get:()=>f,set:v=>{f=v}});
 F.addEventListener('submit',e=>{if(!f)return;e.preventDefault();if(corre===f)return;const g=f,r=g.call(F,e);if(r?.finally){corre=g;r.finally(()=>{if(corre===g)corre=null})}})}
// fechar tira logo o rascunho e cala a ficha que se fechou, sem esperar pelo evento `close`, que o navegador pode atrasar
{const d=$('#dlg'),f=d.close.bind(d);d.close=(...a)=>{memoria.largar();$('#frm')._arControl?.abort();f(...a)}}
$('#dlg').addEventListener('close',()=>{/* chega depois de fechar: se já há outra ficha aberta, o que nela se escreveu continua a contar */if(!$('#dlg').open||SUJAF!==$('#frm').firstElementChild)SUJA=false;if(!$('#dlg').open)memoria.largar();setTimeout(render,0)});
// Fechar uma ficha com coisas escritas pergunta primeiro: no campo um toque ao lado apagava tudo.
// Só o que a pessoa escreveu conta (isTrusted); guardar nunca passa por aqui.
let SUJA=false,SUJAF=null;const marcaSuja=()=>{SUJA=true;SUJAF=$('#frm').firstElementChild};
// Dois toques seguidos em «Guardar» guardavam duas vezes, sobretudo com fotografias a gravar. Só passa um envio por segundo e meio
// em cada ficha. Mexer em qualquer coisa (corrigir, confirmar) liberta logo o botão: só conta o que for seguido.
{let ult=0,de=null;$('#frm').addEventListener('submit',e=>{const a=Date.now(),b=$('#frm').firstElementChild;if(b===de&&a-ult<1500&&a>=ult){e.preventDefault();e.stopImmediatePropagation();return}ult=a;de=b},true);
 for(const ev of['input','change','click'])$('#frm').addEventListener(ev,e=>{if(!e.target.closest?.('button[type=submit],#fs'))ult=0},true)}
// botões que mudam a ficha sem passarem por um campo («Ontem», «Todas», tirar uma linha)
$('#frm').addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('[data-qd],.qall,#tall,[data-rm],[data-rml],[data-tira],[data-usedose],[data-isx],[data-mudarp]')&&$('#frm').querySelector('#fs'))marcaSuja()},true);
export const sujar=()=>marcaSuja();
const suja=()=>SUJA||memoria.retomado()||!!$('#frm #fz')?.value.trim();
let SAI=false;
const perguntaSair=()=>{const F=$('#frm');F.querySelector('.sairQ')?.remove();F.insertAdjacentHTML('beforeend','<div class="sairQ" role="alertdialog" aria-label="Fechar sem guardar?"><b>Fechar sem guardar?</b><span class="note">O que escreveu perde-se.</span><div class="row"><button type="button" class="btn p" data-fica>Continuar a escrever</button><button type="button" class="btn x" data-sai>Fechar sem guardar</button></div></div>');F.querySelector('[data-fica]').focus()};
for(const ev of['input','change'])$('#frm').addEventListener(ev,e=>{if(e.isTrusted&&$('#frm').querySelector('#fs'))marcaSuja()},true);
// o que se vai escrevendo fica guardado no aparelho: se a app fechar a meio, o Hoje propõe continuar
for(const ev of['input','change','click'])$('#frm').addEventListener(ev,e=>{if(e.isTrusted&&suja()&&!e.target.closest('#fx,#fc,#fs,.sairQ'))memoria.mexeu()});
window.addEventListener('pagehide',()=>memoria.jaEscrever());document.addEventListener('visibilitychange',()=>document.hidden&&memoria.jaEscrever());
$('#frm').addEventListener('click',e=>{if(!e.target.closest('[data-mudarp]'))return;const F=$('#frm');F.querySelectorAll('input[name=parcela],input[name=parc]').forEach(c=>{if(c.checked){c.checked=false;c.dispatchEvent(new Event('input',{bubbles:true}));c.dispatchEvent(new Event('change',{bubbles:true}))}});F.querySelector('.ativasN')?.remove();F.querySelector('input[name=parcela],input[name=parc]')?.closest('.chips')?.scrollIntoView({block:'center'})});
// o topo da ficha diz sempre as parcelas que estão marcadas nela
$('#frm').addEventListener('change',e=>{if(!/^parc(ela)?$/.test(e.target.name||''))return;const n=$('#frm .ativasN span');if(n){const ids=[...$('#frm').querySelectorAll('input[name=parcela]:checked,input[name=parc]:checked')].map(c=>c.value);n.innerHTML=ids.length?'Nesta ficha: <b>'+esc(memoria.nomesDe(ids))+'</b>':'Sem parcela escolhida'}});
document.addEventListener('click',e=>{if(!e.target.closest?.('[data-parcat]'))return;const q=$('#dlg').open;if(q)$('#dlg').close();setTimeout(()=>openAtiva(q?()=>openQuick(NIC):null),q?40:0)});
$('#frm').addEventListener('click',e=>{
 if(e.target.closest('[data-fica]')){e.stopPropagation();$('#frm .sairQ').remove();return}
 const sai=e.target.closest('[data-sai]');if(sai){e.stopPropagation();SUJA=false;SAI=true;($('#frm #fx')||$('#frm #fc')).click();SAI=false;return}
 if(!SAI&&suja()&&e.target.closest('#fx,#fc')){e.preventDefault();e.stopPropagation();perguntaSair()}},true);
$('#dlg').addEventListener('cancel',e=>{if(suja()){e.preventDefault();perguntaSair()}},true);
let ESPEROU=false;
const REDE={n:0,erros:0,offline:false};
// O servidor recusou o que se acabou de guardar: durante uns segundos nenhuma mensagem de «guardado» a tapa.
let RECUSA=-1e9;const recente=()=>performance.now()-RECUSA<4000;
let tT;function toast(msg,btn,fnc,forte=false){if(recente()&&!forte)return;
 if(/guardad|apagad|dad[oa] como|começad|entrada no stock/i.test(msg)&&!forte){if(REDE.offline)msg+=' no telemóvel · vai ser enviado quando houver rede';else if(REDE.n>REDE.erros)msg+=' no telemóvel · a enviar'}$('#tmsg').textContent=msg;const b=$('#tbtn');b.textContent=btn||'';b.style.display=btn?'':'none';b.onclick=()=>{fnc&&fnc();$('#toast').style.display='none'};$('#toast').style.display='flex';clearTimeout(tT);tT=setTimeout(()=>$('#toast').style.display='none',btn?7000:3000)}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',render);
new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
/* ---------- entrada (Supabase) ---------- */
let LOGIN=false,SUPA=false;
const vLogin=()=>`<div class="card sec" style="max-width:420px;margin:40px auto"><div style="display:flex;align-items:center;gap:12px;margin-bottom:14px"><img src="img/icon.png" width="48" alt=""><h2 style="margin:0">Entrar na AppRocha</h2></div>
 <form id="fLogin" class="fg" style="grid-template-columns:1fr"><label for="lg_e">Email<input id="lg_e" type="email" name="email" autocomplete="username" required></label>
 <label for="lg_s">Palavra-passe<input id="lg_s" type="password" name="senha" autocomplete="current-password" required></label>
 <p class="note" id="lg_m" role="alert" style="margin:0"></p>
 <div class="row"><button class="btn p">Entrar</button><button class="btn" type="button" id="lg_l">Usar só neste navegador</button></div></form></div>`;
function ligarLogin(){
 $('#fLogin').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),b=e.target.querySelector('.btn.p');b.disabled=true;$('#lg_m').textContent='A entrar…';
  try{await entrar(f.get('email'),f.get('senha'));LOGIN=false;ligarSupabase()}catch(x){b.disabled=false;$('#lg_m').textContent=/invalid/i.test(x?.message||'')?'Email ou palavra-passe errados.':'Não foi possível entrar ('+(x?.message||'erro')+').'}};
 $('#lg_l').onclick=()=>{LOGIN=false;setMode('neste navegador');render()};
}
/* ---------- sem rede: estado da fila de registos por enviar ---------- */
window.addEventListener('approcha-fila',e=>{const d=e.detail||{};
 if(d.erro){toast('O servidor não aceitou o registo. Está guardado só neste aparelho.','Ver',()=>{location.hash='estado'},true);RECUSA=performance.now();return}
 if(d.conflito){toast(d.conflito,'Ver',()=>{location.hash='estado'},true);return}
 if(d.memoria){toast('Sem espaço neste aparelho: o registo está a ser enviado. Não feche a app até ver «enviado».',null,null,true);return}
 const era=REDE.n;Object.assign(REDE,d);{const f=document.getElementById('diFila');if(f){f.firstElementChild.textContent=REDE.n;f.className=REDE.n?'ha':''}}let b=document.getElementById('rede');
 if(!b){document.body.insertAdjacentHTML('beforeend','<div id="rede" role="status" hidden></div>');b=document.getElementById('rede')}
 const t=REDE.offline?'Sem rede'+(REDE.n?' · '+REDE.n+(REDE.n>1?' registos':' registo')+' por enviar':' · a mostrar os dados guardados no aparelho'):REDE.erros?`${REDE.erros} ${REDE.erros>1?'registos não aceites':'registo não aceite'} · ver`:REDE.n?'A enviar '+REDE.n+(REDE.n>1?' registos':' registo')+'…':'';
 b.hidden=!t||LOGIN;b.textContent=t;b.classList.toggle('off',REDE.offline||!!REDE.erros);b.onclick=REDE.erros?()=>{location.hash='estado'}:null;b.style.cursor=REDE.erros?'pointer':'';
  // só se houve mesmo registos à espera de rede: guardar com rede também passa pela fila, e esta mensagem tapava o «Anular»
 if(REDE.offline&&REDE.n)ESPEROU=true;if(!REDE.offline&&era&&!REDE.n&&ESPEROU){ESPEROU=false;toast('Registos feitos sem rede já foram enviados')}
 if(REDE.offline&&/sincroniz|carregar|confirmar|lenta/.test(mode)){setMode('sem rede · dados guardados no aparelho');renderCalmo()}
 else if(!REDE.offline&&/sem rede/.test(mode)){setMode('base de dados partilhada');renderCalmo()}});
if('serviceWorker' in navigator&&!window.claude&&isSecureContext)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
/* ---------- arranque ---------- */
lastR=route();flt.dir=MOD[lastR]&&!MOD[lastR].date?1:-1;
loadLocal();setMode('neste navegador');render();
(async()=>{
 let db=null;try{db=await window.claude?.use?.('db')}catch(e){}
 if(db)return ligarBD(db);
 if(window.claude){setMode('neste navegador');render();return}
 ligarSupabase();
})();
async function ligarSupabase(){
 setMode('a ligar…');render();
 if(!await sessao()){LOGIN=true;render();return}
 ligarBD(abrirBD(),true);
}
function ligarBD(db,supa=false){
 SUPA=supa;setDB(db);setMode('a sincronizar…');for(const c of COLS)S[c]=new Map();render();
 const got=new Set(),ok=new Set();let slow=false,rT=null;
 const upd=()=>{setMode(REDE.offline&&got.size===COLS.length?'sem rede · dados guardados no aparelho':ok.size===COLS.length?'base de dados partilhada':got.size<COLS.length?`a carregar dados (${got.size} de ${COLS.length})…`+(slow?' · ligação lenta':''):slow?'ligação lenta · a mostrar os dados guardados':'a confirmar a ligação…');
  clearTimeout(rT);rT=setTimeout(renderCalmo,got.size<COLS.length?120:0);if(supa&&ok.size===COLS.length)rever()};// junta várias chegadas seguidas num só desenho
 const timer=setTimeout(()=>{slow=true;upd()},20000);
 const subs=COLS.map(c=>{
  const q=db.collection(c);
  let ant=null;
  return q.onSnapshot(snap=>{
   // o que chega é o que já está no ecrã (eco de uma gravação, ou nada mudou ao voltar a rede)? Então não se refaz a página
   const agora=new Map(snap.docs.map(d=>[d.id,d.data()]));
   const igual=ant&&ant.size===agora.size&&[...agora].every(([id,o])=>ant.get(id)===o);
   const nosso=ant&&c!=='meteo'&&S[c].size===agora.size&&[...agora].every(([id,o])=>ant.get(id)===o||S[c].get(id)===o);
   ant=agora;
   if((igual||nosso)&&!DES.falta&&ok.has(c)&&!snap.metadata?.fromCache)return;
   S[c]=c==='meteo'?expandMeteo(snap.docs):new Map(snap.docs.map(d=>[d.id,{...d.data(),id:d.id}]));got.add(c);if(!snap.metadata?.fromCache)ok.add(c);if(ok.size===COLS.length)clearTimeout(timer);upd()},
   err=>{got.add(c);clearTimeout(timer);setMode('erro de ligação ('+(err?.code||'?')+') · '+c);render()});
 });
}
// menu completo no telemóvel
document.addEventListener('click',e=>{const nv=document.getElementById('nav');
 if(e.target.closest('#navmore')){const o=nv.classList.toggle('open');e.target.closest('#navmore').setAttribute('aria-expanded',o);if(o)document.getElementById('navfull').scrollTop=0;return}
 if(e.target.id==='scrim'||e.target.closest('#navfull a'))nv.classList.remove('open')});
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.getElementById('nav').classList.remove('open')});
export {REDE,LOGO,ROUTES_X,ROUTES,ALN,TABS,TABN,navHtml,charts,killCharts,css,route,render,renderCalmo,pname,ename,emptyBox,vDef,saveFile,csvOf,after,lastR,tT,toast};
