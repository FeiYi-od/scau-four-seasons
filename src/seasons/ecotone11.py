# SPDX-License-Identifier: GPL-3.0-only
"""Local stonework and soil support at the four test views of each lake.
Uses the existing two bathymetries, road mesh and winter_24/25 appearance study.
Stone type, laying pattern, damp bands, bank section and flora remain estimates.
Invoke once, following lakebed.apply(common) in the offline builder.
"""
from studio import *
from mathutils.bvhtree import BVHTree
from bisect import bisect_right

def _tree(objects):
    points=[]; faces=[]
    for o in objects:
        if o is None:continue
        i=len(points)
        points.extend(v.co[:] for v in o.data.vertices)
        faces.extend(tuple(i+k for k in p.vertices) for p in o.data.polygons)
    return BVHTree.FromPolygons(points,faces) if faces else None

def _height(tree,x,y):
    if tree is None:return -9
    hit=tree.ray_cast(V((x,y,2)),V((0,0,-1)),6)[0]
    return hit.z if hit is not None else -9

class Shore:
    def __init__(self,pts,kind):
        self.kind=kind
        self.p=[V((*p,0)) for p in pts]
        self.s=[0.]
        for a,c in zip(self.p,self.p[1:]):self.s.append(self.s[-1]+(a-c).length)
        self.L=self.s[-1]
        self.normal=[(self.p[min(j+1,len(self.p)-1)]-self.p[max(j-1,0)]).normalized().cross(V((0,0,1))) for j in range(len(self.p))]
    def pos(self,s,offset=0,h=0):
        j=min(len(self.s)-2,max(0,bisect_right(self.s,s)-1))
        f=(s-self.s[j])/(self.s[j+1]-self.s[j])
        p=self.p[j].lerp(self.p[j+1],f)
        p+=self.normal[j].lerp(self.normal[j+1],f).normalized()*offset
        p.z=h
        return p
    def top(self,s):
        # Keep the lowered stone apron directly in front of the pavilion.
        if self.kind=='hongze':
            f=min(1,abs(self.pos(s).y+209.38)/10.8)
            return -.104+.166*f*f*(3-2*f)+.008*sin(s*2.5)+.005*cos(s*4.8)
        # Retain the inclined near bank below the paving. The far bank is steeper.
        return (-.181 if self.kind=='south' else -.067)+.036*cos(s*1.66)+.026*sin(s*4.2)

def _matrix(side,rng):
    """Stochastic clipped courses. Metric is longer horizontally to favour squat stones."""
    u=rng.uniform
    w=side.L/1.49
    # Nonuniform spacing produces broad stones next to small wedge stones.
    seeds=[];x=.04
    while x<w:
        n=rng.choice((2,2,3,3,3,4,4,5,6))
        for j in range(n):
            seeds.append((max(.009,min(w-.009,x+u(-.084,.089))),(j+u(.14,.87))/n*.76))
        x+=u(.121,.309)
    # Break some large stones with smaller wedged infill to either side.
    for j in range(int(w*1.85)):
        a=u(.08,w-.08);c=u(.04,.72)
        if all((a-x)**2+(c-y)**2>.0056 for x,y in seeds):
            seeds.append((a,c))
    seeds.sort()
    xs=[p[0] for p in seeds]
    for x,y in seeds:
        poly=[(0.,0.),(w,0.),(w,.76),(0.,.76)]
        for a,c in seeds[bisect_right(xs,x-.76):bisect_right(xs,x+.76)]:
            dx=a-x;dy=c-y
            if dx==0 and dy==0:continue
            h=(dx*(x+a)+dy*(y+c))*.5
            px,py=poly[-1];lhs=px*dx+py*dy-h
            out=[]
            for qx,qy in poly:
                rhs=qx*dx+qy*dy-h
                if (lhs>0)!=(rhs>0):
                    f=lhs/(lhs-rhs)
                    out.append((px+f*(qx-px),py+f*(qy-py)))
                if rhs<=0:out.append((qx,qy))
                lhs=rhs;px,py=qx,qy
            poly=out
        yield [(a*1.49,c/.76) for a,c in poly]

