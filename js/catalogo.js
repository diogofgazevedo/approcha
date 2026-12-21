// Catálogo de fertilizantes (fontes documentais de COMPO EXPERT, TIMAC AGRO, Fertinagro e Asfertglobal).
// Módulo puro: sem DOM, sem rede e sem base de dados. Uma «fonte» é um documento (ficha técnica) e não um
// produto: nunca se junta nem se funde por semelhança. Os teores são observações por rever, em %, sem base
// (p/p, p/v) nem conversão; um nutriente ausente não é zero (só um 0 escrito na fonte é zero).
export function normalizar(s){
 return String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[®™]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}

// Valida e prepara as fontes. `rever` = nutrientes com valores distintos na mesma fonte (frações, variantes ou erros).
export function preparar({fontes}){
 const ids=new Set();
 return fontes.map(f=>{
  if(!f.id||ids.has(f.id)||!['ES','PT'].includes(f.mercado)||!f.referencia||!f.marca||!String(f.url||'').startsWith('https://'))throw Error('Fonte inválida '+f.id);
  ids.add(f.id);
  const grupos=new Map();
  for(const t of f.teores||[]){
   if(!Number.isFinite(t.percentagem)||t.percentagem<0||t.percentagem>100||!t.nutriente)throw Error('Teor inválido '+f.id);
   if(!grupos.has(t.nutriente))grupos.set(t.nutriente,new Set());
   grupos.get(t.nutriente).add(t.percentagem);
  }
  const rever=[...grupos].filter(([,v])=>v.size>1).map(([n])=>n);
  return {...f,rever,estadoImportacao:'pendente',chavePesquisa:normalizar(f.referencia)};
 });
}

// ---- correspondência com o texto de um rótulo ------------------------------
// Códigos do catálogo ↔ campos da ficha. Mg e S (elementos) NÃO são MgO nem SO3.
export const NUT_FICHA={N:'n',P2O5:'p',K2O:'k',CaO:'ca',MgO:'mg',SO3:'so3',B:'b',Cu:'cu',Fe:'fe',Mn:'mn',Mo:'mo',Zn:'zn'};
const NUT_COD=Object.fromEntries(Object.entries(NUT_FICHA).map(([c,k])=>[k,c]));
const perto=(a,b)=>Math.abs(a-b)<=.01+.005*Math.max(Math.abs(a),Math.abs(b));

// Compara os teores lidos no rótulo (campos da ficha → %) com as observações da fonte.
export function comparar(teoresRotulo,fonte){
 const por=new Map();
 for(const t of fonte.teores||[]){if(!por.has(t.nutriente))por.set(t.nutriente,[]);por.get(t.nutriente).push(t)}
 const cods=new Set(por.keys());
 for(const k of Object.keys(teoresRotulo||{}))if(NUT_COD[k])cods.add(NUT_COD[k]);
 return [...cods].map(n=>{
  const obs=por.get(n)||[],vals=[...new Set(obs.map(o=>o.percentagem))],k=NUT_FICHA[n],r=k?teoresRotulo?.[k]:undefined;
  const estado=r==null?'so_catalogo':!obs.length?'so_rotulo':vals.some(v=>perto(v,r))?(vals.length>1?'igual_entre_varios':'igual'):'diferente';
  return {nutriente:n,campo:k||null,rotulo:r??null,catalogo:vals,rever:vals.length>1,estado,indicacoes:obs.map(o=>({localizacao:o.localizacao,indicacao:o.indicacao}))};
 }).sort((a,b)=>a.nutriente.localeCompare(b.nutriente));
}

// Candidatos para o texto reconhecido (todas as fotografias juntas). A pesquisa por palavras é só uma
// primeira seleção: `peso` é a fração do nome da fonte encontrada no texto, não uma probabilidade.
// Nunca se escolhe por semelhança de nutrientes: sem palavras do nome em comum não há candidato.
// Ordem: peso, teores compatíveis, fabricante no texto, mercado PT, nome mais específico (213-S antes de 213).
// `marca` e `mercado` (opcionais) filtram por correspondência exata; `marcaPista` só ordena.
export function sugerir(fontes,texto,{marca,mercado,limite=5,teores,marcaPista}={}){
 const T=normalizar(texto),palavras=new Set(T.split(' ').filter(Boolean));
 if(!palavras.size)return [];
 const pista=normalizar(marcaPista);
 return fontes.flatMap(f=>{
  if(marca&&normalizar(marca)!==normalizar(f.marca)||mercado&&mercado!==f.mercado)return [];
  const chave=f.chavePesquisa??normalizar(f.referencia),termos=[...new Set(chave.split(' ').filter(Boolean))];
  if(!termos.some(t=>t.length>=3&&/[a-z]/.test(t)&&palavras.has(t)))return [];
  const comuns=termos.filter(t=>palavras.has(t)).length,peso=comuns/termos.length;
  if(peso<.5)return [];
  const cmp=teores?comparar(teores,f).filter(c=>c.rotulo!=null&&c.catalogo.length):[];
  const compat=cmp.filter(c=>c.estado.startsWith('igual')).length-cmp.filter(c=>c.estado==='diferente').length;
  const m=normalizar(f.marca),marcaNoTexto=m&&(pista===m||(` ${T} `).includes(` ${m} `))?1:0;
  return [{fonte:f,comuns,peso,compat,marcaNoTexto,especifico:termos.length}];
 }).sort((a,b)=>b.peso-a.peso||b.compat-a.compat||b.marcaNoTexto-a.marcaNoTexto||(b.fonte.mercado==='PT')-(a.fonte.mercado==='PT')||b.especifico-a.especifico||b.comuns-a.comuns||a.fonte.id.localeCompare(b.fonte.id)).slice(0,limite);
}

