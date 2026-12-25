/*
AppRocha | Restauro e recolha meteorológica | 24 de dezembro de 2026

Para o Claude Code
Guardar como testes/revisao-codex.mjs na cópia de trabalho do ramo da solução mista.
Executar na raiz do projeto com Node 22.12 ou superior, Playwright e Chromium.
    node --test testes/revisao-codex.mjs
Se o Chromium vier do sistema, definir CHROMIUM com o caminho do executável.

Revisão do ramo db6b62123, que inclui a renovação c3bd23468.
São testes de regressão. Nesta revisão devem falhar. Os dados são inventados.
O primeiro ensaio reproduz uma atualização feita enquanto o utilizador olha para o resumo.
No segundo, dos 14 blocos do catálogo, só 5 foram gravados antes de cair a ligação.
Os outros simulam respostas em falta, antigas e falhas alternadas de dois serviços.
Não usar serviços reais. Se a interface da base mudar, adaptar também o simulador.

A corrigir
1. No restauro, criar apenas quando o documento continua ausente. Atualizar apenas
   se a versão ainda for a revista. A base deve impor estas condições na escrita.
   Se houver conflito, refazer o plano e pedir confirmação. Proteger também os meses.
2. Garantir que o catálogo é reposto por inteiro. Pode ser numa só transação.
   Para retomar, validar a versão e os blocos existentes antes de completar os que faltam.
   Não juntar edições diferentes nem assinalar sucesso com o catálogo incompleto.
3. No Worker e na reserva do GitHub, conservar por estação e por canal a última
   medição válida com a sua hora original. Assinalar falhas e leituras antigas na app.
   Um pedido feito mais tarde pode receber uma medição mais antiga.
4. Ao recuperar a ligação à base, voltar a tentar o envio da última medição válida
   ainda pendente mesmo sem uma nova resposta da Ecowitt. Proteger leituras mais recentes.

Não publicar, ativar o Worker ou alterar dados reais nesta revisão.
*/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { empacotar } from '../js/copia.js';
import { passagem } from '../worker-tempo/index.mjs';
import { EC_MAC } from '../worker-tempo/tempo.mjs';

const require = createRequire(import.meta.url);
const doc = (colecao,id,o) => ({colecao,id,dados:{id,...o}});
const root = path.resolve(import.meta.dirname,'..');
const tipos = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.json':'application/json'};

