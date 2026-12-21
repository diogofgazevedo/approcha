"""O que é que cada estação está a reportar à Ecowitt, agora.

Uso:  EC_APP=... EC_KEY=... python3 sync/sensores.py [ESTACAO]

Serve para saber que sensores estão ligados a uma estação sem ter de lá ir — por exemplo
quando se instala um sensor novo e é preciso saber com que nome é que a API o devolve
(`leaf_ch1`, `soil_ch1`, `temp_ch1`, `lightning`, …) para o `sync.py` o ir buscar.
Só imprime nomes de campos, valores e unidades: nunca as chaves.
"""
import json, os, sys, urllib.parse, urllib.request

EC_APP, EC_KEY = os.environ.get('EC_APP'), os.environ.get('EC_KEY')
EC_MAC = {'ILAMAS7': 'BC:FF:4D:0F:BA:92', 'ILAMAS22': '50:02:91:47:92:4F'}
if not (EC_APP and EC_KEY): sys.exit('faltam EC_APP e EC_KEY')
ests = [sys.argv[1]] if len(sys.argv) > 1 else list(EC_MAC)


def pede(caminho, **extra):
    q = dict(application_key=EC_APP, api_key=EC_KEY, **extra)
    url = f'https://api.ecowitt.net/api/v3/{caminho}?' + urllib.parse.urlencode(q)
    with urllib.request.urlopen(url, timeout=60) as r:
        o = json.loads(r.read())
    if o.get('code') != 0: raise RuntimeError(f"Ecowitt {o.get('code')}: {o.get('msg')}")
    return o.get('data') or {}


def folhas(d, prefixo=''):
    """Achata a resposta: cada sensor é um dicionário {unit, value, time}."""
    for k, v in (d or {}).items():
        if isinstance(v, dict) and 'value' in v:
            yield f'{prefixo}{k}', v.get('value'), v.get('unit', '')
        elif isinstance(v, dict):
            yield from folhas(v, f'{prefixo}{k}.')


for st in ests:
    print(f'== {st} ({EC_MAC[st]})')
    try:
        info = pede('device/info', mac=EC_MAC[st], temp_unitid=1, pressure_unitid=3,
                    wind_speed_unitid=7, rainfall_unitid=12, solar_irradiance_unitid=14)
        print('   estação: {} · {} · {}'.format(info.get('name') or '?', info.get('stationtype') or '?',
                                                info.get('date_zone_id') or '?'))
    except Exception as e:
        print(f'   info: {e}')
    try:
        agora = pede('device/real_time', mac=EC_MAC[st], call_back='all', temp_unitid=1,
                     pressure_unitid=3, wind_speed_unitid=7, rainfall_unitid=12,
                     solar_irradiance_unitid=14)
    except Exception as e:
        print(f'   real_time: {e}\n'); continue
    grupos = {}
    for nome, valor, un in folhas(agora):
        grupos.setdefault(nome.split('.')[0], []).append((nome, valor, un))
    for g, campos in grupos.items():
        print(f'   {g}:')
        for nome, valor, un in campos:
            print(f'      {nome} = {valor} {un}'.rstrip())
    print()
