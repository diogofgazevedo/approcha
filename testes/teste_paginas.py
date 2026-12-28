"""Guardar em testes/teste_paginas.py e executar com python3 testes/teste_paginas.py.
Apenas dados inventados. Não faz pedidos à DGAV nem à base real."""
import contextlib, io, json, shutil, unittest
from unittest import mock
from urllib.parse import parse_qs
from test_catalogo import T as _Base, Base, SYNC, supabase

class PaginasDGAV(_Base):
    def simular(self, caso):
        self.antiga('2026-01-01', list(range(1,601)), por=200, indice=(601,))
        def abrir(req, timeout=0):
            q = parse_qs(req.data.decode())
            pg = int(q['page'][0])
            usos = 'usos_read' in req.full_url
            total = (600 if 'ereira' in q['filter'][0] else 0) if usos else 601
            ids = list(range(1,total+1))[(pg-1)*500:pg*500]
            if usos and total and pg==2:
                if caso == 'repetida': ids = list(range(1,501))
                if caso == 'sobreposta': ids = list(range(1,101))
                if caso == 'total_variavel': total, ids = 500, []
            dados = [dict(TipoAutProd='APV',NumAutProd=n,DesignCom=f'Produto {n}',SaSin='x',
                          NomeCultura='Pereira',NomeInimigo='Pedrado',Funcao='Fungicida',
                          TipoUtilDivulg1='Uso profissional',Concentracao='',VolumeCalda='',Dose='1 kg/ha',
                          IsIr='7',ÉpocaAplic='',Condições='',ArLivreProtInt='A',**{'NºMaxAplic':'2'}) for n in ids]
            return io.BytesIO(json.dumps({'Data': dados, 'Total': total}).encode())
        s = self.p / 'sync'
        s.mkdir()
        f = s / 'sifito.py'
        shutil.copy(SYNC / 'sifito.py',f)
        with mock.patch('urllib.request.urlopen', abrir), contextlib.redirect_stdout(io.StringIO()):
            exec(compile(f.read_text(),str(f),'exec'),{'__file__':str(f),'__name__':'__main__'})
        with contextlib.redirect_stdout(io.StringIO()):
            supabase.gravar(str(s/'batches_sifito.json'))
    def verificar(self, caso):
        rejeitada = False
        try:
            self.simular(caso)
        except SystemExit as exc:
            rejeitada = True
            print('recusa', caso, str(exc)[:160])
        print(caso, 'ativos',len(self.ativos()),'retirados',len(Base.docs.get('_retirados',{}).get('r',[])),'escritas',len(Base.posts))
        if caso == 'normal':
            self.assertFalse(rejeitada)
            self.assertEqual(len(Base.posts),1)
        else:
            self.assertEqual(len(Base.posts),0,'não gravar uma resposta inconsistente')
            self.assertTrue(rejeitada)
        self.assertEqual(len(self.ativos()),600)
    def test_normal(self): self.verificar('normal')
    def test_repetida(self): self.verificar('repetida')
    def test_sobreposta(self): self.verificar('sobreposta')
    def test_total_variavel(self): self.verificar('total_variavel')

if __name__ == '__main__':
    suite = unittest.TestSuite(PaginasDGAV('test_'+caso) for caso in ('normal','repetida','sobreposta','total_variavel'))
    raise SystemExit(not unittest.TextTestRunner().run(suite).wasSuccessful())
