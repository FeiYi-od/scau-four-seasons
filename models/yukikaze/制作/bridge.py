# SPDX-License-Identifier: GPL-3.0-only
"""Yukikaze, spring 1945. Bridge and mast, interpretive model in metres.
Profile and visible fittings informed by Tamiya's Yukikaze photographs
https://www.tamiya.com/japan/products/78020/index.html
https://www.tamiya.com/japan/products/25218/index.html
Deckhouse interiors and inaccessible detail are illustrative.
"""
from math import sin, cos, pi, sqrt, ceil, atan2
import bpy
from mathutils import Vector

FINISHES = {
 'leather': ('443A31',.03,.69),
 'gray': ('5D676C',.28,.49), 'steel': ('434C50',.38,.56),
 'light': ('758085',.33,.42), 'edge': ('889092',.46,.36),
 'coal': ('292E30',.34,.54), 'black': ('131A1B',.12,.63),
 'lens': ('173237',.46,.18), 'nickel': ('AEB3AA',.68,.26),
 'brass': ('AE8652',.7,.33), 'railwood': ('C49D67',.04,.49),
 'linoleum': ('82543D',.02,.62), 'seam': ('A97850',.4,.44),
 'rubber': ('32312E',.03,.79), 'canvas': ('717573',.04,.85),
 'glass': ('6C9297',.22,.135), 'cable': ('262826',.17,.66),
 'ivory': ('D7CFB5',.04,.63), 'paper': ('D6BF91',.02,.76),
 'maroon': ('963E2C',.12,.54), 'green': ('308C6D',.1,.38),
 'red': ('C03527',.17,.39), 'opal': ('F0E6D3',.12,.24),
 'paint': ('515B60',.26,.53), 'chart': ('6E928C',.04,.69),
}
AX=Vector((1,0,0))
AY=Vector((0,1,0))
AZ=Vector((0,0,1))

def color(hexcode):
    def ch(n):
        v=int(hexcode[n:n+2],16)/255
        return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
    return (ch(0),ch(2),ch(4),1.)

def paint(name):
    code,metal,rough=FINISHES[name]
    mat=bpy.data.materials.new('Yuki_Br_'+name)
    mat.use_nodes=True
    c=color(code)
    p=mat.node_tree.nodes.get('Principled BSDF').inputs
    p['Base Color'].default_value=c
    p['Metallic'].default_value=mat.metallic=metal
    p['Roughness'].default_value=mat.roughness=rough
    mat.diffuse_color=c
    if name=='glass':
        p['Alpha'].default_value=.19
        mat.diffuse_color=(*c[:3],.19)
        if hasattr(mat,'surface_render_method'):
            mat.surface_render_method='BLENDED'
    if name in ('green','red','opal'):
        p['Emission Color'].default_value=c
        p['Emission Strength'].default_value=.38 if name=='opal' else .24
    return mat

class Mesh:
    def __init__(self,materials):
        self.materials=materials
        self.verts=[]
        self.faces=[]
        self.indices=[]
        self.smooth=[]
        self.local={}
        self.labels={}

    def add(self,pts,faces,m,ns=0):
        off=len(self.verts)
        self.verts.extend(tuple(v) for v in pts)
        self.faces.extend(tuple(off+i for i in f) for f in faces)
        self.indices.extend([self.local.setdefault(m,len(self.local))]*len(faces))
        self.smooth.extend([True]*ns+[False]*(len(faces)-ns))

    def finish(self,label):
        name='Shell_Bridge_'+label
        data=bpy.data.meshes.new(name)
        data.from_pydata(self.verts,[],self.faces)
        for m in self.local:
            data.materials.append(self.materials[m])
        data.polygons.foreach_set('material_index',self.indices)
        data.polygons.foreach_set('use_smooth',self.smooth)
        data.update()
        data.validate(clean_customdata=True)
        if self.labels or any(mat in self.local for mat in ('railwood','brass','leather')):
            object_uv(data,self.labels)
        ob=bpy.data.objects.new(name,data)
        bpy.context.collection.objects.link(ob)
        ob['Description']='Yukikaze 1945 · 舰桥示意复原'
        return ob

    def loft(self,lo,hi,m,smooth=False):
        n=len(lo)
        faces=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
        faces.extend([tuple(range(n-1,-1,-1)),tuple(range(n,n*2))])
        self.add([*lo,*hi],faces,m,n if smooth else 0)

    def prism(self,xy,base,top,m='gray'):
        self.loft([(x,y,base) for x,y in xy],[(x,y,top) for x,y in xy],m)

    def box(self,p,d,m='gray',a=0,bevel=0):
        x,y,z=p
        w,l,h=d
        u,v=w/2,l/2
        b=min(bevel,.99*u,.99*v)
        pts=[(-u,-v),(u,-v),(u,v),(-u,v)] if not b else [
            (-u+b,-v),(u-b,-v),(u,-v+b),(u,v-b),(u-b,v),(-u+b,v),(-u,v-b),(-u,-v+b)]
        self.prism([(x+xx*cos(a)-yy*sin(a),y+yy*cos(a)+xx*sin(a)) for xx,yy in pts],z-h/2,z+h/2,m)

    def rod(self,a,b,r,m='gray',n=10,r2=None):
        a,b=Vector(a),Vector(b)
        norm=(b-a).normalized()
        u=norm.cross(AZ if abs(norm.z)<.91 else AX).normalized()
        v=norm.cross(u)
        ring=[u*cos(i*2*pi/n)+v*sin(i*2*pi/n) for i in range(n)]
        self.loft([a+d*r for d in ring],[b+d*(r if r2 is None else r2) for d in ring],m,n>6)

    def z(self,x,y,z1,z2,r,m='gray',n=16,r2=None):
        self.rod((x,y,z1),(x,y,z2),r,m,n,r2)

    def run(self,pts,r,m='gray',n=8):
        for a,b in zip(pts,pts[1:]):
            self.rod(a,b,r,m,n)

    def ring(self,center,normal,r,t,m='light',n=24,k=6,arc=2*pi,start=0):
        normal=Vector(normal).normalized()
        u=normal.cross(AZ if abs(normal.z)<.91 else AX).normalized()
        v=normal.cross(u)
        full=arc==2*pi
        pts=[]
        for i in range(n if full else n+1):
            a=start+arc*i/n
            d=u*cos(a)+v*sin(a)
            for j in range(k):
                b=2*pi*j/k
                pts.append(Vector(center)+d*(r+t*cos(b))+normal*(t*sin(b)))
        faces=[(i*k+j,((i+1)*k+j)%len(pts),((i+1)*k+(j+1)%k)%len(pts),i*k+(j+1)%k) for i in range(n) for j in range(k)]
        if not full:
            faces+= [tuple(range(k-1,-1,-1)),tuple(range(k*n,k*(n+1)))]
        self.add(pts,faces,m,n*k)

    def linewall(self,a,b,z1,z2,w,m='gray'):
        x,y=a
        dx,dy=b[0]-x,b[1]-y
        self.box((x+dx/2,y+dy/2,(z1+z2)/2),(sqrt(dx*dx+dy*dy)+.005,w,z2-z1),m,atan2(dy,dx))

    def porthole(self,pos,norm,r=.158):
        p=Vector(pos)
        d=Vector(norm).normalized()
        self.rod(p-d*.026,p+d*.024,r*1.27,'paint',24)
        self.rod(p+d*.018,p+d*.032,r*.92,'lens',24)
        self.ring(p+d*.033,d,r,.022,'edge',20,5)
        self.ring(p+d*.051,d,r*1.34,.029,'light',13,6,pi*.86,1.07*pi)
        for i in range(6):
            a=i*pi/3
            q=p+(d.cross(AZ)*cos(a)-AZ*sin(a))*(r*1.15)
            self.rod(q+d*.017,q+d*.039,.012,'edge',5)

    def ladder(self,x,y,z1,z2,dx=0,w=.53):
        a=Vector((x,y,z1))
        b=Vector((x+dx,y,z2))
        n=max(3,round((b-a).length/.287))
        for t in (-1,1):
            q=AY*w*.5*t
            self.rod(a+q,b+q,.026,'light',8)
            if abs(dx)>.5:
                self.rod(a+q+AZ*.86,b+q+AZ*.86,.024,'light',8)
                for j in (0,.5,1):
                    p=a.lerp(b,j)+q
                    self.rod(p,p+AZ*.86,.023,'gray',7)
        for j in range(1,n+1):
            q=a.lerp(b,j/n)
            if abs(dx)>.5:
                self.box(q,(.196,w,.047),'light')
            else:
                self.rod(q-AY*w*.5,q+AY*w*.5,.019,'edge',7)

    def rail(self,path,z,h=.87,wood=False):
        for a,b in zip(path,path[1:]):
            a,b=Vector((*a,z)),Vector((*b,z))
            n=ceil((b-a).length/1.22)
            for i in range(n):
                p=a.lerp(b,i/n)
                self.rod(p,p+AZ*h,.022,'light',8)
                self.rod(p,p+AZ*.075,.046,'steel',8)
            for u in (h*.39,h*.7,h):
                self.rod(a+AZ*u,b+AZ*u,.021 if u==h else .011,'railwood' if wood and u==h else 'gray',7)
        self.rod(b,b+AZ*h,.022,'light',8)

def nose(cx,rx,ry,n=24):
    return [(cx-rx*cos(a),-ry*sin(a)) for a in ((i/n-.5)*pi for i in range(n+1))]

