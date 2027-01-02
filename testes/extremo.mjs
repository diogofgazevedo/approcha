// O que é comum aos testes extremos (extremos-*.mjs): abre a app com dados inventados e a base falsa. Não é um teste.
// A base falsa sobrevive a recarregar a página (localStorage), como o servidor verdadeiro. RAIZ_APP=<outra versão> corre noutra versão.
import test from'node:test';import assert from'node:assert/strict';import{createRequire}from'node:module';import path from'node:path';import fs from'node:fs';
const{chromium}=createRequire(import.meta.url)('playwright'),AQUI=path.resolve(import.meta.dirname,'..'),R=process.env.RAIZ_APP||AQUI,T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const b=await chromium.launch();test.after(()=>b.close());
export const HOJE='2027-05-12',par=[{id:'p1',nome:'Encosta',area:1,debito:20},{id:'p2',nome:'Vale',area:3},{id:'p3',nome:'Laje',area:2}];
const uso=(dose,n='4 / 7')=>[{i:'Pedrado (Venturia pirina)',n,is:'7 / -',dose}];
const sifito=[{id:'s00',p:[{id:'AV-1',nome:'Exemplo',apv:'AV 0001',subst:'x',func:'Fungicida',usos:uso('2 L/ha','4 / 10')},{id:'AV-2',nome:'Duplo',apv:'AV 0002',subst:'y',func:'Fungicida',usos:uso('2 L/ha')},{id:'AV-3',nome:'Duplo',apv:'AV 0003',subst:'z',func:'Fungicida',usos:uso('5 L/ha')}],ed:'2027-01-01'},{id:'_meta',ed:'2027-01-01',atualizado:'2027-01-01',produtos:3,usos:3,blocos:['s00']}];
export const pronta=async p=>{await p.waitForFunction(()=>/Dados: base de dados partilhada|sem rede/i.test(document.body.textContent));await p.evaluate(async()=>{const m=await import('./js/tratamentos.js');m.loadCat();for(let i=0;!m.CAT&&i<120;i++)await new Promise(r=>setTimeout(r,25))})};
export async function app(x={},rota='painel',vista={}){
 const cx=await b.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block',...vista}),p=await cx.newPage();p.setDefaultTimeout(8000);p.erros=[];p.on('pageerror',e=>p.erros.push(e.message));await p.clock.install({time:new Date(HOJE+'T10:00:00Z')});
 await p.route('**/*',q=>{const u=new URL(q.request().url());if(u.hostname!=='approcha.local')return q.fulfill(/supabase-js/.test(u.href)?{path:path.join(AQUI,'testes/supabase_falso.js'),contentType:T['.js']}:{status:200,body:'',contentType:'text/plain'});
  const f=path.join(R,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(f)?q.fulfill({path:f,contentType:T[path.extname(f)]||'application/octet-stream'}):q.fulfill({status:404,body:''})});
 await p.addInitScript(db=>{const L=localStorage;L['sb-teste-auth-token']='1';window.__FALSO={sessao:true,...JSON.parse(L.__modo||'{}'),db:JSON.parse(L.__base||'null')||db};if(L.__vers)window.__FALSO.V=new Map(JSON.parse(L.__vers));addEventListener('pagehide',()=>{L.__base=JSON.stringify(window.__FALSO.db);L.__vers=JSON.stringify([...window.__FALSO.V||[]])})},{config:[{id:'geral',nome:'Exploração E'}],parcelas:par,produtos:[{id:'f',nome:'Exemplo',sid:'AV-1'}],sifito,...x});
 await p.goto('http://approcha.local/index.html#'+rota);await pronta(p);return p}
// como fechar a app e voltar a abri-la. `modo` fica para a página seguinte: {offline:true}, {recusa:true}…
export const reabre=async(p,modo={})=>{await p.evaluate(m=>{localStorage.__modo=JSON.stringify(m)},modo);await p.reload();await pronta(p)};
export const falso=(p,o)=>p.evaluate(o=>{Object.assign(window.__FALSO,o)},o);
export const db=(p,c)=>p.evaluate(c=>window.__FALSO.db[c]||[],c),aqui=(p,c,id)=>p.evaluate(async([c,id])=>{const{S}=await import('./js/dados.js');return id?S[c].get(id)||null:[...S[c].values()]},[c,id]);
export const fim=async p=>{assert.deepEqual(p.erros,[]);await p.context().close()};
export const abre=(p,mid,id)=>p.evaluate(async([m,i])=>{const{openForm}=await import('./js/registos.js'),{S}=await import('./js/dados.js');openForm(m,i?S[m].get(i):{})},[mid,id]);
export const poe=(p,o)=>p.evaluate(o=>{const F=document.querySelector('#frm');for(const[k,v]of Object.entries(o)){const e=F.querySelector(`[name="${k}"]`);if(!e)throw Error('sem campo '+k);if(e.type==='radio'){const r=[...F.querySelectorAll(`[name="${k}"]`)].find(x=>x.value===String(v));if(!r)throw Error('sem opção '+v);r.click();continue}e.value=v;for(const t of['input','change'])e.dispatchEvent(new Event(t,{bubbles:true}))}},o);
export const marca=(p,ids,n='parcela')=>p.evaluate(([ids,n])=>document.querySelectorAll(`#frm input[name=${n}]`).forEach(c=>{if(c.checked!==ids.includes(c.value)){c.checked=!c.checked;for(const t of['input','change'])c.dispatchEvent(new Event(t,{bubbles:true}))}}),[ids,n]);
export const fechou=p=>p.waitForFunction(()=>!document.querySelector('#dlg').open);
export const guarda=async(p,b='#fs')=>{await p.evaluate(()=>{window.__FALSO.escritas=0});await p.click(b);await p.waitForFunction(()=>window.__FALSO.escritas>0&&!document.querySelector('#dlg').open,null,{timeout:4000});await p.waitForTimeout(150)};
export const MID=['tratamentos','trabalhos','registos','regas','adubacoes','fertirrega','producoes','despesas','ocorrencias','maquinas','calibres'];
export async function diz(p,f){const a=new Set();for(const m of MID)for(const x of await db(p,m))a.add(x.id);await p.evaluate(async()=>(await import('./js/frase.js')).openFrase());await p.fill('#fz',f);await guarda(p,'#fzg');const o=[];for(const m of MID)for(const x of await db(p,m))if(!a.has(x.id))o.push({mid:m,...x});return o}
// só a interpretação, sem gravar: muitas frases de uma vez
export const le=(p,L)=>p.evaluate(async L=>{const m=await import('./js/frase.js');return L.map(f=>m.lerTudo(f).map(r=>({mid:r.mid,plano:r.plano,falta:r.falta,...r.campos})))},L);
export const al=(p,m,id)=>p.evaluate(async([m,id])=>{const{S}=await import('./js/dados.js');return(await import('./js/conformidade.js')).alertas(m,S[m].get(id)).map(a=>a.n+': '+a.t)},[m,id]);
export const tem=(L,re)=>assert.ok(L.some(x=>re.test(x)),JSON.stringify(L)),nao=(L,re)=>assert.ok(!L.some(x=>re.test(x)),JSON.stringify(L));
export const tr=(id,data,produtos,y={})=>({id,data,estado:'Realizado',parcelas:['p1'],area:1,calda:800,caldaTotal:800,produtos,...y}),L=(x={})=>({nome:'Exemplo',sid:'AV-1',pid:'f',ini:'Pedrado (Venturia pirina)',dose:2,un:'L/ha',is:7,isTipo:'dias',...x});
export const grava=(p,c,x)=>p.evaluate(async([c,x])=>{const{put}=await import('./js/dados.js'),{carimbar}=await import('./js/conformidade.js');await put(c,c==='tratamentos'?carimbar(x):x)},[c,x]);
export const espera=async(f,ms=6000)=>{const t=Date.now();for(;;){if(await f())return true;if(Date.now()-t>ms)return false;await new Promise(r=>setTimeout(r,60))}};
export const caso=(n,t,f)=>test(`${n} ${t}`,f);
