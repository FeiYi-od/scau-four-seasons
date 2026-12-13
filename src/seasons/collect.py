# SPDX-License-Identifier: MIT
import urllib.request as u,hashlib,json,pathlib as p,concurrent.futures as cf, time,sys
base=p.Path(__file__).parent
def fetch(url,path,hash=None):
 path=base/path
 path.parent.mkdir(exist_ok=True,parents=True)
 if path.exists() and (not hash or hashlib.md5(path.read_bytes()).hexdigest()==hash):return path
 for i in range(3):
  try:
   req=u.Request(url,headers={'User-Agent':'SCAUCampusArt/1.0 (local Blender study)'})
   with u.urlopen(req,timeout=60) as resp:data=resp.read()
   if hash and hashlib.md5(data).hexdigest()!=hash:raise ValueError('hash mismatch')
   path.write_bytes(data);return path
  except Exception as e:print(url,e,flush=True);time.sleep(1+2*i)
def get(name):
 return json.load(open(fetch('https://api.polyhaven.com/files/'+name,'catalog/'+name+'.json')))
if __name__=='__main__':
 with cf.ThreadPoolExecutor(max_workers=5) as ex:
  for n,r in zip(sys.argv[1:],ex.map(get,sys.argv[1:])):
   print(n,list(r)[:12])
