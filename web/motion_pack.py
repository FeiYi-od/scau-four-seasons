# SPDX-License-Identifier: MIT
"""Rebind the existing decimated R69 web mesh to the evaluated Blender poses."""
import numpy as np,struct,gzip,json
from pathlib import Path
from scipy.spatial import cKDTree
base=Path(__file__).resolve().parent
b=(base/'blue.bin').read_bytes()
h=struct.unpack_from('<I',b)[0]+4
g=json.loads(b[4:h])[0]
v=np.frombuffer(b,np.uint8,offset=h).reshape(-1,14)
p=v[:,:6].copy().view('<i2').astype(float)*np.array(g[5:8])+g[2:5]
src=np.load(base/'poses.npz')
pos=src['vr'];pose=src['pose'];part=src['part']
idx=[];vals=[]
for k in [24,22]:
    raw=part==k
    t=cKDTree(pos[raw])
    web=np.flatnonzero(v[:,9]==k)
    d,near=t.query(p[web],k=4)
    print(k, len(web), 'dist mm',np.round(np.percentile(d[:,0],[0,50,90,95,99,100])*1000,3))
    good=d[:,0]<(0.014 if k==24 else .00008)
    source=pose[:,raw,:]-pos[raw]
    print('near',good.sum(),'of',len(good))
    w=1/(1e-10+d[good]**2)
    if k==22:
        # Never split the vertices of a lever between the static and moving groups.
        assert set(good.reshape(-1,3).sum(1))=={0,3}
        w[:,1:]=0
    w/=w.sum(1)[:,None]
    move=np.einsum('tnij,ni->ntj',source[:,near[good]],w)
    move=np.rint(move*10000).astype('<i2')
    idx.append(web[good])
    vals.append(move)
i=np.concatenate(idx);m=np.concatenate(vals)
ok=(abs(m).max(axis=(1,2))>=1)
order=np.argsort(i[ok]);i=i[ok][order];m=m[ok][order]
unique,inv=np.unique(m,return_inverse=True,axis=0)
print('moved',len(i),'unique curves',len(unique),'range',i.min(),i.max())
assert len(unique)<65535
# Vertex ids are ordered, delta-code with 32-bit slots, and share duplicate curves.
lut=np.diff(i,prepend=0).astype('<u4')
records=np.diff(unique.astype('<i2'),axis=1,prepend=np.zeros_like(unique[:,:1])).astype('<i2')
data=struct.pack('<4I',len(v),len(i),len(unique),len(pose))+lut.tobytes()+inv.astype('<u2').tobytes()+records.tobytes()
out=base/'source/web/grip.gz'
out.write_bytes(gzip.compress(data,compresslevel=9,mtime=0));print('bytes',out.stat().st_size)
