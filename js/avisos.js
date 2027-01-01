// Notificações da própria app (Web Push), por aparelho, em Definições. Quem envia é o sync/push.mjs, no fim de cada sincronização.
// Aqui só se pede autorização, se guarda o endereço do aparelho em config/push_<id> e se mostra o que aconteceu ao último envio
// (config/push, escrito só pelo envio). O id nasce do endereço: um endereço novo é sempre um aparelho novo.
import {$,esc} from './util.js';
import {DB,S,put} from './dados.js';
import {toast} from './main.js';

const LS='approcha-push',suporta=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const iphone=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1;
const instalada=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const publica=()=>S.config.get('push')?.publica;
const hora=x=>new Date(x).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function idDe(sub){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sub.endpoint));return 'push_'+[...new Uint8Array(h)].slice(0,8).map(x=>x.toString(16).padStart(2,'0')).join('')}
const registo=async()=>(await navigator.serviceWorker.getRegistration())||null;
const minha=async()=>(await registo())?.pushManager.getSubscription()||null;
// sem «Registo apagado · Anular»: não é um registo do pomar
async function tirar(id){if(!S.config.has(id))return;await DB.collection('config').doc(id).delete();S.config.delete(id)}

// O que dizer deste aparelho. Pura (testes/push-app.cjs). s: 0 a funcionar · 1 por confirmar · 2 problema · 9 desligadas
export function estadoAvisos({ap,env,publica}){
 if(!ap)return{s:9,v:'Desligadas neste aparelho'};
 if(ap.publica!==publica||env?.cod==='chave')return{s:2,v:'A chave mudou',d:'Carregue em «Ativar notificações» outra vez.',refazer:true};
 if(env?.cod===404||env?.cod===410)return{s:2,v:'O telemóvel deixou de aceitar notificações',d:'Carregue em «Ativar notificações» outra vez.',refazer:true};
 if(env?.ok===false)return{s:2,v:'O último envio falhou',d:`${hora(env.em)} · resposta: ${env.cod}. Volta a tentar na próxima sincronização.`};
 if(ap.teste&&ap.teste!==env?.teste)return{s:1,v:'Ligadas · teste a caminho',d:`Pedido a ${hora(ap.teste)}. Sai na próxima sincronização: costuma demorar menos de uma hora, às vezes mais de duas.`};
 if(env?.em)return{s:0,v:'Ligadas',d:`Último envio aceite a ${hora(env.em)}. Aceite quer dizer entregue à Google ou à Apple: se não apareceu no telemóvel, veja as notificações e a poupança de bateria nas definições dele.`};
 return{s:1,v:'Ligadas · ainda sem nenhum envio',d:'Peça um teste para confirmar que chegam.'};
}
export const vAvisos=()=>`<div class="card sec" id="avisos"><h2>Notificações neste aparelho</h2>
 <p class="note" style="margin-bottom:10px">Alertas de tratamento novos (de março a agosto) e falhas que durem, das 7h às 22h. Saem quando os dados são atualizados, por isso podem atrasar-se: não servem para avisos ao minuto.</p>
 <div id="avE" role="status"><p class="note">A ver…</p></div><div class="row" id="avB" style="margin-top:12px"></div></div>`;

async function ativar(){
 if(await Notification.requestPermission()!=='granted')throw Error('O telemóvel não deu autorização. Pode mudá-la nas definições dele, em Notificações.');
 await subscrever();
}
async function subscrever(){
 const k=publica();if(!k)throw Error('Falta a chave no GitHub');
 if(!await registo())await navigator.serviceWorker.register('sw.js');
 const reg=await navigator.serviceWorker.ready,velha=await reg.pushManager.getSubscription(),antes=[localStorage.getItem(LS)];
 if(velha){antes.push(await idDe(velha));await velha.unsubscribe()}   // endereço novo: o anterior pode estar preso a outra chave ou já morto
 const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(k)}),id=await idDe(sub),j=sub.toJSON();
 for(const x of new Set(antes))if(x&&x!==id)await tirar(x);
 await put('config',{id,sub:{endpoint:sub.endpoint,keys:{p256dh:j.keys.p256dh,auth:j.keys.auth}},publica:k,desde:new Date().toISOString()});
 localStorage.setItem(LS,id);
}
export async function desligar(){
 if(!suporta())return;const sub=await minha(),ids=new Set([localStorage.getItem(LS),sub&&await idDe(sub)]);
 localStorage.removeItem(LS);if(sub)await sub.unsubscribe();for(const id of ids)if(id)await tirar(id);
}
// Ao abrir a app: se o telemóvel trocou ou perdeu o endereço, ou ele deixou de servir, volta a registar-se sem incomodar. Nunca pede autorização.
let revisto=false;
export async function rever(){
 const id=suporta()&&localStorage.getItem(LS);if(revisto||!id||!DB||!publica()||Notification.permission!=='granted')return;revisto=true;
 try{const sub=await minha();if(!sub||await idDe(sub)!==id||!S.config.has(id)||estadoAvisos({ap:S.config.get(id),env:S.config.get('push')?.disp?.[id],publica:publica()}).refazer)await subscrever()}catch(e){console.warn('notificações',e)}
}
export async function afterAvisos(){
 const E=$('#avE'),B=$('#avB');if(!E)return;
 const diz=(x,bs=[])=>{if(!E.isConnected)return;E.innerHTML=`${x.s===9?'':`<span class="tag t${x.s}">${['A funcionar','Por confirmar','Problema'][x.s]}</span> `}<b>${esc(x.v)}</b>${x.d?`<p class="note" style="margin-top:6px">${esc(x.d)}</p>`:''}`;
  B.innerHTML=bs.map(([t,,p],i)=>`<button type="button" class="btn${p?' p':''}" data-av="${i}">${t}</button>`).join('');
  B.querySelectorAll('button').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await bs[b.dataset.av][1]()}catch(e){toast(e?.message||'Não foi possível')}afterAvisos()})};
 if(iphone()&&!instalada())return diz({s:9,v:'Instale primeiro a app no iPhone',d:'No Safari: Partilhar › Adicionar ao ecrã principal. Depois abra a AppRocha por esse ícone e volte aqui. É preciso iOS 16.4 ou mais recente.'});
 if(!suporta())return diz({s:9,v:'Este navegador não recebe notificações',d:'No Android use o Chrome; no iPhone, a app instalada no ecrã principal.'});
 if(!publica())return diz({s:9,v:'Ainda não estão preparadas',d:'Falta guardar o segredo PUSH_SEGREDO no GitHub e deixar passar uma sincronização.'});
 if(Notification.permission==='denied')return diz({s:2,v:'Bloqueadas no telemóvel',d:'Autorize as notificações da AppRocha nas definições do telemóvel ou do navegador e volte aqui.'});
 const sub=await minha().catch(()=>null),id=sub&&await idDe(sub),ap=id&&S.config.get(id),x=estadoAvisos({ap,env:S.config.get('push')?.disp?.[id],publica:publica()});
 const lig=['Ativar notificações',ativar,true],des=['Desligar',async()=>{await desligar();toast('Notificações desligadas neste aparelho')}];
 diz(x,!ap?[lig]:x.refazer?[lig,des]:[['Enviar teste',()=>put('config',{...ap,teste:new Date().toISOString()})],des]);
}
