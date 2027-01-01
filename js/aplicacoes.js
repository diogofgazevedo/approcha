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
   let pendente=false,n=0,certas=0;
   for(const [id,confirmado] of alvos){
    const c=prod.porParcela.get(id)||{n:0,confirmadas:0};
    c.n++;
    if(confirmado){c.confirmadas++;certas=Math.max(certas,c.confirmadas)}else pendente=true;
    prod.porParcela.set(id,c);
    n=Math.max(n,c.n);
    prod.n=Math.max(prod.n,c.n);
    prod.confirmadas=Math.max(prod.confirmadas,c.confirmadas);
    if(c.n!==c.confirmadas)pendente=true;
   }
   if([...alvos.values()].includes(false))prod.pendentes++;
   ordem.set(x.id+'|'+k,{n,pendente,certas});
  }
 }
 return {produtos,ordem};
}

export function anteriores(produto,ids){
 const lista=produto?[...produto.porParcela].filter(([id])=>!id||!ids.length||ids.includes(id)):[];
 return {n:Math.max(0,...lista.map(([,v])=>v.n)),certas:Math.max(0,...lista.map(([,v])=>v.confirmadas)),pendente:lista.some(([,v])=>v.n>v.confirmadas)};
}

const texto=p=>[p.ini,p.alvo,p.nome,p.subst].filter(Boolean).join(' ');

// Parcelas que uma passagem tratou contra um alvo (null = não o tratou): `certas` e, à parte, `duvida`, as que
// ainda ninguém confirmou (`ambito().pendente`) e que por isso não se dão por protegidas nem por esquecidas.
// Conta o que está escrito em cada produto (`ini`, `alvo`, nome, substância) e as parcelas desse produto; só quando
// nenhum produto o diz é que vale o alvo geral da ficha, com os produtos que não indicam alvo nenhum.
export function parcelasTratadas(x,serve,todas=[]){
 const fito=(x.produtos||[]).filter(p=>!p.tp);let ps=fito.filter(p=>serve(texto(p),p));
 if(!ps.length){if(!serve(x.alvo||'',null))return null;ps=fito.filter(p=>!p.ini&&!p.alvo);if(!ps.length)ps=[{}]}
 const certas=new Set(),duvida=new Set();
 for(const p of ps){const {ids,pendente}=ambito(x,p),so=todas.length<2; // com uma só parcela não há o que esclarecer
  for(const id of ids.length?ids:todas)(pendente&&!so?duvida:certas).add(id)}
 for(const id of certas)duvida.delete(id);
 return {certas:[...certas],duvida:[...duvida]};
}

// Tratamentos que a chuva lavou e sem repetição confirmada, alvo a alvo e parcela a parcela: conta a última passagem
// certa contra esse alvo nessa parcela. `parcelas` são todas as que ficam em aberto; `porConfirmar` são, dessas, as
// que dependem de uma passagem com parcelas por esclarecer ([{id,passagem}]): aí pede-se a confirmação, não a repetição.
// `alvos`: [{k,nome,serve}]; `chuva(data)`: mm desde esse dia.
export function lavados({feitos,alvos,todas=[],desde,chuva,limite}){
 const ord=[...feitos].sort((a,b)=>(a.data+(a.hora||'')<b.data+(b.hora||'')?1:-1)),ps=todas.length?todas:[''];
 const out=new Map();
 for(const {k,nome,serve} of alvos){
  const visto=new Set(),incerta=new Map();
  for(const x of ord){
   if(x.data<desde||visto.size>=ps.length)break;
   const t=parcelasTratadas(x,serve,todas);if(!t)continue;
   const nova=id=>!visto.has(id)&&ps.includes(id),certas=(todas.length?t.certas:ps).filter(nova),duvida=t.duvida.filter(nova);
   for(const id of duvida)if(!incerta.has(id))incerta.set(id,x);
   const novas=[...certas,...duvida];certas.forEach(id=>visto.add(id));
   if(!novas.length)continue;
   const mm=chuva(x.data);if(!(mm>=limite))continue;
   if(!out.has(x))out.set(x,{x,mm,alvos:[],produtos:new Set(),parcelas:new Set(),porConfirmar:new Map()});
   const o=out.get(x);o.alvos.push({k,nome});
   for(const id of novas)if(id){o.parcelas.add(id);const passagem=incerta.get(id);if(passagem)o.porConfirmar.set(id+'|'+passagem.id,{id,passagem,k,nome})}
   const q=(x.produtos||[]).filter(p=>!p.tp&&serve(texto(p),p));
   for(const p of q.length?q:x.produtos||[])if(p.nome)o.produtos.add(p.nome);
  }
 }
 return [...out.values()].map(o=>({...o,produtos:[...o.produtos],parcelas:[...o.parcelas],porConfirmar:[...o.porConfirmar.values()]}));
}
