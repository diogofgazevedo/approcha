// Ensaio independente: Workers AI (Moondream) pela API REST. Não faz parte da app, não publica nenhum Worker.
// Credenciais: CF_ACCOUNT_ID por variável de ambiente. O token da Cloudflare NÃO é lido nem enviado aqui: o proxy do
// ambiente injeta o cabeçalho Authorization para api.cloudflare.com (segredo de rede). Em Node: NODE_USE_ENV_PROXY=1 e
// NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt para o pedido passar pelo proxy.
// Opcionais: CF_MODELO (por omissão @cf/moondream/moondream3.1-9B-A2B), CF_MAX_TOKENS (1024), CF_NEURONS_MAX (por omissão 7000: pára antes de gastar a quota diária gratuita de 10 000), CF_API_BASE.
// Esquema (confirmado pelo dono na documentação oficial): entrada {task:'query', image:<Data URI base64>, question,
// reasoning:false, max_tokens:1024}; saída result.answer e result.metrics
// (input_tokens, output_tokens). Um result sem texto conta como falha, mesmo com HTTP 200.
// Uso: node testes/ensaios/cloudflare-moondream.mjs <pasta-fotos> <pasta-saida> [--so=01,02]
// A saída (NN.txt, tempos.json, uso.json) avalia-se com testes/avaliar-texto.cjs + avaliar-metricas.cjs.
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
const [,, fotos, saida, ...flags]=process.argv;
if(!fotos||!saida){console.error('Uso: node cloudflare-moondream.mjs <fotos> <saida> [--so=01,02]');process.exit(2)}
const {CF_ACCOUNT_ID:conta,CF_MODELO:modelo='@cf/moondream/moondream3.1-9B-A2B',CF_API_BASE:base='https://api.cloudflare.com/client/v4'}=process.env;
const max=+(process.env.CF_NEURONS_MAX||7000),so=(flags.find(f=>f.startsWith('--so='))||'').slice(5).split(',').filter(Boolean);
if(!conta){console.error('Defina CF_ACCOUNT_ID como variável de ambiente.');process.exit(2)}
const RESERVA=+(process.env.CF_NEURONS_RESERVA||150);   // só para o travão da quota quando a API não devolve métricas
const PROMPT='Transcreva fielmente o texto deste rótulo de fertilizante, linha a linha, incluindo o nome do produto, o fabricante e a tabela de composição com cada nutriente seguido do seu valor e unidade (por exemplo «Azoto (N) total: 6 %»). Não interprete nem corrija valores. Se uma linha for ilegível, escreva «[ilegível]». Responda só com o texto.';
// imagem reduzida a ~1500 px, JPEG sem metadados (PIL via python3 -I); a fotografia só existe em memória
function reduz(ficheiro){
 try{return execFileSync('python3',['-I','-c',`import sys,io
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB');s=1500/max(im.size)
if s<1:im=im.resize((round(im.width*s),round(im.height*s)))
b=io.BytesIO();im.save(b,'JPEG',quality=85);sys.stdout.buffer.write(b.getvalue())`,ficheiro],{maxBuffer:1<<26})}catch{return fs.readFileSync(ficheiro)}
}
const corpo=b64=>({task:'query',image:'data:image/jpeg;base64,'+b64,question:PROMPT,reasoning:false,max_tokens:+(process.env.CF_MAX_TOKENS||1024)});
const texto=r=>typeof r==='string'?r:r?.answer??'';
const neurons=u=>{const i=u?.prompt_tokens??u?.input_tokens,o=u?.completion_tokens??u?.output_tokens;return i==null&&o==null?null:(i||0)*0.0273+(o||0)*0.0909};   // 0,30 e 1,00 $/M tokens ÷ 0,011 $/1000 Neurons
fs.mkdirSync(saida,{recursive:true});
const tempos={},uso={neuronsConhecidos:0,pedidosSemMetricas:0,reservaTravao:0,pedidos:0,falhas:0,porFoto:{}};
for(const f of fs.readdirSync(fotos).filter(f=>/\.jpe?g$/i.test(f)).sort()){
 const k=f.slice(0,-4);if(so.length&&!so.includes(k))continue;
 if(uso.neuronsConhecidos+uso.pedidosSemMetricas*RESERVA+RESERVA>max){console.error('Travão da quota: '+Math.round(uso.neuronsConhecidos)+' Neurons conhecidos + '+uso.pedidosSemMetricas+' pedido(s) sem métricas (reserva '+RESERVA+' cada) — a parar.');break}
 const t0=Date.now();let txt='',u=null,err='';
 try{
  const b64=reduz(path.join(fotos,f)).toString('base64');
  const r=await fetch(`${base}/accounts/${conta}/ai/run/${modelo}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(corpo(b64))});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||j.success===false)err=(j.errors?.[0]?.message||'HTTP '+r.status).slice(0,160);
  else{txt=texto(j.result);u=j.result?.metrics||j.result?.usage||j.usage||null}
 }catch(e){err=String(e.message||e).slice(0,160)}
 tempos[k]=Date.now()-t0;uso.pedidos++;
 const vazio=!err&&!txt.trim();if(err||vazio)uso.falhas++;
 const n=err?null:neurons(u);if(!err){if(n==null)uso.pedidosSemMetricas++;else uso.neuronsConhecidos+=n}
 uso.porFoto[k]={ms:tempos[k],neurons:err?'sem pedido concluído':n==null?'desconhecido':Math.round(n*10)/10,erro:err||(vazio?'resposta vazia':undefined)};
 fs.writeFileSync(path.join(saida,k+'.txt'),txt);console.log(k,err?'ERRO '+err:(vazio?'RESPOSTA VAZIA ':'ok ')++tempos[k]+' ms · consumo '+(n==null?'desconhecido':Math.round(n)+' Neurons'));
 if(err&&/auth|token|permission|10000|quota|limit|forbidden|403|401/i.test(err)){console.error('A parar: '+err);break}
}
fs.writeFileSync(path.join(saida,'tempos.json'),JSON.stringify(tempos));fs.writeFileSync(path.join(saida,'uso.json'),JSON.stringify(uso,null,1));
console.log('Consumo conhecido:',Math.round(uso.neuronsConhecidos),'Neurons · pedidos sem métricas (consumo desconhecido):',uso.pedidosSemMetricas,'· pedidos',uso.pedidos,'· falhas',uso.falhas);
