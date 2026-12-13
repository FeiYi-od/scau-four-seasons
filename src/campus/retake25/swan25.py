# SPDX-License-Identifier: GPL-3.0-only
"""Two-lake swan revision for Wushan Journey. Water is displaced once in the
existing lake geometry. SI metres; assumes the supplied 24 fps trajectories.
Regenerate with apply() after changing bird animation to refresh turn history.
"""
import bpy
from math import sin, cos, atan2, hypot
D=bpy.data
TAG='沿游径展开 · 25'
def channelset(bird):
    a=bird.animation_data.action
    return {(fc.data_path,fc.array_index):fc for layer in a.layers
            for strip in layer.strips for bag in strip.channelbags
            for fc in bag.fcurves if fc.data_path.startswith('delta_')}

def history(bird,drift,speed):
    curves=channelset(bird)
    x=curves['delta_location',0].evaluate
    y=curves['delta_location',1].evaluate
    spin=curves['delta_rotation_euler',2].evaluate
    def point(f):
        if f>=1:return x(f),y(f)
        # Extrapolate the first measured glide for the pre-roll, no collapsed
        # wake on frame one. The yaw on the same bird is the reference frame.
        a=(f-1)/12.
        return (x(1)+(x(13)-x(1))*a,y(1)+(y(13)-y(1))*a)
    def vector(f1,f2):
        p,q=point(f1),point(f2)
        return q[0]-p[0],q[1]-p[1]
    for f in range(1,254,4):
        vx,vy=vector(f-72,f)
        yaw=bird.rotation_euler.z+spin(f)
        turn=atan2(vy,vx)-yaw
        drift.default_value=sin(turn)
        # A smoothly varying envelope proportional to the mean speed through
        # water. This field is art-directed, not a solver for hull drag.
        vx,vy=vector(f-16,f+4)
        speed.default_value=min(1.23,1.2*hypot(vx,vy)/.115)
        for v in (drift,speed):
            v.keyframe_insert(data_path='default_value',frame=f)

def profile():
    g=D.node_groups.new('水面 · 双翼尾纹及胸前弧波 25','GeometryNodeTree')
    for label in ('纵坐标','横坐标','时间','航向滞后','相对速度','相位','体长比例'):
        g.interface.new_socket(name=label,in_out='INPUT',socket_type='NodeSocketFloat')
    g.interface.new_socket(name='局部高差',in_out='OUTPUT',socket_type='NodeSocketFloat')
    def node(kind,x,y,label=''):
        n=g.nodes.new(kind);n.location=x,y;n.label=label;return n
    ni=node('NodeGroupInput',-3300,360)
    x,y,t,turn,spd,seed,s=ni.outputs[:7]
    ranks={}
    def op(kind,a,b=None,label=''):
        dx=max([v.node.location.x for v in (a,b) if hasattr(v,'node')]+[-3300])+176
        lane=max(ranks.get(dx,0),part)
        ranks[dx]=lane+1
        n=node('ShaderNodeMath',dx,720-lane*147,label)
        n.operation=kind;n.hide=not bool(label)
        for i,v in enumerate((a,b)):
            if v is None:continue
            if hasattr(v,'node'):g.links.new(v,n.inputs[i])
            else:n.inputs[i].default_value=v
        return n.outputs[0]
    def add(a,b):return op('ADD',a,b)
    def sub(a,b):return op('SUBTRACT',a,b)
    def mul(a,b):return op('MULTIPLY',a,b)
    def sq(a):return mul(a,a)
    def gauss(a,k):return op('EXPONENT',mul(sq(a),-1./(k*k)))
    def cosine(a):return op('COSINE',a)
    def soft(a,b,c):
        n=node('ShaderNodeMapRange',a.node.location.x+186,-2650-239*part)
        n.clamp=True;n.interpolation_type='SMOOTHSTEP'
        g.links.new(a,n.inputs[0]);n.inputs[1].default_value=b;n.inputs[2].default_value=c
        return n.outputs[0]
    # Breast ellipse: a short, stationary pressure ridge and a travelling
    # secondary outward ripple, shaped across the front half of the body.
    part=0
    r=op('SQRT',add(sq(x),sq(mul(y,1.86))),label='迎水弧面')
    bow=sub(r,mul(.439,s))
    unsteady=mul(.008,cosine(add(add(mul(y,14.2),seed),mul(t,3.45))))
    d=add(bow,unsteady)
    outer=mul(gauss(d,.046),.0059)
    inner=mul(gauss(sub(d,.073),.055),-.0032)
    ripple=mul(mul(cosine(add(sub(mul(d,39.),mul(t,6.15)),seed)),gauss(sub(d,.102),.128)),.00155)
    front=mul(soft(x,.104,.326),add(add(outer,inner),ripple))
    # Behind the shoulder, side waves turn toward the *past* track.
    # Their spacing grows, and amplitude falls towards the rear and outer rim.
    part=12
    behind=sub(.145,x)
    a=op('MAXIMUM',behind,0.)
    onset=soft(behind,-.02,.368)
    along=mul(onset,gauss(sub(a,.562),1.109))
    across=add(y,mul(mul(turn,a),soft(a,.037,.858)))
    wind=mul(.012,cosine(add(add(mul(a,9.9),mul(y,4.8)),sub(seed,mul(t,3.23)))))
    ay=op('SQRT',add(sq(add(across,wind)),.00085))
    width=add(mul(.178,s),mul(.316,a))
    rel=sub(ay,width)
    # Diverging crest, trough, then a weaker second shoulder. Bands are
    # asymmetric, with moving fluting and staggered paddle envelopes.
    part=21
    facet=cosine(add(sub(mul(a,12.3),mul(t,4.87)),add(mul(y,5.8),seed)))
    first=mul(gauss(rel,.038),.0067)
    trough=mul(gauss(add(rel,.069),.049),-.00495)
    flank=mul(gauss(sub(rel,.081),.043),.0022)
    wings=mul(mul(add(first,add(trough,flank)),along),add(.89,mul(.226,facet)))
    part=30
    # Paddles emit shorter concentric waves. They spread, lag and dissipate.
    # For k = 37 radians/m a deep-water wave has angular speed ~19 rad/s.
    # Account for the modest forward speed in the body-relative phase.
    p=add(mul(a,.82),mul(sq(across),1.34))
    rolling=cosine(add(sub(mul(p,37.),mul(t,21.92)),add(seed,mul(across,4.53))))
    aft=mul(mul(soft(a,.34,.72),gauss(sub(a,.77),.803)),gauss(across,.37))
    stern=mul(mul(rolling,aft),.0025)
    dz=op('MULTIPLY',add(front,add(wings,stern)),spd,'以游速调节高差')
    out=node('NodeGroupOutput',dz.node.location.x+225,dz.node.location.y)
    g.links.new(dz,out.inputs[0])
    return g

