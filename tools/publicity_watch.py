"""Read-only due-edition audit with optional bounded recovery from published history."""
import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path
from zoneinfo import ZoneInfo
from publicity.generate import ROOT, DOMAINS, edition, freeze
from tools.verify_publicity_schedule import expected_ids

KST=ZoneInfo("Asia/Seoul")

def due_dates(now):
    today=now.date()
    dates={today-dt.timedelta(days=i) for i in range(14)}
    dates.add(dt.date(2026,12,25)) # outstanding incident, retained until recovered
    return sorted(d for d in dates if d>=dt.date(2026,10,16) and d.weekday() in (0,2,4)
                  and (d<today or (d==today and now.time()>=dt.time(12))))

def visible_ids():
    cfg=json.loads(re.search(r'=(.*);',(ROOT/'site/publicity-config.js').read_text()).group(1))
    headers=['-H','apikey: '+cfg['key']]
    if cfg['key'].startswith('eyJ'):
        headers+=['-H','Authorization: Bearer '+cfg['key']]
    # Query scheduled dates for the bounded window, plus the outstanding incident.
    expected=[article for day in due_dates(dt.datetime.now(KST)) for article in expected_ids(day)]
    if not expected:
        return set()
    url=cfg['url']+'/rest/v1/bridge_publicity_articles?select=id&is_example=eq.false&id=in.('+','.join(expected)+')'
    raw=subprocess.run(['curl','--fail','--silent','--show-error','--max-time','15',*headers,url],capture_output=True,check=True)
    return {row['id'] for row in json.loads(raw.stdout)}

def missing_editions(now, visible):
    return [(day, set(expected_ids(day))-visible) for day in due_dates(now)
            if set(expected_ids(day))-visible]

def recoverable(history, day):
    snapshot,_=freeze(history,edition(day))
    through=snapshot['period_through']
    return all(len({r['external_id'] for r in snapshot['rows']
                   if r['domain']==domain and r['as_of_date']==through})==100 for domain in DOMAINS)

def main():
    now=dt.datetime.now(KST)
    visible=visible_ids()
    missing=missing_editions(now,visible)
    if '--repair' in sys.argv and missing:
        history=json.loads((ROOT/'site/data/history.json').read_text())
        # Never replace a partially published batch or infer a missing observation.
        # At most one generation attempt per invocation, newest eligible first.
        for day, ids in reversed(missing):
            if ids!=set(expected_ids(day)):
                print(f'{day}: partial batch, manual review required',flush=True)
                continue
            try:
                if not recoverable(history,day):
                    print(f'{day}: incomplete T100 inputs, held',flush=True)
                    continue
            except ValueError as exc:
                print(f'{day}: {exc}',flush=True)
                continue
            subprocess.run([sys.executable,'-m','publicity.generate','--date',day.isoformat()],check=True,timeout=120)
            break
        visible=visible_ids()
    remaining=missing_editions(now,visible)
    report={'checked_at':now.isoformat(),'missing':{str(day):sorted(ids) for day,ids in remaining},'status':'degraded' if remaining else 'healthy'}
    print(json.dumps(report),flush=True)
    Path('publicity-watch.json').write_text(json.dumps(report),encoding='utf-8')
    return 1 if remaining else 0

if __name__=='__main__':
    raise SystemExit(main())
