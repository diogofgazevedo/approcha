// Cópia de segurança manual (Definições › Dados guardados): exportar tudo e repor sem duplicar nem estragar o que está certo.
// As funções puras (documentos, plano, conferir) são testadas em testes/copia.mjs; o ecrã em testes/copia-app.cjs.

// Coleções de apoio: os registos apontam para elas pelo id. As restantes são registos com data.
const APOIO=new Set(['parcelas','estacoes','produtos','insumos','equipamentos']);
const NOMES={parcelas:'Parcelas',estacoes:'Estações',produtos:'Fitofármacos',insumos:'Adubos e adjuvantes',equipamentos:'Equipamentos',tratamentos:'Tratamentos',calibres:'Calibres',producoes:'Produções',adubacoes:'Adubações',fertirrega:'Fertirrega',regas:'Regas',trabalhos:'Trabalhos',registos:'Observações',entradas:'Stock',orcamentos:'Orçamentos',meteo:'Meteorologia',config:'Definições',sifito:'Catálogo DGAV'};
const DIA=/^\d{4}-\d{2}-\d{2}$/,obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);

// texto igual para conteúdo igual, seja qual for a ordem dos campos; _upd é a hora da última gravação e o id está na chave: não são conteúdo
function canon(x,fora=['_upd','id']){
 if(Array.isArray(x))return'['+x.map(v=>canon(v,[])).join()+']';
 if(obj(x))return'{'+Object.keys(x).filter(k=>!fora.includes(k)&&x[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(x[k],[])).join()+'}';
 return JSON.stringify(x)??'null';
}
export async function soma(docs){
 if(!globalThis.crypto?.subtle)return null;
 const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(docs)));
 return[...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
const contas=docs=>{const n={};for(const d of docs)n[d.colecao]=(n[d.colecao]||0)+1;return n};
export async function empacotar(docs,aviso){
 docs=docs.map(({colecao,id,dados})=>({colecao,id,dados}));
 return{_formato:'approcha-docs',v:2,criada:new Date().toISOString(),documentos:docs.length,colecoes:contas(docs),...(aviso?{aviso}:{}),sha256:await soma(docs),docs};
}

// Os dias soltos das exportações antigas voltam ao documento do mês de onde saíram (_m). Soltos, tapavam para sempre
// os dias que a sincronização grava.
function juntarDias(dias){
 const meses=new Map(),soltos=[];
 for(const x of dias){
  if(x.demo)continue;
  if(!x._m||!x.est||!DIA.test(x.data||'')){soltos.push({colecao:'meteo',id:x.id,dados:x,solto:true});continue}
  const{_m,id,est,data,...d}=x;let m=meses.get(_m);
  if(!m)meses.set(_m,m={id:_m,est,mes:data.slice(0,7),fonte:d.fonte||'Cópia de segurança',dias:{}});
  m.dias[data]=d;
 }
 for(const m of meses.values()){m.dias=Object.fromEntries(Object.entries(m.dias).sort());m.data=Object.keys(m.dias).at(-1)}
 return[...[...meses].map(([id,dados])=>({colecao:'meteo',id,dados})),...soltos];
}
// Lê um ficheiro de qualquer dos formatos: {docs:[…]} (tal como na base) ou o antigo {coleção:[registos]}.
export async function documentos(o){
 if(!obj(o))throw Error('o ficheiro não é uma cópia da AppRocha');
 let docs;const antigo=o._formato!=='approcha-docs';
 if(!antigo){
  if(!Array.isArray(o.docs))throw Error('o ficheiro está incompleto');
  if(o.documentos!=null&&o.documentos!==o.docs.length)throw Error('o ficheiro está incompleto: faltam documentos');
  if(o.sha256){const s=await soma(o.docs);if(s&&s!==o.sha256)throw Error('o conteúdo do ficheiro foi alterado ou está estragado')}
  docs=o.docs.filter(d=>d&&typeof d.colecao==='string'&&d.colecao&&typeof d.id==='string'&&d.id&&obj(d.dados)).map(({colecao,id,dados})=>({colecao,id,dados}));
 }else{
  if(o._formato)throw Error('este ficheiro é de outro tipo');
  if(!Object.keys(o).some(c=>c in NOMES&&Array.isArray(o[c])))throw Error('o ficheiro não é uma cópia da AppRocha');
  docs=[];for(const c of Object.keys(NOMES))if(Array.isArray(o[c])){
   const l=o[c].filter(x=>obj(x)&&typeof x.id==='string'&&x.id);
   docs.push(...(c==='meteo'?juntarDias(l):l.map(x=>({colecao:c,id:x.id,dados:x}))));
  }
 }
 const vistos=new Map();for(const d of docs)vistos.set(d.colecao+'|'+d.id,d);   // o mesmo documento duas vezes no ficheiro: vale o último
 return{docs:[...vistos.values()],antigo,criada:o.criada||null,aviso:o.aviso||null};
}

// troca referências a um id que na base tem outro: 'x' ou 'insumos:x'
const trocar=(v,m)=>typeof v==='string'?m.get(v)||(v.includes(':')&&m.has(v.slice(v.indexOf(':')+1))?v.slice(0,v.indexOf(':')+1)+m.get(v.slice(v.indexOf(':')+1)):v):Array.isArray(v)?v.map(x=>trocar(x,m)):obj(v)?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,k==='id'?x:trocar(x,m)])):v;
const automatico=d=>d.colecao==='config'&&d.id!=='geral';
const norm=s=>String(s||'').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ');

