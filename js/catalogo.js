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
  const doRotulo=f.origem==='rotulo';   // fonte criada a partir de um rótulo fotografado: não tem ligação
  if(!f.id||ids.has(f.id)||!['ES','PT'].includes(f.mercado)||!f.referencia||!f.marca||(!doRotulo&&!String(f.url||'').startsWith('https://')))throw Error('Fonte inválida '+f.id);
  ids.add(f.id);
  for(const t of f.teores||[])if(!Number.isFinite(t.percentagem)||t.percentagem<0||t.percentagem>100||!t.nutriente)throw Error('Teor inválido '+f.id);
  return {...f,rever:nutrientesARever(f),estadoImportacao:'pendente',chavePesquisa:normalizar(f.referencia)};
 });
}
// ---- teores: o que conta e o que é uma fração ---------------------------------
export const teoresAtivos=f=>(f.teores||[]).filter(t=>t.estado!=='rejeitado');
const FRACAO=/nitric|amoniac|ureic|organic|soluble|soluvel|hidrosoluble|quelad|citrato|complexad/;
export const formaObs=o=>{const t=normalizar(o.indicacao);return /\btotal\b/.test(t)?'total':FRACAO.test(t)?'fracao':'?'};
// Valores a usar para um nutriente: os validados/corrigidos; senão os que não são frações; senão todos.
export function valoresNutriente(f,n){
 const obs=teoresAtivos(f).filter(t=>t.nutriente===n);
 const val=obs.filter(t=>t.estado==='validado'||t.estado==='corrigido');
 const pool=val.length?val:obs.some(o=>formaObs(o)!=='fracao')?obs.filter(o=>formaObs(o)!=='fracao'):obs;
 return {obs:pool,valores:[...new Set(pool.map(o=>o.percentagem))],validado:val.length>0};
}
// Por rever = valores diferentes para o mesmo nutriente que o utilizador ainda não resolveu (validando ou corrigindo um).
export function nutrientesARever(f){
 const ativos=teoresAtivos(f),por=new Set(ativos.map(t=>t.nutriente));
 return [...por].filter(n=>{const o=ativos.filter(t=>t.nutriente===n),v=o.filter(t=>t.estado==='validado'||t.estado==='corrigido');
  return new Set((v.length?v:o).map(t=>t.percentagem)).size>1});
}
// Formulação deduzida do nome (líquido/sólido); null se o nome não o diz.
export function formulacao(f){
 const t=' '+normalizar(f.referencia)+' ';
 if(/ (liquid[oa]?|sl|sc|solucion|suspension|fluid[oa]?) /.test(t))return 'líquido';
 if(/ (granulad[oa]?|polvo|wg|sg|cristal(es)?|microgranulad[oa]?|solid[oa]?) /.test(t))return 'sólido';
 return null;
}

// ---- correspondência com o texto de um rótulo ------------------------------
// Códigos do catálogo ↔ campos da ficha. Mg e S (elementos) NÃO são MgO nem SO3.
export const NUT_FICHA={N:'n',P2O5:'p',K2O:'k',CaO:'ca',MgO:'mg',SO3:'so3',B:'b',Cu:'cu',Fe:'fe',Mn:'mn',Mo:'mo',Zn:'zn'};
const NUT_COD=Object.fromEntries(Object.entries(NUT_FICHA).map(([c,k])=>[k,c]));
const perto=(a,b)=>Math.abs(a-b)<=.01+.005*Math.max(Math.abs(a),Math.abs(b));

