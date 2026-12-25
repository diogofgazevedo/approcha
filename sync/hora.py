#!/usr/bin/env python3
"""Tarefa de hora a hora da AppRocha: faz numa só execução tudo o que é preciso nessa hora.

Uso (na pasta sync, depois de descarregar as coleções config, meteo, estacoes, parcelas e tratamentos):
  WU_KEY=... EC_APP=... EC_KEY=... python3 hora.py [--tudo] [--db PASTA] [--formato artifactdata]
  Por omissão lê db/<coleção>.jsonl (db_list as_file). Com --db PASTA lê PASTA/<coleção>/<id>.json
  (ArtifactData list com out_dir) ou PASTA/<coleção>.jsonl, e converte para db/<coleção>.jsonl.
  --formato artifactdata: escritas no formato da ação batch da ferramenta ArtifactData
  ({op,collection,doc_id,file_path,if_version}); por omissão, no formato de db_write_files.

O que faz:
  - tempo atual (agora.py, Ecowitt): sempre;
  - histórico (sync.py: Ecowitt nos últimos 7 dias, WU nos mais antigos, ERA5 nos buracos e nos anos
    anteriores à estação), previsão
    (forecast.py) e alertas: uma vez por hora (50 min desde a última
    sincronização; até 55 dias antigos por hora, para caber no limite diário de pedidos da WU);
  - alertas de tratamento (alertas.js) e notificação (novos.py): só de 1/3 a 31/8;
    fora de época apenas esvazia a lista guardada, se ainda tiver alertas.
  Só prepara escritas de documentos que mudaram. Sem chaves, salta os passos que precisam delas.

Imprime UMA linha JSON:
  {"escritas": [[{op,path,file_path,ifVersion?}, ...], ...],   # uma chamada db_write_files por lista, por ordem
   "push": "mensagem" ou null,                                  # enviar tal e qual com PushNotification
   "resumo": "uma linha", "erros": ["passo: motivo", ...]}   # erros lidos pelo vigia.py
"""
import json, os, sys, glob, subprocess, datetime as dt
from zoneinfo import ZoneInfo
import passagem
from leituras import juntar

B = os.path.dirname(os.path.abspath(__file__)); DB = os.path.join(B, 'db'); W = os.path.join(B, 'escritas')
agora_lx = dt.datetime.now(ZoneInfo('Europe/Lisbon')); mmdd = agora_lx.strftime('%m-%d')
TUDO = '--tudo' in sys.argv
arg = lambda n: sys.argv[sys.argv.index(n) + 1] if n in sys.argv[:-1] else None
FORMATO, ORIGEM = arg('--formato'), arg('--db')
COLS = ('config', 'meteo', 'estacoes', 'parcelas', 'tratamentos')
if ORIGEM:  # junta os documentos descarregados em db/<coleção>.jsonl ({id, data, version})
    os.makedirs(DB, exist_ok=True)
    for c in COLS:
        pj, pd = os.path.join(ORIGEM, c + '.jsonl'), os.path.join(ORIGEM, c)
        linhas = []
        if os.path.exists(pj): linhas = [l for l in open(pj) if l.strip()]
        elif os.path.isdir(pd):
            for f in sorted(glob.glob(os.path.join(pd, '*.json'))):
                o = json.load(open(f)); did = os.path.basename(f)[:-5]
                v = o.get('version', o.get('_version'))
                d = o['data'] if isinstance(o.get('data'), dict) and v is not None else {k: x for k, x in o.items() if k not in ('version', '_version', 'updatedAt', 'updated_at', 'notice')}
                linhas.append(json.dumps({'id': o.get('id', did), 'data': d, 'version': v}, separators=(',', ':')) + '\n')
        if linhas or c == 'meteo': open(os.path.join(DB, c + '.jsonl'), 'w').writelines(linhas)
EPOCA = '03-01' <= mmdd <= '08-31'
resumo, erros, config_w, meteo_w = [], [], [], []
os.makedirs(W, exist_ok=True)
for f in glob.glob(os.path.join(W, '*.json')): os.remove(f)

def ler_jsonl(nome):
    p = os.path.join(DB, nome + '.jsonl')
    return [json.loads(l) for l in open(p) if l.strip()] if os.path.exists(p) else []

cfg = {o['id']: (o.get('data') or {}, o.get('version')) for o in ler_jsonl('config')}
# a tarefa corre 4 vezes por hora (o GitHub salta muitas execuções agendadas): o tempo atual é lido sempre;
# o histórico WU (limite diário de pedidos), a previsão e os alertas só se a última sincronização tiver 50 min ou mais
_sync = cfg.get('sync', ({}, None))[0]
_u = passagem.ultima(_sync)
_dec = passagem.ler(DB)
HIST = passagem.completa(_sync, TUDO) if _dec is None else _dec

