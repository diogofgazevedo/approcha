// Cruza a leitura local (Tesseract ou texto colado) com a leitura por IA, campo a campo, sem DOM nem rede.
// Confiança elevada ('ok') SÓ quando os dois motores dão o mesmo valor, na mesma base (m/m, m/v) e na mesma
// forma química, sem avisos. Tudo o resto fica «a confirmar» ou divergente: nunca se escolhe por um dos motores.
import {lerTexto,CAMPOS_NUT,FORMAS} from './rotulo_ler.js';
import {teorEmPercentagem} from './unidades.js';

const FRACOES=['n_nit','n_amon','n_ureico','n_org'],NUT=new Set([...CAMPOS_NUT,...FRACOES]);
const SIMB={n:'N',p:'P₂O₅',k:'K₂O',ca:'CaO',mg:'MgO',so3:'SO₃',b:'B',cu:'Cu',fe:'Fe',mn:'Mn',mo:'Mo',zn:'Zn',morg:'matéria orgânica',corg:'carbono orgânico',aa:'aminoácidos',n_nit:'N nítrico',n_amon:'N amoniacal',n_ureico:'N ureico',n_org:'N orgânico'};
const ALERTA=/acima do habitual|>100|somam mais|acima de 100/;
const fold=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const txt=v=>String(v??'').replace('.',',');
const tem=c=>!!c&&!c.deduzido&&c.valor!==''&&c.valor!=null;
const forma=c=>c.forma&&c.forma!=='total'?c.forma:'';
export function mesmoValor(a,b){
 if(typeof a.valor==='number'||typeof b.valor==='number'){const x=+String(a.valor).replace(',','.'),y=+String(b.valor).replace(',','.');return Number.isFinite(x)&&Math.abs(x-y)<=1e-9}
 const n=v=>fold(v).replace(/(\d),(\d)/g,'$1.$2').replace(/[^a-z0-9./]+/g,'');return n(a.valor)===n(b.valor);
}
const junta=(c,n)=>({...c,nota:(c.nota?c.nota+' · ':'')+n});
const so=(c,origem)=>({...c,origem,estado:c.estado==='contraditorio'?'contraditorio':'duvidoso'});

// um campo: c = leitura local, d = leitura por IA
export function cruzarCampo(k,c,d){
 if(!tem(c)&&!tem(d)){const x=c||d;return x&&{...x,origem:c?'local':'ia',estado:x.estado==='ok'?'duvidoso':x.estado}}   // só sugestão deduzida ou contradição
 if(!tem(d))return so(c,'local');
 if(!tem(c))return so(d,'ia');
 const nut=NUT.has(k),op={local:c,ia:d};
 const diverge=porque=>({...c,valor:'',estado:'contraditorio',origem:'diverge',opcoes:op,v0:null,nota:porque});
 if(nut&&forma(c)!==forma(d))return diverge('formas diferentes: '+(FORMAS[forma(c)]||'total')+' no aparelho, '+(FORMAS[forma(d)]||'total')+' na IA');
 if(nut&&c.base&&d.base&&c.base!==d.base)return diverge('bases diferentes: '+c.base+' no aparelho, '+d.base+' na IA');
 if(!mesmoValor(c,d))return diverge('aparelho e IA leram valores diferentes');
 const r={...c,origem:'ambos'};
 if(c.estado==='contraditorio'||d.estado==='contraditorio'||ALERTA.test((c.nota||'')+(d.nota||'')))return junta({...r,estado:'duvidoso'},'coincidem, mas há um aviso na leitura: confirme');
 if(nut&&(c.base||null)!==(d.base||null))return junta({...r,base:c.base||d.base,estado:'duvidoso'},'a base só aparece numa das leituras');
 return {...r,estado:'ok'};
}

export function cruzar(local,ia){
 const campos={};
 for(const k of new Set([...Object.keys(local.campos),...Object.keys(ia?.campos||{})])){
  if(k==='comp')continue;   // recompõe-se ao guardar, a partir dos valores confirmados
  const r=cruzarCampo(k,local.campos[k],ia?.campos[k]);if(r)campos[k]=r;
 }
 const comp=composicao(campos,Object.fromEntries(Object.entries(campos).map(([k,c])=>[k,c.valor])));
 if(comp)campos.comp={valor:comp,estado:'duvidoso',origem:'calculado',nota:'recomposta dos valores confirmados',orig:''};
 const unicos=(a,b,f)=>[...new Map([...a,...(b||[])].map(x=>[f(x),x])).values()];
 return {campos,soltos:unicos(local.soltos,ia?.soltos,x=>x.k+'|'+x.v0),amb:unicos(local.amb,ia?.amb,x=>x.k+'|'+x.valor),avisos:[...new Set([...local.avisos,...(ia?.avisos||[])])]};
}

