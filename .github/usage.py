import json, os, urllib.request, collections, datetime as d
P, T, L = os.environ['P'], os.environ['TOKEN'], 'asia-southeast1'
def get(u):
    try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'authorization': 'Bearer ' + T}), timeout=30))
    except urllib.error.HTTPError as e: return {'err': e.read().decode()[:200]}
def pages(u, key):
    out, tok = [], ''
    while True:
        r = get(u + ('&pageToken=' + tok if tok else ''))
        if 'err' in r: print('ERR', r['err'].replace(chr(10), ' ')); return out
        out += r.get(key, []); tok = r.get('nextPageToken')
        if not tok: return out
im = pages(f'https://artifactregistry.googleapis.com/v1/projects/{P}/locations/{L}/repositories/gcf-artifacts/dockerImages?pageSize=500', 'dockerImages')
print('images', len(im), 'sum bytes (shared layers counted again)', sum(int(i.get('imageSizeBytes', 0)) for i in im))
for loc in ('global', L):
    b = pages(f'https://cloudbuild.googleapis.com/v1/projects/{P}/locations/{loc}/builds?pageSize=500', 'builds')
    m = collections.defaultdict(lambda: [0, 0.0]); f = lambda x: d.datetime.fromisoformat(x[:19])
    for x in b:
        if x.get('startTime') and x.get('finishTime'):
            k = (x['createTime'][:7], x.get('options', {}).get('machineType', 'default'), x.get('options', {}).get('pool', {}).get('name', '')); m[k][0] += 1; m[k][1] += (f(x['finishTime']) - f(x['startTime'])).total_seconds() / 60
    print('builds', loc, {str(k): (v[0], round(v[1])) for k, v in m.items()})
for b in get(f'https://storage.googleapis.com/storage/v1/b?project={P}').get('items', []):
    o = pages(f"https://storage.googleapis.com/storage/v1/b/{b['name']}/o?maxResults=1000&versions=true", 'items')
    print('bucket', b['name'].split('-516')[0], 'objects', len(o), 'bytes', sum(int(x['size']) for x in o))
