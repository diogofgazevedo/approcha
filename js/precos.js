// A que preço se conta um produto gasto num certo dia: o da última compra feita até esse dia. Sem compra anterior vale o preço que
// está hoje na ficha, e diz-se que é estimado; sem nenhum dos dois não se sabe (null). Não escreve nada: só muda a conta.
import {num} from './util.js';
import {all} from './dados.js';
let I=null;
function compras(){
 if(I)return I;I=new Map();queueMicrotask(()=>{I=null});
 for(const e of all('entradas'))if(e.tipo!=='acerto'&&e.data)for(const l of e.linhas||[])if(l.ref&&num(l.preco)!=null){I.has(l.ref)||I.set(l.ref,[]);I.get(l.ref).push({d:e.data,t:+e._upd||0,v:num(l.preco),u:l.u||'un'})}
 for(const L of I.values())L.sort((a,b)=>a.d.localeCompare(b.d)||a.t-b.t);return I}
// preço por litro ou por quilo. Uma embalagem («un») não diz quanto leva: esse preço não serve para a conta.
function por(p,de,para,dens){if(de===para)return p;if(!(dens>0))return null;return de==='L'&&para==='kg'?p/dens:de==='kg'&&para==='L'?p*dens:null}
// data null: o preço de hoje (o que ainda está planeado). Devolve {v, est, d: dia da compra}
export function precoEm(ref,lib,data,u){
 const hoje=num(lib?.preco);if(data==null)return hoje==null?null:{v:hoje,est:false};
 const L=compras().get(ref)||[];for(let i=L.length;i--;)if(L[i].d<=data){const v=por(L[i].v,L[i].u,u,num(lib?.dens));if(v!=null)return{v,est:false,d:L[i].d}}
 return hoje==null?null:{v:hoje,est:true}}
