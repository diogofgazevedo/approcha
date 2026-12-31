"""Quando mudou o vento? Um ano de leituras de 30 min das duas estações, os degraus da rajada e o ERA5. SÓ LEITURA.
Um anemómetro de copos conta voltas: a rajada só toma múltiplos de um degrau. Se o degrau muda, mudou o fator (ou o sensor)."""
import json, os, sys, time, urllib.parse, urllib.request, datetime as dt
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
LX = ZoneInfo('Europe/Lisbon'); A, B = 'ILAMAS7', 'ILAMAS22'; MAC = {A: 'BC:FF:4D:0F:BA:92', B: '50:02:91:47:92:4F'}; hoje = dt.datetime.now(LX).date()
def get(u, n=3):
    for i in range(n):
        try: return json.loads(urllib.request.urlopen(u, timeout=60).read() or b'{}')
        except Exception as e:
            if i == n - 1: raise RuntimeError(type(e).__name__)
            time.sleep(4 * (i + 1))
med = lambda a: sum(a) / len(a) if a else float('nan')
EC = dict(application_key=os.environ.get('EC_APP', ''), api_key=os.environ.get('EC_KEY', ''))
def estacao(st):
    out, mal = {}, 0
    try: i = get('https://api.ecowitt.net/api/v3/device/info?' + urllib.parse.urlencode(dict(EC, mac=MAC[st]))).get('data') or {}; print(st, 'consola', i.get('stationtype'), 'desde', dt.datetime.fromtimestamp(int(i.get('createtime') or 0), LX).date())
    except Exception as e: print(st, 'info', type(e).__name__)
    for s in range(51, -1, -1):
        b = hoje - dt.timedelta(days=7 * s); a = b - dt.timedelta(days=6)
        for _ in range(3):
            try: r = get('https://api.ecowitt.net/api/v3/device/history?' + urllib.parse.urlencode(dict(EC, mac=MAC[st], start_date=f'{a} 00:00:00', end_date=f'{b} 23:59:59', cycle_type='30min', call_back='wind', wind_speed_unitid=7)))
            except RuntimeError: r = {}
            if r.get('code') == 0: break
            time.sleep(4)
        else: mal += 1; continue
        w = (r.get('data') or {}); w = w.get('wind') if isinstance(w, dict) else None
        for k, n in (('wind_speed', 'v'), ('wind_gust', 'g')):
            for t, v in (((w or {}).get(k) or {}).get('list') or {}).items():
                try: out.setdefault(int(t), {})[n] = float(v)
                except (TypeError, ValueError): pass
        time.sleep(.7)
    return out, mal
with ThreadPoolExecutor(2) as p: (a, ma), (b, mb) = p.map(estacao, (A, B))
print('semanas sem resposta:', ma, mb)
OM = {}
try:
    ns = {'__file__': os.path.abspath('sync/forecast.py')}; exec(open('sync/forecast.py', encoding='utf-8').read().split('import time')[0], ns)
    h = get(f"https://archive-api.open-meteo.com/v1/archive?latitude={ns['LAT']}&longitude={ns['LON']}&start_date={hoje - dt.timedelta(days=363)}&end_date={hoje - dt.timedelta(days=6)}&hourly=wind_speed_10m&timeformat=unixtime")['hourly']
    OM = {t: v for t, v in zip(h['time'], h['wind_speed_10m']) if v is not None}
except Exception as e: print('ERA5', type(e).__name__)
dia = lambda t: dt.datetime.fromtimestamp(t, LX).date()
def deg(W, n='g'): return sorted({w[n] for w in W if w.get(n)})[:4]
def grupo(chave):
    G = defaultdict(lambda: ([], [], []))
    for i, s in ((0, a), (1, b)):
        for t, w in s.items(): G[chave(dia(t))][i].append(w)
    for t, v in OM.items(): G[chave(dia(t))][2].append(v)
    return G
