# Writes <dist>/unity/Build/build.json (the WebGL file names; parallel = Decompression Fallback .unityweb files).
import json, os, sys
d = os.path.join(sys.argv[1] if len(sys.argv) > 1 else 'web/app/dist', 'unity/Build'); fs = os.listdir(d)
pick = lambda suf: next((f for f in fs if f.endswith(suf)), None)
j = {'loader': pick('.loader.js'), 'data': pick('.data.unityweb') or pick('.data.br'), 'framework': pick('.framework.js.unityweb') or pick('.framework.js.br'), 'code': pick('.wasm.unityweb') or pick('.wasm.br')}
j['parallel'] = bool(j['data'] and j['data'].endswith('.unityweb'))
# beta audit: a build version that /play appends as ?v= to every build file, so a new deploy never meets a cached copy of
# the old one (Cloudflare kept WebGL.loader.js 4 h; browsers kept the rest 1 h). It is a hash of the contents (it was names +
# sizes + mtimes): uploading the same build again keeps the version, so returning players keep the files they already have.
import hashlib
h = hashlib.sha1()
for f in sorted(x for x in fs if x != 'build.json'):
    with open(os.path.join(d, f), 'rb') as fh: h.update(f'{f}:{hashlib.sha1(fh.read()).hexdigest()}'.encode())
j['v'] = h.hexdigest()[:12]
# what this game build can do (the web lobby offers practice only where the game allows it)
extra = os.path.join(d, '../StreamingAssets/fallrush-build.json')
if os.path.exists(extra): j.update(json.load(open(extra)))
json.dump(j, open(os.path.join(d, 'build.json'), 'w')); print('build.json', j)