async function app(t, db) {
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  t.after(()=>browser.close());
  const ctx=await browser.newContext({locale:'pt-PT',timezoneId:'Europe/Lisbon',serviceWorkers:'block',viewport:{width:390,height:844}});
  await ctx.route('**/*', route=>{
    const url=new URL(route.request().url());
    if (url.hostname!=='approcha.local') {
      if (url.href.includes('supabase-js')) return route.fulfill({path:path.join(root,'testes/supabase_falso.js'),contentType:tipos['.js']});
      return route.fulfill({status:200,body:'',contentType:'text/plain'});
    }
    const f=path.resolve(root,'.'+url.pathname);
    if (!f.startsWith(root+path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.fulfill({status:404,body:''});
    return route.fulfill({path:f,contentType:tipos[path.extname(f)] || 'application/octet-stream'});
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(15000);
  await p.addInitScript(db=>{window.__FALSO={sessao:true,db}}, {config:[{id:'geral',nome:'Ensaio'}],...db});
  await p.goto('http://approcha.local/index.html#definicoes');
  await p.waitForFunction(()=>document.body.textContent.includes('Dados: base de dados partilhada'));
  await p.waitForSelector('#bRs');
  return p;
}

async function abrir(p,ficheiro) {
  await p.setInputFiles('#rsF',{name:'ensaio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(ficheiro))});
  await p.waitForSelector('#rpG, #frm [role=alert]');
}
async function confirmar(p) {
  await p.click('#rpG');
  await p.waitForFunction(()=>!document.querySelector('#rpT') && /restaurados|falhou|não ficaram|conflito|mudou|alterad|atualizad|tente outra vez/i.test(document.querySelector('#frm').textContent));
  const msg=await p.locator('#frm').innerText();
  await p.click('#fx');
  return msg;
}

test('Restauro • conservar o dia e a ficha gravados entre a comparação e a confirmação',async t=>{
  const mes={id:'ILAMAS22_2026-12',est:'ILAMAS22',mes:'2026-12',fonte:'Ecowitt',data:'2026-12-02',dias:{'2026-12-02':{tmax:15}}};
  const p=await app(t,{meteo:[mes]});
  await abrir(p,await empacotar([
    doc('meteo',mes.id,{...mes,data:'2026-12-01',dias:{'2026-12-01':{tmax:12}}}),
    doc('tratamentos','t1',{data:'2026-12-01',notas:'texto antigo',produtos:[]})
  ]));
  await p.evaluate(()=>{
    const db=window.__FALSO.db;
    db.meteo[0].dias['2026-12-03']={tmax:19};
    db.meteo[0].data='2026-12-03';
    db.tratamentos=[{id:'t1',data:'2026-12-01',notas:'editado no segundo aparelho',produtos:[]}];
  });
  t.diagnostic(await confirmar(p));
  const guardado=await p.evaluate(()=>{
    const db=window.__FALSO.db;
    return {dia3:db.meteo[0].dias['2026-12-03']?.tmax, tratamento:db.tratamentos[0].notas};
  });
  assert.deepEqual(guardado,{dia3:19,tratamento:'editado no segundo aparelho'});
});

test('Restauro • completar os 14 documentos da mesma edição da DGAV após interrupção',async t=>{
  const ids=Array.from({length:13},(_,i)=>'s'+i);
  const docs=[
    ...Array.from({length:15},(_,i)=>doc('registos','a'+i,{data:'2026-12-01',notas:'Observação '+i})),
    doc('sifito','_meta',{atualizado:'2026-12-10',blocos:ids}),
    ...ids.map(id=>doc('sifito',id,{p:[{nome:'Produto '+id,usos:[]}]})),
    doc('trabalhos','x1',{data:'2026-12-20',tipo:'Poda'})
  ];
  const f=await empacotar(docs),p=await app(t,{});
  await p.evaluate(()=>{window.__FALSO.falhaApos=20});
  await abrir(p,f);
  const msg=await confirmar(p);
  assert.match(msg,/falhou/i,'Confirmar que o simulador interrompeu o restauro');
  t.diagnostic('Documentos DGAV após o corte = '+await p.evaluate(()=>window.__FALSO.db.sifito?.length || 0));
  await p.evaluate(()=>{window.__FALSO.falhaApos=null});
  await abrir(p,f);
  if (await p.locator('#rpG').isEnabled()) t.diagnostic(await confirmar(p));
  const atual=await p.evaluate(()=>window.__FALSO.db.sifito || []);
  assert.equal(atual.length,14);
  assert.deepEqual(atual.map(r=>r.id).sort(),['_meta',...ids].sort());
});

// Todos os pedidos do Worker ficam neste simulador. A data varia em passos de 15 minutos.
function ensaio() {
  const inicio=Date.parse('2026-12-24T08:00:00Z');
  const sim={hora:inicio,falha:'',baseEmBaixo:false,atual:null,estado:{},diario:new Map()};
  const env={MODO:'definitivo',SUPABASE_URL:'https://bd.test',REPO:'teste/teste',TAREFA:'hora.yml',
    EC_APP:'teste',EC_KEY:'teste',SUPABASE_DONO:'teste',SUPABASE_SERVICE_KEY:'teste',
    NTFY_TOPICO:'teste',GITHUB_TOKEN_VIGIA:'teste',GITHUB_TOKEN_RELOGIO:'teste',RELATORIO_SECRET:'teste',
    DIARIO:{idFromName:n=>n,get:()=>({fetch:async(url,opt)=>{
      const x=JSON.parse(opt.body);
      if(x.op==='abrir')return Response.json({estado:sim.estado});
      if(x.reg)sim.diario.set(x.previsto,x.reg);
      if(x.op==='fechar')sim.estado=x.estado;
      if(x.op==='ler')return Response.json({estado:sim.estado,passagens:[...sim.diario].map(([previsto,reg])=>({previsto,reg}))});
      return Response.json({ok:true});
    }})}};
  const busca=async(url,opt={})=>{
    const u=new URL(url),agora=new Date(sim.hora).toISOString();
    if(u.host==='api.ecowitt.net'){
      const segunda=u.searchParams.get('mac')===EC_MAC.ILAMAS22;
      if(sim.falha==='ambas' || (segunda && sim.falha==='sem resposta'))throw Error('Indisponível');
      if(!u.pathname.endsWith('real_time'))return Response.json({code:0,data:{}});
      if(segunda && sim.falha==='vazia')return Response.json({code:0,data:{}});
      const t=sim.hora/1000-60,antiga=inicio/1000-660;
      const est=String(segunda && sim.falha==='antiga'?antiga:t);
      const folha=String(segunda && ['antiga','sensor antigo'].includes(sim.falha)?antiga:t);
      const data={outdoor:{temperature:{time:est,value:'14'},humidity:{time:est,value:'80'}}};
      if(segunda)data.leaf_ch1={leaf_wetness:{value:folha===String(antiga)?'7':'33',time:folha,unit:'%'}};
      return Response.json({code:0,data});
    }
    if(u.host==='bd.test'){
      if(sim.baseEmBaixo)return new Response('Indisponível',{status:503});
      if(!opt.method || opt.method==='GET')return Response.json([{colecao:'config',id:'sync',s1:agora,s2:agora},{colecao:'estacoes',id:'ILAMAS22',canal:'1'}]);
      const corpo=JSON.parse(opt.body);
      if(opt.method==='PATCH'){
        const limite=/lido\.lt\."([^"]+)"/.exec(decodeURIComponent(u.search))?.[1];
        if(!limite)throw Error('Adaptar o simulador à nova condição de escrita');
        if(!sim.atual || sim.atual.lido>=limite)return Response.json([]);
        sim.atual=corpo.dados;
        return Response.json([{id:'agora'}]);
      }
      if(opt.method==='POST' && Array.isArray(corpo)){
        sim.atual??=corpo[0].dados;
        return new Response(null,{status:201});
      }
    }
    if(u.host==='api.github.com')return Response.json({workflow_runs:[{id:1,status:'completed',created_at:agora,updated_at:agora,conclusion:'success'}]});
    if(u.host==='ntfy.sh')return new Response('ok');
    throw Error('Pedido não previsto no ensaio local');
  };
  sim.passo=async()=>{
    const r=await passagem(env,sim.hora,busca,()=>sim.hora);
    sim.hora+=900000;
    return r;
  };
  return sim;
}

const cenarios = {
  'sem resposta':'uma estação não responde',
  'antiga':'a estação devolve uma medição mais antiga',
  'vazia':'o pedido tem sucesso mas não traz medições',
  'sensor antigo':'a temperatura avança e a humectação recua'
};
for(const [falha,cenario] of Object.entries(cenarios)){
  test('Worker • preservar a leitura válida quando '+cenario,async()=>{
    const sim=ensaio();
    await sim.passo();
    const anterior=structuredClone(sim.atual);
    assert.equal(anterior.ILAMAS22.folha.valor,33);
    sim.falha=falha;
    await sim.passo();
    const a=sim.atual.ILAMAS22;
    assert.ok(sim.atual.ILAMAS7.ts>anterior.ILAMAS7.ts,'A estação que respondeu tem de avançar');
    assert.ok(a,'Desapareceu a segunda estação');
    assert.ok(a.ts>=anterior.ILAMAS22.ts,'A hora da medição da estação recuou');
    if(falha==='sensor antigo')assert.ok(a.ts>anterior.ILAMAS22.ts,'A temperatura nova deve entrar');
    assert.deepEqual([a.folha?.ts,a.folha?.valor],[anterior.ILAMAS22.folha.ts,33],'A humectação regrediu ou perdeu a hora original');
  });
}
test('Worker • a base regressa quando a Ecowitt deixa de responder',async()=>{
  const sim=ensaio();
  await sim.passo();
  sim.baseEmBaixo=true;
  await sim.passo();await sim.passo();await sim.passo();
  const ultima=[...sim.diario.values()].at(-1).agora;
  assert.ok(ultima.ILAMAS22.ts>sim.atual.ILAMAS22.ts);
  sim.baseEmBaixo=false;
  sim.falha='ambas';
  await sim.passo();await sim.passo();
  assert.equal(sim.atual.ILAMAS22.ts,ultima.ILAMAS22.ts,'A leitura válida das 08h45 ficou no diário. A app continuou nas 08h00.');
});