// O que fazer com cada documento do ficheiro perante o que está na base. Nunca apaga nada.
//  criar: não existe · mudar: existe com outro conteúdo (só se repõe se o dono escolher) · dias: meses a completar
export function plano(ficheiro,base){
 const B=new Map(base.map(d=>[d.colecao+'|'+d.id,d.dados])),noF=new Set(ficheiro.map(d=>d.colecao+'|'+d.id));
 const R={criar:[],mudar:[],dias:[],nDias:0,iguais:0,repetidos:0,manter:0,nomes:[]};
 // iguais em tudo menos no id, e que não vêm no ficheiro: o mesmo registo criado outra vez
 const gem=new Map();
 for(const d of base)if(!noF.has(d.colecao+'|'+d.id)&&!['meteo','config','sifito'].includes(d.colecao)){const k=d.colecao+canon(d.dados);gem.has(k)?gem.get(k).push(d.id):gem.set(k,[d.id])}
 const troca=new Map();
 const falta=d=>!B.has(d.colecao+'|'+d.id);
 const gemeo=d=>{const l=gem.get(d.colecao+canon(d.dados));return l?.length?l.shift():null};
 for(const d of ficheiro)if(APOIO.has(d.colecao)&&falta(d)){const g=gemeo(d);if(g)troca.set(d.id,g)}
 const temDGAV=base.some(d=>d.colecao==='sifito'),cobertos=new Set();
 for(const d of base)if(d.colecao==='meteo')for(const k of Object.keys(d.dados.dias||{}))cobertos.add(d.dados.est+'_'+k);
 const porNome=new Map(base.filter(d=>APOIO.has(d.colecao)).map(d=>[d.colecao+'|'+norm(d.dados.nome),d.id]));
 for(const f of ficheiro){
  const k=f.colecao+'|'+f.id,a=B.get(k);
  if(APOIO.has(f.colecao)&&troca.has(f.id)&&a===undefined){R.repetidos++;continue}
  if(f.colecao==='sifito'){if(temDGAV)a!==undefined&&canon(a)===canon(f.dados)?R.iguais++:R.manter++;else R.criar.push(f);continue}   // os blocos são um conjunto: misturar dois meses repetia produtos
  if(f.colecao==='meteo'){
   if(f.dados.demo){R.manter++;continue}
   const fd=f.dados.dias;
   if(a===undefined){
    if(f.solto&&cobertos.has(f.dados.est+'_'+f.dados.data)){R.manter++;continue}
    if(obj(fd))R.nDias+=Object.keys(fd).length;else R.nDias++;
    R.criar.push(f);continue}
   // a sincronização manda nos dias que já existem; só se acrescentam os que faltam
   const novos=obj(fd)&&obj(a.dias)?Object.keys(fd).filter(x=>!(x in a.dias)):[];
   if(novos.length){const dias=Object.fromEntries([...Object.entries(a.dias),...novos.map(x=>[x,fd[x]])].sort());R.nDias+=novos.length;R.dias.push({colecao:'meteo',id:f.id,dados:{...a,dias,data:Object.keys(dias).at(-1)}})}
   else canon(a)===canon(f.dados)?R.iguais++:R.manter++;
   continue}
  const dados=troca.size?trocar(f.dados,troca):f.dados;
  if(a!==undefined){canon(a)===canon(dados)?R.iguais++:automatico(f)?R.manter++:R.mudar.push({colecao:f.colecao,id:f.id,dados});continue}
  if(!APOIO.has(f.colecao)&&f.colecao!=='config'&&gemeo({...f,dados})){R.repetidos++;continue}
  if(APOIO.has(f.colecao)&&norm(dados.nome)&&porNome.has(f.colecao+'|'+norm(dados.nome)))R.nomes.push(dados.nome);
  R.criar.push({colecao:f.colecao,id:f.id,dados});
 }
 // primeiro o que os outros referem: se a ligação cair a meio, nenhum registo fica a apontar para o vazio
 R.criar.sort((x,y)=>APOIO.has(y.colecao)-APOIO.has(x.colecao));
 return R;
}
// depois de repor: tudo o que se escreveu está na base tal e qual?
// soDias: sem base de dados a app só guarda os dias da meteorologia, não os dados do mês, e cada dia fica com a fonte do mês
const comFonte=m=>canon(Object.fromEntries(Object.entries(m?.dias||{}).map(([k,{id,est,data,_m,...v}])=>[k,{...v,fonte:v.fonte||m.fonte}])));
export function conferir(escritos,base,soDias=false){
 const B=new Map(base.map(d=>[d.colecao+'|'+d.id,d.dados]));
 return escritos.filter(d=>{const b=B.get(d.colecao+'|'+d.id);return soDias&&d.colecao==='meteo'&&obj(d.dados.dias)?comFonte(b)!==comFonte(d.dados):!b||canon(b)!==canon(d.dados)}).length;
}

