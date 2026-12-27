#!/usr/bin/env python3
"""Ponte entre os scripts de sync/ e o Supabase (tabela docs), para as tarefas do GitHub Actions.

Variáveis de ambiente: SUPABASE_URL, SUPABASE_SERVICE_KEY (chave secreta), SUPABASE_DONO (id do utilizador),
                       NTFY_TOPICO (opcional, para as notificações).
Uso (na pasta do projeto):
  python3 sync/supabase.py baixar COL [COL...]   → sync/db/<col>.jsonl  ({id, data, version}, como o db_list)
  python3 sync/supabase.py baixar-hora [--tudo]  → o que a tarefa horária precisa nesta passagem (ver passagem.py)
  python3 sync/supabase.py gravar FICHEIRO        → grava as escritas de FICHEIRO no Supabase:
        saída do hora.py ({"escritas": [[...]], "push": ..., "resumo": ...}) ou lista de lotes (batches*.json);
        cada escrita é {op, path: "colecao/id", file_path}. Se houver "push", envia-o pelo ntfy.
  python3 sync/supabase.py ntfy "mensagem"
"""
import gzip, http.client, json, os, sys, time, zlib, urllib.request, urllib.parse, urllib.error

B = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get('SUPABASE_URL', '').rstrip('/')
KEY = os.environ.get('SUPABASE_SERVICE_KEY', '')
DONO = os.environ.get('SUPABASE_DONO', '')

TRAFEGO = {'rede': 0, 'dados': 0}   # bytes recebidos (como vieram pela rede, e já descomprimidos)

def pedido(metodo, caminho, corpo=None, cab=None):
    h = {'apikey': KEY, 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip', **(cab or {})}
    if KEY.startswith('eyJ'): h['Authorization'] = 'Bearer ' + KEY  # chave service_role antiga (JWT)
    dados = json.dumps(corpo, ensure_ascii=False, separators=(',', ':')).encode() if corpo is not None else None
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(URL + caminho, data=dados, method=metodo, headers=h), timeout=120) as r:
                t = r.read(); TRAFEGO['rede'] += len(t)
                if r.headers.get('Content-Encoding') == 'gzip': t = gzip.decompress(t)
                TRAFEGO['dados'] += len(t)
                return json.loads(t) if t else None
        except (EOFError, zlib.error, gzip.BadGzipFile, http.client.IncompleteRead) as e:   # resposta cortada: nunca aceitar metade
            if i == 3: raise SystemExit(f'Supabase: resposta incompleta ({e})')
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors='replace')[:300]
            if e.code < 500 or i == 3: raise SystemExit(f'Supabase {e.code}: {msg}')
        except urllib.error.URLError as e:
            if i == 3: raise SystemExit(f'Supabase inacessível: {e}')
        time.sleep(3 * (i + 1))

def baixar(cols):
    os.makedirs(os.path.join(B, 'db'), exist_ok=True)
    for c in cols:
        linhas, ini = [], 0
        while True:
            q = urllib.parse.urlencode({'select': 'id,dados,versao', 'colecao': 'eq.' + c, 'order': 'id'})
            L = pedido('GET', '/rest/v1/docs?' + q, cab={'Range-Unit': 'items', 'Range': f'{ini}-{ini + 999}'})
            linhas += [json.dumps({'id': r['id'], 'data': r['dados'], 'version': r['versao']}, ensure_ascii=False, separators=(',', ':')) for r in L]
            if len(L) < 1000: break
            ini += 1000
        open(os.path.join(B, 'db', c + '.jsonl'), 'w').write('\n'.join(linhas) + ('\n' if linhas else ''))
        print(f'{c}: {len(linhas)}', file=sys.stderr)

def baixar_hora(tudo=False):
    import passagem
    baixar(passagem.LEVE)
    db = os.path.join(B, 'db')
    cfg = {o['id']: o['data'] for o in map(json.loads, open(os.path.join(db, 'config.jsonl')))}
    sim = passagem.completa(cfg.get('sync'), tudo)
    if sim: baixar(passagem.COMPLETA)
    passagem.gravar(db, sim)      # só depois de estar tudo descarregado
    json.dump(TRAFEGO, open(os.path.join(db, 'trafego.json'), 'w'))
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as f: f.write('completa=sim\n' if sim else '')
    print('passagem', 'completa' if sim else 'leve', file=sys.stderr)