def escrever(doc_id, obj):
    """Prepara a escrita de config/<doc_id> (set, com a versão atual se o documento existir)."""
    p = os.path.join(W, doc_id + '.json'); json.dump(obj, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
    e = {'op': 'set', 'path': 'config/' + doc_id, 'file_path': p}
    if cfg.get(doc_id, (None, None))[1]: e['ifVersion'] = cfg[doc_id][1]
    config_w.append(e)

def guardar_prev(P):
    """Guarda o que cada modelo previu hoje para os próximos dias, para depois se ver quem acertou.
    Uma fotografia por dia (a primeira execução do dia manda), por data-alvo e por antecedência."""
    hoje = dt.datetime.now(ZoneInfo('Europe/Lisbon')).date().isoformat()
    h = dict(cfg.get('prevhist', ({}, None))[0]); h.pop('id', None)
    dias = dict(h.get('dias') or {})
    FONTES = (('P', None), ('E', 'ECMWF'), ('M', 'Météo-France (AROME/ARPEGE)'), ('I', 'DWD ICON'))
    mudou = False
    for i, alvo in enumerate(P['d']['time']):
        lead = (dt.date.fromisoformat(alvo) - dt.date.fromisoformat(hoje)).days
        if lead < 1 or lead > 7: continue
        reg = dict(dias.get(alvo) or {})
        if str(lead) in reg: continue          # já foi guardada hoje
        linha = {}
        for sig, nome in FONTES:
            src = P['d'] if nome is None else (P.get('mod') or {}).get(nome)
            if not src: continue
            try: v = [src['tmax'][i], src['tmin'][i], src['p'][i]]
            except (KeyError, IndexError, TypeError): continue
            if all(x is None for x in v): continue
            linha[sig] = [None if x is None else round(x, 1) for x in v]
        if not linha: continue
        reg[str(lead)] = linha; dias[alvo] = reg; mudou = True
    corte = (dt.date.fromisoformat(hoje) - dt.timedelta(days=200)).isoformat()
    for k in [k for k in dias if k < corte]: del dias[k]; mudou = True
    if mudou:
        escrever('prevhist', {'id': 'prevhist', 'dias': dias})
        resumo.append(f'previsões guardadas ({len(dias)} dias no histórico)')

def correr(*cmd, env=None):
    r = subprocess.run(cmd, cwd=B, capture_output=True, text=True, timeout=900, env={**os.environ, **(env or {})})
    if r.returncode: raise RuntimeError((r.stderr or r.stdout).strip().splitlines()[-1][:160] if (r.stderr or r.stdout).strip() else f'código {r.returncode}')
    return r.stdout.strip()

# ---------- tempo atual ----------
canais_folha = {}
if os.environ.get('EC_APP') and os.environ.get('EC_KEY'):
    try:
        # solução mista: se o Worker da Cloudflare gravou há menos de 30 min, não se repete a leitura; se se calou, o GitHub
        # retoma-a e avisa. `worker` guarda a hora da última leitura dele (esquece-se ao fim de 7 dias).
        ant = cfg.get('agora', ({}, None))[0]; agora = dt.datetime.now(dt.timezone.utc)
        idade = lambda x: agora - dt.datetime.fromisoformat(x)
        if ant.get('origem') == 'worker' and idade(ant['lido']) < dt.timedelta(minutes=30):
            A = ant; resumo.append(f"tempo atual do Worker, há {idade(A['lido']).seconds // 60} min")
        else:
            # o que falhar ou vier mais antigo não apaga o que já se sabia (leituras.py)
            correr('python3', 'agora.py'); A = juntar(ant, {**json.load(open(os.path.join(B, 'agora.json'))), 'origem': 'github'}, agora.timestamp())
            if A.get('worker') and idade(A['worker']) > dt.timedelta(hours=1): erros.append('Worker da Cloudflare: sem leituras novas; o GitHub está a substituí-lo')
            if A != ant: escrever('agora', A)
        json.dump(A, open(os.path.join(B, 'agora.json'), 'w'), ensure_ascii=False)   # para o vigia.py olhar para as estações
        print('agora:', json.dumps(A, ensure_ascii=False), file=sys.stderr)   # fica no registo, para comparar com o Worker (docs/FASE2.md)
        # A lista vazia também vale: diz ao sync.py que já se perguntou e a estação não tem sonda,
        # para ele não gastar outro pedido no device/callbacks a cada passagem.
        canais_folha = {est: (o['folha'].get('canais') or []) for est, o in A.items()
                        if isinstance(o, dict) and isinstance(o.get('folha'), dict)}
        resumo.append(' · '.join(f"{e} {A[e].get('t')} °C {A[e].get('hr')} % {A[e].get('v')} km/h" for e in ('ILAMAS7', 'ILAMAS22') if isinstance(A.get(e), dict)))
    except Exception as e: erros.append(f'tempo atual: {e}')
else: erros.append('faltam EC_APP/EC_KEY (tempo atual não lido)')

# ---------- histórico e previsão ----------
if HIST:
    if os.environ.get('WU_KEY'):
        try:
            out = correr('python3', 'sync.py', os.path.join(DB, 'meteo.jsonl'), '100' if TUDO else '55',
                         env={'FOLHA_CANAIS': json.dumps(canais_folha)})
            meteo_w = json.load(open(os.path.join(B, 'batches.json')))
            st = json.load(open(os.path.join(B, 'status.json'))); st['id'] = 'sync'; escrever('sync', st)
            resumo.append('histórico: ' + ' '.join(x for x in out.splitlines()[-1].split() if x.split('=')[0] in ('ecowitt', 'folha', 'pedidos', 'meses_alterados', 'dias_antigos_em_falta', 'AVISO')))
            # para os alertas usarem já os meses atualizados
            docs = {o['id']: o for o in ler_jsonl('meteo')}
            for f in glob.glob(os.path.join(B, 'months', '*.json')):
                mid = os.path.basename(f)[:-5]; docs[mid] = {**docs.get(mid, {}), 'id': mid, 'data': json.load(open(f))}
            with open(os.path.join(DB, 'meteo.jsonl'), 'w') as fo:
                for o in docs.values(): fo.write(json.dumps(o, separators=(',', ':')) + '\n')
        except Exception as e: erros.append(f'histórico: {e}')
    else: erros.append('falta WU_KEY (histórico não sincronizado)')
    try:
        antes = cfg.get('previsao', ({}, None))[0].get('atualizado')
        correr('python3', 'forecast.py'); P = json.load(open(os.path.join(B, 'previsao.json')))
        if P.get('atualizado') and P.get('atualizado') != antes: escrever('previsao', P); resumo.append('previsão atualizada')
        guardar_prev(P)
    except Exception as e: erros.append(f'previsão: {e} (mantida a anterior)')

# ---------- alertas de tratamento ----------
push, guardada = None, cfg.get('alertas', ({}, None))[0].get('lista')
if not HIST: resumo.append(f'só tempo atual (última sincronização às {_u.astimezone(ZoneInfo("Europe/Lisbon")):%H:%M})')
if EPOCA and HIST:
    try:
        correr('node', 'alertas.js', '../index.html', 'db', 'alertas.json')
        AL = json.load(open(os.path.join(B, 'alertas.json')))
        if AL['lista'] != guardada: escrever('alertas', AL)
        env0 = {k: v for k, v in cfg.get('enviados', ({}, None))[0].items() if k != 'id'}
        if 'enviados' not in cfg and os.path.exists(os.path.join(B, 'enviados.json')): env0 = json.load(open(os.path.join(B, 'enviados.json')))
        json.dump(env0, open(os.path.join(B, 'enviados.json'), 'w'))
        push = correr('python3', 'novos.py') or None
        env1 = json.load(open(os.path.join(B, 'enviados.json')))
        if env1 != env0 or 'enviados' not in cfg: escrever('enviados', {**env1, 'id': 'enviados'})
        resumo.append(f"{len(AL['lista'])} alertas" + (' (notificação)' if push else ''))
    except Exception as e: erros.append(f'alertas: {e}')
elif not EPOCA:
    if guardada: escrever('alertas', {'id': 'alertas', 'ts': dt.datetime.now(dt.timezone.utc).isoformat(), 'lista': []})
    resumo.append('alertas fora de época')

# ---------- cópia de segurança e contagens para o painel Estado do sistema ----------
pedidos = {}
if HIST and any(e['path'] == 'config/sync' for e in config_w):
    pedidos = {k: max((int(v.get(c) or 0) for v in st.values() if isinstance(v, dict)), default=0) for k, c in (('wu', 'pedidos'), ('ec', 'pedidosEcowitt'))}
try:
    c = cfg.get('copia', ({}, None))[0].get('feita')   # sem nenhuma cópia feita ainda, não há o que vigiar
    if c and dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(c) > dt.timedelta(hours=50): erros.append('cópia de segurança: a última tem mais de dois dias')
    pt = os.path.join(DB, 'trafego.json')
    if os.path.exists(pt): escrever('estado', passagem.estado(cfg.get('estado', ({}, None))[0], json.load(open(pt)).get('rede'), HIST, pedidos))
except Exception as e: print('contagens do painel:', e, file=sys.stderr)   # nunca estraga a sincronização

escritas = [b for b in meteo_w if b] + ([config_w] if config_w else [])
if FORMATO == 'artifactdata':
    escritas = [[{'op': e['op'], 'collection': e['path'].split('/')[0], 'doc_id': e['path'].split('/', 1)[1], 'file_path': e['file_path'],
                  **({'if_version': e['ifVersion']} if e.get('ifVersion') else {})} for e in lote] for lote in escritas]
print('; '.join(resumo + erros) or 'nada a fazer', file=sys.stderr)  # o stdout é o JSON das escritas; o resumo vai para o registo da tarefa
print(json.dumps({'escritas': escritas, 'push': push, 'resumo': '; '.join(resumo + erros) or 'nada a fazer', 'erros': erros, 'completa': HIST}, ensure_ascii=False))
