# SPDX-License-Identifier: GPL-3.0-only
"""Retain the original laundry clips and rods; vary by flat, not by face.
Five-mountain dormitories in Qilin North and Zhuyuan lodging wings only.
"""
import bpy,numpy as np,math
from mathutils import Vector as V
from random import Random
from collections import Counter
D=bpy.data
LABEL='五山 · 启林晾衣与竹园帘幕 25'
NOTE='衣物、垂帘、客房遮光和色彩按校园生活推定，保留原有楼层、窗框、百叶、栏杆与晾衣杆。'
C='纺织25 · '
SWATCHES=['e8e2ce','bec4bf','a7b7c2','e2d6c5','454754','4a5969','767a7b','8c9993','ac8b88','895446','576b6b','b59265','9a9783','dedede']
def tone(key,value,cloth=True):
    name=C+key
    if name in D.materials:return D.materials[name]
    m=D.materials.new(name);m.use_nodes=True
    col=tuple(((c/255+.055)/1.055)**2.4 for c in bytes.fromhex(value))+(1.,)
    m.diffuse_color=col
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=col
    bs.inputs['Roughness'].default_value=.81 if cloth else .57
    if cloth:bs.inputs['Sheen Weight'].default_value=.19
    return m
def slots(m,mats):
    off=len(m.materials)
    for a in mats:m.materials.append(a)
    return list(range(off,off+len(mats)))
def _laundry(o,v,ids,cloth,r,counts):
    me=o.data;faces=me.polygons
    fabric=[i for i,m in enumerate(me.materials) if m and m.name in {'五山 / '+s for s in ('linen','clay','navy','cotton')}]
    if not fabric:return
    flag=np.isin(ids,fabric)
    starts=set(int(i) for i in np.flatnonzero(flag & ~np.roll(flag,1)))
    if not starts:return
    paints=slots(me,cloth)
    wood=next((i for i,m in enumerate(me.materials) if m and m.name=='五山 / wood'),None)
    steel=next((i for i,m in enumerate(me.materials) if m and m.name=='五山 / steel'),None)
    if wood is None or steel is None:return
    while starts:
        k=min(starts);g=[]
        while k in starts:
            starts.remove(k)
            if k+40>=len(ids) or not (flag[k:k+16].all() and np.all(ids[k+16:k+40]==wood)):break
            j=faces[k].vertices[0]
            if faces[k+16].vertices[0]!=j+32 or faces[k+28].vertices[0]!=j+40:break
            g.append((k,j));k+=40
        if not g or not np.all(ids[k:k+12]==steel):continue
        # Rod and each pair of pegs are disconnected boxes. Verify dimensions.
        a=faces[k].vertices[0];rod=v[a:a+8]
        if len(rod)!=8:continue
        mid=rod.mean(axis=0);axis=rod[1]-rod[0];width=np.linalg.norm(axis)
        if width<1.85 or width>4.25 or abs(np.ptp(rod[:,2])-.033)>.001:continue
        axis=axis/width;front=np.array((axis[1],-axis[0],0.))
        size=[r.uniform(.325,.581) for _ in g]
        gap=r.uniform(.055,.176)
        total=sum(size)+(len(g)-1)*gap
        if total>width-.13:continue
        left=r.uniform(-width/2+.055,width/2-.055-total)
        used=[]
        for (index,j),w in zip(g,size):
            c=left+w*.5;left+=w+gap
            f=v[j:j+32]
            center=(v[j+32:j+40].mean(0)+v[j+40:j+48].mean(0))*.5
            along=(f-center)@axis
            scale=w/.464
            vert=(mid[2]-.019-f[:,2])
            vfac=r.uniform(.51,1.01)/max(.1,vert.max())
            # Keep the existing little drape ripples; offset and reshape the lower hem only.
            bend=r.uniform(-.033,.039);wind=r.uniform(-.091,.041)
            nonlinear=along*scale+c+bend*vert
            dist=((f-center)@front)*r.uniform(.65,1.08)+wind*vert
            f[:,:2]=mid[:2]+nonlinear[:,None]*axis[:2]+dist[:,None]*front[:2]
            f[:,2]=mid[2]-.019-vfac*vert
            for n in (-1,1):
                lo=j+(32 if n<0 else 40)
                peg=v[lo:lo+8]
                point=mid+axis*(c+n*w*.359)
                peg[:,:2]+=point[:2]-peg[:,:2].mean(0)
            ink=r.choice([t for t in paints if t not in used and t!=paints[9] or t==paints[9] and t not in used and r.random()<.26])
            ids[index:index+16]=ink;used.append(ink);counts['整件衣物']+=1
        counts['原晾杆']+=1
