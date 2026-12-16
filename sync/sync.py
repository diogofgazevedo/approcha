#!/usr/bin/env python3
"""Sincronização Ecowitt + Weather Underground -> base de dados da aplicação «Pomar de pera Rocha».

Uso:  WU_KEY=... [EC_APP=... EC_KEY=...] python3 sync.py DUMP MAX_DIAS [DIR_LOCAL]
  Fonte do histórico: só Weather Underground (1500 pedidos/dia); buracos sem dados preenchidos com ERA5.
  A Ecowitt é usada apenas para o tempo atual (agora.py).
  DUMP       ficheiro de db_list (coleção meteo, as_file) — uma linha JSON por documento {id,data,version}
             (pode não existir: base de dados vazia)
  MAX_DIAS   quantos dias em falta (antigos) descarregar nesta passagem, além dos 2 últimos dias
  DIR_LOCAL  pasta com dias já descarregados (out/EST_AAAA-MM-DD.json), opcional

Resultado (na pasta deste script):
  months/EST_AAAA-MM.json   documentos mensais alterados
  batches.json              lotes para db_write_files (<=50 ficheiros, <=900 KB, com ifVersion)
  status.json               conteúdo para config/sync
"""
import json, os, sys, time, glob, urllib.request, urllib.error, urllib.parse, datetime as dt
from zoneinfo import ZoneInfo

STATIONS = {'ILAMAS7': '2020-02-10', 'ILAMAS22': '2022-12-21'}
B = os.path.dirname(os.path.abspath(__file__))
KEY = os.environ.get('WU_KEY')
EC_APP, EC_KEY = os.environ.get('EC_APP'), os.environ.get('EC_KEY')
EC_MAC = {'ILAMAS7': 'BC:FF:4D:0F:BA:92', 'ILAMAS22': '50:02:91:47:92:4F'}  # MeteoPóvoa, MeteoPóvoa II
EC_DIAS = 360  # a Ecowitt guarda registos de 30 min durante cerca de um ano
LX = ZoneInfo('Europe/Lisbon')
dump, maxd = sys.argv[1], int(sys.argv[2])
local = sys.argv[3] if len(sys.argv) > 3 else None
today = dt.date.today()
f2c = lambda f: None if f is None else round((f - 32) * 5 / 9, 1)

# ---------- estado atual da base de dados ----------
months, versions = {}, {}
if os.path.exists(dump):
    for line in open(dump):
        line = line.strip()
        if not line: continue
        o = json.loads(line); d = o.get('data') or {}
        if isinstance(d.get('dias'), dict):
            months[o['id']] = d; versions[o['id']] = o.get('version')
have = {f"{m['est']}_{k}": v for m in months.values() for k, v in m['dias'].items()}
# dias em que a WU responde mas sem temperatura (ex.: ILAMAS22 só tinha pluviómetro até 2025): não voltar a pedir
vazios = {f"{m['est']}_{k}" for m in months.values() for k in m.get('vazios', [])}
if local:
    for f in glob.glob(os.path.join(local, '*.json')):
        d = json.load(open(f)); k = f"{d['est']}_{d['data']}"
        if k not in have: have[k] = d; d['_novo'] = True

def complete(k, d):
    if 'Ecowitt' in str(d.get('fonte') or '') and not d.get('wu0'): return False  # o histórico vem sempre da WU
    n = sum(1 for x in d.get('h', []) if x)
    return n >= 22 or k.rsplit('_', 1)[1] < str(today - dt.timedelta(days=3)) and n > 0

# ---------- dias a descarregar ----------
need = []
for st in STATIONS:
    for i in range(2):  # hoje e ontem, sempre
        need.append((st, today - dt.timedelta(days=i)))
missing = []
for st, start in STATIONS.items():
    d = today - dt.timedelta(days=2); s0 = dt.date.fromisoformat(start)
    while d >= s0:
        k = f'{st}_{d}'
        if k not in vazios and (k not in have or not complete(k, have[k])): missing.append((d, st))
        d -= dt.timedelta(days=1)
