// Cópia de segurança manual (Definições › Dados guardados): exportar tudo e repor sem duplicar nem estragar o que está certo.
// As funções puras (documentos, plano, conferir) são testadas em testes/copia.mjs; o ecrã em testes/copia-app.cjs.

// Coleções de apoio: os registos apontam para elas pelo id. As restantes são registos com data.
const APOIO=new Set(['parcelas','estacoes','produtos','insumos','equipamentos']);
const NOMES={parcelas:'Parcelas',estacoes:'Estações',produtos:'Fitofármacos',insumos:'Adubos e adjuvantes',equipamentos:'Equipamentos',tratamentos:'Tratamentos',calibres:'Calibres',producoes:'Produções',adubacoes:'Adubações',fertirrega:'Fertirrega',regas:'Regas',trabalhos:'Trabalhos',despesas:'Despesas',ocorrencias:'Ocorrências',maquinas:'Máquinas',fotos:'Fotografias',registos:'Observações',entradas:'Stock',orcamentos:'Orçamentos',pagamentos:'Pagamentos da colheita',meteo:'Meteorologia',config:'Definições',sifito:'Catálogo DGAV'};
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
const contas=docs=>{const n={};for(const d of docs){const c=d.colecao.startsWith('foto:')?'fotos':d.colecao;n[c]=(n[c]||0)+1};return n};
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

