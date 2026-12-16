#!/usr/bin/env python3
"""Previsão Open-Meteo para Póvoa (Cadaval) -> previsao.json (documento config/previsao da aplicação)."""
import json, os, urllib.request, datetime as dt
LAT, LON, ELEV = 39.22995, -9.05389, 128
B = os.path.dirname(os.path.abspath(__file__))
base = f"https://api.open-meteo.com/v1/forecast?latitude={LAT}&longitude={LON}&elevation={ELEV}&timezone=Europe%2FLisbon&forecast_days=7"
import time
def get(u):
    for i in range(4):
        try: return json.loads(urllib.request.urlopen(u, timeout=30).read())
        except Exception:
            if i == 3: raise
            time.sleep(3 * (i + 1))
o = get(base + "&hourly=temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,leaf_wetness_probability,shortwave_radiation"
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration,sunrise,sunset")
d, h = o['daily'], o['hourly']
doc = {'id': 'previsao', 'local': 'Póvoa (Cadaval)', 'lat': LAT, 'lon': LON, 'fonte': 'Open-Meteo (melhor modelo disponível)',
       'atualizado': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
       'd': {'time': d['time'], 'wc': d['weather_code'], 'tmax': d['temperature_2m_max'], 'tmin': d['temperature_2m_min'], 'p': d['precipitation_sum'],
             'pp': d['precipitation_probability_max'], 'w': d['wind_speed_10m_max'], 'g': d['wind_gusts_10m_max'], 'et0': d['et0_fao_evapotranspiration'],
             'sr': [x[11:] for x in d['sunrise']], 'ss': [x[11:] for x in d['sunset']]},
       'h': {'time': h['time'], 't': h['temperature_2m'], 'hr': h['relative_humidity_2m'], 'p': h['precipitation'], 'pp': h['precipitation_probability'],
             'wc': h['weather_code'], 'w': h['wind_speed_10m'], 'g': h['wind_gusts_10m'], 'lw': h['leaf_wetness_probability'], 'rad': h['shortwave_radiation']}, 'mod': {}}
try:
    m = get(base + "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&models=ecmwf_ifs025,meteofrance_seamless,icon_seamless")['daily']
    for k, n in (('ecmwf_ifs025', 'ECMWF'), ('meteofrance_seamless', 'Météo-France (AROME/ARPEGE)'), ('icon_seamless', 'DWD ICON')):
        doc['mod'][n] = {'p': m.get('precipitation_sum_' + k), 'tmax': m.get('temperature_2m_max_' + k), 'tmin': m.get('temperature_2m_min_' + k)}
except Exception as e:
    doc['modErro'] = str(e)[:200]
# ET0 de Penman-Monteith (FAO-56) dos últimos 10 dias, para o balanço hídrico (o Hargreaves só usa temperaturas)
try:
    e = get(base.replace('forecast_days=7', 'forecast_days=1') + "&past_days=10&daily=et0_fao_evapotranspiration")['daily']
    doc['e0p'] = {t: v for t, v in zip(e['time'], e['et0_fao_evapotranspiration']) if v is not None}
except Exception as ex:
    doc['e0pErro'] = str(ex)[:200]
json.dump(doc, open(os.path.join(B, 'previsao.json'), 'w'), separators=(',', ':'))
print('previsão', doc['d']['time'][0], '→', doc['d']['time'][-1], 'modelos:', list(doc['mod']))
