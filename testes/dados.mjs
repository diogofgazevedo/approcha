// node testes/dados.mjs PASTA [AAAA-MM-DD] — dados inventados no formato de sync/db, para o testes/rapido.js. Sem rede nem segredos.
import {mkdirSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {demo} from './demo.mjs';
const [pasta,dia=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Lisbon'})]=process.argv.slice(2);if(!pasta)throw Error('falta a pasta');
mkdirSync(pasta,{recursive:true});for(const [c,l] of Object.entries(demo(dia)))writeFileSync(join(pasta,c+'.jsonl'),l.map(o=>JSON.stringify({id:o.id,data:o,version:1})).join('\n')+'\n');