/* ---------- ecrã ---------- */
const carregar=()=>Promise.all([import('./util.js'),import('./dados.js'),import('./main.js')]).then(([u,d,m])=>({...u,...d,...m}));
// sem base de dados (só neste navegador): o que está em memória
const daMemoria=A=>A.COLS.flatMap(c=>c==='meteo'?juntarDias(A.all(c)).map(({solto,...d})=>d):A.all(c).map(x=>({colecao:c,id:x.id,dados:x})));
async function ler(A){return A.DB?.tudo?A.DB.tudo():{docs:daMemoria(A),aviso:null}}

export async function exportar(botao){
 const A=await carregar();botao.disabled=true;
 try{
  A.toast('A juntar todos os documentos…');
  const{docs,aviso}=await ler(A),P=await empacotar(docs,aviso);
  await A.saveFile('pomar-backup-'+A.today()+'.json',JSON.stringify(P),'application/json');
  A.toast(P.documentos+' documentos exportados'+(aviso?' · '+aviso:''));
 }catch(e){console.error(e);A.toast('Não foi possível exportar: '+(e?.message||'erro')+'. Tente outra vez com rede.')}
 finally{botao.disabled=false}
}

export async function repor(texto){
 const A=await carregar(),{$,esc}=A,F=()=>{$('#dlg').close();A.renderCalmo()};
 const cab='<div class="row" style="justify-content:space-between"><h2>Restaurar cópia</h2><button type="button" class="btn sm" id="fx">Fechar</button></div>';
 const mostra=h=>{$('#frm').innerHTML=cab+h;$('#fx').onclick=F;if(!$('#dlg').open)$('#dlg').showModal()};
 mostra('<p class="note">A ler o ficheiro e a comparar com o que está guardado…</p>');
 const erro=t=>mostra(`<p role="alert">${esc(t)}</p><p class="note">Nada foi alterado.</p>`);
 let D,P;
 try{D=await documentos(JSON.parse(texto))}catch(e){return erro('Este ficheiro não serve: '+(e instanceof SyntaxError?'está cortado ou não é um JSON válido':e.message)+'.')}
 try{const b=await ler(A);if(b.aviso)return erro('Para restaurar é preciso rede: só assim se vê o que já existe e se evita repetir registos.');P=plano(D.docs,b.docs)}catch(e){console.error(e);return erro('Não consegui ler o que está guardado. Tente outra vez com rede.')}
 const conta=l=>Object.entries(contas(l)).map(([c,n])=>`<tr><td>${esc(NOMES[c]||c)}</td><td class="n">${n}</td></tr>`).join('');
 // só neste navegador não há catálogo DGAV
 if(!A.DB?.tudo)P.criar=P.criar.filter(d=>A.S[d.colecao]);
 const nada=!P.criar.length&&!P.dias.length;
 mostra(`<p class="note">${D.docs.length} documentos no ficheiro${D.criada?', de '+new Date(D.criada).toLocaleString('pt-PT',{dateStyle:'short',timeStyle:'short'}):D.antigo?' (formato antigo, sem o catálogo DGAV)':''}. Nada é apagado.</p>
  ${D.aviso?`<p class="note">Quando foi feita: ${esc(D.aviso)}.</p>`:''}
  <h3>${nada?'Não falta nada':'O que falta e vai ser criado'}</h3>
  ${P.criar.length?`<table><tbody>${conta(P.criar)}</tbody></table>`:''}
  ${P.dias.length?`<p>${P.dias.length} meses de meteorologia a completar com os dias em falta.</p>`:''}
  <p class="note">${P.iguais} já estão iguais${P.repetidos?` · ${P.repetidos} já existem com outro identificador e não se repetem`:''}${P.manter?` · ${P.manter} da sincronização ficam como estão`:''}.</p>
  ${P.nomes.length?`<p class="note" style="color:var(--warn)">Atenção: já existe outra ficha com o mesmo nome: ${esc(P.nomes.slice(0,6).join(', '))}${P.nomes.length>6?'…':''}.</p>`:''}
  ${P.mudar.length?`<label class="chk" style="display:flex;gap:10px;align-items:flex-start;margin:12px 0"><input type="checkbox" id="rpM" style="width:22px;height:22px;flex:none"> <span>Repor também ${P.mudar.length} ${P.mudar.length>1?'registos que mudaram':'registo que mudou'} desde a cópia. <b>Perde o que lá alterou depois.</b></span></label><details class="vt"><summary>Ver quais</summary><table><tbody>${conta(P.mudar)}</tbody></table></details>`:''}
  <div class="row" style="margin-top:14px"><button type="button" class="btn p" id="rpG"${nada?' disabled':''}>Restaurar</button><button type="button" class="btn" id="rpC">Cancelar</button></div>`);
 $('#rpC').onclick=F;$('#rpM')&&($('#rpM').onchange=e=>$('#rpG').disabled=nada&&!e.target.checked);
 $('#rpG').onclick=async()=>{
  const L=[...P.criar,...P.dias,...($('#rpM')?.checked?P.mudar:[])];let feito=0;
  mostra('<p id="rpT" role="status">A restaurar… não feche a app.</p>');
  try{
   if(A.DB?.importar)await A.DB.importar(L,(i,t)=>{feito=i;$('#rpT')&&($('#rpT').textContent=`A restaurar… ${i} de ${t}`)});
   else{for(const d of L){if(!A.S[d.colecao])continue;if(d.colecao==='meteo')for(const[k,x]of A.expandMeteo([{id:d.id,data:()=>d.dados}]))A.S.meteo.set(k,x);else A.S[d.colecao].set(d.id,{...d.dados,id:d.id})}
    if(!A.saveLocal()){A.renderCalmo();return mostra('<p role="alert">A cópia não cabe neste navegador: os dados estão à vista, mas perdem-se ao fechar a app.</p><p class="note">Entre na conta e restaure lá: a base de dados não tem este limite.</p>')}}
   const mal=conferir(L,(await ler(A)).docs,!A.DB?.tudo);
   mostra(mal?`<p role="alert">${mal} de ${L.length} documentos não ficaram iguais ao ficheiro. Repita a operação.</p>`:`<p><b>${L.length} documentos restaurados</b> e conferidos um a um com o ficheiro.</p>`);
   A.renderCalmo();
  }catch(e){console.error(e);mostra(`<p role="alert">A ligação falhou depois de ${feito} de ${L.length} documentos (${esc(e?.message||e?.code||'erro')}).</p><p class="note">Escolha outra vez o mesmo ficheiro: continua no que falta, sem repetir.</p>`)}
 };
}