def _birds(g):
    birds=[n for n in g.nodes if n.type=='OBJECT_INFO' and n.inputs['Object'].default_value and n.inputs['Object'].default_value.name.startswith('黑天鹅 · Cygnus')]
    assert len(birds)==2
    for n in birds:
        yield n.inputs['Object'].default_value

def _update(g):
    for bird in _birds(g):
        drift=g.nodes['游向 | '+bird.name].outputs[0]
        speed=g.nodes['泳速 | '+bird.name].outputs[0]
        history(bird,drift,speed)

def apply():
    # Copy just the two shared node trees; do not touch the other modifiers,
    # topology, waterline shader attributes, wave shape keys or visibility.
    pairs=[]
    for ob in D.objects:
        if not ob.name.startswith('湖上风 · '):continue
        for m in ob.modifiers:
            if m.type=='NODES' and m.name.startswith('黑天鹅 | 浸水'):
                pairs.append((ob,m))
    if not pairs:raise RuntimeError('No Wushan contact modifier in scene')
    made={};standard=None;count=0
    for ob,mod in pairs:
        orig=mod.node_group
        if orig in made:
            mod.node_group=made[orig]
            continue
        if orig.get(TAG):
            made[orig]=orig
            _update(orig);count+=2
            continue
        if standard is None:standard=profile()
        g=orig.copy()
        g.name='25 · '+orig.name
        g[TAG]=True
        # Allow reverting in the modifier dropdown without reloading the file.
        orig.use_fake_user=True
        anchors=[n for n in g.nodes if n.label=='距躯干的有向距离和纵横坐标']
        assert len(anchors)==2
        old=next(n for n in g.nodes if n.label=='水面高差')
        tail=old.inputs['Z'].links[0].from_socket
        timer=next(n for n in g.nodes if n.bl_idname=='GeometryNodeInputSceneTime').outputs['Seconds']
        # The previous long-trough shoulder overlapped this second wave. Leave
        # the signed breast intersection and the two near-foot trains intact.
        for n in g.nodes:
            if n.type=='MATH' and n.operation=='MULTIPLY':
                for v in n.inputs[:2]:
                    if not v.is_linked and abs(v.default_value-.00845)<1e-6:
                        v.default_value*=.82
        for j,(bird,a) in enumerate(zip(_birds(g),anchors)):
            x0,y0=old.location.x-820,old.location.y-860-785*j
            wave=g.nodes.new('GeometryNodeGroup');wave.node_tree=standard
            wave.name=wave.label='波迹 | '+bird.name;wave.location=x0+256,y0;wave.width=234
            src=[a.inputs[k].links[0].from_socket for k in ('Y','Z')]
            for i,v in enumerate(src+[timer]):g.links.new(v,wave.inputs[i])
            for i,title in enumerate(['游向 | ','泳速 | ']):
                v=g.nodes.new('ShaderNodeValue');v.name=v.label=title+bird.name
                v.location=x0,y0-175-i*156
                g.links.new(v.outputs[0],wave.inputs[3+i])
            wave.inputs[5].default_value=.363+j*2.61+(bird.location.x< -700)*1.206
            wave.inputs[6].default_value=bird.scale.x
            gain=g.nodes.new('ShaderNodeMath');gain.operation='MULTIPLY'
            gain.name=gain.label='涟漪增益 | '+bird.name
            gain.inputs[1].default_value=1.
            g.links.new(wave.outputs[0],gain.inputs[0]);gain.location=x0+518,y0-42
            mix=g.nodes.new('ShaderNodeMath');mix.operation='ADD';mix.location=x0+733,y0+68
            g.links.new(tail,mix.inputs[0]);g.links.new(gain.outputs[0],mix.inputs[1]);tail=mix.outputs[0]
            count+=1
        g.links.new(tail,old.inputs['Z'])
        _update(g)
        made[orig]=g;mod.node_group=g
    result={'objects':len(pairs),'groups':len(made),'birds':count}
    print('SWAN 25',result,flush=True)
    return result