missing.sort(reverse=True)  # mais recentes primeiro
ec_ok = lambda d: False  # histórico só da Weather Underground (a Ecowitt é usada apenas no tempo atual, agora.py)
ec_miss = [(d, st) for d, st in missing if ec_ok(d)]
wu_miss = [(d, st) for d, st in missing if not ec_ok(d)]
need += [(st, d) for d, st in ec_miss + wu_miss[:maxd]]

def get(url):
    err = None
    for i in range(4):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                return json.loads(r.read() or b'{"observations":[]}')
        except urllib.error.HTTPError as e:
            if e.code in (401, 429): raise SystemExit('LIMITE')
            if e.code == 204: return {'observations': []}
            err = e
        except Exception as e:
            err = e
        time.sleep(3 * (i + 1))
    raise err

def num(v):
    try: return float(v)
    except (TypeError, ValueError): return None

def ec_day(st, d):
    q = dict(application_key=EC_APP, api_key=EC_KEY, mac=EC_MAC[st], start_date=f'{d} 00:00:00', end_date=f'{d} 23:59:59',
             cycle_type='auto', call_back='outdoor,rainfall,wind,solar_and_uvi', temp_unitid=1, pressure_unitid=3,
             wind_speed_unitid=7, rainfall_unitid=12, solar_irradiance_unitid=16)
    for i in range(3):
        try:
            with urllib.request.urlopen('https://api.ecowitt.net/api/v3/device/history?' + urllib.parse.urlencode(q), timeout=60) as r:
                o = json.loads(r.read()); break
        except Exception as e:
            if i == 2: raise
            time.sleep(3 * (i + 1))
    if o.get('code') != 0: raise RuntimeError(f"Ecowitt {o.get('code')}: {o.get('msg')}")
    D = o.get('data') or {}
    if not isinstance(D, dict) or not D.get('outdoor'): return None
    L = lambda g, k: {int(t): num(v) for t, v in (((D.get(g) or {}).get(k) or {}).get('list') or {}).items()}
    T, HR, R, V, SR = L('outdoor', 'temperature'), L('outdoor', 'humidity'), L('rainfall', 'daily'), L('wind', 'wind_speed'), L('solar_and_uvi', 'solar')
    G = L('wind', 'wind_gust')
    hrs = {}
    for t, v in T.items():
        lt = dt.datetime.fromtimestamp(t, LX)
        if lt.date() != d or v is None: continue
        hrs.setdefault(lt.hour, []).append(t)
    h = [None] * 24; prev = 0.0
    for hh in range(24):
        ts = sorted(hrs.get(hh, []))
        if not ts: continue
        m = lambda S: (lambda a: round(sum(a) / len(a), 1) if a else None)([S[t] for t in ts if S.get(t) is not None])
        rr = [R[t] for t in ts if R.get(t) is not None]
        end = rr[-1] if rr else prev
        p = end - prev if end >= prev else end; prev = end
        x = {'h': hh, 't': m(T), 'hr': (lambda v: None if v is None else round(v))(m(HR)), 'p': round(max(0.0, p), 2)}
        if m(V) is not None: x['v'] = m(V)
        gst = [G[t] for t in ts if G.get(t) is not None]
        if gst: x['g'] = max(gst)
        rad = [SR[t] for t in ts if SR.get(t) is not None]
        if rad: x['rad'] = max(rad)
        h[hh] = x
    return resume(h, 'Ecowitt')

FOLHA_DIAS = 12   # dias recentes em que se procura a molhagem foliar na Ecowitt
FOLHA_MIN = 15    # % a partir da qual o sensor WN35 conta a folha como molhada

def ec_leaf(st, d):
    """Molhagem foliar (sensor Ecowitt WN35/WH35, canal 1) de um dia: {hora: % mais alta}.
    Devolve {} se a estação não tiver o sensor, e aí o chamador deixa de pedir."""
    q = dict(application_key=EC_APP, api_key=EC_KEY, mac=EC_MAC[st], start_date=f'{d} 00:00:00',
             end_date=f'{d} 23:59:59', cycle_type='auto', call_back='leaf_ch1')
    for i in range(3):
        try:
            with urllib.request.urlopen('https://api.ecowitt.net/api/v3/device/history?' + urllib.parse.urlencode(q), timeout=60) as r:
                o = json.loads(r.read()); break
        except Exception:
            if i == 2: raise
            time.sleep(3 * (i + 1))
    if o.get('code') != 0: raise RuntimeError(f"Ecowitt {o.get('code')}: {o.get('msg')}")
    g = ((o.get('data') or {}).get('leaf_ch1') or {})
    lst = ((g.get('leaf_wetness') or next(iter(g.values()), {}) or {}).get('list') or {})
    por_hora = {}
    for t, v in lst.items():
        v = num(v)
        if v is None: continue
        lt = dt.datetime.fromtimestamp(int(t), LX)
        if lt.date() != d: continue
        por_hora.setdefault(lt.hour, []).append(v)
    return {h: round(max(v), 1) for h, v in por_hora.items()}

