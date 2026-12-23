// Só leitura: a base verdadeira aceita as perguntas do Worker e o filtro «só troca uma leitura mais antiga»? Mostra só contagens e idades.
import {LEITURA,lerBase,maisAntiga} from '../../worker-tempo/base.mjs';
const e=process.env,so=(u,o={})=>{if(o.method&&o.method!=='GET')throw Error('este ensaio só lê');return fetch(u,o)};
const l=await lerBase(e,so);console.log('estações com canal escolhido:',Object.keys(l.fixos).length,'· histórico há',Math.round((Date.now()-l.sync)/6e4),'min');
const k=e.SUPABASE_SERVICE_KEY.trim(),h={apikey:k,...(k.startsWith('eyJ')?{Authorization:'Bearer '+k}:{})},conta=async q=>{const r=await so(`${e.SUPABASE_URL}/rest/v1/docs?${q}&select=id&dono=eq.${e.SUPABASE_DONO}`,{headers:h});if(!r.ok)throw Error('recusado: '+r.status);return(await r.json()).length};
const antes=await conta(maisAntiga('2020-01-01T00:00:00+00:00')),depois=await conta(maisAntiga('2099-01-01T00:00:00+00:00'));console.log('leitura antiga trocaria',antes,'· leitura nova trocaria',depois);
const r=await so(`${e.SUPABASE_URL}/rest/v1/docs?${LEITURA}`,{headers:h});console.log('resposta do relógio:',(await r.text()).length,'bytes');
if(antes!==0||depois!==1)process.exit(1);console.log('OK');
