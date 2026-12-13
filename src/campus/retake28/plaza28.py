# SPDX-License-Identifier: GPL-3.0-only
"""Local entrance revision on the assembled Wushan 27e. No external assets."""
import bpy, bmesh, random
from math import sin, cos, tau
from mathutils import Vector, Matrix

TITLE='泳馆 · 入口石阶与指示字'
GROUP='三馆 · 28 南侧题名与种植'
D=bpy.data

def rgba(hexcode):
    return tuple(((c/255+.055)/1.055)**2.4 for c in bytes.fromhex(hexcode))+(1.,)

def finish(name,color,rough=.55,metal=.1,weather=None):
    m=D.materials.new('树伞广场 28 / '+name)
    m.use_nodes=True
    m.roughness=rough
    m.metallic=metal
    m.diffuse_color=rgba(color)
    t=m.node_tree
    b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    for k,v in [('Base Color',rgba(color)),('Roughness',rough),('Metallic',metal)]:
        b.inputs[k].default_value=v
    if name=='透光字面':
        b.inputs['Emission Color'].default_value=rgba('fffaf0')
        b.inputs['Emission Strength'].default_value=.45
    if weather:
        def node(kind,x,y):
            n=t.nodes.new('ShaderNode'+kind);n.location=x,y;return n
        link=t.links.new
        tc=node('TexCoord',-1290,190)
        sc=node('VectorMath',-1050,190);sc.operation='MULTIPLY'
        sc.inputs[1].default_value=(4.1,3.8,1.28) if metal>.1 else (12,12,12)
        link(tc.outputs['Object'],sc.inputs[0])
        noise=node('TexNoise',-810,190);link(sc.outputs[0],noise.inputs[0])
        noise.inputs['Scale'].default_value=1.85
        noise.inputs['Detail'].default_value=6
        ramp=node('ValToRGB',-545,260)
        for el,p,c in zip(ramp.color_ramp.elements,(.26,.76),(color,weather)):
            el.position=p;el.color=rgba(c)
        link(noise.outputs[0],ramp.inputs[0]);link(ramp.outputs[0],b.inputs['Base Color'])
        bump=node('Bump',-350,-75);bump.inputs['Strength'].default_value=.22
        bump.inputs['Distance'].default_value=.003
        link(noise.outputs[0],bump.inputs['Height']);link(bump.outputs[0],b.inputs['Normal'])
    return m

class Part:
    def __init__(self,name):
        self.name=name; self.v=[]; self.f=[]; self.keys=[]
    def face(self,vs,mat):
        p=len(self.v); self.v.extend(vs);self.f.append(tuple(range(p,p+len(vs))));self.keys.append(mat)
    def solid(self,a,b,mat):
        p=len(self.v); n=len(a)
        self.v.extend(a); self.v.extend(b)
        self.f.extend([tuple(range(p+n-1,p-1,-1)),tuple(range(p+n,p+n*2))])
        for i in range(n):
            j=p+i; k=p+(i+1)%n
            self.f.append((j,k,k+n,j+n))
        self.keys.extend([mat]*(n+2))
    def box(self,x1,x2,y1,y2,z1,z2,mat):
        def ring(z):return [(x1,y1,z),(x2,y1,z),(x2,y2,z),(x1,y2,z)]
        self.solid(ring(z1),ring(z2),mat)
    def rod(self,a,b,r1,r2,mat):
        a,b=Vector(a),Vector(b)
        axis=(b-a).normalized();u=axis.orthogonal().normalized();v=axis.cross(u)
        basis=[u*cos(tau*j/6)+v*sin(tau*j/6) for j in range(6)]
        self.solid([a+d*r1 for d in basis],[b+d*r2 for d in basis],mat)
    def build(self,col,width=0):
        m=D.meshes.new(self.name);m.from_pydata(self.v,[],self.f)
        keys=list(dict.fromkeys(self.keys))
        for k in keys:m.materials.append(k)
        m.polygons.foreach_set('material_index',[keys.index(k) for k in self.keys])
        m.update()
        o=D.objects.new(self.name,m)
        center=sum(map(Vector,o.bound_box),Vector())*.125
        m.transform(Matrix.Translation(-center));o.location=center
        col.objects.link(o)
        if width:
            mod=o.modifiers.new('圆角','BEVEL');mod.width=width;mod.segments=2;mod.harden_normals=True
        return o