def trafego(): print(f"tráfego do Supabase: {TRAFEGO['rede'] / 1e3:.0f} KB recebidos ({TRAFEGO['dados'] / 1e3:.0f} KB descomprimidos)", file=sys.stderr)

def gravar_agora(dados):
    """config/agora: junta com o que a base tem agora e só grava se ela ainda estiver nessa versão; se o Worker gravou
    entretanto, junta outra vez. Nenhum dos dois apaga uma leitura do outro (igual em worker-tempo/base.mjs)."""
    from leituras import juntar
    for _ in range(4):
        r = pedido('GET', f'/rest/v1/docs?select=dados,versao&colecao=eq.config&id=eq.agora&dono=eq.{DONO}', cab={'Range-Unit': 'items', 'Range': '0-0'})
        d = juntar(r[0]['dados'] if r else None, dados, time.time())
        if r and d == r[0]['dados']: return False
        if r: ok = pedido('PATCH', f"/rest/v1/docs?colecao=eq.config&id=eq.agora&versao=eq.{r[0]['versao']}&select=id&dono=eq.{DONO}", {'dados': d}, {'Prefer': 'return=representation'})
        else: ok = pedido('POST', '/rest/v1/docs?on_conflict=colecao,id&select=id', [{'colecao': 'config', 'id': 'agora', 'dados': d, 'dono': DONO}], {'Prefer': 'resolution=ignore-duplicates,return=representation'})
        if ok: return True
    raise SystemExit('Supabase: o tempo atual mudou várias vezes seguidas e não ficou gravado')
def gravar_catalogo(docs):
    """Catálogo DGAV: a edição nova entra num só pedido, que o Postgres faz por inteiro ou não faz.
    Cada bloco leva a edição (`ed`), para a app nunca juntar blocos de duas. No mesmo pedido, os blocos que deixaram de
    ser precisos ficam vazios e os produtos que saíram do catálogo passam para `_retirados`, só para consultar os
    tratamentos antigos. Uma resposta curta da DGAV não substitui um catálogo bom."""
    novo = {d['id']: d for d in docs}; meta = novo.get('_meta') or {}; ed = meta.get('atualizado'); blocos = meta.get('blocos') or []
    if not ed or not blocos or any(b not in novo for b in blocos): raise SystemExit('catálogo DGAV: a edição nova está incompleta; nada foi alterado')
    ler = lambda campos: {r['id']: r for r in pedido('GET', f'/rest/v1/docs?select={campos}&colecao=eq.sifito&order=id&dono=eq.{DONO}', cab={'Range-Unit': 'items', 'Range': '0-999'})}
    base = {i: r['dados'] for i, r in ler('id,dados').items()}; velho = base.get('_meta') or {}
    if (velho.get('ed') or velho.get('atualizado') or '') > ed: raise SystemExit('catálogo DGAV: a base já tem uma edição mais recente; nada foi alterado')
    chave = lambda p: p.get('id') or p['nome']
    fichas = lambda D, m, k: {chave(p): p for i in D if i in (m.get('blocos') or D) for p in D[i].get(k) or []}
    for k, que in (('p', 'produtos para pereira'), ('x', 'produtos no índice nacional')):
        a, d = len(fichas(base, velho, k)), len(fichas(novo, meta, k))
        if a and (not d or (a >= 20 and d < .7 * a and os.environ.get('ACEITAR_DESCIDA') != 'true')):
            raise SystemExit(f'catálogo DGAV: a resposta trouxe {d} {que} e a base tem {a}; parece incompleta e nada foi alterado. Se estiver certa, repetir a tarefa com «aceitar descida».')
    ativos = fichas(novo, meta, 'p')
    ret = {chave(p): p for p in (base.get('_retirados') or {}).get('r') or []}
    for d in base.values():
        for p in d.get('p') or []: ret[chave(p)] = {**p, 'retirado': ed[:10]}
    novo['_retirados'] = {'id': '_retirados', 'r': [ret[i] for i in sorted(ret) if i not in ativos]}
    novo['_meta'] = {**meta, 'blocos': [*(b for b in blocos if b != '_retirados'), '_retirados']}
    for _ in range(3):
        for i in base: novo.setdefault(i, {'id': i, 'p': [], 'x': []})
        pedido('POST', '/rest/v1/docs?on_conflict=colecao,id', [{'colecao': 'sifito', 'id': i, 'dados': {**d, 'ed': ed}, 'dono': DONO} for i, d in novo.items()], {'Prefer': 'resolution=merge-duplicates,return=minimal'})
        base = ler('id,ed:dados->>ed')   # confirmar: tudo da mesma edição, e nenhum bloco posto entretanto por outro lado
        if set(novo) == set(base) and all(r['ed'] == ed for r in base.values()):
            print(f"catálogo DGAV: edição de {ed[:10]}, {len(ativos)} produtos, {len(novo['_retirados']['r'])} retirados"); return len(novo)
    raise SystemExit('catálogo DGAV: a base não ficou com uma só edição')

