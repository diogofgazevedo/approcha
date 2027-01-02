// Corre os testes por grupos independentes, os mesmos do GitHub (testes.yml). Só dados inventados.
// node testes/grupo.mjs                 os quatro grupos ao mesmo tempo
// node testes/grupo.mjs campo dados     só estes grupos
// node testes/grupo.mjs --so rotulo     só os testes com «rotulo» no nome
// Um teste que falha não esconde os seguintes. Não repete nada sozinho: uma falha é para perceber, não para insistir.
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const RAIZ=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
// «?» no fim: só existe no ramo da solução mista. {db} e {maio}: dados inventados, feitos na hora.
export const GRUPOS={
 // Worker e credenciais, meteorologia, modelos e cálculos, DGAV e privacidade: nada disto abre um navegador
 servicos:['test_copia.py','test_folha.py','test_passagem.py','test_catalogo.py','teste_paginas.py','test_dgav_leitura.py','test_vizinha.py',
  'privacidade.mjs','grupos.mjs','tempo.mjs','push.mjs','partilha.mjs','credenciais.mjs','copia.mjs','estado.mjs','alertas-regas.mjs','parcelas-pendentes.mjs','intervalo.mjs','culturas.mjs','revisao.mjs','epocas.mjs','feridas.mjs','unidades.mjs','rotulo.mjs','catalogo.mjs','ia.mjs','cruzar.mjs','mista.mjs?'],
 // painel, navegação, ditado, sessão simulada, troca de estação e aspeto
 painel:['rapido.js {db}','rapido.js --supabase {db}','rapido.js {maio} 2026-05-15','ditado-app.cjs','diario-35.mjs','dia-a-dia.mjs','troca-app.cjs','leituras.mjs?','ecras.cjs','extremos-ecras.mjs','extremos-frases.mjs','simples.mjs','fase6.mjs'],
 // tratamentos, produtos e autorizações, folha molhada, rótulos, rega, aplicações, balanços e observações
 campo:['revisao-app.cjs','revisao-apv.mjs','intervalo-app.mjs','informar-app.mjs','registo-app.mjs','catalogo-app.mjs','folha-app.cjs','rotulo-app.cjs','alertas-app.cjs','extremos-fichas.mjs'],
 // cópias e restauro, sincronização entre aparelhos e funcionamento sem rede
 dados:['copia-app.cjs','restauro-app.mjs','sincronizar-app.cjs','offline-app.cjs','push-app.cjs','revisao-codex.mjs?','extremos-sinc.mjs','perguntas.mjs']
};
// não são testes: dados inventados, base falsa, este ficheiro e avaliações feitas à mão
export const AUXILIARES=['extremo.mjs','antigo.mjs','dados.mjs','demo.mjs','grupo.mjs','supabase_falso.js','avaliar-fotos.cjs','avaliar-metricas.cjs','avaliar-texto.cjs','tesseract-real.cjs'];

const ambiente=()=>{const e={...process.env};for(const k of Object.keys(e))if(/^(SUPABASE_|EC_|WU_|GITHUB_TOKEN|GH_TOKEN|COPIA_|RELATORIO_|PUSH_)/.test(k))delete e[k];return e};
// Só o código 0 é sucesso: um processo interrompido por um sinal fecha com código null, e isso também é falhar.
const correr=(cmd,args)=>new Promise(r=>{let t='';const p=spawn(cmd,args,{cwd:RAIZ,env:ambiente()});for(const s of[p.stdout,p.stderr])s.on('data',d=>t+=d);p.on('error',e=>r({ok:false,porque:'não arrancou',t:String(e)}));p.on('close',(cod,sinal)=>r({ok:cod===0,porque:sinal?'interrompido por '+sinal:'código '+cod,t}))});
// `lista` só para o ensaio deste ficheiro (testes/grupos.mjs)
export async function grupo(nome,so='',lista=GRUPOS[nome]){
 const tmp=mkdtempSync(path.join(tmpdir(),'approcha-')),falhas=[],t0=Date.now();
 const L=lista.map(x=>x.replace('?','')).filter(x=>existsSync(path.resolve(RAIZ,'testes',x.split(' ')[0]))&&(!so||x.includes(so)));
 if(L.some(x=>x.includes('{')))for(const[d,...a]of[['db'],['maio','2026-05-15']]){const r=await correr('node',['testes/dados.mjs',path.join(tmp,d),...a]);if(!r.ok)throw Error(`dados de teste (${r.porque}): ${r.t}`)}
 for(const x of L){
  const[f,...a]=x.replace('{db}',path.join(tmp,'db')).replace('{maio}',path.join(tmp,'maio')).split(' '),t=Date.now();
  const r=await(f.endsWith('.py')?correr('python3',[path.resolve(RAIZ,'testes',f),...a]):correr('node',[...(f.endsWith('.mjs')?['--test']:[]),path.resolve(RAIZ,'testes',f),...a]));
  console.log(`${r.ok?'ok    ':'FALHOU'} ${nome} · ${x} (${((Date.now()-t)/1000).toFixed(1)} s)${r.ok?'':' · '+r.porque}`);
  if(!r.ok){falhas.push(x);console.log(r.t.split('\n').map(l=>'   | '+l).join('\n'))}
 }
 rmSync(tmp,{recursive:true,force:true});
 console.log(`${nome}: ${L.length-falhas.length} de ${L.length} em ${((Date.now()-t0)/1000).toFixed(0)} s${falhas.length?' · falhou: '+falhas.join(', '):''}`);
 return{n:L.length,falhas};
}
export const saida=R=>R.some(r=>r.falhas.length)?1:0;
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
 const A=process.argv.slice(2),i=A.indexOf('--so'),so=i<0?'':A.splice(i,2)[1],G=A.length?A:Object.keys(GRUPOS);
 const mau=G.find(g=>!GRUPOS[g]);if(mau){console.error('grupo desconhecido: '+mau);process.exit(2)}
 const R=await Promise.all(G.map(g=>grupo(g,so)));
 if(!R.some(r=>r.n)){console.error('nenhum teste corresponde');process.exit(2)}
 process.exit(saida(R));
}
