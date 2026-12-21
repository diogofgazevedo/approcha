"""Humectação foliar Ecowitt. Só os grupos leaf_chN.leaf_wetness são medições."""
import datetime as dt
import json
import re
from pathlib import Path
from zoneinfo import ZoneInfo

LX = ZoneInfo('Europe/Lisbon')
WMIN = 15  # percentagem, igual a js/dados.js


def percentagem(v):
    if isinstance(v, bool):
        return None
    try:
        n = float(v)
        return n if 0 <= n <= 100 else None
    except (ValueError, TypeError, OverflowError):
        return None


def canal(v):
    return int(v) if re.fullmatch(r'[1-8]', str(v)) else None


def preferencias(pasta):
    # A tarefa hora.yml já descarrega as estações antes de executar os dois scripts.
    path = Path(pasta) / 'estacoes.jsonl'
    escolhidos = {}
    if path.exists():
        with path.open(encoding='utf-8') as f:
            for linha in f:
                if not linha.strip():
                    continue
                doc = json.loads(linha)
                n = canal((doc.get('data') or {}).get('canalFolha'))
                if n:
                    escolhidos[doc['id']] = n
    return escolhidos


def canais(dados):
    """Descobre os canais publicados em real_time, history ou callbacks, sem ler as pilhas."""
    if not isinstance(dados, dict):
        return []
    return [n for n in range(1, 9)
            if isinstance(grupo := dados.get(f'leaf_ch{n}'), (dict, list)) and 'leaf_wetness' in grupo]


def selecao(disponiveis, fixo=None):
    ids = sorted({n for v in disponiveis if (n := canal(v))})
    n = canal(fixo) or (ids[0] if len(ids) == 1 else None)
    return {'canais': ids, 'canal': n, 'manual': bool(canal(fixo))}


def campo(dados, n):
    grupo = dados.get(f'leaf_ch{n}') if n and isinstance(dados, dict) else None
    folha = grupo.get('leaf_wetness') if isinstance(grupo, dict) else None
    if isinstance(folha, dict) and folha.get('unit') in (None, '', '%'):
        return folha
    return {}


def instante(v):
    try:
        ts = int(v)
        return ts if 0 < ts < 10000000000 else None
    except (TypeError, ValueError, OverflowError):
        return None


def leitura(dados, fixo=None):
    info = selecao(canais(dados), fixo)
    dado = campo(dados, info['canal'])
    v, ts = percentagem(dado.get('value')), instante(dado.get('time'))
    if v is not None and ts:
        info.update(valor=v, ts=ts)
    return info


def por_hora(dados, n, dia):
    """Máximo de cada hora civil de Lisboa, conservando um zero efetivamente medido."""
    series = campo(dados, n).get('list')
    valores = {}
    if isinstance(series, dict):
        for chave, raw in series.items():
            ts, valor = instante(chave), percentagem(raw)
            if not ts or valor is None:
                continue
            t = dt.datetime.fromtimestamp(ts, LX)
            if t.date() == dia:
                valores[t.hour] = max(valor, valores.get(t.hour, 0))
    return valores


def molhada(x):
    # Regra comum aos modelos da app. A chuva conta mesmo com o sensor seco.
    v = percentagem(x.get('w'))
    return (x.get('p') or 0) >= 0.2 or (v >= WMIN if v is not None else (x.get('hr') or 0) >= 90)


def juntar(rec, valores=None, n=None, anterior=None):
    """Conserva as leituras existentes numa atualização da Ecowitt, WU ou ERA5.
    Se mudar o canal, o passado fica associado ao canal em que foi medido.
    """
    if not rec:
        return rec
    valores = valores or {}
    # Na versão antiga, a marca folha=1 correspondia sempre ao canal 1.
    def identificado(x, dia):
        if x and dia.get('folha') == 1 and x.get('wCh') is None and percentagem(x.get('w')) is not None:
            return dict(x, wCh=1)
        return x

    antigas = {x['h']: identificado(x, anterior) for x in (anterior or {}).get('h', [])
               if x and percentagem(x.get('w')) is not None}
    horas = list(rec['h'])
    for i, x in enumerate(horas):
        if not x:
            continue
        x = identificado(x, rec)
        h = x['h']
        ant = antigas.get(h, {})
        if percentagem(x.get('w')) is None and ant:
            x = dict(x, w=ant['w'])
            if ant.get('wCh'):
                x['wCh'] = ant['wCh']
        if n and h in valores and x.get('wCh') in (None, n):
            # A segunda consulta da hora em curso pode trazer só parte das amostras.
            x = dict(x, w=max(percentagem(x.get('w')) or 0, valores[h]), wCh=n)
        horas[i] = x
    # Um buraco temporário na temperatura também não deve apagar uma medição.
    for h, ant in antigas.items():
        if h < len(horas) and horas[h] is None:
            horas[h] = ant
    out = dict(rec, h=horas, molh=sum(1 for x in horas if x and molhada(x)))
    if any(x and percentagem(x.get('w')) is not None for x in horas):
        out['folha'] = 1
    return out
