"""Registos inteiros da DGAV com o intervalo de segurança especial, em pereira. SÓ LEITURA de dados públicos; não grava nada."""
import re, json, collections
src = open('sync/sifito.py', encoding='utf-8').read(); exec(src.split("lista = read_all('divulgacaoprodutos_read')")[0])
print('D usos', len(usos)); print('D campos', sorted(usos[0]))
num = lambda u: re.fullmatch(r'\s*\d+\s*', str(u.get('IsIr') or '').split('/')[0])
print('D IS não numérico por texto:', collections.Counter(str(u.get('IsIr')).split('/')[0].strip() for u in usos if not num(u)).most_common())
v = set()
for u in usos:
    a = str(u.get('IsIr') or '').split('/')[0].strip()
    if num(u) or a == '-': continue
    k = (u['TipoAutProd'], u['NumAutProd'], str(u.get('NomeCultura')).strip(), u['IsIr'], u.get('Condições'), u.get('ÉpocaAplic'))   # a cultura faz parte: sem ela, um uso de nespereira tapava o de pereira
    if k in v: continue
    v.add(k); print('U|' + json.dumps({x: y for x, y in u.items() if y not in (None, '', '-') and x not in ('FotoProd',)}, ensure_ascii=False)[:6000])
print('D condições com mais de 420:', sum(len(re.sub(r'\s+', ' ', str(u.get('Condições') or ''))) > 420 for u in usos), 'épocas com mais de 260:', sum(len(re.sub(r'\s+', ' ', str(u.get('ÉpocaAplic') or ''))) > 260 for u in usos), 'máximos', max(len(str(u.get('Condições') or '')) for u in usos), max(len(str(u.get('ÉpocaAplic') or '')) for u in usos))
q = [u for u in usos if re.search(r'colheita|intervalo de seg|\bI\.?S\b', str(u.get('Condições') or '') + str(u.get('ÉpocaAplic') or ''), re.I) and not num(u)]
print('D IS "-" com texto sobre colheita ou IS:', len([u for u in q if str(u.get('IsIr') or '').split('/')[0].strip() == '-']))
for u in q:
    if str(u.get('IsIr') or '').split('/')[0].strip() == '-': print('T|', u['DesignCom'], u['NumAutProd'], '|', u['IsIr'], '|', re.sub(r'\s+', ' ', str(u.get('Condições') or ''))[:600], '|', re.sub(r'\s+', ' ', str(u.get('ÉpocaAplic') or ''))[:300])

# Contagem de produtos (tipo + número de autorização) com asterisco antes da barra, sobre todos os usos, sem eliminar duplicados
ast = [u for u in usos if '*' in str(u.get('IsIr') or '').split('/')[0]]
por = collections.defaultdict(dict)
for u in ast: por[str(u.get('NomeCultura')).strip()][(u['TipoAutProd'], str(u['NumAutProd']))] = u['DesignCom']
print('D asterisco, produtos por cultura:', {c: len(v) for c, v in sorted(por.items())})
exata = por.get('Pereira', {}); todos = {k: n for v in por.values() for k, n in v.items()}
print('D asterisco, só NomeCultura igual a Pereira:', len(exata), '| pesquisa alargada:', len(todos))
for k, n in sorted(todos.items(), key=lambda x: x[1]):
    cs = sorted(c for c, v in por.items() if k in v); print('P|', n, '|', *k, '|', '; '.join(cs), '|', 'Pereira' if k in exata else 'SÓ OUTRA')
