// Cálculos de apresentação. Uma linha incompleta nunca é substituída por um zero.
import {num,year} from './util.js';
import {calcular} from './unidades.js';

// o que se recebeu manda; sem isso, quilos × preço (previsto)
export function receitaLote(lote){
 const rec=num(lote.recebido);if(rec!=null&&rec>=0)return rec;
 const kg=num(lote.kg),preco=num(lote.preco);
 return kg!=null&&kg>=0&&preco!=null&&preco>=0?kg*preco:null;
}

// O ano da colheita é o da apanha, não o da entrega: a fruta guardada entrega-se até ao ano seguinte. Sem a data da apanha,
// uma entrega até junho é da colheita anterior (não há pera para apanhar nessa altura). Um total do ano é do ano que diz.
export const ehTotal=x=>!!x.tot||/^Produção total/.test(x.notas||'');
export function anoColhido(x){
 if(x.apanha&&x.data&&x.apanha<=x.data)return year(x.apanha);
 const a=year(x.data);return a&&!ehTotal(x)&&x.data.slice(5,7)<'07'?String(a-1):a}

export function receita(lotes){
 let total=0,comPreco=0,kgSemPreco=0,previsto=0;
 for(const lote of lotes){
  const v=receitaLote(lote);
  if(v==null)kgSemPreco+=num(lote.kg)||0;
  else{total+=v;comPreco++;if(num(lote.recebido)==null)previsto+=v}
 }
 return {total:comPreco?total:null,comPreco,kgSemPreco,previsto,emFalta:lotes.length-comPreco};
}

// Conta a área uma vez por parcela e ano. Uma parcela sem área conhecida
// impede o cálculo de uma produtividade fiável, mesmo com quilos registados.
// Uma entrega sem quilos também: o que não se sabe não vale zero. O ano fica `parcial` (`semKg` entregas, `falta` as parcelas),
// sem t/ha nem comparação com outros anos, e `kg` é só a soma do que se conhece (null se não se conhece nada).
export function porAno(lotes,areaDe){
 const anos=new Map();
 for(const x of lotes){
  const a=anoColhido(x);
  if(!a)continue;
  if(!anos.has(a))anos.set(a,{ano:a,kg:null,n:0,ent:0,tot:0,semKg:0,falta:new Set(),parc:new Map()});
  const o=anos.get(a),kg=num(x.kg);
  if(kg==null){o.semKg++;o.falta.add(x.parcela)}else o.kg=(o.kg||0)+kg;
  o.n++;
  if(ehTotal(x))o.tot++;else o.ent++;
  const antes=o.parc.get(x.parcela)??null;o.parc.set(x.parcela,kg==null?antes:(antes||0)+kg);
 }
 const serie=[...anos.values()].sort((a,b)=>a.ano.localeCompare(b.ano));
 for(const [i,o] of serie.entries()){
  const areas=[...o.parc.keys()].map(areaDe);
  o.area=areas.every(v=>v>0)?areas.reduce((a,b)=>a+b,0):null;
  o.parcial=o.semKg>0;
  o.tha=o.area&&!o.parcial&&o.kg!=null?o.kg/1000/o.area:null;
  const anterior=serie[i-1];
  if(anterior?.kg&&!o.parcial&&!anterior.parcial&&+o.ano===+anterior.ano+1)o.var=(o.kg-anterior.kg)/anterior.kg;
 }
 return serie;
}

// Sem arredondamentos intermédios. Wrapper de compatibilidade: unidades por hectare ou null.
// A conversão (unidade da aplicação, densidade, m/m ou m/v) está em unidades.js.
export function unidade(r,k,ficha,area){return calcular(r,k,ficha,area).ha??null}

