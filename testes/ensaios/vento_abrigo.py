"""O corte do eucaliptal a noroeste da ILAMAS22 (fim de julho de 2026) mudou o vento, ou mudou o aparelho? SÓ LEITURA.
A: exposição real (depende da direção). B: escala do anemómetro (igual em todas as direções). C: as duas.
O que um multiplicador não altera: calmas, rajada/média, alinhamento da direção, humidade, radiação. O que o vento não altera: os degraus."""
import json, math, os, random, sys, time, urllib.parse, urllib.request, datetime as dt
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
LX = ZoneInfo('Europe/Lisbon'); A, B = 'ILAMAS7', 'ILAMAS22'; MAC = {A: 'BC:FF:4D:0F:BA:92', B: '50:02:91:47:92:4F'}
hoje = dt.datetime.now(LX).date(); D = dt.date; random.seed(3); OUT = {}
def get(u, n=3):
    for i in range(n):
        try: return json.loads(urllib.request.urlopen(u, timeout=60).read() or b'{}')
        except Exception as e:
            if i == n - 1: raise RuntimeError(type(e).__name__ + str(getattr(e, 'code', '')))
            time.sleep(4 * (i + 1))
med = lambda a: sum(a) / len(a) if a else float('nan')
def pc(a, p): a = sorted(a); return a[min(len(a) - 1, int(p / 100 * len(a)))] if a else float('nan')
S8 = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']; sec = lambda x: S8[int((x % 360 + 22.5) // 45) % 8]
rd = lambda x, n=2: None if x is None or x != x else round(x, n)
def bloco(t): print('\n== ' + t, flush=True)
# ---- referência independente: reanálise ERA5 (não usa estas estações)
ns = {'__file__': os.path.abspath('sync/forecast.py')}; exec(open('sync/forecast.py', encoding='utf-8').read().split('import time')[0], ns)
h = get(f"https://archive-api.open-meteo.com/v1/archive?latitude={ns['LAT']}&longitude={ns['LON']}&elevation={ns['ELEV']}&models=era5&start_date=2024-12-01&end_date={hoje - dt.timedelta(days=6)}&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m,relative_humidity_2m,temperature_2m,et0_fao_evapotranspiration&timeformat=unixtime")['hourly']
OM = {t // 3600: dict(v=v, d=d, g=g, hr=hr, t=T, et=et) for t, v, d, g, hr, T, et in zip(h['time'], h['wind_speed_10m'], h['wind_direction_10m'], h['wind_gusts_10m'], h['relative_humidity_2m'], h['temperature_2m'], h['et0_fao_evapotranspiration']) if v is not None and d is not None}
print('ERA5:', len(OM), 'horas')
# ---- base da app, só horas medidas pela própria estação
DB = {A: {}, B: {}}
for l in open('sync/db/meteo.jsonl', encoding='utf-8'):
    if not l.strip(): continue
    m = json.loads(l)['data']
    if m.get('est') not in DB: continue
    for d, r in (m.get('dias') or {}).items():
        if d < '2024-12-01' or r.get('era5'): continue
        dd = D.fromisoformat(d)
        for x in r.get('h') or []:
            if x and not x.get('viz') and not x.get('e') and x.get('t') is not None: DB[m['est']][int(dt.datetime(dd.year, dd.month, dd.day, x['h'], tzinfo=LX).timestamp()) // 3600] = x
dia = lambda k: dt.datetime.fromtimestamp(k * 3600, LX).date()
PER = {'2025 ago-dez': (D(2025, 8, 1), D(2025, 12, 25)), '2026 ago-dez': (D(2026, 8, 1), D(2026, 12, 25)), '2026 jun14-jul26': (D(2026, 6, 14), D(2026, 7, 26)), '2026 jul29-set7': (D(2026, 7, 29), D(2026, 9, 7)), 'antes (dez24-jul26)': (D(2024, 12, 1), D(2026, 7, 26))}
em = lambda k, p: PER[p][0] <= dia(k) <= PER[p][1]
COM = [k for k in DB[A] if k in DB[B] and k in OM and DB[A][k].get('v') is not None and DB[B][k].get('v') is not None]
HP = {p: [k for k in COM if em(k, p)] for p in PER}
def razoes(ks): e, a, b = (sum(x) for x in ([OM[k]['v'] for k in ks], [DB[A][k]['v'] for k in ks], [DB[B][k]['v'] for k in ks])); return (a / e, b / e, b / a) if e and a else (float('nan'),) * 3
def ic(k0, k1, f, n=400):
    """Intervalo de 90 %, a sortear dias inteiros."""
    g = []; X, Y = defaultdict(list), defaultdict(list); [X[dia(k)].append(k) for k in k0]; [Y[dia(k)].append(k) for k in k1]
    if len(X) < 5 or len(Y) < 5: return [None, None]
    for _ in range(n):
        s = [[k for d in random.choices(list(Z), k=len(Z)) for k in Z[d]] for Z in (X, Y)]
        try: g.append(f(*s))
        except ZeroDivisionError: pass
    g = [x for x in g if x == x]; return [rd(pc(g, 5)), rd(pc(g, 95))]
bloco('1. Velocidade por direção do vento no ERA5 (>= 8 km/h): razões e quanto cresceram')
for p0, p1 in (('2025 ago-dez', '2026 ago-dez'), ('2026 jun14-jul26', '2026 jul29-set7'), ('antes (dez24-jul26)', '2026 ago-dez')):
    print(f'-- {p0} -> {p1}: setor, horas, ILAMAS7/ERA5, ILAMAS22/ERA5, ILAMAS22/ILAMAS7, crescimento de cada (IC 90 %)'); T = []
    for s in S8 + ['todas', 'O+NO+N', 'as outras']:
        q = lambda p: [k for k in HP[p] if OM[k]['v'] >= 8 and (s == 'todas' or sec(OM[k]['d']) == s or s == 'O+NO+N' and sec(OM[k]['d']) in ('O', 'NO', 'N') or s == 'as outras' and sec(OM[k]['d']) not in ('O', 'NO', 'N'))]
        a, b = q(p0), q(p1)
        if len(a) < 30 or len(b) < 30: print('  ', s, len(a), len(b), 'poucas horas'); continue
        x, y = razoes(a), razoes(b); F = [y[i] / x[i] for i in range(3)]; I = [ic(a, b, lambda u, v, i=i: razoes(v)[i] / razoes(u)[i]) for i in range(3)]
        vm = [med([DB[e][k]['v'] for k in z]) for z in (a, b) for e in (A, B)]
        T.append(dict(s=s, n=[len(a), len(b)], r0=[rd(z) for z in x], r1=[rd(z) for z in y], F=[rd(z) for z in F], ic=I, vm=[rd(z, 1) for z in vm]))
        print('  ', s, len(a), len(b), '| %.2f->%.2f | %.2f->%.2f | %.2f->%.2f |' % (x[0], y[0], x[1], y[1], x[2], y[2]), 'I7 x%.2f %s | I22 x%.2f %s | I22/I7 x%.2f %s' % (F[0], I[0], F[1], I[1], F[2], I[2]), 'médias I7 %.1f->%.1f I22 %.1f->%.1f' % (vm[0], vm[2], vm[1], vm[3]))
    OUT.setdefault('setores', {})[p0 + '|' + p1] = T
bloco('2. Mês a mês desde dez-2024: ILAMAS7/ERA5, ILAMAS22/ERA5, ILAMAS22/ILAMAS7')
M = defaultdict(list); [M[f'{dia(k):%Y-%m}'].append(k) for k in COM]; OUT['meses'] = []
for m, ks in sorted(M.items()):
    if len(ks) > 100: r = razoes(ks); OUT['meses'].append([m, len(ks), *map(rd, r)]); print('  ', m, len(ks), '%.2f %.2f %.2f' % r)
dd = defaultdict(list); [dd[dia(k)].append(k) for k in COM if D(2026, 7, 1) <= dia(k) <= D(2026, 8, 25)]
OUT['dias'] = [[str(d), len(k), *map(rd, razoes(k))] for d, k in sorted(dd.items()) if len(k) >= 12]; print('dia a dia:', *[(x[0][5:], x[3], x[4]) for x in OUT['dias']])
# ---- Ecowitt 30 min de 2026: rajada, direção e calmas
EC = dict(application_key=os.environ.get('EC_APP', ''), api_key=os.environ.get('EC_KEY', ''))
def estacao(st):
    out, mal = {}, 0
    for s in range(51, -1, -1):
        b = hoje - dt.timedelta(days=7 * s); a = b - dt.timedelta(days=6)
        for _ in range(3):
            try: r = get('https://api.ecowitt.net/api/v3/device/history?' + urllib.parse.urlencode(dict(EC, mac=MAC[st], start_date=f'{a} 00:00:00', end_date=f'{b} 23:59:59', cycle_type='30min', call_back='outdoor,wind,solar_and_uvi', temp_unitid=1, wind_speed_unitid=7, solar_irradiance_unitid=16)))
            except RuntimeError: r = {}
            if r.get('code') == 0: break
            time.sleep(5)
        else: mal += 1; continue
        w = r.get('data') if isinstance(r.get('data'), dict) else {}
        for g, k, n in (('wind', 'wind_speed', 'v'), ('wind', 'wind_gust', 'g'), ('wind', 'wind_direction', 'd'), ('solar_and_uvi', 'solar', 'rad'), ('outdoor', 'temperature', 't'), ('outdoor', 'humidity', 'hr')):
            for t, v in (((w.get(g) or {}).get(k) or {}).get('list') or {}).items():
                try: out.setdefault(int(t), {})[n] = float(v)
                except (TypeError, ValueError): pass
        time.sleep(.8)
    return out, mal
with ThreadPoolExecutor(2) as p: E = dict(zip((A, B), p.map(estacao, (A, B))))
print('\nEcowitt 30 min, semanas sem resposta:', E[A][1], E[B][1]); E = {k: v[0] for k, v in E.items()}
CORTE = int(dt.datetime(2026, 7, 28, tzinfo=LX).timestamp()); per = lambda t: 'antes' if t < CORTE else 'depois'
bloco('3. Degraus da rajada: todos os valores que o aparelho publicou')
def ajuste(vals):
    """Degrau em m/s que melhor explica os valores (contados), e o erro médio em fração do degrau."""
    best = None
    for i in range(30, 201):
        s = i / 100; e = sum(n * abs(v / 3.6 / s - round(v / 3.6 / s)) for v, n in vals.items()) / sum(vals.values())
        if (best is None or e < best[1]): best = (s, e)
    return best
OUT['degraus'] = {}
for st in (A, B):
    for p in ('antes', 'depois'):
        c = Counter(w['g'] for t, w in E[st].items() if w.get('g') and per(t) == p and abs(t - CORTE) > 2 * 86400); b = ajuste({v: n for v, n in c.items() if v < 40})
        OUT['degraus'][st + ' ' + p] = [[v, n] for v, n in sorted(c.items()) if v < 45]
        print('  ', st, p, 'leituras', sum(c.values()), 'valores distintos', len(c), '| melhor degrau %.2f m/s = %.2f km/h (erro %.2f)' % (b[0], b[0] * 3.6, b[1]), '|', [f'{v}x{n}' for v, n in sorted(c.items())][:16])
novos = [2.2 * x for x in range(0)]; perto = lambda v, s: abs(v / 3.6 / s - round(v / 3.6 / s)) * s < .07
vel = [(t, w['g']) for t, w in sorted(E[B].items()) if w.get('g') and abs(t - CORTE) < 9 * 86400]
so_v = [t for t, g in vel if perto(g, .51) and not perto(g, 1.122)]; so_n = [t for t, g in vel if perto(g, 1.122) and not perto(g, .51)]; f = lambda t: dt.datetime.fromtimestamp(t, LX).strftime('%d-%m %H:%M')
print('   só do degrau antigo: última', f(so_v[-1]) if so_v else None, '| só do novo: primeira', f(so_n[0]) if so_n else None); print('   por dia (só antigo / só novo):', {x: (sum(f(t)[:5] == x for t in so_v), sum(f(t)[:5] == x for t in so_n)) for x in sorted({f(t)[:5] for t, _ in vel}, key=lambda z: (z[3:], z[:2]))})
i = [n for n, (t, g) in enumerate(vel) if so_n and t >= so_n[0]]; print('   leituras à volta da troca:', [(f(t), g) for t, g in vel[max(0, i[0] - 14):i[0] + 8]] if i else '')
# WU: 5 minutos à volta da troca, e amostras antigas
WK = os.environ.get('WU_KEY', '')
def wu(st, d):
    try: return get(f'https://api.weather.com/v2/pws/history/all?stationId={st}&format=json&units=e&numericPrecision=decimal&date={d:%Y%m%d}&apiKey={WK}').get('observations', [])
    except RuntimeError as e: return []
print('   WU, 5 min (hora, rajada máx. I22 em km/h, velocidade I22 / I7, direção I22 / I7):'); cinco = {}
for d in (D(2026, 7, 27), D(2026, 7, 28)):
    for st in (A, B):
        for o in wu(st, d): m = o.get('imperial') or {}; cinco.setdefault(int(o['epoch']) // 300, {})[st] = (m.get('windgustHigh'), m.get('windspeedAvg'), o.get('winddirAvg'))
        time.sleep(2.1)
km = lambda x: None if x is None else round(x * 1.609, 1); L5 = [(t * 300, km(w[B][0]), km(w[B][1]), km(w[A][1]) if A in w else None, w[B][2], w[A][2] if A in w else None) for t, w in sorted(cinco.items()) if B in w]
n5 = [t for t, g, *_ in L5 if g and perto(g, 1.122) and not perto(g, .51)]; v5 = [t for t, g, *_ in L5 if g and perto(g, .51) and not perto(g, 1.122)]
print('   última só antiga', f(v5[-1]) if v5 else None, 'primeira só nova', f(n5[0]) if n5 else None, 'leituras', len(L5)); corte5 = n5[0] if n5 else CORTE
for r in [r for r in L5 if abs(r[0] - corte5) <= 5400]: print('     ', f(r[0]), *r[1:])
OUT['cinco'] = [[r[0], *r[1:]] for r in L5]
for d in (D(2023, 9, 15), D(2023, 10, 10), D(2023, 11, 10), D(2024, 12, 15), D(2025, 3, 15), D(2025, 6, 15), D(2025, 9, 15), D(2025, 12, 10), D(2026, 6, 20), D(2026, 9, 20)):
    c = Counter(km((o.get('imperial') or {}).get('windgustHigh')) for o in wu(B, d)); c.pop(None, None); c.pop(0, None); b = ajuste({v: n for v, n in c.items() if v and v < 40}) if len(c) > 3 else None
    print('   WU', d, B, 'degrau', b and '%.2f km/h (erro %.2f)' % (b[0] * 3.6, b[1]), sorted(v for v in c if v is not None)[:7]); time.sleep(2.1)
bloco('4. O que um multiplicador não altera: calmas, rajada/média, alinhamento (setor do ERA5 >= 8 km/h)')
OUT['invariantes'] = {}
for nome, q0, q1 in (('verão: 14jun-26jul | 29jul-7set', ('2026 jun14-jul26'), ('2026 jul29-set7')), ('2026: antes | depois', None, None)):
    print('--', nome); T = []
    for s in ['N', 'NO', 'O', 'O+NO+N', 'as outras', 'todas']:
        linha = [s]
        for st in (A, B):
            for i in (0, 1):
                q = []
                for t, w in E[st].items():
                    k = t // 3600; o = OM.get(k)
                    if not o or o['v'] < 8 or 'v' not in w or (em(k, (q0, q1)[i]) if q0 else (t < CORTE - 86400 if i == 0 else t > CORTE + 86400)) is False: continue
                    z = sec(o['d']); ok = s == 'todas' or z == s or s == 'O+NO+N' and z in ('O', 'NO', 'N') or s == 'as outras' and z not in ('O', 'NO', 'N')
                    if ok: q.append((w, o))
                cal = 100 * med([w['v'] == 0 for w, _ in q]); gv = (lambda y: sum(w['g'] for w in y) / sum(w['v'] for w in y) if y else float('nan'))([w for w, o in q if w['v'] > 0 and 'g' in w])
                df = [math.radians(w['d'] - o['d']) for w, o in q if w['v'] > 0 and 'd' in w]; S, C = med([math.sin(x) for x in df]), med([math.cos(x) for x in df]); linha.append((len(q), rd(cal, 1), rd(gv), rd(math.degrees(math.atan2(S, C)), 0) if df else None, rd(math.hypot(S, C))))
        T.append(linha); print('  ', s, '| I7 antes, depois', linha[1], linha[2], '| I22 antes, depois', linha[3], linha[4])
    OUT['invariantes'][nome] = T
print('   (n, % de calmas, rajada/velocidade, desvio da direção, concentração)')
bloco('5. Rosa medida pela própria ILAMAS22 (30 min, v > 0): % e velocidade média por setor; mesmas horas nas duas')
OUT['rosa'] = {}
for p in ('2026 jun14-jul26', '2026 jul29-set7'):
    q = [(E[B][t], E[A][t]) for t in E[B] if t in E[A] and em(t // 3600, p) and 'd' in E[B][t] and 'v' in E[B][t] and 'v' in E[A][t]]; g = defaultdict(list); [g[sec(b['d'])].append((b['v'], a['v'], b.get('g', 0))) for b, a in q if b['v'] > 0]; tot = sum(map(len, g.values()))
    OUT['rosa'][p] = {s: [rd(100 * len(g[s]) / tot, 1), *(rd(med([z[i] for z in g[s]]), 1) for i in range(3)), rd(pc([z[2] for z in g[s]], 95), 1)] for s in S8}; print('  ', p, len(q), OUT['rosa'][p])
bloco('6. Microclima: ILAMAS22 menos ILAMAS7, mesma época de 2025 e de 2026 (dias com as duas completas)')
def diario(p):
    g = defaultdict(list); [g[dia(k)].append(k) for k in HP[p] if DB[A][k].get('hr') is not None and DB[B][k].get('hr') is not None]; R = {}
    for d, ks in g.items():
        if len(ks) < 22: continue
        x = {e: [DB[e][k] for k in ks] for e in (A, B)}; hh = [dt.datetime.fromtimestamp(k * 3600, LX).hour for k in ks]; f = lambda e: dict(tmax=max(z['t'] for z in x[e]), tmin=min(z['t'] for z in x[e]), hr=med([z['hr'] for z in x[e]]), hr_dia=med([z['hr'] for z, u in zip(x[e], hh) if 11 <= u < 18]), hr_noite=med([z['hr'] for z, u in zip(x[e], hh) if u < 6]), h90=sum(z['hr'] >= 90 for z in x[e]), h85=sum(z['hr'] >= 85 for z in x[e]))
        a, b = f(A), f(B); R[d] = {k: b[k] - a[k] for k in a}; R[d]['_b'] = b; R[d]['nw'] = (lambda z: z in ('O', 'NO', 'N'))(sec(math.degrees(math.atan2(sum(OM[k]['v'] * math.sin(math.radians(OM[k]['d'])) for k in ks), sum(OM[k]['v'] * math.cos(math.radians(OM[k]['d'])) for k in ks)))))
    return R
OUT['micro'] = {}
for p0, p1 in (('2025 ago-dez', '2026 ago-dez'), ('2026 jun14-jul26', '2026 jul29-set7')):
    X, Y = diario(p0), diario(p1); print('--', p0, len(X), 'dias ->', p1, len(Y), 'dias')
    for k, u in (('tmax', '°C'), ('tmin', '°C'), ('hr', '%'), ('hr_dia', '% 11-18h'), ('hr_noite', '% 0-6h'), ('h90', 'h/dia HR>=90'), ('h85', 'h/dia HR>=85')):
        def boot(sel):
            a, b = [r[k] for r in X.values() if sel(r)], [r[k] for r in Y.values() if sel(r)]
            if len(a) < 5 or len(b) < 5: return None
            z = [med(random.choices(b, k=len(b))) - med(random.choices(a, k=len(a))) for _ in range(600)]; return [len(a), len(b), rd(med(a)), rd(med(b)), rd(med(b) - med(a)), rd(pc(z, 5)), rd(pc(z, 95))]
        r = dict(todos=boot(lambda r: True), nw=boot(lambda r: r['nw']), outros=boot(lambda r: not r['nw'])); OUT['micro'][f'{p0}|{p1}|{k}'] = r; print('  ', k, u, r)
bloco('7. Secagem: horas até a humidade descer de 85 % depois de a chuva parar (mesmos episódios nas duas)')
for p in ('2025 ago-dez', '2026 ago-dez'):
    ks = sorted(HP[p]); s = set(ks); q = []
    for k in ks:
        if (DB[B][k].get('p') or 0) >= .2 and k + 1 in s and not any((DB[e].get(k + j, {}).get('p') or 0) >= .2 for e in (A, B) for j in range(1, 7)):
            r = []
            for e in (A, B):
                j = 1
                while j < 48 and k + j in s and (DB[e][k + j].get('hr') or 0) >= 85: j += 1
                r.append(j if k + j in s else None)
            if None not in r: q.append(r)
    print('  ', p, 'episódios', len(q), 'I7 %.1f h, I22 %.1f h, diferença %+.1f' % (med([a for a, _ in q]), med([b for _, b in q]), med([b - a for a, b in q]))); OUT.setdefault('secagem', {})[p] = [len(q), rd(med([a for a, _ in q]), 1), rd(med([b for _, b in q]), 1)]
bloco('8. Radiação ILAMAS22/ILAMAS7 por hora de Lisboa (sombra das árvores a poente?)')
for p in ('2026 jun14-jul26', '2026 jul29-set7'):
    g = defaultdict(lambda: [0, 0]); 
    for t in E[B]:
        if t in E[A] and em(t // 3600, p) and E[B][t].get('rad') is not None and E[A][t].get('rad') is not None: h_ = dt.datetime.fromtimestamp(t, LX).hour; g[h_][0] += E[A][t]['rad']; g[h_][1] += E[B][t]['rad']
    r = {x: rd(b / a) for x, (a, b) in sorted(g.items()) if a > 500}; OUT.setdefault('rad', {})[p] = r; print('  ', p, r)
bloco('9. ET0 (FAO-56) da ILAMAS22 com vários ventos, e a do Open-Meteo que a app usa')
def et0(w, u, d, alt=128, lat=39.23):
    T = [x['t'] for x in w]; tm = (max(T) + min(T)) / 2; es = lambda t: .6108 * math.exp(17.27 * t / (t + 237.3)); e_s = (es(max(T)) + es(min(T))) / 2; ea = med([es(x['t']) * x['hr'] / 100 for x in w])
    J = d.timetuple().tm_yday; f = math.radians(lat); dr = 1 + .033 * math.cos(2 * math.pi * J / 365); de = .409 * math.sin(2 * math.pi * J / 365 - 1.39); ws = math.acos(-math.tan(f) * math.tan(de))
    Ra = 24 * 60 / math.pi * .082 * dr * (ws * math.sin(f) * math.sin(de) + math.cos(f) * math.cos(de) * math.sin(ws)); Rs = med([x['rad'] for x in w]) * .0864; Rso = (.75 + 2e-5 * alt) * Ra
    Rn = .77 * Rs - 4.903e-9 * ((max(T) + 273.16) ** 4 + (min(T) + 273.16) ** 4) / 2 * (.34 - .14 * math.sqrt(ea)) * (1.35 * min(1, max(.3, Rs / Rso)) - .35)
    De = 4098 * es(tm) / (tm + 237.3) ** 2; ga = .665e-3 * 101.3 * ((293 - .0065 * alt) / 293) ** 5.26; return max(0, (.408 * De * Rn + ga * 900 / (tm + 273) * u * (e_s - ea)) / (De + ga * (1 + .34 * u)))
Fx = {t['s']: t['F'][2] for t in OUT['setores']['2025 ago-dez|2026 ago-dez']}; tot = Fx.get('todas') or 1
for nome, a, b in (('ago-set 2026', D(2026, 8, 1), D(2026, 9, 25)), ('jun14-jul26 2026', D(2026, 6, 14), D(2026, 7, 26))):
    g = defaultdict(list); [g[dia(t // 3600)].append(w) for t, w in E[B].items() if a <= dia(t // 3600) <= b and {'t', 'hr', 'rad', 'v'} <= set(w)]; R = defaultdict(list)
    for d, w in g.items():
        if len(w) < 44: continue
        u = med([x['v'] for x in w]) / 3.6; e = [OM[k]['et'] for k in range(int(dt.datetime(d.year, d.month, d.day, tzinfo=LX).timestamp()) // 3600, int(dt.datetime(d.year, d.month, d.day, tzinfo=LX).timestamp()) // 3600 + 24) if k in OM and OM[k]['et'] is not None]
        if len(e) < 24: continue
        for n, x in (('como medido', u), ('a dividir por 2,2', u / 2.2), (f'exposição antiga (a dividir por {tot})', u / tot)): R[n].append(et0(w, x, d))
        R['Open-Meteo (a da app)'].append(sum(e)); R['_u'].append(u)
    print('  ', nome, len(R['_u']), 'dias, vento %.2f m/s;' % med(R['_u']), {k: rd(med(v)) for k, v in R.items() if k[0] != '_'}); OUT.setdefault('et0', {})[nome] = {k: rd(med(v)) for k, v in R.items()}
bloco('10. Horas de trabalho (6-21 h) e rajadas, ago-dez 2026, ILAMAS22 em três leituras')
q = defaultdict(list); [q[t // 3600].append(w) for t, w in E[B].items() if em(t // 3600, '2026 ago-dez') and 'v' in w and 'g' in w]
for n, x in (('como medido', 1), ('a dividir por 2,2', 2.2), (f'exposição antiga (a dividir por {tot})', tot)):
    z = [(med([w['v'] for w in l]) / x, max(w['g'] for w in l) / x) for k, l in q.items() if 6 <= dt.datetime.fromtimestamp(k * 3600, LX).hour < 21]; dg = defaultdict(float)
    for k, l in q.items(): dg[dia(k)] = max(dg[dia(k)], max(w['g'] for w in l) / x)
    r = [rd(100 * med([v < 15 and g < 30 for v, g in z]), 0), rd(100 * med([v >= 19 for v, _ in z]), 0), sum(v >= 50 for v in dg.values()), len(dg), rd(max(dg.values()), 0)]; OUT.setdefault('janelas', {})[n] = r; print('  ', n, 'calmas %s %%, >=19 km/h %s %%, dias com rajada >=50: %s de %s, máxima %s' % tuple(r))
print('\nJSON ' + json.dumps(OUT, ensure_ascii=False, separators=(',', ':')))