def lettering(ob,steel,trim):
    # Original letters are triangle soup. Reconnect the loose strokes graphically
    # using shortest links on the back only. No new font dependency.
    mesh=ob.data
    white=next(i for i,m in enumerate(mesh.materials) if m.name.endswith('/ 三馆标白'))
    bm=bmesh.new()
    bm.from_mesh(mesh)
    remove=[]; groups=[[] for _ in range(9)]
    for v in bm.verts:
        x,y,z=ob.matrix_world@v.co
        if v.link_faces and v.link_faces[0].material_index==white:
            groups[4+round((x-51.995)/.849)].append(v)
        elif x>47.75 and -548.34<y<-547.06 and z<.62:
            remove.append(v)
    if len(remove)!=24 or not all(groups):
        bm.free()
        raise ValueError('Expected three old base blocks and nine glyphs on 27e')
    bmesh.ops.delete(bm,geom=remove,context='VERTS')
    wm=ob.matrix_world;inv=wm.inverted()
    centers=[]
    for g in groups:
        x,y,h=min((tuple(wm@v.co) for v in g),key=lambda p:p[2])
        centers.append(round(x,4))
        for v in g:
            p=wm@v.co
            p.y=-547.84+(p.y+547.84)*1.32
            p.z+=.665-h
            v.co=inv@p
    front=finish('透光字面','fffdf5',.34,.08)
    side=finish('折边银灰','666d78',.33,.56)
    mesh.materials.append(front);mesh.materials.append(side)
    links={}
    for f in bm.faces:
        if f.material_index!=white:continue
        pts=[wm@v.co for v in f.verts]
        f.material_index=len(mesh.materials)-(2 if max(p.y for p in pts)<-547.88 else 1)
        if min(p.y for p in pts)>-547.8:
            keys=[(round(p.x,5),round(p.z,5)) for p in pts]
            for k in keys: links.setdefault(k,set()).update(keys)
    bm.to_mesh(mesh);bm.free();mesh.update()
    islands=[[] for _ in range(9)]
    while links:
        stack=[next(iter(links))];points=set()
        while stack:
            q=stack.pop()
            if q in links:points.add(q);stack.extend(links.pop(q))
        islands[4+round((q[0]-51.995)/.849)].append(points)
    ties=0
    for parts in islands:
        parts.sort(key=lambda pts:min(z for x,z in pts))
        union=parts.pop(0)
        # Under the lowest stroke, concealed by the 6 mm intersection.
        x,z=min(union,key=lambda p:p[1])
        steel.box(x-.032,x+.032,-547.908,-547.74,.654,.676,trim)
        while parts:
            _,i,p,q=min(((a[0]-b[0])**2+(a[1]-b[1])**2,i,a,b)
                        for i,part in enumerate(parts) for a in part for b in union)
            steel.rod((p[0],-547.775,p[1]),(q[0],-547.775,q[1]),.008,.008,trim)
            union.update(parts.pop(i));ties+=1
    return centers,ties