// Teor a sugerir para um campo da ficha a partir da fonte: só com um único valor para o nutriente.
// Vários valores distintos (frações, variantes) não se escolhem nem se somam: ficam para o utilizador.
export function teorDaFonte(fonte,campo){
 const n=NUT_COD[campo];if(!n)return null;
 const obs=(fonte.teores||[]).filter(t=>t.nutriente===n);
 if(!obs.length)return null;
 const vals=[...new Set(obs.map(o=>o.percentagem))];
 const o=obs[0],ref=`${fonte.marca} · ${fonte.referencia} (${fonte.mercado}) ${o.localizacao||''}`.trim();
 return vals.length===1?{valor:vals[0],estado:'duvidoso',orig:o.indicacao,nota:'do catálogo, a confirmar no rótulo — '+ref}
  :{valor:'',estado:'contraditorio',orig:obs.map(x=>x.indicacao).join(' | '),nota:'o catálogo tem valores diferentes ('+vals.join(' / ')+'): escolha à mão — '+ref,varios:vals};
}

// ---- importação para a base de dados (plano puro, idempotente) -----------------
const CAMPOS=['id','marca','mercado','referencia','tipo','url','pagina_origem','consulta','estado','menciona_pomoideas','via_indicada','teores'];
const estavel=v=>Array.isArray(v)?'['+v.map(estavel).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+estavel(v[k])).join(',')+'}':JSON.stringify(v??null);
export function hashFonte(f){
 const s=estavel(Object.fromEntries(CAMPOS.map(c=>[c,f[c]])));let h=2166136261;
 for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}
 return h.toString(16).padStart(8,'0');
}
// existentes: Map id → documento já na base. Devolve o que há a fazer, sem escrever nada.
// Um documento com `revisao` (validado ou rejeitado pelo utilizador) nunca é alterado.
export function planear(fontes,existentes,{lote,quando}={}){
 const novos=[],atualizar=[],iguais=[],preservados=[],repetidos=[],invalidos=[];
 const porUrl=new Map([...existentes.values()].map(d=>[d.url,d.id]));
 for(const f of fontes){
  let p;try{[p]=preparar({fontes:[f]})}catch(e){invalidos.push({id:f?.id,motivo:e.message});continue}
  const dono=porUrl.get(p.url);
  if(dono&&dono!==p.id){repetidos.push({id:p.id,igualA:dono,url:p.url});continue}
  porUrl.set(p.url,p.id);
  const h=hashFonte(p),ex=existentes.get(p.id);
  const doc={...Object.fromEntries(CAMPOS.map(c=>[c,p[c]??null])),rever:p.rever,estadoImportacao:'pendente',hash:h,v:1,lote,importadoEm:quando};
  if(!ex){novos.push(doc);continue}
  if(ex.revisao){preservados.push({id:p.id,motivo:'validada pelo utilizador'});continue}
  if(ex.hash===h){iguais.push(p.id);continue}
  const {anterior,...antes}=ex;
  atualizar.push({...doc,v:(ex.v||1)+1,anterior:antes});
 }
 const final=[...existentes.values()].filter(d=>!atualizar.some(a=>a.id===d.id)).concat(novos,atualizar);
 return {novos,atualizar,iguais,preservados,repetidos,invalidos,pendentes:final.filter(d=>d.estadoImportacao==='pendente').length};
}
// Grava por lotes; se um falhar, repõe o que já tinha escrito neste lote (reversão) e repete o erro.
export async function aplicar(plano,{escrever,apagar,tamanho=20}){
 const feitos=[];
 const todos=[...plano.novos,...plano.atualizar];
 try{
  for(let i=0;i<todos.length;i+=tamanho){const l=todos.slice(i,i+tamanho);await escrever(l);feitos.push(...l)}
 }catch(e){
  await reverterDocs(feitos,{escrever,apagar});throw e;
 }
 return todos.length;
}
// Desfaz um lote: o que foi criado apaga-se; o que foi atualizado volta à versão anterior.
export async function reverterDocs(docs,{escrever,apagar}){
 const repor=[],apag=[];
 for(const d of docs){const antes=d.anterior;if(antes)repor.push(antes);else apag.push(d.id)}
 for(let i=0;i<repor.length;i+=20)await escrever(repor.slice(i,i+20));
 for(const id of apag)await apagar(id);
 return {repostos:repor.length,apagados:apag.length};
}
export const ultimoLote=docs=>{const l=docs.filter(d=>d.lote).sort((a,b)=>String(b.importadoEm).localeCompare(String(a.importadoEm)))[0];return l?l.lote:null};
