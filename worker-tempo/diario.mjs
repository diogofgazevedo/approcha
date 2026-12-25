// Diário do ensaio: uma linha por passagem (a chave é a hora marcada, por isso uma repetição não duplica) e o estado da vigia.
const DIAS=7*24*3600e3;
export class Diario{
 constructor(state){this.s=state.storage;this.q=state.storage.sql;this.q.exec('CREATE TABLE IF NOT EXISTS passagens(previsto INTEGER PRIMARY KEY,inicio INTEGER,fim INTEGER,vezes INTEGER DEFAULT 1,reg TEXT)')}
 async fetch(req){
  const p=await req.json();
  if(p.op==='abrir'){
   this.q.exec('INSERT INTO passagens(previsto,inicio) VALUES(?,?) ON CONFLICT(previsto) DO UPDATE SET vezes=vezes+1',p.previsto,p.inicio);
   this.q.exec('DELETE FROM passagens WHERE previsto<?',p.previsto-DIAS);
   return Response.json({estado:await this.s.get('estado')||{}});
  }
  if(p.op==='guardar'){if(p.estado)await this.s.put('estado',p.estado);this.q.exec('UPDATE passagens SET reg=? WHERE previsto=?',JSON.stringify(p.reg),p.previsto);return Response.json({ok:true})}
  if(p.op==='fechar'){this.q.exec('UPDATE passagens SET fim=?,reg=? WHERE previsto=?',p.fim,JSON.stringify(p.reg),p.previsto);await this.s.put('estado',p.estado);return Response.json({ok:true})}
  // os registos já são JSON: juntam-se como estão, para não gastar o tempo de CPU do plano gratuito
  const l=this.q.exec('SELECT * FROM passagens ORDER BY previsto').toArray().map(({reg,...x})=>JSON.stringify(x).slice(0,-1)+',"reg":'+(reg||'null')+'}');
  return new Response(`{"estado":${JSON.stringify(await this.s.get('estado')||{})},"passagens":[${l.join()}]}`,{headers:{'Content-Type':'application/json'}});
 }
}