def outline(cx,rx,ry,rear):
    return nose(cx,rx,ry,64)+[(rear-.31,-ry),(rear,-ry+.31),(rear,ry-.31),(rear-.31,ry)]

def interactive(g,name,base):
    """Move absolute construction coordinates into the true local pivot."""
    pivot=Vector(base)
    g.verts=[tuple(Vector(v)-pivot) for v in g.verts]
    ob=g.finish(name)
    ob.name=ob.data.name=name
    ob.location=pivot
    return ob

def door(materials,s,bridge):
    """Double-faced steel leaf with a round glazed light and a working hinge."""
    side='P' if s>0 else 'S'
    if bridge:
        hinge=(-20.857,-s*2.382,10.17)
        ht,w=1.701,.972
        along=AY*s
    else:
        hinge=(-18.574,-s*2.69,5.25)
        ht,w=1.847,.958
        along=-AX
    g=Mesh(materials)
    # Local X points from hinge to latch. The face is built around a real cutout.
    cx,cz=w/2,ht-.411
    rad=.147 if bridge else .137
    def sheet(t,a,b,y1,y2,r,m):
        def limb(theta):
            dx,dz=cos(theta),sin(theta)
            radius=min((w-cx-t if dx>0 else cx-t)/max(1e-8,abs(dx)),
                       (ht-cz-b if dz>0 else cz-a)/max(1e-8,abs(dz)))
            return (cx+radius*dx,cz+radius*dz)
        angles=sorted([pi*j/24 for j in range(48)]+[atan2(v-cz,u-cx)%(2*pi) for v in (a,ht-b) for u in (t,w-t)])
        pts=[]
        for phi in angles:
            x,z=limb(phi)
            xx,zz=cx+r*cos(phi),cz+r*sin(phi)
            pts.extend([(xx,y1,zz),(x,y1,z),(x,y2,z),(xx,y2,zz)])
        faces=[]
        for i in range(len(angles)):
            for j in range(4):
                a0=4*i+j
                b0=4*i+(j+1)%4
                faces.append((b0,(b0+4)%len(pts),(a0+4)%len(pts),a0))
        g.add(pts,faces,m)
    sheet(.014,.005,.006,-.024,.024,rad,'steel')
    sheet(.042,.034,.034,-.031,.031,rad+.003,'light')
    sheet(.063,.061,.061,-.036,.036,rad+.009,'gray')
    g.rod((cx,-.004,cz),(cx,.004,cz),rad+.002,'glass',48)
    for f in (-1,1):
        def bit(x,y,z):return Vector((x,f*y,z))
        g.ring(bit(cx,.036,cz),AY,rad+.014,.018,'brass',40,7)
        g.ring(bit(cx,.035,cz),AY,rad-.003,.007,'black',36,6)
        for i in range(8):
            a=i*pi/4
            x=cx+(rad+.048)*cos(a)
            z=cz+(rad+.048)*sin(a)
            g.rod(bit(x,.035,z),bit(x,.046,z),.009,'nickel',6)
        for h in (.242,.597,ht-.12):
            g.box(bit(cx,.044,h),(.812,.016,.026),'light',bevel=.007)
        g.box(bit(cx,.042,cz-.277),(.234,.016,.071),'brass',bevel=.006)
        for dx in (-.101,.101):
            g.rod(bit(cx+dx,.05,cz-.277),bit(cx+dx,.055,cz-.277),.007,'ivory',6)
        # Latch, return handles and three lever dogs.
        for z in (.194,ht/2,ht-.23):
            g.rod(bit(w-.098,.029,z),bit(w-.098,.059,z),.043,'steel',18)
            g.rod(bit(w-.098,.058,z),bit(w-.098,.084,z),.026,'brass',8)
            g.box(bit(w-.145,.082,z),(.121,.026,.034),'nickel',bevel=.01)
        g.run([bit(w-.261,.04,.722),bit(w-.261,.107,.746),
               bit(w-.261,.107,.936),bit(w-.261,.04,.961)],.017,'nickel',9)
        for z in (.722,.961):
            g.rod(bit(w-.261,.031,z),bit(w-.261,.049,z),.031,'steel',10)
    for z in (.18,ht*.5,ht-.18):
        g.z(0,0,z-.073,z+.073,.035,'steel',12)
        g.z(0,0,z+.073,z+.091,.036,'brass',12)
        g.box((.082,0,z),(.167,.086,.072),'paint',bevel=.014)
        for f in (-1,1):
            for x in (.075,.133):
                g.rod((x,f*.04,z),(x,f*.051,z),.012,'nickel',6)
    normal=AZ.cross(along)
    g.verts=[tuple(along*x+normal*y+AZ*z) for x,y,z in g.verts]
    ob=g.finish('Door')
    ob.name=ob.data.name='Door_'+('Bridge_' if bridge else 'Cabin_')+side
    ob.location=hinge
    ob['openAngle']=(-s if bridge else s)*90
    ob['rotationAxis']='Z (glTF Y)'
    return ob

def chartroom(g):
    """Chart room below the bridge, with a physical doorway on both sides."""
    floor=5.204
    footprint=outline(-23.20,2.39,2.64,-17.67)
    g.prism(footprint,5.10,5.187,'paint')
    g.prism(footprint,5.187,floor,'linoleum')
    g.prism(footprint,7.479,7.55,'ivory')
    # Straight sections alongside the two real doors are omitted.
    for a,b in zip(footprint[0:],footprint[1:]+footprint[:1]):
        if abs(a[1])>2.63 and abs(a[0]-b[0])>1:
            continue
        g.linewall(a,b,5.192,7.499,.081)
    for s in (-1,1):
        y=2.64*s
        for a,b in ((-23.2,-19.546),(-18.574,-17.98)):
            g.linewall((a,y),(b,y),5.195,7.508,.081)
            g.linewall((a,y-.045*s),(b,y-.045*s),5.222,6.446,.014,'paint')
            g.linewall((a,y-.045*s),(b,y-.045*s),6.445,6.478,.033,'railwood')
        g.box((-19.06,y,7.301),(.984,.083,.384))
        g.box((-19.06,y,5.225),(.984,.154,.042),'edge')
        for x in (-19.563,-18.557):
            g.box((x,y,6.18),(.034,.109,1.874),'light')
        g.box((-19.06,y,7.137),(1.033,.115,.056),'edge')
        # Interior liners, louvres, high level electrical conduit and bulkhead lights.
        for x in (-23.02,-21.63):
            g.rod((x,s*2.525,6.957),(x,s*2.599,6.957),.172,'lens',28)
            g.ring((x,s*2.518,6.957),AY,.179,.024,'brass',28,6)
            g.ring((x,s*2.51,6.957),AY,.199,.008,'steel',28,6)
        for x in (-22.44,-20.96,-19.824,-18.184):
            g.box((x,s*2.543,6.334),(.078,.105,2.257),'light')
            g.box((x,s*2.493,6.334),(.114,.018,2.257),'edge')
        for h in (7.302,7.374):
            g.rod((-23.106,s*2.409,h),(-17.94,s*2.409,h),.021,'nickel',8)
        for x in (-20.684,-20.123):
            g.box((x,s*2.542,6.283),(.454,.154,.708),'steel',bevel=.018)
            for i in range(9):
                g.box((x,s*2.453,6.047+i*.057),(.362,.051,.027),'edge')
        for x in (-23.535,-20.367):
            g.box((x,s*1.237,7.404),(1.038,.284,.09),'steel',bevel=.024)
            g.box((x,s*1.237,7.327),(.931,.184,.082),'opal',bevel=.059)
            for i in range(6):
                xx=x-.416+i*.166
                g.run([(xx,s*1.115,7.356),(xx,s*1.174,7.267),(xx,s*1.298,7.267),(xx,s*1.36,7.356)],.007,'brass',6)
    for i in range(8):
        x=-23.175+.729*i
        g.box((x,0,5.206),(.017,5.163,.005),'seam')
        if not i%2:
            g.box((x,0,7.445),(.104,5.093,.062),'edge')
    # Raised chart desktop with open knee spaces on both sides.
    g.box((-23.63,0,6.009),(1.014,3.096,.077),'seam',bevel=.045)
    g.box((-23.63,0,6.051),(1.009,3.071,.018),'railwood',bevel=.046)
    for y in (0,-1.404,1.404):
        g.box((-23.683,y,5.592),(.839,.224,.772),'steel',bevel=.036)
        for j in range(4):
            g.box((-23.252,y,5.345+.172*j),(.031,.181,.148),'light',bevel=.01)
            g.box((-23.224,y,5.373+.172*j),(.036,.074,.014),'brass')
    for y in (-.789,.789):
        chart(g,-23.635,y,6.061,.866,1.183)
        g.rod((-24.027,y-.572,6.093),(-24.027,y+.572,6.093),.036,'ivory',15)
        g.rod((-24.027,y+.565,6.093),(-24.027,y+.576,6.093),.021,'seam',15)
        g.rod((-23.991,y+.055,6.092),(-23.281,y+.319,6.092),.008,'maroon',8)
        g.rod((-23.281,y+.319,6.092),(-23.268,y+.324,6.092),.008,'paper',8,.002)
        g.box((-23.654,y-.313,6.085),(.035,.533,.011),'brass',.21)
        for i in range(6):
            t=-.224+i*.078
            g.box((-23.654-t*sin(.21),y-.313+t*cos(.21),6.091),(.023,.002,.002),'coal',.21)
    # Brass clock with a raised bezel and paired annunciators at the bow.
    g.box((-25.323,0,6.525),(.114,1.698,1.027),'steel',bevel=.056)
    for i in (-1,0,1):
        z=6.639
        center=Vector((-25.192,i*.536,z))
        g.rod(center-AX*.083,center,.244 if not i else .188,'paint',30)
        gauge(g,center,.197 if not i else .146,.91+i*1.38,clock=i==0)
        g.box((-25.218,i*.536,6.283),(.116,.328,.067),'brass',bevel=.01)
        plaque(g,Vector((-25.155,i*.536,6.283)),.313,.051,3 if i==0 else 1 if i<0 else 2)
    # Aft wall: service panel and slate.
    g.box((-17.781,0,6.443),(.092,1.923,1.167),'railwood',bevel=.032)
    g.box((-17.836,0,6.443),(.022,1.842,1.084),'lens')
    for j in range(6):
        g.box((-17.851,0,6.067+.142*j),(.008,1.72,.007),'chart')
    for y in (-.536,-.097,.344):
        g.box((-17.851,y,6.434),(.008,1e-2,1.01),'chart')
    g.box((-17.891,0,5.844),(.166,1.892,.029),'seam')
    for i in range(3):
        g.rod((-17.904,.137*i,5.869),(-17.904,.137*i+.102,5.869),.01,'ivory',8)
    for s in (-1,1):
        y=s*1.661
        g.box((-17.805,y,6.378),(.167,.577,.896),'paint',bevel=.052)
        g.box((-17.902,y,6.378),(.041,.496,.822),'light',bevel=.019)
        for i in range(2):
            g.rod((-17.932,y+.222*i-.111,6.639),(-17.953,y+.222*i-.111,6.639),.037,'green' if i else 'red',12)
        for i in range(4):
            g.box((-17.945,y,6.073+i*.132),(.075,.27,.051),'coal',bevel=.014)
        for u in (-1,1):
            g.z(-17.807,y+u*.156,6.781,7.46,.026,'steel',8)

