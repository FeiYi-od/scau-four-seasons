# SPDX-License-Identifier: MIT
"""Standalone solid tests. --campus /path/to/newcampus adds R74.4 lane probes."""
from collections import Counter, defaultdict
from pathlib import Path
from math import dist
import argparse
import json
import sys
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from scene import MeshCollector, cross, sub
from south import model


class Inspector(MeshCollector):
    def __init__(self):
        super().__init__()
        self.solids=defaultdict(list)
        self.shared={}
        self.duplicates=Counter()

    def mesh(self,group,verts,faces,material):
        super().mesh(group,verts,faces,material)
        q=[sub(v,verts[0]) for v in verts]
        edges=Counter()
        volume=0.
        for f in faces:
            edges.update(zip(f,f[1:]+f[:1]))
            key=tuple(sorted(tuple(round(x,6) for x in verts[j]) for j in f))
            if key in self.shared:
                self.duplicates[self.shared[key],group]+=1
            self.shared[key]=group
            for j in range(1,len(f)-1):
                n=cross(q[f[j]],q[f[j+1]])
                volume+=sum(a*b for a,b in zip(q[f[0]],n))/6.
        assert all(v==1 and edges[b,a]==1 for (a,b),v in edges.items()), (group,"boundary")
        assert volume>1.e-10,(group,"inversion",volume)
        self.solids[self.current['id']].append((group,verts))


def local(frame,p):
    x,y,z=p
    dx,dy=x-frame.o[0],y-frame.o[1]
    return dx*frame.c+dy*frame.s, dy*frame.c-dx*frame.s,z


def checked():
    m=Inspector().add('south')
    entries=json.loads((HERE/'status.json').read_text(encoding='utf8'))['sites']
    assert set(m.sites)=={s['id'] for s in entries}
    for entry in entries:
        site=m.sites[entry['id']]
        assert [site['pad']]==entry['replaceIds']==entry['ids']
        assert site['name']==entry['name']
        assert tuple(entry['xy'])==site['xy']
        assert dist(entry['view'][:2],entry['view'][2:])>4
    recorded={s['id']:s['triangles'] for s in entries}
    for r in m.report():
        assert recorded[r['id']]==r['triangles'],(r['id'],recorded[r['id']],r['triangles'])
        print(r['id'],len(m.solids[r['id']]),'solids',r['triangles'],'triangles',r['groups'],'groups')
    six=m.solids['south-sixth']
    hall=m.solids['south-xiangyuan']
    assert sum(n=='宽阶 · 石阶' for n,v in six)==34
    assert sum(n.startswith('教六 · 西南墙金属字') for n,v in six)==12
    assert sum(n.endswith('曲面琉璃筒瓦') for n,v in hall)==10
    assert sum(n=='钢窗 · 外开玻扇' for n,v in hall)==6
    # Distinct window courses and 3-D curtains must survive façade revisions.
    six_counts=Counter(n for n,v in six)
    hall_counts=Counter(n for n,v in hall)
    assert six_counts['正门 · 带窗玻璃']==61
    assert six_counts['正门 · 带窗玻璃上悬扇']==5
    assert six_counts['正门 · 竖帘']==six_counts['正门 · 滑梭']==168
    assert six_counts['平台下 · 百叶背板']==2
    assert hall_counts['木门 · 合页片']==18
    assert hall_counts['木门 · 锁芯']==12
    assert hall_counts['门口 · 铜牌浅蚀残迹']==1
    assert hall_counts['外摆 · 方桌']==6
    assert hall_counts['外摆 · 座面木条']==24*8
    assert hall_counts['外摆 · 靠背木条']==24*10
    assert hall_counts['外摆 · 通风伞顶']==hall_counts['外摆 · 墨绿伞面']==4
    body=model.sixth_frame(None)
    for group,verts in six:
        if group=='正门 · 浅黄腰线':
            x,y,z=zip(*(local(body,p) for p in verts))
            assert min(z)>7.7 or max(x)<30.01 or min(x)>37.947,'belt across entrance'
    # The limestone outcrop should be one connected manifold even at
    # its narrowest apertures. Check every vertex fan as well as edge pairs.
    outcrop=next(p for p in m.sites['south-sixth']['parts'] if p['name']=='门前 · 池石')
    fans=defaultdict(dict)
    for face in outcrop['faces']:
        for j,vertex in enumerate(face):
            fans[vertex][face[j-1]]=face[(j+1)%len(face)]
    assert len(fans)==len(outcrop['verts'])
    connected=set()
    stack=[0]
    while stack:
        j=stack.pop()
        if j not in connected:
            stack.extend(fans[j])
            connected.add(j)
    assert len(connected)==len(fans)
    for fan in fans.values():
        start=q=next(iter(fan))
        while q in fan:
            q=fan.pop(q)
        assert not fan and q==start
    for name,verts in hall:
        x,y,z=zip(*(local(model.hall_frame(None),p) for p in verts))
        if max(z)<.119 or min(z)>2.27:
            continue
        assert max(x)<-.475 or min(x)>.475 or max(y)<-10.1 or min(y)>-3.987,(name,'threshold')
    assert not m.duplicates, m.duplicates
    return m


