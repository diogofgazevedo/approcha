"""Vento das duas estações nos últimos 30 dias: SÓ LEITURA (Ecowitt, WU, Open-Meteo e a base). Não grava nada.
O registo é público: saem estatísticas e meteorologia, nunca chaves nem outros dados.
Uso: EC_APP EC_KEY WU_KEY no ambiente e sync/db descarregada (meteo config) -> python3 testes/ensaios/vento.py [dias]"""
import json, math, os, sys, time, urllib.parse, urllib.request, datetime as dt
from collections import Counter, defaultdict
from zoneinfo import ZoneInfo
LX = ZoneInfo('Europe/Lisbon'); N = int(sys.argv[1]) if len(sys.argv) > 1 else 30
A, B = 'ILAMAS7', 'ILAMAS22'; MAC = {A: 'BC:FF:4D:0F:BA:92', B: '50:02:91:47:92:4F'}
K = {k: os.environ.get(k, '') for k in ('EC_APP', 'EC_KEY', 'WU_KEY')}
hoje = dt.datetime.now(LX).date(); DIAS = [hoje - dt.timedelta(days=i) for i in range(N, -1, -1)]
def get(u, n=3):
    for i in range(n):
        try: return json.loads(urllib.request.urlopen(u, timeout=40).read() or b'{}')
        except Exception as e:
            if i == n - 1: raise RuntimeError(type(e).__name__ + ' ' + str(getattr(e, 'code', '')))   # o endereço leva a chave: não se mostra
            time.sleep(4 * (i + 1))
def nu(v):
    try: return float(v)
    except (TypeError, ValueError): return None
med = lambda a: sum(a) / len(a) if a else float('nan')
def pc(a, p): a = sorted(a); return a[min(len(a) - 1, int(p / 100 * len(a)))] if a else float('nan')
def corr(x, y):
    if len(x) < 3: return float('nan')
    a, b = med(x), med(y); s = math.sqrt(sum((i - a) ** 2 for i in x) * sum((j - b) ** 2 for j in y))
    return sum((i - a) * (j - b) for i, j in zip(x, y)) / s if s else float('nan')
loc = lambda t: dt.datetime.fromtimestamp(t, LX)
hm = lambda t: loc(t).strftime('%d-%m %H:%M')
def linha(*a): print('  '.join(str(x) for x in a))

# ---- 1. Ecowitt, 5 minutos
E, falhas, unid = {A: {}, B: {}}, [], defaultdict(set)
for st in (A, B):
    for d in DIAS:
        q = dict(application_key=K['EC_APP'], api_key=K['EC_KEY'], mac=MAC[st], start_date=f'{d} 00:00:00', end_date=f'{d} 23:59:59', cycle_type='5min',
                 call_back='outdoor,wind,solar_and_uvi', temp_unitid=1, wind_speed_unitid=7, solar_irradiance_unitid=16)
        try:
            for i in range(3):
                r = get('https://api.ecowitt.net/api/v3/device/history?' + urllib.parse.urlencode(q))
                if r.get('code') == 0: break
                time.sleep(5)
            D = r.get('data') or {}
            if r.get('code') != 0: raise RuntimeError(str(r.get('msg'))[:60])
        except RuntimeError as e: falhas.append(f'{st} {d}: {e}'); continue
        if not isinstance(D, dict): continue
        for g, k, n in (('wind', 'wind_speed', 'v'), ('wind', 'wind_gust', 'g'), ('wind', 'wind_direction', 'd'), ('outdoor', 'temperature', 't'), ('outdoor', 'humidity', 'hr'), ('solar_and_uvi', 'solar', 'rad')):
            s = ((D.get(g) or {}).get(k) or {}); unid[n].add(f"{st}:{s.get('unit')}")
            for t, v in (s.get('list') or {}).items():
                if nu(v) is not None: E[st].setdefault(int(t), {})[n] = nu(v)
        time.sleep(.8)
