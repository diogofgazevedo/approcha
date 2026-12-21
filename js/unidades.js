// Unidades dos fertilizantes: um único sítio para converter quantidades em nutrientes.
// Regras: nunca se assume 1 L = 1 kg; a densidade só é exigida quando é preciso passar de massa a
// volume (ou ao contrário); uma quantidade total nunca é multiplicada pela área; o que não se pode
// calcular devolve o motivo, para o balanço o mostrar em vez de inventar um valor.
import {num} from './util.js';

// grandeza, fator para kg ou L, e se é uma dose por hectare (true) ou uma quantidade total (false)
const U={
 'kg/ha':['massa',1,true],'g/ha':['massa',.001,true],'L/ha':['volume',1,true],'mL/ha':['volume',.001,true],
 'kg':['massa',1,false],'g':['massa',.001,false],'L':['volume',1,false],'mL':['volume',.001,false],
 'kg (total)':['massa',1,false],'L (total)':['volume',1,false]};
export const UNIDADES_ADUBACAO=['kg/ha','L/ha','g/ha','mL/ha','kg','L'];
export const BASES_TEOR=['m/m','m/v'];

// Quantidade em kg ou L, por hectare ou total, conforme a unidade escrita. Sem unidade válida não há quantidade.
export function quantidade(q,un){
 const v=num(q);
 if(v==null)return {motivo:'sem quantidade'};
 const u=U[String(un||'').trim()];
 if(!u)return {motivo:un?'unidade «'+un+'» desconhecida':'unidade não registada'};
 return {g:u[0],v:v*u[1],ha:u[2]};
}

// Por hectare: uma quantidade total divide-se pela área; sem área não se sabe, devolve null.
export function porHectare(q,un,area){
 const c=quantidade(q,un);
 if(c.motivo)return null;
 if(c.ha)return {g:c.g,v:c.v};
 return area>0?{g:c.g,v:c.v/area}:null;
}

export const baseTeor=f=>BASES_TEOR.includes(f?.teor)?f.teor:null;

// Quilos de nutriente (na mesma base de `qt`: por hectare ou total). `qt` = {g:'massa'|'volume', v:kg ou L}.
//   m/m (% do peso):          kg de nutriente = kg de produto × teor / 100
//   m/v (g por 100 mL):       kg de nutriente =  L de produto × teor / 100
// Só passa de litros a quilos (m/m) ou de quilos a litros (m/v) com a densidade da ficha (kg/L).
export function nutriente(qt,ficha,k){
 if(!qt||qt.v==null)return {motivo:'sem quantidade'};
 const pc=num(ficha?.[k]);
 if(pc==null)return {motivo:'adubo sem teor de '+k.toUpperCase()+' na ficha'};
 const base=baseTeor(ficha);
 if(!base)return {motivo:'teor sem base (m/m ou m/v) na ficha'};
 const d=num(ficha.dens),dens=d>0?d:null;
 let v=qt.v;
 if(base==='m/m'){
  if(qt.g==='volume'){if(!dens)return {motivo:'litros sem densidade (teor m/m)'};v*=dens}
 }else if(qt.g==='massa'){
  if(!dens)return {motivo:'quilos sem densidade (teor m/v)'};v/=dens;
 }
 return {v:v*pc/100};
}

