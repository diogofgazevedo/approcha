#!/usr/bin/env python3
"""Catálogo DGAV/SIFITO: produtos fitofarmacêuticos autorizados em pereira -> coleção `sifito` da aplicação.
Uso: python3 sifito.py [DUMP_SIFITO]   (DUMP = db_list da coleção sifito, para as versões; opcional)
Escreve sifito_docs/*.json e batches_sifito.json (lotes para db_write_files)."""
import json, os, re, sys, time, glob, urllib.request, urllib.parse, datetime as dt
B = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(B, 'sifito_docs')
CULT = ['Pereira', 'Macieira; Pereira', 'Pereira; Pereira-nashi', 'Pomóideas', 'Frutos pequenos, frutos secos, pomóideas e prunóideas',
        'Árvores de fruto', 'Pomares', 'pomares jovens']
def post(url, form):
    for i in range(4):
        try:
            rq = urllib.request.Request(url, data=urllib.parse.urlencode(form).encode(),
                headers={'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest'})
            return json.load(urllib.request.urlopen(rq, timeout=120))
        except Exception as e:
            print('nova tentativa:', e, file=sys.stderr); time.sleep(5 * (i + 1))
    raise SystemExit('SIFITO indisponível')
def read_all(ep, flt=''):
    out, pg = [], 1
    while True:
        d = post('https://sifito.dgav.pt/tools/' + ep, {'sort': '', 'page': pg, 'pageSize': 500, 'group': '', 'filter': flt})
        out += d['Data']
        if pg * 500 >= d['Total']: return out
        pg += 1; time.sleep(1)
usos = []
for c in CULT: usos += read_all('divulgacaousos_read', "NomeCultura~eq~'" + c.replace("'", "''") + "'")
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
for did in versions:  # blocos que deixaram de ser precisos ficam vazios
    if did.startswith('s') and did not in ids:
        ids.append(did); json.dump({'id': did, 'p': []}, open(os.path.join(OUT, did + '.json'), 'w'))
meta = {'id': '_meta', 'atualizado': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'produtos': len(lst), 'usos': sum(len(o['usos']) for o in lst),
        'blocos': [d for d in ids if os.path.getsize(os.path.join(OUT, d + '.json')) > 20], 'fonte': 'DGAV — SIFITO, usos autorizados em pereira'}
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
print(f"produtos={meta['produtos']} usos={meta['usos']} blocos={len(meta['blocos'])} lotes={len(batches)} tamanho={sum(os.path.getsize(os.path.join(OUT, d + '.json')) for d in ids)//1024} KB")
