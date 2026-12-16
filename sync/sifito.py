#!/usr/bin/env python3
"""Catálogo DGAV/SIFITO -> coleção `sifito` da aplicação.
Blocos s* : produtos autorizados em pereira, com os usos (doses, IS, inimigos).
Blocos i* : índice de todos os produtos autorizados em Portugal (nome, APV, substância, teor), sem usos,
            só para identificar o que chega num orçamento ou numa fatura.
Uso: python3 sifito.py [DUMP_SIFITO]   (DUMP = db_list da coleção sifito, para as versões; opcional)
Escreve sifito_docs/*.json e batches_sifito.json (lotes para db_write_files)."""
import json, os, re, sys, time, glob, urllib.request, urllib.parse, datetime as dt
B = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(B, 'sifito_docs')
# qualquer cultura que mencione pereira (o SIFITO escreve "Macieira; Pereira", "Pereira-nashi", ...)
# mais as culturas genéricas que abrangem o pomar
CULT = ['Pomóideas', 'Frutos pequenos, frutos secos, pomóideas e prunóideas', 'Árvores de fruto', 'Pomares', 'pomares jovens']
FILTROS = ["NomeCultura~contains~'ereira'"] + ["NomeCultura~eq~'" + c.replace("'", "''") + "'" for c in CULT]
def post(url, form):
    for i in range(6):
        try:
            rq = urllib.request.Request(url, data=urllib.parse.urlencode(form).encode(),
                headers={'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest',
                         'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json, text/javascript, */*'})
            return json.load(urllib.request.urlopen(rq, timeout=120))
        except Exception as e:
            print('nova tentativa:', e, file=sys.stderr); time.sleep(10 * (i + 1))
    raise SystemExit('SIFITO indisponível')
def read_all(ep, flt=''):
    out, pg = [], 1
    while True:
        d = post('https://sifito.dgav.pt/tools/' + ep, {'sort': '', 'page': pg, 'pageSize': 500, 'group': '', 'filter': flt})
        out += d['Data']
        if pg * 500 >= d['Total']: return out
        pg += 1; time.sleep(1)
usos, vistos = [], set()
for f in FILTROS:
    for u in read_all('divulgacaousos_read', f):
        k = (u['TipoAutProd'], u['NumAutProd'], u.get('NomeCultura'), u.get('NomeInimigo'), u.get('Dose'), u.get('IsIr'), u.get('ÉpocaAplic'))
        if k in vistos: continue
        vistos.add(k); usos.append(u)
prods = {(p['TipoAutProd'], p['NumAutProd']): p for p in read_all('divulgacaoprodutos_read')}
cl = lambda s, n=None: (re.sub(r'\s+', ' ', str(s or '')).strip()[:n] if n else re.sub(r'\s+', ' ', str(s or '')).strip())
d10 = lambda s: (s or '')[:10]
cat = {}
for u in usos:
    k = (u['TipoAutProd'], u['NumAutProd']); p = prods.get(k, {})
    pid = f'{k[0]}-{k[1]}'
    g = re.findall(r'GRUPO\s*-\s*([^\n|]+)', p.get('descrit') or '')
    o = cat.setdefault(pid, {'id': pid, 'nome': cl(u['DesignCom']), 'apv': f'{k[0]} {k[1]}', 'subst': cl(u['SaSin']), 'func': cl(u['Funcao']),
        'teor': cl(p.get('Teores')), 'tit': cl(p.get('Req2')), 'form': cl(p.get('TipoFormul2')), 'grupo': cl(g[0]).replace(' - FUNGICIDA', '').replace(' - INSETICIDA', '') if g else '',
        'val': d10(p.get('DataValidAut')), 'lu': d10(p.get('DataLimUtil')), 'mpb': p.get('PfMpb') == 'Sim', 'br': p.get('PfBaixoRiscoA47') == 'Sim', 'usos': []})
    if u['TipoUtilDivulg1'] != 'Uso profissional' and 'profissional' not in o.get('ut', ''): o['ut'] = cl(u['TipoUtilDivulg1'])
    us = {'i': cl(u['NomeInimigo']), 'n': cl(u['NºMaxAplic']), 'conc': cl(u['Concentracao']), 'vol': cl(u['VolumeCalda']), 'dose': cl(u['Dose']),
          'is': cl(u['IsIr']), 'ep': cl(u['ÉpocaAplic'], 260), 'cond': cl(u['Condições'], 420)}
    if u['NomeCultura'] != 'Pereira': us['c'] = u['NomeCultura']
    if u['ArLivreProtInt'] not in ('A', '', None): us['a'] = u['ArLivreProtInt']
    lu = d10(u.get('DataLimUtilF1'))
    if lu and lu < str(dt.date.today() + dt.timedelta(days=3 * 365)): us['lu'] = lu
    o['usos'].append({k2: v for k2, v in us.items() if v not in ('', '-', None)})
