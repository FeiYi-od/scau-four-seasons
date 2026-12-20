# SPDX-License-Identifier: MIT
"""Versioned, metre-space import of the two South district authors' sources."""
from dataclasses import dataclass
from pathlib import Path
from hashlib import sha256
from collections import Counter
import sys
import json
import numpy as np

SCRIPTS=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(SCRIPTS),str(SCRIPTS/'campus')]
from common import DATUM
from inspection.eastlab.model import raw

PIN={
    'south-linfeng.json':'265d5880b8436178fe3100e36c6d727143b4090eed55f79bf338c60aad65dfdf',
    'arbgate.py':'deec59d20bf84807c07e67ef0fe3fe428c476ee5e63731f91cbbf9a7790a0cd1',
    'arbgate_lettering.json':'e83d9fa1378d8928534077a61dc4bfa513c5aea1307f356834bc3a87021a278d',
    'arbgate.json':'757ee4415c23f6128ae11b101bb2ab913bcc9155459443dcc9268dcb618b5e66',
    'scene.py':'62e77989161f3ed2d0bd9675da5fd9950e8af59608e261a6f664c5ee6a7a5a85'
}

def verify(path):
    if sha256(path.read_bytes()).hexdigest()!=PIN[path.name]:
        raise ValueError(f'Changed source, review before importing {path.name}')


def linear(v):
    v=np.asarray(v,dtype='f8')/255
    return np.where(v>.04045,((v+.055)/1.055)**2.4,v/12.92)


def normals(p):
    a=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    return np.repeat((a/np.maximum(np.linalg.norm(a,axis=1)[:,None],1e-12))[:,None],3,axis=1)

@dataclass
class Part:
    source:str
    name:str
    p:np.ndarray
    normal:np.ndarray
    rgb:np.ndarray
    def surfaces(self,threshold=.68):
        return self.p[normals(self.p)[:,0,1]>threshold]


def pavilion(folder):
    verify(folder/'south-linfeng.json')
    a=json.loads((folder/'south-linfeng.json').read_bytes())
    if a['datum']!=DATUM or a['id']!='south-linfeng' or a['geometry']!='evaluated':
        raise ValueError('Expected evaluated Linfeng packet, in world coordinates')
    parts=[]
    for o,p,n,m,table in raw(folder/'south-linfeng'):
        base=np.array([t['base'][:3] for t in table])
        parts.append(Part(o['id'],o['name'].split(' / ',1)[1],p.astype('f8'),n.copy(),base[m]))
    if (len(parts),sum(len(o.p)for o in parts))!=(108,100924):
        raise ValueError('Incomplete pavilion source')
    return parts


def gate(folder):
    for name in ('arbgate.py','arbgate_lettering.json','arbgate.json'):
        verify(folder/name)
    verify(folder.parent/'scene.py')
    sys.path[:0]=[str(folder),str(folder.parent)]
    import arbgate
    import scene
    collector=scene.MeshCollector()
    collector.district='south'
    arbgate.build(collector)
    parts=[]
    counts=Counter()
    for o in collector.sites[arbgate.SITE]['parts']:
        name=o['name']
        token=name+'|'+o['material']
        counts[token]+=1
        key=sha256((token+'|'+str(counts[token])).encode()).hexdigest()[:20]
        vertices=np.asarray(o['verts'],dtype='f8')[:,[0,2,1]]
        vertices[:,1]+=arbgate.PAD_Z-DATUM
        vertices[:,2]*=-1
        tris=np.array([(f[0],f[j],f[j+1]) for f in o['faces'] for j in range(1,len(f)-1)])
        p=vertices[tris]
        color=linear(scene.color(o['material']))
        parts.append(Part(arbgate.SITE+'.'+key,name,p,normals(p),np.tile(color,(len(p),1))))
    if (len(parts),sum(len(o.p)for o in parts))!=(175,27448):
        raise ValueError('Incomplete Arboretum source')
    return parts


def describe(parts):
    for i,o in enumerate(parts,1):
        v=o.p.reshape(-1,3)
        print(i,o.name,len(v)//3,*(v.min(0).round(3)),*(v.max(0).round(3)))


if __name__=='__main__':
    describe(pavilion(Path(sys.argv[1])))
    describe(gate(Path(sys.argv[2])))