// A unidade original de uma adubação. Se o registo não a tem (histórico anterior à unidade), lê-se da
// nota da importação ("20 L na parcela (1,02 ha)") e só se aceita se a quantidade guardada for mesmo o
// total dessa nota a dividir pela área, isto é, já normalizada por hectare. Só leitura: não grava.
const NUM=s=>+String(s).replace(',','.');
export function unidadeDaNota(r){
 const q=num(r?.qtd),nota=String(r?.notas||'');
 if(q==null||!(q>0))return null;
 let m=nota.match(/^([\d.,]+)\s*(kg|L)\s+na parcela\s*\(([\d.,]+)\s*ha\)/),area;
 if(m)area=NUM(m[3]);
 else if((m=nota.match(/^([\d.,]+)\s*(kg|L)\s+no total, repartidos[^(]*\(([\d.,]+)\s*ha\)[^(]*\(([\d.,]+)\s*ha\)/)))area=NUM(m[3])+NUM(m[4]);
 if(!m||!(area>0))return null;
 return Math.abs(NUM(m[1])/area-q)/q<=.005?m[2]+'/ha':null;
}
export function unidadeEfetiva(r){
 const u=String(r?.un||'').trim();
 if(u)return {un:u,origem:'registo'};
 const n=unidadeDaNota(r);
 return n?{un:n,origem:'nota'}:{un:'',origem:null};
}

// Nutriente de uma adubação, por hectare e total (kg). Um valor escrito à mão (r[k], kg/ha) manda sempre.
export function calcular(r,k,ficha,area){
 const dir=num(r?.[k]);
 if(dir!=null)return {ha:dir,total:area>0?dir*area:null,origem:'registo'};
 const {un,origem}=unidadeEfetiva(r);
 const qt=quantidade(r?.qtd,un);
 if(qt.motivo)return {ha:null,total:null,motivo:qt.motivo};
 const n=nutriente(qt,ficha,k);
 if(n.motivo)return {ha:null,total:null,motivo:n.motivo};
 const a=area>0?area:null;
 return qt.ha?{ha:n.v,total:a?n.v*a:null,origem}:{ha:a?n.v/a:null,total:n.v,origem,...(a?{}:{motivo:'quantidade total sem área da parcela'})};
}

// Quantidade e unidade ditadas numa frase de adubação. `d` = {kgHa,lHa,kg,litros,total,parcelas}: o que a frase
// disse por hectare (kg/ha, L/ha), em quilos ou litros soltos, se falou em «total», e quantas parcelas tem.
// Uma dose por hectare é inequívoca. Um valor solto, vários valores ou um total para várias parcelas
// (por parcela ou repartido?) são ambíguos: guarda-se o que é seguro e pede-se confirmação.
export function quantidadeDitada(d){
 const c=[];
 if(d.kgHa!=null)c.push(['kg/ha',d.kgHa]);
 if(d.lHa!=null)c.push(['L/ha',d.lHa]);
 if(d.kg!=null&&d.kg!==d.kgHa)c.push(['kg',d.kg]);
 if(d.litros!=null&&d.litros!==d.lHa)c.push(['L',d.litros]);
 if(!c.length)return {};
 if(c.length>1)return {pedir:'quantidade e unidade (a frase tem mais do que um valor)'};
 const [un,qtd]=c[0],porHa=U[un][2];
 if(porHa)return d.total?{qtd,pedir:'unidade (por hectare ou no total?)'}:{qtd,un};
 if(!d.total)return {qtd,pedir:'unidade (por hectare ou no total?)'};
 if((d.parcelas||0)>1)return {qtd,pedir:'unidade (total por parcela ou repartido pelas parcelas?)'};
 return {qtd,un};
}

// Teor lido de um rótulo → percentagem na base em que está escrito. Só mudança de escala (g/L ÷ 10 = % m/v,
// g/kg ÷ 10 = % m/m, mg ÷ 10 000): nunca passa de m/v a m/m, que exigiria uma densidade. `%` sem base devolve base null.
export function teorEmPercentagem(v,un){
 const u=String(un||'').toLowerCase().replace(/\s+/g,'');
 let base=null,f=1;
 if(u.startsWith('%')){const m=u.slice(1).replace(/[()]/g,'');base=/^(?:p\/p|m\/m|w\/w)$/.test(m)?'m/m':/^(?:p\/v|m\/v|w\/v)$/.test(m)?'m/v':null}
 else if(u==='g/100g')base='m/m';else if(u==='g/100ml')base='m/v';
 else if(u==='g/kg'){base='m/m';f=.1}else if(u==='g/l'){base='m/v';f=.1}
 else if(u==='mg/kg'){base='m/m';f=1e-4}else if(u==='mg/l'){base='m/v';f=1e-4}
 else return {motivo:'unidade «'+un+'» desconhecida'};
 const n=num(v);
 if(n==null)return {motivo:'sem valor'};
 return {pct:Math.round(n*f*1e9)/1e9,base};
}
