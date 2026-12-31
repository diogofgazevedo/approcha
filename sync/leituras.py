"""Junta duas leituras das estações sem perder nenhuma medição válida: por estação e por sensor fica a mais recente, com a
hora em que foi medida. O mesmo em worker-tempo/leituras.mjs (testes/leituras.mjs compara as duas): uma alteração num lado
tem de ir ao outro."""
import datetime as dt
CAMPOS = {'t': ('outdoor', 'temperature'), 'hr': ('outdoor', 'humidity'), 'orv': ('outdoor', 'dew_point'), 'sens': ('outdoor', 'feels_like'),
          'chuvaDia': ('rainfall', 'daily'), 'chuva1h': ('rainfall', '1_hour'), 'chuvaTaxa': ('rainfall', 'rain_rate'),
          'v': ('wind', 'wind_speed'), 'raj': ('wind', 'wind_gust'), 'dir': ('wind', 'wind_direction'),
          'pres': ('pressure', 'relative'), 'rad': ('solar_and_uvi', 'solar'), 'uvi': ('solar_and_uvi', 'uvi')}
FUTURO, SEMANA = 600, 7 * 86400

def boa(ts, agora): return ts if ts and 0 < ts <= agora + FUTURO else 0   # uma hora no futuro não é uma medição: tapava todas as seguintes
def hora(o, k, agora): return 0 if o.get(k) is None else boa((o.get('horas') or {}).get(k, o.get('ts')), agora)
def hora_folha(f, agora): return 0 if not f or f.get('valor') is None else boa(f.get('ts'), agora)
def leu(o, agora): return any(hora(o, k, agora) for k in CAMPOS) or hora_folha(o.get('folha'), agora) > 0
def tem_leitura(d, agora): return any(isinstance(o, dict) and leu(o, agora) for o in (d or {}).values())

def juntar_folha(a, n, n_mais_nova, agora):
    if not a or not n: return n or a
    x, y = (n, a) if n_mais_nova else (a, n)   # x: a da resposta mais recente, que manda na escolha do canal
    if not x.get('canal') and not x.get('canais'): return y          # a sonda não veio na resposta
    if x.get('canal') != y.get('canal'): return x                    # outro canal é outra medição
    m = y if hora_folha(y, agora) > hora_folha(x, agora) else x
    o = {k: v for k, v in x.items() if k not in ('valor', 'ts')}
    if not o.get('canais'): o['canais'] = y.get('canais') or []
    if hora_folha(m, agora): o.update(valor=m['valor'], ts=m['ts'])
    return o

def juntar_estacao(a, n, n_mais_nova, agora):
    a, n = a or {}, n or {}
    ta, tn = hora(a, 't', agora), hora(n, 't', agora); o, horas = {'ts': max(ta, tn)}, {}
    # o dia é o da medição mais recente de qualquer sensor: se a temperatura faltar à meia-noite, o vento já é de hoje
    ua, un = (max(hora(x, k, agora) for k in CAMPOS) for x in (a, n)); z = n if un > ua or un == ua and n.get('dia') else a
    for k in CAMPOS:
        ha, hn = hora(a, k, agora), hora(n, k, agora); h = max(ha, hn)
        o[k] = (n if hn >= ha else a)[k] if h else None
        if h and h != o['ts']: horas[k] = h
    f = juntar_folha(a.get('folha'), n.get('folha'), n_mais_nova, agora)
    if f: o['folha'] = f
    # extremos do dia: uma resposta curta não apaga a máxima nem a mínima que já se conheciam
    for k, s in (('tmax', 1), ('tmin', -1), ('rajMax', 1)):
        for x in (a, n):
            if x.get('dia') == z.get('dia') and x.get(k) is not None and (o.get(k) is None or s * x[k] > s * o[k]):
                o[k] = x[k]
                if k != 'rajMax' and x.get(k + 'H') is not None: o[k + 'H'] = x[k + 'H']
    if z.get('dia') is not None: o['dia'] = z['dia']
    if horas: o['horas'] = horas
    return o

def juntar(ant, novo, agora):
    """ant: o que já se sabe; novo: o que chegou agora. agora: segundos."""
    ant = ant or {}
    # sem nenhuma medição nova, a hora da leitura não avança: só se regista a falha
    if not tem_leitura(novo, agora):
        if not ant: return novo
        return {**ant, 'erros': novo['erros']} if novo.get('erros') else ant
    n_mais_nova = not ((ant.get('lido') or '') > (novo.get('lido') or '')); z, o = novo if n_mais_nova else ant, {'id': 'agora'}
    e = lambda d, st: d.get(st) if isinstance(d.get(st), dict) else None
    for st in [*ant, *(k for k in novo if k not in ant)]:
        if e(ant, st) or e(novo, st): o[st] = juntar_estacao(e(ant, st), e(novo, st), n_mais_nova, agora)
    for k in ('lido', 'origem', 'erros'):
        if z.get(k) is not None: o[k] = z[k]
    # quando foi a última leitura do Worker, para o GitHub dar por falta dele (esquece-se ao fim de 7 dias)
    w = max((v for x in (ant, novo) for v in (x.get('lido') if x.get('origem') == 'worker' else None, x.get('worker')) if v), default=None)
    if w and o.get('origem') != 'worker' and agora - dt.datetime.fromisoformat(w).timestamp() < SEMANA: o['worker'] = w
    return o