def mostra(k, x):
    v = [med([w['v'] for w in x[i] if 'v' in w]) for i in (0, 1)]; o = med(x[2])
    print(f"  {k} n {len(x[0])}/{len(x[1])} vel {v[0]:.1f}/{v[1]:.1f} razão {v[1] / v[0] if v[0] else 0:.2f} | contra ERA5 {v[0] / o if o else 0:.2f}/{v[1] / o if o else 0:.2f} | zeros {100 * med([w.get('v') == 0 for w in x[0]]):.0f}%/{100 * med([w.get('v') == 0 for w in x[1]]):.0f}% | degraus {deg(x[0])} {deg(x[1])}")
print('== por semana'); G = grupo(lambda d: d - dt.timedelta(days=d.weekday()))
for k in sorted(G): mostra(k, G[k])
# dias à volta de cada mudança do degrau da ILAMAS22 ou da ILAMAS7
D = grupo(lambda d: d); m = [(k, [min(deg(x[i]) or [0]) for i in (0, 1)]) for k, x in sorted(D.items()) if len(x[0]) + len(x[1]) > 20]
print('== dias em que muda o menor degrau')
for (k0, x), (k1, y) in zip(m, m[1:]):
    for i, st in ((0, A), (1, B)):
        if x[i] and y[i] and max(x[i], y[i]) / min(x[i], y[i]) > 1.25: print('  ', st, k0, x[i], '->', k1, y[i])
# efeito nas regras da app, com os dados que ela tem (js/modelos.js: f4cDia e traumaDia)
F = [('tmed', 'hr', 48.19, 335.13), ('tmed', 'chuva', 68.33, .2), ('hr', 'chuva', 292.31, 25.9), ('hr', 'vento', 331.25, 3.2), ('hr', 'rad', 321.38, 570.84), ('vento', 'chuva', 5.56, 4), ('chuva', 'rad', 3, 550.84), ('tmin', 'tmax', 38.31, 78.05)]
DB = {}
for l in open('sync/db/meteo.jsonl', encoding='utf-8'):
    if l.strip():
        o = json.loads(l)['data']
        if o.get('est') == B:
            for d, r in (o.get('dias') or {}).items(): DB[dt.date.fromisoformat(d)] = [x for x in r.get('h') or [] if x and x.get('t') is not None]
def res(h, f):
    m = lambda k: med([x[k] for x in h if x.get(k) is not None]) if any(x.get(k) is not None for x in h) else None; T = [x['t'] for x in h]; v = m('v')
    return dict(tmed=med(T), tmax=max(T), tmin=min(T), hr=m('hr'), chuva=sum(x.get('p') or 0 for x in h), vento=None if v is None else v / 3.6 / f, rad=m('rad'))
def f4c(d, f):
    H = [DB.get(d - dt.timedelta(days=j)) or [] for j in range(4)]
    if any(len(h) < 18 for h in H): return None
    R = [res(h, f) for h in H]; s = {k: None if any(r[k] is None for r in R) else sum(r[k] for r in R) for k in R[0]}
    return sum(s[x] is not None and s[y] is not None and s[x] >= i and s[y] >= j for x, y, i, j in F)
def trauma(d, f):
    h = DB.get(d) or []; g = max([x.get('g') or 0 for x in h] or [0])
    return g / f >= 50 if g else max([x.get('v') or 0 for x in h] or [0]) / f >= 25
print('== efeito na app por mês (base ILAMAS22): como está | com o vento a dividir por 2,2')
M = defaultdict(list)
for d in sorted(DB):
    if (hoje - d).days <= 365 and (n := f4c(d, 1)) is not None: M[f'{d:%Y-%m}'].append((n, f4c(d, 2.2), trauma(d, 1), trauma(d, 2.2)))
for k, x in M.items(): print(f'  {k} dias {len(x)} | Fire4CAST média {med([z[0] for z in x]):.1f} -> {med([z[1] for z in x]):.1f}; dias >=4: {sum(z[0] >= 4 for z in x)} -> {sum(z[1] >= 4 for z in x)}; >=5: {sum(z[0] >= 5 for z in x)} -> {sum(z[1] >= 5 for z in x)} | feridas por vento: {sum(z[2] for z in x)} -> {sum(z[3] for z in x)}')