def _damp(m,bark=False):
    """Blotchy splash line tied to elevation in metres, including inclined trunks."""
    if not m.use_nodes:return
    nt=m.node_tree;p=nt.nodes.get('Principled BSDF')
    if p is None or not p.inputs['Base Color'].links or m.get('水位线'):return
    m['水位线']=-.55
    old=p.inputs['Base Color'].links[0].from_socket
    geo=nod(nt,'NewGeometry',-1670,-1480)
    pos=nod(nt,'SeparateXYZ',-1440,-1390);wire(nt,geo,'Position',pos,0)
    # Blend weathering at two spatial scales, independent of object origins.
    n=noise(nt,geo,'Position',2.2,-1450,-1650,detail=4,rough=.63)
    f=noise(nt,geo,'Position',26.,-1450,-2050,detail=3,rough=.67)
    offset=nod(nt,'Math',-1170,-1500);offset.operation='MULTIPLY_ADD'
    wire(nt,n,'Fac',offset,0);offset.inputs[1].default_value=.32;wire(nt,pos,'Z',offset,2)
    level=nod(nt,'Math',-940,-1470);level.operation='MULTIPLY_ADD'
    wire(nt,f,'Fac',level,0);level.inputs[1].default_value=.128;wire(nt,offset,0,level,2)
    normal=nod(nt,'Math',-730,-1430);normal.operation='ADD'
    wire(nt,level,0,normal,0);normal.inputs[1].default_value=.50
    palette=[(.05,(.17,.24,.19)),(.223,(.24,.33,.22)),(.3,(.68,.75,.63)),(.39,(1.,1.,1.))] if bark else [(.03,(.148,.226,.145)),(.18,(.215,.345,.183)),(.247,(.359,.484,.27)),(.265,(.72,.796,.52)),(.336,(.68,.63,.47)),(.478,(1.,1.,1.))]
    col=colorramp(nt,palette,-495,-1350);wire(nt,normal,0,col,0)
    mod=nod(nt,'MixRGB',-180,-1190);mod.blend_type='MULTIPLY';mod.inputs[0].default_value=1
    nt.links.new(old,mod.inputs[1]);wire(nt,col,0,mod,2);wire(nt,mod,0,p,'Base Color')
    # Wet areas are smoother. Keep the dry roughness map higher up on the rock.
    surf=nod(nt,'MapRange',-470,-1660);wire(nt,normal,0,surf,0)
    for j,v in enumerate((.142,.31,.71 if bark else .465,1.),1):surf.inputs[j].default_value=v
    rr=nod(nt,'Math',-205,-1620);rr.operation='MULTIPLY'
    a=p.inputs['Roughness']
    if a.links:nt.links.new(a.links[0].from_socket,rr.inputs[0])
    else:rr.inputs[0].default_value=a.default_value
    wire(nt,surf,0,rr,1);wire(nt,rr,0,p,'Roughness')

def _gneiss(i,color):
    """Stone beds and granular breakup in absolute metres, independent of UVs."""
    m=basic('湖石 · 水蚀 '+str(i),color,.767)
    t=m.node_tree;shader=t.nodes['Principled BSDF']
    pos=nod(t,'NewGeometry',-1830,440)
    x=nod(t,'VectorMath',-1620,450);x.operation='MULTIPLY'
    x.inputs[1].default_value=(.92,.92,1.6)
    wire(t,pos,'Position',x,0)
    ripple=noise(t,x,0,11.6,-1360,810,detail=4,rough=.7)
    ripple.inputs['Distortion'].default_value=.53
    breakup=noise(t,x,0,82.,-1360,500,detail=3,rough=.64)
    grain=noise(t,pos,'Position',354.,-1360,80,detail=2,rough=.55)
    r=colorramp(t,[(.24,(.38,.41,.45)),(.46,(.77,.77,.72)),(.55,(1.,.98,.94)),(.68,(1.48,1.46,1.38))],-1110,950)
    wire(t,ripple,0,r,0)
    f=colorramp(t,[(.25,(.18,.18,.15)),(.432,(.64,.61,.64)),(.549,(.96,1.,1.05)),(.708,(1.72,1.7,1.65))],-1110,590)
    wire(t,breakup,0,f,0)
    col=mix(t,color,0,r,0,x=-790,y=850)
    col=mix(t,col,0,f,0,x=-510,y=790)
    gran=colorramp(t,[(.29,(.12,.1,.08)),(.37,(.62,.64,.52)),(.595,(1.,1.,1.)),(.678,(2.52,2.44,2.37))],-1050,290)
    wire(t,grain,0,gran,0)
    col=mix(t,col,0,gran,0,x=-310,y=700)
    wire(t,col,0,shader,'Base Color')
    old=None
    for j,(tex,dist,strength) in enumerate(((ripple,.027,.68),(breakup,.0067,.58),(grain,.0015,.47))):
        out=nod(t,'Bump',-860+j*235,-90-j*211)
        out.inputs['Distance'].default_value=dist;out.inputs['Strength'].default_value=strength
        wire(t,tex,0,out,'Height')
        if old:wire(t,old,0,out,'Normal')
        old=out
    wire(t,old,0,shader,'Normal')
    _damp(m)
    return m