def gravar(ficheiro):
    o = json.load(open(ficheiro))
    lotes = o.get('escritas', []) if isinstance(o, dict) else o
    if lotes and isinstance(lotes[0], dict): lotes = [lotes]
    linhas, apagar, catalogo = [], [], []
    for lote in lotes:
        for e in lote:
            col, did = (e.get('path') or f"{e['collection']}/{e['doc_id']}").split('/', 1)
            if e.get('op') == 'delete': apagar.append((col, did)); continue
            fp = e['file_path'] if os.path.isabs(e['file_path']) else os.path.join(B, e['file_path'])
            if (col, did) == ('config', 'agora') and json.load(open(fp)).get('lido'):
                if not gravar_agora(json.load(open(fp))): print('tempo atual: a base já tinha tudo o que se leu')
                continue
            if col == 'sifito': catalogo.append({**json.load(open(fp)), 'id': did}); continue
            linhas.append({'colecao': col, 'id': did, 'dados': json.load(open(fp)), 'dono': DONO})
    # lotes até ~800 KB por pedido
    cur, tam, n = [], 0, 0
    def envia():
        nonlocal cur, tam, n
        if cur:
            pedido('POST', '/rest/v1/docs?on_conflict=colecao,id', cur, {'Prefer': 'resolution=merge-duplicates,return=minimal'})
            n += len(cur); cur, tam = [], 0
    for l in linhas:
        t = len(json.dumps(l, ensure_ascii=False))
        if cur and (tam + t > 800_000 or len(cur) >= 50): envia()
        cur.append(l); tam += t
    envia()
    if catalogo: n += gravar_catalogo(catalogo)
    for col, did in apagar:
        pedido('DELETE', '/rest/v1/docs?' + urllib.parse.urlencode({'colecao': 'eq.' + col, 'id': 'eq.' + did}))
    print(f'gravados {n}, apagados {len(apagar)}')
    if isinstance(o, dict):
        if o.get('push'): ntfy(o['push'])
        if o.get('resumo'): print('resumo:', o['resumo'])

def ntfy(msg, click=None):
    topico = os.environ.get('NTFY_TOPICO')
    if not topico: print('sem NTFY_TOPICO: notificação não enviada'); return
    alto = '⚠️' in msg
    rq = urllib.request.Request('https://ntfy.sh/' + urllib.parse.quote(topico), data=msg.encode(), method='POST',
        headers={'Title': 'AppRocha', 'Tags': 'warning,pear' if alto else 'pear', 'Priority': 'high' if alto else 'default',
                 'Click': click or os.environ.get('SITE_URL', 'https://approcha.approcha.workers.dev/') + '#tratamentos'})
    urllib.request.urlopen(rq, timeout=30); print('notificação enviada')

if __name__ == '__main__':
    if not (URL and KEY): raise SystemExit('faltam SUPABASE_URL / SUPABASE_SERVICE_KEY')
    a = sys.argv[1:]
    if not a: raise SystemExit(__doc__)
    if a[0] == 'baixar': baixar(a[1:]); trafego()
    elif a[0] == 'baixar-hora': baixar_hora('--tudo' in a); trafego()
    elif a[0] == 'gravar':
        if not DONO: raise SystemExit('falta SUPABASE_DONO')
        gravar(a[1])
    elif a[0] == 'ntfy': ntfy(' '.join(a[1:]))
    else: raise SystemExit(__doc__)