def folha_fill(st):
    """Junta a molhagem foliar às leituras horárias já descarregadas (que vêm da WU, sem este dado)."""
    if not (EC_APP and EC_KEY): return 0
    n = 0
    for i in range(1, FOLHA_DIAS + 1):
        d = today - dt.timedelta(days=i)
        rec = (months.get(f'{st}_{str(d)[:7]}', {}).get('dias') or {}).get(str(d)) or have.get(f'{st}_{d}')
        if not rec or not rec.get('h'): continue
        if any(x and x.get('w') is not None for x in rec['h']): continue   # já tem
        try:
            W = ec_leaf(st, d)
        except Exception as e:
            errors.append(f'{st} {d} folha: {e}'); break
        if not W: break   # sem sensor de molhagem foliar: não insistir nos outros dias
        r = dict(rec)
        r['h'] = [dict(x, w=W[x['h']]) if x and W.get(x['h']) is not None else x for x in r['h']]
        hs = [x for x in r['h'] if x]
        r['molh'] = sum(1 for x in hs if (x['w'] >= FOLHA_MIN if x.get('w') is not None
                                          else (x['p'] >= 0.2 or (x.get('hr') or 0) >= 90)))
        r['folha'] = 1
        put(st, d, r); n += 1
        time.sleep(1.0)
    return n

def resume(h, fonte):
    hs = [x for x in h if x]
    if not hs: return None
    ts = [x['t'] for x in hs]; hrs = [x['hr'] for x in hs if x.get('hr') is not None]
    return {'h': h, 'tmin': min(ts), 'tmax': max(ts), 'tmed': round(sum(ts) / len(ts), 2),
            'hr': round(sum(hrs) / len(hrs), 1) if hrs else None,
            'chuva': round(sum(x['p'] for x in hs), 2),
            'molh': sum(1 for x in hs if x['p'] >= 0.2 or (x.get('hr') or 0) >= 90), 'fonte': fonte}

def day(st, d):
    if not KEY: raise RuntimeError('sem chave WU')
    url = f"https://api.weather.com/v2/pws/history/hourly?stationId={st}&format=json&units=e&date={d:%Y%m%d}&apiKey={KEY}"
    obs = get(url).get('observations', [])
    h = [None] * 24; prev = 0.0
    for o in sorted(obs, key=lambda x: x['obsTimeLocal']):
        hh = int(o['obsTimeLocal'][11:13]); im = o.get('imperial') or {}
        tot = im.get('precipTotal') or 0.0
        p = max(0.0, tot - prev) if tot >= prev else tot; prev = tot
        t = f2c(im.get('tempAvg'))
        if t is None: continue
        x = {'h': hh, 't': t, 'hr': o.get('humidityAvg'), 'p': round(p * 25.4, 2)}
        if im.get('windspeedAvg') is not None: x['v'] = round(im['windspeedAvg'] * 1.609, 1)
        if im.get('windgustHigh') is not None: x['g'] = round(im['windgustHigh'] * 1.609, 1)
        if o.get('solarRadiationHigh') is not None: x['rad'] = o['solarRadiationHigh']
        h[hh] = x
    return resume(h, 'Weather Underground')

changed, got, stop, errors = set(), 0, None, []
def put(st, d, rec):
    mid = f'{st}_{str(d)[:7]}'
    m = months.setdefault(mid, {'id': mid, 'est': st, 'mes': str(d)[:7], 'fonte': 'Weather Underground', 'dias': {}})
    for k in ('id', 'est', 'data', '_novo', '_upd'): rec.pop(k, None)
    m['dias'][str(d)] = rec; changed.add(mid)

