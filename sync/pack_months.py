#!/usr/bin/env python3
"""Junta os ficheiros diários (out/EST_AAAA-MM-DD.json) em documentos mensais (months/EST_AAAA-MM.json)
e cria batches.json com grupos de <=50 ficheiros e <=900 KB para db_write_files. Uso: pack_months.py [MESES...]"""
import json, os, glob, sys, collections
B = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(B, 'out'); mo = os.path.join(B, 'months')
os.makedirs(mo, exist_ok=True); only = set(sys.argv[1:])
g = collections.defaultdict(dict)
for f in glob.glob(os.path.join(out, '*.json')):
    d = json.load(open(f)); key = f"{d['est']}_{d['data'][:7]}"
    if only and d['data'][:7] not in only: continue
    for k in ('id', 'est', 'data', 'fonte'): d.pop(k, None)
    d['h'] = [None if x is None else {k: v for k, v in x.items() if v is not None} for x in d['h']]
    g[key][os.path.basename(f)[-15:-5]] = d
files = []
for key, dias in sorted(g.items()):
    est, mes = key.rsplit('_', 1)
    doc = {'id': key, 'est': est, 'mes': mes, 'data': max(dias), 'fonte': 'Weather Underground', 'dias': dict(sorted(dias.items()))}
    p = os.path.join(mo, key + '.json'); s = json.dumps(doc, separators=(',', ':')); open(p, 'w').write(s)
    files.append((p, key, len(s)))
batches, cur, size = [], [], 0
for p, key, n in files:
    if cur and (len(cur) >= 50 or size + n > 900_000): batches.append(cur); cur, size = [], 0
    cur.append({'op': 'set', 'path': 'meteo/' + key, 'file_path': p}); size += n
if cur: batches.append(cur)
json.dump(batches, open(os.path.join(B, 'batches.json'), 'w'))
print(len(files), 'meses,', len(batches), 'lotes; maior doc', max(f[2] for f in files) // 1024, 'KB')