class Grade:
    """R74.4's actual indexed ground triangles, including the 125 mm inserts.
    The survey grid 'z' represents a design surface above this ground."""
    def __init__(self,folder):
        import numpy as np
        self.bed=np.load(folder/'final.npz')['bed']
        ref=np.load(folder/'relief744.npz')
        nr,nc=self.bed.shape
        self.lookup=np.full((nr-1)*(nc-1),-1,dtype='i')
        self.lookup[ref['cells']]=np.arange(len(ref['cells']))
        self.detail=ref['p'][ref['address'],2]

    def __call__(self,x,y):
        col=(float(x)+1779)*.5
        row=(1269-float(y))*.5
        i,j=int(row),int(col)
        u,v=col-j,row-i
        k=self.lookup[i*(self.bed.shape[1]-1)+j]
        if k>=0:
            u*=16
            v*=16
            i,j=min(15,int(v)),min(15,int(u))
            u-=j
            v-=i
            z=self.detail[k].reshape(17,17)
        else:
            z=self.bed
        if u+v>1:
            return z[i+1,j+1]*(u+v-1)+z[i,j+1]*(1-v)+z[i+1,j]*(1-u)
        return z[i,j]*(1-u-v)+z[i,j+1]*u+z[i+1,j]*v


def surface_edge(folder,layer,samples):
    """Project each new top vertex onto the nearest unsmoothed survey edge."""
    import numpy as np
    import shapely as sh
    src=np.load(folder/(layer+'.npz'))
    ps=src['p'].astype('d')
    tri=src['t']
    a=np.min(samples,axis=0)
    b=np.max(samples,axis=0)
    near=(ps[:,0]>a[0]-5)&(ps[:,0]<b[0]+5)&(ps[:,1]>a[1]-5)&(ps[:,1]<b[1]+5)
    raw=ps[tri[near[tri].any(1)]]
    lines=np.vstack([raw[:,[i,(i+1)%3]] for i in range(3)])
    direction=lines[:,1]-lines[:,0]
    norm=np.sum(direction[:,:2]**2,axis=1)
    gap=[]
    diff=[]
    for p in samples:
        q=p-lines[:,0]
        t=(np.sum(direction[:,:2]*q[:,:2],axis=1)/np.maximum(norm,1.e-16)).clip(0,1)
        delta=q-direction*t[:,None]
        distance=np.linalg.norm(delta[:,:2],axis=1)
        best=distance.min()
        # At a kerb joint there is a short longitudinal break in the stone.
        # Check either top corner alongside the joint, not its vertical edge.
        close=(distance<best+.0004)&(norm>.00001)
        rise=abs(delta[close,2]).min()
        gap.append(best)
        diff.append(rise)
    print(layer,'actual surface gap and level error, mm',
          round(1000*min(gap),2),round(1000*max(gap),2),round(1000*max(diff),2))
    assert min(gap)>.0005 and max(gap)<.0069
    assert max(diff)<.002


