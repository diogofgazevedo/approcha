// Ensaio independente: Workers AI (Moondream) pela API REST. Não faz parte da app, não publica nenhum Worker.
// Credenciais SÓ por variáveis de ambiente (nunca no código, em ficheiros ou no chat):
//   CF_ACCOUNT_ID, CF_API_TOKEN (token com permissão «Workers AI»).
// Opcionais: CF_MODELO (por omissão @cf/moondream/moondream3.1-9B-A2B), CF_FORMATO (prompt|messages; por omissão
// prompt), CF_NEURONS_MAX (por omissão 7000: pára antes de gastar a quota diária gratuita de 10 000), CF_API_BASE.
// ATENÇÃO: o esquema de entrada/saída não foi confirmado na documentação (host não acessível a partir da sessão):
// ajuste `corpo()` e `texto()` se a API responder com erro de formato.
// Uso: node testes/ensaios/cloudflare-moondream.mjs <pasta-fotos> <pasta-saida> [--so=01,02]
// A saída (NN.txt, tempos.json, uso.json) avalia-se com testes/avaliar-texto.cjs + avaliar-metricas.cjs.
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
const [,, fotos, saida, ...flags]=process.argv;
if(!fotos||!saida){console.error('Uso: node cloudflare-moondream.mjs <fotos> <saida> [--so=01,02]');process.exit(2)}
const {CF_ACCOUNT_ID:conta,CF_API_TOKEN:token,CF_MODELO:modelo='@cf/moondream/moondream3.1-9B-A2B',CF_FORMATO:formato='prompt',CF_API_BASE:base='https://api.cloudflare.com/client/v4'}=process.env;
const max=+(process.env.CF_NEURONS_MAX||7000),so=(flags.find(f=>f.startsWith('--so='))||'').slice(5).split(',').filter(Boolean);
if(!conta||!token){console.error('Defina CF_ACCOUNT_ID e CF_API_TOKEN como variáveis de ambiente (não são pedidas nem guardadas).');process.exit(2)}
const PROMPT='Transcreva fielmente o texto deste rótulo de fertilizante, linha a linha, incluindo o nome do produto, o fabricante e a tabela de composição com cada nutriente seguido do seu valor e unidade (por exemplo «Azoto (N) total: 6 %»). Não interprete nem corrija valores. Se uma linha for ilegível, escreva «[ilegível]». Responda só com o texto.';
// imagem reduzida a ~1500 px, JPEG sem metadados (PIL via python3 -I); a fotografia só existe em memória
function reduz(ficheiro){
 try{return execFileSync('python3',['-I','-c',`import sys,io
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB');s=1500/max(im.size)
if s<1:im=im.resize((round(im.width*s),round(im.height*s)))
b=io.BytesIO();im.save(b,'JPEG',quality=85);sys.stdout.buffer.write(b.getvalue())`,ficheiro],{maxBuffer:1<<26})}catch{return fs.readFileSync(ficheiro)}
}
const corpo=b64=>formato==='messages'
 ?{messages:[{role:'user',content:[{type:'text',text:PROMPT},{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+b64}}]}],max_tokens:900}
 :{prompt:PROMPT,image:b64,max_tokens:900};
const texto=r=>typeof r==='string'?r:r?.response??r?.description??r?.text??r?.choices?.[0]?.message?.content??'';
const neurons=u=>u?(u.prompt_tokens??u.input_tokens??0)*0.0273+(u.completion_tokens??u.output_tokens??0)*0.0909:0;   // 0,30 e 1,00 $/M tokens ÷ 0,011 $/1000 Neurons
fs.mkdirSync(saida,{recursive:true});
const tempos={},uso={neuronsEstimados:0,pedidos:0,falhas:0,porFoto:{}};
for(const f of fs.readdirSync(fotos).filter(f=>/\.jpe?g$/i.test(f)).sort()){
 const k=f.slice(0,-4);if(so.length&&!so.includes(k))continue;
 if(uso.neuronsEstimados>=max){console.error('Limite de segurança de Neurons atingido ('+Math.round(uso.neuronsEstimados)+'): a parar.');break}
 const t0=Date.now();let txt='',u=null,err='';
 try{
  const b64=reduz(path.join(fotos,f)).toString('base64');
  const r=await fetch(`${base}/accounts/${conta}/ai/run/${modelo}`,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(corpo(b64))});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||j.success===false)err=(j.errors?.[0]?.message||'HTTP '+r.status).slice(0,160);
  else{txt=texto(j.result);u=j.result?.usage||j.usage||null}
 }catch(e){err=String(e.message||e).slice(0,160)}
 tempos[k]=Date.now()-t0;uso.pedidos++;if(err)uso.falhas++;
 const n=neurons(u);uso.neuronsEstimados+=n||0;uso.porFoto[k]={ms:tempos[k],neurons:Math.round(n*10)/10,erro:err||undefined};
 fs.writeFileSync(path.join(saida,k+'.txt'),txt);console.log(k,err?'ERRO '+err:'ok '+tempos[k]+' ms '+Math.round(n)+' neurons');
 if(err&&/auth|token|permission|10000|quota|limit/i.test(err)){console.error('A parar: '+err);break}
}
fs.writeFileSync(path.join(saida,'tempos.json'),JSON.stringify(tempos));fs.writeFileSync(path.join(saida,'uso.json'),JSON.stringify(uso,null,1));
console.log('Neurons estimados:',Math.round(uso.neuronsEstimados),'· pedidos',uso.pedidos,'· falhas',uso.falhas);
