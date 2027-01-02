import {COLS,sum,uid} from './util.js';
export const sincronizados=()=>COLS.filter(c=>c!=='config'&&c!=='meteo');
import {render,renderCalmo,toast} from './main.js';
/* ================= dados ================= */
const S=Object.fromEntries(COLS.map(c=>[c,new Map()]));
let DB=null,mode='a ligar',canWrite=true;
const LK='pomar-rocha-v1';
const loadLocal=()=>{try{const o=JSON.parse(localStorage.getItem(LK)||'{}');for(const c of COLS)S[c]=new Map(Object.entries(o[c]||{}))}catch(e){}};
const saveLocal=()=>{try{localStorage.setItem(LK,JSON.stringify(Object.fromEntries(COLS.map(c=>[c,Object.fromEntries(S[c])]))));return true}catch(e){toast('Sem espaço no armazenamento local');return false}};
const all=c=>[...S[c].values()];
const cfg=()=>S.config.get('geral')||{};

// falta desenhar alguma alteração feita aqui? O render põe a falso; assim não se desenha duas vezes a mesma coisa
const DES={falta:false};
const acabar=()=>{if(DES.falta)renderCalmo()};
async function put(c,rec){
 rec={...rec};rec.id=rec.id||uid();rec._upd=Date.now();
 S[c].set(rec.id,rec);DES.falta=true;
 if(DB){try{await DB.collection(c).doc(rec.id).set(rec)}catch(e){toast(e?.code==='quota_exceeded'?'Base de dados cheia: apague registos antigos':'Não foi possível guardar ('+(e?.code||'erro')+')');if(e?.code==='invalid_argument')canWrite=false}}
 else saveLocal();
 acabar();return rec;
}
// Vários registos de uma vez, [[coleção, registo], …]: ficam todos no aparelho antes de se enviar o primeiro. Se a app se fechar
// a meio do envio, não falta nenhum.
async function putTodos(L){
 const R=L.map(([c,r,sai])=>{r={...r};r.id=r.id||uid();if(!sai){r._upd=Date.now();S[c]?.set(r.id,r)}else S[c]?.delete(r.id);return[c,r,sai]});DES.falta=true;
 if(DB?.escreverTodos){try{await DB.escreverTodos(R.map(([c,r,sai])=>[c,r.id,sai?undefined:r]))}catch(e){toast('Não foi possível guardar ('+(e?.code||'erro')+')')}}
 else if(DB)for(const[c,r,sai]of R)await(sai?DB.collection(c).doc(r.id).delete():DB.collection(c).doc(r.id).set(r));
 else saveLocal();
 acabar();return R.filter(x=>!x[2]).map(x=>x[1]);
}
async function del(c,id){
 const old=S[c].get(id);S[c].delete(id);DES.falta=true;
 if(DB){try{await DB.collection(c).doc(id).delete()}catch(e){toast('Não foi possível apagar')}}else saveLocal();
 acabar();if(old)toast('Registo apagado','Anular',()=>put(c,old));
}
// Gravar muitos de uma vez. No site vai em lotes de 20 (um upsert por lote, com nova tentativa):
// a ligação do telemóvel falha a meio com facilidade, e um lote perdido não pode levar o resto atrás.
async function putMany(c,recs){
 for(const r of recs){S[c].set(r.id,r)}DES.falta=true;
 if(DB?.importar){
  for(let i=0;i<recs.length;i+=20){const lote=recs.slice(i,i+20).map(d=>({colecao:c,id:d.id,dados:d}));
   for(let t=1;;t++){
    try{await DB.importar(lote);break}
    catch(e){if(t>=3){toast('Falha ao gravar ('+(e?.code||'erro')+') — ficaram '+i+' de '+recs.length);render();return}
     await new Promise(r=>setTimeout(r,700*t))}}}
 }
 else if(DB){for(const r of recs){try{await DB.collection(c).doc(r.id).set(r)}catch(e){toast('Falha ao importar ('+(e?.code||'erro')+')');break}}}
 else saveLocal();
 render();
}

/* ================= meteorologia: agregação ================= */
// documento meteo: {id: est_YYYY-MM-DD, est, data, h:[{h,t,hr,p,w,v}], tmin,tmax,tmed,hr,chuva,molh,et0?}
function summarize(d){
 const h=(d.h||[]).filter(x=>x&&x.t!=null);
 if(h.length){
  const t=h.map(x=>x.t);
  d.tmin=Math.min(...t);d.tmax=Math.max(...t);d.tmed=sum(t)/t.length;
  const hr=h.filter(x=>x.hr!=null).map(x=>x.hr);d.hr=hr.length?sum(hr)/hr.length:null;
  d.chuva=sum(h.map(x=>x.p||0));
  d.molh=h.filter(wet).length;
 }
 return d;
}
// O valor zero é uma leitura. Uma falha do sensor permite usar a humidade relativa.
const WMIN=15;
function valorFolha(v){
 if(typeof v==='string'&&!v.trim())return null;
 if(typeof v!=='number'&&typeof v!=='string')return null;
 return Number.isFinite(+v)&&+v>=0&&+v<=100?+v:null;
}
function canalMedido(d,x){
 if(d.demo||x?.fc||valorFolha(x?.w)==null)return null;
 // A importação antiga da Ecowitt só consultava o canal 1.
 return /^[1-8]$/.test(String(x.wCh))?+x.wCh:d.folha===1?1:null;
}
function wet(x){
 if(!x)return false;
 const w=valorFolha(x.w);
 return (x.p||0)>=0.2||(w==null?(x.hr||0)>=90:w>=WMIN);
}
function days(est,from,to){
 return all('meteo').filter(d=>d.est===est&&d.data>=from&&d.data<=to).sort((a,b)=>a.data<b.data?-1:1);
}
function stationOf(){const e=all('estacoes');const sel=cfg().estacao;return e.find(x=>x.id===sel)||e[0]||null}
function lastDay(est){const d=all('meteo').filter(x=>x.est===est).map(x=>x.data).sort();return d[d.length-1]||null}

/* ---------- Módulos genéricos ---------- */
const flt={q:'',parcela:'',ano:'',sort:null,dir:-1};

// documentos mensais (sincronização automática): {est, mes, data, fonte, dias:{'AAAA-MM-DD':{...}}} → um registo por dia
function expandMeteo(docs){
 const m=new Map(),single=[];
 for(const d of docs){const o=d.data();if(o&&o.dias&&typeof o.dias==='object'){for(const[k,v]of Object.entries(o.dias)){if(v&&typeof v==='object'&&/^\d{4}-\d{2}-\d{2}$/.test(k))m.set(o.est+'_'+k,{...v,est:o.est,data:k,fonte:v.fonte||o.fonte,id:o.est+'_'+k,_m:d.id})}}else single.push([d.id,{...o,id:d.id}])}
 for(const[k,v]of single)if(!(v.demo&&m.has(k)))m.set(k,v); // registos manuais/CSV sobrepõem-se; exemplo nunca se sobrepõe a dados reais
 return m;
}
const setMode=v=>(mode=v);
const setDB=v=>(DB=v);
export {DES,WMIN,valorFolha,canalMedido,S,DB,mode,canWrite,LK,loadLocal,saveLocal,all,cfg,put,putTodos,del,putMany,summarize,wet,days,stationOf,lastDay,flt,expandMeteo,setMode,setDB};
