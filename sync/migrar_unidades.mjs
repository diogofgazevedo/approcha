#!/usr/bin/env node
// Migração das unidades das adubações: acrescenta `un` (kg/ha, L/ha) às que a não têm, lendo-a da nota da
// importação e só quando a quantidade guardada já é o total da nota a dividir pela área (por hectare).
// Nunca altera `qtd`, notas nem outro campo; só acrescenta `un`. Independente da app e reversível.
//
//   node sync/migrar_unidades.mjs [--entrada sync/db/adubacoes.jsonl]      simulação (por omissão): só lê e mostra
//   node sync/migrar_unidades.mjs --aplicar --confirmo                      copia de segurança e escreve
//   node sync/migrar_unidades.mjs --reverter sync/copias/<ficheiro>.json [--confirmo]   repõe o original
//
// A entrada vem de `python3 sync/supabase.py baixar adubacoes`. Escrever exige SUPABASE_URL e
// SUPABASE_SERVICE_KEY e `--confirmo`; sem `--confirmo` nunca se escreve nada na base.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {unidadeDaNota} from '../js/unidades.js';

const AQUI=path.dirname(fileURLToPath(import.meta.url));
const A=process.argv.slice(2),tem=f=>A.includes(f),val=f=>A[A.indexOf(f)+1];
const URL_=(process.env.SUPABASE_URL||'').replace(/\/$/,''),KEY=process.env.SUPABASE_SERVICE_KEY||'';
const MARCA='un-v1';

export function planear(linhas){
 const alt=[],fora={ja:0,semNota:0};
 for(const l of linhas){
  const d=l.data;
  if(d.un){fora.ja++;continue}
  const un=unidadeDaNota(d);
  if(!un){fora.semNota++;continue}
  alt.push({id:l.id,version:l.version,antes:d,depois:{...d,un}});
 }
 return {alt,fora};
}

async function rest(metodo,caminho,corpo){
 const h={apikey:KEY,'Content-Type':'application/json',Prefer:'return=representation'};
 if(KEY.startsWith('eyJ'))h.Authorization='Bearer '+KEY;
 const r=await fetch(URL_+'/rest/v1/'+caminho,{method:metodo,headers:h,body:corpo?JSON.stringify(corpo):undefined});
 if(!r.ok)throw new Error('Supabase '+r.status+': '+(await r.text()).slice(0,200));
 const t=await r.text();return t?JSON.parse(t):null;
}
const filtro=id=>'docs?colecao=eq.adubacoes&id=eq.'+encodeURIComponent(id);

async function aplicar(plano){
 if(!URL_||!KEY)throw new Error('faltam SUPABASE_URL / SUPABASE_SERVICE_KEY');
 const pasta=path.join(AQUI,'copias');fs.mkdirSync(pasta,{recursive:true});
 const ficheiro=path.join(pasta,'unidades-adubacoes-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');
 fs.writeFileSync(ficheiro,JSON.stringify({marca:MARCA,colecao:'adubacoes',linhas:plano.alt.map(x=>({id:x.id,version:x.version,antes:x.antes,depois:x.depois}))}));
 // a cópia tem de estar legível e completa antes de qualquer escrita
 const c=JSON.parse(fs.readFileSync(ficheiro,'utf8'));
 if(c.linhas.length!==plano.alt.length)throw new Error('cópia de segurança incompleta; nada foi escrito');
 console.log('cópia de segurança:',ficheiro);
 let ok=0,conflito=0;
 for(const x of plano.alt){
  // só escreve se a linha não mudou desde que foi descarregada
  const q=filtro(x.id)+(x.version!=null?'&versao=eq.'+x.version:'');
  const r=await rest('PATCH',q,{dados:x.depois});
  if(r&&r.length)ok++;else conflito++;
 }
 console.log(`escritas: ${ok}; ignoradas por terem mudado entretanto: ${conflito}`);
}

async function reverter(ficheiro,confirmo){
 const c=JSON.parse(fs.readFileSync(ficheiro,'utf8'));
 let ok=0,mudou=0;
 for(const x of c.linhas){
  if(!confirmo){ok++;continue}
  const [atual]=await rest('GET',filtro(x.id)+'&select=dados')||[];
  // só repõe se a linha ainda é a que a migração escreveu
  if(!atual||JSON.stringify(atual.dados)!==JSON.stringify(x.depois)){mudou++;continue}
  const r=await rest('PATCH',filtro(x.id),{dados:x.antes});r&&r.length?ok++:mudou++;
 }
 console.log(confirmo?`repostas: ${ok}; não repostas (mudaram depois da migração): ${mudou}`:`simulação: ${ok} linhas seriam repostas`);
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(tem('--reverter')){await reverter(val('--reverter'),tem('--confirmo'));process.exit(0)}
 const ent=tem('--entrada')?val('--entrada'):path.join(AQUI,'db','adubacoes.jsonl');
 if(!fs.existsSync(ent))throw new Error('falta '+ent+' (python3 sync/supabase.py baixar adubacoes)');
 const linhas=fs.readFileSync(ent,'utf8').split('\n').filter(Boolean).map(JSON.parse);
 const p=planear(linhas),por={};
 for(const x of p.alt)por[x.depois.un]=(por[x.depois.un]||0)+1;
 console.log(`${linhas.length} adubações lidas · a migrar ${p.alt.length} ${JSON.stringify(por)} · já com unidade ${p.fora.ja} · sem nota que confirme ${p.fora.semNota}`);
 if(tem('--aplicar')){
  if(!tem('--confirmo'))console.log('simulação: falta --confirmo, nada foi escrito');
  else await aplicar(p);
 }else console.log('simulação: nada foi escrito (use --aplicar --confirmo para gravar)');
}
