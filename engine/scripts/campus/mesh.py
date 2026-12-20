# SPDX-License-Identifier: MIT
"""Pack spatially paged R78 / DS01 geometry. Keep every non-degenerate primary
face; split detail additively, so a late page never removes a whole building."""
from common import *
from street_ground import street_meshes
from volumes import scene,scene_zip
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

# Three detail bands share the same support frame. Small inner chunks allow
# frustum and floor culling independently of network page size.
PAGE=[128,64,32]
CHUNK=[48,16,8]
PITCH=[20,6,3]
raw=np.dtype([('page','<i4'),('v','<f4',(3,3)),('rgb','u1',(3,3)),('mat','u1')])
cells=defaultdict(list)
totals={}
audit=SURVEY/'rows'
audit.mkdir(exist_ok=True)
tile_triangles=[0,0,0]

def bucket(tag, *, source=None):
    # Optional lineage is kept outside the mesh payload and compressed hash.
    # Preserve the same stable sort, including replacements without a raw ID.
    dtype = raw if source is None else np.dtype(raw.descr + [('origin','<u4')])
    n=0
    amounts=[0]*3
    mask_record=open(audit/(tag+'.bin'),'wb') if source is None else None
    for p,rgb,kind,normal,retained,*source_ids in street_meshes(tag,provenance=source is not None):
        c=p.mean(1)
        x,y,z=c.T
        ground=tag=='ground'
        keep=(x>X-112)&(x<X+W+112)&(z>Z-112)&(z<Z+H+112)
        cross=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        area=.5*np.sqrt((cross*cross).sum(axis=1))
        keep&=area>1.e-9
        if ground:
            # Keep paving under (not over) the new slab across its cut edges.
            keep&=~(inside(x,z)&(abs(normal[:,2])<105))
            keep&=~(replaced(x,z)&(kind==0)&(y>1.8))
        else:
            keep&=~replaced(x,z) if retained is None else (~replaced(x,z)|retained)
        if not keep.any():
            continue
        p,c,rgb,k,area,nz=p[keep],c[keep],rgb[keep],kind[keep],area[keep],normal[keep,2]
        x,y,z=c.T
        # Downstream verification counts mesh fragments inside actual outlines;
        # the location table alone can never count as a model.
        if mask_record and tag not in ['pond','shore']:
            vertical=(abs(nz)<80)&(area>.035)
            c[vertical].astype('<f4').tofile(mask_record)
        if retained is None:adjust(p)
        else:
            grade=~retained[keep]
            p[grade]=adjust(p[grade])
        if ground and retained is None:
            vx,vy,vz=p[:,:,0],p[:,:,1],p[:,:,2]
            vxz=inside(vx,vz)
            vy[vxz]=np.minimum(vy[vxz],-.108)
            # Paving within 12 cm of the measured surface follows the same
            # triangle interpolation used by the wheels. Keep engineered steps.
            drive=(k==5)|(k==9)|(k==4)|(k==7)|(k==8)
            if drive.any():
                sel=(~vxz)&drive[:,None]
                px,pz=vx[sel],vz[sel]
                dy=sample(px,pz)-vy[sel]
                # Keep the original ordering of markings and asphalt.
                vy[sel]+=np.where(abs(dy)<.12,dy*.87-.004,0)
        span=np.max(np.ptp(p,axis=1),axis=1)
        level=np.where((area>.68)|(span>7),0,np.where((area>.035)|(span>1.25),1,2))
        if ground:
            level[np.isin(k,[3,4,5,7,8,9])]=0
            if retained is not None:
                # Bridge guard rails must not vanish while the isolated posts
                # are still visible across the approach road.
                level[retained[keep]]=np.minimum(level[retained[keep]],1)
        if tag.startswith('site-') and tag!='site-base':
            level=np.maximum(level,1)
        # The XY labels use two original 12-bit UV pairs in RGB, keep all three.
        for i in range(3):
            m=level==i
            count=int(m.sum())
            if not count: continue
            n+=count;amounts[i]+=count;tile_triangles[i]+=count
            out=np.empty(count,dtype=dtype)
            if source is not None:
                out['origin'] = (source << 24) + source_ids[0][keep][m] if source_ids else 0xffffffff
            cx,cy,cz=c[m].T
            codes=(cx//PAGE[i]+128).astype(np.int32)*256+(cz//PAGE[i]+128).astype(np.int32)
            out['page']=codes
            out['v']=p[m]
            out['rgb']=rgb[m]
            out['mat']=k[m]
            ids,ix=np.unique(codes,return_index=False,return_counts=True)
            order=np.argsort(codes,kind='stable')
            for code,a in zip(ids,np.split(out[order],np.cumsum(ix[:-1]))):
                cells[(i,int(code)//256-128,int(code)%256-128)].append(a)
    if mask_record:mask_record.close()
    totals[tag]=amounts
    print(tag,n,amounts,flush=True)

def packet(key, *, track=None):
    i,x,z=key
    a=np.concatenate(cells.pop(key))
    c=a['v'].mean(1)
    # Group alpha glass and shop atlases separately.
    mat=np.where(np.isin(a['mat'],[70,71,72]),a['mat']-69,0)
    cols=np.floor(c[:,0]/CHUNK[i]).astype('i4')+1024
    rows=np.floor(c[:,2]/CHUNK[i]).astype('i4')+1024
    h=np.floor(c[:,1]/PITCH[i]).astype('i4')+32
    codes=(cols*2048+rows)*512+h*4+mat
    ids,counts=np.unique(codes,return_counts=True)
    order=np.argsort(codes,kind='stable')
    if track is not None:track(key, a['origin'][order])
    chunks=[]
    blob=bytearray()
    for code,values in zip(ids,np.split(a[order],np.cumsum(counts[:-1]))):
        v=values['v']
        lo,hi=v.min(axis=(0,1)),v.max(axis=(0,1))
        centre=np.round((lo+hi)*.5)
        span=np.maximum(hi-centre,centre-lo).max()
        step=.0005
        while span>32765*step:step*=2
        q=np.rint((v-centre)/step).astype('<i2')
        q[:,1:]-=q[:,:1]
        # Byte planes are transposed per chunk to improve deflate throughput.
        blob.extend(q.view('u1').reshape(-1,18).T.tobytes())
        m=int(code%4)
        rgb=values['rgb']
        if m>=2:
            blob.extend(rgb.reshape(-1,9).T.tobytes())
        else:
            if np.any(rgb[:,0]!=rgb[:,1]) or np.any(rgb[:,0]!=rgb[:,2]):
                rgb=rgb.mean(axis=1).round().astype('u1')
            else:rgb=rgb[:,0]
            blob.extend(rgb.T.tobytes())
            blob.extend(values['mat'].tobytes())
        chunks.append([len(v),*map(int,centre),step,m])
    packet=scene_zip(binary(chunks,bytes(blob)),6)
    bounds=[*np.floor(a['v'].min(axis=(0,1))).astype(int),*np.ceil(a['v'].max(axis=(0,1))).astype(int)]
    return [i,x,z,len(a),*map(int,bounds),len(packet),hashlib.sha256(packet).hexdigest()[:16]],packet

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--reuse-pages',action='store_true',help='share unchanged pages with the existing base volumes')
    options=parser.parse_args()
    for tag in load('groups'):
        bucket(tag)
    pages=[]
    data=bytearray()
    with ThreadPoolExecutor(max_workers=3) as threads:
        for rec,payload in threads.map(packet,sorted(cells)):
            pages.append(rec);data.extend(payload)
    textures=[]
    for name in ['signs','facade']:
        textures.append(store(DEST/(name+'.webp.gz'),scene_zip((SURVEY/(name+'.webp')).read_bytes())))
    header=dict(schema=1,pages=pages,textures=textures,totals=totals)
    catalog=scene(binary(header,bytes(data)),options.reuse_pages)
    print('Pages',len(pages),'bands',tile_triangles,'bytes',catalog['bytes'])
    (SURVEY/'scene-info.json').write_bytes(compact(dict(geometry=catalog,**header)))
