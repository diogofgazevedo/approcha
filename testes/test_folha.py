"""Testes locais. Não ligam à Ecowitt, ao Supabase ou a outras fontes."""
import datetime as dt
import io
import json
import os
import runpy
import shutil
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

SYNC = Path(__file__).resolve().parents[1] / 'sync'
sys.path.insert(0, str(SYNC))
from folha import LX, canais, juntar, leitura, molhada, por_hora, selecao


def timestamp(d, h, m=0):
    return str(int(dt.datetime.combine(d, dt.time(h, m), tzinfo=LX).timestamp()))


def grupo(v='0', t='1780000000'):
    return {'leaf_wetness': {'value': v, 'unit': '%', 'time': t}}


class Sensor(unittest.TestCase):
    def test_auto_canal_e_zero(self):
        for i in range(1, 9):
            info = leitura({f'leaf_ch{i}': grupo(), 'battery': {'leaf_wetness_sensor_ch1': 1.4}})
            self.assertEqual((info['canal'], info['valor']), (i, 0))
        self.assertEqual(canais({'leaf_ch3': ['leaf_wetness'], 'leaf_ch9': grupo()}), [3])
        self.assertIsNone(leitura({'leaf_ch2': {'battery': 1.3}})['canal'])

    def test_nao_misturar_ou_trocar_sensores(self):
        rt = {'leaf_ch2': grupo('13'), 'leaf_ch5': grupo('93')}
        self.assertEqual(leitura(rt), {'canal': None, 'manual': False, 'canais': [2, 5]})
        self.assertEqual(leitura(rt, 5)['valor'], 93)
        self.assertNotIn('valor', leitura(rt, 4))
        self.assertEqual(selecao([8, 8])['canal'], 8)

    def test_ausencia_e_valores_invalidos(self):
        for v in [None, '-', '', 'NaN', 'inf', True, -1, 101]:
            self.assertNotIn('valor', leitura({'leaf_ch2': grupo(v)}))
        self.assertNotIn('valor', leitura({'leaf_ch3': grupo('90', 'sem hora')}))
        self.assertNotIn('valor', leitura({'leaf_ch1': {'leaf_wetness': {'time': 1780000000, 'value': 2, 'unit': 'V'}}}))

    def test_maximo_por_hora_e_meia_noite_de_lisboa(self):
        dia = dt.date(2026, 6, 4)
        brutos = {timestamp(dia, 0): '0', timestamp(dia, 2): '18', timestamp(dia, 2, 5): '31',
                  timestamp(dia, 3): '-', timestamp(dia, 4): '101', 'x': '88',
                  timestamp(dia - dt.timedelta(days=1), 23, 55): 35}
        self.assertEqual(por_hora({'leaf_ch5': {'leaf_wetness': {'list': brutos}}}, 5, dia), {0: 0, 2: 31})

    def test_canal_1_historico_nao_e_reatribuido(self):
        antigo = {'h': [{'h': 0, 'w': 13}], 'folha': 1}
        h = juntar({'h': [{'h': 0, 't': 12}]}, {0: 80}, 4, antigo)['h'][0]
        self.assertEqual((h['w'], h['wCh']), (13, 1))

    def test_mesma_regra_da_app(self):
        for w, hr, p, esperado in [(0, 100, 0, False), (14.9, 99, 0, False), (15, 20, 0, True),
                                    (None, 90, 0, True), (None, 89, .19, False), (0, 20, .2, True),
                                    (110, 30, 0, False), (-1, 90, 0, True)]:
            self.assertEqual(molhada({'w': w, 'hr': hr, 'p': p}), esperado)

    def test_conservar_dados_na_retificacao(self):
        old = {'h': [{'h': 0, 'w': 0, 'wCh': 5}, {'h': 1, 'w': 83, 'wCh': 5}, None]}
        novo = {'h': [{'h': 0, 'hr': 99}, None, {'h': 2, 'hr': 40}]}
        r = juntar(novo, {0: 55, 2: 18}, 6, old)
        self.assertEqual([(h['w'], h['wCh']) for h in r['h']], [(0, 5), (83, 5), (18, 6)])
        self.assertEqual(r['molh'], 2)
        self.assertEqual(juntar(r, {1: 18}, 5), r)
        self.assertNotIn('w', novo['h'][0])


