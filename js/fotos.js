// Fotografias das observações. Reduzem-se no telemóvel antes de guardar (lado maior 1000 px, cerca de 100 kB) e cada observação
// tem a sua coleção (`foto:<id>`), que só se lê quando se abre a ficha: a app não carrega imagens ao arrancar.
import {$,esc,uid} from './util.js';
import {DB,S} from './dados.js';
import {toast} from './main.js';
export const MAXF=3,LADO=1000;
const col=id=>DB.collection('foto:'+id);
async function reduzir(f,LADO_=LADO,MAX=200000){
 const u=URL.createObjectURL(f);
 try{const i=new Image();i.src=u;await i.decode();   // o navegador roda-a como foi tirada; a cópia já não leva local nem data
  const k=Math.min(1,LADO_/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(i.naturalWidth*k));c.height=Math.max(1,Math.round(i.naturalHeight*k));
  c.getContext('2d').drawImage(i,0,0,c.width,c.height);let q=.7,d;do{d=c.toDataURL('image/jpeg',q);q-=.15}while(d.length>MAX&&q>.2);c.width=c.height=0;return d}
 finally{URL.revokeObjectURL(u)}}
const segura=d=>/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d||'')?d:'';
// `grande`: a fotografia é o primeiro passo da ficha, com um botão que abre logo a câmara
export function blocoFotos(rec,grande,papel){   // `papel`: uma fatura precisa de mais pormenor para se ler
 if(!DB)return null;
 let L=(rec.fotos||[]).map(id=>({id})),fora=[],largar=null;
 const desenha=()=>{const b=$('#fotoL');if(!b)return;
  b.innerHTML=L.map((f,i)=>`<span class="foto">${f.img?`<a href="${f.img}" target="_blank" rel="noopener" data-ver="${i}"><img src="${f.img}" alt="Fotografia ${i+1}"></a>`:'<span class="note">A carregar…</span>'}<button type="button" class="btn sm x" data-tira="${i}" aria-label="Tirar a fotografia ${i+1}">✕</button></span>`).join('');
  $('#fotoB').hidden=L.length>=MAXF;if($('#fotoC'))$('#fotoC').hidden=L.length>=MAXF};
 return {
  html:`<div class="qf" style="margin-top:14px"><div class="tl">Fotografias <span class="note" style="margin:0">até ${MAXF}${grande?' · pode guardar só a fotografia e escrever o resto depois':''}</span></div><div id="fotoL" class="fotos"></div>${grande?'<label class="btn p fotoG" id="fotoC">Tirar fotografia<input type="file" id="fotoT" accept="image/*" capture="environment" hidden></label> ':''}<label class="btn sm" id="fotoB">Juntar fotografia<input type="file" id="fotoF" accept="image/*" multiple hidden></label></div>`,
  ligar(F){desenha();
   if(L.length)largar=col(rec.id).onSnapshot(s=>{const D=new Map(s.docs.map(d=>[d.id,d.data()]));for(const f of L)if(!f.nova)f.img=segura(D.get(f.id)?.img)||f.img;desenha()},()=>{});
   $('#dlg').addEventListener('close',()=>{largar?.();largar=null},{once:true});
   const junta=async e=>{const A=[...e.target.files];e.target.value='';
    for(const f of A){if(L.length>=MAXF){toast(`Ficam ${MAXF} fotografias por observação`);break}
     try{L.push({id:uid(),img:await (papel?reduzir(f,1800,600000):reduzir(f)),nova:true})}catch(x){toast('Não foi possível ler essa fotografia')}}
    desenha()};
   $('#fotoF').onchange=junta;if($('#fotoT'))$('#fotoT').onchange=junta;
   $('#fotoL').onclick=e=>{const v=e.target.closest('[data-ver]');if(v){e.preventDefault();v.closest('.foto').classList.toggle('grande');return}
    const t=e.target.closest('[data-tira]');if(t){const[f]=L.splice(+t.dataset.tira,1);if(!f.nova)fora.push(f.id);desenha()}}},
  imagens:()=>L.map(f=>f.img).filter(Boolean),
  // o que há a gravar com a observação, para seguir tudo junto (putTodos)
  guardar(o){o.id=o.id||uid();const c='foto:'+o.id;if(L.length)o.fotos=L.map(f=>f.id);else delete o.fotos;
   return[...L.filter(f=>f.nova).map(f=>[c,{id:f.id,img:f.img}]),...fora.map(id=>[c,{id},true])]}
 }}
// Apagada a observação, as fotografias só saem passado o tempo de a repor com «Anular».
export function limparFotos(mid,x){if(!DB||!x?.fotos?.length)return;
 setTimeout(async()=>{if(S[mid]?.has(x.id))return;for(const id of x.fotos)try{await col(x.id).doc(id).delete()}catch(e){}},30000)}
