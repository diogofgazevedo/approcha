#!/usr/bin/env python3
"""Cópia de segurança completa da base (tabela docs) e reposição. Ver docs/COPIAS.md.

  python3 sync/copia.py criar FICHEIRO.jsonl.gz      lê tudo do Supabase (só leitura) e confere
  python3 sync/copia.py verificar FICHEIRO           confere contagens e somas de controlo
  python3 sync/copia.py repor FICHEIRO --dono UUID   repõe no Postgres de DATABASE_URL, só se a tabela estiver VAZIA,
                                                     e compara documento a documento
  python3 sync/copia.py registar FICHEIRO DIAS       anota em config/copia que a cópia ficou guardada (para o painel)
  python3 sync/copia.py separar FICHEIRO PASTA       PASTA/<coleção>.jsonl, como o supabase.py baixar

Cada documento guarda-se com o texto exato do jsonb, a versão e a data: a comparação não depende de arredondamentos.
A primeira linha é o resumo. No ecrã saem só números, nunca conteúdos.
"""
import collections, csv, gzip, hashlib, io, json, os, subprocess, sys, urllib.parse, datetime as dt

CAMPOS = ('colecao', 'id', 'dados', 'versao', 'atualizado')
PAGINA = 500

def soma(linhas):
    """Soma de controlo do conjunto, independente da ordem de leitura."""
    h = hashlib.sha256()
    for l in sorted(linhas, key=lambda l: (l['colecao'], l['id'])):
        h.update(json.dumps([l['colecao'], l['id'], l['dados'], l['versao']], ensure_ascii=False).encode() + b'\n')
    return h.hexdigest()

def contas(linhas): return dict(sorted(collections.Counter('fotos' if l['colecao'].startswith('foto:') else l['colecao'] for l in linhas).items()))

def ler_base():
    import supabase
    linhas = []
    while True:
        q = urllib.parse.urlencode({'select': 'colecao,id,dados::text,versao,atualizado,dono', 'order': 'colecao,id'})
        L = supabase.pedido('GET', '/rest/v1/docs?' + q, cab={'Range-Unit': 'items', 'Range': f'{len(linhas)}-{len(linhas) + PAGINA - 1}'})
        linhas += L
        if len(L) < PAGINA: return linhas

def criar(destino):
    # a base pode ser gravada a meio da leitura: só serve uma leitura que se repita igual
    antes = ler_base()
    for _ in range(4):
        linhas = ler_base()
        if soma(linhas) == soma(antes): break
        antes = linhas
    else: raise SystemExit('a base mudou durante todas as leituras: tentar de novo')
    if not linhas: raise SystemExit('a base veio vazia: cópia recusada')
    donos = {l.pop('dono') for l in linhas}
    if len({(l['colecao'], l['id']) for l in linhas}) != len(linhas): raise SystemExit('documentos repetidos na leitura')
    cab = {'_formato': 'approcha-copia', 'v': 1, 'criada': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
           'documentos': len(linhas), 'donos': len(donos), 'colecoes': contas(linhas), 'sha256': soma(linhas)}
    with gzip.open(destino, 'wt', encoding='utf-8') as f:
        for o in (cab, *linhas): f.write(json.dumps(o, ensure_ascii=False, separators=(',', ':')) + '\n')
    return verificar(destino)

def abrir(ficheiro):
    with gzip.open(ficheiro, 'rt', encoding='utf-8') as f: cab, *linhas = [json.loads(l) for l in f]
    if cab.get('_formato') != 'approcha-copia': raise SystemExit('não é uma cópia da AppRocha')
    if (len(linhas), contas(linhas), soma(linhas)) != (cab['documentos'], cab['colecoes'], cab['sha256']): raise SystemExit('cópia incompleta ou alterada')
    for l in linhas: json.loads(l['dados'])
    return cab, linhas

def verificar(ficheiro):
    cab, _ = abrir(ficheiro)
    print(f"cópia válida: {cab['documentos']} documentos, {os.path.getsize(ficheiro) / 1e6:.2f} MB, criada {cab['criada']}, soma {cab['sha256'][:12]}")
    print('coleções:', ', '.join(f'{k} {n}' for k, n in cab['colecoes'].items()))
    return cab

