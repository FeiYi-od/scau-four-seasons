# SPDX-License-Identifier: GPL-3.0-only
"""Weathering study for the Wushan front gate. Local coordinates in metres.
See research/architecture/建筑校勘.md and zengsx's photographs from 2011.
Independent local materials leave the administrative hall unchanged.
"""
import bpy
from architecture import rgb,palette

def _shade(key,source):
    title='茶山 | '+key+' · 实景复校'
    if title in bpy.data.materials:return bpy.data.materials[title]
    m=source.copy();m.name=title;m.use_nodes=True
    t=m.node_tree;t.nodes.clear()
    def link(value,target):
        if hasattr(value,'node'):t.links.new(value,target)
        else:target.default_value=value
    def new(what,x,y,title=''):
        n=t.nodes.new('ShaderNode'+what);n.location=(x,y);n.label=title;return n
    def noise(pos,scale,detail,x,y,title):
        o=new('TexNoise',x,y,title)
        link(pos,o.inputs['Vector']);link(scale,o.inputs['Scale']);link(detail,o.inputs['Detail'])
        link(.63,o.inputs['Roughness']);return o.outputs[0]
    def op(mode,a,b,x,y,title=''):
        o=new('Math',x,y,title);o.operation=mode
        link(a,o.inputs[0]);link(b,o.inputs[1]);return o.outputs[0]
    def stretch(p,scale,x,y):
        o=new('VectorMath',x,y,'米制尺度');o.operation='MULTIPLY'
        link(p,o.inputs[0]);link(scale,o.inputs[1]);return o.outputs[0]
    def interp(val,src,dst,x,y,title=''):
        o=new('MapRange',x,y,title)
        for i,k in enumerate((val,*src,*dst)):link(k,o.inputs[i])
        o.clamp=True;return o.outputs[0]
    def paint(val,points,x,y,title=''):
        o=new('ValToRGB',x,y,title);link(val,o.inputs[0]);r=o.color_ramp
        first,last=r.elements
        for i,(w,c) in enumerate(points):
            e=first if not i else last if i==len(points)-1 else r.elements.new(w)
            e.position=w;e.color=rgb(c) if isinstance(c,str) else (*c,1)
        return o.outputs[0]
    def mix(b,mask,f,x,y,title='',mode='MULTIPLY'):
        o=new('MixRGB',x,y,title);o.blend_type=mode
        for i,val in enumerate((f,b,mask)):link(val,o.inputs[i])
        return o.outputs[0]
    def bump(val,strength,dist,x,y,direction=None):
        n=new('Bump',x,y,'表面起伏')
        link(val,n.inputs['Height']);link(strength,n.inputs['Strength']);link(dist,n.inputs['Distance'])
        if direction is not None:link(direction,n.inputs['Normal'])
        return n.outputs[0]
    out=new('OutputMaterial',1790,300)
    b=new('BsdfPrincipled',1410,300,key);link(b.outputs[0],out.inputs[0])
    p=new('TexCoord',-2150,575,'牌坊局部坐标').outputs['Object']
    color,rough,metal,kind=palette[key];c=rgb(color)
    normal=None
    if key=='金漆':
        # The stroke faces have shallow embossing and a finer skin of gold paint.
        # Cast returns on the edge receive a duller ochre coat.
        direction=stretch(p,(1.13,1,.79),-1810,550)
        roll=noise(direction,5.9,2,-1460,550,'底胎锤纹')
        grain=noise(p,98,2.1,-1460,30,'金漆细粒')
        normal=bump(roll,.50,.023,-1050,450)
        normal=bump(grain,.22,.00072,-700,450,normal)
        dye=paint(roll,[(.14,'C18126'),(.43,'E3AE40'),(.67,'FFCF60'),(.92,'FEE597')],-720,840,'黄铜金漆')
        g=new('NewGeometry',-1400,930);a=new('SeparateXYZ',-1160,940)
        link(g.outputs['True Normal'],a.inputs[0])
        face=op('ABSOLUTE',a.outputs[1],0,-938,1170)
        c=mix(rgb('9C691F'),dye,face,-305,894,'题字正面与折边','MIX')
        rough=interp(grain,(.25,.73),(.17,.346),-708,-120,'局部磨蚀')
        metal=.83
        link(.19,b.inputs['Coat Weight']);link(.193,b.inputs['Coat Roughness'])
    elif kind=='tile':
        q=stretch(p,(1.28,.85,1.2),-1790,600)
        patina=noise(q,4.7,4,-1440,650,'釉面色差')
        dust=noise(p,58,3,-1440,180,'风化细斑')
        s=new('SeparateXYZ',-1660,1020);link(p,s.inputs[0])
        edge=op('ABSOLUTE',s.outputs['Y'],0,-1310,1130)
        edge=interp(edge,(2.4,2.823),(.17,1),-1030,1150,'瓦当与滴水线')
        crust=paint(patina,[(.21,'64614F'),(.36,'AFA878'),(.47,'E7DFC2'),(.58,'FFFFFF'),(.85,(1.27,1.21,1.12))],-950,670,'附灰与细苔')
        c=mix(c,crust,.78,-590,680)
        flecks=paint(dust,[(.24,'6C7159'),(.49,'E4DAB9'),(.75,'FFFFFF')],-955,305)
        c=mix(c,flecks,edge,-245,625,'釉面边缘磨失')
        rough=interp(patina,(.25,.63),(.56,max(.175,rough-.045)),-425,143)
        normal=bump(patina,.27,.0033,-596,-251)
        normal=bump(dust,.32,.00081,-205,-320,normal)
        link(interp(patina,(.2,.61),(.04,.38),-180,-644),b.inputs['Coat Weight'])
        link(.245,b.inputs['Coat Roughness'])
    else:
        # Substrate, oxide fed from horizontal mortar courses, laterally
        # wandering capillary tracks and a separate splash-back zone.
        xyz=new('SeparateXYZ',-1810,1470);link(p,xyz.inputs[0]);z=xyz.outputs[2]
        plane=stretch(p,(1.19,1.12,.74),-1830,703)
        patch=noise(plane,1.28,5.8,-1540,679,'石材底色')
        drips=noise(stretch(p,(7.15,7.15,1.05),-1830,209),1.54,4.8,-1540,169,'竖向细流')
        speck=noise(p,135,2.8,-1540,-456,'石英与黑云母晶粒')
        soil=interp(z,(.06,.93),(.87,.02),-1312,1640,'台基溅泥')
        # Photographs show uneven iron oxide halos near the shoulders and below the plaque.
        band=paint(op('MULTIPLY',z,.0625,-1520,1260),[(0,'454545'),(.255,'595959'),(.439,'898989'),(.526,'FBFBFB'),(.552,'EDEDED'),(.571,'868686'),(.609,'404040'),(.67,'B5B5B5'),(.76,'A2A2A2'),(.881,'E2E2E2'),(1,'8A8A8A')],-1190,1300,'梁底渗色与莲座水迹')
        salt=op('ADD',band,soil,-771,1380)
        coat=paint(patch,[(.18,'A99B85'),(.37,'DAD3BC'),(.51,'F6F3E7'),(.73,(1.09,1.075,1.04)),(.91,(1.23,1.19,1.13))],-1032,778,'石体矿脉')
        c=mix(c,coat,.61,-638,750)
        # The narrow drip tracks intensify on worn areas, leaving large dry regions.
        blend=op('ADD',op('MULTIPLY',patch,.52,-1130,340),op('MULTIPLY',drips,.48,-1130,62),-861,280)
        oxide=paint(blend,[(.21,'764926'),(.356,'946031'),(.434,'C89D5C'),(.492,'EBD5AC'),(.559,'FFFFFF')],-581,330,'铁锈迁移')
        amount=op('MULTIPLY',salt,.96,-248,1046)
        c=mix(c,oxide,amount,7,721,'积年渗水')
        # Top of the intaglio is sheltered, the bottom row accumulates splashing.
        clay=paint(drips,[(.18,'7C653B'),(.46,'B39975'),(.79,'E7E0BA')],-483,17,'石脚积灰')
        c=mix(c,clay,soil,358,670)
        grit=paint(speck,[(.257,'524B42'),(.378,'907F69'),(.48,'EAE7D6'),(.59,(1.05,1.06,1.04)),(.851,(1.38,1.36,1.34))],-937,-574,'细粒石面')
        c=mix(c,grit,.5 if kind=='stone' else .21,750,621)
        rough=interp(blend,(.28,.62),(.81,rough-.12),174,252,'表面侵蚀')
        normal=bump(drips,.25,.0032,-315,-472)
        normal=bump(speck,.48,.0021 if kind=='stone' else .0013,231,-458,normal)
    for name,v in [('Base Color',c),('Roughness',rough),('Normal',normal),('Metallic',metal)]:link(v,b.inputs[name])
    return m

