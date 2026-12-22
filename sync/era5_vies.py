#!/usr/bin/env python3
"""Afere o ERA5 pela estação: é daqui que saem as constantes ERA5_HR e ERA5_P do sync.py.

Uso:  python3 era5_vies.py DUMP [ESTACAO]        (DUMP = sync/db/meteo.jsonl)

Compara hora a hora o que a estação mediu com o que o ERA5 dá para o mesmo sítio e a mesma hora,
usando só as horas que são mesmo da estação (as que o ERA5 preencheu trazem 'e' e ficam de fora).
Mostra o desvio da temperatura (e o que aconteceria se se corrigisse), o da humidade — que conta
para as horas >= 90 %, que são a molhagem foliar estimada dos modelos de doença — e o rácio da
chuva. Medido a 17-12-2026 em 14 738 horas de 2025-2026 na ILAMAS7: temperatura +0,07 °C (não se
corrige, corrigir piora os indicadores do dia), humidade +6,2 % (ERA5_HR = 6) e chuva 1,18×
(ERA5_P = 1,18). Repetir de vez em quando, à medida que a estação junta anos.
"""
import json, sys, math, collections, statistics as st, urllib.request, urllib.parse

dump = sys.argv[1]
EST = sys.argv[2] if len(sys.argv) > 2 else 'ILAMAS7'
POS = {'ILAMAS7': (39.22978, -9.054172), 'ILAMAS22': (39.232568, -9.050087)}

S = {}
for line in open(dump):
    line = line.strip()
    if not line: continue
    o = json.loads(line); d = o.get('data') or {}
    if not isinstance(d.get('dias'), dict) or d.get('est') != EST: continue
    for k, v in d['dias'].items():
        for x in (v.get('h') or []):
            if x and not x.get('e') and not x.get('viz') and x.get('t') is not None: S[(k, x['h'])] = x
if not S: sys.exit(f'{EST}: sem horas da estação no dump')
ds = sorted({k for k, _ in S}); a, b = ds[0], ds[-1]
print(f'{EST}: {len(S)} horas da estação, de {a} a {b}')

q = dict(latitude=POS[EST][0], longitude=POS[EST][1], start_date=a, end_date=b, timezone='Europe/Lisbon',
         models='era5_seamless', hourly='temperature_2m,relative_humidity_2m,precipitation')
with urllib.request.urlopen('https://archive-api.open-meteo.com/v1/archive?' + urllib.parse.urlencode(q), timeout=180) as r:
    H = json.loads(r.read())['hourly']
E = {(t[:10], int(t[11:13])): (H['temperature_2m'][i], H['relative_humidity_2m'][i], H['precipitation'][i] or 0.0)
     for i, t in enumerate(H['time']) if H['temperature_2m'][i] is not None}
par = [(k, S[k], E[k]) for k in sorted(S) if k in E]
print(f'{len(par)} horas comparáveis')

dt_ = [s['t'] - e[0] for _, s, e in par]
print('TEMPERATURA  desvio %+.2f °C (mediana %+.2f, dp %.2f) — não se corrige' % (
      sum(dt_) / len(dt_), st.median(dt_), st.pstdev(dt_)))
dh = [(s['hr'] - e[1]) for _, s, e in par if s.get('hr') is not None and e[1] is not None]
print('HUMIDADE     desvio %+.1f %% (dp %.1f)' % (sum(dh) / len(dh), st.pstdev(dh)))
hp = [(s, e) for _, s, e in par if s.get('hr') is not None and e[1] is not None]
for off in (0, 3, 6, 9):
    ac = sum(1 for s, e in hp if (s['hr'] >= 90) == (min(100, e[1] + off) >= 90)) / len(hp)
    print('   ERA5_HR = %d: horas >= 90 %% na estação %d, no ERA5 %d, acerto %.3f' % (
          off, sum(1 for s, e in hp if s['hr'] >= 90), sum(1 for s, e in hp if min(100, e[1] + off) >= 90), ac))
sp, ep = sum(s['p'] for _, s, e in par), sum(e[2] for _, s, e in par)
print('CHUVA        estação %.0f mm, ERA5 %.0f mm — ERA5_P = %.2f' % (sp, ep, sp / ep if ep else 0))

# o que o ERA5 faria aos indicadores do dia (sem correção da temperatura)
DS, DE = collections.defaultdict(dict), collections.defaultdict(dict)
for (k, h), s, e in par: DS[k][h] = s['t']; DE[k][h] = e[0]
dias = [k for k in DS if len(DS[k]) >= 23]
for i, lab, f in ((0, 'tmin', min), (1, 'tmax', max), (2, 'tmed', lambda v: sum(v) / len(v)),
                  (3, 'horas < 7,2 °C', lambda v: sum(1 for t in v if t < 7.2))):
    er = [f(list(DE[k].values())) - f(list(DS[k].values())) for k in dias]
    print('   %-14s desvio %+.2f  erro médio %.2f' % (lab, sum(er) / len(er), math.sqrt(sum(x * x for x in er) / len(er))))
