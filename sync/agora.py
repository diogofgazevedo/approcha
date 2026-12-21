#!/usr/bin/env python3
"""Tempo atual das estações (Ecowitt) -> config/agora da aplicação «Pomar de pera Rocha».

Uso:  EC_APP=... EC_KEY=... python3 agora.py
Escreve agora.json (na pasta deste script) com, por estação: hora da leitura, temperatura, humidade,
ponto de orvalho, chuva do dia / última hora / intensidade, vento médio, rajada e direção, pressão,
radiação, e a máxima e mínima de hoje (desde a meia-noite de Lisboa, a partir dos registos de 5 min).
"""
import json, os, sys, urllib.request, urllib.parse, datetime as dt
from zoneinfo import ZoneInfo
from folha import leitura, preferencias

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


def val(o, *k):
    for x in k: o = (o or {}).get(x)
    try: return float(o['value'])
    except Exception: return None


out, erros = {'id': 'agora'}, []
fixos = preferencias(os.path.join(B, 'db'))
for st, mac in EC_MAC.items():
    try:
        # A API devolve os canais instalados. Só se guardam os campos usados na app.
        rt = call('real_time', mac=mac, call_back='all')
        ts = int((rt.get('outdoor') or {}).get('temperature', {}).get('time') or 0)
        o = {'ts': ts, 't': val(rt, 'outdoor', 'temperature'), 'hr': val(rt, 'outdoor', 'humidity'),
             'orv': val(rt, 'outdoor', 'dew_point'), 'sens': val(rt, 'outdoor', 'feels_like'),
             'chuvaDia': val(rt, 'rainfall', 'daily'), 'chuva1h': val(rt, 'rainfall', '1_hour'), 'chuvaTaxa': val(rt, 'rainfall', 'rain_rate'),
             'v': val(rt, 'wind', 'wind_speed'), 'raj': val(rt, 'wind', 'wind_gust'), 'dir': val(rt, 'wind', 'wind_direction'),
             'pres': val(rt, 'pressure', 'relative'), 'rad': val(rt, 'solar_and_uvi', 'solar'), 'uvi': val(rt, 'solar_and_uvi', 'uvi')}
        o['folha'] = leitura(rt, fixos.get(st))
        # máxima e mínima de hoje (hora de Lisboa) a partir dos registos de 5 minutos
        now = dt.datetime.now(LX); d0 = now.strftime('%Y-%m-%d')
        try:
            h = call('history', mac=mac, start_date=f'{d0} 00:00:00', end_date=now.strftime('%Y-%m-%d %H:%M:%S'),
                     cycle_type='5min', call_back='outdoor.temperature,wind.wind_gust')
            L = {int(k): float(v) for k, v in (((h.get('outdoor') or {}).get('temperature') or {}).get('list') or {}).items() if v not in (None, '', '-')}
            G = [float(v) for v in (((h.get('wind') or {}).get('wind_gust') or {}).get('list') or {}).values() if v not in (None, '', '-')]
            if o['t'] is not None and ts: L[ts] = o['t']
            if L:
                kx = max(L, key=L.get); kn = min(L, key=L.get)
                hm = lambda k: dt.datetime.fromtimestamp(k, LX).strftime('%H:%M')
                o.update(tmax=L[kx], tmaxH=hm(kx), tmin=L[kn], tminH=hm(kn))
            if G: o['rajMax'] = max(G + ([o['raj']] if o['raj'] is not None else []))
        except Exception as e:
            erros.append(f'{st} máx/mín: {str(e)[:60]}')
        o['dia'] = d0
        out[st] = o
    except Exception as e:
        erros.append(f'{st}: {str(e)[:80]}')
out['lido'] = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
if erros: out['erros'] = erros
with open(os.path.join(B, 'agora.json'), 'w') as f: json.dump(out, f, ensure_ascii=False)
print(json.dumps({k: (v if k in ('lido', 'erros') else {x: v.get(x) for x in ('t', 'hr', 'chuvaDia', 'v', 'dir', 'tmax', 'tmin', 'folha')}) for k, v in out.items() if k != 'id'}, ensure_ascii=False))
