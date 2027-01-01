"""Integridade do catálogo DGAV na base, e resumo por produto para comparar com outra leitura. SÓ LEITURA, dados públicos da DGAV."""
import json, sys, os, glob
p = sys.argv[1]
if os.path.isdir(p): D = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(p + '/*.json')}
else: D = {o['id']: o['data'] for o in map(json.loads, filter(str.strip, open(p, encoding='utf-8')))}
m = D.get('_meta') or {}; b = m.get('blocos') or []; P = [x for k in b if k in D for x in D[k].get('p') or []]; I = [x for k in b if k in D for x in D[k].get('i') or []]; R = (D.get('_retirados') or {}).get('r') or []
ids = [x['id'] for x in P]
print('V blocos', len(b), 'em falta', [k for k in b if k not in D], 'edições', sorted({str(D[k].get('ed')) for k in b if k in D}), 'fora da lista com conteúdo', [k for k in D if k not in b and k != '_meta' and any(D[k].get(z) for z in 'pir')])
print('V meta', m.get('atualizado'), m.get('produtos'), m.get('usos'), m.get('indice'), '| contados', len(P), sum(len(x.get('usos') or []) for x in P), len(I), '| ids repetidos', len(ids) - len(set(ids)), '| sem usos', sum(not x.get('usos') for x in P), '| sem nome', sum(not x.get('nome') for x in P), '| retirados', len(R), 'que também estão ativos', len({x['id'] for x in R} & set(ids)))
for x in R: print('R|' + x['id'], x.get('nome'), x.get('subst'), 'usos', len(x.get('usos') or []), 'retirado', x.get('retirado'), 'val', x.get('val'), 'lu', x.get('lu'), sep='|')
for x in P: print('P|' + json.dumps([x['id'], x['nome'], x.get('subst'), x.get('func'), sorted([u.get('i', ''), u.get('c', ''), u.get('a', ''), u.get('dose', '') or u.get('conc', ''), u.get('is', ''), u.get('n', ''), u.get('lu', '')] for u in x['usos'])], ensure_ascii=False))
