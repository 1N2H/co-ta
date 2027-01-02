import json, os, urllib.request, urllib.parse, datetime as d
P, T = os.environ['P'], os.environ['TOKEN']
now = d.datetime.now(d.timezone.utc).replace(microsecond=0)
def q(metric, start, end, secs, align, group=(), reduce='REDUCE_SUM'):
    a = [('filter', f'metric.type="{metric}"'), ('interval.startTime', start.isoformat().replace('+00:00','Z')), ('interval.endTime', end.isoformat().replace('+00:00','Z')),
         ('aggregation.alignmentPeriod', f'{secs}s'), ('aggregation.perSeriesAligner', align), ('aggregation.crossSeriesReducer', reduce), ('pageSize', '5000')] + [('aggregation.groupByFields', g) for g in group]
    r = urllib.request.Request(f'https://monitoring.googleapis.com/v3/projects/{P}/timeSeries?' + urllib.parse.urlencode(a), headers={'authorization': 'Bearer ' + T})
    try: return json.load(urllib.request.urlopen(r, timeout=40)).get('timeSeries', [])
    except urllib.error.HTTPError as e: return 'ERR ' + e.read().decode()[:160].replace('\n', ' ')
val = lambda p: float(next(iter(p['value'].values())))
DAY = 86400
# whole days back to 2026-12-01
midnight = now.replace(hour=0, minute=0, second=0)
def daily(m, align='ALIGN_SUM', group=()):
    out = {}
    s = q(m, d.datetime(2026, 12, 1, tzinfo=d.timezone.utc), midnight, DAY, align, group)
    if isinstance(s, str): return s
    t = q(m, midnight, now, max(60, int((now - midnight).total_seconds()) // 60 * 60), align, group)
    for part, x in (('d', s), ('t', t if isinstance(t, list) else [])):
        for ts in x:
            k = ','.join([*ts.get('resource', {}).get('labels', {}).values(), *ts.get('metric', {}).get('labels', {}).values()])
            k = k.replace(P, '').strip(',')
            for p in ts['points']:
                e = d.datetime.fromisoformat(p['interval']['endTime'].replace('Z', '+00:00'))
                day = (e - d.timedelta(seconds=1)).date().isoformat()
                out.setdefault(k, {}); out[k][day] = out[k].get(day, 0) + val(p)
    return out
def show(name, m, **k):
    r = daily(m, **k)
    if isinstance(r, str): print(f'{name}: {r}'); return
    if not r: print(f'{name}: no data'); return
    for key, v in sorted(r.items()):
        dec = sum(x for a, x in v.items() if a < '2027'); jan = sum(x for a, x in v.items() if a >= '2027'); top = max(v, key=v.get)
        print(f'{name} [{key}]: dec={dec:.0f} jan={jan:.0f} max_day={v[top]:.0f} on {top} last={list(sorted(v.items()))[-3:]}')
R = ['resource.label.service_name']
print('## daily usage, UTC days, since 2026-12-01')
show('run requests', 'run.googleapis.com/request_count', group=R)
show('run requests ALL', 'run.googleapis.com/request_count')
show('run cpu-seconds', 'run.googleapis.com/container/cpu/allocation_time')
show('run GiB-seconds', 'run.googleapis.com/container/memory/allocation_time')
show('run billable seconds', 'run.googleapis.com/container/billable_instance_time', group=R)
show('run sent bytes', 'run.googleapis.com/container/network/sent_bytes_count', group=['metric.label.kind'])
show('firestore reads', 'firestore.googleapis.com/document/read_count')
show('firestore writes', 'firestore.googleapis.com/document/write_count')
show('firestore deletes', 'firestore.googleapis.com/document/delete_count')
show('hosting sent bytes', 'firebasehosting.googleapis.com/network/sent_bytes_count')
show('builds', 'cloudbuild.googleapis.com/builds/count' )
show('api calls', 'serviceruntime.googleapis.com/api/request_count', group=['resource.label.service'])
print('## stored now (bytes)')
for n, m, g in [('firestore', 'firestore.googleapis.com/storage/data_and_index_storage_bytes', []), ('hosting', 'firebasehosting.googleapis.com/storage/total_bytes', []),
                ('buckets', 'storage.googleapis.com/storage/total_bytes', ['resource.label.bucket_name']), ('logs this month', 'logging.googleapis.com/billing/monthly_bytes_ingested', [])]:
    s = q(m, now - d.timedelta(days=3), now, 3 * DAY, 'ALIGN_MAX', g)
    print(n, s if isinstance(s, str) else [(ts.get('resource', {}).get('labels', {}).get('bucket_name', ''), round(val(ts['points'][0]))) for ts in s] or 'no data')
