// como a app exportava: só as coleções do ecrã, com os meses desfeitos em dias
export const antigo=docs=>{const o={};for(const d of docs){if(d.colecao==='sifito')continue;const l=o[d.colecao]=o[d.colecao]||[];
 if(d.colecao==='meteo'&&d.dados.dias)for(const[k,v]of Object.entries(d.dados.dias))l.push({...v,est:d.dados.est,data:k,fonte:v.fonte||d.dados.fonte,id:d.dados.est+'_'+k,_m:d.id});else l.push({...d.dados,id:d.id})}return JSON.parse(JSON.stringify(o))};
