// Ensaio independente: extração DIRETA em JSON com o Mistral Small 3.1 (Workers AI). Não faz parte da app.
// O modelo não consta do «JSON mode» da Cloudflare: o formato é pedido nas instruções e validado aqui.
// Só a imagem e as instruções vão no pedido (sem catálogo nem referências). CF_ACCOUNT_ID por variável de ambiente;
// o proxy injeta o Authorization. Consumo por Cf-Ai-Neurons, com reserva antes de cada pedido (teto CF_NEURONS_MAX).
// Uso: node testes/ensaios/cloudflare-mistral-json.mjs <pasta-fotos> <pasta-saida> --so=03,06
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
const [,, fotos, saida, ...flags]=process.argv,conta=process.env.CF_ACCOUNT_ID;
const so=(flags.find(f=>f.startsWith('--so='))||'').slice(5).split(',').filter(Boolean);
if(!fotos||!saida||!conta||!so.length){console.error('Uso: CF_ACCOUNT_ID=… node cloudflare-mistral-json.mjs <fotos> <saida> --so=03,06');process.exit(2)}
const max=+(process.env.CF_NEURONS_MAX||1200),RESERVA=200;
export const CAMPOS=['nome','fabricante','estado','embalagem','ph','densidade','base_teor','n','n_nit','n_amon','n_ureico','n_org','p','k','ca','mg','so3','b','cu','fe','mn','mo','zn','morg','corg','aa'];
const PROMPT=`Lê o rótulo de fertilizante da fotografia e devolve APENAS um objeto JSON, sem texto antes ou depois.
Chaves obrigatórias, todas e só estas: ${CAMPOS.join(', ')}.
Cada chave é null ou {"valor":…,"unidade":…,"excerto":"…"}.
Significado: nome = nome comercial; estado = sólido ou líquido, só se escrito; embalagem = conteúdo da embalagem; base_teor = m/m ou m/v, só se escrito; n = azoto total; n_nit, n_amon, n_ureico, n_org = azoto nítrico, amoniacal, ureico, orgânico; p = P2O5; k = K2O; ca = CaO; mg = MgO; so3 = SO3; morg = matéria orgânica; corg = carbono orgânico; aa = aminoácidos.
Regras:
1. Usa só o que se lê nesta imagem. Proibido completar com conhecimento prévio do produto, de produtos parecidos ou de valores típicos.
2. Se um campo não está na imagem ou não se lê com certeza, devolve null. É preferível null a adivinhar.
3. "excerto" é a cópia literal do texto visível na imagem que contém o valor. Sem excerto literal, devolve null.
4. Não calcules, não convertas, não arredondes e não deduzas teores da fórmula comercial do título.
5. Nos teores, "valor" é o número como está impresso e "unidade" a unidade impressa.`;
const reduz=f=>execFileSync('python3',['-I','-c',`import sys,io
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB');s=1500/max(im.size)
if s<1:im=im.resize((round(im.width*s),round(im.height*s)))
b=io.BytesIO();im.save(b,'JPEG',quality=85);sys.stdout.buffer.write(b.getvalue())`,f],{maxBuffer:1<<26});
const fold=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
export function validar(txt,fim){
 if(fim!=='stop')return {erro:'resposta truncada ('+fim+')'};
 let o;try{o=JSON.parse(txt.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,''))}catch{return {erro:'JSON inválido'}}
 if(!o||typeof o!=='object'||Array.isArray(o))return {erro:'não é um objeto'};
 const falta=CAMPOS.filter(c=>!(c in o)),extra=Object.keys(o).filter(c=>!CAMPOS.includes(c));
 if(falta.length||extra.length)return {erro:'chaves em falta: '+falta+' · a mais: '+extra};
 for(const c of CAMPOS){const v=o[c];if(v===null)continue;
  if(typeof v!=='object'||!['string','number'].includes(typeof v.valor)||typeof v.excerto!=='string'||!v.excerto.trim())return {erro:'campo mal formado: '+c}}
 return {o};
}
// o excerto tem de conter o valor (vírgula ou ponto); não prova que o excerto exista na imagem
export const excertoContem=v=>fold(v.excerto).replace(/,/g,'.').includes(fold(v.valor).replace(/,/g,'.'));
fs.mkdirSync(saida,{recursive:true});const uso={neurons:0,porFoto:{}};
for(const k of so){
 if(uso.neurons+RESERVA>max){console.error('Travão: '+uso.neurons.toFixed(1)+' + reserva '+RESERVA+' > '+max);break}
 const url='data:image/jpeg;base64,'+reduz(path.join(fotos,k+'.jpg')).toString('base64'),t0=Date.now();
 const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${conta}/ai/run/@cf/mistralai/mistral-small-3.1-24b-instruct`,{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(180000),body:JSON.stringify({messages:[{role:'user',content:[{type:'text',text:PROMPT},{type:'image_url',image_url:{url}}]}],max_tokens:2048,temperature:0})}).catch(e=>({ok:false,headers:new Map(),json:async()=>({errors:[{message:String(e.message)}]})}));
 const j=await r.json().catch(()=>({})),ms=Date.now()-t0,h=r.headers.get('cf-ai-neurons'),c=j.result?.choices?.[0];
 let txt=c?.message?.content??j.result?.response??'';if(typeof txt!=='string')txt=JSON.stringify(txt);
 const n=h==null?null:+h,v=txt?validar(txt,c?.finish_reason):{erro:j.errors?.[0]?.message||'resposta vazia'};
 uso.neurons+=n??RESERVA;uso.porFoto[k]={ms,neurons:n,erro:v.erro};
 fs.writeFileSync(path.join(saida,k+'.raw.txt'),txt);if(v.o)fs.writeFileSync(path.join(saida,k+'.json'),JSON.stringify(v.o,null,1));
 fs.writeFileSync(path.join(saida,'uso.json'),JSON.stringify(uso,null,1));
 console.log(k,v.erro?'REJEITADA: '+v.erro:'válida',ms+' ms',n??'sem cabeçalho','Neurons');
 if(!txt)break;
}
console.log('Consumo:',uso.neurons.toFixed(2),'Neurons');
