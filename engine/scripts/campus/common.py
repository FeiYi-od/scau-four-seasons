# SPDX-License-Identifier: MIT
"""Shared campus frame. Local ENU (m) -> Three XYZ. No per-scene origin shifts."""
from pathlib import Path
import hashlib, gzip, json, struct, math, functools, csv
import numpy as np

SURVEY = Path('local/survey')
DEST = Path('public/campus')
DEST.mkdir(exist_ok=True, parents=True)
SOURCE = Path('content/campus')
DATUM = 6.13
X, Z, W, H = -1600, -1152, 3200, 1984
STEP = 2
TILE = 32

def load(name):
    return json.loads((SURVEY/(name+'.json')).read_text(encoding='utf-8'))

def lines(name):
    return list(csv.DictReader((SURVEY/(name+'.csv')).open(encoding='utf-8-sig')))

def compact(data):
    return json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()

def store(out,data):
    if not isinstance(data, bytes):
        data=compact(data)
    # Keep a single content digest and logical page layout. Git stores the
    # packed geometry in 8 MiB volumes. See src/content/compileAtlas.ts.
    part=8*1024*1024
    if out.suffix=='.wsp' and len(data)>part:
        for i,start in enumerate(range(0,len(data),part)):
            out.with_suffix(f'.{i:03}.wsp').write_bytes(data[start:start+part])
    else:
        out.write_bytes(data)
    return dict(path=out.relative_to('public').as_posix(),bytes=len(data),sha256=hashlib.sha256(data).hexdigest())

def zipped(data,level=8):
    return gzip.compress(data, compresslevel=level, mtime=0)

def binary(header,body):
    head=compact(header)
    head+=b' '*((-len(head))%4)
    return struct.pack('<I',len(head))+head+body

def floats(name,n):
    return np.fromfile(SURVEY/(name+'.f32'),np.dtype('<f4')).reshape(-1,n)

def transform(x,y,z):
    return [round(float(x),4),round(float(z)-DATUM,4),round(-float(y),4)]

def world(site,local):
    x,y,z=local
    tx,ty,tz=site['placement']['translation']
    scale=site['placement']['scale']
    c=scale*math.cos(site['placement']['angle'])
    s=scale*math.sin(site['placement']['angle'])
    return transform(tx+x*c-y*s,ty+x*s+y*c,tz+z)

def orient(a):
    q=a[..., [0,2,1]].copy()
    q[...,2]*=-1
    q[...,1]-=DATUM
    return q

def inside(x,z,margin=0):
    return (x>=83-margin)&(x<=201+margin)&(z>=448-margin)&(z<=578+margin)

def replaced(x,z):
    # The steel roof extends beyond the playable 118 x 130 m slab.
    # Preserve neighbouring facilities. The original plaza GLB reaches
    # westward over the shared elevated promenade.
    return inside(x,z,0.05)|((x>=95)&(x<=215.5)&(z>=496.3)&(z<=593))|((x>15.6)&(x<121)&(z>=496.45)&(z<501.65))

def edge(x,z):
    d=np.maximum.reduce([82-x,x-202,448-z,z-578])
    f=np.clip(d/18,0,1)
    return 1-(3-2*f)*f*f

@functools.lru_cache(maxsize=4)
def field(name='height',blend=True):
    a=floats(name,W//STEP+1)-DATUM
    if blend:
        i,j=np.indices(a.shape,dtype=np.float32)
        a+=(.1-a)*edge(j*STEP+X,i*STEP+Z)
        a=np.round(a*100)*.01
    return a

def sample(x,z,grid=None):
    if grid is None:
        grid=field()
    dx=np.clip((np.asarray(x)-X)/STEP,0,grid.shape[1]-1.0001)
    dz=np.clip((np.asarray(z)-Z)/STEP,0,grid.shape[0]-1.0001)
    i,j=dx.astype(np.intp),dz.astype(np.intp)
    u,v=dx-i,dz-j
    a,b,c,d=grid[j,i],grid[j,i+1],grid[j+1,i],grid[j+1,i+1]
    # Diagonal between the SW and NE corners, as in the Rapier tiles.
    return a+u*(b-a)+v*(c-a)+np.maximum(0,u+v-1)*(a-b-c+d)

def adjust(p):
    x,y,z=p[...,0],p[...,1],p[...,2]
    near=(x>62)&(x<222)&(z>428)&(z<598)
    if near.any():
        u,v=x[near],z[near]
        y[near]+=sample(u,v)-sample(u,v,field('height',False))
    return p

def blocks():
    for key,title,outline,x,y,h in load('blocks'):
        rings=json.loads(outline)
        if rings['type']=='Polygon':
            yield str(key),title,rings['coordinates'],x,y,h
        elif rings['type']=='MultiPolygon':
            for r in rings['coordinates']:
                yield str(key),title,r,x,y,h

def get_meshes(tag):
    # Decode the same 14 bytes per vertex that WebGL receives after R78 edits.
    dt=np.dtype([('pos','<i2',(3,)),('rgb','u1',(3,)),('kind','u1'),('normal','i1',(3,)),('pad','u1')])
    d=np.memmap(SURVEY/(tag+'.raw'),mode='r',dtype=dt)
    start=0
    for n,season,*g in load('groups')[tag]:
        sl=d[start:start+n].reshape(-1,3)
        start+=n
        if season or not n:
            continue
        centres=np.asarray(g[:3],dtype='f4')
        scales=np.asarray(g[3:6],dtype='f4')
        p=orient(sl['pos']*scales+centres)
        yield p,sl['rgb'],sl['kind'][:,0],sl['normal'][:,0],sl['pad'][:,0]

def exterior_glb():
    b=gzip.decompress(Path('public/models/arena.glb.gz').read_bytes())
    size=struct.unpack_from('<I',b,12)[0]
    doc=json.loads(b[20:20+size])
    def attr(key):
        a=doc['accessors'][key]
        v=doc['bufferViews'][a['bufferView']]
        nc=3 if a['type']=='VEC3' else 1
        dt=np.dtype({5126:'<f4',5122:'<i2',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']])
        data=np.ndarray([a['count'],nc],dtype=dt,buffer=b,offset=28+size+v.get('byteOffset',0)+a.get('byteOffset',0),
                        strides=(v.get('byteStride',nc*dt.itemsize),dt.itemsize))
        if a.get('normalized'):
            return data.astype('f4')/np.iinfo(dt).max
        return data
    for n in doc['nodes']:
        if n.get('name') not in ('facade','plaza'):
            continue
        assert 'rotation' not in n
        for m in doc['meshes'][n['mesh']]['primitives']:
            v=attr(m['attributes']['POSITION'])*n.get('scale',[1,1,1])+n.get('translation',[0,0,0])
            yield n['name'],v[attr(m['indices']).reshape(-1,3)].astype('f4')