def _wall(side,group,stones,rng,replace=None):
    u=rng.uniform;skin=Batch();fill=Batch()
    # Geometric core overlaps both the bankside substrate and the stone tails.
    # Mud reaches the wall on its land side and stays below the original roads.
    steps=round(side.L/.17); rows=[];soil=[]
    for j in range(steps+1):
        s=j*side.L/steps;h=side.top(s)
        rows.append([side.pos(s,d,z) for d,z in [(-.31,-.91),(.06,-.91),(.06,h-.019),(-.31,h-.019)]])
        soil.append([side.pos(s,d,z) for d,z in [(-.029,h-.023),(-.31,h-.018),(-.61,h-.016+.016*cos(3*s)),(-1.1,h*.73-.026),(-1.81,-.025),(-1.87,-.64),(-.029,-.64)]])
    for shape,seq,idx in [(skin,rows,len(stones)-1),(fill,soil,0)]:
        # Both sections run across the bank, then advance along the tangent.
        rev=[row[::-1] for row in seq]
        shape.grid(rev,idx,True)
        shape.face(rev[0][::-1],idx)
        shape.face(rev[-1],idx)
    n=0
    for poly in _matrix(side,rng):
        # Clip corners locally, then recess the arris before building the shoulder.
        n+=1
        a=sum(v[0] for v in poly)/len(poly);c=sum(v[1] for v in poly)/len(poly)
        rim=[]
        for j,(x,z) in enumerate(poly):
            nxt=poly[(j+1)%len(poly)]
            for neighbor in (poly[j-1],nxt):
                f=u(.021,.171)
                rim.append((x+f*(neighbor[0]-x),z+f*(neighbor[1]-z)))
            if hypot(nxt[0]-x,(nxt[1]-z)*.76)>.097:
                # Shared mid-edge displacements keep neighbouring blocks interlocked.
                px=(x+nxt[0])*.5;pz=(z+nxt[1])*.5
                rim.append((px+.013*sin(57*px+35*pz),pz+.018*cos(67*px-39*pz)))
        front=u(.078,.113);tilt=u(-.10,.104);up=u(-.06,.065)
        idx=rng.choice((0,0,0,1,1,2,2,3,4,4,5))
        rings=[[],[],[],[]]
        for x,z in rim:
            dx=x-a;dz=z-c;u0=front+dx*tilt+dz*up+u(-.009,.009)
            for ring,k,d in [(0,.949,-.148),(1,.991,u0-.024),(2,u(.949,.986),u0-.011),(3,u(.777,.935),u0+.003)]:
                s=a+dx*k;h=c+dz*k
                # Shared weathered joint: low-amplitude warp, locally monotone.
                s+=.027*sin(11.2*a+dx*11.2+7*h)+.006*sin(31*s-4*h)
                h+=h*(1-h)*(.094*sin(14.1*s+10*h)+.042*sin(41*s-17*h))
                p=side.pos(s,d,-.772+h*(side.top(s)+.772))
                rings[ring].append(p)
        skin.grid(rings,idx,True)
        skin.face(rings[0][::-1],idx)
        # Broken surface centre, no sharp extrusion cap.
        a+=.027*sin(11.2*a+7*c)+.006*sin(31*a-4*c)
        c+=c*(1-c)*(.094*sin(14.1*a+10*c)+.042*sin(41*a-17*c))
        mid=side.pos(a,front+u(.002,.018),-.772+c*(side.top(a)+.772))
        for i,p in enumerate(rings[-1]):skin.face([rings[-1][i-1],p,mid],idx)
    title={'hongze':'惠泽亭西岸','north':'宁荫湖北侧','south':'宁荫湖南侧'}[side.kind]
    data=skin.finish(title+' · 咬合毛石',stones)
    if replace is not None:
        obj=replace;obj.data=data
    else:obj=add(title+' · 近水毛石',data,group)
    obj['估计']='岸高与石材形态是试景假设，平面沿现有岸线。无实测砌石图。'
    obj['石块数']=n
    add(title+' · 坡脚回填',fill.finish('坡脚回填',[D.materials['驳岸 · 腐殖土']],True),group)
    return n