def deckhouse(g):
    # Two enclosed levels below the navigating bridge.
    for lo,hi,ry in ((5.10,7.55,2.64),(7.55,9.93,2.68)):
        xy=outline(-23.20,2.39,ry,-17.67)
        if lo<7:
            chartroom(g)
        else:
            g.prism(xy,lo,hi)
        g.prism(outline(-23.2,2.42,ry+.04,-17.63),lo+.015,lo+.094,'paint')
        g.prism(outline(-23.2,2.44,ry+.06,-17.61),hi-.081,hi,'light')
        g.prism(outline(-23.2,2.426,ry+.034,-17.65),hi-.119,hi-.081,'steel')
        for a in [(-.96+i*.32) for i in range(7)]:
            q=(-23.2-2.387*cos(a),-ry*sin(a),hi-.59)
            if lo>7 or abs(a)>.4:
                g.porthole(q,(-cos(a)/2.39,-sin(a)/ry,0),.146)
        for t in (-1,1):
            for xx in (-23.02,-21.63,-20.22,-18.94):
                if lo<7 and xx in (-18.94,-20.22):
                    continue
                g.porthole((xx,t*ry,hi-.593),(0,t,0),.149)
            for xx in (-22.29,-20.87,-19.54,-18.22):
                if lo<7 and xx==-19.54:continue
                g.box((xx,t*ry,(lo+hi)/2),(.019,.022,hi-lo-.05),'paint')
            if lo<7:
                for j in range(2):
                    xx=-20.06-j*.502
                    g.box((xx,t*(ry+.025),6.337),(.464,.144,.801),'paint',bevel=.034)
                    for i in range(9):
                        g.box((xx,t*(ry+.103),6.047+.071*i),(.379,.098,.032),'light')
            for xx in (-22.46,-20.87,-18.75):
                g.box((xx,t*(ry+.15),hi-.239),(.063,.38,.071),'steel')
            g.rod((-23.06,t*(ry+.319),hi-.239),(-18.51,t*(ry+.319),hi-.239),.024,'light')
    for t in (-1,1):
        for xx in (-22.14,-21.974,-18.154):
            g.z(xx,t*2.75,5.191,9.845,.053,'light',10)
            for h in (5.32,6.7,7.615,8.73,9.594):
                g.z(xx,t*2.75,h,h+.055,.077,'paint',10)
                g.box((xx,t*2.691,h+.026),(.101,.139,.046),'steel')
        # Paired supports on each side of the overhung bridge wing.
        for xx in (-22.65,-21.2,-19.87,-18.32,-17.126):
            g.rod((xx,2.61*t,8.81),(xx,t*3.392,9.894),.048,'light')
            g.box((xx,t*3.04,9.826),(.111,.813,.134),'paint')
        g.ladder(-17.76,3.018*t,5.12,10.05,1.572,.575)
        for j in range(3):
            g.z(-17.486+j*.142,t*2.139,5.195,9.879,.044,'light',8)
        g.box((-17.61,t*2.167,7.323),(.315,.54,.12),'steel')
    g.box((-16.861,0,7.485),(1.71,4.99,4.761),'gray',bevel=.25)
    g.box((-16.861,0,7.53),(1.842,5.049,.127),'light',bevel=.29)
    g.box((-16.861,0,5.222),(1.842,5.049,.227),'paint',bevel=.29)
    for t in (-1,1):
        for z in (6.652,9.022):
            g.porthole((-16.01,t*1.16,z),(1,0,0))
    g.ladder(-15.835,0,5.152,9.992)
    for z in (5.38,6.651,7.804,9.694):
        for t in (-1,1):
            g.rod((-16.05,t*.265,z),(-15.835,t*.265,z),.024,'gray',7)

def wheelhouse(g,glass):
    # Recesses either side of the after platform line up with the two companionways.
    def platform(radius,half,back):
        corners=[(-17.041,-half),(-17.041,-2.67),(back-.133,-2.67),(back,-2.55),
                 (back,2.55),(back-.133,2.67),(-17.041,2.67),(-17.041,half)]
        return nose(-23.2,radius,half,32)+corners
    floor=platform(2.62,3.465,-16.025)
    g.prism(floor,9.858,10.028,'paint')
    g.prism(platform(2.6,3.447,-16.04),10.027,10.046,'linoleum')
    for i in range(9):
        g.box((-23.057+i*.747,0,10.048),(.023,6.709 if i<9 else 5.131,.008),'seam')
    for t in (-1,1):
        g.box((-18.715,3.403*t,10.525),(4.67,.087,.971),'gray')
        g.box((-18.715,3.403*t,11.018),(4.69,.113,.057),'light')
        g.box((-18.715,3.347*t,10.994),(4.638,.071,.051),'railwood')
        for xx in (-20.22,-19.23,-18.24,-17.25,-16.482):
            g.box((xx,t*3.331,10.514),(.044,.09,.937),'light')
        g.box((-16.719,t*3.403,9.952),(.77,.104,.147),'paint')
        g.rail([(-16.382,t*3.397),(-16.175,t*3.378),(-16.175,t*3.277)],10.03,.94,True)
        g.rail([(-16.175,t*2.666),(-16.111,t*2.574),(-16.111,t*.421)],10.03,.94,True)
        for k in range(6):
            xx=-20.546+k*.762
            g.box((xx,3.448*t,10.524),(.033,.019,.924),'paint')
            for h in (10.143,10.89):
                g.rod((xx,3.455*t,h),(xx,3.478*t,h),.026,'edge',6)
        g.rod((-20.867,t*3.452,10.108),(-16.389,t*3.452,10.108),.016,'light',7)
        g.rod((-16.482,t*3.422,9.973),(-17.66,t*2.627,8.811),.061,'paint',9)
        g.rail([(-19.411,t*2.631),(-17.065,t*2.631)],10.048,.865)
    # The glazing is its own removable object, with a narrow curved mullion at each joint.
    arc=nose(-23.20,2.528,2.797,15)
    arc=[(-20.913,3.324),(-21.481,3.324),(-22.069,3.324),(-22.226,2.798),(-22.713,2.798)]+arc
    arc+= [(-22.713,-2.798),(-22.226,-2.798),(-22.069,-3.324),(-21.481,-3.324),(-20.913,-3.324)]
    roof=[(x-.077*max(0,(-23.2-x)/2.528),y*1.026) for x,y in arc]
    g.prism(roof,12.068,12.238,'light')
    g.prism(arc,12.232,12.275,'paint')
    g.prism(arc,12.033,12.075,'steel')
    for i,(a,b) in enumerate(zip(arc,arc[1:])):
        g.linewall(a,b,10.018,11.288,.096)
        g.linewall(a,b,11.234,11.316,.146,'light')
        g.linewall(a,b,11.298,11.343,.105,'railwood')
        g.linewall(a,b,11.987,12.076,.126,'light')
        g.linewall(a,b,11.341,11.367,.066,'coal')
        glass.linewall(a,b,11.351,12.019,.013,'glass')
        g.box((*a,11.691),(.079,.082,.716),'steel')
        g.box((*a,11.70),(.047,.116,.729),'edge',atan2(b[1]-a[1],b[0]-a[0]))
        if 4<=i<=20:
            # External split bulwark, with turn-in bottom, paired wire bindings and fasteners.
            u=Vector((*a,0))
            v=Vector((*b,0))
            d=(v-u).normalized()
            f=d.cross(AZ)
            for j in range(2):
                l=u.lerp(v,j*.5)+d*.012
                r=u.lerp(v,(j+1)*.5)-d*.012
                def face(h,off):
                    return [p+AZ*h+f*o for p,o in ((l,off),(r,off),(r,off-.089),(l,off-.089))]
                g.loft(face(10.07,.082),face(10.519,.203),'paint')
                g.loft(face(10.519,.203),face(11.243,.209),'gray' if (i+j)%4 else 'paint')
                for h in (10.695,11.148):
                    p=l+AZ*h+f*.207
                    g.rod(p,p+f*.044,.026,'edge',6)
                    g.rod(p,r+AZ*h+f*.207,.009,'steel',6)
        if i in (10,12,14):
            center=Vector(((a[0]+b[0])/2,(a[1]+b[1])/2,11.677))
            normal=(Vector((*b,0))-Vector((*a,0))).normalized().cross(AZ)
            g.ring(center+.019*normal,normal,.215,.017,'light',25,6)
            g.rod(center+.021*normal,center+.054*normal,.028,'steel',8)
            g.rod(center+.028*normal,center+.028*normal-AZ*.209,.012,'light',7)
    for t in (-1,1):
        g.box((-20.913,t*2.878,11.023),(.088,.955,2.025),'gray')
        g.box((-20.913,t*.693,11.023),(.088,1.401,2.025),'gray')
        g.box((-20.913,t*1.904,11.968),(.108,1.023,.177),'gray')
        g.box((-20.852,t*1.933,10.098),(.12,1.054,.133),'edge')
        g.box((-22.798,t*3.016,10.246),(1.14,.601,.101),'light',bevel=.086)
        g.z(-22.883,t*3.157,10.286,10.416,.152,'coal')
        g.z(-22.883,t*3.157,10.416,10.634,.129,'red' if t==-1 else 'green')
        g.z(-22.883,t*3.157,10.633,10.697,.154,'steel')
        g.box((-22.651,t*3.148,10.503),(.062,.367,.412),'paint')
        g.porthole((-21.405,t*3.367,10.791),(0,t,0),.178)
        # Tubular lookout sight on each wing.
        optical(g,-18.534,t*2.185,10.047)
    g.ladder(-20.613,.741,10.09,12.345,.0,.473)
    for dz in (10.251,11.824):
        for t in (-1,1):
            g.rod((-20.958,.741+t*.237,dz),(-20.612,.741+t*.237,dz),.028,'paint',7)
    g.z(-21.855,0,10.051,12.439,.824,'paint',36)
    # Ceiling fixtures, two low navigation lamps and line of roof stiffeners.
    for h in (10.21,12.065):
        g.z(-21.855,0,h,h+.078,.874,'edge',36)

