// Contador diário de Neurons, partilhado por todos os módulos de IA. Durable Object com uma só instância («global»):
// os pedidos entram um de cada vez no armazenamento, por isso ler, comparar com o limite e reservar é atómico
// mesmo com pedidos simultâneos (a KV não o garante). Dia em UTC, como a quota gratuita da Cloudflare.
export class Consumo{
 constructor(state){this.s=state.storage}
 async fetch(req){
  const {op,dia,custo=0,real=0,limite=0}=await req.json();
  const r=await this.s.get('uso');let n=r&&r.dia===dia?r.n:0,ok=true;
  if(op==='reservar'){ok=n+custo<=limite;if(ok){n+=custo;await this.s.put('uso',{dia,n})}}
  else if(op==='acertar'&&r&&r.dia===dia){n=Math.max(0,Math.round((n-custo+real)*10)/10);await this.s.put('uso',{dia,n})}
  return Response.json({ok,n});
 }
}
