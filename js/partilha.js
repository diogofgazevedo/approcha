// Um registo que vale para várias parcelas: quem são, e como se reparte um total por elas. Sem DOM (testes/partilha.mjs).
// Um total reparte-se pela área. Faltando a área de alguma não se reparte: devolve null, e quem chama diz que falta.
export const parcsDe=x=>Array.isArray(x?.parcelas)&&x.parcelas.length?x.parcelas.filter(Boolean):x?.parcela?[x.parcela]:[];
// um só registo para todas as parcelas escolhidas; nos outros módulos é um registo por parcela
export const JUNTO=new Set(['trabalhos','despesas','ocorrencias']);
const areasDe=(ids,areaDe)=>{const a=ids.map(i=>+areaDe(i)||0);return a.length&&a.every(v=>v>0)?a:null};
// A soma das partes dá sempre o total e nenhuma fica negativa: arredonda-se para baixo e o que sobra vai para quem perdeu mais.
export function dividir(total,ids,areaDe,casas=2){
 if(ids.length===1)return [total];
 const a=areasDe(ids,areaDe);if(!a||!Number.isFinite(total))return null;
 const t=a.reduce((x,y)=>x+y,0),f=10**casas,T=Math.round(Math.abs(total)*f),q=a.map(v=>T*v/t),r=q.map(v=>Math.floor(v+1e-9));
 let falta=T-r.reduce((x,y)=>x+y,0);for(const i of q.map((v,i)=>i).sort((i,j)=>(q[j]-r[j])-(q[i]-r[i])||a[j]-a[i]||i-j)){if(falta<=0)break;r[i]++;falta--}
 const s=total<0?-1:1;return r.map(v=>s*v/f||0);
}
// a parte de uma parcela num valor do registo (horas, custo). `todas`: de quem é um registo sem parcelas (despesas gerais)
export function parteDe(x,campo,pid,areaDe,todas=[]){
 const v=x?.[campo];if(v==null||v===''||!Number.isFinite(+v))return null;
 const ids=parcsDe(x).length?parcsDe(x):todas;if(!ids.includes(pid))return null;if(ids.length===1)return +v;
 const a=areasDe(ids,areaDe);return a?+v*a[ids.indexOf(pid)]/a.reduce((p,q)=>p+q,0):null;
}
// horas × débito da parcela → volume e dotação
export function contaRega(horas,debito,area){
 if(!(horas>0)||!(debito>0))return null;const m3=Math.round(horas*debito*100)/100;
 return {m3,mm:area>0?Math.round(m3/(area*10)*100)/100:null};
}
// Leituras do contador por ordem de data: devolve os registos em que ele desce em relação a uma leitura anterior.
// Ou um dos valores está errado, ou o contador foi trocado; até se rever não se fazem contas por hora.
export function contadorRever(L){
 const h=x=>x.horas==null||x.horas===''?null:+x.horas;let mx=-Infinity;
 return L.filter(x=>h(x)!=null&&x.data).sort((a,b)=>a.data.localeCompare(b.data)||h(a)-h(b)).filter(x=>{const mau=h(x)<mx;mx=Math.max(mx,h(x));return mau})}
