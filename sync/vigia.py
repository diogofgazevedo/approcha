#!/usr/bin/env python3
"""Regista as falhas da atualização horária (corre no fim do hora.yml, mesmo que um passo falhe).

Uso: python3 sync/vigia.py [sync/saida.json]
  FALHOU   (env) nome do passo que falhou no GitHub Actions; vazio se a tarefa correu até ao fim
Problemas vigiados: a tarefa falhar; um passo do hora.py dar erro (tempo atual, histórico, previsão,
alertas); uma estação sem leituras novas há mais de 3 horas.
Não envia nada: o estado fica no Supabase, em config/vigia, e vê-se na app em Estado do sistema.
VIGIA_LOCAL=ficheiro.json: estado num ficheiro (para testes).
"""
import json, os, sys, datetime as dt
from zoneinfo import ZoneInfo

B = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, B)
LOCAL = os.environ.get('VIGIA_LOCAL')
agora = dt.datetime.now(dt.timezone.utc)
if os.environ.get('VIGIA_AGORA'): agora = dt.datetime.fromisoformat(os.environ['VIGIA_AGORA'])
hm = lambda d: d.astimezone(ZoneInfo('Europe/Lisbon')).strftime('%d/%m %H:%M')
NOMES = {'ILAMAS7': 'MeteoPóvoa', 'ILAMAS22': 'MeteoPóvoa II'}

# ---------- problemas desta hora ----------
prob = {}
falhou = os.environ.get('FALHOU', '').strip()
if falhou: prob['tarefa'] = f'a atualização horária falhou ({falhou})'
saida = sys.argv[1] if len(sys.argv) > 1 else None
completa = True   # numa passagem leve, o histórico, a previsão e os alertas não foram verificados
if saida and os.path.exists(saida) and os.path.getsize(saida):
    try:
        S_ = json.load(open(saida)); completa = S_.get('completa', True)
        for e in S_.get('erros') or []:
            prob['passo:' + e.split(':')[0].strip()] = e
    except Exception as e: prob['saida'] = f'resultado da hora ilegível ({e})'
ag = os.environ.get('VIGIA_AGORA_JSON') or os.path.join(B, 'agora.json')
if not falhou and os.path.exists(ag):
    try:
        A = json.load(open(ag))
        # Percorre-se a lista das estações e não as chaves do ficheiro: uma estação que desapareça
        # do agora.json (o pedido à Ecowitt rebentou) tem de dar aviso na mesma.
        for est in NOMES:
            o = A.get(est)
            ts = int((o or {}).get('ts') or 0) if isinstance(o, dict) else 0
            calada = any(e.startswith(est + ':') for e in A.get('erros') or [])   # fica a última leitura válida, mas esta falhou
            if calada or not ts or (o or {}).get('t') is None:
                # A estação não responde de todo: a Ecowitt devolve o pedido vazio e não há sequer hora
                # da última leitura. Isto passava despercebido, porque a vigia só sabia ver uma leitura
                # velha — a MeteoPóvoa esteve dois dias calada sem ninguém dar por isso (21-12-2026).
                prob['estacao:' + est] = f'{NOMES[est]} não está a responder' + (f' (última leitura {hm(dt.datetime.fromtimestamp(ts, dt.timezone.utc))})' if ts else '')
                continue
            t = dt.datetime.fromtimestamp(ts, dt.timezone.utc)
            if agora - t > dt.timedelta(hours=3):
                prob['estacao:' + est] = f'{NOMES[est]} sem leituras novas desde {hm(t)}'
    except Exception: pass

def nome(k):
    if k == 'tarefa': return 'a atualização horária'
    if k.startswith('estacao:'): return 'as leituras da ' + NOMES.get(k[8:], k[8:])
    return k.split(':', 1)[-1]

# ---------- estado ----------
def ler():
    if LOCAL: return json.load(open(LOCAL)) if os.path.exists(LOCAL) else {}
    import supabase as S
    try:
        r = S.pedido('GET', '/rest/v1/docs?select=dados&colecao=eq.config&id=eq.vigia')
        return (r[0]['dados'] if r else {}) or {}
    except SystemExit: return None   # Supabase em baixo
def gravar(st):
    if LOCAL: json.dump(st, open(LOCAL, 'w'), ensure_ascii=False, indent=1); return
    import supabase as S
    try: S.pedido('POST', '/rest/v1/docs?on_conflict=colecao,id', [{'colecao': 'config', 'id': 'vigia', 'dados': st, 'dono': S.DONO}],
                  {'Prefer': 'resolution=merge-duplicates,return=minimal'})
    except SystemExit as e: print('estado não gravado:', e)
st = ler()
if st is None: print('vigia: sem estado;', len(prob), 'problema(s)'); raise SystemExit(0)   # Supabase inacessível

P = st.get('prob') or {}
for k, txt in prob.items():
    p = P.get(k) or {'desde': agora.isoformat(timespec='minutes'), 'n': 0}
    P[k] = {'desde': p['desde'], 'n': p['n'] + 1, 'txt': txt, 'nome': nome(k)}
por_ver = lambda k: (falhou and k != 'tarefa') or (not completa and k.startswith('passo:') and k != 'passo:tempo atual' and 'EC_APP' not in k)
for k in [k for k in P if k not in prob and not por_ver(k)]: del P[k]   # o que esta passagem não verificou fica como estava
gravar({'id': 'vigia', 'prob': P, 'visto': agora.isoformat(timespec='minutes')})
print('vigia:', len(prob), 'problema(s)')
