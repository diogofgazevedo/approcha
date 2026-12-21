// Leitura de uma fotografia de rótulo: orientação por análise preliminar reduzida, recorte e rotação manuais e,
// se a leitura falhar, outro contraste/segmentação. Só devolve texto; a imagem fica na memória e é descartada.
import {ocrMotor,ocrEtiqueta} from './stock.js';
import {pontuar,reconstruirLinhas} from './rotulo_ler.js';

const BOM=40;      // pontos a partir dos quais a leitura se dá por boa (palavras plausíveis + 6 por teor)
// imagem → canvas: rodada (graus, sentido horário), recortada (frações do enquadramento já rodado) e escalada
export async function canvasDe(img,{rot=0,crop=null,lado=2200,contraste=1.15,limiar=false}={}){
 const bmp=img instanceof Blob?await createImageBitmap(img):img,W=bmp.width,H=bmp.height,r=((rot%360)+360)%360,rw=r%180?H:W,rh=r%180?W:H;
 const c0=crop||{x:0,y:0,w:1,h:1},cx=c0.x*rw,cy=c0.y*rh,cw=Math.max(8,c0.w*rw),ch=Math.max(8,c0.h*rh);
 const s=Math.min(2.5,Math.max(lado/Math.max(cw,ch),(lado+100)/cw)),c=document.createElement('canvas');c.width=Math.round(cw*s);c.height=Math.round(ch*s);
 const x=c.getContext('2d');x.scale(s,s);x.translate(-cx,-cy);
 if(r===90)x.transform(0,1,-1,0,H,0);else if(r===180)x.transform(-1,0,0,-1,W,H);else if(r===270)x.transform(0,-1,1,0,0,W);
 x.drawImage(bmp,0,0);x.setTransform(1,0,0,1,0,0);
 const d=x.getImageData(0,0,c.width,c.height),p=d.data,n=p.length/4,h=new Uint32Array(256);
 for(let i=0;i<p.length;i+=4){const g=Math.round(.299*p[i]+.587*p[i+1]+.114*p[i+2]);p[i]=g;h[g]++}
 let lim=0;if(limiar){let sm=0;for(let t=0;t<256;t++)sm+=t*h[t];let sb=0,wb=0,mx=-1;for(let t=0;t<256;t++){wb+=h[t];if(!wb)continue;const wf=n-wb;if(!wf)break;sb+=t*h[t];const mb=sb/wb,mf=(sm-sb)/wf,v=wb*wf*(mb-mf)*(mb-mf);if(v>mx){mx=v;lim=t}}}
 for(let i=0;i<p.length;i+=4){let g=limiar?(p[i]>lim?255:0):Math.max(0,Math.min(255,(p[i]-128)*contraste+135));p[i]=p[i+1]=p[i+2]=g}
 x.putImageData(d,0,0);return c;
}
const libertar=c=>{c.width=c.height=0};
async function passo(w,img,o,psm){
 const t0=performance.now(),c=await canvasDe(img,o);
 await w.setParameters({tessedit_pageseg_mode:String(psm||3)});
 const {data}=await w.recognize(c);libertar(c);
 const texto=data.text||'',pt=pontuar(texto);
 const palavras=(data.words||[]).map(w=>({t:w.text,x0:w.bbox.x0,y0:w.bbox.y0,x1:w.bbox.x1,y1:w.bbox.y1,c:w.confidence}));
 return {texto,palavras:pt.palavras,pal:palavras,...pt,rot:o.rot||0,psm:psm||3,contraste:o.limiar?'binário':o.contraste??1.15,ms:Math.round(performance.now()-t0),lado:o.lado};
}
// opcoes: rot (número = manual; indefinido = automático), crop, pre, prog, etq
// devolve {texto,rot,auto,tentativas[],ms}
export async function lerFoto(img,{rot,crop=null,pre='',prog=null,etq='o rótulo'}={}){
 const t0=performance.now(),w=await ocrMotor(etq,pre,prog),tent=[],reg=t=>{tent.push({rot:t.rot,psm:t.psm,contraste:t.contraste,lado:t.lado,palavras:t.palavras,teores:t.teores,ms:t.ms});return t};
 let melhor=null,auto=rot===undefined;
 if(auto){
  // análise preliminar: lado maior 900 px; só se roda quando a posição inicial lê mal
  ocrEtiqueta(pre+'A verificar a orientação');
  let p=reg(await passo(w,img,{rot:0,crop,lado:1200}));let r=0,melhorP=p;
  if(p.pontos<25){for(const g of [90,270,180]){const q=reg(await passo(w,img,{rot:g,crop,lado:1200}));if(q.pontos>melhorP.pontos)(melhorP=q,r=g);if(melhorP.pontos>=30&&melhorP.pontos>p.pontos*2)break}}
  rot=melhorP.pontos>p.pontos*1.5+4?r:0;
 }
 ocrEtiqueta(pre+'A ler '+etq);
 melhor=reg(await passo(w,img,{rot,crop},3));
 // leitura fraca: outro contraste e segmentação (texto disperso, bloco, imagem binária)
 if(melhor.pontos<BOM){
  const alt=[[{contraste:1.5},11],[{limiar:true},6]];
  for(const [o,psm] of alt){ocrEtiqueta(pre+'Leitura difícil: outro modo…');const q=reg(await passo(w,img,{rot,crop,...o},psm));if(q.pontos>melhor.pontos)melhor=q;if(melhor.pontos>=BOM)break}
 }
 return {texto:melhor.texto,linhas:reconstruirLinhas(melhor.pal),rot,auto,pontos:melhor.pontos,tentativas:tent,ms:Math.round(performance.now()-t0)};
}