lst = sorted(cat.values(), key=lambda o: o['nome'].lower())
# Índice de identificação: TODOS os produtos autorizados em Portugal, sem usos. Serve só para
# saber de que se trata um nome que chega num orçamento ou numa fatura — não entra nas escolhas
# de tratamento, que continuam a sair só do catálogo da pereira.
idxl = sorted(({'id': f"{p['TipoAutProd']}-{p['NumAutProd']}", 'nome': cl(p['DesignCom']), 'apv': f"{p['TipoAutProd']} {p['NumAutProd']}",
                'subst': cl(p.get('SaSin')), 'teor': cl(p.get('Teores')), 'form': cl(p.get('TipoFormul2')),
                'tit': cl(p.get('Req2')), 'val': d10(p.get('DataValidAut'))}
               for p in prods.values() if f"{p['TipoAutProd']}-{p['NumAutProd']}" not in cat), key=lambda o: o['nome'].lower())
os.makedirs(OUT, exist_ok=True)
for f in glob.glob(os.path.join(OUT, '*.json')): os.remove(f)
versions = {}
if len(sys.argv) > 1 and os.path.exists(sys.argv[1]):
    for line in open(sys.argv[1]):
        if line.strip(): o = json.loads(line); versions[o['id']] = o.get('version')
docs, cur, size = [], [], 0
for o in lst:
    n = len(json.dumps(o, ensure_ascii=False, separators=(',', ':')))
    if cur and size + n > 120_000: docs.append(cur); cur, size = [], 0
    cur.append(o); size += n
if cur: docs.append(cur)
ids = []
for i, ps in enumerate(docs):
    did = f's{i:02d}'; ids.append(did)
    json.dump({'id': did, 'p': ps}, open(os.path.join(OUT, did + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
idocs, cur, size = [], [], 0
for o in idxl:
    n = len(json.dumps(o, ensure_ascii=False, separators=(',', ':')))
    if cur and size + n > 120_000: idocs.append(cur); cur, size = [], 0
    cur.append(o); size += n
if cur: idocs.append(cur)
for i, ps in enumerate(idocs):
    did = f'i{i:02d}'; ids.append(did)
    json.dump({'id': did, 'x': ps}, open(os.path.join(OUT, did + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
for did in versions:  # blocos que deixaram de ser precisos ficam vazios
    if did[0] in 'si' and did not in ids:
        ids.append(did); json.dump({'id': did, 'p': [], 'x': []}, open(os.path.join(OUT, did + '.json'), 'w'))
meta = {'id': '_meta', 'atualizado': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'produtos': len(lst), 'usos': sum(len(o['usos']) for o in lst), 'indice': len(idxl),
        'blocos': [d for d in ids if os.path.getsize(os.path.join(OUT, d + '.json')) > 20], 'fonte': 'DGAV — SIFITO: usos autorizados em pereira e índice de todos os produtos autorizados'}
json.dump(meta, open(os.path.join(OUT, '_meta.json'), 'w'), ensure_ascii=False); ids.append('_meta')
batches, cur, size = [], [], 0
for did in ids:
    p = os.path.join(OUT, did + '.json'); n = os.path.getsize(p)
    if cur and (len(cur) >= 50 or size + n > 900_000): batches.append(cur); cur, size = [], 0
    e = {'op': 'set', 'path': 'sifito/' + did, 'file_path': p}
    if versions.get(did): e['ifVersion'] = versions[did]
    cur.append(e); size += n
if cur: batches.append(cur)
json.dump(batches, open(os.path.join(B, 'batches_sifito.json'), 'w'), indent=0)
print(f"produtos={meta['produtos']} usos={meta['usos']} indice={meta['indice']} blocos={len(meta['blocos'])} lotes={len(batches)} tamanho={sum(os.path.getsize(os.path.join(OUT, d + '.json')) for d in ids)//1024} KB")
