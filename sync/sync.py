#!/usr/bin/env python3
"""Sincronização Ecowitt + Weather Underground -> base de dados da aplicação «Pomar de pera Rocha».

Uso:  WU_KEY=... [EC_APP=... EC_KEY=...] python3 sync.py DUMP MAX_DIAS [DIR_LOCAL]
  Fonte do histórico: hoje e os últimos EC_JAN dias vêm da Ecowitt (leituras de 30 min, instantâneas, da
  própria estação); os dias mais antigos vêm do Weather Underground (1500 pedidos/dia) e, quando um dia
  sai da janela da Ecowitt, é pedido à WU e retificado por ela. Horas em falta num dia que
  existe: ERA5 (era5_fill). Dias que não existem de todo, de ERA5_DESDE para cá: reconstruídos com o
  ERA5 (era5_hist) — é assim que o histórico de 2016 em diante entra na app sem esperar pela WU.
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
from folha import canais, juntar, por_hora, preferencias, selecao

STATIONS = {'ILAMAS7': '2020-02-10', 'ILAMAS22': '2022-12-21'}
B = os.path.dirname(os.path.abspath(__file__))
KEY = os.environ.get('WU_KEY')
EC_APP, EC_KEY = os.environ.get('EC_APP'), os.environ.get('EC_KEY')
EC_MAC = {'ILAMAS7': 'BC:FF:4D:0F:BA:92', 'ILAMAS22': '50:02:91:47:92:4F'}  # MeteoPóvoa, MeteoPóvoa II
EC_DIAS = 360  # a Ecowitt guarda registos de 30 min durante cerca de um ano
EC_JAN = 7     # hoje e os últimos 7 dias são da Ecowitt; a partir daí manda a WU
# Histórico reconstruído com o ERA5 (Open-Meteo): os anos anteriores à estação e os dias que a WU
# ainda não deu. Aferido contra a estação em 14 738 horas de 2025-2026 (sync/era5_vies.py):
# a temperatura do ERA5 não tem desvio digno de nota (+0,07 °C, tmin +0,08, horas <7,2 °C -0,03 por dia)
# e corrigi-la até piora os indicadores do dia, por isso fica como vem; a humidade da estação está
# 6,2 % acima do ERA5 (com +6 o acerto das horas >= 90 % sobe de 0,81 para 0,87) e a estação mede
# 18 % mais chuva. Vento e radiação ficam de fora enquanto o desvio não for medido: com o vento por
# aferir, o fogo bacteriano daria feridas que não houve.
# Reconstrói-se nas duas estações, a base dos modelos primeiro. O ERA5 é uma grelha e as duas caem na
# mesma célula, por isso os números repetem-se — mas cada estação fica com a sua série completa e, se a
# base se calar (a MeteoPóvoa esteve dois dias morta), a outra serve de plano B sem buracos de 2016 a 2022.
ERA5_ESTS = [x.strip() for x in os.environ.get('ERA5_ESTS', 'ILAMAS22,ILAMAS7').split(',') if x.strip()]
ERA5_DESDE = os.environ.get('ERA5_DESDE', '2016-01-01')
ERA5_MESES = int(os.environ.get('ERA5_MESES', '12'))   # meses por passagem (um pedido ao Open-Meteo)
# Calibração **por estação** (sync/era5_vies.py): humidade a somar e fator da chuva.
# Medido a 21-12-2026 em 57 962 horas de 2020-2026 na ILAMAS7 e 22 036 de 2023-2026 na ILAMAS22.
#   chuva: a ILAMAS7 mede 1,57× o ERA5 e a ILAMAS22 1,75×. O 1,18 que aqui esteve saiu de uma janela de
#   dois anos (era só o que a base tinha) e não se aguentou com o histórico todo — o ERA5 falha a chuva de
#   maneira muito diferente de ano para ano, por isso estes fatores querem anos, não meses. Que a diferença
#   entre as duas é mesmo das estações confirma-se por outro caminho: nos 855 dias que ambas mediram, a
#   ILAMAS22 deu 2 176 mm contra 1 938 mm da ILAMAS7 (1,12×), que é o mesmo que 1,75/1,57.
#   humidade: +6,1 % na ILAMAS7 (ERA5_HR = 6, que sobe o acerto das horas >= 90 % de 0,76 para 0,83) e só
#   +3,7 % na ILAMAS22 (ERA5_HR = 3: o acerto é igual com 0 e com 3, mas com 0 o ERA5 fica 21 % abaixo das
#   horas molhadas da estação e com 3 fica 12 % acima — antes errar por excesso do que falhar infeções).
#   temperatura: não se corrige em nenhuma (-0,42 e -0,32 °C), como antes. Mas agora que há 58 mil horas
#   convém repetir a validação cruzada que mostrou que corrigir piorava: tmin está a +0,96 na ILAMAS7.
ERA5_CAL = {'ILAMAS22': (3, 1.75), 'ILAMAS7': (6, 1.57)}
cal = lambda st: ERA5_CAL.get(st, (0, 1.0))
# Afinar a calibração não chegaria: o era5_hist só escreve dias que não existem, por isso os anos já
# reconstruídos ficariam com as constantes velhas (a chuva de 2016-2019 foi escrita com 1,18 e está 25 %
# abaixo). **Subir o ERA5_VER manda refazê-los**, aos mesmos ERA5_MESES por passagem e dos mais antigos
# para os mais novos: cada dia reconstruído guarda o `era5v` com que foi escrito e, enquanto não for o
# desta versão, volta a entrar na fila. Resolve-se sozinho nas horas seguintes, sem ninguém carregar em
# nada, e é idempotente — a fila esvazia-se quando o último dia tiver o `era5v` certo.
ERA5_VER = 2   # 1: ERA5_HR/ERA5_P iguais nas duas estações (6 / 1,18). 2: por estação, aferido 21-12-2026.
LX = ZoneInfo('Europe/Lisbon')
dump, maxd = sys.argv[1], int(sys.argv[2])
local = sys.argv[3] if len(sys.argv) > 3 else None
today = dt.datetime.now(LX).date()
f2c = lambda f: None if f is None else round((f - 32) * 5 / 9, 1)

# ---------- estado atual da base de dados ----------
months, versions = {}, {}
if os.path.exists(dump):
    with open(dump) as ficheiro:
        for line in ficheiro:
            line = line.strip()
            if not line: continue
            o = json.loads(line); d = o.get('data') or {}
            if isinstance(d.get('dias'), dict):
                months[o['id']] = d; versions[o['id']] = o.get('version')
have = {f"{m['est']}_{k}": v for m in months.values() for k, v in m['dias'].items()}
# dias em que a WU responde mas sem temperatura (ex.: ILAMAS22 só tinha pluviómetro até 2025): não voltar a pedir
vazios = {f"{m['est']}_{k}" for m in months.values() for k in m.get('vazios', [])}
# dias que a Ecowitt não tem (estação desligada, antes de a instalar): não voltar a pedir-lhos
ec_vazios = {f"{m['est']}_{k}" for m in months.values() for k in m.get('ecvazios', [])}
if local:
    for f in glob.glob(os.path.join(local, '*.json')):
        d = json.load(open(f)); k = f"{d['est']}_{d['data']}"
        if k not in have: have[k] = d; d['_novo'] = True

LIM_EC = str(today - dt.timedelta(days=EC_JAN))   # dias a partir daqui (inclusive) são da Ecowitt

def so_era5(d):
    return bool(d) and bool(d.get('era5')) and str(d.get('fonte') or '').startswith('ERA5')

# Hora medida pela própria estação: nem da vizinha ('viz') nem estimada pelo ERA5 ('e'). Só estas contam para
# dar um dia por completo — uma hora emprestada nunca pode impedir que se vá buscar a verdadeira.
propria = lambda x: bool(x) and not x.get('viz') and not x.get('e')
proprias = lambda d: sum(1 for x in (d or {}).get('h') or [] if propria(x))

def complete(k, d):
    st, ds = k.rsplit('_', 1)
    n = proprias(d)
    # dia reconstruído com o ERA5: dentro do período da estação a WU ainda o pode dar, e manda ela
    if so_era5(d) and ds >= STATIONS.get(st, '9999'): return False
    if 'Ecowitt' in str(d.get('fonte') or ''):
        # dentro da janela a Ecowitt é a fonte; depois pede-se o dia à WU, que o retifica
        if ds >= LIM_EC: return n >= 22
        return bool(d.get('wu0')) and n > 0
    # dia da WU ainda dentro da janela: trocar pela Ecowitt, que é quem manda nestes dias
    if ds >= LIM_EC and EC_APP and EC_KEY and k not in ec_vazios: return False
    return n >= 22 or ds < str(today - dt.timedelta(days=3)) and n > 0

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
# hoje e os últimos EC_JAN dias são da Ecowitt: são leituras instantâneas da estação, e é com elas
# que se olha para o pomar nesta semana. Os dias mais antigos são da WU, que também os retifica.
ec_ok = lambda d, st=None: bool(EC_APP and EC_KEY) and (today - d).days <= EC_JAN and f'{st}_{d}' not in ec_vazios
ec_miss = [(d, st) for d, st in missing if ec_ok(d, st)]
wu_miss = [(d, st) for d, st in missing if not ec_ok(d, st)]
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

FOLHA_DIAS = 12   # dias recentes em que se procura a molhagem foliar que falte na Ecowitt
# O canal do sensor de folha: a preferência do utilizador (estacoes.canalFolha) manda; senão, se a estação
# só publicar um canal, é esse. O agora.py já descobriu os canais e passa-os no FOLHA_CANAIS, para não se
# gastar outro pedido; só se recorre ao device/callbacks quando isso falhou.
fixos = preferencias(os.path.dirname(os.path.abspath(dump)))
try: descobertos = json.loads(os.environ.get('FOLHA_CANAIS') or '{}')
except ValueError: descobertos = {}
if not isinstance(descobertos, dict): descobertos = {}
consultados = set()


def ec_pedido(st, rota, **params):
    q = dict(application_key=EC_APP, api_key=EC_KEY, mac=EC_MAC[st], **params)
    url = 'https://api.ecowitt.net/api/v3/device/' + rota + '?' + urllib.parse.urlencode(q)
    for i in range(3):
        try:
            with urllib.request.urlopen(url, timeout=40) as r:
                o = json.load(r)
            break
        except (OSError, ValueError) as e:
            if i == 2: raise RuntimeError(f'sem resposta da Ecowitt ({str(e)[:40]})') from None
            time.sleep(3 * (i + 1))
    if o.get('code') != 0: raise RuntimeError(f"Ecowitt {o.get('code')}: {o.get('msg')}")
    return o.get('data') if isinstance(o.get('data'), dict) else {}


def descobrir(st):
    # O agora.py já perguntou nesta passagem: a lista que ele deu vale, mesmo vazia (estação sem sonda).
    if st in descobertos: return selecao(descobertos[st] or [], fixos.get(st))
    ids = None
    if EC_APP and EC_KEY and not fixos.get(st):
        try: ids = canais(ec_pedido(st, 'callbacks'))
        except RuntimeError: return dict(selecao([]), erro='não foi possível consultar os canais')
    return selecao(ids or [], fixos.get(st))


def ec_historico(st, d, grupos):
    return ec_pedido(st, 'history', start_date=f'{d} 00:00:00', end_date=f'{d} 23:59:59',
                     cycle_type='auto', call_back=grupos, temp_unitid=1, pressure_unitid=3,
                     wind_speed_unitid=7, rainfall_unitid=12, solar_irradiance_unitid=16)


def regresso(h, hh, conta, prev):
    """Primeira hora depois de uma falha: o contador do dia volta com a chuva que caiu entretanto (ou que a consola
    juntou), e não se sabe a que horas. Não se atribui a esta hora: fica em `pac`, só para auditoria. Devolve esse valor."""
    return round(max(0.0, conta - prev), 2) if hh and not h[hh - 1] else 0


def ec_day(st, d):
    grupos = 'outdoor,rainfall,wind,solar_and_uvi'
    n = sensores[st]['canal']
    try:
        D = ec_historico(st, d, grupos + (f',leaf_ch{n}' if n else ''))
    except RuntimeError:
        if not n: raise
        # Um canal indisponível não pode levar com ele o resto do dia da estação.
        D = ec_historico(st, d, grupos)
        sensores[st]['erro'] = 'falha ao consultar o sensor'
    W = por_hora(D, n, d)
    if n: consultados.add((st, d))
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
        pac = regresso(h, hh, rr[0], prev) if rr else 0
        if pac: prev = rr[0]
        end = rr[-1] if rr else prev
        p = end - prev if end >= prev else end; prev = end
        x = {'h': hh, 't': m(T), 'hr': (lambda v: None if v is None else round(v))(m(HR)), 'p': round(max(0.0, p), 2), **({'pac': pac} if pac else {})}
        if m(V) is not None: x['v'] = m(V)
        gst = [G[t] for t in ts if G.get(t) is not None]
        if gst: x['g'] = max(gst)
        rad = [SR[t] for t in ts if SR.get(t) is not None]
        if rad: x['rad'] = max(rad)
        h[hh] = x
    return resume(h, 'Ecowitt', atual(st, d), W, n)


def folha_fill(st):
    """Vai buscar a molhagem foliar que falte aos dias já descarregados — os que vieram da WU, que não
    tem este dado, e os que ficaram só com parte das horas. Hoje e os últimos dias vêm já no pedido
    normal do ec_day, por isso aqui só se pedem os dias que ninguém consultou."""
    n = sensores[st]['canal']
    if not (EC_APP and EC_KEY and n): return 0
    vazios_seguidos = 0
    for i in range(FOLHA_DIAS + 1):
        d = today - dt.timedelta(days=i)
        rec = atual(st, d)
        if (st, d) in consultados or not rec: continue
        if not any(propria(x) and x.get('w') is None for x in rec.get('h', [])): continue   # já está completo
        try:
            W = por_hora(ec_historico(st, d, f'leaf_ch{n}'), n, d)
        except RuntimeError as e:
            errors.append(f'{st} {d} folha: {str(e)[:60]}')
            sensores[st]['erro'] = 'histórico de humectação incompleto'
            break
        time.sleep(1.0)
        if not W:
            # Dois dias seguidos sem nada: o sensor ainda lá não estava, não vale insistir mais atrás.
            vazios_seguidos += 1
            if vazios_seguidos >= 2: break
            continue
        vazios_seguidos = 0
        r = juntar(rec, W, n)
        if r != rec: put(st, d, r)
    return 0

def resume(h, fonte, anterior=None, valores=None, canal=None):
    # O juntar() é o único sítio onde a molhagem foliar se mistura com o resto: assim qualquer fonte que
    # reescreva o dia (Ecowitt, WU, retificação ou ERA5) conserva as leituras do sensor que lá estavam.
    info = juntar({'h': h}, valores, canal, anterior)
    # uma hora reposta pelo juntar() vem de um resume anterior e tem temperatura, mas mais vale conferir
    hs = [x for x in info['h'] if x and x.get('t') is not None]
    if not hs: return None
    ts = [x['t'] for x in hs]; hrs = [x['hr'] for x in hs if x.get('hr') is not None]
    # o info traz já as horas fundidas, o molh contado pela regra do folha.py (a mesma do wet() da app)
    # e a marca folha quando alguma hora tem leitura de sensor
    return {**info, 'tmin': min(ts), 'tmax': max(ts), 'tmed': round(sum(ts) / len(ts), 2),
            'hr': round(sum(hrs) / len(hrs), 1) if hrs else None,
            'chuva': round(sum(x['p'] for x in hs), 2), 'fonte': fonte}

def retificar(velho, novo):
    """A WU chegou a um dia que estava com dados da Ecowitt. Fica a série da WU, que é a de referência
    para o histórico, mas as horas que a WU não tem aproveitam-se da Ecowitt e a molhagem foliar
    também, que só a Ecowitt dá."""
    h = list(novo['h']); add = 0
    vh = velho.get('h') or []
    for i in range(24):
        x = vh[i] if i < len(vh) else None
        if propria(x) and not h[i]: h[i] = x; add += 1
    # a molhagem foliar que só a Ecowitt dá vai pelo `anterior` do resume, que a devolve hora a hora
    r = resume(h, 'Weather Underground' + (' + Ecowitt' if add else ''), velho)
    # o que não bate certo entre as duas fontes fica apontado: por norma os valores têm de ser iguais
    if velho.get('tmed') is not None and r.get('tmed') is not None:
        dtm = abs(velho['tmed'] - r['tmed']); dch = abs((velho.get('chuva') or 0) - (r.get('chuva') or 0))
        if dtm >= 1.0 or dch >= 2.0:
            difs.append(f"{novo.get('_dia', '')} tmed {velho['tmed']:.1f}/{r['tmed']:.1f} °C, chuva {velho.get('chuva') or 0:.1f}/{r.get('chuva') or 0:.1f} mm".strip())
    return r

def day(st, d):
    if not KEY: raise RuntimeError('sem chave WU')
    url = f"https://api.weather.com/v2/pws/history/hourly?stationId={st}&format=json&units=e&date={d:%Y%m%d}&apiKey={KEY}"
    obs = get(url).get('observations', [])
    h = [None] * 24; prev = 0.0; ult = -1
    for o in sorted(obs, key=lambda x: x['obsTimeLocal']):
        hh = int(o['obsTimeLocal'][11:13]); im = o.get('imperial') or {}
        tot = im.get('precipTotal') or 0.0
        falha = hh > ult + 1; ult = hh   # horas sem resposta nenhuma (uma hora só sem temperatura não é falha do contador)
        pac = round(max(0.0, tot - prev) * 25.4, 2) if falha else 0
        p = 0.0 if pac else max(0.0, tot - prev) if tot >= prev else tot; prev = tot
        t = f2c(im.get('tempAvg'))
        if t is None: continue
        x = {'h': hh, 't': t, 'hr': o.get('humidityAvg'), 'p': round(p * 25.4, 2), **({'pac': pac} if pac else {})}
        if im.get('windspeedAvg') is not None: x['v'] = round(im['windspeedAvg'] * 1.609, 1)
        if im.get('windgustHigh') is not None: x['g'] = round(im['windgustHigh'] * 1.609, 1)
        if o.get('solarRadiationHigh') is not None: x['rad'] = o['solarRadiationHigh']
        h[hh] = x
    antigo = atual(st, d)
    # Quando a fonte anterior era a Ecowitt, retificar() junta as duas séries.
    if antigo and 'Ecowitt' in str(antigo.get('fonte') or ''):
        antigo = None
    return resume(h, 'Weather Underground', antigo) if any(h) else None

# ---------- horas em falta: estação vizinha e, na falta dela, ERA5 ----------
# Prioridade, sempre: a própria estação > a vizinha > o ERA5. Cada hora emprestada diz de onde veio (`viz`), sem a
# humectação foliar, que é de um sensor de outro sítio. Decisão do produtor de 22-12-2026: vale para as interrupções
# daí em diante (e para a de 19 a 22-12); o histórico anterior não se mexe.
VIZINHA = {'ILAMAS7': 'ILAMAS22', 'ILAMAS22': 'ILAMAS7'}
NOME = {'ILAMAS7': 'MeteoPóvoa', 'ILAMAS22': 'MeteoPóvoa II'}
VIZ_DESDE = '2026-12-19'

def compor(h, v, base=None):
    """O registo do dia a partir das horas, com a contagem e a origem de cada parte. v: o registo anterior."""
    v = v or {}
    nv, ne = sum(1 for x in h if x and x.get('viz')), sum(1 for x in h if x and x.get('e'))
    base = str(base or v.get('fonte') or 'Weather Underground').split(' + ERA5')[0]
    for n in NOME.values(): base = base.replace(f' + {n} (estação vizinha)', '')
    if not any(propria(x) for x in h): base = None
    viz = next((NOME[x['viz']] + ' (estação vizinha)' for x in h if x and x.get('viz')), None)
    fonte = ' + '.join(x for x in (base, viz, 'ERA5' if ne else None) if x)
    r = resume(h, 'ERA5 (estimado)' if fonte == 'ERA5' else fonte, v)
    if not r: return r
    if nv: r['viz'] = nv
    if ne: r['era5'] = ne
    if v.get('wu0'): r['wu0'] = 1
    return r

def guardar_preenchidas(rec, velho):
    """Um dia pedido de novo traz só as horas da estação: as que já estavam preenchidas mantêm-se onde ela não mediu."""
    vh = (velho or {}).get('h') or []; h = list(rec['h'])
    falta = [i for i, x in enumerate(vh) if x and not propria(x) and i < len(h) and not h[i]]
    if not falta: return rec
    for i in falta: h[i] = vh[i]
    return compor(h, {**rec, 'wu0': (velho or {}).get('wu0')})

def vizinha_fill(st):
    nb = VIZINHA.get(st); d = dt.date.fromisoformat(VIZ_DESDE); n = 0
    while nb and d <= today:
        v, u = atual(st, d), atual(nb, d)
        if u:
            h = list((v or {}).get('h') or []); h += [None] * (24 - len(h)); antes = list(h)
            for y in u.get('h') or []:
                if not propria(y) or y.get('t') is None: continue
                hh = y['h']; x = h[hh]
                if d == today and hh >= dt.datetime.now(LX).hour: continue   # a hora em curso ainda pode chegar
                if propria(x):   # medida pela própria; só a chuva da hora do regresso vem da vizinha
                    if x.get('pac') and not y.get('pac'): h[hh] = {**x, 'p': y.get('p') or 0, 'pviz': nb}
                else: h[hh] = {**{k: y[k] for k in ('h', 't', 'hr', 'p', 'v', 'g', 'rad') if y.get(k) is not None}, 'viz': nb}
            n += sum(1 for x in h if x and x.get('viz'))
            if h != antes:
                k = f'{st}_{d}'; orig = have.get(k); put(st, d, compor(h, v))
                # como estava antes de se lhe mexer pela primeira vez (null: o dia não existia)
                months[k[:-3]].setdefault('auditoria', {}).setdefault(str(d), {'quando': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'antes': orig})
        d += dt.timedelta(days=1)
    return n

changed, got, stop, errors, difs = set(), 0, None, [], []

def atual(st, d):
    """o que a base de dados (ou esta passagem) já tem para este dia"""
    return (months.get(f'{st}_{str(d)[:7]}', {}).get('dias') or {}).get(str(d)) or have.get(f'{st}_{d}')

def ec_vazio(st, d):
    """a Ecowitt não tem este dia: apontar no mês para não lho voltar a pedir"""
    mid = f'{st}_{str(d)[:7]}'
    m = months.setdefault(mid, {'id': mid, 'est': st, 'mes': str(d)[:7], 'fonte': 'Weather Underground', 'dias': {}})
    m['ecvazios'] = sorted(set(m.get('ecvazios', [])) | {str(d)}); changed.add(mid)
def put(st, d, rec):
    mid = f'{st}_{str(d)[:7]}'
    m = months.setdefault(mid, {'id': mid, 'est': st, 'mes': str(d)[:7], 'fonte': 'Weather Underground', 'dias': {}})
    for k in ('id', 'est', 'data', '_novo', '_upd'): rec.pop(k, None)
    m['dias'][str(d)] = rec; changed.add(mid)

for k, d in have.items():  # dias descarregados localmente e ainda não enviados
    if d.get('_novo'):
        st, ds = k.rsplit('_', 1); put(st, ds, dict(d))
sensores = {st: descobrir(st) for st in STATIONS}
ecn = 0
for st, d in need:
    rec = None
    if ec_ok(d, st):
        try:
            rec = ec_day(st, d); ecn += 1; time.sleep(1.0)
        except Exception as e:
            errors.append(f'{st} {d} Ecowitt: {e}')
        if rec:
            put(st, d, guardar_preenchidas(rec, atual(st, d))); continue
        if (today - d).days > 1:
            ec_vazio(st, d)                      # sem dados na Ecowitt: não lho voltar a pedir
            if proprias(atual(st, d)): continue  # e, se o dia já tem dados da estação, não gastar pedidos da WU
    if stop: continue
    try:
        rec = day(st, d)
    except SystemExit:
        stop = 'limite diário de pedidos WU atingido'; continue
    except Exception as e:
        errors.append(f'{st} {d}: {e}'); continue
    got += 1
    velho = atual(st, d)
    if rec:
        if velho and 'Ecowitt' in str(velho.get('fonte') or ''):
            rec['_dia'] = f'{st} {d}'; rec = retificar(velho, rec); rec.pop('_dia', None)
        put(st, d, guardar_preenchidas(rec, velho))
    elif velho and 'Ecowitt' in str(velho.get('fonte') or ''):  # a WU não tem este dia: manter o da Ecowitt e não voltar a pedir
        old = dict(velho); old['wu0'] = 1; put(st, d, old)
    elif (today - d).days > 3 and (f'{st}_{d}' not in have or not proprias(atual(st, d))):  # resposta sem temperatura: marcar para não repetir
        mid = f'{st}_{str(d)[:7]}'
        m = months.setdefault(mid, {'id': mid, 'est': st, 'mes': str(d)[:7], 'fonte': 'Weather Underground', 'dias': {}})
        m['vazios'] = sorted(set(m.get('vazios', [])) | {str(d)}); changed.add(mid)
    time.sleep(2.1)

viz_n = {}
for st in STATIONS:
    try: viz_n[st] = vizinha_fill(st)
    except Exception as e: errors.append(f'{st} vizinha: {type(e).__name__}')

# ---------- preencher buracos com ERA5 (Open-Meteo, estimado e corrigido pela estação) ----------
EC_POS = {'ILAMAS7': (39.22978, -9.054172), 'ILAMAS22': (39.232568, -9.050087)}
era5_info, era5_hinfo = {}, {}

def era5_pedir(st, a, b, campos):
    lat, lon = EC_POS[st]
    q = dict(latitude=lat, longitude=lon, start_date=str(a), end_date=str(b), timezone='Europe/Lisbon',
             models='era5_seamless', hourly=campos)
    with urllib.request.urlopen('https://archive-api.open-meteo.com/v1/archive?' + urllib.parse.urlencode(q), timeout=180) as r:
        return json.loads(r.read())['hourly']

def era5_hist(st):
    """Os anos anteriores à estação, e os dias que a WU ainda não deu, reconstruídos com o ERA5.
    Um pedido por passagem (ERA5_MESES meses, dos mais antigos para os mais novos), para não gastar
    o limite diário do Open-Meteo; é por diferença, por isso retoma onde ficou e repete-se à vontade.
    Só temperatura, humidade e chuva — as três que foram aferidas pela estação."""
    hr_off, p_fac = cal(st)
    ini, fim = dt.date.fromisoformat(ERA5_DESDE), today - dt.timedelta(days=6)  # o ERA5 chega com ~5 dias de atraso
    falta, d = [], ini
    while d <= fim:
        a = atual(st, d)
        if not a or (so_era5(a) and a.get('era5v') != ERA5_VER): falta.append(d)
        d += dt.timedelta(days=1)
    if not falta: return
    meses = sorted({str(d)[:7] for d in falta})[:ERA5_MESES]
    alvo = [d for d in falta if str(d)[:7] in meses]
    H = era5_pedir(st, min(alvo), max(alvo), 'temperature_2m,relative_humidity_2m,precipitation')
    E = {}
    for i, t in enumerate(H['time']):
        if H['temperature_2m'][i] is None: continue
        E.setdefault(t[:10], {})[int(t[11:13])] = (H['temperature_2m'][i], H['relative_humidity_2m'][i], H['precipitation'][i] or 0.0)
    nd = nh = 0
    for d in alvo:
        hs = E.get(str(d)) or {}
        if len(hs) < 23: continue
        h = [None] * 24
        for hh, (t, hr, p) in hs.items():
            h[hh] = {'h': hh, 't': round(t, 1), 'p': round(p * p_fac, 2), 'e': 1,
                     'hr': None if hr is None else max(1, min(100, round(hr + hr_off)))}
        # Reescrever um dia por causa do ERA5_VER não pode levar com ele a molhagem foliar que o
        # folha_fill tenha posto nesse dia: vai pelo `anterior`, que o resume devolve hora a hora.
        rec = resume(h, 'ERA5 (estimado)', atual(st, d))
        rec['era5'] = sum(1 for x in h if x); rec['era5v'] = ERA5_VER
        put(st, d, rec); nd += 1; nh += rec['era5']
    for mes in meses:   # mês inteiro reconstruído: a fonte do documento também é o ERA5
        m = months.get(f'{st}_{mes}')
        if m and m['dias'] and all(so_era5(v) for v in m['dias'].values()): m['fonte'] = 'ERA5 (estimado)'
    era5_hinfo[st] = (f'{nd} dias de {min(alvo)} a {max(alvo)} reconstruídos com o ERA5'
                      + (f', faltam {len(falta) - nd}' if len(falta) > nd else ''))

def era5_fill(st):
    p_fac = cal(st)[1]
    dias = {k: v for m in months.values() if m.get('est') == st for k, v in m['dias'].items()}
    if not dias: return
    first, last = dt.date.fromisoformat(min(dias)), today - dt.timedelta(days=6)  # ERA5 chega com ~5 dias de atraso
    gaps = []; d = first
    while d <= last:
        v = dias.get(str(d))   # dias que não existem de todo são do era5_hist; aqui só se remendam os incompletos
        if v is not None and not v.get('era5') and sum(1 for x in v.get('h', []) if x) < 23: gaps.append(d)
        d += dt.timedelta(days=1)
    if not gaps: return
    mg = sorted({str(x)[:7] for x in gaps})[-ERA5_MESES:]
    gaps = [x for x in gaps if str(x)[:7] in mg]
    a, b = max(first, min(gaps) - dt.timedelta(days=30)), min(last, max(gaps) + dt.timedelta(days=30))
    H = era5_pedir(st, a, b, 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,shortwave_radiation')
    E = {}
    for i, t in enumerate(H['time']):
        if H['temperature_2m'][i] is None: continue
        E[(t[:10], int(t[11:13]))] = {'t': H['temperature_2m'][i], 'hr': H['relative_humidity_2m'][i], 'p': H['precipitation'][i] or 0.0,
                                     'v': H['wind_speed_10m'][i], 'rad': H['shortwave_radiation'][i]}
    # Correção de enviesamento das horas remendadas: aqui há dias da estação à volta do buraco, por isso
    # o desvio mede-se nos 30 dias em redor em vez de se usarem as constantes do era5_hist. A chuva é que
    # leva sempre o fator de chuva da estação, que o ERA5 não tem como medir melhor num sítio só.
    S = {}  # por dia: [n_t, soma dt, n_hr, soma dhr, soma v estação, soma v ERA5]
    for k, v in dias.items():
        if v.get('era5'): continue
        for x in v.get('h', []):
            e = x and E.get((k, x['h']))
            if not e or x.get('t') is None or not propria(x): continue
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
                 'p': round(e['p'] * p_fac, 2), 'e': 1}
            if e['v'] is not None: x['v'] = round(e['v'] * fv, 1)
            if e['rad'] is not None: x['rad'] = round(e['rad'])
            h[hh] = x; add += 1
        if not add: continue
        rec = compor(h, v); put(st, k, rec); nd += 1; nh += add
    era5_info[st] = f'{nd} dias / {nh} horas preenchidos com ERA5'

if not os.environ.get('SEM_ERA5'):
    # Uma estação por passagem, à vez. Reconstruir as duas de cada vez duplicava o peso dos pedidos ao
    # arquivo do Open-Meteo e foi a previsão que pagou (HTTP 429 a 21-12-2026): a previsão é do dia a dia,
    # o histórico pode esperar. À vez, o orçamento por hora fica o mesmo de quando era uma estação só e a
    # reconstrução leva o dobro do tempo — 18 horas em vez de 9, o que não custa nada.
    _st = ERA5_ESTS[dt.datetime.now(dt.timezone.utc).hour % len(ERA5_ESTS)] if ERA5_ESTS else None
    if _st:
        try: era5_hist(_st)
        except Exception as e: era5_hinfo[_st] = f'histórico por reconstruir ({str(e)[:60]})'
    for st in STATIONS:
        try: era5_fill(st)
        except Exception as e: era5_info[st] = f'ERA5 indisponível ({str(e)[:60]})'

# ---------- recuperar leituras em falta e indicar a cobertura de hoje ----------
folha_n = 0
for st in STATIONS:
    try:
        folha_fill(st)
    except Exception as e:
        errors.append(f'{st} folha: {type(e).__name__}')
    horas_hoje = (atual(st, today) or {}).get('h', [])
    sensores[st]['horasHoje'] = sum(1 for x in horas_hoje if x and x.get('w') is not None)
    folha_n += sensores[st]['horasHoje']

# ---------- escrever documentos mensais e lotes ----------
mo = os.path.join(B, 'months'); os.makedirs(mo, exist_ok=True)
for f in glob.glob(os.path.join(mo, '*.json')): os.remove(f)
files = []
for mid in sorted(changed):
    m = months[mid]; m['dias'] = dict(sorted(m['dias'].items())); m['data'] = max(m['dias']) if m['dias'] else max(m.get('vazios') or [m['mes'] + '-01'])
    m['_upd'] = int(time.time() * 1000)
    s = json.dumps(m, separators=(',', ':')); p = os.path.join(mo, mid + '.json')
    with open(p, 'w') as f: f.write(s)
    files.append((mid, p, len(s)))
batches, cur, size = [], [], 0
for mid, p, n in files:
    if cur and (len(cur) >= 50 or size + n > 900_000): batches.append(cur); cur, size = [], 0
    e = {'op': 'set', 'path': 'meteo/' + mid, 'file_path': p}
    if versions.get(mid): e['ifVersion'] = versions[mid]
    cur.append(e); size += n
if cur: batches.append(cur)
with open(os.path.join(B, 'batches.json'), 'w') as f: json.dump(batches, f, indent=0)

total = {st: sum(1 for k in have if k.startswith(st + '_')) + sum(1 for s, d in need if s == st) for st in STATIONS}
rest = max(0, len(wu_miss) - maxd)
now = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
src = f'Ecowitt ({EC_JAN} dias) + Weather Underground' if EC_APP and EC_KEY else 'Weather Underground'
status = {st: {'last': now, 'folha': sensores[st], 'fonte': src, 'pedidos': got, 'pedidosEcowitt': ecn,
               'emFalta': sum(1 for d, s in wu_miss[maxd:] if s == st),
               **({'viz': f'{viz_n[st]} h da {NOME[VIZINHA[st]]}, desde {VIZ_DESDE}'} if viz_n.get(st) else {}),
               **({'era5': era5_info[st]} if st in era5_info else {}),
               **({'era5h': era5_hinfo[st]} if st in era5_hinfo else {}),
               **({'dif': '; '.join(d for d in difs if d.startswith(st))[:200]} if any(d.startswith(st) for d in difs) else {}),
               **({'erro': stop or '; '.join(errors[:3])} if stop or errors else {})} for st in STATIONS}
with open(os.path.join(B, 'status.json'), 'w') as f: json.dump(status, f)
print(f'difs={difs[:3]} era5={era5_info} hist={era5_hinfo} folha={folha_n} ecowitt={ecn} pedidos={got} meses_alterados={len(changed)} lotes={len(batches)} dias_antigos_em_falta={rest}' + (f' AVISO={stop}' if stop else '') + (f' erros={len(errors)}' if errors else ''))