class Tarefa(unittest.TestCase):
    def setUp(self):
        pasta = tempfile.TemporaryDirectory()
        self.addCleanup(pasta.cleanup)
        self.root = Path(pasta.name)
        (self.root / 'db').mkdir()
        for f in ('agora.py', 'sync.py', 'folha.py'):
            shutil.copyfile(SYNC / f, self.root / f)
        self.dump = self.root / 'db' / 'meteo.jsonl'
        self.dia = dt.datetime.now(LX).date()
        self.mac = []
        self.pedidos = []
        self.parcial = False

    def responder(self, url, **kwargs):
        u = urlparse(url)
        self.assertEqual(u.hostname, 'api.ecowitt.net')
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if q['mac'] not in self.mac:
            self.mac.append(q['mac'])
        primeira = self.mac.index(q['mac']) == 0
        self.pedidos.append((u.path, primeira, q.get('call_back', '')))
        if u.path.endswith('/real_time'):
            t = timestamp(self.dia, 0)
            d = {'outdoor': {'temperature': {'value': '14', 'time': t}}, 'leaf_ch4': grupo('0', t)}
            if not primeira:
                d['leaf_ch8'] = grupo('75', t)
        elif u.path.endswith('/callbacks'):
            d = {'leaf_ch4': ['leaf_wetness']} if primeira else {}
        else:
            dia = dt.date.fromisoformat(q['start_date'][:10])
            t, t1 = timestamp(dia, 0), timestamp(dia, 0, 5)
            d = {'outdoor': {'temperature': {'list': {t: 13, t1: 15}}, 'humidity': {'list': {t: 95}}}}
            if not self.parcial:
                for n, valor in [(4, '0'), (8, '75')]:
                    if f'leaf_ch{n}' in q['call_back']:
                        d[f'leaf_ch{n}'] = {'leaf_wetness': {'list': {t: valor}}}
        return io.BytesIO(json.dumps({'code': 0, 'data': d}).encode())

    def executar(self, script, **env):
        argv = [str(self.root / script), str(self.dump), '0']
        with patch.dict(os.environ, {'EC_APP': 'teste', 'EC_KEY': 'teste', 'SEM_ERA5': '1', **env}, clear=True), \
             patch.object(sys, 'argv', argv), patch('time.sleep'), patch('urllib.request.urlopen', self.responder), \
             redirect_stdout(io.StringIO()):
            return runpy.run_path(argv[0], run_name='__main__')

    def test_duas_estacoes_canal_automatico_escolha_e_falha_temporaria(self):
        self.executar('agora.py')
        a = json.loads((self.root / 'agora.json').read_text())
        self.assertEqual(a['ILAMAS7']['folha']['valor'], 0)
        self.assertEqual(a['ILAMAS22']['folha']['canais'], [4, 8])
        self.assertNotIn('valor', a['ILAMAS22']['folha'])
        canais_env = json.dumps({st: a[st]['folha']['canais'] for st in ('ILAMAS7', 'ILAMAS22')})
        r = self.executar('sync.py', FOLHA_CANAIS=canais_env)
        self.assertEqual(r['atual']('ILAMAS7', self.dia)['molh'], 0)
        self.assertNotIn('w', r['atual']('ILAMAS22', self.dia)['h'][0])
        self.assertFalse(any('leaf_ch' in q for _, primeira, q in self.pedidos if not primeira))
        (self.root / 'db' / 'estacoes.jsonl').write_text(json.dumps({'id': 'ILAMAS22', 'data': {'canalFolha': 8}}))
        self.executar('agora.py')
        a = json.loads((self.root / 'agora.json').read_text())
        self.assertEqual(a['ILAMAS22']['folha']['valor'], 75)
        r = self.executar('sync.py', FOLHA_CANAIS=canais_env)
        x = r['atual']('ILAMAS22', self.dia)
        self.assertEqual((x['h'][0]['w'], x['h'][0]['wCh'], x['molh']), (75, 8, 1))
        self.assertEqual(r['status']['ILAMAS22']['folha']['horasHoje'], 1)
        self.dump.write_text(''.join(json.dumps({'id': mid, 'data': doc})+'\n' for mid, doc in r['months'].items()))
        self.parcial = True
        r = self.executar('sync.py', FOLHA_CANAIS=canais_env)
        self.assertEqual(r['atual']('ILAMAS22', self.dia)['h'][0]['w'], 75)
        self.assertEqual(r['atual']('ILAMAS7', self.dia)['h'][0]['w'], 0)
        wu = {'h': [{'h': 0, 't': 11, 'hr': 89, 'p': 0}] + [None]*23}
        corrigido = r['retificar'](x, wu)
        self.assertEqual((corrigido['h'][0]['t'], corrigido['h'][0]['w'], corrigido['molh']), (11, 75, 1))

    def test_completar_dia_parcial_antes_da_janela_ecowitt(self):
        r = self.executar('sync.py')
        d = self.dia - dt.timedelta(days=9)
        horas = [{'h': 0, 't': 11, 'hr': 98, 'p': 0}, {'h': 1, 't': 12, 'hr': 60, 'w': 68, 'wCh': 4, 'p': 0}]
        r['put']('ILAMAS7', d, {'h': horas, 'folha': 1, 'fonte': 'Weather Underground', 'molh': 2})
        with patch('time.sleep'), patch('urllib.request.urlopen', self.responder):
            r['folha_fill']('ILAMAS7')
        rec = r['atual']('ILAMAS7', d)
        self.assertEqual([x['w'] for x in rec['h']], [0, 68])
        self.assertEqual(rec['molh'], 1)
        self.assertEqual(rec['fonte'], 'Weather Underground')

    def test_descoberta_sem_tempo_atual(self):
        r = self.executar('sync.py')
        self.assertEqual(r['sensores']['ILAMAS7']['canal'], 4)
        self.assertIsNone(r['sensores']['ILAMAS22']['canal'])
        self.assertEqual(r['atual']('ILAMAS22', self.dia)['molh'], 1)
        self.assertFalse(any('leaf_ch1' in q for _, _, q in self.pedidos))


if __name__ == '__main__':
    unittest.main()
