# SPDX-License-Identifier: MIT
"""Compile overhead/rain and view blockers from the same XYZ mesh as rendering.
These triangles are sensors. They never create a solid vehicle or player wall.
"""
from common import *


def build(tags=('site-base',)):
    chunks,rows=[],[]
    for name in tags:
        batch=[]
        for p,_,kind,_,_ in get_meshes(name):
            normal=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
            area=np.linalg.norm(normal,axis=1)*.5
            # Use continuous structural surfaces, excluding tiny fittings, seat
            # backs, decals, window lettering and the replaced former arena.
            top=np.abs(normal[:,1])>area*1.35
            centre=p.mean(1)
            span=np.ptp(p,axis=1)
            # Broad slabs and human-scale panels. Fine fittings are rendered
            # in full but do not pop the camera through a seated character.
            # Transoms are often only 30–50 cm tall. They still occlude
            # a third-person boom above the avatar's head. Keep continuous
            # panes without turning any of them into physical geometry.
            width=np.hypot(span[:,0],span[:,2])
            panel=(width>.54)&(span[:,1]>1.05)&(area>.64)
            glass=(kind==70)&(width>.32)&(span[:,1]>.18)&(area>.07)
            solid=(top&(area>1.42))|(~top&(panel|glass))
            mask=solid&~np.isin(kind,[3,71,72])&~replaced(centre[:,0],centre[:,2])
            if mask.any():batch.append(adjust(p[mask].copy()))
        if not batch:continue
        p=np.concatenate(batch)
        cell=np.floor(p.mean(1)[:,[0,2]]/128).astype(int)
        for tx,tz in np.unique(cell,axis=0):
            origin=[int(tx*128),0,int(tz*128)]
            coords=np.rint((p[(cell==[tx,tz]).all(1)]-origin)*100)
            # Omit degenerate faces after cm quantisation. Deduplicate solids
            # represented twice with opposite winding in the Blender export.
            assert abs(coords).max()<32767
            faces=coords.astype('<i2')
            faces=faces[np.arange(len(faces))[:,None],np.lexsort((faces[:,:,1],faces[:,:,2],faces[:,:,0]),axis=-1)]
            faces=np.unique(faces.reshape(-1,9),axis=0).reshape(-1,3,3)
            a,b,c=faces.astype('i4').transpose(1,0,2)
            faces=faces[np.linalg.norm(np.cross(b-a,c-a),axis=1)>1]
            if not len(faces):continue
            data=faces.reshape(-1,9).T.copy().view('u1').reshape(9,-1,2).transpose(0,2,1)
            chunks.append(data.tobytes())
            rows.append([name,origin[0],origin[2],len(faces)])
    data=binary(dict(schema=1,pages=rows),b''.join(chunks))
    return zipped(data),sum(row[3] for row in rows)


if __name__=='__main__':
    import sys
    data,n=build()
    path=SOURCE/'atlas.json'
    atlas=json.loads(path.read_bytes())
    if '--check' in sys.argv:
        if gzip.decompress((DEST/'cover.bin.gz').read_bytes())!=gzip.decompress(data):
            raise ValueError('Coverage sensors are not from the current structural mesh')
    else:
        info=store(DEST/'cover.bin.gz',data)
        (SURVEY/'cover-info.json').write_bytes(compact(dict(cover=info)))
        atlas['cover']=info
        path.write_text(json.dumps(atlas,ensure_ascii=False,indent=2,sort_keys=True)+'\n',encoding='utf-8')
    print('Shelter and camera sensors',n,'triangles,',len(data),'bytes')
