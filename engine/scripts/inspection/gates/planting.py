# SPDX-License-Identifier: MIT
"""Preserve the foreground trees using the original spray transforms and nine prototypes."""
from collections import defaultdict
import struct
import zlib
import numpy as np
from scipy.spatial.transform import Rotation

from geometry import GLB,PIN,read
from fit import W,ROWS,wall

FILE = 'West-Gate.glb'
BUCKETS = np.repeat([W,W,wall(8.5),wall(15.65),wall(23.8),wall(30),-1.975],[72,72,72,72,30,30,72])


def spray():
    """Small alpha-tested leaf spray. The same 96² mask serves all nine prototypes."""
    size = 96
    y,x = (np.indices((size,size))+.5)/size
    ink = np.zeros_like(x)
    stem = .5+.032*np.sin(x*5)
    ink[(np.abs(y-stem)<.008)&(x<.89)] = .65

    def blade(u,v,a,b,width,light):
        dx,dy = a-u,b-v
        length = np.hypot(dx,dy)
        t = ((x-u)*dx+(y-v)*dy)/(length*length)
        cross = ((y-v)*dx-(x-u)*dy)/length
        mask = np.abs(cross)<width*np.sin(np.clip(t,0,1)*np.pi)**.86*(1.15-.34*t)
        ink[mask] = light*np.where(np.abs(cross[mask])<.006,1.05,np.where(cross[mask]>0,1,.81))

    for i,x0 in enumerate((.05,.18,.31,.44,.57,.69)):
        for sign in (-1,1):
            r = .26+.13*np.sin(2*i+sign)**2
            blade(x0,.5+.032*np.sin(5*x0),x0+.22,.5+r*sign,.072,
                  .82+.14*np.sin(5*i+sign))
    blade(.71,.49,.98,.41,.084,.97)
    # White RGB beyond the contour avoids dark fringes under mipmapping.
    pixels = np.where(ink>0,ink,1)
    data = np.dstack([pixels]*3+[ink>0])
    raw = np.pad(np.rint(data*255).astype('u1').reshape(size,-1),((0,0),(1,0))).tobytes()

    def chunk(key,value):
        return struct.pack('>I',len(value))+key+value+struct.pack('>I',zlib.crc32(key+value))
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',size,size,8,6,0,0,0))+
            chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b''))


def crowns(frame,source,groups):
    archive = frame.archive
    doc = archive.gl
    ext = 'EXT_mesh_gpu_instancing'
    for key in ('extensionsUsed','extensionsRequired'):
        doc[key].append(ext)
    material = len(doc['materials'])
    doc['images'] = [dict(mimeType='image/png',bufferView=archive.view(spray()))]
    doc['textures'] = [dict(source=0)]
    doc['materials'].append(dict(name='华山树冠',doubleSided=True,alphaMode='MASK',alphaCutoff=.28,
        pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),roughnessFactor=.82,metallicFactor=0)))
    for k,(prims,placements) in enumerate(groups.values()):
        # One double-sided quad per four leaves. Use the source ridge and
        # contour, preserve individual colour, and keep one prototype per spray.
        triangles,rgb,materials,uv = [],[],[],[]
        for p in prims:
            mat = source.gl['materials'][p['material']]
            if mat['name']=='Foliage_Stem':
                continue
            pos = source.array(p['attributes']['POSITION'])
            ix = source.array(p['indices']).reshape(-1,4,3)[::4]
            leaf = pos[ix]
            root,right,apex,left = leaf[:,0,0],leaf[:,0,1],leaf[:,1,2],leaf[:,2,2]
            tip = apex+.2*(apex-root)
            tail = root-.2*(apex-root)
            half = .72*(right-left)
            triangles.extend([np.stack([tail-half,tail+half,tip+half],1),
                              np.stack([tail-half,tip+half,tip-half],1)])
            uv.extend([np.tile(a,(len(leaf),1)) for a in ([[0,0],[0,1],[1,1]],[[0,0],[1,1],[1,0]])])
            rgb.extend([mat['pbrMetallicRoughness']['baseColorFactor'][:3]]*(6*len(leaf)))
            palette = archive.page['materials']
            if mat['name'] not in palette:
                palette.append(mat['name'])
            materials.append(palette.index(mat['name']))
        xyz = np.concatenate(triangles)
        normals = np.cross(xyz[:,1]-xyz[:,0],xyz[:,2]-xyz[:,0])
        normals /= np.maximum(1e-12,np.linalg.norm(normals,axis=1)[:,None])
        vertices = xyz.reshape(-1,3).astype('<f4')
        attrs = dict(POSITION=archive.field(vertices,'VEC3',min=vertices.min(0).tolist(),max=vertices.max(0).tolist()),
                     NORMAL=archive.field(np.repeat(np.rint(normals*127).astype('i1'),3,axis=0),'VEC3',normalized=True),
                     TEXCOORD_0=archive.field(np.concatenate(uv).astype('<f4'),'VEC2'),
                     COLOR_0=archive.field(np.rint(np.minimum(1,np.array(rgb)*1.75)*65535).astype('<u2'),'VEC3',normalized=True))
        transforms,ids = [],[]
        node = 'westgate.crown.'+str(k)
        for index,(name,transform,label) in enumerate(placements):
            matrix = frame.rotation.T@transform[:,:3]
            scale = np.linalg.norm(matrix,axis=0)
            assert np.linalg.det(matrix)>0
            rotation = Rotation.from_matrix(matrix/scale).as_quat()
            origin = frame.world(transform[:,3])
            transforms.append((origin-archive.origin,scale,rotation))
            key = 'huashan-westgate.tree.'+str(len(archive.page['objects']))
            ids.append(key)
            pts = vertices@matrix.T+origin
            obj = dict(id=key,name=label+' · '+name,mesh=name,role='plant',collection=FILE,
                       source='FeiYi-od / '+FILE,sha256=PIN['exports'][FILE],materials=materials,
                       draw=[dict(node=node,instance=index,faces=len(xyz))],triangles=len(xyz),
                       bounds=[pts.min(0).tolist(),pts.max(0).tolist()])
            archive.page['objects'].append(obj)
        transforms = list(zip(*transforms))
        a = {attr:archive.field(np.asarray(data,dtype='<f4'),'VEC4' if i==2 else 'VEC3')
             for i,(attr,data) in enumerate(zip(['TRANSLATION','SCALE','ROTATION'],transforms))}
        archive.batch(node,attrs,np.arange(len(vertices)),material,[0,0,0],dict(siteZone='shell',sourceIds=ids))
        doc['nodes'][-1]['extensions'] = {ext:dict(attributes=a)}