def _bind_reeds(bank,bed,rng):
    g=D.collections.get('11　水生草本')
    if not g:return 0
    # Scatter short groups along the shallow south margin, with clear breaks.
    root_count=0;u=rng.uniform
    reeds=[o for o in g.objects if o.name.startswith('浅水 · 挺水草')]
    patches=[(.11,.72),(.22,.44),(.34,.95),(.39,.58),(.695,.66),(.815,.73),(.91,.36)]
    for j,o in enumerate(sorted(reeds,key=lambda o:o.name)):
        f,w=patches[j%len(patches)]
        s=f*bank.L+u(-.98,1.02)
        d=u(.43,.88)+w*.36
        # Stay outside the approach of C22/C23.
        center=bank.pos(s,d,-.55)
        if -466.75<center.x<-457 and center.y>215.78:
            center=bank.pos(bank.L*.74+u(-1,1),d,-.55)
        o.location=center
        o.rotation_euler.z=u(0,tau)
        scale=u(.59,1.06)
        o.scale=(scale*u(.82,1.15),scale,scale*u(.84,1.16))
        me=o.data
        # Each blade has its own root. Extend every existing wind pose into
        # the measured mesh, keeping the original flutter on the distal blade.
        basis=np.empty((len(me.vertices),3),dtype='f')
        me.vertices.foreach_get('co',basis.ravel())
        idx=np.where(basis[:,2]<-.1099)[0]
        rot=o.rotation_euler.to_matrix();delta=np.zeros(len(basis),dtype='f')
        for i in idx:
            p=center+rot@(V(basis[i])*o.scale)
            h=_height(bed,p.x,p.y)
            if h< -4:continue
            delta[i]=min(0.,(h-.027-p.z)/o.scale.z)
            root_count+=1
        for seq in [me.vertices]+([k.data for k in me.shape_keys.key_blocks] if me.shape_keys else []):
            arr=np.empty_like(basis);seq.foreach_get('co',arr.ravel());arr[:,2]+=delta;seq.foreach_set('co',arr.ravel())
        me.update()
    return root_count

def _fringe(bank,group,ground,roads,rng):
    # Low, intermittent growth anchored to the actual fill. No billboards.
    u=rng.uniform; shape=Batch()
    for j in range(round(bank.L*2.6)):
        s=u(0.,bank.L);h=bank.pos(s)
        if bank.kind=='hongze' and abs(h.y+209.38)<4.7:continue
        if .48*sin(.61*s)+.23*cos(1.66*s)+.25*cos(4.2*s)+u(-.2,.31)<.23:continue
        for k in range(rng.randrange(6,19)):
            a=min(bank.L,max(0.,s+u(-.66,.66)));d=-u(.042,.425)
            q=bank.pos(a,d);q.z=_height(ground,q.x,q.y)-.018
            if q.z<-.33 or _height(roads,q.x,q.y)>=q.z+.014:continue
            tilt=bank.pos(a,.25)-bank.pos(a,0.)
            height=u(.055,.212);angle=u(0,tau)
            for l in range(rng.randrange(4,11)):
                t=angle+l*2.41+u(-.66,.66);stem=V((cos(t),sin(t),0))
                wid=V((-stem.y,stem.x,.26))*u(.0029,.0085)
                h=height*u(.66,1.44)
                reach=stem*u(.22,.95)+tilt*u(.23,.78)
                tip=q+h*reach+V((0,0,h*u(.05,1.02)))
                mid=q+reach*h*.35+V((0,0,h*.74))
                i=rng.randrange(5)
                shape.face([q-wid,q+wid,mid+.71*wid,mid-.71*wid],i)
                shape.face([mid-.71*wid,mid+.71*wid,tip],i)
    if shape.v:
        m=[D.materials.get('湖畔草甸 '+str(i)) for i in range(5)]
        if all(m):
            o=add('岸缘 · '+bank.kind,shape.finish('坡脚 · 蔓草',m,True),group)
            o.display_type='BOUNDS'