print(f'== 1. Cobertura ({DIAS[0]} a {DIAS[-1]}, leituras Ecowitt)'); print('falhas:', falhas or 'nenhuma'); print('unidades:', {k: sorted(v) for k, v in unid.items()})
for st in (A, B):
    T = sorted(E[st]); W = [E[st][t] for t in T]; ps = Counter(round((b - a) / 60) for a, b in zip(T, T[1:]))
    linha(st, len(T), 'leituras;', 'passo', ps.most_common(3), '; fora de múltiplos de 5 min:', sum(t % 300 != 0 for t in T), '; buracos >30 min:', [(hm(a), round((b - a) / 3600, 1)) for a, b in zip(T, T[1:]) if b - a > 1800][:12])
    for n in 'vg':
        a = [w[n] for w in W if n in w]
        linha('  ', n, 'n', len(a), 'média %.2f' % med(a), 'mediana %.1f p90 %.1f p99 %.1f máx %.1f' % (pc(a, 50), pc(a, 90), pc(a, 99), max(a)), 'zeros %.1f %%' % (100 * med([x == 0 for x in a])), 'valores distintos', len(set(a)), 'os menores', sorted(set(a))[:7])
    vg = [w for w in W if 'v' in w and 'g' in w]
    linha('   rajada < velocidade:', sum(w['g'] < w['v'] - .05 for w in vg), '; rajada/velocidade (v>=5): %.2f' % med([w['g'] / w['v'] for w in vg if w['v'] >= 5]))
    # presos: mesmo valor durante muito tempo; picos: um valor isolado
    for n, lim in (('d', 24), ('v', 24)):
        r, best, c = 1, [], None
        for x, y in zip(T, T[1:]):
            if E[st][x].get(n) == E[st][y].get(n) and y - x <= 600: r += 1
            else:
                if r >= lim: best.append((r * 5 // 60, hm(x), E[st][x].get(n)))
                r = 1
        linha('   ', n, 'parado >=2 h:', len(best), 'vezes;', 'as maiores (h, fim, valor)', sorted(best, reverse=True, key=lambda z: z[0])[:4])
    pic = [(E[st][y].get('g', 0), hm(y)) for x, y, z in zip(T, T[1:], T[2:]) if E[st][y].get('g', 0) >= 30 and E[st][y]['g'] > 2.5 * max(E[st][x].get('g', 0), E[st][z].get('g', 0), 1)]
    linha('    picos isolados de rajada:', len(pic), pic[:6])

# ---- 2. coincidentes
AR = lambda st: {round(t / 300): w for t, w in E[st].items()}
a, b = AR(A), AR(B); T = sorted(set(a) & set(b)); por = {}
print(f'\n== 2. Leituras coincidentes (mesmos 5 minutos): {len(T)}; só {A} {len(set(a) - set(b))}, só {B} {len(set(b) - set(a))}. Diferença = {B} menos {A}')
for n, nome in (('v', 'velocidade'), ('g', 'rajada')):
    P = [(t, a[t][n], b[t][n]) for t in T if n in a[t] and n in b[t]]; por[n] = P; X, Y = [p[1] for p in P], [p[2] for p in P]; D = [y - x for x, y in zip(X, Y)]
    linha(nome, 'n', len(P), 'médias %.2f / %.2f (razão %.2f)' % (med(X), med(Y), med(Y) / med(X)), 'dif média %+.2f, mediana %+.1f, absoluta %.2f' % (med(D), pc(D, 50), med([abs(z) for z in D])), 'p5 %+.1f p95 %+.1f' % (pc(D, 5), pc(D, 95)), 'r %.2f' % corr(X, Y), 'reta pela origem %.2f' % (sum(x * y for x, y in zip(X, Y)) / sum(x * x for x in X)))
    linha('   |dif| > 5: %.1f %%, > 10: %.1f %%, > 20: %.1f %%, > 30: %.2f %%' % tuple(100 * med([abs(z) > l for z in D]) for l in (5, 10, 20, 30)), f'; {B} maior em %.0f %%, menor em %.0f %%' % (100 * med([z > 0 for z in D]), 100 * med([z < 0 for z in D])))
    M = sorted(P, key=lambda p: -abs(p[2] - p[1]))[:6]; linha('   maiores:', [(hm(t * 300), x, y) for t, x, y in M])
    linha('   por escalão (média das duas):', [f'{lo}-{hi}: n {len(q)} razão {med([y for _, y in q]) / max(.01, med([x for x, _ in q])):.2f} dif {med([y - x for x, y in q]):+.1f}' for lo, hi in ((0, 5), (5, 10), (10, 20), (20, 35), (35, 200)) if (q := [(x, y) for x, y in zip(X, Y) if lo <= (x + y) / 2 < hi])])
    H = defaultdict(list); [H[loc(t * 300).hour // 3].append((x, y)) for t, x, y in P]
    linha('   por hora:', [f'{3 * k:02d}h {med([x for x, _ in q]):.1f}/{med([y for _, y in q]):.1f}' for k, q in sorted(H.items())])
print('por dia (velocidade média A/B, rajada máxima A/B):')
G = defaultdict(list); [G[loc(t * 300).date()].append(t) for t in T]
R = {d: (med([a[t]['v'] for t in q if 'v' in a[t]]), med([b[t]['v'] for t in q if 'v' in b[t]]), max(a[t].get('g', 0) for t in q), max(b[t].get('g', 0) for t in q), len(q)) for d, q in sorted(G.items())}
for d, r in R.items(): linha('  ', d.strftime('%d-%m'), '%5.1f /%5.1f  %.2f | %5.1f /%5.1f | n %d' % (r[0], r[1], r[1] / r[0] if r[0] else 0, r[2], r[3], r[4]))
print('hoje, de meia em meia hora (velocidade A/B, rajada máxima A/B, direção A/B):')
for q in range(48):
    z = [t for t in T if loc(t * 300).date() == hoje and (loc(t * 300).hour * 60 + loc(t * 300).minute) // 30 == q]
    if z: linha('  ', '%02d:%02d' % (q // 2, q % 2 * 30), '%.0f/%.0f' % (med([a[t].get('v', 0) for t in z]), med([b[t].get('v', 0) for t in z])), '%.0f/%.0f' % (max(a[t].get('g', 0) for t in z), max(b[t].get('g', 0) for t in z)), '%.0f/%.0f' % (a[z[-1]].get('d', -1), b[z[-1]].get('d', -1)))

# ---- 3. sincronização
print('\n== 3. Desfasamento: correlação da velocidade e da temperatura com B adiantado k minutos')
for n in ('v', 'g', 't'):
    r = {k * 5: corr(*zip(*[(a[t][n], b[t + k][n]) for t in a if n in a[t] and t + k in b and n in b[t + k]])) for k in range(-24, 25)}
    m = max(r, key=r.get); linha('  ', n, 'melhor em', m, 'min (%.3f); a zero %.3f; a +/-60 min %.3f / %.3f' % (r[m], r[0], r[-60], r[60]))

# ---- 4. direção
S8 = 'N NE E SE S SO O NO'.split(); sec = lambda x: S8[int((x % 360 + 22.5) // 45) % 8]
print('\n== 4. Direção (só com as duas a >= 5 km/h)')
P = [(a[t]['d'], b[t]['d'], a[t]['v'], b[t]['v'], a[t].get('g', 0), b[t].get('g', 0)) for t in T if {'d', 'v'} <= set(a[t]) and {'d', 'v'} <= set(b[t]) and a[t]['v'] >= 5 and b[t]['v'] >= 5]
df = [(p[1] - p[0] + 180) % 360 - 180 for p in P]; s, c = med([math.sin(math.radians(x)) for x in df]), med([math.cos(math.radians(x)) for x in df])
linha('n', len(P), f'rotação média {B}-{A} %+.0f°, concentração %.2f; a menos de 45°: %.0f %%' % (math.degrees(math.atan2(s, c)), math.hypot(s, c), 100 * med([abs(x) <= 45 for x in df])))
for i, st in ((0, A), (1, B)): linha('  ', st, 'sectores %', {k: round(100 * v / len(P)) for k, v in sorted(Counter(sec(p[i]) for p in P).items(), key=lambda z: -z[1])})
for ref, nome in ((1, B), (0, A)):
    print(f'   por sector visto por {nome}: n, velocidade A/B, razão, razão das rajadas, rotação')
    for k in S8:
        q = [p for p in P if sec(p[ref]) == k]
        if len(q) > 20: x = [(p[1] - p[0] + 180) % 360 - 180 for p in q]; linha('     ', k, len(q), '%.1f/%.1f' % (med([p[2] for p in q]), med([p[3] for p in q])), '%.2f' % (med([p[3] for p in q]) / med([p[2] for p in q])), '%.2f' % (med([p[5] for p in q]) / med([p[4] for p in q])), '%+.0f°' % math.degrees(math.atan2(med([math.sin(math.radians(z)) for z in x]), med([math.cos(math.radians(z)) for z in x]))))

# ---- 5. a mesma estação por outro caminho (WU) e uma referência independente (Open-Meteo, 10 m)
print('\n== 5. Cada estação por hora: Ecowitt x WU (unidades) x Open-Meteo a 10 m')
HE = {st: defaultdict(list) for st in (A, B)}
for st in (A, B):
    for t, w in E[st].items(): HE[st][t // 3600].append(w)
WU = {A: {}, B: {}}
for st in (A, B):
    f = Counter()
    for d in DIAS:
        try:
            for o in get(f"https://api.weather.com/v2/pws/history/hourly?stationId={st}&format=json&units=e&date={d:%Y%m%d}&apiKey={K['WU_KEY']}").get('observations', []): im = o.get('imperial') or {}; WU[st][(int(o['epoch']) - 1) // 3600] = (im.get('windspeedAvg'), im.get('windgustHigh'), o.get('winddirAvg'))
        except RuntimeError as e: f[str(e)] += 1
        time.sleep(.4)
    for i, n, fn in ((0, 'v', med), (1, 'g', max)):
        q = [(w[i] * 1.609, fn([x[n] for x in HE[st][h] if n in x])) for h, w in WU[st].items() if w[i] is not None and len([x for x in HE[st].get(h, []) if n in x]) >= 10]
        linha('  ', st, n, 'WU n', len(q), 'WU %.2f Ecowitt %.2f razão %.2f r %.3f' % (med([x for x, _ in q]), med([y for _, y in q]), med([y for _, y in q]) / (med([x for x, _ in q]) or 1), corr([x for x, _ in q], [y for _, y in q])) if q else '', dict(f) or '')
OM = {}
try:
    sys.path.insert(0, 'sync'); src = open('sync/forecast.py', encoding='utf-8').read().split('import time')[0]; ns = {'__file__': os.path.abspath('sync/forecast.py')}; exec(src, ns)
    h = get(ns['base'].replace('forecast_days=7', f'forecast_days=1&past_days={N}').replace('Europe%2FLisbon', 'GMT') + '&timeformat=unixtime&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m')['hourly']
    OM = {t // 3600: (v, g, d) for t, v, g, d in zip(h['time'], h['wind_speed_10m'], h['wind_gusts_10m'], h['wind_direction_10m']) if v is not None}
except Exception as e: print('Open-Meteo:', type(e).__name__)
for st in (A, B):
    for i, n, fn in ((0, 'v', med), (1, 'g', max)):
        q = [(o[i], fn([x[n] for x in HE[st][h] if n in x])) for h, o in OM.items() if len([x for x in HE[A].get(h, []) if n in x]) >= 10 and len([x for x in HE[B].get(h, []) if n in x]) >= 10]
        if q: linha('  ', st, n, 'modelo %.1f estação %.1f razão %.2f r %.2f n %d' % (med([x for x, _ in q]), med([y for _, y in q]), med([y for _, y in q]) / med([x for x, _ in q]), corr([x for x, _ in q], [y for _, y in q]), len(q)))
    q = [((math.degrees(math.atan2(med([math.sin(math.radians(x['d'])) for x in w]), med([math.cos(math.radians(x['d'])) for x in w]))) - OM[h][2] + 180) % 360 - 180) for h, l in HE[st].items() if h in OM and OM[h][0] >= 10 and len(w := [x for x in l if 'd' in x and x.get('v', 0) >= 3]) >= 6]
    if q: linha('  ', st, 'direção menos modelo %+.0f° (concentração %.2f, n %d)' % (math.degrees(math.atan2(med([math.sin(math.radians(z)) for z in q]), med([math.cos(math.radians(z)) for z in q]))), math.hypot(med([math.sin(math.radians(z)) for z in q]), med([math.cos(math.radians(z)) for z in q])), len(q)))

# ---- 6. base da app: o que lá está e os últimos 13 meses
L = lambda c: [json.loads(x) for x in open(f'sync/db/{c}.jsonl', encoding='utf-8') if x.strip()]
DB, fonte = {A: {}, B: {}}, defaultdict(Counter)
for o in L('meteo'):
    m = o['data']
    for d, r in (m.get('dias') or ({m['data']: m} if m.get('data') else {})).items():
        if m.get('est') in DB: DB[m['est']][d] = r
print('\n== 6. Base da app'); g = next((o['data'] for o in L('config') if o['id'] == 'geral'), {}); print('estação dos modelos:', g.get('estacao') or 'a primeira da lista')
for st in (A, B):
    q, qg, emp = [], [], 0
    for d in DIAS:
        r = DB[st].get(str(d)) or {}; fonte[st][str(r.get('fonte'))] += 1
        for x in r.get('h') or []:
            if not x: continue
            if x.get('viz') or x.get('era5'): emp += 1; continue
            k = int(dt.datetime(d.year, d.month, d.day, x['h'], tzinfo=LX).timestamp()) // 3600; w = HE[st].get(k, [])
            if len(w) >= 10:
                if x.get('v') is not None: q.append((x['v'], med([z['v'] for z in w if 'v' in z])))
                if x.get('g') is not None: qg.append((x['g'], max(z.get('g', 0) for z in w)))
    linha('  ', st, dict(fonte[st]), 'horas emprestadas', emp, *['| %s n %d base %.2f Ecowitt %.2f r %.3f' % (n, len(z), med([i for i, _ in z]), med([j for _, j in z]), corr([i for i, _ in z], [j for _, j in z])) for n, z in (('v', q), ('g', qg)) if z])
M = defaultdict(lambda: [[], [], [], []])
for d in sorted(set(DB[A]) & set(DB[B])):
    ra, rb = DB[A][d], DB[B][d]
    if ra.get('era5') or rb.get('era5'): continue
    for x, y in zip(ra.get('h') or [], rb.get('h') or []):
        if not x or not y or x.get('viz') or y.get('viz') or x.get('era5') or y.get('era5'): continue
        for i, n in ((0, 'v'), (2, 'g')):
            if x.get(n) is not None and y.get(n) is not None: M[d[:7]][i].append(x[n]); M[d[:7]][i + 1].append(y[n])
print('   mês: horas, velocidade A/B e razão, rajada A/B e razão, r')
for m in sorted(M)[-26:]: x = M[m]; linha('  ', m, len(x[0]), '%.1f/%.1f %.2f' % (med(x[0]), med(x[1]), med(x[1]) / (med(x[0]) or 1)), '%.1f/%.1f %.2f' % (med(x[2]), med(x[3]), med(x[3]) / (med(x[2]) or 1)), 'r %.2f' % corr(x[0], x[1]))

# ---- 7. o que muda nas contas da app, trocando só o vento
print('\n== 7. Efeito (mesmos dias, só muda o vento)')
def dia(st, d, outro=None):
    """Horas do dia da estação `st`, com o vento de `outro`; None se faltarem horas."""
    out = []
    for h in range(24):
        k = int(dt.datetime(d.year, d.month, d.day, h, tzinfo=LX).timestamp()) // 3600; w, z = HE[st].get(k, []), HE[outro or st].get(k, [])
        if len(w) < 6 or len(z) < 6: continue
        out.append({'t': med([x['t'] for x in w if 't' in x]), 'hr': med([x['hr'] for x in w if 'hr' in x]), 'rad': med([x.get('rad', 0) for x in w]), 'v': med([x['v'] for x in z if 'v' in x]), 'g': max(x.get('g', 0) for x in z)})
    return out if len(out) >= 22 else None
def et0(h, u10, d, alt=128, lat=39.23):
    T = [x['t'] for x in h]; tm = (max(T) + min(T)) / 2; es = lambda t: .6108 * math.exp(17.27 * t / (t + 237.3)); e_s = (es(max(T)) + es(min(T))) / 2; ea = med([es(x['t']) * x['hr'] / 100 for x in h])
    J = d.timetuple().tm_yday; f = math.radians(lat); dr = 1 + .033 * math.cos(2 * math.pi * J / 365); de = .409 * math.sin(2 * math.pi * J / 365 - 1.39); ws = math.acos(-math.tan(f) * math.tan(de))
    Ra = 24 * 60 / math.pi * .082 * dr * (ws * math.sin(f) * math.sin(de) + math.cos(f) * math.cos(de) * math.sin(ws)); Rs = med([x['rad'] for x in h]) * .0864; Rso = (.75 + 2e-5 * alt) * Ra
    Rn = .77 * Rs - 4.903e-9 * ((max(T) + 273.16) ** 4 + (min(T) + 273.16) ** 4) / 2 * (.34 - .14 * math.sqrt(ea)) * (1.35 * min(1, max(.3, Rs / Rso)) - .35)
    D = 4098 * es(tm) / (tm + 237.3) ** 2; ga = .665e-3 * 101.3 * ((293 - .0065 * alt) / 293) ** 5.26
    return max(0, (.408 * D * Rn + ga * 900 / (tm + 273) * u10 * (e_s - ea)) / (D + ga * (1 + .34 * u10)))
S = {x: {d: dia(B, d, x) for d in DIAS} for x in (A, B)}; C = B + ' a dividir por 2,2'; S[C] = {d: h and [{**z, 'v': z['v'] / 2.2, 'g': z['g'] / 2.2} for z in h] for d, h in S[B].items()}; ok = [d for d in DIAS if S[A][d] and S[B][d]]
for x in (A, C, B):
    v = {d: med([z['v'] for z in S[x][d]]) / 3.6 for d in ok}; q4 = [d for d in ok if all(d - dt.timedelta(days=j) in v for j in range(4))]; s4 = [sum(v[d - dt.timedelta(days=j)] for j in range(4)) for d in q4]
    linha('   vento de', x, '| ET0 simulada %.2f mm/dia (soma %.1f em %d dias)' % ((e := med([et0(S[x][d], v[d], d) for d in ok])), e * len(ok), len(ok)), '| Fire4CAST, vento em 4 dias >= 3,2 m/s: %d, >= 4: %d, de %d; soma média %.1f' % (sum(z >= 3.2 for z in s4), sum(z >= 4 for z in s4), len(s4), med(s4)), '| dias com rajada >= 50: %d' % sum(max(z['g'] for z in S[x][d]) >= 50 for d in ok), '| só com médias >= 25: %d' % sum(max(z['v'] for z in S[x][d]) >= 25 for d in ok))
hh = [(med([x['v'] for x in HE[A][k] if 'v' in x]), med([x['v'] for x in HE[B][k] if 'v' in x]), max(x.get('g', 0) for x in HE[A][k]), max(x.get('g', 0) for x in HE[B][k])) for k in HE[A] if len(HE[A][k]) >= 10 and len(HE[B].get(k, [])) >= 10 and 6 <= loc(k * 3600).hour < 21]
f = lambda v, g, l=(15, 30): v < l[0] and g < l[1]
linha('   com', C, '| calmas %.0f %%' % (100 * med([f(x[1] / 2.2, x[3] / 2.2) for x in hh])), '| decisão diferente da', A, '%.0f %%' % (100 * med([f(x[0], x[2]) != f(x[1] / 2.2, x[3] / 2.2) for x in hh])), '| >= 19 km/h %.0f %%' % (100 * med([x[1] / 2.2 >= 19 for x in hh])))
linha('   horas 6-21 h', len(hh), '| calmas (v<15 e rajada<30):', A, '%.0f %%' % (100 * med([f(x[0], x[2]) for x in hh])), B, '%.0f %%' % (100 * med([f(x[1], x[3]) for x in hh])), '| decisão diferente %.0f %%' % (100 * med([f(x[0], x[2]) != f(x[1], x[3]) for x in hh])), '| >= 19 km/h (aviso da ficha):', A, '%.0f %%' % (100 * med([x[0] >= 19 for x in hh])), B, '%.0f %%' % (100 * med([x[1] >= 19 for x in hh])))
# leitura instantânea contra a média da hora (o que o «agora» e a ficha mostram)
for st in (A, B): z = [abs(w['v'] - med([x['v'] for x in l if 'v' in x])) for l in HE[st].values() if len(l) >= 10 for w in l if 'v' in w]; linha('  ', st, 'uma leitura isolada afasta-se da média da sua hora: média %.1f, p95 %.1f, máx %.1f km/h' % (med(z), pc(z, 95), max(z)))
