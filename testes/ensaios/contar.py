"""Contagem dos documentos descarregados, para comparar antes/depois (só leitura): python3 testes/ensaios/contar.py PASTA
Mostra só números: documentos, repetidos, dias de meteorologia e horas com temperatura por estação."""
import collections, json, pathlib, sys
for f in sorted(pathlib.Path(sys.argv[1]).glob('*.jsonl')):
    L = [json.loads(l) for l in f.read_text().splitlines()]; ids = [o['id'] for o in L]
    print('CONTAGEM', f.stem, 'documentos', len(ids), 'repetidos', len(ids) - len(set(ids)), end='')
    if f.stem == 'meteo':
        dias, horas = collections.Counter(), collections.Counter()
        def ver(x, est):
            if isinstance(x, dict):
                est = x.get('est', est)
                if isinstance(x.get('h'), (list, dict)): dias[est] += 1; horas[est] += len(x['h'])
                else:
                    for k, v in x.items():
                        if k != 'auditoria': ver(v, est)   # cópias do que lá estava antes, não são dias
            elif isinstance(x, list):
                for v in x: ver(v, est)
        for o in L: ver(o['data'], None)
        print(' dias', dict(dias), 'horas', dict(horas), end='')
    print()
