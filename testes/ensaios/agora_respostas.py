"""Corre o sync/agora.py verdadeiro com respostas da Ecowitt guardadas, para comparar com worker-tempo/tempo.mjs.
  python3 testes/ensaios/agora_respostas.py gravar FICHEIRO           pede à Ecowitt (EC_APP, EC_KEY) e guarda as respostas
  python3 testes/ensaios/agora_respostas.py repetir FICHEIRO [CANAL]  usa as respostas guardadas, à hora em que foram pedidas
FICHEIRO: {"agora": segundos, "respostas": {"real_time|MAC": resposta, "history|MAC": ...}}. Imprime o agora.json. Nunca guarda as chaves."""
import datetime, io, json, os, pathlib, runpy, shutil, sys, tempfile, time, urllib.parse, urllib.request
modo, fich = sys.argv[1:3]; canal = sys.argv[3] if len(sys.argv) > 3 else None
SYNC = pathlib.Path(__file__).resolve().parents[2] / 'sync'
D = {'agora': int(time.time()), 'respostas': {}} if modo == 'gravar' else json.load(open(fich))
real = urllib.request.urlopen
def urlopen(url, timeout=None):
    u = urllib.parse.urlparse(url); q = urllib.parse.parse_qs(u.query); k = u.path.split('/')[-1] + '|' + q['mac'][0]
    if modo == 'gravar':
        with real(url, timeout=timeout) as r: D['respostas'][k] = json.loads(r.read())
    if k not in D['respostas']: raise OSError('sem resposta')
    return io.BytesIO(json.dumps(D['respostas'][k]).encode())
urllib.request.urlopen = urlopen
class Hora(datetime.datetime):
    @classmethod
    def now(cls, tz=None): return cls.fromtimestamp(D['agora'], tz)
datetime.datetime = Hora
if modo == 'repetir': os.environ.update(EC_APP='x', EC_KEY='x')
with tempfile.TemporaryDirectory() as t:
    for f in ('agora.py', 'folha.py', 'leituras.py'): shutil.copy(SYNC / f, t)
    os.mkdir(t + '/db')
    if canal: open(t + '/db/estacoes.jsonl', 'w').write(json.dumps({'id': 'ILAMAS22', 'data': {'canalFolha': canal}}) + '\n')
    sys.path.insert(0, t); fora, sys.stdout = sys.stdout, io.StringIO()
    try: runpy.run_path(t + '/agora.py')
    finally: sys.stdout = fora
    if modo == 'gravar': json.dump(D, open(fich, 'w'))
    print(open(t + '/agora.json').read())