// Compara os teores totais lidos no rótulo (campos da ficha → %) com as observações da fonte. As observações
// do catálogo não têm base (m/m ou m/v): se o rótulo é m/v, compara-se também o valor convertido com a densidade
// do próprio rótulo; sem densidade a comparação é incerta (`incerto`) e conta menos. Frações (nítrico,
// solúvel…) não se comparam com o total quando a fonte tem também valores que não são frações.
export function comparar(teoresRotulo,fonte,{base,dens}={}){
 const cods=new Set(teoresAtivos(fonte).map(t=>t.nutriente));
 for(const k of Object.keys(teoresRotulo||{}))if(NUT_COD[k])cods.add(NUT_COD[k]);
 const d=Number(dens)>0?Number(dens):null;
 return [...cods].map(n=>{
  const {obs,valores:vals,validado}=valoresNutriente(fonte,n),k=NUT_FICHA[n],r=k?teoresRotulo?.[k]:undefined;
  const mv=base==='m/v',conv=mv&&d&&r!=null?r/d:null;
  const bate=r!=null&&vals.some(v=>perto(v,r)||(conv!=null&&perto(v,conv)));
  const incerto=mv&&!d;
  const estado=r==null?'so_catalogo':!vals.length?'so_rotulo':bate?(vals.length>1?'igual_entre_varios':'igual'):'diferente';
  return {nutriente:n,campo:k||null,rotulo:r??null,catalogo:vals,rever:vals.length>1&&!validado,validado,estado,incerto,
   convertido:estado.startsWith('igual')&&conv!=null&&!vals.some(v=>perto(v,r))?conv:null,
   fracoesIgnoradas:teoresAtivos(fonte).filter(t=>t.nutriente===n).length>obs.length,
   indicacoes:obs.map(o=>({localizacao:o.localizacao,indicacao:o.indicacao}))};
 }).sort((a,b)=>a.nutriente.localeCompare(b.nutriente));
}
const pesoCmp=c=>c.estado.startsWith('igual')?(c.incerto?.5:1):c.estado==='diferente'?-(c.incerto?.25:1):0;

// Candidatos para o texto reconhecido (todas as fotografias juntas). A pesquisa por palavras é só uma
// primeira seleção: `peso` é a fração do nome da fonte encontrada no texto, não uma probabilidade.
// Nunca se escolhe por semelhança de nutrientes: sem palavras do nome em comum não há candidato.
// Critério secundário, a composição: teores totais compatíveis (com base e densidade do rótulo) somam,
// diferentes subtraem, e uma formulação diferente (líquido/sólido) penaliza, sem excluir.
// Ordem: peso do nome, composição, fabricante no texto, mercado PT, nome mais específico (213-S antes de 213).
// `marca` e `mercado` (opcionais) filtram por correspondência exata; `marcaPista` só ordena.
export function sugerir(fontes,texto,{marca,mercado,limite=5,teores,marcaPista,base,dens,estado,incluirRejeitadas=false}={}){
 const T=normalizar(texto),palavras=new Set(T.split(' ').filter(Boolean));
 if(!palavras.size)return [];
 const pista=normalizar(marcaPista);
 return fontes.flatMap(f=>{
  if(f.revisao==='rejeitada'&&!incluirRejeitadas)return [];
  if(marca&&normalizar(marca)!==normalizar(f.marca)||mercado&&mercado!==f.mercado)return [];
  const chave=f.chavePesquisa??normalizar(f.referencia),termos=[...new Set(chave.split(' ').filter(Boolean))];
  if(!termos.some(t=>t.length>=3&&/[a-z]/.test(t)&&palavras.has(t)))return [];
  const comuns=termos.filter(t=>palavras.has(t)).length,peso=comuns/termos.length;
  if(peso<.5)return [];
  const cmp=teores?comparar(teores,f,{base,dens}).filter(c=>c.rotulo!=null&&c.catalogo.length):[];
  const form=formulacao(f),formDif=!!(estado&&form&&normalizar(estado)!==normalizar(form));
  const compat=cmp.reduce((n,c)=>n+pesoCmp(c),0)-(formDif?.5:0);
  const m=normalizar(f.marca),marcaNoTexto=m&&(pista===m||(` ${T} `).includes(` ${m} `))?1:0;
  return [{fonte:f,comuns,peso,compat,formulacaoDiferente:formDif,marcaNoTexto,especifico:termos.length}];
 }).sort((a,b)=>b.peso-a.peso||b.compat-a.compat||b.marcaNoTexto-a.marcaNoTexto||(b.fonte.mercado==='PT')-(a.fonte.mercado==='PT')||b.especifico-a.especifico||b.comuns-a.comuns||a.fonte.id.localeCompare(b.fonte.id)).slice(0,limite);
}

