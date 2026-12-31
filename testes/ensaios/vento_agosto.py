"""A direção mudou a meio de agosto, com a escala já constante desde 27-07. Que dia foi, e a velocidade subiu nesse dia? SÓ LEITURA."""
import os
import numpy as np
src = open('testes/ensaios/vento_direcao.py', encoding='utf-8').read(); exec(src.split("print('== com vento")[0].replace('if x > 40 or x < 29', 'if x < 29'))
rv = open('testes/ensaios/vento_rever.py', encoding='utf-8').read(); exec(rv[rv.index("PROT = "):rv.index("R0 = {}")].rstrip('; ') if False else "PROT = ('O', 'NO', 'N'); R0 = {}"); exec(rv[rv.index('def ppml('):rv.index('def lote(')])
COM = [k for k in COM if None not in (OM[k]['g'], OM[k]['t'], OM[k]['hr'])]; lote = lambda a, b: [k for k in COM if a <= dia(k) <= b]
print('== dia a dia com ERA5 N+NO >= 8: leituras, % medida de O+NO+N, rajada/média, velocidade/ERA5 | ILAMAS7: %, velocidade/ERA5'); S_ = []
for k in range(109):
    d = D(2026, 6, 14) + dt.timedelta(days=k); L_ = []
    for st in (B, A): G = base(st, d, d, NN); q = [x for x in COM if dia(x) == d and OM[x]['v'] >= 8 and sec(OM[x]['d']) in NN]; L_.append((sum(map(len, G)), rd(f_lado(G), 0), rd(f_gv(G)) if G else None, rd(sum(DB[st][x]['v'] for x in q) / sum(OM[x]['v'] for x in q)) if len(q) > 5 else None))
    if L_[0][0] > 15: S_.append((d, *L_[0])); print('  ', f'{d:%d-%m}', *L_[0], '|', L_[1][1], L_[1][3])
def quebra(i):
    v = [(s[0], s[i]) for s in S_ if s[i] is not None]; y = np.array([z[1] for z in v], float); c = [(((y[:j] - y[:j].mean()) ** 2).sum() + ((y[j:] - y[j:].mean()) ** 2).sum(), j) for j in range(5, len(y) - 5)]; j = min(c)[1]; perto = [str(v[q][0])[5:] for e, q in c if e < min(c)[0] * 1.08]
    return str(v[j][0]), rd(y[:j].mean(), 1), rd(y[j:].mean(), 1), 'dias quase tão bons:', perto
print('quebra na % de O+NO+N:', *quebra(2)); print('quebra na rajada/média:', *quebra(3))
a, b, c_ = (D(2026, 6, 14), D(2026, 7, 26)), (D(2026, 7, 28), D(2026, 8, 11)), (D(2026, 8, 12), D(2026, 9, 7))
print('== os três períodos (ERA5 N+NO)')
for st in (B, A):
    X, Y, Z = (base(st, *p, NN) for p in (a, b, c_))
    for n, f in (('%O+NO+N', f_lado), ('%NO', f_no), ('%sul', f_sul), ('rajada/média', f_gv)): print('  ', st, n, 'jun-jul -> 28jul-11ago', *dif(X, Y, f), '| 28jul-11ago -> 12ago-7set', *dif(Y, Z, f))
print('== velocidade/ERA5 com a escala constante (ERA5 >= 8)')
def rz(st, p, setores): g = defaultdict(list); [g[dia(k)].append((DB[st][k]['v'], OM[k]['v'])) for k in lote(*p) if OM[k]['v'] >= 8 and sec(OM[k]['d']) in setores]; return list(g.values())
raz = lambda G: sum(x[0] for g in G for x in g) / sum(x[1] for g in G for x in g)
for st in (B, A):
    for n, s in (('O+NO+N', PROT), ('outras', ('NE', 'E', 'SE', 'S', 'SO'))):
        for p, q in ((b, c_), (b, (D(2026, 8, 12), D(2026, 9, 30))), (a, b)):
            X, Y = rz(st, p, s), rz(st, q, s)
            if min(len(X), len(Y)) < 4: print('  ', st, n, p[0], q[0], 'poucos dias', len(X), len(Y)); continue
            z = [raz([Y[i] for i in rng.integers(0, len(Y), len(Y))]) / raz([X[i] for i in rng.integers(0, len(X), len(X))]) for _ in range(1500)]; print('  ', st, n, *p, '->', *q, 'dias', len(X), len(Y), 'razões', rd(raz(X)), rd(raz(Y)), 'x', rd(raz(Y) / raz(X)), [rd(float(np.percentile(z, w))) for w in (2.5, 97.5)])
print('== rodou o cata-vento? desvio mediano da direção com vento de S a O (graus)')
for st in (B, A):
    for p in (a, b, c_, (D(2026, 9, 8), D(2026, 12, 25))):
        q = sorted((w['d'] - OM[t // 3600]['d'] + 180) % 360 - 180 for t, w in E[st].items() if t // 3600 in OM and p[0] <= dia(t // 3600) <= p[1] and OM[t // 3600]['v'] >= 10 and 180 <= OM[t // 3600]['d'] <= 280 and w.get('v') and 'd' in w); print('  ', st, p[0], p[1], len(q), rd(q[len(q) // 2], 0) if q else None, [rd(pc(q, 25), 0), rd(pc(q, 75), 0)] if q else '')
print('FIM')
