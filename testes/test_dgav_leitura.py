"""Mais casos de paginação da DGAV (tudo inventado, sem rede): python3 testes/test_dgav_leitura.py
Resposta incoerente → nada é escrito nem gravado; incoerente só à primeira → recomeça a consulta e grava."""
import contextlib, io, json, shutil, unittest
from unittest import mock
from urllib.parse import parse_qs
from test_catalogo import T as _Base, Base, SYNC, supabase
linha = lambda n: {'TipoAutProd': 'APV', 'NumAutProd': n, 'DesignCom': f'Produto {n}', 'SaSin': 'x', 'NomeCultura': 'Pereira', 'NomeInimigo': 'Pedrado', 'Funcao': 'Fungicida',
    'TipoUtilDivulg1': 'Uso profissional', 'NºMaxAplic': '2', 'Concentracao': '', 'VolumeCalda': '', 'Dose': '1 kg/ha', 'IsIr': '7', 'ÉpocaAplic': '', 'Condições': '', 'ArLivreProtInt': 'A'}

class Leitura(_Base):
    def corre(self, estraga, vezes=99, usos=1200, prods=1300, iguais=()):
        """estraga(lista, pg, linhas, total) → (linhas, total) a devolver; só nas primeiras `vezes` em que mexe em alguma coisa."""
        self.antiga('2026-01-01', list(range(1, usos + 1)), por=200, indice=range(usos + 1, prods + 1)); antes = json.dumps(Base.docs); mexeu = [0]
        def abre(rq, timeout=0):
            q = parse_qs(rq.data.decode()); pg, tam = int(q['page'][0]), int(q['pageSize'][0]); u = 'usos_read' in rq.full_url
            total = (usos if 'ereira' in q['filter'][0] else 0) if u else prods; L = [linha(n) for n in range(1, total + 1)]
            if u and total:
                for n in iguais: L.insert(n + 1, linha(n))   # como na DGAV: o mesmo uso escrito duas vezes, perto
                total = len(L)
            L = L[(pg - 1) * tam:pg * tam]
            if total and tam == 500 and mexeu[0] < vezes:
                r = estraga('usos' if u else 'prods', pg, L, total)
                if r: mexeu[0] += 1; L, total = r
            return io.BytesIO(json.dumps({'Data': L, 'Total': total}).encode())
        s = self.p / 'sync'; shutil.rmtree(s, ignore_errors=True); s.mkdir(); shutil.copy(SYNC / 'sifito.py', s); f = s / 'sifito.py'; erro = None
        with mock.patch('urllib.request.urlopen', abre), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            try: exec(compile(f.read_text(), str(f), 'exec'), {'__file__': str(f), '__name__': '__main__'})
            except SystemExit as e: erro = str(e)
        if not erro:
            with contextlib.redirect_stdout(io.StringIO()): supabase.gravar(str(s / 'batches_sifito.json'))
        return erro, json.dumps(Base.docs) == antes and not Base.posts, (s / 'batches_sifito.json').exists()
    CASOS = {
        'uma linha da página anterior na seguinte': lambda q, pg, L, t: ([linha(500)] + L[1:], t) if pg == 2 else None,
        'a página seguinte começa dez linhas antes': lambda q, pg, L, t: ([linha(n) for n in range(491, 501)] + L[:-10], t) if pg == 2 else None,
        'a primeira página outra vez': lambda q, pg, L, t: ([linha(n) for n in range(1, 501)], t) if pg == 2 else None,
        'última página igual ao fim da primeira': lambda q, pg, L, t: ([linha(n) for n in range(1, len(L) + 1)], t) if pg == 3 else None,
        'página curta a meio': lambda q, pg, L, t: (L[:-1], t) if pg == 2 else None,
        'página vazia': lambda q, pg, L, t: ([], t) if pg == 3 else None,
        'página com linhas a mais': lambda q, pg, L, t: (L + [linha(9999)], t) if pg == 1 else None,
        'total desce': lambda q, pg, L, t: (L, 1000) if pg == 2 else None,
        'total sobe': lambda q, pg, L, t: (L, t + 1) if pg == 3 else None,
        'total em texto': lambda q, pg, L, t: (L, str(t)),
        'sem linhas': lambda q, pg, L, t: (None, t) if pg == 1 else None}
    def test_incoerente_mantem_o_anterior(self):
        for nome, f in self.CASOS.items():
            for alvo in ('usos', 'prods'):
                with self.subTest(nome, lista=alvo):
                    Base.posts = []; erro, igual, escreveu = self.corre(lambda q, *a: f(q, *a) if q == alvo else None)
                    self.assertIn('fica o catálogo anterior', erro or ''); self.assertTrue(igual); self.assertFalse(escreveu)
    def test_incoerente_so_uma_vez_recomeca(self):
        for nome, f in self.CASOS.items():
            with self.subTest(nome):
                Base.posts = []; erro, _, _ = self.corre(f, vezes=1); self.assertIsNone(erro); self.assertEqual(len(Base.posts), 1)
                self.assertEqual(len(self.ativos()), 1200); self.assertEqual(Base.docs['_retirados']['r'], [])
    def test_linhas_iguais_da_dgav_sao_aceites(self):
        # dentro da página, na fronteira (posições 500 e 502) e duas ao mesmo tempo
        for iguais in ((60,), (499,), (500,), (75, 499, 1000)):
            with self.subTest(iguais): Base.posts = []; erro, _, _ = self.corre(lambda *a: None, iguais=iguais); self.assertIsNone(erro); self.assertEqual(len(self.ativos()), 1200); self.assertEqual(Base.docs['_retirados']['r'], [])
    def test_linha_que_salta_de_pagina_sem_repeticao(self):
        # a lista perde a linha 1 entre a página 1 e a 2 e ganha outra no fim: o total não muda, nada se repete e a 501 perde-se
        f = lambda q, pg, L, t: ([linha(n) for n in range((pg - 1) * 500 + 2, min(pg * 500, t) + 2)], t) if pg > 1 and q == 'usos' else None
        Base.posts = []; erro, _, _ = self.corre(f, vezes=2); self.assertIsNone(erro); self.assertIn('APV-501', self.ativos()); self.assertEqual(Base.docs['_retirados']['r'], [])
    def test_listas_que_nao_concordam(self):
        falta = lambda q, pg, L, t: (L[:-1] + [linha(5000)], t) if q == 'prods' and pg == 1 else None
        Base.posts = []; erro, igual, _ = self.corre(falta); self.assertIn('fica o catálogo anterior', erro or ''); self.assertTrue(igual)
    def test_o_mesmo_numero_em_dois_produtos_nao_impede_a_atualizacao(self):
        dois = lambda q, pg, L, t: (L[:-1] + [{**linha(1300), 'DesignCom': 'Outro'}, L[-1]], t + 1) if q == 'prods' and pg == 3 else (L, t + 1) if q == 'prods' else None
        Base.posts = []; erro, _, _ = self.corre(dois); self.assertIsNone(erro); self.assertEqual(len(self.ativos()), 1200); self.assertEqual(Base.docs['_retirados']['r'], [])

if __name__ == '__main__': raise SystemExit(not unittest.TextTestRunner().run(unittest.TestSuite(map(Leitura, ('test_incoerente_mantem_o_anterior', 'test_incoerente_so_uma_vez_recomeca', 'test_linhas_iguais_da_dgav_sao_aceites', 'test_linha_que_salta_de_pagina_sem_repeticao', 'test_listas_que_nao_concordam', 'test_o_mesmo_numero_em_dois_produtos_nao_impede_a_atualizacao')))).wasSuccessful())
