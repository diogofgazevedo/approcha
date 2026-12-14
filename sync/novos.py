"""Escolhe os alertas de tratamento ainda não enviados para o telemóvel.
Uso: python3 novos.py  (na pasta sync; lê alertas.json e enviados.json)
Imprime a mensagem da notificação (até 200 carateres) ou nada. Entre as 22h e as 7h (Lisboa) não imprime nada:
os alertas ficam para a primeira hora da manhã. Um alerta só se repete passados 5 dias."""
import json, os, datetime as dt
from zoneinfo import ZoneInfo
agora = dt.datetime.now(ZoneInfo('Europe/Lisbon')); hoje = agora.date()
A = json.load(open('alertas.json'))['lista']
env = json.load(open('enviados.json')) if os.path.exists('enviados.json') else {}
env = {k: v for k, v in env.items() if (hoje - dt.date.fromisoformat(v)).days <= 30}
novos = [a for a in A if a['id'] not in env or (hoje - dt.date.fromisoformat(env[a['id']])).days > 5]
if novos and 7 <= agora.hour < 22:
    novos.sort(key=lambda a: -a['n'])
    if len(novos) == 1:
        a = novos[0]; msg = f"AppRocha: {a['t']} — {a['s']}"
    else:
        msg = f"AppRocha: {len(novos)} alertas de tratamento — " + '; '.join(('⚠️ ' if a['n'] >= 2 else '') + a['t'] for a in novos)
    print(msg if len(msg) <= 200 else msg[:197] + '…')
    for a in novos: env[a['id']] = hoje.isoformat()
json.dump(env, open('enviados.json', 'w'))
