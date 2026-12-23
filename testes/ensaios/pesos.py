"""Peso de cada coleção (só números): python3 testes/ensaios/pesos.py PASTA — KB em claro e comprimidos, como viajam."""
import datetime as dt, gzip, json, pathlib, sys
kb = lambda b: f'{len(b) / 1e3:.0f} KB, {len(gzip.compress(b)) / 1e3:.0f} comprimidos'
for f in sorted(pathlib.Path(sys.argv[1]).glob('*.jsonl')):
    L = f.read_text().splitlines(); print('PESO', f.stem, len(L), 'documentos,', kb('\n'.join(L).encode()))
    if f.stem == 'meteo':
        O = [json.loads(l) for l in L]; m = lambda k: '\n'.join(l for l, o in zip(L, O) if o['data'].get('mes', '') >= k).encode()
        h = dt.date.today(); ant = (h.replace(day=1) - dt.timedelta(days=1)).strftime('%Y-%m')
        print('PESO meteo mês corrente:', kb(m(h.strftime('%Y-%m'))), '· mais o anterior:', kb(m(ant)), '· desde há um ano:', kb(m(f'{h.year - 1}-{h.month:02}')))
        print('PESO meteo só versões:', kb(json.dumps([{'id': o['id'], 'versao': o['version']} for o in O]).encode()))
    if f.stem == 'config':
        for l in L: print('PESO config', json.loads(l)['id'], kb(l.encode()))
