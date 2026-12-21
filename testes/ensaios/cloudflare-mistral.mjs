// Ensaio independente: Workers AI (Mistral Small 3.1 24B, visão) pela API REST. Não faz parte da app nem publica nada.
// Como em cloudflare-moondream.mjs: CF_ACCOUNT_ID por variável de ambiente; o proxy injeta o Authorization
// (NODE_USE_ENV_PROXY=1 e NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt). Mesmo pedido e mesma redução da imagem.
// Consumo: cabeçalho Cf-Ai-Neurons. Travão: antes de cada pedido reserva CF_NEURONS_RESERVA (200) e não passa de
// CF_NEURONS_MAX (4000). Sem cabeçalho, conta a reserva. Fotografias com NN.txt na saída não são repetidas.
// Uso: node testes/ensaios/cloudflare-mistral.mjs <pasta-fotos> <pasta-saida> [--so=18]
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
const [,, fotos, saida, ...flags]=process.argv,conta=process.env.CF_ACCOUNT_ID;
if(!fotos||!saida||!conta){console.error('Uso: CF_ACCOUNT_ID=… node cloudflare-mistral.mjs <fotos> <saida> [--so=18]');process.exit(2)}
const max=+(process.env.CF_NEURONS_MAX||4000),RESERVA=+(process.env.CF_NEURONS_RESERVA||200),so=(flags.find(f=>f.startsWith('--so='))||'').slice(5).split(',').filter(Boolean);
const PROMPT=fs.readFileSync(new URL('./cloudflare-moondream.mjs',import.meta.url),'utf8').match(/const PROMPT='(.*)';/)[1];
const reduz=f=>execFileSync('python3',['-I','-c',`import sys,io
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB');s=1500/max(im.size)
if s<1:im=im.resize((round(im.width*s),round(im.height*s)))
b=io.BytesIO();im.save(b,'JPEG',quality=85);sys.stdout.buffer.write(b.getvalue())`,f],{maxBuffer:1<<26});
fs.mkdirSync(saida,{recursive:true});
const ler=(f,d)=>fs.existsSync(path.join(saida,f))?JSON.parse(fs.readFileSync(path.join(saida,f),'utf8')):d;
const tempos=ler('tempos.json',{}),uso=ler('uso.json',{neurons:0,pedidos:0,porFoto:{}});
const grava=()=>{fs.writeFileSync(path.join(saida,'tempos.json'),JSON.stringify(tempos));fs.writeFileSync(path.join(saida,'uso.json'),JSON.stringify(uso,null,1))};
for(const f of fs.readdirSync(fotos).filter(f=>/\.jpe?g$/i.test(f)).sort()){
 const k=f.slice(0,-4);if((so.length&&!so.includes(k))||fs.existsSync(path.join(saida,k+'.txt')))continue;
 if(uso.neurons+RESERVA>max){console.error('Travão: '+uso.neurons.toFixed(1)+' Neurons + reserva '+RESERVA+' > '+max);break}
 const url='data:image/jpeg;base64,'+reduz(path.join(fotos,f)).toString('base64'),t0=Date.now();
 const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${conta}/ai/run/@cf/mistralai/mistral-small-3.1-24b-instruct`,{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(180000),body:JSON.stringify({messages:[{role:'user',content:[{type:'text',text:PROMPT},{type:'image_url',image_url:{url}}]}],max_tokens:1024,temperature:0})}).catch(e=>({ok:false,status:String(e.message),headers:new Map(),json:async()=>({})}));
 const j=await r.json().catch(()=>({})),ms=Date.now()-t0,h=r.headers.get('cf-ai-neurons'),n=h==null?null:+h,c=j.result?.choices?.[0],txt=j.result?.response||c?.message?.content||'';
 uso.pedidos++;uso.neurons+=n??RESERVA;uso.porFoto[k]={ms,neurons:n,fim:c?.finish_reason,erro:txt?undefined:(j.errors?.[0]?.message||'resposta vazia, HTTP '+r.status)};
 tempos[k]=ms;grava();
 console.log(k,txt?'ok':'ERRO '+uso.porFoto[k].erro,ms+' ms',n??'sem cabeçalho','Neurons',c?.finish_reason||'');
 if(!txt)break;
 fs.writeFileSync(path.join(saida,k+'.txt'),typeof txt==='string'?txt:JSON.stringify(txt));
}
console.log('Consumo:',uso.neurons.toFixed(2),'Neurons em',uso.pedidos,'pedidos');
