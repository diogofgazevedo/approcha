"""A direção e a regularidade do vento na ILAMAS22 mudaram mais do que variam sozinhas? Quando, ao certo? SÓ LEITURA."""
import os
import numpy as np
src = open('testes/ensaios/vento_abrigo.py', encoding='utf-8').read(); exec(src.split("bloco('1. ")[0]); rng = np.random.default_rng(5)
i = src.index('EC = dict('); exec(src[i:src.index("bloco('3. ")].replace('range(51, -1, -1)', '[x for x in range(51, -1, -1) if x > 40 or x < 29]'))
PER = {'jan-mar': (D(2026, 1, 8), D(2026, 3, 15)), '14jun-6jul': (D(2026, 6, 14), D(2026, 7, 6)), '7-26jul': (D(2026, 7, 7), D(2026, 7, 26)), '14jun-26jul': (D(2026, 6, 14), D(2026, 7, 26)), '29jul-7set': (D(2026, 7, 29), D(2026, 9, 7)), '8set-25dez': (D(2026, 9, 8), D(2026, 12, 25))}
NN = ('N', 'NO')
def base(st, a, b, setores, vmin=8, ini=0, fim=24):
    g = defaultdict(list)
    for t, w in E[st].items():
        o = OM.get(t // 3600); d = dia(t // 3600)
        if o and a <= d <= b and o['v'] >= vmin and sec(o['d']) in setores and w.get('v') and 'd' in w and 'g' in w and ini <= dt.datetime.fromtimestamp(t, LX).hour < fim: g[d.toordinal() // 3].append(w)
    return list(g.values())
f_no = lambda G: 100 * med([sec(w['d']) == 'NO' for x in G for w in x]); f_lado = lambda G: 100 * med([sec(w['d']) in ('O', 'NO', 'N') for x in G for w in x]); f_sul = lambda G: 100 * med([sec(w['d']) in ('S', 'SO', 'SE') for x in G for w in x]); f_gv = lambda G: sum(w['g'] for x in G for w in x) / sum(w['v'] for x in G for w in x)
def dif(X, Y, f, n=800):
    s = lambda G: [G[j] for j in rng.integers(0, len(G), len(G))]; z = np.array([f(s(Y)) - f(s(X)) for _ in range(n)]); return rd(f(X)), rd(f(Y)), rd(f(Y) - f(X)), [rd(float(np.percentile(z, q))) for q in (2.5, 97.5)]
print('== com vento de N e NO no ERA5 (>= 8 km/h): o que cada estação mediu; blocos de 3 dias, IC 95 %')
for st in (B, A):
    for a, b in (('14jun-26jul', '29jul-7set'), ('14jun-6jul', '7-26jul'), ('jan-mar', '14jun-26jul'), ('29jul-7set', '8set-25dez')):
        for hh in ((0, 24), (10, 20)):
            X, Y = (base(st, *PER[p], NN, ini=hh[0], fim=hh[1]) for p in (a, b))
            if len(X) < 4 or len(Y) < 4: print('  ', st, a, b, 'pouco'); continue
            print('  ', st, a, '->', b, f'{hh[0]}-{hh[1]}h', '| blocos', len(X), len(Y), '| %NO', *dif(X, Y, f_no), '| %O+NO+N', *dif(X, Y, f_lado), '| %sul', *dif(X, Y, f_sul), '| rajada/média', *dif(X, Y, f_gv), flush=True)
print('== rajada/média com vento das outras direções'); OU = ('NE', 'E', 'SE', 'S', 'SO')
for st in (B, A): X, Y = (base(st, *PER[p], OU) for p in ('jan-mar', '8set-25dez')); print('  ', st, 'jan-mar -> 8set-25dez', *dif(X, Y, f_gv)); X, Y = (base(st, *PER[p], NN) for p in ('jan-mar', '8set-25dez')); print('  ', st, 'idem N+NO', *dif(X, Y, f_gv), '%NO', *dif(X, Y, f_no))
print('== dia a dia, ILAMAS22, ERA5 N+NO: leituras, %NO, %O+NO+N, rajada/média')
for k in range(32):
    d = D(2026, 7, 14) + dt.timedelta(days=k); G = base(B, d, d, NN)
    if sum(map(len, G)) > 15: print('  ', d, sum(map(len, G)), rd(f_no(G), 0), rd(f_lado(G), 0), rd(f_gv(G)))
