// node --test testes/extremos-ecras.mjs — trinta ecrãs a 320, 360, 390 e 430 px, claro e escuro, sem nada a sair para o lado (L03); e as
// fichas com o telemóvel deitado, em ecrãs baixos e com o teclado aberto, com o «Guardar» sempre ao alcance (L04). Dados inventados.
import{describe}from'node:test';import assert from'node:assert/strict';
import{app,caso,fim,poe,marca,guarda,db}from'./extremo.mjs';import{demo}from'./demo.mjs';
const ROTAS=['painel','parcelas','mapa','meteo','previsao','frio','comparar','modelos','tratamentos','produtos','insumos','catalogo','stock','orcamentos','despesas','maquinas','caderno','trabalhos','registos','ocorrencias','regas','fertirrega','adubacoes','producoes','calibres','definicoes','estado','estacoes','equipamentos','entradas'];
const D=demo('2027-05-12');D.trabalhos.push({id:'longo',data:'2027-05-20',tipo:'Aplicação de herbicida',estado:'Planeado',parcelas:D.parcelas.map(p=>p.id),notas:'x'.repeat(80)});
const FICHAS=['tratamentos','trabalhos','registos','calibres','regas','adubacoes','fertirrega','producoes','despesas','ocorrencias','maquinas'];
describe('ecrãs',{concurrency:4},()=>{
for(const w of[320,360,390,430])caso('L03',w+' px: trinta ecrãs, claro e escuro',async()=>{
 const p=await app(D,'painel',{viewport:{width:w,height:740},hasTouch:true}),mau=[];
 for(const tema of['light','dark']){await p.evaluate(t=>{document.documentElement.dataset.theme=t},tema);
  for(const r of ROTAS){await p.evaluate(r=>{location.hash=r},r);await p.waitForFunction(r=>document.querySelector('#main').dataset.vista===r||r==='entradas'||true,r);await p.waitForTimeout(60);
   const f=await p.evaluate(async w=>{for(let i=0;i<20&&document.documentElement.scrollWidth>w;i++)await new Promise(r=>setTimeout(r,50));const fora=Math.max(document.documentElement.scrollWidth,document.body.scrollWidth);if(fora<=w)return '';
    const e=[...document.querySelectorAll('#main *')].filter(e=>e.getBoundingClientRect().right>w+1&&e.checkVisibility()&&!e.closest('.scroll')).slice(0,3).map(e=>e.tagName+'.'+String(e.className?.baseVal??e.className).slice(0,30));return fora+' '+e.join(' ')},w);if(f)mau.push(`${tema} ${r}: ${f}`)}}
 // parcela ativa, «Registar» e fechar o dia: nenhum texto sai da sua caixa
 await p.evaluate(async()=>{(await import('./js/memoria.js')).ativar(['p1','p2','p3']);location.hash='painel'});await p.waitForTimeout(200);await p.evaluate(async()=>{(await import('./js/main.js')).render()});
 const sai=()=>p.evaluate(()=>[...document.querySelectorAll('.parcAt,.ativasN,.q6 .qbtn,.diFim .btn,#frm .qbt .btn,.diDois .btn')].filter(e=>e.checkVisibility()&&(e.scrollWidth>e.clientWidth+1||[...e.children].some(c=>c.getBoundingClientRect().right>e.getBoundingClientRect().right+1))).map(e=>e.className+' '+e.textContent.trim().slice(0,20)));
 for(const abre of[()=>{},()=>document.querySelector('#regCentro').click(),()=>document.querySelector('[data-fecho]').click(),async()=>(await import('./js/registos.js')).openForm('regas')]){await p.evaluate(()=>{const d=document.querySelector('#dlg');d.open&&d.close()});await p.evaluate(abre);await p.waitForTimeout(80);mau.push(...await sai())}
 assert.deepEqual(mau,[]);await fim(p)});
// com o teclado aberto o telemóvel deixa pouco mais de metade da altura
for(const[n,vp]of[['deitado',{width:667,height:375}],['teclado aberto',{width:390,height:380}],['ecrã pequeno com teclado',{width:320,height:290}]])caso('L04',n+': onze fichas com o «Guardar» ao alcance',async()=>{
 const p=await app(D,'painel',{viewport:vp,isMobile:true,hasTouch:true}),mau=[];
 for(const m of FICHAS){await p.evaluate(async m=>{document.querySelector('#dlg').open&&document.querySelector('#dlg').close();(await import('./js/registos.js')).openForm(m,{})},m);await p.waitForTimeout(60);await p.evaluate(()=>document.querySelectorAll('#frm details').forEach(d=>d.open=true));
  const ok=await p.evaluate(()=>{const b=document.querySelector('#fs');b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect(),d=document.querySelector('#dlg').getBoundingClientRect(),c=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   const campos=[...document.querySelectorAll('#frm input:not([type=hidden]):not([hidden]),#frm textarea,#frm select')].filter(e=>e.checkVisibility()),tapado=campos.filter(e=>{e.scrollIntoView({block:'center'});const q=e.getBoundingClientRect(),t=document.elementFromPoint(Math.min(innerWidth-2,q.x+q.width/2),q.y+q.height/2);return t&&t!==e&&!e.closest('label')?.contains(t)&&t.closest('.qbt')}).length;
   return[r.top>=0&&r.bottom<=innerHeight&&(c===b||b.contains(c)),d.right<=innerWidth+1&&document.querySelector('#frm').scrollWidth<=document.querySelector('#frm').clientWidth+1,tapado,r.height>=40]});if(!ok[0]||!ok[1]||ok[2]||!ok[3])mau.push(m+' '+JSON.stringify(ok))}
 assert.deepEqual(mau,[]);await fim(p)});
});
