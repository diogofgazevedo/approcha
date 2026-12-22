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
