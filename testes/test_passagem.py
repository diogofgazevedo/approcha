"""Passagem leve/completa, compressão e vigilância (sem rede nem segredos): python3 testes/test_passagem.py"""
import datetime as dt, gzip, json, os, shutil, subprocess, sys, tempfile, threading, unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
SYNC = Path(__file__).resolve().parent.parent / 'sync'; sys.path.insert(0, str(SYNC))
import passagem
UTC = dt.timezone.utc
ha = lambda m: (dt.datetime.now(UTC) - dt.timedelta(minutes=m)).isoformat()

class Falso(BaseHTTPRequestHandler):
    docs, pedidos, cortar = {}, [], 0
    def log_message(self, *a): pass
    def do_GET(self):
        from urllib.parse import urlparse, parse_qs
        q = parse_qs(urlparse(self.path).query); col = q['colecao'][0][3:]; ini, fim = map(int, self.headers['Range'].split('-'))
        Falso.pedidos.append(col)
        c = json.dumps(Falso.docs.get(col, [])[ini:fim + 1]).encode(); z = 'gzip' in (self.headers.get('Accept-Encoding') or '')
        if z: c = gzip.compress(c)
        if Falso.cortar and z: Falso.cortar -= 1; c = c[:len(c) // 2]
        self.send_response(200)
        if z: self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Length', str(len(c))); self.end_headers(); self.wfile.write(c)

class T(unittest.TestCase):
    def setUp(self):
        self.p = Path(tempfile.mkdtemp()); self.s = self.p / 'sync'; shutil.copytree(SYNC, self.s, ignore=shutil.ignore_patterns('db', '*.json', 'months', '__pycache__'))
        self.srv = HTTPServer(('127.0.0.1', 0), Falso); threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        d = lambda i, x: {'id': i, 'dados': x, 'versao': 3}
        Falso.pedidos, Falso.cortar = [], 0
        Falso.docs = {'config': [d('sync', {'ILAMAS7': {'last': ha(10)}})], 'estacoes': [d('e', {'canalFolha': 1})], 'parcelas': [d('p', {'nome': 'Vinhão çã'})],
                      'tratamentos': [d('t', {})], 'meteo': [d(f'm{i:04}', {'x': i}) for i in range(2300)]}
    def tearDown(self): self.srv.shutdown(); self.srv.server_close(); shutil.rmtree(self.p)
    def corre(self, *a, **env):
        r = subprocess.run([sys.executable, *a], cwd=self.s, capture_output=True, text=True, env={'PATH': os.environ['PATH'], 'no_proxy': '*', 'SUPABASE_URL': f'http://127.0.0.1:{self.srv.server_port}', 'SUPABASE_SERVICE_KEY': 'x', **env})
        self.assertEqual(r.returncode, 0, r.stderr); return r
    def sync(self, m): Falso.docs['config'][0]['dados'] = {'ILAMAS7': {'last': ha(m)}}

    def test_decisao(self):
        n = dt.datetime(2026, 12, 22, 10, tzinfo=UTC); s = lambda m: {'a': {'last': (n - dt.timedelta(minutes=m)).isoformat()}, 'id': 'sync'}
        self.assertFalse(passagem.completa(s(49), agora=n)); self.assertTrue(passagem.completa(s(50), agora=n))
        for x in (None, {}, {'a': {'last': 'lixo'}}): self.assertTrue(passagem.completa(x, agora=n))
        self.assertTrue(passagem.completa(s(1), True, n))
    def test_leve_nao_descarrega_o_historico(self):
        r = self.corre('supabase.py', 'baixar-hora'); self.assertEqual(Falso.pedidos, ['config', 'estacoes']); self.assertIn('passagem leve', r.stderr)
        # a hora vira entre a descarga e o cálculo: continua leve, sem tocar no histórico
        c = self.s / 'db/config.jsonl'; o = json.loads(c.read_text()); o['data']['ILAMAS7']['last'] = ha(55); c.write_text(json.dumps(o) + '\n')
        d = json.loads(self.corre('hora.py', WU_KEY='x').stdout); self.assertFalse(d['completa']); self.assertFalse((self.s / 'batches.json').exists())
        self.assertFalse([e for l in d['escritas'] for e in l if e['path'].startswith('meteo/') or e['path'] == 'config/sync'])
    def test_completa_traz_tudo_igual(self):
        self.sync(51); g = self.p / 'out'; r = self.corre('supabase.py', 'baixar-hora', GITHUB_OUTPUT=str(g)); self.assertEqual(g.read_text(), 'completa=sim\n')
        self.assertEqual(sorted(set(Falso.pedidos)), ['config', 'estacoes', 'meteo', 'parcelas', 'tratamentos'])
        L = [json.loads(l) for l in open(self.s / 'db/meteo.jsonl')]; self.assertEqual([o['data']['x'] for o in L], list(range(2300))); self.assertIn('Vinhão çã', (self.s / 'db/parcelas.jsonl').read_text()); self.assertIn('KB recebidos', r.stderr)
        self.assertTrue(json.loads(self.corre('hora.py').stdout)['completa'])
    def test_estado_conta_por_dia_e_mes(self):
        n = dt.datetime(2026, 12, 31, 23, 50, tzinfo=UTC); e = passagem.estado({}, 1000, True, {'wu': 55, 'ec': 14}, n)
        e = passagem.estado(e, 500, False, None, n + dt.timedelta(minutes=5)); self.assertEqual((e['rede'], e['wu'], e['ec'], e['completas'], len(e['passagens'])), (1500, 55, 14, 1, 2))
        e = passagem.estado(e, 7, False, None, n + dt.timedelta(minutes=20)); self.assertEqual((e['mes'], e['dia'], e['rede'], e['wu'], e['completas'], len(e['passagens'])), ('2027-01', '2027-01-01', 7, 0, 0, 3))
        self.assertEqual(len(passagem.estado(e, 0, False, None, n + dt.timedelta(days=2))['passagens']), 1)
    def test_estado_e_aviso_de_copia_velha(self):
        def corre(horas):
            Falso.docs['config'] = Falso.docs['config'][:1] + [{'id': 'copia', 'dados': {'feita': ha(horas * 60)}, 'versao': 1}]
            self.corre('supabase.py', 'baixar-hora'); d = json.loads(self.corre('hora.py').stdout); return d, [e for l in d['escritas'] for e in l if e['path'] == 'config/estado']
        d, w = corre(20); self.assertFalse([e for e in d['erros'] if 'cópia' in e]); self.assertEqual(len(w), 1); self.assertGreater(json.load(open(self.s / 'escritas/estado.json'))['rede'], 50)
        self.assertTrue([e for e in corre(60)[0]['erros'] if e.startswith('cópia de segurança')])
    def test_solucao_mista(self):
        (self.s / 'agora.py').write_text("import json; json.dump({'id':'agora','ILAMAS7':{'ts':1,'t':9},'lido':'%s'}, open('agora.json','w'))" % ha(0))   # leitura do GitHub, sem rede
        def corre(agora):
            Falso.docs['config'] = Falso.docs['config'][:1] + ([{'id': 'agora', 'dados': agora, 'versao': 1}] if agora else [])
            self.corre('supabase.py', 'baixar-hora'); d = json.loads(self.corre('hora.py', EC_APP='a', EC_KEY='b').stdout)
            return d, any(e['path'] == 'config/agora' for l in d['escritas'] for e in l), json.load(open(self.s / 'agora.json')), [e for e in d['erros'] if 'Worker' in e]
        d, grava, a, av = corre({'lido': ha(12), 'origem': 'worker', 'ILAMAS7': {'ts': 5, 't': 11}}); self.assertFalse(grava); self.assertEqual(a['ILAMAS7']['t'], 11); self.assertFalse(av)
        d, grava, a, av = corre({'lido': ha(40), 'origem': 'worker'}); self.assertTrue(grava); self.assertFalse(av, 'um atraso curto cobre-se sem alarme')
        w = ha(90); d, grava, a, av = corre({'lido': w, 'origem': 'worker'}); self.assertTrue(grava and av)
        g = json.load(open(self.s / 'escritas/agora.json')); self.assertEqual((g['origem'], g['worker']), ('github', w))
        d, grava, a, av = corre(g); self.assertTrue(grava and av, 'continua a avisar depois de o GitHub gravar')
        d, grava, a, av = corre({'lido': ha(60), 'origem': 'github', 'worker': ha(8 * 1440)}); self.assertTrue(grava); self.assertFalse(av)
        for x in (None, {'lido': ha(3)}):   # hoje, sem Worker: tudo como antes
            d, grava, a, av = corre(x); self.assertTrue(grava); self.assertFalse(av)
    def test_gravar_so_troca_uma_leitura_mais_antiga(self):
        feito = []
        def mexe(h, m):
            from urllib.parse import unquote
            c = json.loads(h.rfile.read(int(h.headers['Content-Length']))); feito.append((m, unquote(h.path), c)); t = json.dumps(Falso.devolve if m == 'PATCH' else []).encode()
            h.send_response(200); h.send_header('Content-Length', str(len(t))); h.end_headers(); h.wfile.write(t)
        Falso.do_PATCH, Falso.do_POST = (lambda h: mexe(h, 'PATCH')), (lambda h: mexe(h, 'POST'))
        (self.s / 'a.json').write_text(json.dumps({'id': 'agora', 'lido': '2026-12-28T08:00:00+00:00'})); (self.s / 'b.json').write_text('{"id":"sync"}')
        (self.s / 'saida.json').write_text(json.dumps({'escritas': [[{'op': 'set', 'path': 'config/agora', 'file_path': 'a.json'}, {'op': 'set', 'path': 'config/sync', 'file_path': 'b.json'}]]}))
        for dev in ([{'id': 'agora'}], []):
            feito.clear(); Falso.devolve = dev; r = self.corre('supabase.py', 'gravar', 'saida.json', SUPABASE_DONO='d')
            self.assertIn('lido.lt."2026-12-28T08:00:00+00:00"', feito[0][1]); self.assertEqual([x['id'] for x in feito[-1][2]], ['sync']); self.assertEqual(len(feito), 2 if dev else 3); self.assertEqual('mais recente' in r.stdout, not dev)
    def test_resposta_cortada_repete(self):
        Falso.cortar = 1; self.corre('supabase.py', 'baixar', 'parcelas'); self.assertEqual(Falso.pedidos, ['parcelas'] * 2); self.assertEqual(len((self.s / 'db/parcelas.jsonl').read_text().splitlines()), 1)
    def test_vigia_nao_esquece_numa_passagem_leve(self):
        est, sai = self.p / 'v.json', self.p / 's.json'
        def v(erros, completa): sai.write_text(json.dumps({'erros': erros, 'completa': completa})); return self.corre('vigia.py', str(sai), VIGIA_LOCAL=str(est), VIGIA_AGORA='2026-12-22T12:00:00+00:00').stdout
        v(['previsão: x'], True); v([], False); self.assertIn('NOTIFICAÇÃO', v(['previsão: x'], True)); self.assertNotIn('Já voltou', v([], False)); self.assertIn('Já voltou', v([], True))
        v(['tempo atual: y'], False); v([], False); self.assertEqual(json.loads(est.read_text())['prob'], {})

unittest.main()
