"""Cópia e reposição com dados inventados: python3 testes/test_copia.py
Com DATABASE_URL de um Postgres vazio, ensaia também a reposição e as regras de acesso."""
import gzip, http.server, json, os, pathlib, re, subprocess, sys, tempfile, threading, unittest, urllib.parse
R = pathlib.Path(__file__).resolve().parent.parent
DONO, OUTRO = '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'
# chaves pela ordem do jsonb (as mais curtas primeiro): é assim que o Supabase devolve dados::text
BASE = [{'colecao': c, 'id': f'{c}{i}', 'dados': json.dumps({'n': i / 7, 'v': None, 'id': f'{c}{i}', 'nota': 'ação, "aspas"\n; \\ nova linha 🍐'}, ensure_ascii=False),
         'versao': i % 9 + 1, 'atualizado': f'2026-12-{i % 20 + 1:02}T10:00:00.12{i % 10}+00:00', 'dono': DONO} for c in ('config', 'meteo', 'tratamentos') for i in range(420)]
mexe = {'quando': 0, 'n': 0}
class Falso(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        assert 'dados::text' in urllib.parse.unquote(self.path)
        mexe['n'] += 1
        if mexe['n'] == mexe['quando']: BASE[5]['versao'] += 1
        a, b = map(int, self.headers['Range'].split('-')); t = json.dumps(BASE[a:b + 1]).encode()
        self.send_response(200); self.send_header('Content-Length', str(len(t))); self.end_headers(); self.wfile.write(t)
    def do_POST(self): raise AssertionError('a cópia só pode ler')
    do_PATCH = do_DELETE = do_POST
    def log_message(self, *a): pass
def corre(*a): return subprocess.run([sys.executable, str(R / 'sync/copia.py'), *map(str, a)], capture_output=True, text=True, env=os.environ)
class Copia(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Falso); threading.Thread(target=cls.s.serve_forever, daemon=True).start()
        os.environ.update(SUPABASE_URL=f'http://127.0.0.1:{cls.s.server_port}', SUPABASE_SERVICE_KEY='x', NO_PROXY='127.0.0.1', no_proxy='127.0.0.1')
        cls.d = pathlib.Path(tempfile.mkdtemp()); cls.f = cls.d / 'c.jsonl.gz'
        mexe.update(quando=mexe['n'] + 4); r = corre('criar', cls.f); assert not r.returncode, r.stderr; cls.saida = r.stdout
    def test_completa_mesmo_com_uma_gravacao_a_meio(self):
        self.assertIn('1260 documentos', self.saida); self.assertNotIn('aspas', self.saida)
        L = [json.loads(l) for l in gzip.open(self.f, 'rt')]
        self.assertEqual(L[0]['colecoes'], {'config': 420, 'meteo': 420, 'tratamentos': 420})
        self.assertEqual({l['id']: (l['dados'], l['versao']) for l in L[1:]}, {l['id']: (l['dados'], l['versao']) for l in BASE})
        self.assertTrue(all('dono' not in l for l in L[1:]))
    def test_copia_cortada_ou_alterada_e_recusada(self):
        t = gzip.open(self.f, 'rt').read().splitlines(True)
        for nome, novo in (('cortada', t[:-1]), ('alterada', [*t[:-1], t[-1].replace('nova linha', 'outra')])):
            g = self.d / nome
            with gzip.open(g, 'wt') as x: x.writelines(novo)
            self.assertIn('incompleta ou alterada', corre('verificar', g).stderr)
    def test_separar(self):
        corre('separar', self.f, self.d / 'db'); L = [json.loads(l) for l in open(self.d / 'db/meteo.jsonl')]
        self.assertEqual(len(L), 420); self.assertEqual(set(L[0]), {'id', 'data', 'version'})
    @unittest.skipUnless(os.environ.get('DATABASE_URL'), 'sem Postgres de ensaio')
    def test_reposicao_e_regras_de_acesso(self):
        r = corre('repor', self.f, '--dono', DONO); self.assertEqual(r.returncode, 0, r.stderr); self.assertIn('1260 documentos iguais', r.stdout)
        self.assertIn('não está vazia', corre('repor', self.f, '--dono', DONO).stderr)
        ve = lambda u: int(subprocess.run(['psql', os.environ['DATABASE_URL'], '-X', '-q', '-t', '-c', f"set role authenticated; set request.jwt.claim.sub='{u}'; select count(*) from docs"], capture_output=True, text=True, check=True).stdout)
        self.assertEqual((ve(DONO), ve(OUTRO)), (1260, 0))
if __name__ == '__main__': unittest.main()
