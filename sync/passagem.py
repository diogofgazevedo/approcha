"""Passagem leve (só tempo atual) ou completa (histórico, previsão e alertas)?

Decide-se UMA vez, ao descarregar (supabase.py baixar-hora), e fica em db/passagem.json: o hora.py segue essa
decisão. Se cada um fizesse a sua conta, a hora podia virar entre os dois e o histórico correr sem os dados.
"""
import json, os, datetime as dt

COMPLETA = ('meteo', 'parcelas', 'tratamentos')   # só estas passagens precisam delas
LEVE = ('config', 'estacoes')                     # estacoes: o agora.py lê de lá o canal da folha

def ultima(sync):
    try: return max((dt.datetime.fromisoformat(v['last']) for v in (sync or {}).values() if isinstance(v, dict) and v.get('last')), default=None)
    except (ValueError, TypeError): return None

def completa(sync, tudo=False, agora=None):
    """50 min ou mais desde a última sincronização (ou sem registo dela)."""
    u = ultima(sync)
    return bool(tudo or u is None or (agora or dt.datetime.now(dt.timezone.utc)) - u >= dt.timedelta(minutes=50))

def gravar(pasta, valor):
    with open(os.path.join(pasta, 'passagem.json'), 'w') as f: json.dump({'completa': bool(valor)}, f)

def ler(pasta):
    """True/False como ficou decidido; None se ninguém decidiu (uso à mão)."""
    p = os.path.join(pasta, 'passagem.json')
    return json.load(open(p))['completa'] if os.path.exists(p) else None

def estado(antigo, rede, sim, pedidos=None, agora=None):
    """Contagens para Definições > Estado do sistema (config/estado). Só números; nenhuma despesa extra de pedidos.
    rede: bytes recebidos do Supabase nesta passagem. pedidos: {'wu': n, 'ec': n} da sincronização."""
    from zoneinfo import ZoneInfo
    n = agora or dt.datetime.now(dt.timezone.utc); lx = n.astimezone(ZoneInfo('Europe/Lisbon'))
    e = dict(antigo or {}); dia, mes = lx.strftime('%Y-%m-%d'), lx.strftime('%Y-%m')
    if e.get('mes') != mes: e.update(mes=mes, desde=n.isoformat(timespec='minutes'), rede=0)
    if e.get('dia') != dia: e.update(dia=dia, wu=0, ec=0, completas=0)
    e['rede'] = int(e.get('rede') or 0) + int(rede or 0)
    for k in ('wu', 'ec'): e[k] = int(e.get(k) or 0) + int((pedidos or {}).get(k) or 0)
    e['completas'] = int(e.get('completas') or 0) + bool(sim)
    t = int(n.timestamp() // 60)
    e['passagens'] = [x for x in e.get('passagens') or [] if isinstance(x, int) and 0 <= t - x < 1440] + [t]   # minutos, últimas 24 h
    e['id'] = 'estado'; return e
