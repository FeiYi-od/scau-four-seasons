# SPDX-License-Identifier: MIT
from collect import *
import re,subprocess
def fetch(url,k):
 dest=base/k
 if dest.exists():return dest
 if subprocess.run(['curl','--max-time','22','--retry','1','-fsSL',url,'-o',str(dest)]).returncode==0:return dest
names='chinese-man-in-casual-clothes chinese-woman-in-casual-clothes korean-man-in-casual-clothes korean-woman-in-casual-clothes japanese-woman-in-casual-clothes student-with-backpack tourist-with-camera young-man-in-white-t-shirt young-woman-in-white-t-shirt woman-in-jeans man-in-polo-shirt woman-in-summer-dress man-in-shorts woman-in-streetwear'.split()
# Cached models keep their original verified source, even when a page lists several files.
manifest=base/'assets/people/manifest.json'
previous={row['name']:row for row in json.loads(manifest.read_text())} if manifest.exists() else {}
def obtain(n):
 saved=base/'assets/people'/(n+'.glb')
 if saved.exists():
  if n not in previous or hashlib.sha256(saved.read_bytes()).hexdigest()!=previous[n]['sha256']:
   raise ValueError(f'{n}: local GLB does not match the existing manifest')
  return previous[n]
 page='https://mint.gg/free-3d-models/'+n
 f=fetch(page,'catalog/'+n+'.html')
 if not f:return
 src=f.read_text()
 if 'CC0' not in src:return
 hits=re.findall(r'https://cdn.mint.gg/owned-artifacts/[0-9a-f]{64}',src)
 if not hits:return print('no',n)
 for url in list(dict.fromkeys(hits))[:3]:
  dest=fetch(url,'assets/people/'+n+'.glb')
  if not dest:return
  if dest.read_bytes()[:4]==b'glTF':
   print(n,dest.stat().st_size,flush=True)
   return dict(name=n,page=page,file=url,license='CC0',sha256=hashlib.sha256(dest.read_bytes()).hexdigest())
  dest.rename(base/'catalog'/(n+url[-8:]))
with cf.ThreadPoolExecutor(max_workers=4) as ex:data=list(ex.map(obtain,names))
fresh=[o for o in data if o]
if not manifest.exists():manifest.write_text(json.dumps(fresh,indent=2))
elif fresh!=list(previous.values()):
 import time
 target=manifest.with_name('manifest.recheck.'+str(time.time_ns())+'.json')
 target.write_text(json.dumps(fresh,indent=2))
 print('Saved',target)