// Teor a sugerir para um campo da ficha a partir da fonte: só com um único valor para o nutriente.
// Vários valores distintos (frações, variantes) não se escolhem nem se somam: ficam para o utilizador.
export function teorDaFonte(fonte,campo){
 const n=NUT_COD[campo];if(!n)return null;
 const {obs,valores:vals,validado}=valoresNutriente(fonte,n);
 const todas=teoresAtivos(fonte).filter(t=>t.nutriente===n);
 if(!todas.length)return null;
 const o=obs[0],ref=`${fonte.marca} · ${fonte.referencia} (${fonte.mercado}) ${o.localizacao||''}`.trim();
 const todosVals=[...new Set((validado?obs:todas).map(x=>x.percentagem))];
 return todosVals.length===1?{valor:todosVals[0],estado:'duvidoso',orig:o.indicacao,nota:(validado?'validado no catálogo, ':'do catálogo, ')+'a confirmar no rótulo — '+ref}
  :{valor:'',estado:'contraditorio',orig:todas.map(x=>x.indicacao).join(' | '),nota:'o catálogo tem valores diferentes ('+todosVals.join(' / ')+'): escolha à mão — '+ref,varios:todosVals};
}

// ---- gestão: validar, corrigir e rejeitar, com histórico ---------------------------
export const NUTRIENTES=['N','P2O5','K2O','CaO','MgO','SO3','B','Cu','Fe','Mn','Mo','Zn','Mg','S'];
// Devolve um documento novo (o original não muda) com a ação aplicada e registada em `historico`.
// Qualquer ação marca o documento com `revisao`, e por isso uma nova importação já não lhe mexe.
export function aplicarAcao(doc,a,quando=new Date().toISOString()){
 const d={...doc,teores:(doc.teores||[]).map(t=>({...t})),historico:[...(doc.historico||[])]};
 const reg=(acao,campo,de,para,nota)=>d.historico.push({quando,acao,campo,de:de??null,para:para??null,nota:nota||a.nota||''});
 if(a.tipo==='fonte'){
  if(a.op==='validar'){reg('validar','fonte',d.revisao||'pendente','validada');d.revisao='validada'}
  else if(a.op==='rejeitar'){reg('rejeitar','fonte',d.revisao||'pendente','rejeitada');d.revisao='rejeitada'}
  else if(a.op==='reabrir'){reg('reabrir','fonte',d.revisao||'pendente','pendente');delete d.revisao}
  else if(a.op==='corrigir'){
   if(!['referencia','marca','mercado','tipo'].includes(a.campo))throw Error('Campo não corrigível');
   const v=String(a.valor??'').trim();
   if(!v||(a.campo==='mercado'&&!['ES','PT'].includes(v)))throw Error('Valor inválido');
   reg('corrigir',a.campo,d[a.campo],v);d[a.campo]=v;d.revisao=d.revisao||'em revisão';
  }else throw Error('Ação desconhecida');
 }else if(a.tipo==='teor'){
  const t=d.teores[a.idx];if(!t)throw Error('Teor inexistente');
  const nome=`teor ${t.nutriente} #${a.idx}`;
  if(a.op==='validar'){reg('validar',nome,t.estado||'pendente','validado');t.estado='validado'}
  else if(a.op==='rejeitar'){reg('rejeitar',nome,t.estado||'pendente','rejeitado');t.estado='rejeitado'}
  else if(a.op==='corrigir'){
   const v=Number(String(a.valor).replace(',','.'));
   if(a.valor===''||a.valor==null||!Number.isFinite(v)||v<0||v>100)throw Error('Valor inválido');
   if(a.nutriente&&a.nutriente!==t.nutriente){if(!NUTRIENTES.includes(a.nutriente))throw Error('Nutriente inválido');reg('corrigir',nome+' nutriente',t.nutriente,a.nutriente);t.nutriente=a.nutriente}
   if(v!==t.percentagem){if(t.percentagemOriginal===undefined)t.percentagemOriginal=t.percentagem;reg('corrigir',nome,t.percentagem,v);t.percentagem=v}
   t.estado='corrigido';
  }else throw Error('Ação desconhecida');
  d.revisao=d.revisao||'em revisão';
 }else throw Error('Ação desconhecida');
 d.rever=nutrientesARever(d);
 return d;
}
export const estadoValidacao=f=>f.revisao||'pendente';