def _fit(ob):
    from math import sin
    from random import Random
    if ob.get('瓦口与题字复校'):return
    me=ob.data
    if ob.name.endswith('金漆题字'):
        # Existing backing plane at -2.173 m. Seat the back face 0.8 mm into it.
        # Low relief varies by a few mm while the silhouette remains unchanged.
        for v in me.vertices:
            x,y,z=v.co;d=max(0,min(1,(-y-2.1917)/.0266))
            v.co.y=y+.0195+d*(.0037*sin(3*x+2.1*z)+.00155*sin(11*z+9.3*x))
    elif ob.name.endswith(('筒瓦与瓦当','方椽')):
        # Handle connected caps and rafter inserts as pieces. The main roof remains untouched.
        groups=[[] for v in me.vertices]
        for e in me.edges:
            a,b=e.vertices;groups[a].append(b);groups[b].append(a)
        visited=set();vv=me.vertices
        for idx in range(len(vv)):
            if idx in visited:continue
            island=[];pending=[idx];visited.add(idx)
            while pending:
                i=pending.pop();island.append(i)
                for j in groups[i]:
                    if j not in visited:pending.append(j);visited.add(j)
            if len(island) not in (8,20,24):continue
            x,y,z=(sum(vv[i].co[k] for i in island)/len(island) for k in range(3))
            if abs(y)<2.23 or abs(y)>2.88:continue
            rng=Random(round(x*110)+716*round(z)+int(y>0))
            w=rng.uniform;dx=w(-.006,.006);dy=w(-.007,.007);dz=w(-.009,.006)
            sx,sz=w(.96,1.035),w(.949,1.034);lean=w(-.037,.037)
            for i in island:
                c=vv[i].co;a=c.x-x;b=c.z-z
                c.x=x+a*sx-b*lean+dx;c.y+=dy;c.z=z+b*sz+a*lean+dz
    else:return
    me.update()
    ob['瓦口与题字复校']=True

def finesse(common):
    """Call after places.landmarks, before saving. Changes only the gate."""
    affected={}
    for ob in common.all_objects:
        if not ob.name.startswith('牌坊门｜') or ob.type!='MESH':continue
        _fit(ob)
        for j,src in enumerate(ob.data.materials):
            if src is None or not src.name.startswith('五山 | '):continue
            key=src.name[5:]
            if key not in palette or (key not in ('金漆','乳白石漆') and palette[key][3] not in ('stone','tile')):continue
            if key not in affected:affected[key]=_shade(key,src)
            ob.data.materials[j]=affected[key]
        if ob.name=='牌坊门｜方椽' and not ob.modifiers.get('方椽 · 钝边'):
            # Only the low-poly square rafters, not the tile or carving meshes.
            md=ob.modifiers.new('方椽 · 钝边','BEVEL')
            md.width=.004;md.segments=2;md.limit_method='ANGLE';md.angle_limit=.85;md.harden_normals=True
    return affected