def optical(g,x,y,base):
    for z1,z2,r,m in ((0,.073,.217,'paint'),(.06,.162,.149,'light'),(.157,1.075,.087,'gray'),(1.07,1.176,.132,'steel')):
        g.z(x,y,base+z1,base+z2,r,m)
    for t in (-1,1):
        g.z(x,y+t*.224,base+1.167,base+1.391,.036,'light',10)
        g.rod((x-.331,y+t*.115,base+1.439),(x+.186,y+t*.115,base+1.321),.102,'steel',12,.066)
        q=Vector((x-.339,y+t*.115,base+1.442))
        d=Vector((-.976,0,.218))
        g.rod(q,q+d*.013,.082,'lens',32)
        g.ring(q+d*.013,d,.087,.009,'brass',36,8)
        g.ring(q+d*.022,d,.076,.004,'coal',36,6)
        c=Vector((x+.256,y+t*.115,base+1.301))
        g.ring(c,d,.055,.013,'rubber',36,8)
        g.rod(c-d*.006,c-d*.012,.041,'lens',28)
        for j in range(3):
            g.ring(c+d*(.079+j*.024),d,.064,.004,'nickel',32,6)
        g.rod((x,y+t*.22,base+1.375),(x,y+t*.289,base+1.375),.055,'brass',16)
        g.rod((x,y+t*.286,base+1.375),(x,y+t*.299,base+1.375),.032,'steel',6)
        g.rod((x+.173,y+t*.115,base+1.325),(x+.256,y+t*.115,base+1.301),.059,'black',12)
    g.rod((x,y-.249,base+1.372),(x,y+.249,base+1.372),.041,'edge')
    g.rod((x,y-.244,base+1.164),(x,y+.244,base+1.164),.043,'light')
    g.ring((x,y,base+1.071),AZ,.131,.012,'brass',48,8)
    for j in range(36):
        d=AX*cos(j*pi/18)+AY*sin(j*pi/18)
        p=Vector((x,y,base+1.071))
        g.rod(p+d*.13,p+d*.147,.004 if j%3==0 else .002,'coal',5)
    for j in range(8):
        a=j*pi/4
        g.z(x+.182*cos(a),y+.182*sin(a),base+.073,base+.088,.015,'brass',6)

# Dial lines are vector strokes rasterised once when the GLB is built. No
# installed typefaces or linked scans. Origin is at the lower left of the face.
GLYPHS = {
 '0':'104051594a1a090110',
 '1':'073a30 0050','2':'08091a4a595745010050',
 '3':'091a4a59574525 455451401001','4':'404a0252','5':'5a0a0606465551401001',
 '6':'594a2a090110405155461605','7':'0a5a10','8':'15455451401001041506091a4a595645',
 '9':'01104051594a1a0906154556','N':'000a505a','E':'5a0a0050 0545','S':'594a1a09081645545251401001',
 'W':'0a1026405a','+':'0555 2228','-':'0555','/':'005a',
 'P':'000a4a59574505','R':'000a4a59574505 2550','M':'000a265a50',
 'I':'0a5a 3a30 0050','A':'002a3a50 1444','T':'0a5a 3a30','L':'0a0050',
 'D':'000a3a59513100','V':'0a205a','K':'000a 055a 0550','U':'0a011040515a',
 'Y':'0a255a 2520','Z':'0a5a0050','B':'000a4a595745055552514000',
 'O':'104051594a1a090110'
}