// ---- equivalentes pela composição ----------------------------------------------
// Semelhança = 1 − Σ|a−b| / Σ max(a,b) sobre os nutrientes (0 a 1, sem escala própria: 6-3-10 contra 6-3-10 = 1).
// Um nutriente ausente numa fonte não é zero: conta como «sem dado» e reduz a cobertura; vários valores
// por rever num nutriente tiram-no da comparação e ficam assinalados. Respeita a base: só se compara
// % m/v com m/m se houver densidade; no catálogo a base não vem indicada e o aviso fica no resultado.
export function equivalentes(fontes,alvo,{base,dens,limite=8,soAlvo=true,excluir}={}){
 const cods=Object.keys(alvo||{}).filter(n=>alvo[n]!=null&&Number.isFinite(+alvo[n]));
 if(!cods.length)return [];
 const d=Number(dens)>0?Number(dens):null;
 return fontes.flatMap(f=>{
  if(f.id===excluir||f.revisao==='rejeitada')return [];
  const dif=[];let soma=0,max=0,achados=0,usados=0;
  const universo=soAlvo?cods:[...new Set([...cods,...teoresAtivos(f).map(t=>t.nutriente)])];
  for(const n of universo){
   const a=alvo[n]==null?null:+alvo[n],v=valoresNutriente(f,n);
   if(!v.valores.length){if(a!=null)dif.push({nutriente:n,alvo:a,fonte:null,delta:null,estado:'so_alvo'});continue}
   if(v.valores.length>1&&!v.validado){dif.push({nutriente:n,alvo:a,fonte:null,delta:null,estado:'ambiguo',valores:v.valores});continue}
   const b=v.valores[0],aa=a??0;
   soma+=Math.abs(aa-b);max+=Math.max(aa,b);
   if(a!=null){achados++;usados++}
   dif.push({nutriente:n,alvo:a,fonte:b,delta:Math.round((b-aa)*1e6)/1e6,estado:a==null?'so_fonte':Math.abs(b-aa)<=.01+.005*Math.max(aa,b)?'igual':b>aa?'maior':'menor'});
  }
  if(!achados)return [];
  const cobertura=achados/cods.length,sim=max>0?1-soma/max:1;
  const aviso=f.propria?(f.base&&base&&f.base!==base&&!(d)?'bases diferentes (m/m e m/v): sem densidade a comparação é incerta':''):(base==='m/v'&&!d?'teor do rótulo em m/v sem densidade; o catálogo não indica a base':'o catálogo não indica a base (m/m ou m/v)');
  return [{fonte:f,similaridade:Math.max(0,sim),cobertura,pontuacao:Math.max(0,sim)*cobertura,diferencas:dif,aviso}];
 }).sort((a,b)=>b.pontuacao-a.pontuacao||b.cobertura-a.cobertura||a.fonte.id.localeCompare(b.fonte.id)).slice(0,limite);
}
// Um adubo da base do utilizador, como se fosse uma fonte (para o comparar com o catálogo e entre si).
export function fichaParaFonte(ins){
 const teores=Object.entries(NUT_FICHA).filter(([,k])=>ins[k]!=null&&ins[k]!=='').map(([c,k])=>({nutriente:c,percentagem:Number(ins[k]),localizacao:'ficha',indicacao:ins.comp||''})).filter(t=>Number.isFinite(t.percentagem));
 return {id:'ins:'+ins.id,referencia:ins.nome,marca:ins.fab||'A sua base',mercado:'PT',url:null,teores,propria:true,base:ins.teor||null,chavePesquisa:normalizar(ins.nome)};
}
export const alvoDeFicha=ins=>Object.fromEntries(Object.entries(NUT_FICHA).filter(([,k])=>ins[k]!=null&&ins[k]!==''&&Number.isFinite(Number(ins[k]))).map(([c,k])=>[c,Number(ins[k])]));

