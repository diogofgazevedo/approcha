// O registo continua a representar uma passagem. Cada produto pode ter
// uma lista explícita de parcelas, sempre contida na lista dessa passagem.
export function ambito(x,p){
 const base=[...new Set((x.parcelas||[]).filter(Boolean))];
 const lista=Array.isArray(p.parcelas)?[...new Set(p.parcelas)]:null;
 if(lista?.length&&lista.every(id=>base.includes(id)))return {ids:lista,pendente:false};
 // Não inferir exceções de uma nota nem dar por confirmado um histórico importado.
 return {ids:base,pendente:!base.length||!!lista||!!((x.hist||p.porConfirmar)&&base.length>1)};
}

export function abrange(x,p,id){
 const {ids}=ambito(x,p);
 return !id||!ids.length||ids.includes(id);
}

// Um produto repetido em duas linhas na mesma passagem conta uma vez em cada
// parcela. Passagens em parcelas diferentes não se somam para comparar limites.
export function aplicacoes(registos,chave,selecionada='',parcelas=[]){
 const produtos=new Map(),ordem=new Map();
 for(const x of registos){
  if(x.estado!=='Realizado')continue;
  const grupos=new Map();
  for(const p of x.produtos){
   if(p.tp||!p.nome)continue;
   const a=ambito(x,p);
   const ids=(a.ids.length?a.ids:parcelas.length?parcelas:['']).filter(id=>!selecionada||id===selecionada);
   if(!ids.length)continue;
   const k=chave(p);
   if(!grupos.has(k))grupos.set(k,{p,alvos:new Map()});
   const grupo=grupos.get(k);
   for(const id of ids)grupo.alvos.set(id,grupo.alvos.get(id)||!a.pendente);
  }
  for(const [k,{p,alvos}] of grupos){
   if(!produtos.has(k))produtos.set(k,{p,porParcela:new Map(),passagens:0,pendentes:0,n:0,confirmadas:0});
   const prod=produtos.get(k);
   prod.passagens++;prod.last=x.data;
   let pendente=false,n=0;
   for(const [id,confirmado] of alvos){
    const c=prod.porParcela.get(id)||{n:0,confirmadas:0};
    c.n++;
    if(confirmado)c.confirmadas++;else pendente=true;
    prod.porParcela.set(id,c);
    n=Math.max(n,c.n);
    prod.n=Math.max(prod.n,c.n);
    prod.confirmadas=Math.max(prod.confirmadas,c.confirmadas);
    if(c.n!==c.confirmadas)pendente=true;
   }
   if([...alvos.values()].includes(false))prod.pendentes++;
   ordem.set(x.id+'|'+k,{n,pendente});
  }
 }
 return {produtos,ordem};
}

export function anteriores(produto,ids){
 const lista=produto?[...produto.porParcela].filter(([id])=>!id||!ids.length||ids.includes(id)):[];
 return {n:Math.max(0,...lista.map(([,v])=>v.n)),pendente:lista.some(([,v])=>v.n>v.confirmadas)};
}