def plateart():
    from finish import stamp
    import numpy as np
    # Five instrument faces and horizontal inscriptions share one 1536 x 1024 map.
    ink=(29,38,39); red=(143,44,30); jade=(28,91,74); gold=(184,138,73)
    cream=(243,231,195)
    atlas=np.empty((1024,1536,3),dtype=np.uint8)
    atlas[:]=cream
    def face(index):
        return atlas[index//3*512:(index//3+1)*512,index%3*512:(index%3+1)*512]
    def line(a,b,c=ink,w=2):
        x,y=a; u,v=b
        i=max(0,int(min(x,u)-w-1)); j=max(0,int(min(y,v)-w-1))
        buf=img[j:int(max(y,v)+w+2),i:int(max(x,u)+w+2)]
        if not buf.size:return
        dy,dx=np.ogrid[j:j+buf.shape[0],i:i+buf.shape[1]]
        dx=dx-x; dy=dy-y
        u-=x; v-=y
        k=np.clip((dx*u+dy*v)/max(.0001,u*u+v*v),0,1)
        buf[(dx-u*k)**2+(dy-v*k)**2<=w*w]=c
    def text(x,y,s,h,c=ink):
        gap=h*.77
        left=x-len(s)*gap*.5+.12*h
        for n,ch in enumerate(s):
            for glyph in GLYPHS.get(ch,'').split():
                nums=[int(q,16) for q in glyph]
                points=[(left+gap*n+u*h*.1,y+(v-5)*h*.1) for u,v in zip(nums[::2],nums[1::2])]
                for a,b in zip(points,points[1:]):line(a,b,c,max(1.2,h*.058))
    def pt(radius,a):
        return (256+radius*sin(a),256+radius*cos(a))
    def mark(radius,a,string,h,c=ink):
        text(*pt(radius,a),string,h,c)
    def arc(r,c=ink,w=1.25,lo=-pi,hi=pi):
        t=np.arange(0,226)
        points=[pt(r,lo+(hi-lo)*i/225) for i in t]
        for a,b in zip(points,points[1:]):line(a,b,c,w)
    for i in range(5):
        img=face(i)
        arc(241,ink,2)
        arc(235,gold)
        if i==0:
            # Rudder repeater, +/-35 degrees at the existing +/-1.21 rad travel.
            for n in range(-35,36):
                a=n*1.21/35
                c=red if n<0 else jade if n>0 else ink
                line(pt(192 if not n%5 else 207,a),pt(228,a),c,3.8 if not n%5 else 1.8)
                if not n%10 or abs(n)==35:mark(115 if abs(n)==35 else 159,a,str(abs(n)),29,c)
            arc(184,ink,1.4,-1.21,1.21)
            arc(218,red,5,-2.2,-1.29);arc(218,jade,5,1.29,2.2)
            text(95,237,'P',40,red);text(416,237,'S',40,jade)
            text(256,162,'RUDDER',23)
            text(256,116,'35 / 35',17)
            line((174,139),(338,139),gold,1.6)
        if i==1:
            for n in range(60):
                a=pi*n/30
                line(pt(199 if n%5 else 182,a),pt(224,a),ink,1.6 if n%5 else 4)
                if not n%5:mark(150,a,str(n//5 or 12),41)
            arc(173,gold)
        if i==2:
            for n in range(51):
                a=(n-25)*.098
                line(pt(190 if n%5 else 176,a),pt(226,a),red if n>44 else ink,2 if n%5 else 3.8)
                if not n%5:mark(146,a,str(n//5),30)
            arc(210,red,3,1.96,2.45)
            text(256,170,'RPM',27)
        if i==3:
            img[:]=ink
            arc(240,gold,3)
            arc(130,cream)
            for n in range(72):
                a=pi*n/36
                line(pt(205 if n%3 else 195,a),pt(229,a),cream,1.5 if n%3 else 2.8)
                if n%9==0:mark(165,a,['N','NE','E','SE','S','SW','W','NW'][n//9],27,cream)
            for n in range(16):
                a=pi*n/8
                h=126 if n%4==0 else 99 if n%2==0 else 72
                for j in range(23):
                    line(pt(h,a),pt(25,a+(.52*j/22)),red if not n else cream,1)
                    line(pt(h,a),pt(25,a-(.52*j/22)),gold if not n else (114,137,123),1)
            arc(14,cream,3)
        if i==4:
            for n in range(-7,8):
                a=n*pi/9
                line(pt(98,a),pt(224,a),ink,2)
            arc(101,ink,2.3)
            for n in range(-6,7):
                a=n*pi/9; c=red if n<0 else jade if n>0 else ink
                mark(161,a,str(abs(n)),33,c)
                arc(213,c,5,a-.128,a+.128)
            text(256,150,'RPM',17)
    img=face(5);img[:]=(34,47,47)
    for j,name in enumerate(('RUDDER','PORT','STBD','YUKIKAZE','RPM')):
        y=51+j*102
        for u in (-1,1):
            line((16,y+41*u),(495,y+41*u),gold,2)
        text(256,y,name,49,cream)
    plaques=stamp('Yuki_Br_enamel',atlas,.49,.045)

    # A fictitious coastal chart. Two sounding fields and depth
    # contours, shoal hatching, graticule, sectional scales, plotting rose.
    img=np.empty((1024,1536,3),dtype=np.uint8)
    y,x=np.ogrid[:1024,:1536]
    border=(x<=29)|(x>=1507)|(y<=27)|(y>=997)
    water=(213,219,196);shallows=(143,184,173);land=(232,211,159)
    coast=(x*.0057 + .49*np.sin(.017*y)) + .024*np.sin(.109*x)
    depth=np.minimum(y-133-68*np.cos(coast)-45*np.sin(coast*3.1),
                     875-y+92*np.sin(coast*1.18)+34*np.sin(coast*3.56))
    for j in range(14):
        cx=340+77*j;cy=522+151*sin(j*.68+1)
        d=np.hypot((x-cx)*.72,y-cy)-10-23*cos(1.73*j)+4*np.sin(.143*x+.083*y)
        depth=np.minimum(depth,d)
    img[:]=water
    img[depth<57]=shallows
    img[depth<0]=land
    img[(depth<-15)&((x+y)%12<2)]=(201,181,130)
    for n in [0,24,59,115]:
        img[np.abs(depth-n)<(2 if n==0 else 1)]=ink if not n else (88,139,136)
    img[(x%128==0)|(y%128==0)]=(126,147,136)
    img[border]=cream
    for j in (20,1004):
        line((25,j),(1511,j),ink,1.8)
        for k in range(25,1511,18):
            line((k,j),(k,j+(8 if j<100 else -8)),ink,1.5)
    for j in (24,1512):
        line((j,20),(j,1004),ink,1.8)
    for j in range(51,1500,68):
        for k in range(150,910,74):
            d=depth[k,j]
            if d>25:text(j,k,str(int(d*.14)+1),12,(72,101,99))
    for a,b in [((138,405),(419,564)),((419,564),(753,746)),((753,746),(1394,565))]:
        line(a,b,red,2)
    for j in range(72):
        a=pi*j/36
        def rose(r):return (1286+r*sin(a),346+r*cos(a))
        line(rose(103),rose(89 if j%3==0 else 97),ink,1.85)
        if j%9==0:
            line(rose(0),rose(84),red if j==0 else ink,2)
            text(*rose(115),['N','NE','E','SE','S','SW','W','NW'][j//9],16)
    for j in range(8):
        line((103+j*35,88),(138+j*35,88),ink if not j%2 else cream,5)
    text(236,138,'12 / 34',22)
    return plaques,stamp('Yuki_Br_plot',img,.79,.008)


def surface_finishes(materials):
    """Tileable relief in object space, as in the Wushan fleet materials."""
    from finish import stamp
    import numpy as np
    rng=np.random.default_rng(186)
    h,w=256,512
    v,u=np.indices((h,w))/np.array([h,w])[:,None,None]
    # Growth rings cut tangentially, including narrow dark vessels.
    wav=2*pi*v+.103*np.cos(2*pi*u+np.sin(2*pi*v))+.055*np.sin(6*pi*u+2*np.cos(4*pi*v))
    pore=rng.normal(0,1,(h,w))
    dark=(.5+.5*np.cos(19*wav+.87*np.sin(5*wav)))**5
    grain=6*np.sin(4*wav)+6*np.sin(8*wav)-23*dark+5*np.cos(89*wav)+3*pore
    walnut=stamp('Yuki_Br_walnut',np.array([157,94,49])+grain[:,:,None],.431,.046)
    tree=walnut.node_tree
    tree.nodes.get('Principled BSDF').inputs['Coat Weight'].default_value=.238
    for node in tree.nodes:
        if node.type=='TEX_IMAGE':node.extension='REPEAT'
    materials['railwood']=walnut
    surfaces=(('railwood',grain*.008,.28),
              ('brass',pore*.14+.22*np.sin(2*pi*83*v),.117),
              ('leather',pore*.19+.06*np.sin(wav*64),.253))
    for name,field,strength in surfaces:
        # Central finite differences at wrapped edges, packed tangent normals.
        dx=np.roll(field,1,1)-np.roll(field,-1,1)
        dy=np.roll(field,1,0)-np.roll(field,-1,0)
        s=.5/np.sqrt(dx**2+dy**2+1)
        rgba=np.stack([.5+s*dx,.5+s*dy,.5+s,np.ones_like(s)],axis=-1)
        image=bpy.data.images.new('Yuki_Br_'+name+'_N',width=w,height=h,alpha=False)
        image.colorspace_settings.name='Non-Color'
        image.pixels.foreach_set(rgba.astype('f').ravel())
        image.update()
        image.pack()
        tree=materials[name].node_tree
        tex=tree.nodes.new('ShaderNodeTexImage')
        tex.image=image
        tex.location=(-760,-172)
        bump=tree.nodes.new('ShaderNodeNormalMap')
        bump.inputs['Strength'].default_value=strength
        bump.location=(-438,-161)
        tree.links.new(tex.outputs['Color'],bump.inputs['Color'])
        tree.links.new(bump.outputs['Normal'],tree.nodes.get('Principled BSDF').inputs['Normal'])


def object_uv(data,labels):
    import numpy as np
    # Multiply by fixed repeats per metre. Each carved or rotated mesh retains
    # its own grain. Label UVs override the surface projection on separate faces.
    n=len(data.polygons)
    normals=np.empty(n*3,'f')
    counts=np.empty(n,'i')
    indices=np.empty(len(data.loops),'i')
    points=np.empty(len(data.vertices)*3,'f')
    data.vertices.foreach_get('co',points)
    data.polygons.foreach_get('normal',normals)
    data.polygons.foreach_get('loop_total',counts)
    data.loops.foreach_get('vertex_index',indices)
    axis=np.repeat(abs(normals.reshape(-1,3)).argmax(axis=1),counts)
    coords=points.reshape(-1,3)
    uv=np.stack([coords[indices,(axis+1)%3]*2,coords[indices,(axis+2)%3]*4],axis=1)
    if labels:
        stamped=np.zeros((len(coords),2),'f')
        stamped[list(labels)]=list(labels.values())
        override=stamped[indices]
        use=override[:,0]>0
        uv[use]=override[use]
    data.uv_layers.new(name='Bridge').data.foreach_set('uv',uv.astype('f').ravel())


def faceplate(g,p,r,index,up=False):
    """Recessed dial, with a separate mechanical pointer above the enamel."""
    n=64
    u,v=(AY,-AX) if up else (AY,AZ)
    pts=[]
    for j in range(n):
        a=j*2*pi/n
        dx,dy=cos(a),sin(a)
        g.labels[len(g.verts)+j]=((index%3+.5+.489*dx)/3,(index//3+.5+.489*dy)/2)
        pts.append(p+(u*dx+v*dy)*r)
    g.add(pts,[tuple(range(n))],'enamel')


def plaque(g,p,w,h,j):
    # Engraved nameplate, recessed screws and a dark enamel inset.
    g.box(p,(.009,w+.011,h+.011),'brass',bevel=.003)
    pts=[]
    for a,b in ((-1,-1),(1,-1),(1,1),(-1,1)):
        g.labels[len(g.verts)+len(pts)]=((2.5+.488*a)/3,(563+102*j+48*b)/1024)
        pts.append(p+AX*.005+AY*(w*a*.5)+AZ*(h*b*.5))
    g.add(pts,[(0,1,2,3)],'enamel')
    for sign in (-1,1):
        c=p+AY*(w*sign*.426)
        g.rod(c+AX*.005,c+AX*.008,h*.088,'nickel',8)


def chart(g,x,y,z,w,h):
    """Linen-backed plot with four clips and brass dividers."""
    g.box((x,y,z+.003),(w,h,.006),'paper')
    pts=[]
    for a,b in ((-1,-1),(1,-1),(1,1),(-1,1)):
        g.box((x-b*w*.472,y+a*h*.387,z+.009),(.042,.031,.006),'brass',bevel=.004)
        g.z(x-b*w*.468,y+a*h*.387,z+.012,z+.015,.006,'steel',8)
    for a,b in ((-1,-1),(1,-1),(1,1),(-1,1)):
        u,v=(a,b) if h>w else (-b,a)
        g.labels[len(g.verts)+len(pts)]=(.5+.499*u,.5+.499*v)
        pts.append((x-b*w*.495,y+a*h*.495,z+.0069))
    g.add(pts,[(0,1,2,3)],'plot')
    c=Vector((x+w*.214,y-h*.083,z+.014))
    for angle in (.21,.88):
        d=AY*cos(angle)-AX*sin(angle)
        g.rod(c,c+d*.157,.005,'brass',8,.008)
        g.rod(c+d*.157,c+d*.217,.005,'nickel',8,.001)
        g.rod(c+d*.087,c+d*.104,.007,'coal',8)
    g.z(c.x,c.y,c.z-.006,c.z+.008,.013,'brass',16)
    g.z(c.x,c.y,c.z+.008,c.z+.011,.007,'steel',8)

def seat(materials,name,x,y,base,eye):
    g=Mesh(materials)
    high=base>8
    h=eye-.782
    pad='leather' if high else 'canvas'
    # Bolted pedestal and footrest. Keep the view line clear of the wheel spokes.
    g.z(x,y,base,base+.05,.182,'steel',24)
    g.z(x,y,base+.044,base+.087,.124,'light',20,.093)
    g.z(x,y,base+.085,h-.112,.078,'paint',20,.059)
    g.z(x,y,h-.226,h-.103,.064,'brass',18)
    for i in range(6):
        a=i*pi/3
        g.z(x+.147*cos(a),y+.147*sin(a),base+.05,base+.064,.011,'nickel',6)
    if high:
        g.ring((x,y,base+.338),AZ,.242,.016,'nickel',26,6)
        for i in range(4):
            v=AX*cos(i*pi/2)+AY*sin(i*pi/2)
            p=Vector((x,y,base+.338))
            g.rod(p,p+v*.241,.013,'light',8)
    g.box((x,y,h-.096),(.396,.431,.052),'seam',bevel=.053)
    g.box((x,y,h-.045),(.413,.451,.088),pad,bevel=.061)
    for sign in (-1,1):
        q=sign*.139
        g.run([(x+.087,y+q,h-.122),(x+.195,y+q,h-.122),(x+.215,y+q,h+.261)],.017,'brass',8)
        g.box((x+.201,y+sign*.192,h+.182),(.059,.026,.195),'seam',bevel=.011)
    g.box((x+.205,y,h+.231),(.051,.416,.204),'railwood',bevel=.023)
    g.box((x+.166,y,h+.233),(.041,.372,.173),pad,bevel=.02)
    for a in (-1,1):
        for sign in (-1,1):
            g.rod((x+.225,y+.147*sign,h+.23+a*.062),(x+.24,y+.147*sign,h+.23+a*.062),.011,'brass',8)
    ob=interactive(g,'Seat_'+name,(x,y,base))
    ob['eyeXYZ']=[x,eye,-y]
    ob['lookXYZ']=[-1.,0.,0.]
    return ob

def gauge(g,p,r,a,clock=False):
    g.rod(p-AX*.006,p+AX*.011,r,'ivory',56)
    g.ring(p+AX*.012,AX,r,r*.073,'brass',64,12)
    g.ring(p+AX*.016,AX,r*1.053,.004,'nickel',48,6)
    g.ring(p+AX*.014,AX,r*.944,.002,'coal',56,5)
    faceplate(g,p+AX*.012,r*.937,1 if clock else 0 if a is None else 2)
    q=p+AX*.022
    for j in range(2 if clock else (1 if a is not None else 0)):
        d=(AY*cos(a+j*1.91)+AZ*sin(a+j*1.91))*r
        g.rod(q-d*.19,q+d*(.746-.228*j),.009,'black' if clock else 'maroon',10,.004)
    g.rod(p+AX*.011,p+AX*.035,r*.072,'brass',20)
    g.rod(p+AX*.035,p+AX*.038,r*.047,'nickel',8)
    for n in range(6):
        a=pi*n/3
        c=p+(AY*cos(a)+AZ*sin(a))*r*1.105
        g.rod(c-AX*.002,c+AX*.006,r*.032,'steel',6)


def helm(materials):
    p=Vector((-23.444,0,11.042))
    g=Mesh(materials)
    g.rod(p-AX*.069,p+AX*.053,.098,'brass',56)
    g.rod(p+AX*.048,p+AX*.067,.079,'railwood',48)
    g.rod(p+AX*.063,p+AX*.082,.043,'brass',12)
    g.rod(p+AX*.082,p+AX*.084,.028,'steel',40)
    g.ring(p+AX*.083,AX,.026,.002,'nickel',40,6)
    # A brass inlaid star on the boss and polished seams on either side.
    for i in range(8):
        a=i*pi/4
        d=AY*cos(a)+AZ*sin(a)
        c=p+AX*.085
        g.rod(c,c+d*(.022 if not i%2 else .014),.004,'brass',6,.0004)
    g.ring(p+AX*.052,AX,.084,.004,'nickel',52,8)
    # Keep the grain tangential on the rim, and parallel to each spindle.
    for i in range(112):
        for j in range(20):
            g.labels[len(g.verts)+i*20+j]=(1+.67*sin(i*pi/56),1+.108*cos(j*pi/10))
    g.ring(p,AX,.417,.032,'railwood',112,20)
    g.ring(p,AX,.384,.009,'brass',104,10)
    for r in (.405,.426):
        g.ring(p+AX*.03,AX,r,.0024,'brass',104,6)
    # Turned grips use continuous cross sections, rounded caps and ferrules.
    for i in range(8):
        d=AY*cos(i*pi/4)+AZ*sin(i*pi/4)
        u,v=AX,d.cross(AX)
        grip='maroon' if i==2 else 'railwood'
        sections=[
          (.089,.031,'brass'),(.099,.036,'brass'),(.105,.035,'brass'),(.124,.028,'brass'),
          (.128,.032,'brass'),(.134,.031,'railwood'),(.147,.024,'railwood'),(.163,.021,'railwood'),
          (.181,.021,'railwood'),(.219,.027,'railwood'),(.246,.029,'railwood'),(.29,.026,'railwood'),
          (.313,.023,'brass'),(.321,.026,'brass'),(.333,.026,'railwood'),(.347,.023,'railwood'),
          (.384,.032,'brass'),(.394,.035,'brass'),(.435,.035,'brass'),(.446,.029,grip),
          (.452,.026,grip),(.469,.029,grip),(.483,.032,grip),(.496,.031,grip),
          (.511,.026,'brass'),(.519,.023,'brass'),(.525,.015,'brass'),(.527,.005,'brass')]
        n=20
        pts=[p+d*a+(u*cos(j*2*pi/n)+v*sin(j*2*pi/n))*r for a,r,_ in sections for j in range(n)]
        faces=[];keys=[]
        for k,(_,_,m) in enumerate(sections[:-1]):
            for j in range(n):
                lo=k*n+j;hi=k*n+(j+1)%n
                faces.append((lo,hi,hi+n,lo+n));keys.append(m)
        faces.append(tuple(range(len(pts)-n,len(pts))));keys.append('brass')
        for j,c in enumerate(pts):
            g.labels[len(g.verts)+j]=(1+(c-p).dot(d)*1.8,1+(c-p).dot(v)*3.8+i*.181)
        g.add(pts,faces,'brass',len(faces)-1)
        g.indices[-len(keys):]=[g.local.setdefault(m,len(g.local)) for m in keys]
        for r in (.102,.131,.325,.388,.443,.513):
            g.ring(p+d*r,d,.035 if r in (.102,.388) else .026,.0017,'nickel',20,5)
        g.rod(p+d*.065+AX*.059,p+d*.065+AX*.073,.008,'nickel',6)
        q=p+d*.416+AX*.034
        g.rod(q,q+AX*.006,.011,'nickel',12)
        g.rod(q-v*.007+AX*.006,q+v*.007+AX*.006,.0011,'coal',5)
        if i==2:
            for a in (.467,.472,.477,.482,.487):
                g.ring(p+d*a,d,.031,.0024,'ivory',24,6)
    ob=interactive(g,'Helm_Wheel',p)
    ob['rotationAxis']='X'
    return ob

def indicator(materials):
    g=Mesh(materials)
    p=Vector((-23.996,-.312,11.327))
    g.rod(p-AZ*.034,p+AZ*.111,.009,'maroon',8,.004)
    g.rod(p+AZ*.092,p+AZ*.114,.01,'maroon',8,.001)
    ob=interactive(g,'Helm_Indicator',p)
    ob['rotationAxis']='X'
    ob['maxAngle']=70
    return ob

def instruments(g):
    # Rudder angle repeater at eye level, plus a glass-topped magnetic compass.
    center=Vector((-24.018,-.312,11.327))
    g.rod(center-AX*.133,center,.156,'paint',36)
    g.z(-24.087,-.312,10.048,11.211,.044,'steel',12)
    g.z(-24.087,-.312,10.047,10.138,.092,'light',16)
    gauge(g,center,.137,None)
    q=Vector((-24.674,0,11.285))
    g.z(q.x,q.y,11.271,11.284,.165,'ivory',36)
    faceplate(g,q+AZ*.002,.163,3,True)
    g.ring(q+AZ*.004,AZ,.165,.004,'nickel',60,6)
    g.z(q.x,q.y,q.z+.002,q.z+.011,.012,'brass',12)
    plaque(g,center+Vector((-.003,0,-.195)),.171,.032,0)
    plaque(g,Vector((-24.452,0,11.17)),.268,.039,3)
    # Conduit, instrument cards and signal lamps below the bridge glazing.
    for s in (-1,1):
        for i in range(2):
            g.rod((-23.3,s*(.82+i*.232),10.069),(-24.767,s*(.82+i*.232),10.069),.013,'paint',7)
        y=s*.735
        g.box((-25.404,y,11.089),(.192,.521,.306),'paint',bevel=.029)
        for i in range(3):
            d=y+(i-1)*.153
            g.rod((-25.322,d,11.163),(-25.281,d,11.163),.043,'brass',28)
            g.rod((-25.286,d,11.163),(-25.269,d,11.163),.032,('red','opal','green')[i],28)
            g.ring((-25.278,d,11.163),AX,.035,.004,'nickel',24,6)
            g.ring((-25.302,d,11.033),AX,.025,.004,'brass',24,6)
            for t in (-1,1):
                g.rod((-25.314,d+t*.061,11.214),(-25.297,d+t*.061,11.214),.006,'nickel',6)
            g.rod((-25.309,d,11.033),(-25.271,d,11.033),.024,'black',12)
            g.rod((-25.27,d,11.033),(-25.243,d,11.012),.012,'nickel',9)
        g.box((-22.19,2.394*s,11.144),(.097,.109,.093),'brass',bevel=.029)
        g.z(-22.19,2.394*s,11.186,11.238,.041,'lens',16)
        g.rod((-22.985,2.367*s,11.137),(-22.522,2.416*s,11.137),.009,'seam',8)
        g.rod((-22.521,2.416*s,11.137),(-22.497,2.419*s,11.137),.009,'ivory',8,.002)
        # Telegraph centre boss, retaining ring, index screws.
        p=Vector((-23.822,s*1.085,11.116))
        g.ring(p+AX*.136,AX,.216,.012,'nickel',40,6)
        g.ring(p+AX*.137,AX,.079,.003,'seam',32,5)
        g.rod(p+AX*.135,p+AX*.172,.038,'brass',16)
        g.rod(p+AX*.17,p+AX*.183,.023,'nickel',6)
        for j in range(8):
            a=j*pi/4
            c=p+(AY*cos(a)+AZ*sin(a))*.229
            g.rod(c+AX*.118,c+AX*.132,.007,'nickel',6)
        faceplate(g,p+AX*.137, .205,4)
        plaque(g,p+AX*.138-AZ*.128,.135,.024,1 if s<0 else 2)
        g.ring(p+AX*.118,AX,.235,.008,'brass',64,8)
        g.ring(p+AX*.041,AX,.241,.005,'seam',64,8)
        for sign in (-1,1):
            q=p+AY*(sign*.193)+AZ*.146
            g.rod(q-AX*.124,q+AX*.112,.011,'brass',8)

def controls(g):
    base=10.046
    # Helm and mechanical pedestal, looking forward.
    x=-23.696
    g.box((x,0,base+.079),(.474,.529,.158),'steel',bevel=.081)
    g.z(x,0,base+.154,base+1.018,.173,'light',16,.123)
    g.z(x,0,base+.815,base+.931,.166,'brass',18)
    g.rod((x-.16,0,11.042),(x+.184,0,11.042),.119,'brass',24)
    instruments(g)
    for t in (-1,1):
        y=t*1.085
        g.z(x-.126,y,base,base+.086,.221,'paint')
        g.z(x-.126,y,base+.085,base+.94,.147,'brass',16,.087)
        q=Vector((x-.126,y,11.116))
        g.rod(q-AX*.119,q+AX*.119,.241,'brass',64)
        g.rod(q+AX*.116,q+AX*.136,.211,'ivory',24)
        g.rod(q+AX*.151,q+AX*.151+AZ*.299+AY*(t*.076),.017,'coal',12)
        g.rod(q+AX*.169,q+AX*.169+AZ*.271+AY*(t*.069),.004,'nickel',8)
        for j in range(6):
            a=j*pi/3
            g.z(x-.126+.177*cos(a),y+.177*sin(a),base+.085,base+.099,.013,'brass',6)
        g.rod(q+AX*.144+AZ*.293+AY*(t*.076),q+AX*.206+AZ*.293+AY*(t*.076),.029,'railwood')
        g.box((-22.711,2.14*t,10.535),(1.146,.716,.982),'steel',bevel=.037)
        g.box((-22.711,2.14*t,11.057),(1.205,.755,.082),'railwood',bevel=.048)
        chart(g,-22.681,2.138*t,11.099,.924,.614)
        for h in (10.348,10.592,10.838):
            g.box((-22.716,t*1.773,h),(.974,.044,.209),'paint')
            g.box((-22.712,t*1.715,h),(.236,.064,.039),'brass')
        g.box((-23.773,t*1.273,11.946),(1.036,.16,.086),'opal')
        g.box((-23.773,t*1.273,12.007),(1.106,.211,.048),'steel')
        for xx in (-24.336,-23.211):
            g.box((xx,t*1.273,11.979),(.105,.234,.146),'steel')
        g.box((-22.508,2.668*t,11.731),(.382,.124,.161),'ivory')
        g.box((-22.508,2.579*t,11.731),(.319,.073,.122),'opal')
    g.z(-24.674,0,base,11.063,.189,'railwood')
    g.z(-24.674,0,11.06,11.253,.237,'brass',24,.202)
    g.z(-24.674,0,11.253,11.275,.171,'lens')
    g.ring((-24.674,0,11.277),AZ,.187,.019,'brass')

def director(g):
    x=-21.82
    for z1,z2,r,m in ((12.27,12.45,1.127,'gray'),(12.45,12.566,1.071,'steel'),
                      (12.561,12.682,1.112,'light'),(12.68,13.995,1.071,'gray'),
                      (13.991,14.061,1.094,'light')):
        g.z(x,0,z1,z2,r,m,40)
    for j in range(24):
        a=j*pi/12
        g.z(x+1.063*cos(a),1.063*sin(a),12.435,12.481,.031,'edge',6)
    g.box((x-.40,0,13.546),(1.23,2.901,.901),'gray',bevel=.137)
    g.box((x-.399,0,13.976),(1.278,2.967,.095),'light',bevel=.147)
    for t in (-1,1):
        y=t*1.26
        g.box((x-.999,y,13.613),(.136,.287,.642),'paint',bevel=.03)
        g.box((x-1.071,y,13.731),(.042,.211,.149),'lens')
        g.box((x-1.102,y,13.829),(.142,.261,.033),'edge')
        g.box((x-.195,t*1.436,13.487),(.492,.052,.51),'light')
        for j in range(5):
            g.box((x-.195,t*1.47,13.361+.062*j),(.398,.073,.019),'steel')
        for j in range(4):
            g.z(x-.88+.23*j,t*1.381,14.019,14.046,.021,'edge',6)
    for y in (-.705,-.27,.27,.705):
        g.box((x-1.055,y,13.434),(.091,.311,.993),'paint',bevel=.037)
        g.box((x-1.105,y,13.725),(.023,.245,.172),'coal')
        g.box((x-1.148,y,13.831),(.165,.296,.054),'light')
    g.z(x,0,14.033,14.194,.49,'steel',24)
    g.z(x,0,14.167,14.252,.473,'edge',24)
    g.box((x,0,14.497),(.784,.806,.598),'gray',bevel=.091)
    g.box((x,0,14.793),(.815,.828,.062),'light',bevel=.089)
    for t in (-1,1):
        g.rod((x,0,14.524),(x,1.895*t,14.524),.136,'gray',18,.101)
        for y,r in ((.405,.169),(.64,.143),(1.406,.135),(1.806,.151)):
            g.rod((x,y*t,14.524),(x,(y+.062)*t,14.524),r,'edge',16)
        g.box((x,t*1.851,14.522),(.289,.244,.31),'paint',bevel=.044)
        g.rod((x-.14,t*1.851,14.522),(x-.201,t*1.851,14.522),.099,'lens',18)
        g.box((x-.202,t*1.851,14.64),(.161,.238,.027),'gray')
        g.box((-23.476,1.783*t,12.302),(.977,.628,.108),'gray',bevel=.084)
        g.box((-23.476,1.783*t,12.394),(.835,.498,.089),'light',bevel=.073)
        for u in (-1,1):
            g.box((-23.476+.27*u,1.56*t,12.421),(.094,.122,.121),'steel')
        g.run([(-23.57,t*1.817,12.433),(-23.57,t*1.817,12.516),(-23.368,t*1.817,12.516),(-23.368,t*1.817,12.433)],.019,'edge',7)
    g.box((-23.347,0,12.374),(1.079,1.051,.216),'light',bevel=.106)
    optical(g,-23.431,0,12.463)
    for t in (-1,1):
        g.z(-24.564,t*.677,12.266,12.472,.149,'steel')
        g.z(-24.564,t*.677,12.47,12.529,.196,'light')
    # Low rain gutter follows the rounded forward brow.
    arc=nose(-23.2,2.536,2.818,31)
    g.run([(u,v,12.279) for u,v in arc],.027,'light',7)
    for u,v in arc[1::2]:
        g.rod((u,v,12.259),(u-.057*max(0,(-23.2-u)/2.538),v*1.02,12.044),.021,'edge',7)

def horn(g,x,z,r):
    # Hollow flared radar horn with a recessed throat and rolled lip, facing forward.
    y=0
    g.rod((x+.277,y,z),(x,y,z),.078,'light',14)
    g.rod((x+.261,y,z),(x+.34,y,z),.116,'steel',16)
    n=26
    pts=[]
    for dx,rad in ((0,.081),(-.149,r*.45),(-.561,r),(-.561,r-.024),(-.149,r*.45-.022),(0,.055)):
        pts.extend([(x+dx,y+rad*cos(i*2*pi/n),z+rad*sin(i*2*pi/n)) for i in range(n)])
    for j,m in enumerate(('light','gray','edge','steel','coal','steel')):
        a,b=j*n,(j+1)%6*n
        fs=[(a+i,b+i,b+(i+1)%n,a+(i+1)%n) for i in range(n)]
        if j==0:
            g.add(pts,fs,m,n)
            off=len(g.verts)-len(pts)
        else:
            g.faces.extend(tuple(off+k for k in face) for face in fs)
            g.indices.extend([g.local.setdefault(m,len(g.local))]*len(fs))
            g.smooth.extend([True]*n)
    g.ring((x-.557,y,z),AX,r,.019,'light',26,5)

def mast(g):
    # Two forward struts converge on a reinforced masthead.
    for t in (-1,1):
        g.z(-18.934,t*1.508,10.031,10.224,.251,'paint',18)
        a=Vector((-18.934,t*1.508,10.084))
        b=Vector((-18.133,t*.67,15.706))
        g.rod(a,b,.147,'gray',16,.096)
        c=Vector((-15.569,t*1.62,5.116))
        e=Vector((-16.526,t*.49,15.715))
        g.z(c.x,c.y,5.105,5.303,.261,'steel')
        g.rod(c,e,.149,'gray',16,.1)
        for p,q in ((a,b),(c,e)):
            for u in (.023,.467,.611,.968):
                g.rod(p.lerp(q,u),p.lerp(q,u+.011),.161-.047*u,'light',12)
        g.rod(a.lerp(b,.579),c.lerp(e,.761),.075,'paint',10)
        g.rod(a.lerp(b,.579),e,.043,'light',8)
        g.rod(c.lerp(e,.761),b,.043,'light',8)
    g.z(-16.596,0,10.02,15.914,.134,'gray',16,.116)
    g.box((-17.478,0,13.346),(2.062,2.101,.131),'paint',bevel=.243)
    g.box((-17.478,0,13.438),(2.051,2.081,.069),'gray',bevel=.218)
    for t in (-1,1):
        g.rail([(-18.38,t*.741),(-18.153,t*.971),(-16.725,t*.971),(-16.544,t*.778)],13.464,.645)
    g.box((-17.539,0,15.693),(2.538,2.148,.159),'paint',bevel=.226)
    g.box((-17.539,0,15.793),(2.557,2.161,.081),'light',bevel=.235)
    g.box((-17.539,0,15.841),(2.401,2.003,.036),'steel',bevel=.237)
    for t in (-1,1):
        g.rail([(-18.674,t*.726),(-18.443,t*.998),(-16.64,t*.998),(-16.389,t*.793)],15.838,.737)
        g.rod((-18.135,t*.754,15.743),(-18.284,t*.825,14.999),.036,'edge',8)
        g.rod((-17.546,t*.94,15.683),(-18.284,t*.825,14.999),.036,'light',8)
    g.ladder(-16.198,0,10.074,15.983,0,.41)
    for h in (10.286,11.952,13.325,14.655,15.716):
        for t in (-1,1):
            g.rod((-16.588,0,h),(-16.198,t*.205,h),.024,'paint',6)
    g.z(-18.09,0,15.847,16.044,.42,'gray',24)
    g.z(-18.09,0,16.04,16.135,.351,'light',24)
    g.z(-18.09,0,16.129,16.229,.301,'paint',24)
    g.z(-17.754,0,16.145,17.314,.064,'gray',12)
    g.z(-18.244,0,16.161,16.589,.083,'gray',12)
    g.rod((-18.277,0,16.246),(-17.731,0,16.246),.089,'light',10)
    horn(g,-18.484,16.574,.262)
    horn(g,-17.995,17.308,.263)
    # Spar, light platform and antenna yards.
    a=Vector((-16.596,0,15.803))
    b=Vector((-16.411,0,24.772))
    def at(z):
        return a.lerp(b,(z-a.z)/(b.z-a.z))
    g.rod(a,at(20.386),.109,'gray',14,.073)
    g.rod(at(20.37),b,.074,'gray',14,.044)
    for h in (16.361,17.397,18.822,19.551,20.302,21.313,22.736,23.717,24.476):
        r=.118 if h<20 else .086
        g.rod(at(h-.067),at(h+.067),r,'light',12)
    for t in (-1,1):
        for h,L,x,r in ((19.55,2.90,-16.51,.058),(23.72,1.52,-16.42,.040)):
            tip=Vector((x,t*L,h))
            g.rod((x,0,h),tip,r,'light',12,r*.59)
            g.rod((x,0,h-.872 if h>20 else h-.416),(x,t*L*.794,h),r*.61,'paint',8)
            g.rod(at(h+.559),tip,.012,'cable',6)
            for u in (.435,.72,.948,1):
                q=Vector((x,L*t*u,h))
                g.ring(q,AY,r*.98,.016,'edge',9,5)
                g.ring(q-AZ*.099,AX,.055,.012,'coal',8,5)
        for j in range(4):
            p=Vector((-16.51,t*(1.372+.437*j),19.445))
            q=Vector((-17.412+.041*j,t*(2.118+.192*j),11.002))
            g.rod(p,q,.009,'cable',5)
            g.rod(p+AY*(t*.047),q+AY*(t*.044),.007,'canvas',5)
            g.box((q.x,q.y,10.635),(.054,.063,.798),'light')
        g.box((-17.371,t*2.421,10.315),(.181,.879,.102),'paint')
        g.rod((-17.371,t*2.014,10.337),(-17.371,t*2.014,10.052),.046,'light',8)
        g.rod((-17.371,t*2.836,10.337),(-17.371,t*2.836,10.052),.046,'light',8)
        g.rod((-17.352,t*2.035,10.962),(-17.352,t*2.845,10.962),.031,'railwood',8)
    for h in (17.917,21.09):
        x=at(h).x
        g.box((x-.341,0,h),(.861,.604,.085),'gray',bevel=.117)
        for t in (-1,1):
            g.rod((x,0,h-.519),(x-.63,t*.213,h-.024),.029,'light',7)
    # Forward lamp and a mesh-front antenna.
    g.z(-17.057,0,17.956,18.057,.124,'steel')
    g.z(-17.057,0,18.055,18.296,.091,'opal')
    g.z(-17.057,0,18.294,18.346,.122,'gray')
    g.box((-16.822,0,20.611),(.277,.521,.919),'steel',bevel=.064)
    for t in (-1,1):
        g.rod((-17.075,.396*t,20.221),(-17.075,.396*t,21.259),.026,'light',7)
        g.rod((-17.074,.397*t,20.251),(-16.475,0,20.231),.031,'paint',7)
    for j in range(10):
        g.rod((-17.087,-.392,20.233+j*.111),(-17.087,.392,20.233+j*.111),.012,'edge',6)
    for j in range(7):
        g.rod((-17.087,-.343+j*.114,20.233),(-17.087,-.343+j*.114,21.233),.012,'edge',6)
    g.rod(at(21.843),(-14.669,0,22.561),.043,'gray',9,.022)
    g.rod(at(22.951),(-14.669,0,22.561),.01,'cable',6)
    g.rod(at(22.219),(-17.417,0,23.177),.03,'light',8)
    g.rod(at(22.713),(-17.417,0,23.177),.017,'coal',7)
    g.z(-16.412,0,24.719,24.853,.113,'steel')
    g.z(-16.412,0,24.851,24.93,.096,'opal')
    g.z(-16.412,0,24.93,24.975,.121,'paint')
    for i in range(21):
        h=15.989+i*.283
        x=at(h).x
        g.rod((x,-.19,h),(x,.19,h),.016,'light',6)

def build():
    materials={m:paint(m) for m in FINISHES}
    materials['enamel'],materials['plot']=plateart()
    surface_finishes(materials)
    out=[]
    gl=Mesh(materials)
    for tag,fn in (('Deckhouse',deckhouse),('Wheelhouse',wheelhouse),('Helm',controls),('Rangefinder',director),('Foremast',mast)):
        g=Mesh(materials)
        if fn==wheelhouse:
            fn(g,gl)
        else:
            fn(g)
        out.append(g.finish(tag))
    out.append(gl.finish('Glass'))
    out.extend((helm(materials),indicator(materials),seat(materials,'Helm',-22.948,0,10.046,11.707)))
    for sign,label in ((1,'P'),(-1,'S')):
        out.extend((door(materials,sign,True),door(materials,sign,False),
                    seat(materials,'Wing_'+label,-23.948,-sign*1.94,10.046,11.683),
                    seat(materials,'Cabin_'+label,-22.606,-sign*.83,5.204,6.445)))
    return out
