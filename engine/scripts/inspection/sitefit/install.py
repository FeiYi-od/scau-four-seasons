# SPDX-License-Identifier: MIT
"""Install a baked site layer into a staging tree. No base asset replacement."""
from pathlib import Path
from hashlib import sha256
import gzip,json,struct,argparse

def install(folder,dst):
    path=dst/'content/campus/atlas.json'
    a=json.loads(path.read_bytes())
    ref=json.loads((folder/'report.json').read_bytes())['file']
    name='campus/sitefit.bin.gz'
    data=(folder/Path(name).name).read_bytes()
    if ref!={'path':name,'bytes':len(data),'sha256':sha256(data).hexdigest()}:raise ValueError('Artifact changed')
    blob=gzip.decompress(data);size=struct.unpack_from('<I',blob)[0];header=json.loads(blob[4:4+size])
    if any(header[k]!=a[k]['sha256']for k in ['geometry','contact']):raise ValueError('Different atlas')
    if header['fit']['roadbed']!=next(r['sha256']for r in a['layers']if r['path']=='campus/roadbed.bin.gz'):raise ValueError('Different road grade')
    active=dst/'public'/name
    prev=next((r for r in a['layers']if r['path']==name),None)
    if active.exists() and (not prev or sha256(active.read_bytes()).hexdigest()!=prev['sha256']):
        raise ValueError('Local untracked site layer')
    if prev is None:a['layers'].append(ref)
    else:prev.update(ref)
    active.write_bytes(data)
    path.write_text(json.dumps(a,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('artifact',type=Path);p.add_argument('stage',type=Path)
    a=p.parse_args()
    install(a.artifact,a.stage)
