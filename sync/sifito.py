#!/usr/bin/env python3
"""Catálogo DGAV/SIFITO -> coleção `sifito` da aplicação.
Blocos s* : produtos autorizados em pereira, com os usos (doses, IS, inimigos).
Blocos i* : índice de todos os produtos autorizados em Portugal (nome, APV, substância, teor), sem usos,
            só para identificar o que chega num orçamento ou numa fatura.
Uso: python3 sifito.py   (só lê a DGAV; não toca na base)
Escreve sifito_docs/*.json e batches_sifito.json; `supabase.py gravar` põe a edição na base de uma só vez (gravar_catalogo)."""
import json, os, re, sys, time, glob, urllib.request, urllib.parse, unicodedata, datetime as dt
B = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(B, 'sifito_docs')
# qualquer cultura que mencione pereira (o SIFITO escreve "Macieira; Pereira", "Pereira-nashi", ...)
# mais as culturas genéricas que abrangem o pomar
CULT = ['Pomóideas', 'Frutos pequenos, frutos secos, pomóideas e prunóideas', 'Árvores de fruto', 'Pomares', 'pomares jovens']
# A pesquisa por texto também traz a nespereira, a nespereira-da-europa e a pereira-nashi, que são outras espécies: para a
# pera Rocha só servem «Pereira», sozinha ou numa lista, e os grupos genéricos de CULT. O mesmo critério está em js/culturas.js.
norma = lambda s: re.sub(r'\s+', ' ', re.sub(r'\s*\([^)]*\)', '', ''.join(c for c in unicodedata.normalize('NFD', str(s or '').lower()) if not unicodedata.combining(c)))).strip()
def serve(c): return norma(c) in {norma(x) for x in CULT} or 'pereira' in re.split(r'\s*[;,/]\s*|\s+e\s+', norma(c))
FILTROS = ["NomeCultura~contains~'ereira'"] + ["NomeCultura~eq~'" + c.replace("'", "''") + "'" for c in CULT]
def post(url, form):
    for i in range(6):
        try:
            rq = urllib.request.Request(url, data=urllib.parse.urlencode(form).encode(),
                headers={'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest',
                         'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json, text/javascript, */*'})
            return json.load(urllib.request.urlopen(rq, timeout=120))
        except Exception as e:
            print('nova tentativa:', e, file=sys.stderr); time.sleep(10 * (i + 1))
    raise SystemExit('SIFITO indisponível')
def pagina(ep, flt, pg, n, total=None):
    d = post('https://sifito.dgav.pt/tools/' + ep, {'sort': '', 'page': pg, 'pageSize': n, 'group': '', 'filter': flt})
    t, L = (d.get('Total'), d.get('Data')) if isinstance(d, dict) else (None, None)
    if type(t) is not int or t < 0: raise ValueError(f'total inválido na página {pg}: {t!r}')
    if total is not None and t != total: raise ValueError(f'o total mudou de {total} para {t} na página {pg}')
    cabem = max(0, min(n, t - (pg - 1) * n))
    if not isinstance(L, list) or len(L) != cabem: raise ValueError(f"a página {pg} trouxe {len(L) if isinstance(L, list) else 'nenhuma'} linhas em vez de {cabem}")
    return L, t