def footprint_tests(m,folder):
    import csv
    import numpy as np
    import shapely as sh
    blocks=json.loads((folder.parent/'blocks.json').read_text())
    original={str(k):sh.from_geojson(g) for k,_,g,*tail in blocks
              if str(k) in (model.SIX,model.XIANG)}
    with (folder/'pads.csv').open(encoding='utf-8-sig') as stream:
        pads={row[0]:tuple(float(row[i]) for i in (2,3,5)) for row in csv.reader(stream)
              if row[0] in (model.SIX,model.XIANG)}
    for k in ('south-sixth','south-xiangyuan'):
        site=m.sites[k]
        assert dist(pads[site['pad']][:2],site['xy'])<1.e-6
    outlines=[]
    for group,verts in m.solids['south-sixth']:
        if group in ('教六 · 台基','雨棚 · 夹层玻璃'):
            outlines.append(sh.Polygon(np.asarray(verts)[:len(verts)//2,:2]))
        elif group in ('雨棚 · 银灰封边','雨棚 · 东侧封边'):
            outlines.append(sh.MultiPoint(np.asarray(verts)[:,:2]).convex_hull)
    body=sh.union_all(outlines)
    old=original[model.SIX]
    ratio=body.intersection(old).area/body.union(old).area
    delta=body.centroid.distance(old.centroid)
    print('Sixth / mapped overlap including canopy',round(ratio,6),'centroid delta',round(delta,4))
    assert ratio>.99 and delta<.16
    hall=sh.union_all([sh.Polygon(np.asarray(v)[:len(v)//2,:2])
                       for g,v in m.solids['south-xiangyuan'] if g=='原膳堂 · 条石基础'])
    assert original[model.XIANG].covers(hall)
    print('Hall / fitted area in mapped footprint',round(hall.area,3))


def path_returns(folder,solids,dem):
    """Check the new edge returns against the actual original paper-thin path."""
    import numpy as np
    data=np.load(folder/'foot.npz')
    pts,faces=data['p'].astype('d'),data['t']
    near=(abs(pts[:,0]+602)<32)&(abs(pts[:,1]+326)<32)
    triangles=pts[faces[near[faces].any(1)]]
    a=triangles[:,0]
    b=triangles[:,1]-a
    c=triangles[:,2]-a
    det=b[:,0]*c[:,1]-c[:,0]*b[:,1]
    front=[]
    base=[]
    for group,vertices in solids:
        if group!='庭院 · 原步道侧缘收口':
            continue
        p=np.array(vertices).reshape(-1,4,3)
        for r,t in zip(p,p[1:]):
            for weight in (0,.25,.5,.75,1.):
                row=r+(t-r)*weight
                for x,y,z in row[:2]:
                    u=((x-a[:,0])*c[:,1]-(y-a[:,1])*c[:,0])/det
                    v=((y-a[:,1])*b[:,0]-(x-a[:,0])*b[:,1])/det
                    sel=(u>=-1e-7)&(v>=-1e-7)&(u+v<=1.0000001)
                    assert sel.any(),(group,'visible projection',x,y)
                    ground=(a[:,2]+b[:,2]*u+c[:,2]*v)[sel]
                    front.append(float(ground.max()-6.-z))
                for x,y,z in row[2:]:
                    base.append(dem(x,y)-6.-z)
    print('Original walk / vertical margin and footing depth',
          round(min(front),5),round(max(front),5),round(min(base),4))
    assert min(front)>.001 and max(front)<.021 and min(base)>.12


def path_tests(m,folder,dem):
    import numpy as np
    import shapely as sh
    from facade78 import garden
    # The parent assembly supplies the courtyard garden layer separately.
    g=Inspector()
    g.district='south'
    g.site('test-garden','G',model.XIANG_BASE,pad=model.XIANG)
    garden.courtyard(model.hall_frame(g))
    assert not g.duplicates,g.duplicates
    links={'庭院 · 茶座接步收口','庭院 · 汀步接路石','北门 · 接路坡脚','东梢间 · 侧门坡脚'}
    path_returns(folder,g.solids['test-garden'],dem)
    all_links=[(label,vertices) for label,vertices in g.solids['test-garden'] if label in links]
    assert set(a for a,_ in all_links)==links
    frame=model.hall_frame(None)
    for layer in ('foot','kerb','drive'):
        data=np.load(folder/(layer+'.npz'))
        pts,faces=data['p'][:,:2],data['t']
        close=(abs(pts[:,0]+602)<32)&(abs(pts[:,1]+326)<32)
        roads=sh.union_all(sh.polygons(pts[faces[close[faces].any(1)]]))
        probes=[]
        for label,vs in all_links:
            assert sh.Polygon([p[:2] for p in vs[4:]]).disjoint(roads),(layer,label)
            for x,y,z in vs[4:]:
                if roads.distance(sh.Point(x,y))<.02:
                    probes.append((x,y,z+6.))
            if layer=='drive':
                top=np.array(vs[4:])
                depth=vs[4][2]-vs[0][2]
                for i in ((0,1,2),(0,2,3)):
                    for a in range(13):
                        for b in range(13-a):
                            x,y,z=np.array((a,b,12-a-b))@top[list(i)]/12
                            dz=z+6.-dem(x,y)
                            assert .003<dz<depth-.004,(label,x,y,dz,depth)
        if layer!='drive':
            assert probes
            surface_edge(folder,layer,probes)
    # The two tea gravel bases are above the graded terrain at the top,
    # and embedded all along the downhill edge.
    for group,vs in m.solids['south-xiangyuan']:
        if group!='外摆 · 砾石铺地':
            continue
        for a in np.linspace(0.,1.,91):
            for b in np.linspace(0.,1.,39):
                x,y,z=np.array((1-a-b,a,b))@np.array([vs[4],vs[5],vs[7]])
                assert vs[0][2]<dem(x,y)-6.<z


def campus(m,root):
    import numpy as np
    import shapely as sh
    folder=root/'terrain74/final744/newcampus/terrain74/model'
    dem=Grade(folder)
    for key,base in [('south-sixth',4.82706049499426),('south-xiangyuan',6.)]:
        solids=m.solids[key]
        occupied=[]
        for group,verts in solids:
            if min(p[2] for p in verts)>2.75:
                continue
            footprint=sh.MultiPoint([p[:2] for p in verts]).convex_hull
            if group in ('教六 · 台基','教六 · 架空层后墙','原膳堂 · 条石基础','原膳堂 · 门内地坪'):
                footprint=sh.Polygon([p[:2] for p in verts[:len(verts)//2]])
            occupied.append((group,footprint))
        merged=sh.union_all([r[1] for r in occupied])
        a,b,c,d=merged.bounds
        for layer in ('drive','kerb','foot'):
            data=np.load(folder/(layer+'.npz'))
            points,faces=data['p'][:,:2],data['t']
            x,y=points.T
            select=(x>a-10)&(x<c+10)&(y>b-10)&(y<d+10)
            near=points[faces[select[faces].any(1)]]
            if not len(near):
                continue
            road=sh.union_all(sh.polygons(near))
            overlap={name for name,o in occupied if o.intersection(road).area>.0001}
            print(key,layer,'clearance',round(merged.distance(road),3),'overlap',overlap)
            if key=='south-xiangyuan' and layer=='foot':
                # The mapped path terminates 62 mm inside the open doorway.
                # Check the actual passage in 3D. The lintel and sill must
                # clear the path, and all overlaps must lie inside the porch.
                f=model.hall_frame(None)
                porch=sh.Polygon([f.point(x,y,0)[:2] for x,y in
                                   [(-1.3,-8.7),(1.3,-8.7),(1.3,-5.49),(-1.3,-5.49)]])
                assert porch.covers(merged.intersection(road))
                for group,verts in solids:
                    if min(p[2] for p in verts)>2.30 or max(p[2] for p in verts)<.115:
                        continue
                    o=sh.MultiPoint([p[:2] for p in verts]).convex_hull
                    assert o.disjoint(road), (group,'pedestrian clearance')
                continue
            assert not overlap,(key,layer,overlap)
        if key=='south-sixth':
            top=next(v for n,v in solids if n=='宽阶 · 前沿缓坡')
            top=np.asarray(top[:len(top)//2]).reshape(-1,7,3)
            edge=top[:,0].copy()
            edge[:,2]+=base
            surface_edge(folder,'kerb',edge)
            assert np.max(np.diff(top[:,:,2],axis=1))<.15
            clearance=[]
            for a,b in zip(top,top[1:]):
                for row in (a,b,(a+b)*.5):
                    for p,q in zip(row,row[1:]):
                        for t in np.linspace(0.,1.,6):
                            x,y,z=p+t*(q-p)
                            clearance.append(base+z-dem(x,y))
            print('Granite apron above R74.4 bed, m',round(min(clearance),4),round(max(clearance),4))
            assert min(clearance)>.015 and max(clearance)<.521
    path_tests(m,folder,dem)
    footprint_tests(m,folder)


def test_model():
    checked()


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--campus',type=Path)
    opts=ap.parse_args()
    inspected=checked()
    if opts.campus:
        campus(inspected,opts.campus)
