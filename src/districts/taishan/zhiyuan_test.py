# SPDX-License-Identifier: MIT
"""Independent regression for Zhiyuan, plus optional legacy and campus probes."""
from argparse import ArgumentParser
from pathlib import Path
import json
import sys

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from south.test_model import Inspector, Grade
from taishan import zhiyuan as model


def local(p):
    return p[0]-model.ANCHOR[0],p[1]-model.ANCHOR[1],p[2]-model.FLOOR


def checked():
    m=Inspector()
    m.district='taishan'
    model.build(m)
    assert len(m.sites)==1
    assert not m.duplicates,m.duplicates
    site=m.sites[model.SITE]
    status=json.loads((HERE/'zhiyuan.json').read_text(encoding='utf-8'))['sites'][0]
    assert site['name']==status['name']
    assert site['xy']==tuple(status['xy'])
    assert status['ids']==[site['pad']]==[model.ID]
    assert not status.get('replaceIds') and not status.get('replaceNames')
    solids=m.solids[model.SITE]
    assert sum(g=='花池 · 棕榈环纹干' for g,v in solids)==6
    assert sum(g=='外梯 · 上悬青玻璃' for g,v in solids)==16
    assert sum(g=='西门 · 宽级台阶' for g,v in solids)==2
    assert sum(g=='洗手池 · 排水孔' for g,v in solids)==3
    for group,points in solids:
        xs,ys,zs=zip(*(local(p) for p in points))
        # Preserve 3.6 m of the original clear central entrance and at least
        # 4.8 m of the external flight, with the old stair heights intact.
        if max(zs)>-.206 and min(zs)<1.98:
            assert min(xs)>.81 or min(ys)>1.8 or max(ys)<-1.8,(group,'front')
        if max(zs)>-.185 and min(zs)<6.578 and min(xs)<9.604 and group!='外梯 · 斜坡铺地':
            assert min(ys)>-11.28 or max(ys)<-16.08,(group,'stair')
    assert abs(3.45+model.FLOOR-3.985689680099487)<1e-9
    print('new',len(solids),'closed solids',m.report())
    return m,status


def legacy(source,records):
    """A cut may never cross a triangle or silently match the wrong object."""
    import numpy as np
    old={o['name']:o for o in json.loads(source.read_text(encoding='utf-8'))}
    assert len(records)==3
    for cut in records:
        ob=old[cut['name']]
        assert ob['nv']==cut['verts']==len(ob['verts'])
        gone=np.zeros(ob['nv'],dtype=bool)
        for start,end in cut['ranges']:
            assert 0<=start<end<=len(gone) and not gone[start:end].any()
            gone[start:end]=True
        fs=np.asarray(ob['faces'])
        assert fs.shape[1]==3
        selected=gone[fs]
        assert (selected.all(axis=1)==selected.any(axis=1)).all()
        removed=np.asarray(ob['verts'])[gone]-np.array((*model.ANCHOR,3.45+model.FLOOR))
        lo=removed.min(axis=0)
        hi=removed.max(axis=0)
        assert 0<gone.sum()<.31*ob['nv']
        if '瓷面塔' in cut['name']:
            assert gone.sum()==56
            assert np.allclose(lo,[3.581,-10.896,-.229],atol=.001)
            assert np.allclose(hi,[11.413,-10.616,13.261],atol=.001)
        else:
            assert hi[0]<.71 and hi[2]<.85,(cut['name'],hi)
        print('retire',ob['name'],int(gone.sum()),'verts',int(selected.all(axis=1).sum()),'triangles')


