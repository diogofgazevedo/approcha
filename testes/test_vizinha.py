"""Horas em falta: própria estação > vizinha > ERA5 (sync/sync.py). Sem rede: python3 testes/test_vizinha.py
Repete a paragem real de 19 a 22-12-2026 e a passagem do tempo, com a base a guardar o resultado de cada passagem."""
import datetime as dt, io, json, os, runpy, shutil, sys, tempfile, unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse
from zoneinfo import ZoneInfo
SYNC = Path(__file__).resolve().parent.parent / 'sync'; sys.path.insert(0, str(SYNC))
LX = ZoneInfo('Europe/Lisbon'); MAC = {'BC:FF:4D:0F:BA:92': 'ILAMAS7', '50:02:91:47:92:4F': 'ILAMAS22'}
D = lambda s: dt.datetime.fromisoformat(s).replace(tzinfo=LX)
REAL = dt.datetime

class T(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory(); self.addCleanup(t.cleanup); self.r = Path(t.name); (self.r / 'db').mkdir()
        for f in ('sync.py', 'folha.py'): shutil.copy(SYNC / f, self.r)
        self.dump = self.r / 'db/meteo.jsonl'; self.dump.write_text('')
        self.fora = {'ILAMAS7': [('2026-12-19T06:50', '2026-12-22T09:40')], 'ILAMAS22': [('2026-12-19T06:50', '2026-12-19T10:45')]}
        self.wu_ok = self.era_ok = False; self.eras = 0
    def mede(self, st, t): return t < self.agora and not any(D(a) <= t < D(b) for a, b in self.fora[st])
    def valores(self, st, t):
        # chuva do dia: 0,1 mm por cada 5 min das 0h às 6h; a ILAMAS7 volta a 22-12 com 12 mm já contados
        n = min(t.hour * 12 + t.minute // 5, 72) * .1
        if st == 'ILAMAS7' and t >= D('2026-12-22T09:40') and t.day == 22: n = 12.0
        return (10 if st == 'ILAMAS7' else 5) + t.hour / 10, 80 if st == 'ILAMAS7' else 95, round(n, 2)
    def url(self, url, timeout=None):
        u = urlparse(url); q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if 'ecowitt' in u.hostname:
            st = MAC[q['mac']]; d0 = D(q['start_date'].replace(' ', 'T')); c = {k: {} for k in 'thrv'}; w = {}
            for i in range(288):
                t = d0 + dt.timedelta(minutes=5 * i)
                if not self.mede(st, t): continue
                a, b, r = self.valores(st, t); k = str(int(t.timestamp())); c['t'][k], c['h'][k], c['r'][k], c['v'][k] = a, b, r, 7; w[k] = 40
            o = {'outdoor': {'temperature': {'list': c['t']}, 'humidity': {'list': c['h']}}, 'rainfall': {'daily': {'list': c['r']}}, 'wind': {'wind_speed': {'list': c['v']}}, 'solar_and_uvi': {'solar': {'list': c['v']}}}
            if 'leaf_ch1' in q['call_back']: o['leaf_ch1'] = {'leaf_wetness': {'unit': '%', 'list': w}}
            x = {'code': 0, 'data': o if c['t'] else []}
        elif 'weather.com' in u.hostname:
            st = q['stationId']; d0 = D(f"{q['date'][:4]}-{q['date'][4:6]}-{q['date'][6:]}"); obs = []
            for hh in range(24):
                ts = [t for i in range(12) if self.mede(st, t := d0 + dt.timedelta(hours=hh, minutes=5 * i))]
                if ts and self.wu_ok:
                    a, b, r = self.valores(st, ts[-1]); obs.append({'obsTimeLocal': f'{ts[-1]:%Y-%m-%d %H:%M:%S}', 'humidityAvg': b, 'imperial': {'tempAvg': a * 9 / 5 + 32, 'precipTotal': r / 25.4, 'windspeedAvg': 4}})
            x = {'observations': obs}
        else:
            self.eras += 1; a, b = (dt.date.fromisoformat(q[k]) for k in ('start_date', 'end_date')); H = [f'{a + dt.timedelta(days=i)}T{h:02}:00' for i in range((b - a).days + 1) for h in range(24)]
            if not self.era_ok: raise OSError
            x = {'hourly': {'time': H, **{k: [v] * len(H) for k, v in dict(temperature_2m=7, relative_humidity_2m=70, precipitation=0, wind_speed_10m=5, shortwave_radiation=1).items()}}}
        return io.BytesIO(json.dumps(x).encode())
    def passa(self, quando):
        self.agora = D(quando)
        class Hora(REAL):
            @classmethod
            def now(c, tz=None): return self.agora.astimezone(tz)
        with patch.dict(os.environ, {'EC_APP': 'a', 'EC_KEY': 'b', 'WU_KEY': 'c', 'FOLHA_CANAIS': '{"ILAMAS7":[],"ILAMAS22":[1]}', 'ERA5_DESDE': '2026-12-15', **({} if self.era_ok else {'SEM_ERA5': '1'})}, clear=True), patch.object(sys, 'argv', ['sync.py', str(self.dump), '55']), \
             patch('time.sleep'), patch('urllib.request.urlopen', self.url), patch('datetime.datetime', Hora), redirect_stdout(io.StringIO()):
            g = runpy.run_path(str(self.r / 'sync.py'), run_name='__main__')
        self.assertEqual([e for e in g['errors']], [])
        # a base substitui o documento do mês pelo mesmo id, como o Supabase
        B = {o['id']: o for o in map(json.loads, self.dump.read_text().splitlines())}
        for f in (self.r / 'months').glob('*.json'): B[f.stem] = {'id': f.stem, 'data': json.loads(f.read_text())}
        self.dump.write_text(''.join(json.dumps(o) + '\n' for o in B.values())); self.B = B; return g
    def dia(self, st, d): return self.B[f'{st}_2026-12']['data']['dias'].get(f'2026-12-{d}')
    def origem(self, st, d): return ''.join('.' if not x else 'v' if x.get('viz') else 'e' if x.get('e') else 'P' for x in self.dia(st, d)['h'])

    def test_paragem_real(self):
        self.passa('2026-12-22T10:20')
        self.assertEqual(self.origem('ILAMAS7', 19), 'P' * 7 + '...' + 'v' * 14); self.assertEqual(self.origem('ILAMAS7', 20), 'v' * 24)
        self.assertEqual(self.origem('ILAMAS22', 19), 'P' * 7 + '...' + 'P' * 14); self.assertEqual(self.origem('ILAMAS7', 22), 'v' * 9 + 'PP' + '.' * 13)
        a, b = self.dia('ILAMAS7', 20), self.dia('ILAMAS22', 20)
        self.assertEqual((a['viz'], a['chuva'], a['tmed'], a['molh']), (24, b['chuva'], b['tmed'], 24)); self.assertEqual(a['fonte'], 'MeteoPóvoa II (estação vizinha)')
        self.assertFalse(any('w' in x for x in a['h'])); self.assertTrue(all('rad' in x and 'v' in x for x in a['h']))   # a folha é de um sensor de outro sítio
        h9 = self.dia('ILAMAS7', 22)['h'][9]; self.assertEqual((h9['p'], h9['pac'], h9['pviz'], h9['t']), (0, 12.0, 'ILAMAS22', 10.9))
        self.assertEqual(self.dia('ILAMAS7', 22)['chuva'], self.dia('ILAMAS22', 22)['chuva'])
        self.assertEqual(self.dia('ILAMAS7', 22)['fonte'], 'Ecowitt + MeteoPóvoa II (estação vizinha)')
        self.assertIsNone(self.B['ILAMAS7_2026-12']['data']['auditoria']['2026-12-20']['antes'])
    def test_corrige_o_que_ja_estava_gravado_e_guarda_o_original(self):
        velho = {'h': [None] * 9 + [{'h': 9, 't': 12.3, 'hr': 99, 'p': 12.0}] + [None] * 14, 'chuva': 12.0, 'fonte': 'Ecowitt'}
        self.dump.write_text(json.dumps({'id': 'ILAMAS7_2026-12', 'data': {'id': 'ILAMAS7_2026-12', 'est': 'ILAMAS7', 'mes': '2026-12', 'dias': {'2026-12-22': velho}, 'ecvazios': ['2026-12-20']}}) + '\n')
        self.passa('2026-12-22T10:20'); self.passa('2026-12-22T11:20')
        self.assertEqual(self.dia('ILAMAS7', 22)['h'][9]['p'], 0); self.assertEqual(self.B['ILAMAS7_2026-12']['data']['auditoria']['2026-12-22']['antes'], velho)
        self.assertEqual(self.origem('ILAMAS7', 20), 'v' * 24)
    def test_repetir_nao_muda_nada(self):
        self.passa('2026-12-22T10:20'); f = lambda: {k: v['data']['dias'] for k, v in self.B.items() if '2026-12' in k}; a = f(); self.passa('2026-12-22T10:50'); self.assertEqual(a, f())
    def test_era5_so_onde_faltam_as_duas_e_nao_se_perde(self):
        self.passa('2026-12-22T10:20'); self.era_ok = True; self.wu_ok = True; self.passa('2026-12-25T10:20')
        self.assertEqual(self.origem('ILAMAS7', 19), 'P' * 7 + 'eee' + 'v' * 14); self.assertEqual(self.origem('ILAMAS22', 19), 'P' * 7 + 'eee' + 'P' * 14)
        self.assertEqual(self.dia('ILAMAS7', 19)['era5'], 3); self.assertEqual(self.dia('ILAMAS7', 19)['fonte'], 'Ecowitt + MeteoPóvoa II (estação vizinha) + ERA5')
        n = self.eras; self.passa('2026-12-25T11:20'); self.assertEqual(self.eras, n, 'não volta a pedir o que já tem')
        for q in ('2026-12-28T10:20', '2026-12-31T10:20', '2027-01-03T10:20'): self.passa(q)   # os dias passam da Ecowitt para a WU
        self.assertEqual(self.origem('ILAMAS7', 19), 'P' * 7 + 'eee' + 'v' * 14); self.assertEqual(self.origem('ILAMAS7', 21), 'v' * 24); self.assertEqual(self.origem('ILAMAS7', 22), 'v' * 9 + 'P' * 15)
        x = self.dia('ILAMAS7', 22); self.assertIn('Weather Underground', x['fonte']); self.assertEqual((x['h'][9]['p'], x['h'][9]['pac']), (0, 12.0)); self.assertEqual(self.dia('ILAMAS7', 18)['fonte'], 'Weather Underground')
        self.assertEqual(self.dia('ILAMAS22', 20)['h'][5]['w'], 40)
    def test_a_propria_manda_sempre(self):
        self.passa('2026-12-22T10:20'); self.fora['ILAMAS7'] = [('2026-12-20T00:00', '2026-12-21T00:00')]   # apareceram medições de 19 e 21
        self.passa('2026-12-22T11:20'); self.assertEqual(self.origem('ILAMAS7', 21), 'P' * 24); self.assertEqual(self.origem('ILAMAS7', 19), 'P' * 7 + 'P' * 17); self.assertEqual(self.origem('ILAMAS7', 20), 'v' * 24); self.assertNotIn('viz', self.dia('ILAMAS7', 21))
    def test_interrupcao_futura_da_outra_estacao(self):
        self.fora = {'ILAMAS7': [], 'ILAMAS22': [('2027-01-10T08:00', '2027-01-10T14:00')]}
        self.passa('2027-01-10T12:30'); d = self.B['ILAMAS22_2027-01']['data']['dias']['2027-01-10']; self.assertEqual([bool(x and x.get('viz')) for x in d['h'][:13]], [False] * 8 + [True] * 4 + [False]); self.assertEqual(d['h'][3]['w'], 40)
        self.passa('2027-01-10T16:30'); d = self.B['ILAMAS22_2027-01']['data']['dias']['2027-01-10']; self.assertEqual(sum(1 for x in d['h'] if x and x.get('viz')), 6); self.assertFalse(d['h'][14].get('viz'))

unittest.main()
