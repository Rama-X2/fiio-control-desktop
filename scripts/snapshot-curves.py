"""Resumable public FiiO curve snapshot. No fabricated detail records."""
import concurrent.futures, hashlib, json, math, pathlib, time, threading
import requests

ROOT = pathlib.Path(__file__).resolve().parents[1]
DEST = ROOT / 'resources' / 'curves'
ORIGIN = 'https://fiiocontrol.fiio.com/ucenter-api'
LOCAL = threading.local()

def fetch(url):
    for attempt in range(4):
        try:
            if not hasattr(LOCAL, 'session'):
                LOCAL.session = requests.Session()
                LOCAL.session.headers['User-Agent'] = 'FiiOControlDesktop-Snapshot/2.0'
            response = LOCAL.session.get(url, timeout=30)
            response.raise_for_status()
            return response.json()
        except Exception:
            if attempt == 3: raise
            time.sleep(2 ** attempt)

def save(path, value):
    payload = json.dumps(value, ensure_ascii=True, separators=(',', ':')).encode()
    temp = path.with_suffix('.tmp'); temp.write_bytes(payload); temp.replace(path)
    return hashlib.sha256(payload).hexdigest()

def detail(job):
    kind, item = job; item_id = item['id']; path = DEST / kind / f'{item_id}.json'
    try:
        value = json.loads(path.read_bytes()) if path.exists() else fetch(f'{ORIGIN}/{kind}/detail?id={item_id}')
        if not isinstance(value, dict) or value.get('id') != item_id: raise ValueError('invalid detail identity')
        curve = value.get('frData' if kind == 'measurement' else 'fr')
        if curve is not None and (not isinstance(curve, list) or any(not isinstance(p, list) or len(p) != 2 or any(not isinstance(n, (int, float)) or not math.isfinite(n) for n in p) for p in curve)):
            raise ValueError('invalid curve')
        digest = save(path, value)
        return {'kind': kind, 'id': item_id, 'sha256': digest, 'points': len(curve or []), 'status': 'available' if curve else 'source-unavailable'}
    except Exception as error:
        return {'kind': kind, 'id': item_id, 'status': 'download-failed', 'error': type(error).__name__}

def main():
    DEST.mkdir(parents=True, exist_ok=True); jobs = []; lists = {}
    for kind in ['measurement', 'target']:
        (DEST / kind).mkdir(exist_ok=True)
        items = fetch(f'{ORIGIN}/{kind}/simple-list')
        if not isinstance(items, list): raise ValueError('invalid catalogue')
        save(DEST / f'{kind}-list.json', items); lists[kind] = len(items); jobs.extend((kind, item) for item in items)
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        for result in pool.map(detail, jobs):
            results.append(result)
            if len(results) % 100 == 0:
                save(DEST / 'progress.json', {'completed': len(results), 'total': len(jobs), 'failed': sum(r['status'] == 'download-failed' for r in results)})
                print(f'{len(results)}/{len(jobs)}', flush=True)
    manifest = {'version': 1, 'origin': ORIGIN, 'retrievedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'counts': lists, 'records': results}
    save(DEST / 'manifest.json', manifest)
    print(json.dumps({'total': len(results), 'available': sum(r['status'] == 'available' for r in results), 'failed': sum(r['status'] == 'download-failed' for r in results)}), flush=True)

if __name__ == '__main__': main()