def campus(root,m):
    import numpy as np
    import shapely as sh
    folder=root/'terrain74/final744/newcampus/terrain74/model'
    solids=m.solids[model.SITE]
    low=[(g,v) for g,v in solids if min(p[2] for p in v)<2.75]
    footprints=[sh.MultiPoint([p[:2] for p in v]).convex_hull for _,v in low]
    whole=sh.union_all(footprints)
    a,b,c,d=whole.bounds
    for name in ('drive','kerb','foot'):
        data=np.load(folder/(name+'.npz'))
        tri=data['t']
        vertices=data['p']
        x,y=vertices[:,:2].T
        nearby=(x>a-9.)&(x<c+9.)&(y>b-9.)&(y<d+9.)
        faces=tri[nearby[tri].any(1)]
        if len(faces):
            surface=sh.union_all(sh.polygons(vertices[faces][:,:,:2]))
            print(name,'clearance',round(whole.distance(surface),6))
            assert whole.disjoint(surface),(name,whole.intersection(surface).area)
        if name!='kerb':
            continue
        # Compare the actual inside edge of every kerb stone at both aprons.
        xyz=vertices-np.array((*model.ANCHOR,3.45+model.FLOOR))
        edge=xyz[(xyz[:,0]>-5.05)&(xyz[:,0]<-4.98)&(xyz[:,1]>-23.)&(xyz[:,1]<3.)]
        stations={}
        for x,y,z in edge:
            if y not in stations or stations[y][1]<z:
                stations[y]=(x,z)
        differences=[]
        # Interpolate the built west border itself at every surveyed station.
        # Testing just edge(y) would miss a long quad drawn across a grade break.
        edges=[]
        for g,pts in low:
            if g not in ('西门 · 坡道洗砂砖','外梯 · 斜坡铺地'):
                continue
            top=[local(p) for p in pts[:len(pts)//2]]
            west=[p for p in top if p[0]< -4.98]
            if west:
                edges.extend(zip(west,west[1:]))
        for y,(x,z) in stations.items():
            if -21.119<y<-6.11 or -2.05<y<2.05:
                hits=[]
                for (u,a,h),(v,b,k) in edges:
                    if a<=y<=b:
                        t=(y-a)/(b-a)
                        hits.append((u+t*(v-u),h+t*(k-h)))
                assert len(hits)==1,(y,hits)
                px,pz=hits[0]
                differences.append((px-x,abs(z-pz)))
        dx,dz=np.asarray(differences).T
        print('edge gap',dx.min(),dx.max(),'max level difference',dz.max())
        assert dx.min()>.0005 and dx.max()<.0015 and dz.max()<.0012
    # Check gap and ground penetration along all approach edges, sampling
    # the triangles as built, not just the analytical grade function.
    dem=Grade(folder)
    heights=[]
    for g,pts in low:
        if g not in ('西门 · 坡道洗砂砖','外梯 · 斜坡铺地'):
            continue
        n=len(pts)//2
        depth=pts[0][2]-pts[n][2]
        # Interpolate each actual triangle, including both edge centres.
        for i in range(0,n-2,2):
            for js in ((i,i+1,i+3),(i,i+3,i+2)):
                tri=np.array([pts[j] for j in js])
                for w in ((1,0,0),(0,1,0),(0,0,1),(.5,.5,0),(0,.5,.5),
                          (.5,0,.5),(.25,.25,.5),(.5,.25,.25),(.25,.5,.25)):
                    x,y,z=np.asarray(w)@tri
                    delta=z+3.45-dem(x,y)
                    assert delta<depth-.002,(g,'exposed base',x,y,delta,depth)
                    heights.append(delta)
    print('landing height over ground',min(heights),max(heights))
    assert min(heights)>.008 and max(heights)<.404


def test_model():
    checked()


if __name__=='__main__':
    ap=ArgumentParser(description=__doc__)
    ap.add_argument('--campus',type=Path,help='Path to newcampus')
    ap.add_argument('--legacy',type=Path,help='facades78/index/zhiyuan.json')
    args=ap.parse_args()
    inspected,status=checked()
    if args.legacy:
        legacy(args.legacy,status['removeParts'])
    if args.campus:
        campus(args.campus,inspected)
