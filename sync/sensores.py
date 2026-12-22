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

# Se as coleções estiverem descarregadas (sync/supabase.py baixar meteo), diz também se o que o
# sensor mede já está a chegar à app — é a pergunta a seguir a "a estação tem o sensor?".
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'db')
cfg = os.path.join(D, 'config.jsonl')
if os.path.exists(cfg):
    # A pergunta a seguir a "qual é a estação que tem o sensor?" é "é dessa que a app está a ler?":
    # os modelos de doença correm todos sobre a estação escolhida nas Definições.
    for linha in open(cfg, encoding='utf-8'):
        o = json.loads(linha) if linha.strip() else {}
        if o.get('id') == 'geral':   # o documento das definições da app chama-se 'geral'
            e = (o.get('data') or {}).get('estacao')
            print(f"== estação escolhida na app: {e or 'a primeira da lista (nenhuma escolhida)'}\n")

cam = os.path.join(D, 'meteo.jsonl')
if os.path.exists(cam):
    import datetime as dt
    hoje = dt.date.today()
    cont = {}
    for linha in open(cam, encoding='utf-8'):
        if not linha.strip(): continue
        m = (json.loads(linha).get('data') or {})
        for ds, rec in (m.get('dias') or {}).items():
            try: d = dt.date.fromisoformat(ds)
            except ValueError: continue
            if (hoje - d).days > 30: continue
            c = cont.setdefault(m.get('est') or '?', {'dias': 0, 'folha': 0, 'horas': 0})
            c['dias'] += 1
            hs = [x for x in (rec.get('h') or []) if x and x.get('w') is not None]
            if hs: c['folha'] += 1
            c['horas'] += len(hs)
    print('== molhagem foliar na base de dados (últimos 30 dias)')
    for st, c in sorted(cont.items()):
        print(f"   {st}: {c['folha']} de {c['dias']} dias com folha, {c['horas']} horas medidas")

    # Que histórico tem cada estação, ano a ano: é isto que decide se uma estação pode ser a base dos
    # modelos (olham 400 dias para trás) e dos cartões que comparam anos.
    ano = {}
    for linha in open(cam, encoding='utf-8'):
        if not linha.strip(): continue
        m = (json.loads(linha).get('data') or {})
        for ds, rec in (m.get('dias') or {}).items():
            k = (m.get('est') or '?', ds[:4])
            c = ano.setdefault(k, {'dias': 0, 'horas': 0, 'era5': 0})
            c['dias'] += 1
            c['horas'] += sum(1 for x in (rec.get('h') or []) if x)
            if rec.get('era5'): c['era5'] += 1
    print('== histórico por ano (dias / horas / dos quais reconstruídos com o ERA5)')
    for (st, a) in sorted(ano):
        c = ano[(st, a)]
        print(f"   {st} {a}: {c['dias']} dias, {c['horas']} horas" + (f", {c['era5']} de ERA5" if c['era5'] else ''))

    # As duas estações medem o mesmo sítio a 300 m uma da outra: nos dias em que as duas mediram a
    # sério, os valores têm de bater certo. Se não baterem, o problema é do sensor, não do modelo.
    por_est = {}
    for linha in open(cam, encoding='utf-8'):
        if not linha.strip(): continue
        m = (json.loads(linha).get('data') or {})
        for ds, rec in (m.get('dias') or {}).items():
            if rec.get('era5') or rec.get('viz') or rec.get('tmed') is None: continue   # só dias medidos
            por_est.setdefault(m.get('est') or '?', {})[ds] = rec
    nomes = sorted(por_est)
    if len(nomes) == 2:
        a1, a2 = nomes
        juntos = sorted(set(por_est[a1]) & set(por_est[a2]))
        if juntos:
            p1 = sum(por_est[a1][d].get('chuva') or 0 for d in juntos)
            p2 = sum(por_est[a2][d].get('chuva') or 0 for d in juntos)
            dt_ = [(por_est[a1][d]['tmed'] - por_est[a2][d]['tmed']) for d in juntos]
            print(f'== as duas estações nos {len(juntos)} dias que ambas mediram ({juntos[0]} a {juntos[-1]})')
            print(f'   chuva: {a1} {p1:.0f} mm · {a2} {p2:.0f} mm' +
                  (f' — {a1}/{a2} = {p1 / p2:.2f}' if p2 else ''))
            print(f'   temperatura média: {a1} menos {a2} = {sum(dt_) / len(dt_):+.2f} °C')
