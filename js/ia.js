// Cliente do serviço central de IA (worker/ia.mjs). Uma só porta para todos os módulos: cada módulo regista a sua
// tarefa em TAREFAS (e, se houver, a alternativa local) e chama executar(). O cliente nunca escolhe o modelo, nunca
// tem chaves e a IA nunca toca na base de dados: devolve DADOS; qualquer escrita é uma proposta que a app mostra e o
// utilizador confirma. Desligada por omissão (Definições → «IA opcional»); a alternativa local é sempre possível.
import {sessao} from './bd.js';

// tarefas conhecidas pela app. `local`: nome da alternativa sem rede. Futuras (não implementadas): fatura.ler,
// voz.transcrever, financas.resumir, meteo.explicar, fertilizacao.sugerir, operacao.registar.
export const TAREFAS={'rotulo.ler':{tipo:'visao',rotulo:'Ler rótulo com IA',envia:'a fotografia',local:'tesseract'},
 'rotulo.json':{tipo:'visao',rotulo:'Ler rótulo com IA (JSON, experimental)',envia:'a fotografia',local:'tesseract'},
 // autorização à parte: o que sai do telemóvel é outra coisa
 'agro.perguntar':{tipo:'texto',rotulo:'Perguntar',envia:'a pergunta e os nomes de parcelas e produtos',chave:'ia_perguntas'}};
const LS=k=>{try{return localStorage.getItem(k)}catch{return null}};
export const iaAtiva=()=>LS('ia_ativa')==='1';
export const iaLigada=tarefa=>LS(TAREFAS[tarefa]?.chave||'ia_ativa')==='1';
export const iaDisponivel=tarefa=>iaLigada(tarefa)&&!!TAREFAS[tarefa]&&(typeof navigator==='undefined'||navigator.onLine!==false);
const base=()=>LS('ia_url')||'/api/ia';
const locais=new Map();
export const registarLocal=(tarefa,fn)=>locais.set(tarefa,fn);

// imagem → JPEG reduzido (o novo ficheiro não leva metadados; vive só em memória)
export async function reduzirImagem(file,lado=1500){
 const bmp=await createImageBitmap(file),s=Math.min(1,lado/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
 c.width=Math.round(bmp.width*s);c.height=Math.round(bmp.height*s);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
 const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));c.width=c.height=0;
 const bin=new Uint8Array(await blob.arrayBuffer());let s2='';for(let i=0;i<bin.length;i+=0x8000)s2+=String.fromCharCode(...bin.subarray(i,i+0x8000));return btoa(s2);
}
// executar(tarefa,{imagem|texto},{fetchFn,sessaoFn}) → {ok,texto,modelo,uso,origem:'ia'} | {ok:false,codigo,mensagem,local?}
// Se a IA estiver desligada, offline, sem quota ou falhar, tenta a alternativa local registada (origem:'local').
export async function executar(tarefa,entrada={},{fetchFn=fetch,sessaoFn=sessao}={}){
 const t=TAREFAS[tarefa];if(!t)return {ok:false,codigo:'tarefa',mensagem:'Tarefa de IA desconhecida'};
 const cair=async r=>{const l=locais.get(tarefa);if(!l)return r;try{const x=await l(entrada);return {...r,local:{ok:true,...x,origem:'local'}}}catch{return r}};
 if(!iaDisponivel(tarefa))return cair({ok:false,codigo:'desligada',mensagem:'IA desligada ou sem rede'});
 try{
  const s=await sessaoFn();if(!s||s.offline||!s.access_token)return cair({ok:false,codigo:'sem_sessao',mensagem:'Inicie sessão para usar a IA'});
  const corpo={};if(entrada.imagem)corpo.imagem=typeof entrada.imagem==='string'?entrada.imagem:await reduzirImagem(entrada.imagem);if(entrada.texto)corpo.texto=entrada.texto;if(entrada.contexto)corpo.contexto=entrada.contexto;
  const r=await fetchFn(base()+'/'+tarefa,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.access_token},body:JSON.stringify(corpo)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.ok)return cair({ok:false,codigo:j.codigo||'http_'+r.status,mensagem:j.mensagem||'A IA não respondeu'});
  return {ok:true,texto:j.texto||'',fim:j.fim,modelo:j.modelo,uso:j.uso,origem:'ia'};
 }catch(e){return cair({ok:false,codigo:'rede',mensagem:'Sem ligação ao serviço de IA'})}
}
export async function consumo({fetchFn=fetch,sessaoFn=sessao}={}){
 try{const s=await sessaoFn();if(!s?.access_token)return null;const r=await fetchFn(base()+'/uso',{headers:{Authorization:'Bearer '+s.access_token}});const j=await r.json();return j.ok?j:null}catch{return null}
}
// escritas: a IA só propõe; nada se grava sem confirmação explícita do utilizador na interface da app
export const proposta=(tipo,dados,resumo)=>Object.freeze({proposta:true,tipo,dados,resumo,confirmada:false});
