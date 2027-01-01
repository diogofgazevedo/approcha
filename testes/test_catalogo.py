"""Atualização mensal do catálogo DGAV: uma edição inteira de cada vez, produtos retirados à parte. Base e DGAV simuladas, sem
rede nem segredos: python3 testes/test_catalogo.py"""
import contextlib, io, json, os, shutil, sys, tempfile, threading, unittest, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest import mock
from urllib.parse import parse_qs, urlparse
SYNC = Path(__file__).resolve().parent.parent / 'sync'; sys.path.insert(0, str(SYNC))
import supabase

class Base(BaseHTTPRequestHandler):
    """Como o PostgREST: cada pedido grava tudo ou nada."""
    docs, posts, falhas, depois, antes = {}, [], [], None, None
    def log_message(self, *a): pass
    def responde(self, cod, x=None):
        c = json.dumps(x).encode() if x is not None else b''; self.send_response(cod); self.send_header('Content-Length', str(len(c))); self.end_headers(); self.wfile.write(c)
    def do_GET(self):
        q = parse_qs(urlparse(self.path).query); assert q['colecao'] == ['eq.sifito'] and q['dono'] == ['eq.dono']
        so = 'ed:' in q['select'][0]; self.responde(200, [{'id': i, 'ed': d.get('ed')} if so else {'id': i, 'dados': d} for i, d in sorted(Base.docs.items())])
    def do_POST(self):
        L = json.loads(self.rfile.read(int(self.headers['Content-Length']))); Base.posts.append([l['id'] for l in L])
        if Base.antes: f, Base.antes = Base.antes, None; f()
        falha = Base.falhas.pop(0) if Base.falhas else None
        if falha == 'recusa': return self.responde(400, {'message': 'x'})
        if falha == 'cai': return self.responde(503)
        Base.docs.update({l['id']: l['dados'] for l in L})
        if Base.depois: f, Base.depois = Base.depois, None; f()
        self.responde(503 if falha == 'perde a resposta' else 201)

prod = lambda n, **x: {'id': f'APV-{n}', 'nome': f'Produto {n}', 'subst': 'x', 'usos': [{'i': 'Pedrado', 'n': '2 / -'}], **x}
def edicao(data, nums, por=2, indice=(900,)):
    b = {f's{k // por:02d}': {'id': f's{k // por:02d}', 'p': [prod(n) for n in nums[k:k + por]]} for k in range(0, len(nums), por)}
    b['i00'] = {'id': 'i00', 'x': [prod(n) for n in indice]}
    return [*b.values(), {'id': '_meta', 'atualizado': data, 'produtos': len(nums), 'indice': len(indice), 'blocos': list(b)}]