def _panes(o,hotel,ids,v,r,col,counts):
    me=o.data;f=me.polygons
    names=('五山实景 ∙ 窗绿','五山实景 ∙ 宾馆窗','五山实景 ∙ 帘幕','五山实景 ∙ 窗蓝') if hotel else tuple('五山 / '+n for n in ('glassA','glassB','glassC','curtain','shade'))
    candidate=[i for i,m in enumerate(me.materials) if m and m.name in names]
    if not candidate:return
    glass=[D.materials.get('窗内24 / '+s) for s in ('中空','清片','隔热')]
    if not all(glass):return
    surfaces=slots(me,glass)
    verts=[];polys=[];mids=[]
    lining=[tone('窗里 '+str(i),c,False) for i,c in enumerate(('253136','3f4d50','394247','49554e','453d3a','2c343e'))]
    lining.extend(tone('帘布 '+str(i),c) for i,c in enumerate(('b6aea0','a89e83','899897','959d9e','bfc1bc','807c73')))
    def quad(a,b,c,d,mat):
        j=len(verts);verts.extend((a,b,c,d));polys.append((j,j+1,j+2,j+3));mids.append(mat)
    for i0 in np.flatnonzero(np.isin(ids,candidate)):
        i=int(i0);p=f[i]
        if abs(p.normal.z)>.001:continue
        if hotel:
            if p.loop_total!=4:continue
            if p.center.x*p.normal.x+p.center.y*p.normal.y<0:continue
            if p.area<2.0:continue
            a,b,c,d=(V(v[j]) for j in p.vertices)
            if abs(a.z-b.z)>.002 or c.z<a.z+1.6:continue
            w=(b-a).length
            if not 1.28<w<2.82:continue
            if not (1.65<c.z-a.z<2.0):continue
            # Only the exterior glass face of the six-sided pane solid.
            ids[i]=r.choice(surfaces)
        else:
            if i+1>=len(f) or p.loop_total!=3 or ids[i+1]!=ids[i]:continue
            if tuple(f[i+1].vertices[:2])!=(p.vertices[0],p.vertices[2]):continue
            a,b,c=(V(v[j]) for j in p.vertices)
            w=(b-a).length
            if abs(a.z-b.z)>.001 or not (1.57<w<3.42 and 1.65<c.z-a.z<2.12):continue
            ids[i:i+2]=r.choice(surfaces)
        counts['竹园窗组' if hotel else '启林窗组']+=1
        axis=(b-a).normalized();normal=V((axis.y,-axis.x,0))
        h=c.z-a.z;up=V((0,0,h))
        q=a-normal*(.068 if hotel else .05)
        quad(q,q+axis*w,q+axis*w+up,q+up,r.randrange(6))
        # Open curtains reveal the sheer behind the glazing. Avoid the wall,
        # the back of the original pane and the outside sash.
        amount=r.choice((0,0,.17,.33,.42,.59,.81,.94,.99) if hotel else (0,0,0,0,0,.21,.33,.42,.68,.81))
        if not amount:continue
        counts['半掩帘幕']+=1
        fabric=r.randrange(6,12);u=r.uniform(.16,.84)
        for lo,hi in ((.016,amount*u*w),(w-amount*(1-u)*w,w-.016)):
            if hi-lo<.068:continue
            n=max(2,round((hi-lo)/.105))
            def hem(j):
                return a+axis*(lo+(hi-lo)*j/n)-normal*(.016+.015*(j%2))
            for j in range(n):
                a1=hem(j);b1=hem(j+1);quad(a1,b1,b1+up,a1+up,fabric)
    if not verts:return
    mesh=D.meshes.new('帘后25 ｜ '+o.name);mesh.from_pydata(verts,[],polys)
    for mat in lining:mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',mids);mesh.update()
    ob=D.objects.new(mesh.name,mesh);col.objects.link(ob);ob.parent=o;ob['依据']=NOTE
def apply():
    master=D.collections['五山 · 全域共用']
    if LABEL in master.children:return dict(master.children[LABEL].items())
    col=D.collections.new(LABEL);master.children.link(col);col['依据']=NOTE
    cloth=[tone('晾晒 '+str(i),h) for i,h in enumerate(SWATCHES)];counts=Counter()
    for o in list(D.objects):
        if o.type!='MESH' or o.data.users!=1 or o.hide_render:continue
        hotel=o.name.startswith('竹园宾馆 ∙ ') and o.name.endswith('客房与遮阳格栅')
        dorm=o.name.startswith('住宅 ｜ 9697101') and 1050<o.location.x<1490 and 266<o.location.y<610
        if not (dorm or hotel):continue
        me=o.data;ids=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('material_index',ids)
        x=np.empty(3*len(me.vertices),np.float32);me.vertices.foreach_get('co',x);v=x.reshape(-1,3).astype(float)
        rng=Random('laundry|'+o.name)
        if dorm:
            _laundry(o,v,ids,cloth,rng,counts)
            me.vertices.foreach_set('co',v.astype('f').ravel())
        _panes(o,hotel,ids,v,rng,col,counts)
        me.polygons.foreach_set('material_index',ids);me.update()
        counts['竹园客房翼' if hotel else '启林宿舍楼']+=1
    for k,n in counts.items():col[k]=int(n)
    print('FABRIC25',dict(counts),flush=True)
    return dict(counts)