// Catálogo DGAV: os blocos de uma edição são um conjunto, e o _meta diz quais são. Cada um traz a sua edição (`ed`;
// as gravadas até dezembro de 2026 não a têm).
//  null: não há catálogo · false: falta-lhe alguma parte
export function catalogoInteiro(docs){
 const l=docs.filter(d=>d.colecao==='sifito');if(!l.length)return null;
 const m=new Map(l.map(d=>[d.id,d.dados])),meta=m.get('_meta'),b=meta?.blocos;
 return !!meta&&(!Array.isArray(b)||b.every(i=>m.has(i)&&m.get(i).ed===meta.ed));
}
// O que fazer com cada documento do ficheiro perante o que está na base. Nunca apaga nada.
//  criar: não existe · mudar: existe com outro conteúdo (só se repõe se o dono escolher) · dias: meses a completar
export function plano(ficheiro,base){
 const B=new Map(base.map(d=>[d.colecao+'|'+d.id,d.dados])),V=new Map(base.map(d=>[d.colecao+'|'+d.id,{versao:d.versao,atualizado:d.atualizado}])),noF=new Set(ficheiro.map(d=>d.colecao+'|'+d.id));
 const R={criar:[],mudar:[],dias:[],nDias:0,iguais:0,repetidos:0,manter:0,nomes:[],catalogo:null};   // cada documento a mudar leva a versão que foi revista
 // iguais em tudo menos no id, e que não vêm no ficheiro: o mesmo registo criado outra vez
 const gem=new Map();
 for(const d of base)if(!noF.has(d.colecao+'|'+d.id)&&!['meteo','config','sifito'].includes(d.colecao)){const k=d.colecao+canon(d.dados);gem.has(k)?gem.get(k).push(d.id):gem.set(k,[d.id])}
 const troca=new Map();
 const falta=d=>!B.has(d.colecao+'|'+d.id);
 const gemeo=d=>{const l=gem.get(d.colecao+canon(d.dados));return l?.length?l.shift():null};
 for(const d of ficheiro)if(APOIO.has(d.colecao)&&falta(d)){const g=gemeo(d);if(g)troca.set(d.id,g)}
 // o que falta ao catálogo só se completa com a mesma edição: tudo o que a base já tem é igual ao do ficheiro
 const cat=ficheiro.filter(d=>d.colecao==='sifito'),catF=new Map(cat.map(d=>[d.id,d.dados])),catB=base.filter(d=>d.colecao==='sifito'),inteiroF=catalogoInteiro(ficheiro),inteiroB=catalogoInteiro(base);
 const mesma=catB.every(d=>catF.has(d.id)&&canon(catF.get(d.id))===canon(d.dados));
 if(cat.length&&!inteiroB&&!(mesma&&inteiroF))R.catalogo=inteiroF?'outra edição':'ficheiro incompleto';
 const cobertos=new Set();
 for(const d of base)if(d.colecao==='meteo')for(const k of Object.keys(d.dados.dias||{}))cobertos.add(d.dados.est+'_'+k);
 const porNome=new Map(base.filter(d=>APOIO.has(d.colecao)).map(d=>[d.colecao+'|'+norm(d.dados.nome),d.id]));
 for(const f of ficheiro){
  const k=f.colecao+'|'+f.id,a=B.get(k);
  if(APOIO.has(f.colecao)&&troca.has(f.id)&&a===undefined){R.repetidos++;continue}
  if(f.colecao==='sifito'){a!==undefined?canon(a)===canon(f.dados)?R.iguais++:R.manter++:mesma&&inteiroF?R.criar.push(f):R.manter++;continue}   // misturar duas edições repetia produtos
  if(f.colecao==='meteo'){
   if(f.dados.demo){R.manter++;continue}
   const fd=f.dados.dias;
   if(a===undefined){
    if(f.solto&&cobertos.has(f.dados.est+'_'+f.dados.data)){R.manter++;continue}
    if(obj(fd))R.nDias+=Object.keys(fd).length;else R.nDias++;
    R.criar.push(f);continue}
   // a sincronização manda nos dias que já existem; só se acrescentam os que faltam
   const novos=obj(fd)&&obj(a.dias)?Object.keys(fd).filter(x=>!(x in a.dias)):[];
   if(novos.length){const dias=Object.fromEntries([...Object.entries(a.dias),...novos.map(x=>[x,fd[x]])].sort());R.nDias+=novos.length;R.dias.push({colecao:'meteo',id:f.id,...V.get(k),dados:{...a,dias,data:Object.keys(dias).at(-1)}})}
   else canon(a)===canon(f.dados)?R.iguais++:R.manter++;
   continue}
  const dados=troca.size?trocar(f.dados,troca):f.dados;
  if(a!==undefined){canon(a)===canon(dados)?R.iguais++:automatico(f)?R.manter++:R.mudar.push({colecao:f.colecao,id:f.id,...V.get(k),dados});continue}
  if(!APOIO.has(f.colecao)&&f.colecao!=='config'&&gemeo({...f,dados})){R.repetidos++;continue}
  if(APOIO.has(f.colecao)&&norm(dados.nome)&&porNome.has(f.colecao+'|'+norm(dados.nome)))R.nomes.push(dados.nome);
  R.criar.push({colecao:f.colecao,id:f.id,dados});
 }
 // primeiro o que os outros referem: se a ligação cair a meio, nenhum registo fica a apontar para o vazio
 R.criar.sort((x,y)=>APOIO.has(y.colecao)-APOIO.has(x.colecao));
 return R;
}
// Dois planos iguais: os mesmos documentos a criar e, a mudar, as mesmas versões.
const marca=P=>JSON.stringify([P.criar.map(d=>[d.colecao,d.id,canon(d.dados)]),[P.dias,P.mudar].map(l=>l.map(d=>[d.colecao,d.id,d.versao??canon(d.dados),d.atualizado])),P.catalogo]);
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
 let D;
 try{D=await documentos(JSON.parse(texto))}catch(e){return erro('Este ficheiro não serve: '+(e instanceof SyntaxError?'está cortado ou não é um JSON válido':e.message)+'.')}
 const comBase=!!A.DB?.restaurar,conta=l=>Object.entries(contas(l)).map(([c,n])=>`<tr><td>${esc(NOMES[c]||c)}</td><td class="n">${n}</td></tr>`).join('');
 // lê o que está guardado agora e compara; null se não conseguiu (e já o disse)
 const planear=async()=>{
  try{const b=await ler(A);if(b.aviso){erro('Para restaurar é preciso rede: só assim se vê o que já existe e se evita repetir registos.');return null}
   const P=plano(D.docs,b.docs);if(!comBase)P.criar=P.criar.filter(d=>A.S[d.colecao]);return P}   // só neste navegador não há catálogo DGAV
  catch(e){console.error(e);erro('Não consegui ler o que está guardado. Tente outra vez com rede.');return null}
 };
 const CAT={'outra edição':'O catálogo DGAV guardado está incompleto e é de outra edição. Não o misturei com o do ficheiro: a atualização mensal repõe-no por inteiro.','ficheiro incompleto':'O catálogo DGAV deste ficheiro está incompleto e não foi usado.'};
 const rever=(P,aviso)=>{
  const nada=!P.criar.length&&!P.dias.length;
  mostra(`${aviso?`<p role="alert"><b>${esc(aviso)}</b></p>`:''}<p class="note">${D.docs.length} documentos no ficheiro${D.criada?', de '+new Date(D.criada).toLocaleString('pt-PT',{dateStyle:'short',timeStyle:'short'}):D.antigo?' (formato antigo, sem o catálogo DGAV)':''}. Nada é apagado.</p>
  ${D.aviso?`<p class="note">Quando foi feita: ${esc(D.aviso)}.</p>`:''}
  <h3>${nada?'Não falta nada':'O que falta e vai ser criado'}</h3>
  ${P.criar.length?`<table><tbody>${conta(P.criar)}</tbody></table>`:''}
  ${P.dias.length?`<p>${P.dias.length} ${P.dias.length>1?"meses":"mês"} de meteorologia a completar com os dias em falta.</p>`:''}
  <p class="note">${P.iguais} já estão iguais${P.repetidos?` · ${P.repetidos} já existem com outro identificador e não se repetem`:''}${P.manter?` · ${P.manter} da sincronização ficam como estão`:''}.</p>
  ${P.catalogo&&comBase?`<p class="note" style="color:var(--warn)">${CAT[P.catalogo]}</p>`:''}
  ${P.nomes.length?`<p class="note" style="color:var(--warn)">Atenção: já existe outra ficha com o mesmo nome: ${esc(P.nomes.slice(0,6).join(', '))}${P.nomes.length>6?'…':''}.</p>`:''}
  ${P.mudar.length?`<label class="chk" style="display:flex;gap:10px;align-items:flex-start;margin:12px 0"><input type="checkbox" id="rpM" style="width:22px;height:22px;flex:none"> <span>Repor também ${P.mudar.length} ${P.mudar.length>1?'registos que mudaram':'registo que mudou'} desde a cópia. <b>Perde o que lá alterou depois.</b></span></label><details class="vt"><summary>Ver quais</summary><table><tbody>${conta(P.mudar)}</tbody></table></details>`:''}
  <div class="row" style="margin-top:14px"><button type="button" class="btn p" id="rpG"${nada?' disabled':''}>Restaurar</button><button type="button" class="btn" id="rpC">Cancelar</button></div>`);
  $('#rpC').onclick=F;$('#rpM')&&($('#rpM').onchange=e=>$('#rpG').disabled=nada&&!e.target.checked);
  $('#rpG').onclick=()=>fazer(P,!!$('#rpM')?.checked);
 };
 const fazer=async(visto,mudar)=>{
  mostra('<p id="rpT" role="status">A confirmar que nada mudou…</p>');
  // o resumo pode ter ficado aberto muito tempo: o que se escreve é o que está à vista, ou pergunta-se outra vez
  const P=await planear();if(!P)return;
  if(marca(P)!==marca(visto))return rever(P,'Os dados mudaram enquanto via este resumo. Nada foi alterado: confirme outra vez.');
  const L=[...P.criar,...P.dias,...(mudar?P.mudar:[])];let feito=0,escritos=L;
  $('#rpT').textContent='A restaurar… não feche a app.';
  try{
   if(comBase){
    const r=await A.DB.restaurar({criar:P.criar,mudar:L.slice(P.criar.length)},(i,t)=>{feito=i;$('#rpT')&&($('#rpT').textContent=`A restaurar… ${i} de ${t}`)});escritos=r.escritos;
    if(r.conflitos.length){const N=await planear(),n=r.conflitos.length;A.renderCalmo();if(N)rever(N,`${escritos.length} documentos restaurados. ${n} ${n>1?'mudaram':'mudou'} noutro lado a meio da operação e ${n>1?'ficaram como estavam':'ficou como estava'}. Reveja o que falta.`);return}
   }else{for(const d of L){if(d.colecao==='meteo')for(const[k,x]of A.expandMeteo([{id:d.id,data:()=>d.dados}]))A.S.meteo.set(k,x);else A.S[d.colecao].set(d.id,{...d.dados,id:d.id})}
    if(!A.saveLocal()){A.renderCalmo();return mostra('<p role="alert">A cópia não cabe neste navegador: os dados estão à vista, mas perdem-se ao fechar a app.</p><p class="note">Entre na conta e restaure lá: a base de dados não tem este limite.</p>')}}
   const agora=(await ler(A)).docs,mal=conferir(escritos,agora,!comBase),semCat=comBase&&D.docs.some(d=>d.colecao==='sifito')&&!catalogoInteiro(agora);
   mostra((mal?`<p role="alert">${mal} de ${L.length} documentos não ficaram iguais ao ficheiro: podem ter sido alterados entretanto. Escolha outra vez o ficheiro para comparar.</p>`:`<p><b>${L.length} documentos restaurados</b> e conferidos um a um com o ficheiro.</p>`)
    +(semCat?`<p role="alert">O catálogo DGAV continua incompleto. ${CAT[P.catalogo]||'Escolha outra vez o mesmo ficheiro.'}</p>`:''));
   A.renderCalmo();
  }catch(e){console.error(e);mostra(`<p role="alert">A ligação falhou depois de ${feito} de ${L.length} documentos (${esc(e?.message||e?.code||'erro')}).</p><p class="note">Escolha outra vez o mesmo ficheiro: continua no que falta, sem repetir.</p>`)}
 };
 const P=await planear();if(P)rever(P);
}
