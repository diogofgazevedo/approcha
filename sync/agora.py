#!/usr/bin/env python3
"""Tempo atual das estações (Ecowitt) -> config/agora da aplicação «Pomar de pera Rocha».

Uso:  EC_APP=... EC_KEY=... python3 agora.py
Escreve agora.json (na pasta deste script) com, por estação: hora da leitura, temperatura, humidade,
ponto de orvalho, chuva do dia / última hora / intensidade, vento médio, rajada e direção, pressão,
radiação, e a máxima e mínima de hoje (desde a meia-noite de Lisboa, a partir dos registos de 5 min).
"""
import json, math, os, sys, urllib.request, urllib.parse, datetime as dt
from zoneinfo import ZoneInfo
from folha import instante, leitura, preferencias
from leituras import CAMPOS, boa, tem_leitura

EC_APP, EC_KEY = os.environ.get('EC_APP'), os.environ.get('EC_KEY')
EC_MAC = {'ILAMAS7': 'BC:FF:4D:0F:BA:92', 'ILAMAS22': '50:02:91:47:92:4F'}
LX = ZoneInfo('Europe/Lisbon')
B = os.path.dirname(os.path.abspath(__file__))
U = dict(temp_unitid=1, pressure_unitid=3, wind_speed_unitid=7, rainfall_unitid=12, solar_irradiance_unitid=16)
if not (EC_APP and EC_KEY): sys.exit('faltam EC_APP e EC_KEY')


def call(path, **q):
    q = dict(application_key=EC_APP, api_key=EC_KEY, **U, **q)
    with urllib.request.urlopen(f'https://api.ecowitt.net/api/v3/device/{path}?' + urllib.parse.urlencode(q), timeout=40) as r:
        d = json.load(r)
    if d.get('code') != 0: raise RuntimeError(d.get('msg'))
    return d.get('data') or {}


def numero(v):   # vazio, texto e nulo não são zero; zero é uma medição
    try: n = float(v) if isinstance(v, (int, float, str)) and not isinstance(v, bool) else None
    except ValueError: return None
    return n if n is not None and math.isfinite(n) else None


def campo(o, *k):
    for x in k: o = o.get(x) if isinstance(o, dict) else None
    return o


def limites(dia):
    """Início e fim do dia civil em Lisboa, em segundos: tem 23, 24 ou 25 horas."""
    return tuple(int(dt.datetime.combine(d, dt.time(), LX).timestamp()) for d in (dia, dia + dt.timedelta(days=1)))


out, erros = {'id': 'agora'}, []
fixos = preferencias(os.path.join(B, 'db'))
for st, mac in EC_MAC.items():
    try:
        # A API devolve os canais instalados. Só se guardam os campos usados na app.
        rt = call('real_time', mac=mac, call_back='all')
        now = dt.datetime.now(LX); d0 = now.strftime('%Y-%m-%d'); seg = now.timestamp()
        hora = lambda g, c: boa(instante(campo(rt, g, c, 'time')), seg)
        ts = hora('outdoor', 'temperature')
        o, horas = {'ts': ts}, {}
        for k, (g, c) in CAMPOS.items():   # cada sensor tem a sua hora: sem ela não é uma medição (não herda a da temperatura)
            q = hora(g, c); o[k] = numero(campo(rt, g, c, 'value')) if q else None
            if o[k] is not None and q != ts: horas[k] = q
        if horas: o['horas'] = horas
        o['folha'] = leitura(rt, fixos.get(st))
        if o['folha'].get('ts') and not boa(o['folha']['ts'], seg): del o['folha']['valor'], o['folha']['ts']
        # máximas e mínima de hoje: só o que foi medido no dia civil de Lisboa, venha dos registos de 5 min ou da leitura de agora
        ini, fim = limites(now.date()); hoje = lambda q: bool(boa(q, seg)) and ini <= q < fim
        serie = lambda *k: {q: v for x, y in (campo(h, *k, 'list') or {}).items() if (q := instante(x)) and hoje(q) and (v := numero(y)) is not None}
        try:
            h = call('history', mac=mac, start_date=f'{d0} 00:00:00', end_date=now.strftime('%Y-%m-%d %H:%M:%S'),
                     cycle_type='5min', call_back='outdoor.temperature,wind.wind_gust')
            L, G = serie('outdoor', 'temperature'), list(serie('wind', 'wind_gust').values())
            if o['t'] is not None and hoje(ts): L[ts] = o['t']
            if o['raj'] is not None and hoje(horas.get('raj', ts)): G.append(o['raj'])
            if L:
                kx = max(L, key=L.get); kn = min(L, key=L.get)
                hm = lambda k: dt.datetime.fromtimestamp(k, LX).strftime('%H:%M')
                o.update(tmax=L[kx], tmaxH=hm(kx), tmin=L[kn], tminH=hm(kn))
            if G: o['rajMax'] = max(G)
        except Exception as e:
            erros.append(f'{st} máx/mín: {str(e)[:60]}')
        o['dia'] = d0
        out[st] = o
        if not tem_leitura({'x': o}, dt.datetime.now(dt.timezone.utc).timestamp()): erros.append(f'{st}: resposta sem medições')
    except Exception as e:
        erros.append(f'{st}: {str(e)[:80]}')
out['lido'] = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
if erros: out['erros'] = erros
with open(os.path.join(B, 'agora.json'), 'w') as f: json.dump(out, f, ensure_ascii=False)
print(json.dumps({k: (v if k in ('lido', 'erros') else {x: v.get(x) for x in ('t', 'hr', 'chuvaDia', 'v', 'dir', 'tmax', 'tmin', 'folha')}) for k, v in out.items() if k != 'id'}, ensure_ascii=False))
