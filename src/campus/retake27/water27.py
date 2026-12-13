# SPDX-License-Identifier: GPL-3.0-only
"""Black swan, contact-scale wave field. Additive branch on the R26b water graph.
All positions and displacements in metres. No camera or lamp dependencies.
"""
import bpy
D=bpy.data
TAG='浸羽 · 接触波 27'
FIELD='水线 · 浸深及方位'

class Math:
    def __init__(self,g,left,top):
        self.g=g
        self.lanes={}
        self.left=left
        self.top=top
    def op(self,kind,a,b=None,title=''):
        g=self.g
        x=max([v.node.location.x+175 for v in (a,b) if hasattr(v,'node')]+[self.left])
        k=self.lanes.get(x,0);self.lanes[x]=k+1
        n=g.nodes.new('ShaderNodeMath')
        n.operation=kind;n.location=x,self.top-154*k;n.label=title;n.hide=not title
        for i,v in enumerate((a,b)):
            if hasattr(v,'node'):g.links.new(v,n.inputs[i])
            elif v is not None:n.inputs[i].default_value=v
        return n.outputs[0]
    def add(self,a,b):return self.op('ADD',a,b)
    def mul(self,a,b):return self.op('MULTIPLY',a,b)
    def sub(self,a,b):return self.op('SUBTRACT',a,b)
    def cos(self,a):return self.op('COSINE',a)
    def sat(self,a):return self.op('MINIMUM',1.,self.op('MAXIMUM',0.,a))
    def bell(self,a,w):return self.op('EXPONENT',self.mul(self.mul(a,a),-1/(w*w)))

def contact():
    g=D.node_groups.new(TAG,'GeometryNodeTree')
    for label in ('距腹侧','身体纵轴','身体横轴','帧秒','游速比','左右相位'):
        g.interface.new_socket(name=label,in_out='INPUT',socket_type='NodeSocketFloat')
    g.interface.new_socket(name='附加波高',in_out='OUTPUT',socket_type='NodeSocketFloat')
    n=g.nodes.new('NodeGroupInput');n.location=-3200,0
    r,x,y,t,u,p=n.outputs[:6]
    m=Math(g,-3010,520)
    A,M,S,C,B=m.add,m.mul,m.sub,m.cos,m.bell
    # Longitudinal coordinates are rotated with the actual bird. Different
    # strokes and wave speeds prevent the flanks falling into mirror symmetry.
    def oscill(v,k,w,phase):
        return C(A(S(M(v,k),M(t,w)),phase))
    side=m.sat(A(.5,M(y,8)))
    stroke=oscill(x,5.36,5.12,A(M(side,2.82),p))
    gust=oscill(A(x,M(y,.71)),35.6,8.6,p)
    chop=oscill(S(y,M(x,.42)),19.,4.1,A(M(p,2.1),M(stroke,.87)))
    bow=m.sat(A(.29,M(x,2.0)))
    stern=m.sat(S(-.22,M(x,3.37)))
    # Nearly stationary leading shoulder, followed by the first depression.
    # Source distance is recomputed from the animated hull, not an ellipse.
    d=A(r,A(M(chop,.012),M(gust,.005)))
    power=A(A(.49,M(bow,.6)),M(stern,.42))
    press=M(power,A(.88,M(chop,.22)))
    # Narrow depression immediately against the flank, raised broken outer lip.
    bound=S(M(B(S(d,.061),.026),.0067),M(B(S(d,.012),.021),.0037))
    ridge=M(bound,press)
    # A dispersive pair. The moving source Doppler shift reduces the forward
    # phase speed and increases the aft phase speed. Use a finite decay band
    # so that the existing far wake never becomes a set of concentric rings.
    drift=M(M(u,.112),S(bow,stern))
    swell=A(S(M(d,45.2),M(t,21.1)),A(p,A(M(gust,.34),M(stroke,.63))))
    # Do not multiply time by a changing local speed. A distance-dependent
    # phase lag changes the wavelength while retaining temporal continuity.
    swell=A(swell,M(M(d,105.),drift))
    front=M(M(C(swell),B(S(r,.156),.124)),M(press,.0046))
    # Asymmetric V lobes emerge from the rear flanks and trail the feet.
    ay=m.op('SQRT',A(.00022,M(y,y)))
    aft=S(-.18,x)
    width=S(ay,A(A(.148,M(aft,.39)),A(M(chop,.018),M(stroke,.01))))
    fan=M(B(S(aft,.29),.383),m.sat(M(aft,5.8)))
    wing=S(M(B(width,.033),.0081),M(B(S(width,.064),.041),.0048))
    aft= M(M(fan,wing),A(.97,M(stroke,.32)))
    # Smoothly suppress all of this branch beyond a 0.9 m contact zone.
    weight=M(m.sat(M(S(.90,r),4.5)),m.sat(A(.08,M(u,.86))))
    dz=m.op('MULTIPLY',A(A(ridge,front),aft),weight,'胸前短波与尾羽外展波')
    out=g.nodes.new('NodeGroupOutput');out.location=dz.node.location.x+210,0
    g.links.new(dz,out.inputs[0]);return g