for k, d in have.items():  # dias descarregados localmente e ainda não enviados
    if d.get('_novo'):
        st, ds = k.rsplit('_', 1); put(st, ds, dict(d))
ecn = 0
for st, d in need:
    rec = None
    if ec_ok(d):
        try:
            rec = ec_day(st, d); ecn += 1; time.sleep(1.0)
        except Exception as e:
            errors.append(f'{st} {d} Ecowitt: {e}')
        if rec or (today - d).days > 1:  # dias antigos sem dados na Ecowitt: não gastar pedidos WU
            if rec: put(st, d, rec)
            continue
    if stop: continue
    try:
        rec = day(st, d)
    except SystemExit:
        stop = 'limite diário de pedidos WU atingido'; continue
    except Exception as e:
        errors.append(f'{st} {d}: {e}'); continue
    got += 1
    if rec: put(st, d, rec)
    elif 'Ecowitt' in str((have.get(f'{st}_{d}') or {}).get('fonte') or ''):  # a WU não tem este dia: manter e não voltar a pedir
        old = dict(have[f'{st}_{d}']); old['wu0'] = 1; put(st, d, old)
    elif (today - d).days > 3 and f'{st}_{d}' not in have:  # resposta sem temperatura: marcar para não repetir
        mid = f'{st}_{str(d)[:7]}'
        m = months.setdefault(mid, {'id': mid, 'est': st, 'mes': str(d)[:7], 'fonte': 'Weather Underground', 'dias': {}})
        m['vazios'] = sorted(set(m.get('vazios', [])) | {str(d)}); changed.add(mid)
    time.sleep(2.1)

# ---------- preencher buracos com ERA5 (Open-Meteo, estimado e corrigido pela estação) ----------
EC_POS = {'ILAMAS7': (39.22978, -9.054172), 'ILAMAS22': (39.232568, -9.050087)}
era5_info = {}
def era5_fill(st):
    dias = {k: v for m in months.values() if m.get('est') == st for k, v in m['dias'].items()}
    if not dias: return
    first, last = dt.date.fromisoformat(min(dias)), today - dt.timedelta(days=6)  # ERA5 chega com ~5 dias de atraso
    gaps = []; d = first
    while d <= last:
        v = dias.get(str(d))
        if v is None or (not v.get('era5') and sum(1 for x in v.get('h', []) if x) < 23): gaps.append(d)
        d += dt.timedelta(days=1)
    if not gaps: return
    a, b = max(first, min(gaps) - dt.timedelta(days=30)), min(last, max(gaps) + dt.timedelta(days=30))
    lat, lon = EC_POS[st]
    q = dict(latitude=lat, longitude=lon, start_date=str(a), end_date=str(b), timezone='Europe/Lisbon', models='era5_seamless',
             hourly='temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,shortwave_radiation')
    with urllib.request.urlopen('https://archive-api.open-meteo.com/v1/archive?' + urllib.parse.urlencode(q), timeout=120) as r:
        H = json.loads(r.read())['hourly']
    E = {}
    for i, t in enumerate(H['time']):
        if H['temperature_2m'][i] is None: continue
        E[(t[:10], int(t[11:13]))] = {'t': H['temperature_2m'][i], 'hr': H['relative_humidity_2m'][i], 'p': H['precipitation'][i] or 0.0,
                                     'v': H['wind_speed_10m'][i], 'rad': H['shortwave_radiation'][i]}
    # correção de enviesamento: diferença média estação − ERA5 nos 30 dias à volta de cada buraco
    S = {}  # por dia: [n_t, soma dt, n_hr, soma dhr, soma v estação, soma v ERA5]
    for k, v in dias.items():
        if v.get('era5'): continue
        for x in v.get('h', []):
            e = x and E.get((k, x['h']))
            if not e or x.get('t') is None: continue
            a_ = S.setdefault(dt.date.fromisoformat(k), [0, 0.0, 0, 0.0, 0.0, 0.0])
            a_[0] += 1; a_[1] += x['t'] - e['t']
            if x.get('hr') is not None and e['hr'] is not None: a_[2] += 1; a_[3] += x['hr'] - e['hr']
            if x.get('v') is not None and e['v']: a_[4] += x['v']; a_[5] += e['v']
    tot = [sum(a_[i] for a_ in S.values()) for i in range(6)]
    def offs(d):
        w = [0] * 6
        for j in range(-30, 31):
            a_ = S.get(d + dt.timedelta(days=j))
            if a_: w = [u + z for u, z in zip(w, a_)]
        if w[0] < 240: w = tot
        if not w[0]: return 0.0, 0.0, 1.0
        return w[1] / w[0], (w[3] / w[2] if w[2] else 0.0), (w[4] / w[5] if w[5] else 1.0)
    nd = nh = 0
    for d in gaps:
        k = str(d); v = dias.get(k); h = list(v['h']) if v else [None] * 24
        if len(h) < 24: h += [None] * (24 - len(h))
        ot, oh, fv = offs(d); add = 0
        for hh in range(24):
            if h[hh] or (k, hh) not in E: continue
            e = E[(k, hh)]
            x = {'h': hh, 't': round(e['t'] + ot, 1), 'hr': None if e['hr'] is None else max(1, min(100, round(e['hr'] + oh))),
                 'p': round(e['p'], 2), 'e': 1}
            if e['v'] is not None: x['v'] = round(e['v'] * fv, 1)
            if e['rad'] is not None: x['rad'] = round(e['rad'])
            h[hh] = x; add += 1
        if not add: continue
        rec = resume(h, ('ERA5 (estimado)' if not v else (v.get('fonte') or 'Weather Underground') + ' + ERA5'))
        rec['era5'] = add; put(st, k, rec); nd += 1; nh += add
    era5_info[st] = f'{nd} dias / {nh} horas preenchidos com ERA5'