// `unidadeDe(r,k)` devolve um número (kg/ha), null, ou {ha,total,motivo} (calcular). Um total em kg
// entra tal como está: nunca se multiplica pela área. O que não se pode calcular fica de fora e o
// motivo vai para `motivos`, para a interface o dizer.
export function balancoAdubacao(linhas,chaves,areaDe,unidadeDe){
 const areas=new Map();
 const valores=Object.fromEntries(chaves.map(k=>[k,{kg:0,n:0,faltam:0,motivos:{}}]));
 let semArea=0;
 for(const r of linhas){
  const a=areaDe(r.parcela),ano=year(r.data);
  if(!(a>0)||!ano){semArea++;continue}
  areas.set(ano+'|'+r.parcela,a);
  for(const k of chaves){
   const c=unidadeDe(r,k),b=valores[k];
   const kg=c==null?null:typeof c==='object'?(c.total??(c.ha!=null?c.ha*a:null)):c*a;
   if(kg==null){b.faltam++;const m=c?.motivo||'sem dados';b.motivos[m]=(b.motivos[m]||0)+1;continue}
   b.n++;b.kg+=kg;
  }
 }
 const area=[...areas.values()].reduce((s,v)=>s+v,0);
 for(const b of Object.values(valores)){
  if(!b.n)b.kg=null;
  b.ha=b.kg==null||!area?null:b.kg/area;
  b.parcial=!!(b.faltam||semArea);
 }
 return {valores,area,semArea,anos:new Set(linhas.map(x=>year(x.data))).size};
}

export function origemTempo(dias){
 let estacao=false,era=false,viz=false;
 for(const d of dias){
  const fonte=String(d.fonte||'').trim();
  if(d.era5||/ERA5/i.test(fonte))era=true;
  if(d.viz)viz=true;
  if(d.viz?(d.h||[]).some(x=>x&&!x.viz&&!x.e):!/^ERA5/i.test(fonte)&&(!d.era5||fonte||d.era5<(d.h||[]).filter(Boolean).length))estacao=true;
 }
 return [estacao&&'Estação',viz&&'estação vizinha',era&&'ERA5'].filter(Boolean).join(' + ')||'Estação';
}

// O quadro de Produções termina em fevereiro. O módulo de frio vai até abril.
export function frioHistorico(dias){
 let h=0,n=0,cobertos=0;
 for(const dia of dias){
  const antes=n;
  for(const leitura of dia.h||[]){
   const t=num(leitura?.t);
   if(t==null)continue;
   n++;
   if(t<7.2)h++;
  }
  if(n>antes)cobertos++;
 }
 return {valor:cobertos>100&&n>1500?h:null,dias:cobertos,horas:n,origem:origemTempo(dias)};
}

// Resumo das regas. A dotação (mm) é uma altura de água: não se soma entre parcelas. Soma-se dentro de cada
// parcela e faz-se a média ponderada pela área regada. Os volumes (m³), esses, somam-se.
// Área regada de uma rega: m³ ÷ (10 × mm) quando o registo traz os dois; senão, a área da parcela (que é também o máximo).
export function resumoRegas(regas,areaDe){
 const n=v=>{const x=typeof v==='string'?Number(v.trim().replace(',','.')||NaN):v==null?NaN:Number(v);return Number.isFinite(x)&&x>=0?x:null};
 const P=new Map(),tot=new Set();let m3=0,comVolume=0,calculados=0,semDados=0,semArea=0;
 for(const r of regas){
  const mm=n(r.mm),v=n(r.m3),ha=n(areaDe(r.parcela))||null;
  const medida=mm>0&&v>0?v/(10*mm):null,area=medida&&ha?Math.min(medida,ha):medida||ha;
  // um total que não se pôde repartir pelas parcelas conta uma vez
  const T=v==null&&n(r.m3Tot);if(T&&r.totId&&!tot.has(r.totId)){tot.add(r.totId);m3+=T;comVolume++}
  if(v!=null){m3+=v;comVolume++}else if(mm!=null&&area&&!T){m3+=mm*area*10;comVolume++;calculados++}
  const alt=mm??(v!=null&&area?v/(10*area):null);
  if(alt==null){semDados++;continue}
  if(!area){semArea++;continue}
  const p=P.get(r.parcela)||{agua:0,area:0};p.agua+=alt*area;p.area=Math.max(p.area,area);P.set(r.parcela,p);
 }
 const area=[...P.values()].reduce((s,p)=>s+p.area,0),agua=[...P.values()].reduce((s,p)=>s+p.agua,0);
 return {n:regas.length,mm:area?agua/area:null,area,parcelas:P.size,m3:comVolume?m3:null,calculados,semDados,semArea};
}
