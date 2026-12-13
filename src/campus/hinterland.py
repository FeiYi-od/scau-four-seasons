# SPDX-License-Identifier: GPL-3.0-only
"""Wushan context planting. Run with ../.tools/bin/python -B hinterland.py.
Inside Blender call build(collection) after the original vegetation emitters exist.
No building, surveyed campus planting, library foliage or original point data is edited.
"""
from pathlib import Path
import math, random, json
import numpy as np

ROOT = Path(__file__).resolve().parent
DATA = ROOT/'build/border.json'
TREE = '全域 · 乔木 '
SCRUB = '全域 · 林下 '
SCALE = [(1.89,1.81,2.14),(2.21,2.05,2.41),(2.58,2.39,2.83),(.476,.513,.59)]


def main():
    import os
    os.chdir(ROOT)
    import drafting as r
    sh = r.sh
    rng = random.Random(38006)
    u = rng.uniform
    old = np.array([[q[2],q[3]] for q in json.loads((ROOT/'build/plants.json').read_text())])
    kd = r.cKDTree(old)
    exterior = r.box(-1745,-969,1745,1230)
    southern = r.box(-107,-803,338,-578)
    streets = []
    for rec in r.roads:
        h=rec['tags']['highway']
        shoulder = max(rec['width_m']*.5,5.6 if h in ('motorway','motorway_link') else 0)
        if rec['tags'].get('bridge'):shoulder=max(shoulder,5.9)
        if rec['name']=='华南快速':shoulder=max(shoulder,11.8)
        streets.append(r.line(rec).buffer(shoulder+1.35,quad_segs=3))
    highway = r.union([r.line(rec) for rec in r.roads if rec['name'] in ('华南快速','广州环城高速','华南东侧路')])
    corridor=highway.buffer(38,quad_segs=3)
    fields=r.spread(a for a in r.base['context_land'] if a['tags'].get('landuse') in ('orchard','farmland','farmyard','aquaculture','plant_nursery') or a['tags'].get('amenity')=='parking')
    water=r.union([r.channel,r.lakes,r.spread(r.base['context_water'])])
    paths=r.union(streets)
    blocks=r.union([r.allblocks,r.spread(r.base['context_buildings'])])
    no_plant=r.union([r.site.buffer(1.3),r.study.buffer(36),fields,r.orchards,blocks.buffer(2),
                      r.games.buffer(4),r.spread(r.base['context_sport']).buffer(5),
                      water.buffer(3),paths,r.spread(r.base['context_plazas']),
                      r.box(408,143,786,274),r.box(-183,-643,-91,-516)])
    allowed=exterior.difference(no_plant)
    forest=allowed.buffer(-2.7,quad_segs=2)
    for area in (allowed,forest,southern,corridor,no_plant):sh.prepare(area)
    rows={kind+str(j):[] for kind in (TREE,SCRUB) for j in range(4)}
    table={}
    def admit(x,y,d):
        i,j=int(x//7),int(y//7)
        for a in (i-1,i,i+1):
            for b in (j-1,j,j+1):
                for xx,yy in table.get((a,b),()):
                    if (xx-x)**2+(yy-y)**2 < d*d:return False
        table.setdefault((i,j),[]).append((x,y))
        return True
    # Plant irregular neighbourhoods around existing isolated context trees, with
    # denser coverage along arterial edges and the area south of the sports centre.
    gen=np.random.default_rng(4165)
    anchors=old[sh.contains_xy(allowed,old[:,0],old[:,1])]
    candidates=np.concatenate([gen.uniform([-1745,-969],[1745,1230],(49000,2)),
                               gen.uniform([-107,-803],[338,-578],(5400,2)),
                               np.repeat(anchors,3,axis=0)+gen.normal(0,6,(len(anchors)*3,2))])
    gen.shuffle(candidates)
    candidates=candidates[sh.contains_xy(forest,candidates[:,0],candidates[:,1])]
    candidates=candidates[kd.query(candidates)[0]>4.7]
    tree_centers=[]
    for x,y in candidates:
        south=sh.contains_xy(southern,x,y)
        road=sh.contains_xy(corridor,x,y)
        groove=.51+.17*math.sin(.078*x+.031*y)+.21*math.cos(.034*x-.058*y)+.17*math.sin(.147*x+.092*y)
        if rng.random() > (.93 if south else .9 if road else .51*groove+.12):continue
        if not admit(x,y,5.08 if south else 5.47 if road else 6.5):continue
        k=rng.choices((0,1,2,3),weights=(.34,.31,.29,.06))[0]
        size=u(.68,1.07) if south else u(.69,1.17)
        a,b,c=SCALE[k]
        rows[TREE+str(k)].append([x,y,0,u(0,math.tau),size*a,size*b*u(.87,1.14),size*c*u(.89,1.12)])
        tree_centers.append((x,y))
    for x,y in list(anchors)+tree_centers:
        south=sh.contains_xy(southern,x,y)
        road=sh.contains_xy(corridor,x,y)
        if rng.random()>(.91 if south else .73 if road else .24):continue
        ang=u(0,math.tau)
        for _ in range(rng.randint(7,14) if south else rng.randint(3,8)):
            phi=ang+rng.gauss(0,1.04)
            distance=u(.67,3.9)
            xx=x+math.cos(phi)*distance;yy=y+math.sin(phi)*distance
            if not sh.contains_xy(allowed,xx,yy):continue
            k=rng.randrange(4)
            scale=u(.59,1.47)
            rows[SCRUB+str(k)].append([xx,yy,0,u(0,math.tau),scale,scale*u(.69,1.24),scale*u(.76,1.12)])
    summary={'seed':38006,'outside_only':True,'groups':{}}
    for key,seq in rows.items():
        arr=np.asarray(seq,dtype='f8')
        arr[:,2]=r.sample(r.elev,arr[:,0],arr[:,1])-(.185 if key.startswith(TREE) else .103)
        arr=np.round(arr,4)
        a,b=arr[:,:2].T
        excluded=sh.intersects_xy(no_plant,a,b)
        arr=arr[~excluded];a,b=arr[:,:2].T
        assert np.isfinite(arr).all() and not np.any(sh.intersects_xy(no_plant,a,b))
        summary['groups'][key]=dict(count=len(arr),south=int(sh.contains_xy(southern,a,b).sum()),
                                   highway=int(sh.contains_xy(corridor,a,b).sum()),conflicts=0)
        rows[key]=arr.tolist()
    DATA.write_text(json.dumps({'audit':summary,'points':rows},ensure_ascii=False,separators=(',',':')))
    print('BORDER',summary,flush=True)

def _tone(material):
    """Break up the outer terrain in world metres from aerial swaths down to fine soil."""
    if material.get('校外草本层'):return
    t=material.node_tree
    bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    def color(h):return tuple(((int(h[j:j+2],16)/255+.055)/1.055)**2.4 for j in (0,2,4))+(1.,)
    def node(kind,x,y,name):
        n=t.nodes.new('ShaderNode'+kind);n.location=(x,y);n.name=n.label=name
        return n
    link=t.links.new
    p=node('NewGeometry',-1930,-510,'草地 · 世界位置').outputs['Position']
    def noise(name,y,size,detail):
        n=node('TexNoise',-1640,y,name)
        n.inputs['Scale'].default_value=size
        n.inputs['Detail'].default_value=detail
        n.inputs['Roughness'].default_value=.64
        link(p,n.inputs['Vector'])
        return n.outputs['Fac']
    broad=noise('坡地水分与养护差异',-405,.012,6.4)
    patch=noise('林隙 · 地被斑块',-790,.29,5.1)
    detail=noise('土壤 · 草梗与碎叶',-1150,10.6,3.4)
    mid=node('MixRGB',-1180,-510,'草被尺度叠加')
    mid.inputs[0].default_value=.36
    link(broad,mid.inputs[1]);link(patch,mid.inputs[2])
    ramp=node('ValToRGB',-908,-532,'草被 · 林下至枯黄')
    stops=[(.22,'323822'),(.39,'494E29'),(.51,'625F34'),(.63,'777042'),(.79,'907A57')]
    ramp.color_ramp.interpolation='EASE'
    for i,(k,h) in enumerate(stops):
        e=ramp.color_ramp.elements[i] if i<2 else ramp.color_ramp.elements.new(k)
        e.position=k;e.color=color(h)
    link(mid.outputs[0],ramp.inputs[0])
    tint=node('MixRGB',-581,-507,'碎叶漫反射')
    tint.blend_type='MULTIPLY';tint.inputs[0].default_value=.31
    link(ramp.outputs[0],tint.inputs[1]);link(detail,tint.inputs[2])
    link(tint.outputs[0],bs.inputs['Base Color'])
    bump=node('Bump',-447,-800,'根系与表土微起伏')
    bump.inputs['Strength'].default_value=.37;bump.inputs['Distance'].default_value=.029
    link(detail,bump.inputs['Height']);link(bump.outputs[0],bs.inputs['Normal'])
    material.diffuse_color=color('5E6036')
    bs.inputs['Roughness'].default_value=.927
    if 'Specular IOR Level' in bs.inputs:bs.inputs['Specular IOR Level'].default_value=.17
    material['校外草本层']=1


def build(parent_collection):
    """Copy only point emitters. Their original Geometry Nodes trees stay shared."""
    import bpy
    d=bpy.data
    payload=json.loads(DATA.read_text())
    _tone(d.materials['五山 / outerground'])
    made=0
    for key,raw in payload['points'].items():
        if not raw:continue
        source=d.objects[key]
        label='外缘 · '+key.split(' · ')[-1]
        if d.objects.get(label):continue
        a=np.asarray(raw,dtype=np.float32)
        points=d.meshes.new(label+' · 生态估植')
        points.vertices.add(len(a));points.vertices.foreach_set('co',a[:,:3].copy().ravel())
        points.update()
        rot=np.zeros((len(a),3),'f4');rot[:,2]=a[:,3]
        for name,attr in (('Scale',a[:,4:7]),('Rotation',rot)):
            points.attributes.new(name,'FLOAT_VECTOR','POINT').data.foreach_set('vector',attr.copy().ravel())
        points.update()
        ob=source.copy();ob.data=points;ob.name=label
        ob['依据']='外围场景估植 · 依托现有地形与公开地块避让'
        parent_collection.objects.link(ob)
        assert ob.modifiers['林分'].node_group==source.modifiers['林分'].node_group
        made+=len(a)
    return made


if __name__=='__main__':
    main()