def ler_paginas(ep, flt):
    """Uma consulta inteira. O total e o número de linhas têm de bater certo em todas as páginas, e nenhuma página pode trazer
    linhas de outra. A DGAV tem algumas linhas iguais, a poucas posições umas das outras: se calharem em páginas diferentes,
    pede-se essa zona numa só página, e só valem se vierem lá as mesmas linhas."""
    out, pg, total, onde = [], 1, None, {}
    while True:
        L, total = pagina(ep, flt, pg, 500, total); ini, rep = len(out), []
        out += L
        chaves = [json.dumps(r, sort_keys=True, ensure_ascii=False) for r in L]
        for i, k in enumerate(chaves, ini):
            if k in onde: rep += [onde[k], i]
        onde.update((k, i) for i, k in enumerate(chaves, ini))
        if rep:
            a, b = min(rep), max(rep); n = next((n for n in range(b - a + 1, 201) if a // n == b // n), None)
            if not n: raise ValueError(f'a página {pg} repete linhas de outra')
            z = a // n; zona = out[z * n:(z + 1) * n]
            if pagina(ep, flt, z + 1, n, total)[0][:len(zona)] != zona: raise ValueError(f'a página {pg} sobrepõe-se a outra')
            time.sleep(1)
        if len(out) == total: return out
        pg += 1; time.sleep(1)
def read_all(ep, flt=''):
    """Só vale uma consulta que dê o mesmo em duas leituras seguidas: se a DGAV mudar a lista a meio, há linhas que saltam de
    página e se perdem sem que nenhuma se repita."""
    antes = None
    for i in range(4):
        try: L = ler_paginas(ep, flt)
        except ValueError as e: print(f'SIFITO: {ep}: {e}', file=sys.stderr); antes = None; time.sleep(20); continue
        if L == antes: return L
        if antes is not None: print(f'SIFITO: {ep}: duas leituras diferentes', file=sys.stderr)
        antes = L; time.sleep(1)
    raise SystemExit(f'SIFITO: {ep}: respostas incoerentes; fica o catálogo anterior')
usos, vistos = [], set()
for f in FILTROS:
    for u in read_all('divulgacaousos_read', f):
        k = (u['TipoAutProd'], u['NumAutProd'], u.get('NomeCultura'), u.get('NomeInimigo'), u.get('Dose'), u.get('IsIr'), u.get('ÉpocaAplic'))
        if k in vistos: continue
        vistos.add(k); usos.append(u)
outras = {}   # que outras culturas tem cada produto: só o nome, para se perceber porque não contam
for u in usos:
    if not serve(u.get('NomeCultura')): outras.setdefault((u['TipoAutProd'], u['NumAutProd']), set()).add(str(u.get('NomeCultura')).strip())
usos = [u for u in usos if serve(u.get('NomeCultura'))]
lista = read_all('divulgacaoprodutos_read')
prods = {(p['TipoAutProd'], p['NumAutProd']): p for p in lista}
# a DGAV tem números de autorização dados a dois produtos (em dezembro de 2026, o AV 2354): fica no registo, não é erro de leitura
if len(prods) != len(lista): print(f'SIFITO: {len(lista) - len(prods)} números de autorização repetidos na lista nacional', file=sys.stderr)
# todos os produtos com uso em pereira têm de estar na lista nacional
orfaos = {(u['TipoAutProd'], u['NumAutProd']) for u in usos} - set(prods)
if orfaos: raise SystemExit(f'SIFITO: {len(orfaos)} produtos com uso em pereira não estão na lista nacional; fica o catálogo anterior')
cl = lambda s, n=None: (re.sub(r'\s+', ' ', str(s or '')).strip()[:n] if n else re.sub(r'\s+', ' ', str(s or '')).strip())
d10 = lambda s: (s or '')[:10]
cat = {}
for u in usos:
    k = (u['TipoAutProd'], u['NumAutProd']); p = prods.get(k, {})
    pid = f'{k[0]}-{k[1]}'
    g = re.findall(r'GRUPO\s*-\s*([^\n|]+)', p.get('descrit') or '')
    o = cat.setdefault(pid, {'id': pid, 'nome': cl(u['DesignCom']), 'apv': f'{k[0]} {k[1]}', 'subst': cl(u['SaSin']), 'func': cl(u['Funcao']),
        'teor': cl(p.get('Teores')), 'tit': cl(p.get('Req2')), 'form': cl(p.get('TipoFormul2')), 'grupo': cl(g[0]).replace(' - FUNGICIDA', '').replace(' - INSETICIDA', '') if g else '',
        'val': d10(p.get('DataValidAut')), 'lu': d10(p.get('DataLimUtil')), 'mpb': p.get('PfMpb') == 'Sim', 'br': p.get('PfBaixoRiscoA47') == 'Sim', 'usos': []})
    if u['TipoUtilDivulg1'] != 'Uso profissional' and 'profissional' not in o.get('ut', ''): o['ut'] = cl(u['TipoUtilDivulg1'])
    us = {'i': cl(u['NomeInimigo']), 'n': cl(u['NºMaxAplic']), 'conc': cl(u['Concentracao']), 'vol': cl(u['VolumeCalda']), 'dose': cl(u['Dose']),
          'is': cl(u['IsIr']), 'ep': cl(u['ÉpocaAplic'], 900), 'cond': cl(u['Condições'], 900)}  # inteiros: as condições do IS não podem ficar a meio
    if u['NomeCultura'] != 'Pereira': us['c'] = u['NomeCultura']
    if u['ArLivreProtInt'] not in ('A', '', None): us['a'] = u['ArLivreProtInt']
    lu = d10(u.get('DataLimUtilF1'))
    if lu and lu < str(dt.date.today() + dt.timedelta(days=3 * 365)): us['lu'] = lu
    o['usos'].append({k2: v for k2, v in us.items() if v not in ('', '-', None)})
for k, cs in outras.items():
    if f'{k[0]}-{k[1]}' in cat: cat[f'{k[0]}-{k[1]}']['oc'] = sorted(cs)
lst = sorted(cat.values(), key=lambda o: o['nome'].lower())
# Índice de identificação: TODOS os produtos autorizados em Portugal, sem usos. Serve só para
# saber de que se trata um nome que chega num orçamento ou numa fatura — não entra nas escolhas
# de tratamento, que continuam a sair só do catálogo da pereira.
idxl = sorted(({'id': f"{p['TipoAutProd']}-{p['NumAutProd']}", 'nome': cl(p['DesignCom']), 'apv': f"{p['TipoAutProd']} {p['NumAutProd']}",
                'subst': cl(p.get('SaSin')), 'teor': cl(p.get('Teores')), 'form': cl(p.get('TipoFormul2')),
                'tit': cl(p.get('Req2')), 'val': d10(p.get('DataValidAut'))}
               for p in prods.values() if f"{p['TipoAutProd']}-{p['NumAutProd']}" not in cat), key=lambda o: o['nome'].lower())
os.makedirs(OUT, exist_ok=True)
for f in glob.glob(os.path.join(OUT, '*.json')): os.remove(f)
docs, cur, size = [], [], 0
for o in lst:
    n = len(json.dumps(o, ensure_ascii=False, separators=(',', ':')))
    if cur and size + n > 120_000: docs.append(cur); cur, size = [], 0
    cur.append(o); size += n
if cur: docs.append(cur)
ids = []
for i, ps in enumerate(docs):
    did = f's{i:02d}'; ids.append(did)
    json.dump({'id': did, 'p': ps}, open(os.path.join(OUT, did + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
idocs, cur, size = [], [], 0
for o in idxl:
    n = len(json.dumps(o, ensure_ascii=False, separators=(',', ':')))
    if cur and size + n > 120_000: idocs.append(cur); cur, size = [], 0
    cur.append(o); size += n
if cur: idocs.append(cur)
for i, ps in enumerate(idocs):
    did = f'i{i:02d}'; ids.append(did)
    json.dump({'id': did, 'x': ps}, open(os.path.join(OUT, did + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
meta = {'id': '_meta', 'atualizado': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'produtos': len(lst), 'usos': sum(len(o['usos']) for o in lst), 'indice': len(idxl),
        'blocos': list(ids), 'fonte': 'DGAV — SIFITO: usos autorizados em pereira e índice de todos os produtos autorizados'}
json.dump(meta, open(os.path.join(OUT, '_meta.json'), 'w'), ensure_ascii=False); ids.append('_meta')
json.dump([{'op': 'set', 'path': 'sifito/' + did, 'file_path': os.path.join(OUT, did + '.json')} for did in ids], open(os.path.join(B, 'batches_sifito.json'), 'w'), indent=0)
print(f"produtos={meta['produtos']} usos={meta['usos']} indice={meta['indice']} blocos={len(meta['blocos'])} tamanho={sum(os.path.getsize(os.path.join(OUT, d + '.json')) for d in ids)//1024} KB")
