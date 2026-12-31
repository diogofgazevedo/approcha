"""Revisão pedida depois do relatório: (1) o aumento é maior do lado do corte? (2) 67 ou 114 dias de feridas? (3) que ET0? SÓ LEITURA."""
import os, sys, tempfile
import numpy as np
src = open('testes/ensaios/vento_abrigo.py', encoding='utf-8').read() if os.path.exists('testes/ensaios/vento_abrigo.py') else ''
exec(src.split("bloco('1. ")[0]); rng = np.random.default_rng(7); PROT = ('O', 'NO', 'N'); R0 = {}
# ---------- 1. regressão de Poisson (ligação log): o fator de escala cai todo no termo «depois», comum às direções
def ppml(X, y, n=25):
    b = np.linalg.lstsq(X, np.log(y + .5), rcond=None)[0]
    for _ in range(n):
        m = np.exp(np.clip(X @ b, -10, 10)); W = X * m[:, None]; nb = np.linalg.solve(X.T @ W + 1e-8 * np.eye(X.shape[1]), X.T @ (m * (X @ b) + y - m))
        if np.abs(nb - b).max() < 1e-6: return nb
        b = nb
    return b
def matriz(ks, depois, prot):
    s = [sec(OM[k]['d']) for k in ks]; P_ = np.array([x in prot for x in s], float); lv = np.log([OM[k]['v'] for k in ks]); lg = np.log([max(OM[k]['g'] or 1, 1) for k in ks]); H = np.array([dt.datetime.fromtimestamp(k * 3600, LX).hour for k in ks]); J = np.array([dia(k).timetuple().tm_yday for k in ks]); w = 2 * np.pi
    T_ = np.array([OM[k]['t'] for k in ks]); hr = np.array([OM[k]['hr'] for k in ks]) / 10
    C = [np.array([x == z for x in s], float) for z in S8] + [lv, lg, lv * P_, T_ / 10, hr] + [f(w * H * m / 24) for m in (1, 2) for f in (np.sin, np.cos)] + [f(w * H / 24) * P_ for f in (np.sin, np.cos)] + [f(w * J / 365) for f in (np.sin, np.cos)]
    d = np.array(depois, float); return np.column_stack(C + [d, d * P_]), P_