// «Como no rótulo»: só com os valores finais que são os lidos (com a sua unidade original)
export function composicao(campos,valores){
 return CAMPOS_NUT.filter(k=>{const c=campos[k];return c&&c.v0!=null&&!c.deduzido&&valores[k]!==''&&valores[k]!=null&&mesmoValor({valor:valores[k]},{valor:c.valor})})
  .map(k=>`${campos[k].v0} ${campos[k].un0} ${SIMB[k]}${forma(campos[k])?' ('+(FORMAS[forma(campos[k])]||forma(campos[k]))+')':''}`).join(' + ');
}

// ---- extração direta em JSON (experimental) ----------------------------------------------------------------
export const CAMPOS_JSON=['nome','fabricante','estado','embalagem','ph','densidade','base_teor','n','n_nit','n_amon','n_ureico','n_org','p','k','ca','mg','so3','b','cu','fe','mn','mo','zn','morg','corg','aa'];
export function validarJSON(texto,fim){
 if(fim&&fim!=='stop')return {erro:'resposta cortada'};
 let o;try{o=JSON.parse(String(texto).trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,''))}catch{return {erro:'JSON inválido'}}
 if(!o||typeof o!=='object'||Array.isArray(o))return {erro:'JSON inválido'};
 if(CAMPOS_JSON.some(c=>!(c in o))||Object.keys(o).some(c=>!CAMPOS_JSON.includes(c)))return {erro:'campos em falta ou a mais'};
 for(const c of CAMPOS_JSON){const v=o[c];if(v!==null&&(typeof v!=='object'||!['string','number'].includes(typeof v.valor)||typeof v.excerto!=='string'||!v.excerto.trim()))return {erro:'campo mal formado: '+c}}
 return {o};
}
const NOME={fabricante:'fab',embalagem:'emb',densidade:'dens',base_teor:'teor'};
export function fichaDeJSON(o){
 const campos={},avisos=[],vir=s=>String(s).toLowerCase().replace(/,/g,'.');
 const base=/m\s*\/\s*v|p\s*\/\s*v/i.test(o.base_teor?.valor||'')?'m/v':/[mpw]\s*\/\s*[mpw]/i.test(o.base_teor?.valor||'')?'m/m':null;
 for(const c of CAMPOS_JSON){const v=o[c];if(!v)continue;const k=NOME[c]||c;
  if(!vir(v.excerto).includes(vir(v.valor))){avisos.push('IA: «'+c+'» ignorado, o excerto não contém o valor.');continue}
  let x={valor:String(v.valor).trim(),estado:'duvidoso',orig:v.excerto.slice(0,100),nota:'lido por IA',deduzido:false};
  if(NUT.has(k)){
   const un=String(v.unidade||'%').trim()||'%',t=teorEmPercentagem(String(v.valor).replace('%',''),un);
   if(t.motivo)continue;
   const chave=k.startsWith('n_')?'n':k,a=lerTexto(v.excerto).achados.find(a=>a.k===chave&&a.fonte==='tabela');
   x={...x,valor:t.pct,base:t.base||base,forma:k.startsWith('n_')?k.slice(2):(a?.forma||'total'),v0:String(v.valor).replace('%',''),un0:un};
  }else if(k==='dens'){x.valor=+vir(x.valor);if(!Number.isFinite(x.valor))continue}
  else if(k==='teor'){if(!base)continue;x.valor=base}
  else if(k==='estado'){const f=fold(x.valor);x.valor=/liquid/.test(f)?'líquido':/solid/.test(f)?'sólido':'';if(!x.valor)continue}
  else if(k==='ph')x.valor=txt(x.valor);
  campos[k]=x;
 }
 return {campos,soltos:[],amb:[],avisos};
}
// várias fotografias em JSON: valores diferentes para o mesmo campo não se escolhem
export function juntarFichas(l){
 const r={campos:{},soltos:[],amb:[],avisos:[...new Set(l.flatMap(f=>f.avisos))]};
 for(const f of l)for(const [k,c] of Object.entries(f.campos)){const a=r.campos[k];
  if(!a)r.campos[k]={...c};else if(a.valor!==''&&!mesmoValor(a,c))r.campos[k]={...a,valor:'',estado:'contraditorio',nota:'fotografias com valores diferentes: '+txt(a.valor)+' e '+txt(c.valor)}}
 return r;
}