def _match_soil(group,banks,rng):
    ground=_tree([D.objects.get('grass'),D.objects.get('mud')]+[o for o in group.objects if '坡脚回填' in o.name])
    roads=_tree([D.objects.get(n) for n in ['asphalt','paving','bridge','离地窄道 · 缝与支托']])
    count=0;hide=0
    for name in ['09　水岸石与林下层','湿土 · 岸间层']:
        collection=D.collections.get(name)
        if not collection:continue
        for o in collection.objects:
            x,y,z=o.location
            winter=(-829<x<-809 and -230<y<-173)
            summer=(-483<x<-446 and (206<y<217 or 228<y<245))
            if not (winter or summer):continue
            if o.name.startswith('驳岸石'):
                # Keep some old loose toe stones on the nearer, weathered bank.
                if summer and ((-480<x<-446.8 and 207.2<y<216.4) or (-478.83<x<-446.58 and 229<y<242.05)):
                    if rng.random()<(.58 if y<220 else .91):
                        o.hide_render=True;o.hide_viewport=True
                        hide+=1
                    else:
                        o.scale*=rng.uniform(.54,.87)
                        o.location.z=min(o.location.z,-.625)
                continue
            if not o.name.startswith(('岸畔 · fern','岸畔 · shrub','沿岸覆草','林下 · ')):continue
            h=_height(ground,x,y)
            if h<-.54:continue
            hard=_height(roads,x,y)
            if hard>=h-.008 or (winter and -214.0<y<-204.87 and -824.42<x<-817.21):
                o.hide_render=True;o.hide_viewport=True;hide+=1
                continue
            o.location.z=h-(.019 if o.name.startswith('沿岸覆草') else .055)
            count+=1
    for bank in banks:_fringe(bank,group,ground,roads,rng)
    return count,hide

def apply(common,seasons):
    rng=random.Random(380425)
    data=json.loads((root/'stage/shore.json').read_text())
    old=D.objects['临水 · 灰石驳岸']
    group=section('两湖 · 砂浆与坡脚',common)
    # Cut at existing plan stations to keep paved spans and piers clear.
    west=Shore(data['hongze'][397:-1]+data['hongze'][:12],'hongze')
    north=Shore(data['ningyin'][261:285],'north')
    south=Shore(data['ningyin'][584:610],'south')
    stones=[_gneiss(i,k) for i,k in enumerate(('8c8b87','9a9390','777d81','697079','aaa49b','8c796b','64635c'))]
    for key,bark in [('驳岸 · 腐殖土',False),('树皮 · 杉木纵裂',True),('rock_moss_set_01',False)]:
        if D.materials.get(key):_damp(D.materials[key],bark)
    # Weathered timber varies mildly across the walk. Keep the original boards.
    walkway=D.objects.get('离地窄道 · 缝与支托')
    if walkway:
        for mat,colour in zip(walkway.data.materials,('837d6f','716959','928a78')):
            t=mat.node_tree; p=t.nodes['Principled BSDF']
            g=nod(t,'NewGeometry',-1250,210)
            a=noise(t,g,'Position',4.2,-980,470,detail=4)
            c=colorramp(t,[(.29,(.49,.48,.38)),(.675,(1.02,1.02,.96))],-680,450);wire(t,a,0,c,0)
            col=mix(t,colour,0,c,0);wire(t,col,0,p,'Base Color')
    report={}
    for side in (west,north,south):report[side.kind]=_wall(side,group,stones,rng,old if side is west else None)
    bed=_tree([D.objects['bed'],D.objects['mud']])
    report['reed_root_vertices']=_bind_reeds(south,bed,rng)
    report['grounded_and_hidden']=_match_soil(group,(west,north,south),rng)
    print('ECOTONE',report,flush=True)
    return report