def psql(sql, entrada=None):
    r = subprocess.run(['psql', os.environ['DATABASE_URL'], '-X', '-q', '-v', 'ON_ERROR_STOP=1', '--csv', '-t', '-c', sql], input=entrada, capture_output=True, text=True)
    if r.returncode: raise SystemExit('Postgres: ' + r.stderr.strip()[:300])
    return r.stdout

def repor(ficheiro, dono):
    csv.field_size_limit(10 ** 9)
    cab, linhas = abrir(ficheiro)
    if int(psql('select count(*) from public.docs')) : raise SystemExit('a tabela docs não está vazia: reposição recusada')
    s = io.StringIO(); w = csv.writer(s)
    for l in linhas: w.writerow([*(l[c] for c in CAMPOS), dono])
    # numa só transação; sem o gatilho, que trocava a data de cada documento pela de hoje
    r = subprocess.run(['psql', os.environ['DATABASE_URL'], '-X', '-q', '-1', '-v', 'ON_ERROR_STOP=1',
        '-c', 'alter table public.docs disable trigger docs_versao', '-c', f"copy public.docs ({','.join(CAMPOS)},dono) from stdin with (format csv)",
        '-c', 'alter table public.docs enable trigger docs_versao'], input=s.getvalue(), capture_output=True, text=True)
    if r.returncode: raise SystemExit('Postgres: ' + r.stderr.strip()[:300])
    volta = [dict(zip(CAMPOS, x)) for x in csv.reader(io.StringIO(psql("select colecao,id,dados::text,versao,atualizado from public.docs")))]
    for l in volta: l['versao'] = int(l['versao'])
    if soma(volta) != cab['sha256']: raise SystemExit('REPOSIÇÃO DIFERENTE do original')
    data = lambda t: dt.datetime.fromisoformat(t + ':00' if t[-3] in '+-' else t)
    orig = {(l['colecao'], l['id']): data(l['atualizado']) for l in linhas}
    if any(data(l['atualizado']) != orig[l['colecao'], l['id']] for l in volta): raise SystemExit('datas de atualização diferentes')
    print(f'reposição conferida: {len(volta)} documentos iguais ao original (conteúdo, versão e data)')

def registar(ficheiro, dias):
    import supabase
    cab, linhas = abrir(ficheiro); agora = dt.datetime.now(dt.timezone.utc)
    dono = supabase.pedido('GET', '/rest/v1/docs?select=dono&limit=1')[0]['dono']
    d = {'id': 'copia', 'feita': cab['criada'], 'ensaiada': agora.isoformat(timespec='seconds'), 'documentos': cab['documentos'], 'bytes': os.path.getsize(ficheiro),
         'conteudo': sum(len(l['dados'].encode()) for l in linhas), 'ate': (agora + dt.timedelta(days=int(dias))).date().isoformat()}
    supabase.pedido('POST', '/rest/v1/docs?on_conflict=colecao,id', [{'colecao': 'config', 'id': 'copia', 'dados': d, 'dono': dono}], {'Prefer': 'resolution=merge-duplicates,return=minimal'})
    print('cópia registada no painel')

def separar(ficheiro, pasta):
    _, linhas = abrir(ficheiro); os.makedirs(pasta, exist_ok=True); por = collections.defaultdict(list)
    for l in linhas: por[l['colecao']].append('{"id":%s,"data":%s,"version":%d}\n' % (json.dumps(l['id'], ensure_ascii=False), l['dados'], l['versao']))
    for c, L in por.items(): open(os.path.join(pasta, c + '.jsonl'), 'w').writelines(L)

if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) == 2 and a[0] == 'criar': criar(a[1])
    elif len(a) == 2 and a[0] == 'verificar': verificar(a[1])
    elif len(a) == 4 and a[0] == 'repor' and a[2] == '--dono': repor(a[1], a[3])
    elif len(a) == 3 and a[0] == 'registar': registar(a[1], a[2])
    elif len(a) == 3 and a[0] == 'separar': separar(a[1], a[2])
    else: raise SystemExit(__doc__)