def apply():
    ob=D.objects[TITLE]
    if D.collections.get(GROUP):return {'group':GROUP,'installed':True}
    group=D.collections.new(GROUP);ob.users_collection[0].children.link(group)
    rng=random.Random(1828024);u=rng.uniform
    charcoal=finish('石墨烤漆','505764',.43,.38)
    trim=finish('安装件','333a40',.49,.48)
    rust=finish('耐候钢','462722',.62,.28,'99563a')
    lip=finish('翻边','6d3c2c',.54,.37)
    soil=finish('种植土','382921',.91,.01,'61503e')
    turf=finish('细草坪','24321c',.88,0.,'617338')
    greens=[finish('草叶 %d'%i,c,.79,.01) for i,c in enumerate(('304024','435425','53662c','728136','93994a','aa9859'))]
    steel=Part('题名 · 镂空折梁与暗撑')
    centers,ties=lettering(ob,steel,trim)
    # Front elevation viewed from -Y. An open triangular frame folded back
    # along both ends, with a short shoe at ground level.
    def section(points):
        def ring(y):return [(x,y,z) for x,z in points]
        steel.solid(ring(-547.57),ring(-548.116),charcoal)
    section([(47.86,.481),(56.13,.481),(56.13,.65),(47.86,.65)])
    section([(47.86,.481),(49.86,.127),(49.86,.292),(49.06,.481)])
    section([(49.86,.127),(52.47,.127),(52.47,.292),(49.86,.292)])
    section([(52.47,.127),(56.13,.481),(54.54,.481),(52.47,.292)])
    steel.box(49.91,52.42,-548.057,-547.63,.073,.134,trim)
    steel.box(48.134,55.862,-547.937,-547.731,.646,.671,trim)
    steel.build(group,.005)
    bed=Part('入口 · 斜切锈钢花池及压边')
    plants=Part('入口 · 台阶旁的沿阶草')
    ground=Part('题名 · 细草坪')
    def grass(x,y,z,h,count=22):
        col=rng.randrange(4)
        for j in range(count):
            a=j*2.4+u(-.25,.25);c=cos(a);s=sin(a)
            L=h*u(.58,1.26);w=h*u(.019,.057)
            r=h*u(.03,.29);lean=L*u(.12,.87)
            k=greens[min(5,col+rng.choice([0,0,0,1,1,2]))]
            def pt(t,side):
                dr=r+lean*t**1.7
                return x+dr*c-side*w*s,y+dr*s+side*w*c,z+L*t*(1.34-.75*t*lean/L)
            plants.face([pt(0,-.52),pt(0,.52),pt(.57,1),pt(.57,-1)],k)
            plants.face([pt(.57,-1),pt(.57,1),pt(1,0)],k)
    # The steps and landing remain in place. Left planter shares the side
    # of the stairs, and its vegetation stops short of the west facade.
    def rim(x1,x2,y1,y2,z,mat):
        for y in [y1,y2-.047]:
            bed.box(x1,x2,y,y+.047,z-.016,z+.006,mat)
        for x in [x1,x2-.047]:
            bed.box(x,x+.047,y1+.047,y2-.047,z-.016,z+.006,mat)
    rim(36.226,38.306,-548.435,-543.08,.779,lip)
    bed.box(36.31,38.224,-548.368,-543.15,.772,.792,soil)
    for i in range(118):grass(u(36.46,38.12),u(-548.25,-547.04),.786,u(.16,.39))
    low=[(47.71,-547.416),(54.95,-547.416),(55.45,-546.65),(55.45,-545.54),(47.71,-545.54)]
    top=[(47.71,-547.02),(54.71,-547.02),(54.99,-546.58),(54.99,-545.54),(47.71,-545.54)]
    bed.solid([(*xy,.066) for xy in low],[(*xy,.776) for xy in top],rust)
    def inset(t,z):return [(x+(51.35-x)*t,y+(-546.27-y)*4*t,z) for x,y in top]
    bed.solid(inset(-.001,.769),inset(-.001,.79),lip)
    bed.solid(inset(.017,.785),inset(.017,.796),soil)
    for j in range(1,6):
        x=47.71+1.186*j
        bed.rod((x,-547.418,.101),(x-.039*j,-547.022,.771),.004,.004,lip)
    for i in range(427):
        x=u(47.89,54.61);y=u(-546.88,-545.72)
        grass(x,y,.787,u(.144,.294)*(.91+.23*sin(x*3.8)+.18*cos(y*8.5)))
    ground.box(47.73,55.98,-548.403,-547.23,.071,.124,turf)
    for i in range(680):
        x=u(47.82,55.87);y=u(-548.34,-547.39)
        if 49.82<x<52.51 and -548.13<y<-547.55:continue
        grass(x,y,.121,u(.023,.061),6)
    for i in range(90):
        grass(u(47.85,54.8),u(-547.525,-547.39),.12,u(.091,.216),16)
    bed.build(group,.0025);ground.build(group,.004);plants.build(group)
    return dict(group=GROUP,mount_x=centers,mount_z=.665,back_ties=ties,plants_faces=len(plants.f),
                added_faces=sum(len(o.data.polygons) for o in group.objects))