def upgrade(orig,standard):
    g=orig.copy();g.name='27 · '+orig.name;orig.use_fake_user=True
    anchors=[n for n in g.nodes if n.label=='距躯干的有向距离和纵横坐标']
    waves=[n for n in g.nodes if n.name.startswith('波迹 | ')]
    assert len(anchors)==len(waves)==2
    old=next(n for n in g.nodes if n.label=='水面高差')
    tail=old.inputs['Z'].links[0].from_socket
    for i,wave in enumerate(waves):
        a=next(n for n in anchors if n.inputs['Y'].links[0].from_socket==wave.inputs[0].links[0].from_socket)
        n=g.nodes.new('GeometryNodeGroup');n.node_tree=standard
        n.label=n.name='浸羽 | '+wave.name[5:]
        n.location=old.location.x-980,old.location.y-2510-600*i;n.width=214
        for j,s in enumerate(list(a.inputs[:3])+[wave.inputs[2],wave.inputs[4]]):
            g.links.new(s.links[0].from_socket,n.inputs[j])
        n.inputs[5].default_value=wave.inputs[5].default_value
        gain=g.nodes.new('ShaderNodeMath');gain.operation='MULTIPLY';gain.location=n.location.x+265,n.location.y
        gain.name=gain.label='近身波幅 | '+wave.name[5:];gain.inputs[1].default_value=1.
        g.links.new(n.outputs[0],gain.inputs[0])
        mix=g.nodes.new('ShaderNodeMath');mix.operation='ADD';mix.location=n.location.x+470+i*170,n.location.y
        g.links.new(tail,mix.inputs[0]);g.links.new(gain.outputs[0],mix.inputs[1])
        tail=mix.outputs[0]
    g.links.new(tail,old.inputs['Z'])
    g[TAG]=True
    return g

def optics(source):
    # Where bound waves squeeze the short wind ripples, retain a fraction
    # of their micro-normal. A broad surface normal still includes ALL
    # animated geometry, plus low-frequency wind. Never add backlight or foam.
    mat=source.copy();mat.name='27 · '+source.name;source.use_fake_user=True
    g=mat.node_tree
    bs=g.nodes['Principled BSDF']
    micro=bs.inputs['Normal'].links[0].from_socket
    assert micro.node.label=='弯月面 · 水面张力细波'
    orig=next(n for n in g.nodes if n.type=='ATTRIBUTE' and n.attribute_name==FIELD)
    at=g.nodes.new('ShaderNodeSeparateXYZ');at.location=-2610,-3380
    g.links.new(orig.outputs['Vector'],at.inputs[0])
    r,x,y=at.outputs[:3]
    m=Math(g,-2380,-3380)
    A,M,B,S,C=m.add,m.mul,m.bell,m.sub,m.cos
    # Compress the normal bandwidth around the primary travelling ridge only.
    # The mask suppresses this branch entirely on meshes lacking the attribute.
    valid=m.op('GREATER_THAN',A(M(x,x),M(y,y)),.002)
    taper=M(m.sat(M(S(.46,r),6.25)),valid)
    sheet=M(taper,B(S(r,.108),.139))
    fac=M(sheet,A(.68,M(C(A(M(x,18),M(y,24))),.15)))
    mix=g.nodes.new('ShaderNodeMixRGB');mix.location=fac.node.location.x+190,-3370;mix.label='短波带内的镜面收束'
    g.links.new(fac,mix.inputs[0]);g.links.new(micro,mix.inputs[1]);g.links.new(g.nodes['Bump.001'].outputs[0],mix.inputs[2])
    norm=g.nodes.new('ShaderNodeVectorMath');norm.operation='NORMALIZE';norm.location=mix.location.x+215,-3370
    g.links.new(mix.outputs[0],norm.inputs[0]);g.links.new(norm.outputs[0],bs.inputs['Normal'])
    mat[TAG]=True;return mat

def apply():
    pairs=[(o,m) for o in D.objects if o.name.startswith('湖上风 · ') for m in o.modifiers if m.type=='NODES' and m.name.startswith('黑天鹅 | 浸水')]
    assert len(pairs)==3
    groups={};mats={};std=None
    for o,m in pairs:
        old=m.node_group
        if not old.get(TAG):
            if std is None:std=contact()
            if old not in groups:groups[old]=upgrade(old,std)
            m.node_group=groups[old]
        slot=o.material_slots[0];mat=slot.material
        if not mat.get(TAG):
            if mat not in mats:mats[mat]=optics(mat)
            slot.link='OBJECT';slot.material=mats[mat]
    return dict(water=[o.name for o,m in pairs],trees=sorted(set(m.node_group.name for o,m in pairs)),material=sorted(set(o.material_slots[0].material.name for o,m in pairs)),birds=4)
