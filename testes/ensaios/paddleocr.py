# Ensaio independente do PaddleOCR (modelos PP-OCR em ONNX, via rapidocr-onnxruntime) sobre as fotografias reais.
# Não faz parte da app. Escreve NN.txt, NN.words.json e tempos.json para `node testes/avaliar-texto.cjs`.
# Uso: python3 testes/ensaios/paddleocr.py <pasta-fotos> <pasta-saida> <lexico.json>
import sys,os,json,time,re,unicodedata
from PIL import Image
import numpy as np
from rapidocr_onnxruntime import RapidOCR
fotos,saida,lex=sys.argv[1:4]
LEX=set(json.load(open(lex)));os.makedirs(saida,exist_ok=True)
fold=lambda s:''.join(c for c in unicodedata.normalize('NFD',s.lower()) if unicodedata.category(c)!='Mn')
eng=RapidOCR()
def ler(im):
    arr=np.array(im.convert('RGB'))[:,:,::-1]
    r,_=eng(arr)
    return r or []
def pontos(r):
    t=fold(' '.join(x[1] for x in r));pal=[w for w in re.findall(r'[a-z]{2,}',t) if w in LEX];teores=len(re.findall(r'\d+[.,]?\d*\s*%',t))
    return len(pal)+3*teores
def reduz(im,lado):
    s=lado/max(im.size);return im.resize((max(1,round(im.width*s)),max(1,round(im.height*s)))) if s<1 else im
tempos={}
for f in sorted(x for x in os.listdir(fotos) if x.lower().endswith('.jpg')):
    k=f[:-4];im=Image.open(os.path.join(fotos,f));t0=time.time()
    # orientação: leitura reduzida a 0/90/270°, só se a posição inicial for fraca (mesma lógica do leitor da app)
    pre={0:ler(reduz(im,1000))};rot=0
    if pontos(pre[0])<25:
        for g in (270,90):
            pre[g]=ler(reduz(im.rotate(g,expand=True),1000))
        rot=max(pre,key=lambda g:pontos(pre[g]))
        if pontos(pre[rot])<=pontos(pre[0])*1.5+4:rot=0
    img=im.rotate(rot,expand=True) if rot else im
    r=ler(reduz(img,2000))
    tempos[k]=round((time.time()-t0)*1000)
    palavras=[];linhas=[]
    for box,txt,conf in r:
        xs=[p[0] for p in box];ys=[p[1] for p in box]
        palavras.append(dict(t=txt,x0=min(xs),y0=min(ys),x1=max(xs),y1=max(ys),c=float(conf)*100))
    palavras.sort(key=lambda w:((w['y0']+w['y1'])/2//max(8,(w['y1']-w['y0'])),w['x0']))
    open(os.path.join(saida,k+'.txt'),'w').write('\n'.join(w['t'] for w in palavras))
    json.dump(palavras,open(os.path.join(saida,k+'.words.json'),'w'))
    print(k,rot,tempos[k],'ms',flush=True)
json.dump(tempos,open(os.path.join(saida,'tempos.json'),'w'))