def plants(frame,root):
    source = GLB(read(root/FILE))
    sprays = {}
    count = defaultdict(int)
    for name,transform,primitives in source.nodes():
        group = name.split('.')[1] if '.' in name else ''
        if name.startswith('Canopy.') and group in ('leaves','hedge'):
            i = count[group]
            count[group] += 1
            if group=='hedge':
                if i>=60:
                    continue
                label,height = '花池',W
            elif i<len(BUCKETS):
                label,height = '西门树冠',BUCKETS[i]
            else:
                continue
            transform[2,3] += height
            sprays.setdefault(primitives[0]['indices'],(primitives,[]))[1].append((name,transform,label))
        if not name.startswith('W03.') or group.startswith('Grove'):
            continue
        for prim in primitives:
            p,n,ix,mat = source.mesh(transform,prim)
            # The same source groups include many distant trees intended
            # solely for the artist's backdrop. Match the seven near trunks.
            if group.startswith('Evergreen'):
                ix = np.concatenate(np.split(ix,27)[:2])
                shift = np.repeat([wall(y) for _,y in ROWS[2:]],len(ix)//2)
            elif group.startswith('Banyan') or group=='FigStruts':
                shift = np.repeat([W,W,wall(8.5),wall(15.65),-1.975],len(ix)//5)
            elif group=='FigAerialRoots':
                continue
            elif group=='FigRootlets':
                ix = np.concatenate(np.split(ix,82)[::4])
                shift = W
            elif group=='ShrubStems':
                ix = ix[:15*4*12]
                shift = W
            elif group=='Understory':
                ix = np.concatenate(np.split(ix,len(ix)//20)[::5])
                shift = np.where(p[ix].mean(1)[:,0]<0,-1.545,W)
            elif group=='Bamboo':
                shift = -1.545
            else:
                raise ValueError(name)
            vertices,indices = np.unique(ix.ravel(),return_inverse=True)
            ix = indices.reshape(-1,3)
            xyz = p[vertices].copy()
            xyz[ix,2] += np.broadcast_to(shift,len(ix))[:,None]
            # The two inner tree wells are narrower than the original
            # prop roots. Tuck root tips inside the metal rims.
            if group.startswith('Banyan') or group=='FigStruts':
                for x,y in ROWS[:2]:
                    relative = xyz[:,:2]-[x,y]
                    select = (np.linalg.norm(relative,axis=1)<1.7)&(xyz[:,2]<wall(y)+2.2)
                    u = np.clip((xyz[select,2]-wall(y)-.52)/1.68,0,1)
                    xyz[select,:2] = [x,y]+relative[select]*(.45+.55*u[:,None])
                    xyz[select,2] -= .09*(1-u)
            frame.archive.add(FILE,'西门绿化 · '+name,'plant',name,frame.world(xyz),
                              n[vertices]@frame.rotation,ix,mat,'foliage')
    assert count=={'leaves':1170,'hedge':226}
    crowns(frame,source,sprays)