def comparar(nome, k0, k1, st, prot=PROT, B_=300, vmin=8):
    ks = [k for k in k0 + k1 if OM[k]['v'] >= vmin]; pos = [k in set1 for set1 in [set(k1)] for k in ks]
    X, P_ = matriz(ks, pos, prot); y = np.array([DB[st][k]['v'] for k in ks]); pos = np.array(pos); n = [int((P_ * ~pos).sum()), int((P_ * pos).sum()), int(((1 - P_) * ~pos).sum()), int(((1 - P_) * pos).sum())]
    if min(n) < 40: print('  ', nome, st, 'poucas horas', n); return
    b = ppml(X, y); bl = np.array([dia(k).toordinal() // 5 for k in ks]); G0, G1 = ([np.where(bl == u)[0] for u in np.unique(bl[pos == q])] for q in (False, True)); z = []
    for _ in range(B_):
        i = np.concatenate([G[j] for G in (G0, G1) for j in rng.integers(0, len(G), len(G))])
        try: z.append(ppml(X[i], y[i], 12)[-2:])
        except np.linalg.LinAlgError: pass
    z = np.array(z); q = lambda a: [rd(float(np.exp(np.percentile(a, x)))) for x in (2.5, 97.5)]; se = z[:, 1].std(); p = math.erfc(abs(b[-1]) / se / math.sqrt(2))
    r = dict(n=n, blocos=[len(G0), len(G1)], outras=[rd(float(np.exp(b[-2]))), *q(z[:, 0])], prot=[rd(float(np.exp(b[-2] + b[-1]))), *q(z.sum(1))], razao=[rd(float(np.exp(b[-1])), 3), *q(z[:, 1])], p=rd(p, 3), detetavel=rd(float(np.exp(2.8 * se)), 2)); R0[nome + '|' + st + '|' + '+'.join(prot)] = r
    print('  ', nome, st, '+'.join(prot), '| horas', n, 'blocos', r['blocos'], '| outras x%s [%s-%s] | corte x%s [%s-%s] | corte/outras %s [%s-%s] p=%s | diferença mínima detetável x%s' % (*r['outras'], *r['prot'], *r['razao'], r['p'], r['detetavel']), flush=True)
def lote(a, b): return [k for k in COM if a <= dia(k) <= b]
COM = [k for k in COM if None not in (OM[k]['g'], OM[k]['t'], OM[k]['hr'])]
P5 = {'ago-dez 25': lote(D(2025, 8, 1), D(2025, 12, 25)), 'ago-dez 26': lote(D(2026, 8, 1), D(2026, 12, 25)), '6 sem antes': lote(D(2026, 6, 14), D(2026, 7, 26)), '6 sem depois': lote(D(2026, 7, 29), D(2026, 9, 7)), 'dez24-mar25': lote(D(2024, 12, 1), D(2025, 3, 16)), 'dez25-mar26': lote(D(2025, 12, 1), D(2026, 3, 16)), 'jun-jul 25': lote(D(2025, 6, 14), D(2025, 7, 26)), 'tudo antes': lote(D(2024, 12, 1), D(2026, 7, 26))}
def teste():
    """Com um aumento inventado: escala 2,2 em todas e mais 15 % só do lado do corte tem de dar 1,15."""
    k0, k1 = P5['ago-dez 25'], P5['ago-dez 26']; g = {k: DB[B][k]['v'] for k in k1}
    base = {k: OM[k]['v'] * (.33 if sec(OM[k]['d']) in PROT else .55) for k in k0 + k1}; s0 = set(k0); real = {k: DB[B][k]['v'] for k in k0 + k1}
    for f in (1, 1.15):
        for k in k0 + k1: DB[B][k]['v'] = base[k] * float(rng.gamma(4, .25)) * (1 if k in s0 else 2.2 * (f if sec(OM[k]['d']) in PROT else 1))
        comparar(f'simulado {f}', k0, k1, B, B_=60)
    for k, v in real.items(): DB[B][k]['v'] = v
    R0.clear()
bloco('1. O aumento é maior com vento de O+NO+N? Mesma velocidade, rajada, temperatura, humidade, hora e época (ERA5 >= 8 km/h)'); teste()
for a, b in (('ago-dez 25', 'ago-dez 26'), ('6 sem antes', '6 sem depois'), ('tudo antes', 'ago-dez 26')):
    for st in (B, A): comparar(f'{a} -> {b}', P5[a], P5[b], st)
for pr in (('NO',), ('NO', 'N'), ('NO', 'O')): comparar('ago-dez 25 -> ago-dez 26', P5['ago-dez 25'], P5['ago-dez 26'], B, pr)
comparar('ago-dez 25 -> ago-dez 26, >=15 km/h', P5['ago-dez 25'], P5['ago-dez 26'], B, vmin=15)
print('-- sem corte nenhum (para ver quanto isto varia sozinho de um ano para o outro)')
for st in (B, A): comparar('dez24-mar25 -> dez25-mar26', P5['dez24-mar25'], P5['dez25-mar26'], st); comparar('jun-jul 25 -> jun-jul 26', P5['jun-jul 25'], P5['6 sem antes'], st)
# ---------- 2. feridas
def corta(a, b): return src[src.index(a):src.index(b)]
exec(corta('EC = dict(', "bloco('3. ")); app = json.load(open(os.path.join(tempfile.gettempdir(), 'feridas.json'))); F = {D.fromisoformat(k): v for k, v in app['out'].items()}
bloco('2. Dias com «feridas por vento», ILAMAS22'); g30 = defaultdict(list); [g30[dia(t // 3600)].append(w['g']) for t, w in E[B].items() if 'g' in w]
v30 = defaultdict(list); [v30[(dia(t // 3600), t // 3600)].append(w['v']) for t, w in E[B].items() if 'v' in w]
fim = D(2026, 12, 25); com = sorted(d for d in F if D(2026, 8, 1) <= d <= fim and F[d]['n'] >= 18 and len(g30.get(d, [])) >= 36)
print('   dias na app 1-8 a 25-12:', sum(d <= fim for d in F), '| com 30 min da Ecowitt:', sum(D(2026, 8, 1) <= d <= fim for d in g30), '| dias comuns completos:', len(com))
crit = {'app, calendário de risco (código real)': lambda d: F[d]['horas'], 'app, modelos de 30 dias (código real)': lambda d: F[d]['dias'], 'rajada da base >= 50': lambda d: F[d]['g'] >= 50, 'média horária da base >= 25': lambda d: F[d]['v'] >= 25, 'rajada Ecowitt 30 min >= 50 (2.º relatório)': lambda d: max(g30[d]) >= 50, 'regra do 1.º relatório': lambda d: F[d]['g'] >= 50 if F[d]['g'] else F[d]['v'] >= 25, 'app /2,2, calendário': lambda d: F[d]['g'] / 2.2 >= 50 if F[d]['g'] else F[d]['v'] / 2.2 >= 25}
print('   mês: dias comuns, dias com rajada na base, com horas emprestadas'); ms = sorted({f'{d:%Y-%m}' for d in com})
for m in ms: q = [d for d in com if f'{d:%Y-%m}' == m]; print('    ', m, len(q), sum(F[d]['ng'] > 0 for d in q), sum(F[d]['alheias'] > 0 for d in q), Counter(F[d]['fonte'] for d in q).most_common(3))
T2 = {}
for n, f in crit.items(): T2[n] = [sum(bool(f(d)) for d in com if f'{d:%Y-%m}' == m) for m in ms]; print('    ', n, T2[n], '=', sum(T2[n]), 'de', len(com))
q = [d for d in F if D(2026, 8, 1) <= d]; print('   até 31-12, todos os dias da base:', len(q), {n: sum(bool(f(d)) for d in q) for n, f in crit.items() if 'Ecowitt' not in n})
sg = [d for d in com if not F[d]['ng']]; print('   dias sem rajada na base:', len(sg), 'dos quais com rajada Ecowitt >= 50:', sum(max(g30[d]) >= 50 for d in sg), 'e apanhados pela média >= 25:', sum(F[d]['v'] >= 25 for d in sg), '| intervalo desses dias:', (str(min(sg)), str(max(sg))) if sg else None)
cg = [d for d in com if F[d]['ng'] >= 18]; print('   dias com rajada na base:', len(cg), 'base >= 50:', sum(F[d]['g'] >= 50 for d in cg), 'Ecowitt >= 50:', sum(max(g30[d]) >= 50 for d in cg), 'base/Ecowitt', rd(med([F[d]['g'] / max(g30[d]) for d in cg if max(g30[d])])))
for via in ('lvH', 'lvD'): print('   nível de fogo bacteriano no fim da conta', 'calendário' if via == 'lvH' else 'modelos', Counter(F[d][via] for d in com if F[d]['fase'] == 'veg'), 'fase veg; dias favoráveis à bactéria', sum(bool(F[d]['fav']) for d in com), '; favoráveis e com ferida', sum(bool(F[d]['fav'] and F[d]['horas' if via == 'lvH' else 'dias']) for d in com))
# ---------- 3. ET0
bloco('3. ET0: que números são estes?'); L_ = f"latitude={ns['LAT']}&longitude={ns['LON']}&elevation={ns['ELEV']}&timezone=Europe%2FLisbon"
def diaria(u):
    try: j = get(u)['daily']; return {D.fromisoformat(t): v for t, v in zip(j['time'], j['et0_fao_evapotranspiration']) if v is not None}
    except (RuntimeError, KeyError) as e: print('   falhou', e); return {}
X = {'e0p guardado na app (10 dias)': {D.fromisoformat(k): v for k, v in (app['e0p'] or {}).items() if v is not None},
     'Open-Meteo previsão, o pedido da app': diaria(f'https://api.open-meteo.com/v1/forecast?{L_}&past_days=92&forecast_days=1&daily=et0_fao_evapotranspiration'),
     'Open-Meteo previsões arquivadas': diaria(f'https://historical-forecast-api.open-meteo.com/v1/forecast?{L_}&start_date=2026-06-14&end_date=2026-12-30&daily=et0_fao_evapotranspiration'),
     'ERA5 (o do 2.º relatório)': diaria(f'https://archive-api.open-meteo.com/v1/archive?{L_}&models=era5&start_date=2026-06-14&end_date=2026-12-25&daily=et0_fao_evapotranspiration'),
     'Hargreaves da app, ILAMAS22': {d: v['harg'] for d, v in F.items() if v['harg'] is not None}}
hb = {}
try: j = get(f'https://historical-forecast-api.open-meteo.com/v1/forecast?{L_}&start_date=2026-08-01&end_date=2026-09-25&hourly=wind_speed_10m,shortwave_radiation&timeformat=unixtime')['hourly']; hb = {t // 3600: (v, r) for t, v, r in zip(j['time'], j['wind_speed_10m'], j['shortwave_radiation'])}
except RuntimeError as e: print('   vento da previsão falhou', e)
def par(a, b, i, f):
    c = [d for d in X[a] if d in X[b] and i <= d <= f]; return (len(c), rd(med([X[a][d] for d in c])), rd(med([X[b][d] for d in c])), rd(med([abs(X[a][d] - X[b][d]) for d in c]))) if c else None
print('   dias, média A, média B, diferença absoluta média'); nm = list(X)
for a, b, i, f in ((0, 1, D(2026, 12, 1), hoje), (1, 2, D(2026, 10, 1), D(2026, 12, 25)), (2, 3, D(2026, 8, 1), D(2026, 9, 25)), (1, 3, D(2026, 10, 1), D(2026, 12, 25)), (2, 4, D(2026, 8, 1), D(2026, 9, 25))): print('    ', nm[a], '|', nm[b], i, f, par(nm[a], nm[b], i, f))
exec(corta('def et0(w, u, d', "Fx = {")); u2 = lambda u, z: u * 4.87 / math.log(67.8 * z - 5.42)
g = defaultdict(list); [g[dia(t // 3600)].append(w) for t, w in E[B].items() if D(2026, 8, 1) <= dia(t // 3600) <= D(2026, 9, 25) and {'t', 'hr', 'rad', 'v'} <= set(w)]
c = sorted(d for d, w in g.items() if len(w) >= 44 and all(d in X[k] for k in nm[2:] if X[k])); print('   ago-set, os mesmos', len(c), 'dias:', {k: rd(med([X[k][d] for d in c])) for k in nm[2:] if X[k]})
U = {d: med([x['v'] for x in g[d]]) / 3.6 for d in c}; ks = lambda d: range(int(dt.datetime(d.year, d.month, d.day, tzinfo=LX).timestamp()) // 3600, int(dt.datetime(d.year, d.month, d.day, tzinfo=LX).timestamp()) // 3600 + 24)
print('   altura do anemómetro (m): ET0 com a leitura atual | a dividir por 2,2 | fator de vento a 2 m'); alt_ = []
for z in (1.5, 2, 2.5, 3, 4, 5, 6, 10): r = [rd(med([et0(g[d], u2(U[d] / f, z), d) for d in c])) for f in (1, 2.2)]; alt_.append([z, *r, rd(u2(1, z))]); print('    ', *alt_[-1])
print('   vento médio: estação', rd(med(list(U.values()))), 'm/s; ERA5 a 10 m', rd(med([OM[k]['v'] / 3.6 for d in c for k in ks(d) if k in OM])), '-> 2 m', rd(u2(med([OM[k]['v'] / 3.6 for d in c for k in ks(d) if k in OM]), 10)), '| previsão 10 m', rd(med([hb[k][0] / 3.6 for d in c for k in ks(d) if k in hb])), '| radiação W/m2: estação', rd(med([x['rad'] for d in c for x in g[d]]), 0), 'ILAMAS7', rd(med([w['rad'] for t, w in E[A].items() if dia(t // 3600) in U and 'rad' in w]), 0), 'previsão', rd(med([hb[k][1] for d in c for k in ks(d) if k in hb]), 0))
if hb: print('   estação com o vento da previsão (10 -> 2 m):', rd(med([et0(g[d], u2(med([hb[k][0] / 3.6 for k in ks(d) if k in hb]), 10), d) for d in c])), '| e com a radiação da previsão também:', rd(med([et0([dict(x, rad=med([hb[k][1] for k in ks(d) if k in hb])) for x in g[d]], u2(med([hb[k][0] / 3.6 for k in ks(d) if k in hb]), 10), d) for d in c])))
print('\nJSON ' + json.dumps(dict(dir=R0, feridas=T2, meses=ms, dias=len(com), alt=alt_, et0={k: rd(med([X[k][d] for d in c])) for k in nm[2:] if X[k]}), ensure_ascii=False))
