"""Datas em que o Calendário e os Modelos divergiram, antes e depois da correção. SÓ LEITURA; só valores meteorológicos e níveis."""
import json, sys
A, N = (json.load(open(f))['out'] for f in sys.argv[1:3]); D = sorted(A); S = ['baixo', 'atenção', 'alto']; n = lambda v: S[v] if v is not None else '-'
for nome, X in (('ANTES', A), ('DEPOIS', N)):
    for a, b in (('2026-08-01', '2026-12-25'), ('2026-12-26', '2026-12-31')):
        q = [d for d in D if a <= d <= b and X[d]['n'] >= 18]; f = [d for d in q if X[d]['horas'] != X[d]['dias']]; j = [d for d in q if bool(X[d]['janH']) != bool(X[d]['janD'])]; l = [d for d in q if X[d]['lvH'] != X[d]['lvD']]
        print(f'D {nome} {a} a {b}: {len(q)} dias; feridas calendário {sum(X[d]["horas"] for d in q)}, modelos {sum(X[d]["dias"] for d in q)}; divergem na ferida {len(f)}, na janela de 3 dias {len(j)}, no nível final {len(l)}')
        for d in sorted({*f, *l, *j}): x = X[d]; print('D   ', d, x['fase'], '| média máx', x['v'], 'rajada máx', x['g'] if x['ng'] else '-', 'horas com rajada', x['ngh'], 'de', x['n'], '| ferida: calendário', x['horas'], 'modelos', x['dias'], '| ferida nos 3 dias antes:', bool(x['janH']), bool(x['janD']), '| favorável', x['fav'], x['favD'], '| nível: calendário', n(x['lvH']), 'modelos', n(x['lvD']))
m = [d for d in D if (A[d]['lvH'], A[d]['lvD']) != (N[d]['lvH'], N[d]['lvD'])]; print('D dias em que o nível final muda com a correção:', [(d, n(A[d]['lvH']), n(A[d]['lvD']), '->', n(N[d]['lvH']), n(N[d]['lvD'])) for d in m])
mf = [d for d in D if A[d]['horas'] != N[d]['horas'] or A[d]['dias'] != N[d]['dias']]; print('D dias em que a ferida muda:', [(d, 'cal', A[d]['horas'], N[d]['horas'], 'mod', A[d]['dias'], N[d]['dias']) for d in mf])
print('D cobertura de rajada por dia, desde 1-12:', [(d[5:], A[d]['ngh'], A[d]['n']) for d in D if d >= '2026-12-01']); print('D dias com menos de 18 h:', [(d, A[d]['n']) for d in D if A[d]['n'] < 18]); print('D sem rajada nenhuma:', sum(A[d]['ngh'] == 0 for d in D), 'último', max(d for d in D if A[d]['ngh'] == 0))