class T(unittest.TestCase):
    def setUp(self):
        Base.docs, Base.posts, Base.falhas, Base.depois, Base.antes = {}, [], [], None, None
        self.srv = HTTPServer(('127.0.0.1', 0), Base); threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.p = Path(tempfile.mkdtemp()); self.a = [mock.patch.multiple(supabase, URL=f'http://127.0.0.1:{self.srv.server_port}', KEY='k', DONO='dono'), mock.patch('time.sleep')]
        for a in self.a: a.start()
    def tearDown(self):
        for a in self.a: a.stop()
        self.srv.shutdown(); self.srv.server_close(); shutil.rmtree(self.p)
    def gravar(self, docs):
        """Pelo mesmo caminho da tarefa: lista de ficheiros → supabase.py gravar."""
        L = []
        for d in docs: (self.p / (d['id'] + '.json')).write_text(json.dumps(d)); L.append({'op': 'set', 'path': 'sifito/' + d['id'], 'file_path': str(self.p / (d['id'] + '.json'))})
        meio = len(L) // 2; (self.p / 'l.json').write_text(json.dumps([L[:meio], L[meio:]]))   # mesmo que venha em vários lotes
        with contextlib.redirect_stdout(io.StringIO()): supabase.gravar(str(self.p / 'l.json'))
    def antiga(self, *a, **k): Base.docs = {d['id']: d for d in edicao(*a, **k)}
    def ativos(self): return sorted(p['id'] for b in Base.docs['_meta']['blocos'] for p in Base.docs[b].get('p', []))
    def inteira(self, ed):
        self.assertEqual({d.get('ed') for d in Base.docs.values()}, {ed}); self.assertTrue(set(Base.docs['_meta']['blocos']) <= set(Base.docs))

    def test_um_so_pedido_mesmo_com_varios_lotes(self):
        self.antiga('2026-11-01', [1, 2, 3, 4]); self.gravar(edicao('2026-12-01', [1, 2, 3, 5]))
        self.assertEqual(len(Base.posts), 1); self.inteira('2026-12-01'); self.assertEqual(self.ativos(), ['APV-1', 'APV-2', 'APV-3', 'APV-5'])
    def test_falha_nunca_deixa_duas_edicoes(self):
        for falha in (['recusa'], ['cai'] * 4):
            with self.subTest(falha[0]):
                self.antiga('2026-11-01', [1, 2, 3, 4]); antes = json.dumps(Base.docs); Base.falhas = list(falha)
                with self.assertRaises(SystemExit): self.gravar(edicao('2026-12-01', [1, 5, 6, 7]))
                self.assertEqual(json.dumps(Base.docs), antes)
        for falha in ('cai', 'perde a resposta'):   # repete e fica igual
            with self.subTest(falha):
                self.antiga('2026-11-01', [1, 2, 3, 4]); Base.falhas = [falha]; self.gravar(edicao('2026-12-01', [1, 5, 6, 7])); self.inteira('2026-12-01'); self.assertEqual(len(Base.docs['_retirados']['r']), 3)
    def test_edicao_mais_pequena_esvazia_o_que_sobra_e_guarda_os_retirados(self):
        self.antiga('2026-11-01', [1, 2, 3, 4, 5, 6]); self.gravar(edicao('2026-12-01', [1, 2, 3, 4]))
        self.inteira('2026-12-01'); self.assertEqual(Base.docs['s02']['p'], []); self.assertEqual(self.ativos(), [f'APV-{n}' for n in (1, 2, 3, 4)])
        r = Base.docs['_retirados']['r']; self.assertEqual([(p['id'], p['retirado'], p['usos'][0]['i']) for p in r], [('APV-5', '2026-12-01', 'Pedrado'), ('APV-6', '2026-12-01', 'Pedrado')])
        # no mês seguinte um volta a ser autorizado, outro sai; a data do que já tinha saído não muda
        self.gravar(edicao('2027-01-01', [1, 2, 3, 5])); self.inteira('2027-01-01'); self.assertEqual([(p['id'], p['retirado']) for p in Base.docs['_retirados']['r']], [('APV-4', '2027-01-01'), ('APV-6', '2026-12-01')])
        self.gravar(edicao('2027-01-01', [1, 2, 3, 5])); self.assertEqual(len(Base.docs['_retirados']['r']), 2, 'repetir não muda nada')
    def test_bloco_velho_que_ja_ca_estava(self):
        self.antiga('2026-11-01', [1, 2]); Base.docs['s07'] = {'id': 's07', 'p': [prod(77)]}   # sobra de uma edição de antes desta correção
        self.gravar(edicao('2026-12-01', [1, 2])); self.inteira('2026-12-01'); self.assertEqual(Base.docs['s07']['p'], []); self.assertEqual(Base.docs['_retirados']['r'][0]['id'], 'APV-77')
    def test_outro_lado_grava_ao_mesmo_tempo(self):
        def restauro(): Base.docs['s09'] = {'id': 's09', 'p': [prod(9)], 'ed': '2026-10-01'}
        for quando in ('antes', 'depois'):
            with self.subTest(quando): self.antiga('2026-11-01', [1, 2]); setattr(Base, quando, restauro); self.gravar(edicao('2026-12-01', [1, 2])); self.inteira('2026-12-01'); self.assertEqual(self.ativos(), ['APV-1', 'APV-2'])
    def test_respostas_incompletas_nao_substituem(self):
        muitos = list(range(100, 140))
        for nome, nova in {'sem meta': edicao('2026-12-01', muitos)[:-1], 'falta um bloco': edicao('2026-12-01', muitos)[1:], 'vazia': edicao('2026-12-01', []), 'metade': edicao('2026-12-01', muitos[:20]), 'mais antiga': edicao('2026-10-01', muitos), 'sem índice': edicao('2026-12-01', muitos, indice=())}.items():
            with self.subTest(nome):
                self.antiga('2026-11-01', muitos); antes = json.dumps(Base.docs); Base.posts = []
                with self.assertRaises(SystemExit): self.gravar(nova)
                self.assertEqual((json.dumps(Base.docs), Base.posts), (antes, []))
        with mock.patch.dict(os.environ, ACEITAR_DESCIDA='true'):
            self.gravar(edicao('2026-12-01', muitos[:20])); self.assertEqual(len(self.ativos()), 20)
            with self.assertRaises(SystemExit): self.gravar(edicao('2027-01-01', []))
    def test_da_dgav_a_base(self):
        """sifito.py verdadeiro com a DGAV simulada, e o que ele escreve a ir para a base."""
        def dgav(corta=0):
            def abre(rq, timeout=0):
                f = parse_qs(rq.data.decode()); pg = int(f['page'][0])
                if 'usos_read' in rq.full_url:
                    L = [{'TipoAutProd': 'APV', 'NumAutProd': n, 'NomeCultura': 'Pereira', 'NomeInimigo': 'Pedrado', 'DesignCom': f'Produto {n}', 'SaSin': 'x', 'Funcao': 'Fungicida', 'TipoUtilDivulg1': 'Uso profissional', 'NºMaxAplic': '2', 'Concentracao': '', 'VolumeCalda': '', 'Dose': '1 kg/ha', 'IsIr': '7', 'ÉpocaAplic': '', 'Condições': '', 'ArLivreProtInt': 'A'} for n in range(1, 4)] if 'ereira' in f['filter'][0] else []
                    return io.BytesIO(json.dumps({'Data': L, 'Total': len(L)}).encode())
                L = [{'TipoAutProd': 'APV', 'NumAutProd': n, 'DesignCom': f'Produto {n}', 'SaSin': 'x'} for n in range(1, 701)]
                return io.BytesIO(json.dumps({'Data': L[(pg - 1) * 500:pg * 500][:None if pg == 1 or not corta else 0], 'Total': 700}).encode())
            return abre
        s = self.p / 'sync'; s.mkdir(); shutil.copy(SYNC / 'sifito.py', s)
        def corre(corta=0):
            with mock.patch('urllib.request.urlopen', dgav(corta)), contextlib.redirect_stdout(io.StringIO()): exec(compile((s / 'sifito.py').read_text(), 'sifito.py', 'exec'), {'__file__': str(s / 'sifito.py'), '__name__': '__main__'})
        with self.assertRaises(SystemExit): corre(1)
        self.assertFalse((s / 'batches_sifito.json').exists(), 'uma lista cortada a meio não chega a ser escrita')
        corre()
        with contextlib.redirect_stdout(io.StringIO()): supabase.gravar(str(s / 'batches_sifito.json'))
        self.assertEqual(self.ativos(), ['APV-1', 'APV-2', 'APV-3']); self.assertEqual(sum(len(d.get('x', [])) for d in Base.docs.values()), 697); self.assertEqual(len(Base.posts), 1)
    def test_so_usos_que_servem_a_pera_rocha(self):
        """Nespereira, nespereira-da-europa e nashi são outras culturas; «Pereira» numa lista e os grupos genéricos servem."""
        U = [(1, 'Nespereira', '3'), (1, 'Pereira', '21'), (2, 'Nespereira', '3'), (3, 'Nespereira-da-europa', '3'), (4, 'Pereira-nashi', '3'), (5, 'Pereira; Pereira-nashi', '28'), (6, 'Pomóideas', '9'), (7, 'Macieira, Pereira', '7'), (8, 'Pomares', '5')]
        def abre(rq, timeout=0):
            f = parse_qs(rq.data.decode(), keep_blank_values=True)['filter'][0]
            if 'usos_read' in rq.full_url:
                L = [{'TipoAutProd': 'APV', 'NumAutProd': n, 'NomeCultura': c, 'NomeInimigo': 'Mosca' if c == 'Nespereira' else 'Pedrado', 'DesignCom': f'Produto {n}', 'SaSin': 'x', 'Funcao': 'Fungicida', 'TipoUtilDivulg1': 'Uso profissional', **dict.fromkeys(('NºMaxAplic', 'Concentracao', 'VolumeCalda', 'Dose', 'ÉpocaAplic', 'Condições'), ''), 'ArLivreProtInt': 'A', 'IsIr': i} for n, c, i in U if ('ereira' in c if 'ereira' in f else f"'{c}'" in f)]
            else: L = [{'TipoAutProd': 'APV', 'NumAutProd': n, 'DesignCom': f'Produto {n}', 'SaSin': 'x'} for n in range(1, 701)]
            pg = int(parse_qs(rq.data.decode())['page'][0]); return io.BytesIO(json.dumps({'Data': L[(pg - 1) * 500:pg * 500], 'Total': len(L)}).encode())
        s = self.p / 'sync'; s.mkdir(); shutil.copy(SYNC / 'sifito.py', s)
        with mock.patch('urllib.request.urlopen', abre), contextlib.redirect_stdout(io.StringIO()): exec(compile((s / 'sifito.py').read_text(), 'sifito.py', 'exec'), {'__file__': str(s / 'sifito.py'), '__name__': '__main__'})
        D = [json.loads(f.read_text()) for f in (s / 'sifito_docs').glob('*.json')]; P = {p['id']: p for d in D for p in d.get('p', [])}; X = {x['id'] for d in D for x in d.get('x', [])}
        self.assertEqual(sorted(P), ['APV-1', 'APV-5', 'APV-6', 'APV-7', 'APV-8']); self.assertEqual([u['is'] for u in P['APV-1']['usos']], ['21']); self.assertEqual(P['APV-1']['oc'], ['Nespereira'])
        self.assertTrue({'APV-2', 'APV-3', 'APV-4'} <= X, 'continuam no índice, para se reconhecerem numa fatura')

if __name__ == '__main__': unittest.main()
