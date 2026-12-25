#!/usr/bin/env python3
"""Aviso pelo ntfy quando a atualização horária falha (corre no fim do hora.yml, mesmo que um passo falhe).

Uso: python3 sync/vigia.py [sync/saida.json]
  FALHOU   (env) nome do passo que falhou no GitHub Actions; vazio se a tarefa correu até ao fim
  RUN_URL  (env) endereço desta execução, para abrir a partir da notificação
Problemas vigiados: a tarefa falhar; um passo do hora.py dar erro (tempo atual, histórico, previsão,
alertas); uma estação sem leituras novas há mais de 3 horas.
Para não incomodar: só avisa quando o problema se repete em 2 horas seguidas, lembra uma vez por dia
se continuar, avisa quando volta a funcionar, e só das 7h às 22h (o resto fica para as 7h).
O estado fica no Supabase em config/vigia. VIGIA_LOCAL=ficheiro.json: estado num ficheiro e sem enviar
nada (para testes).
"""
import json, os, sys, datetime as dt
from zoneinfo import ZoneInfo

B = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, B)
LOCAL = os.environ.get('VIGIA_LOCAL')
agora = dt.datetime.now(dt.timezone.utc)
if os.environ.get('VIGIA_AGORA'): agora = dt.datetime.fromisoformat(os.environ['VIGIA_AGORA'])
lx = agora.astimezone(ZoneInfo('Europe/Lisbon'))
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
def enviar(msg, click=None):
    print('NOTIFICAÇÃO:', msg)
    if LOCAL: return
    import supabase as S
    try: S.ntfy(msg, click)
    except Exception as e: print('ntfy falhou:', e)

st = ler()
horas_ok = 7 <= lx.hour < 22
if st is None:   # sem estado (Supabase inacessível): avisa no máximo de 6 em 6 horas
    if prob and horas_ok and lx.hour % 6 == 1:
        enviar('⚠️ Atualização dos dados da AppRocha com problemas:\n• ' + '\n• '.join(prob.values()), os.environ.get('RUN_URL'))
    print('vigia: sem estado;', len(prob), 'problema(s)'); raise SystemExit(0)

P = st.get('prob') or {}
novos, lembrar, resolvidos = [], [], []
for k, txt in prob.items():
    p = P.get(k) or {'desde': agora.isoformat(timespec='minutes'), 'n': 0, 'avisado': None}
    p['n'] += 1; p['txt'] = txt; p['nome'] = nome(k); P[k] = p
    if p['n'] < 2 or not horas_ok: continue
    if not p['avisado']: novos.append(p)
    elif agora - dt.datetime.fromisoformat(p['avisado']) >= dt.timedelta(hours=24): lembrar.append(p)
por_ver = lambda k: (falhou and k != 'tarefa') or (not completa and k.startswith('passo:') and k != 'passo:tempo atual' and 'EC_APP' not in k)
for k in [k for k in P if k not in prob and not por_ver(k)]:   # o que esta passagem não verificou fica como estava
    if P[k].get('avisado'): resolvidos.append(P[k])
    del P[k]

linhas = []
if novos or lembrar:
    linhas.append('⚠️ Atualização dos dados da AppRocha com problemas:')
    linhas += [f"• {p['txt']} (desde {hm(dt.datetime.fromisoformat(p['desde']))})" for p in novos + lembrar]
    for p in novos + lembrar: p['avisado'] = agora.isoformat(timespec='minutes')
res = (st.get('resolvidos') or []) + [p.get('nome') or p['txt'] for p in resolvidos]   # de noite guarda para avisar às 7h
if res and horas_ok: linhas.append('✅ Já voltou a funcionar: ' + ', '.join(res) + '.'); res = []
st['resolvidos'] = res
if linhas: enviar('\n'.join(linhas), os.environ.get('RUN_URL') if novos or lembrar else None)
st['prob'] = P; st['id'] = 'vigia'; st['visto'] = agora.isoformat(timespec='minutes')
gravar(st)
print('vigia:', len(prob), 'problema(s);', 'aviso enviado' if linhas else 'sem aviso')
