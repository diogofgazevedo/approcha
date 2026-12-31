// node --test testes/privacidade.mjs — os dados do pomar vivem no Supabase e no computador do dono, nunca no repositório.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync,statSync} from 'node:fs';

const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:1e8}).split('\0').filter(Boolean);
const ficheiros=git('ls-files','-z');
// só estes JSON de dados são públicos: fichas técnicas de fabricantes e referências de rótulos
const PUBLICOS=new Set(['dados/catalogo_fertilizantes.json','testes/referencias-fotos.json','.mcp.json','.claude/settings.json']);

test('Nenhum ficheiro de dados privados está no controlo de versões',()=>{
 const maus=ficheiros.filter(f=>/\.(csv|xlsx?|ods|pdf|shp|shx|dbf|prj|geojson|gpkg|zip|jsonl|log|sqlite|db)$/i.test(f)||/(^|\/)\.env/.test(f)||/historico[^/]*\.json$/i.test(f)||/\.json$/i.test(f)&&!PUBLICOS.has(f)||/^(sync\/(db|escritas|copias|months|out)|publica)\//.test(f));
 assert.deepEqual(maus,[]);
});
test('Nem com outro nome: exportações da app e chaves reconhecem-se pelo conteúdo',()=>{
 const maus=[];
 for(const f of ficheiros){if(!existsSync(f)||statSync(f).size>2e6||/\.(png|jpe?g|webp)$/i.test(f))continue;
  const t=readFileSync(f,'utf8');
  if(/"_formato"\s*:\s*"approcha-/.test(t)||/"tratamentos"\s*:\s*\[\s*\{\s*"/.test(t)||/\bsb_secret_[A-Za-z0-9_]{12,}/.test(t)||/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t))maus.push(f)}
 assert.deepEqual(maus,[]);
});
test('O .gitignore recusa os ficheiros privados',()=>{
 for(const f of ['dados/historico.json','historico (1).json','pomar-backup-2026-12-22.json','Tratamentos2026.xlsx','parcelas.geojson','sync/db/meteo.jsonl','fatura.pdf'])
  assert.doesNotThrow(()=>execFileSync('git',['check-ignore','-q','--no-index',f]),f);
});
test('O que corre sozinho a cada envio de código não tem segredos nem consulta a base real',()=>{
 let automaticos=0;
 for(const f of ficheiros.filter(f=>/^\.github\/workflows\/.*\.ya?ml$/.test(f)&&existsSync(f))){
  const t=readFileSync(f,'utf8').split('\n').map(l=>l.replace(/(^|\s)#.*$/,'')).join('\n'),on=/^on:(.*(?:\n(?:[ \t].*)?)*)/m.exec(t)?.[1]||'';
  if(!/\b(push|pull_request|pull_request_target|workflow_run)\b/.test(on))continue;automaticos++;
  assert.doesNotMatch(t,/\bsecrets\b/,f+' usa segredos');assert.doesNotMatch(t.slice(t.search(/^jobs:/m)),/supabase\.(co|py)|mista_leitura|sensores\.py|ensaios\/contar/,f+' consulta serviços reais');
 }
 assert.doesNotMatch(readFileSync('testes/grupo.mjs','utf8'),/supabase\.(co|py)|mista_leitura|sensores\.py|ensaios\//,'os grupos de testes também não');
 assert.ok(automaticos>=1);
});
