#!/usr/bin/env python3
"""Vai buscar o histórico horário Weather Underground (PWS) e escreve um JSON por estação-dia,
no formato da coleção `meteo` da aplicação. Uso: WU_KEY=... wu_sync.py OUTDIR START END EST1 [EST2...]"""
import json, os, sys, time, urllib.request, urllib.error, datetime as dt
KEY = os.environ['WU_KEY']; out, start, end, *stations = sys.argv[1:]
os.makedirs(out, exist_ok=True)
f2c = lambda f: None if f is None else round((f - 32) * 5 / 9, 1)
def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                return json.loads(r.read() or b'{"observations":[]}')
        except urllib.error.HTTPError as e:
            if e.code in (401, 429): print('LIMITE de pedidos atingido', file=sys.stderr); sys.exit(3)
            err = e; time.sleep(3 * (i + 1))
        except Exception as e:
            err = e; time.sleep(3 * (i + 1))
    raise err
d0, d1 = dt.date.fromisoformat(start), dt.date.fromisoformat(end)
n = 0
for st in stations:
    d = d1
    while d >= d0:
        if os.path.exists(os.path.join(out, f'{st}_{d}.json')) and d < d1 - dt.timedelta(days=1):
            d -= dt.timedelta(days=1); continue
        url = f"https://api.weather.com/v2/pws/history/hourly?stationId={st}&format=json&units=e&date={d:%Y%m%d}&apiKey={KEY}"
        try: obs = get(url).get('observations', [])
        except Exception as e: print('ERRO', st, d, e, file=sys.stderr); obs = []
        h = [None] * 24; prev = 0.0
        for o in sorted(obs, key=lambda x: x['obsTimeLocal']):
            hr_ = int(o['obsTimeLocal'][11:13]); im = o.get('imperial') or {}
            tot = im.get('precipTotal') or 0.0
            p = max(0.0, tot - prev) if tot >= prev else tot; prev = tot
            t = f2c(im.get('tempAvg'))
            if t is None: continue
            h[hr_] = {'h': hr_, 't': t, 'hr': o.get('humidityAvg'), 'p': round(p * 25.4, 2), 'w': None,
                      'v': None if im.get('windspeedAvg') is None else round(im['windspeedAvg'] * 1.609, 1),
                      'rad': o.get('solarRadiationHigh')}
        hs = [x for x in h if x]
        if hs:
            ts = [x['t'] for x in hs]; hrs = [x['hr'] for x in hs if x['hr'] is not None]
            doc = {'id': f'{st}_{d}', 'est': st, 'data': str(d), 'h': h, 'fonte': 'Weather Underground',
                   'tmin': min(ts), 'tmax': max(ts), 'tmed': round(sum(ts) / len(ts), 2),
                   'hr': round(sum(hrs) / len(hrs), 1) if hrs else None,
                   'chuva': round(sum(x['p'] for x in hs), 2),
                   'molh': sum(1 for x in hs if x['p'] >= 0.2 or (x['hr'] or 0) >= 90),
                   '_upd': int(time.time() * 1000)}
            json.dump(doc, open(os.path.join(out, f'{st}_{d}.json'), 'w'), separators=(',', ':'))
            n += 1
        d -= dt.timedelta(days=1); time.sleep(2.1)
print('dias escritos:', n)
