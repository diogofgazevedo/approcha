"""O degrau de agosto de 2026 é invulgar? A mesma conta (15 dias contra os 27 seguintes) em todas as datas anteriores ao corte. SÓ LEITURA."""
src = open('testes/ensaios/vento_abrigo.py', encoding='utf-8').read(); exec(src.split("bloco('1. ")[0]); PROT = ('O', 'NO', 'N')
def razao(st, a, b, s=PROT):
    q = [k for k in COM if a <= dia(k) <= b and OM[k]['v'] >= 8 and sec(OM[k]['d']) in s]
    return (sum(DB[st][k]['v'] for k in q) / sum(OM[k]['v'] for k in q), len(q)) if len(q) >= 60 else (None, len(q))
def degrau(st, d): (x, n), (y, m) = razao(st, d - dt.timedelta(days=15), d - dt.timedelta(days=1)), razao(st, d, d + dt.timedelta(days=26)); return rd(y / x, 3) if x and y else None
for st in (B, A): print(st, '12-08-2026:', degrau(st, D(2026, 8, 12)), '| 12-08-2025:', degrau(st, D(2025, 8, 12)), '| 2025 à volta:', {str(D(2025, 7, 20) + dt.timedelta(days=7 * i))[5:]: degrau(st, D(2025, 7, 20) + dt.timedelta(days=7 * i)) for i in range(9)})
for st in (B, A):
    v = []; d = D(2024, 12, 16)
    while d <= D(2026, 6, 30):
        x = degrau(st, d)
        if x: v.append((x, str(d)))
        d += dt.timedelta(days=1)
    s = sorted(z[0] for z in v); r = degrau(st, D(2026, 8, 12)); print(st, 'datas de comparação', len(s), 'P5', pc(s, 5), 'mediana', pc(s, 50), 'P95', pc(s, 95), 'máx', s[-1], '| acima ou igual a agosto de 2026:', rd(100 * med([z >= r for z in s]), 1), '%', '| só maio-setembro:', (lambda q: (len(q), pc(q, 5), pc(q, 95), max(q), rd(100 * med([z >= r for z in q]), 1)))([z for z, t in v if '05' <= t[5:7] <= '09']))
print('ILAMAS22/ILAMAS7, o mesmo degrau:', rd(degrau(B, D(2026, 8, 12)) / degrau(A, D(2026, 8, 12)), 3))
v = [];d = D(2024, 12, 16)
while d <= D(2026, 6, 30):
    x, y = degrau(B, d), degrau(A, d)
    if x and y: v.append(x / y)
    d += dt.timedelta(days=1)
print('   datas antes do corte: P5', rd(pc(v, 5), 3), 'P95', rd(pc(v, 95), 3), 'máx', rd(max(v), 3), 'acima:', rd(100 * med([z >= degrau(B, D(2026, 8, 12)) / degrau(A, D(2026, 8, 12)) for z in v]), 1), '%')
print('FIM')
