// A que cultura pertence um uso da DGAV. O SIFITO procura por texto e «ereira» também apanha a nespereira (Eriobotrya), a
// nespereira-da-europa (Mespilus) e a pereira-nashi (Pyrus pyrifolia). Para a pera Rocha (Pyrus communis) só servem os usos
// de «Pereira», sozinha ou numa lista, e os grupos genéricos que a abrangem. O mesmo critério está em sync/sifito.py.
const norma=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s*\([^)]*\)/g,'').replace(/\s+/g,' ').trim();
const GRUPOS=new Set(['pomoideas','frutos pequenos, frutos secos, pomoideas e prunoideas','arvores de fruto','pomares','pomares jovens']);
// o catálogo só escreve a cultura (`c`) quando não é exatamente «Pereira»
export function cultura(c){const n=norma(c);if(!n)return 'pereira';if(GRUPOS.has(n))return 'grupo';
 return n.split(/\s*[;,/]\s*|\s+e\s+/).includes('pereira')?'pereira':'outra'}
export const serve=u=>cultura(u?.c)!=='outra';
// Separa os usos que servem dos de outras culturas; destas fica só o nome (`oc`), para explicar porque não contam.
export function soPereira(p){const usos=(p.usos||[]).filter(serve);if(usos.length===(p.usos||[]).length)return p;
 return {...p,usos,oc:[...new Set([...(p.oc||[]),...p.usos.filter(u=>!serve(u)).map(u=>u.c)])].sort()}}
