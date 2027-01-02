import json, os, urllib.request, urllib.parse, datetime as d
P, T = os.environ['P'], os.environ['TOKEN']
def get(u, body=None):
    try: return json.load(urllib.request.urlopen(urllib.request.Request(u, data=body, headers={'authorization': 'Bearer ' + T, 'content-type': 'application/json'}), timeout=30))
    except urllib.error.HTTPError as e: return {'err': e.read().decode()[:300].replace(chr(10), ' ')}
now = d.datetime.now(d.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
print('RESULTS')
for m in ('artifactregistry.googleapis.com/repository/size', 'storage.googleapis.com/storage/total_bytes'):
    r = get(f'https://monitoring.googleapis.com/v3/projects/{P}/timeSeries?' + urllib.parse.urlencode([('filter', f'metric.type="{m}"'), ('interval.startTime', '2026-12-01T00:00:00Z'), ('interval.endTime', now), ('aggregation.alignmentPeriod', '86400s'), ('aggregation.perSeriesAligner', 'ALIGN_MAX'), ('aggregation.crossSeriesReducer', 'REDUCE_SUM')]))
    print(m, r.get('err') or [(p['interval']['endTime'][:10], round(float(next(iter(p['value'].values()))) / 1e6, 1)) for s in r.get('timeSeries', []) for p in s['points']] or 'no data')
for s in ('run', 'artifactregistry', 'firestore', 'cloudbuild'):
    r = get(f'https://monitoring.googleapis.com/v3/projects/{P}/metricDescriptors?' + urllib.parse.urlencode({'filter': f'metric.type = starts_with("{s}.googleapis.com/")', 'pageSize': 200}))
    print(s, r.get('err') or [x['type'].split('/', 1)[1] for x in r.get('metricDescriptors', []) if any(w in x['type'] for w in ('size', 'billable', 'storage'))])
