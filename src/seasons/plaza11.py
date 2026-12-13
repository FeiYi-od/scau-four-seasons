# SPDX-License-Identifier: GPL-3.0-only
from places import *
def apply(common):
    group=section('鄱阳路 · 接南广场',common)
    patch=np.load(root/'stage/pyroad.npz')
    for k,name,mat in [('road','鄱阳路 · 接缝','沥青 · 骨料'),('foot','鄱阳路 · 步道','步道 · 混凝土')]:
        add(name,mesh(name,patch[k+'v'].tolist(),patch[k+'f'].tolist(),[D.materials[mat]]),group)
    X,Y=patch['line'].T
    def edge(x):return float(np.interp(x,X,Y))+6.03*sqrt(1+(.1693 if x>=-507.93 else .26886)**2)
    for n in ('前庭 · 弧形车道与旗台','南广场 · 倒角块石'):
        ob=D.objects[n];data=ob.data
        # Compress the last 19 m of tilework to the oblique northern road edge.
        for v in data.vertices:
            x,y,z=v.co
            if y>-82 or abs(x)>11.8:continue
            dest=edge(x+A.x)-A.y
            v.co.y=-82 + (y+82)*(-82-dest)/19.
        data.update()
    remap=[]
    for o in D.objects:
        x,y,z=o.location
        if not (-561<x<-421 and -305<y<-271):continue
        if o.instance_collection is not None and o.instance_collection.name.startswith('苗圃 · bloom.') and y<edge(x)+.52:
            remap.append((o,edge(x)+1.68+.23*sin(x*6.71)))
    for o,y in remap:o.location.y=y
    print('ROAD11 adjusted flowering organs',len(remap),flush=True)