if not os.environ.get('SEM_ERA5'):
    for st in STATIONS:
        try: era5_fill(st)
        except Exception as e: era5_info[st] = f'ERA5 indisponível ({str(e)[:60]})'

# ---------- molhagem foliar (só funciona depois de instalar o sensor WN35 na estação) ----------
folha_n = 0
for st in STATIONS:
    try: folha_n += folha_fill(st)
    except Exception as e: errors.append(f'{st} folha: {str(e)[:80]}')

# ---------- escrever documentos mensais e lotes ----------
mo = os.path.join(B, 'months'); os.makedirs(mo, exist_ok=True)
for f in glob.glob(os.path.join(mo, '*.json')): os.remove(f)
files = []
for mid in sorted(changed):
    m = months[mid]; m['dias'] = dict(sorted(m['dias'].items())); m['data'] = max(m['dias']) if m['dias'] else max(m.get('vazios') or [m['mes'] + '-01'])
    m['_upd'] = int(time.time() * 1000)
    s = json.dumps(m, separators=(',', ':')); p = os.path.join(mo, mid + '.json'); open(p, 'w').write(s)
    files.append((mid, p, len(s)))
batches, cur, size = [], [], 0
for mid, p, n in files:
    if cur and (len(cur) >= 50 or size + n > 900_000): batches.append(cur); cur, size = [], 0
    e = {'op': 'set', 'path': 'meteo/' + mid, 'file_path': p}
    if versions.get(mid): e['ifVersion'] = versions[mid]
    cur.append(e); size += n
if cur: batches.append(cur)
json.dump(batches, open(os.path.join(B, 'batches.json'), 'w'), indent=0)

total = {st: sum(1 for k in have if k.startswith(st + '_')) + sum(1 for s, d in need if s == st) for st in STATIONS}
rest = max(0, len(wu_miss) - maxd)
now = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
src = 'Weather Underground'
status = {st: {'last': now, 'fonte': src, 'pedidos': got, 'pedidosEcowitt': ecn,
               'emFalta': sum(1 for d, s in wu_miss[maxd:] if s == st),
               **({'era5': era5_info[st]} if st in era5_info else {}),
               **({'erro': stop or '; '.join(errors[:3])} if stop or errors else {})} for st in STATIONS}
json.dump(status, open(os.path.join(B, 'status.json'), 'w'))
print(f'era5={era5_info} folha={folha_n} ecowitt={ecn} pedidos={got} meses_alterados={len(changed)} lotes={len(batches)} dias_antigos_em_falta={rest}' + (f' AVISO={stop}' if stop else '') + (f' erros={len(errors)}' if errors else ''))