// ---- enriquecer o catálogo com um rótulo confirmado ---------------------------------
// `dados`: {nome, marca, mercado, catId, teores:[{campo,valor,orig}], base, quando}. Nunca duplica: usa a fonte
// escolhida, ou a que tem o mesmo nome e marca, ou cria uma só com um id determinístico. Não guarda imagens.
export function enriquecer(docs,{nome,marca,mercado,catId,teores,base,quando}){
 const nm=normalizar(nome),mc=normalizar(marca);
 const todos=[...docs.values()];
 let ex=catId&&docs.get(catId)||todos.find(d=>normalizar(d.referencia)===nm&&(!mc||normalizar(d.marca)===mc||!d.marca));
 const novo=!ex;
 if(novo){
  if(!nome||!['ES','PT'].includes(mercado))throw Error('Indique o nome e o mercado da edição do rótulo');
  const id='rotulo-'+hashFonte({id:'',marca:mc,referencia:nm,mercado}) ;
  ex=docs.get(id)||{id,marca:marca||'Sem marca indicada',mercado,referencia:nome,tipo:'rótulo fotografado',url:null,pagina_origem:null,consulta:String(quando).slice(0,10),estado:'dados do rótulo confirmados pelo utilizador',menciona_pomoideas:0,via_indicada:null,origem:'rotulo',teores:[],historico:[]};
 }
 const d={...ex,teores:(ex.teores||[]).map(t=>({...t})),historico:[...(ex.historico||[])]};
 const reg=(acao,campo,de,para,nota)=>d.historico.push({quando,acao,campo,de:de??null,para:para??null,nota:nota||''});
 const res={novo:novo&&!docs.get(d.id),confirmados:0,acrescentados:0,diferentes:0};
 for(const {campo,valor,orig} of teores||[]){
  const n=NUT_COD[campo];if(!n||!Number.isFinite(valor))continue;
  const ativos=d.teores.map((t,i)=>[t,i]).filter(([t])=>t.nutriente===n&&t.estado!=='rejeitado');
  const igual=ativos.find(([t])=>perto(t.percentagem,valor));
  if(igual){const [t,i]=igual;if(t.estado!=='validado'&&t.estado!=='corrigido'){t.estado='validado';reg('validar',`teor ${n} #${i}`,'pendente','validado','confirmado por rótulo fotografado');res.confirmados++}}
  else{
   d.teores.push({nutriente:n,percentagem:valor,localizacao:'rótulo',indicacao:orig||'',origem:'rotulo',base:base||null,estado:'validado'});
   reg('acrescentar',`teor ${n} #${d.teores.length-1}`,null,valor,ativos.length?'valor do rótulo diferente do catálogo ('+ativos.map(([t])=>t.percentagem).join(' / ')+'): fica como validado e as observações anteriores mantêm-se':'');
   res[ativos.length?'diferentes':'acrescentados']++;
  }
 }
 if(!res.novo&&!res.confirmados&&!res.acrescentados&&!res.diferentes)return {...res,doc:ex,alterado:false};
 d.revisao=d.revisao==='rejeitada'?'rejeitada':(novo?'validada':d.revisao||'em revisão');
 if(res.novo)reg('criar','fonte',null,d.referencia,'a partir de rótulo fotografado (sem imagens)');
 d.rever=nutrientesARever(d);
 return {...res,doc:d,alterado:true};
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
  if(ex.revisao||(ex.historico||[]).length){preservados.push({id:p.id,motivo:'editada ou validada pelo utilizador'});continue}   // mesmo depois de «voltar a por rever»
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
