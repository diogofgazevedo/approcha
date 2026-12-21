// Avalia qualquer motor que produza TEXTO (PaddleOCR, Moondream, texto colado do iPhone…) com o MESMO analisador e as
// mesmas referências do Tesseract. Entrada: pasta com NN.txt (texto) e, opcionalmente, NN.words.json (palavras com caixas
// [{t,x0,y0,x1,y1,c}]) e tempos.json ({"NN":ms}). Saída: JSON no formato de avaliar-fotos.cjs, para avaliar-metricas.cjs.
// Uso: node testes/avaliar-texto.cjs <pasta> <saida.json>
const fs=require('fs'),path=require('path');
(async()=>{
 const {lerTexto,consolidar,montarFicha,reconstruirLinhas}=await import('../js/rotulo_ler.js');
 const dir=process.argv[2],tempos=fs.existsSync(path.join(dir,'tempos.json'))?JSON.parse(fs.readFileSync(path.join(dir,'tempos.json'),'utf8')):{};
 const out=[];
 for(const f of fs.readdirSync(dir).filter(f=>/^\d+\.txt$/.test(f)).sort()){
  const k=f.slice(0,-4),texto=fs.readFileSync(path.join(dir,f),'utf8'),wf=path.join(dir,k+'.words.json');
  const extra=fs.existsSync(wf)?reconstruirLinhas(JSON.parse(fs.readFileSync(wf,'utf8'))):[];
  const ficha=montarFicha(consolidar([lerTexto(texto,{extra})])),campos={};
  for(const [c,v] of Object.entries(ficha.campos)){const ded=v.deduzido;campos[c]={v:ded?'':String(v.valor??'').replace('.',','),e:{ok:'ok',duvidoso:'duv',contraditorio:'con'}[v.estado]||'',deduzido:!!ded}}
  out.push({foto:k+'.jpg',ms:tempos[k]||0,campos,cand:[],texto});
 }
 fs.writeFileSync(process.argv[3],JSON.stringify(out));console.log(out.length+' textos avaliados');
})();
