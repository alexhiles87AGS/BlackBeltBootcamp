"""Verify a local V6 media folder. Only --upload writes, using a private admin environment."""
import hashlib, json, os, re, sys
from pathlib import Path
from urllib import error, request

def check(condition, message):
    if not condition:
        raise SystemExit(message)

def verify(root):
    manifest = root / 'v1/catalogue.json'
    data = json.loads(manifest.read_bytes())
    check(data['version'] == 1 and 0 < len(data['entries']) <= 5000, 'Invalid manifest')
    sums = json.loads((root / 'checksums.json').read_bytes())
    files = {}
    ids = set()
    for entry in data['entries']:
        key, name = entry['file'], entry['id']
        check(re.fullmatch(r'v1/[a-z0-9_-]{1,96}\.mp4', key) and key == 'v1/'+name+'.mp4', 'Invalid file path')
        check(name not in ids and entry['instructions'] and entry['description'].strip(), 'Invalid entry')
        ids.add(name)
        files[key] = 'video/mp4'
        files[key[:-4]+'.jpg'] = 'image/jpeg'
    files['v1/catalogue.json'] = 'application/json'
    check(set(sums)==set(files),'Unexpected release inventory')
    for key in files:
        check(hashlib.sha256((root/key).read_bytes()).hexdigest()==sums[key], 'File mismatch '+key)
    print('Verified',len(ids),'exercises with paired posters and videos')
    return files

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def upload(root,files):
    origin=os.environ.get('SUPABASE_URL','').rstrip('/')
    key=os.environ.get('SUPABASE_SERVICE_ROLE_KEY','')
    check(re.fullmatch(r'https://[a-z0-9]{16,32}\.supabase\.co',origin) and key, 'Missing private admin configuration')
    client=request.build_opener(NoRedirect)
    bucket='exercise-library-private'
    def api(path,body=None,mime='application/json'):
        headers={'apikey':key, 'Content-Type':mime,'x-upsert':'false','Cache-Control':'max-age=0'}
        if not key.startswith('sb_secret_'):
            headers['Authorization']='Bearer '+key
        req=request.Request(origin+'/storage/v1/'+path,body,headers)
        try:
            with client.open(req, timeout=120) as r:
                return r.read()
        except error.HTTPError as e:
            raise SystemExit('Storage error '+str(e.code)+' on '+path) from None
    def private():
        b=json.loads(api('bucket/'+bucket))
        check(b.get('public') is False and b.get('id')==bucket,'Expected an existing private bucket')
    private()
    # Resume only identical uploads, never overwrite an existing release.
    existing=json.loads(api('object/list/'+bucket,b'{"prefix":"v1/","limit":1000}'))
    names={'v1/'+entry['name'] for entry in existing}
    check(len(existing)<1000 and names<=files.keys(),'Unexpected existing bucket contents')
    for path,mime in files.items():
        if path.endswith('.json'):
            private()
        raw=(root/path).read_bytes()
        if path not in names:
            api('object/'+bucket+'/'+path,raw,mime)
        check(api('object/authenticated/'+bucket+'/'+path)==raw,'Remote verification failed for '+path)
    print('Release uploaded and read back successfully')

if __name__=='__main__':
    check(len(sys.argv) in (2,3) and (len(sys.argv)==2 or sys.argv[2]=='--upload'),'Usage: python3 private-media.py FOLDER [--upload]')
    root=Path(sys.argv[1])
    files=verify(root)
    if len(sys.argv)==3:
        upload(root,files)
