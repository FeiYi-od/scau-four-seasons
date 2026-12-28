# SPDX-License-Identifier: GPL-3.0-only
# -*- coding: utf-8 -*-
"""Front carrier and detachable helmet. Metres, +Y forward, +Z up."""
from math import cos, sin, sqrt, pi, radians
from mathutils import Vector as V
import os
import bpy

X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
TAU = 2*pi
M = {}


def _palette():
    M.clear()
    for name,h,r,m in [
        ('Hull',    '1d2b48', .37,.03), ('Rim',     '293a5b',.32,.05),
        ('Joint',   '0e172b', .47,0),   ('Inner',   '18243c',.50,0),
        ('Runner',  '202d46', .44,0),   ('Mount',   '111a2a',.36,.22),
        ('Recess',  '080f19', .57,0),   ('Steel',   'a5b3bd',.29,.74),
        ('Tag',     'e1e9d9', .37,.04), ('TagEdge', '7d9fa1',.32,.23),
        ('Ink',     '125469', .45,0),   ('Stripe',  '218196',.43,0),
        ('Warning', 'f1c457', .49,0),   ('Red',     'b14421',.48,0),
        ('Shell',   '74827c', .36,.05), ('Crest',   '728079',.33,.05),
        ('Sill',    '53605c', .39,.04), ('Seal',    '2b3738',.50,0),
        ('Foam',    '1c2529', .70,0),   ('Textile', '2b3539',.86,0),
        ('Label',   'd0e1e4', .40,.02), ('Letter',  '485859',.54,0),
        ('Webbing', '222a2f', .76,0),   ('Buckle',  '171f24',.43,0),
        ('Release', 'ca512c', .42,0),   ('Stitch',  '475055',.77,0),
    ]:
        mat=bpy.data.materials.new('Carrier.'+name)
        def lin(x):
            v=int(x,16)/255.
            return v/12.92 if v < .04045 else ((v+.055)/1.055)**2.4
        mat.diffuse_color=(*[lin(h[i:i+2]) for i in [0,2,4]],1)
        mat.roughness=r
        mat.metallic=m
        mat.use_nodes=True
        shader=mat.node_tree.nodes.get('Principled BSDF')
        for key,value in [('Base Color',mat.diffuse_color),('Metallic',m),('Roughness',r)]:
            shader.inputs[key].default_value=value
        M[name]=mat


def _empty(name,parent,location,angle=0):
    ob=bpy.data.objects.new(name,None)
    (parent.users_collection[0] if parent.users_collection else bpy.context.collection).objects.link(ob)
    ob.parent=parent
    ob.empty_display_type='PLAIN_AXES'
    ob.empty_display_size=.038
    ob.location=location
    ob.rotation_euler[2]=angle
    return ob


class _Parts:
    """Batch disconnected components with local smooth shading and hard edge splits."""
    def __init__(self, name, parent):
        self.name=name
        self.parent=parent
        self.v=[]
        self.f=[]
        self.ids=[]
        self.mats=[]

    def face(self,indices,material):
        if material not in self.mats:
            self.mats.append(material)
        self.f.append(tuple(indices))
        self.ids.append(self.mats.index(material))

    def points(self,pts):
        offset=len(self.v)
        self.v.extend([tuple(v) for v in pts])
        return list(range(offset,len(self.v)))

    def join(self,a,b,mat):
        n=len(a)
        for i in range(n):
            j=(i+1)%n
            if a[i]==a[j]:
                self.face((a[i],b[j],b[i]),mat)
            elif b[i]==b[j]:
                self.face((a[i],a[j],b[i]),mat)
            else:
                self.face((a[i],a[j],b[j],b[i]),mat)

    def loft(self,rings,mat,caps=True,loop=False):
        # The loops wind anticlockwise as seen from the upper end.
        rows=[self.points(r) for r in rings]
        for i,(a,b) in enumerate(zip(rows,rows[1:]+([rows[0]] if loop else []))):
            self.join(a,b,mat if isinstance(mat,str) else mat[i])
        if caps and not loop:
            self.face(rows[0][::-1],mat if isinstance(mat,str) else mat[0])
            self.face(rows[-1],mat if isinstance(mat,str) else mat[-1])
        return rows

    def box(self,c,w,h,t,r,m,u=X,v=Y,b=.001,n=4):
        normal=u.cross(v)
        c=V(c)
        bevel=min(b,r*.91,t*.47)
        if bevel>0:
            prof=[(bevel,-t/2),(.28*bevel,-t/2+.28*bevel),(0,-t/2+bevel),
                  (0,t/2-bevel),(.28*bevel,t/2-.28*bevel),(bevel,t/2)]
        else:
            prof=[(0,-t/2),(0,t/2)]
        rings=[[c+u*x+v*y+normal*z for x,y in _rect(w-2*d,h-2*d,r-d,n)]
               for d,z in prof]
        self.loft(rings,m)

    def bolt(self,c,axis,rad,prof,m,n=16):
        u=(Y if abs(axis.y)<.90 else X).cross(axis).normalized()
        v=axis.cross(u)
        self.loft([[V(c)+axis*z+rad*k*(u*cos(TAU*i/n)+v*sin(TAU*i/n))
                    for i in range(n)] for k,z in prof],m)

    def patch(self,fun,w,h,r,m,n=5,steps=7):
        # Mapped oblong with enough vertices along its long edges to follow the crown.
        shape=_rect(w,h,r,n,steps)
        yset=sorted(set(round(y,8) for x,y in shape))
        rows=[]
        for y in yset:
            dx=max(x for x,t in shape if abs(t-y)<.0000001)
            rows.append(self.points([fun(dx*f,y) for f in (-1,-.5,0,.5,1)]))
        for a,b in zip(rows,rows[1:]):
            for i in range(len(a)-1):
                self.face([a[i],a[i+1],b[i+1],b[i]],m)

    def ink(self,word,w,h,fun,m):
        fnt=bpy.data.curves.new('CarrierGlyphs','FONT')
        fnt.font=_font()
        fnt.body=word
        fnt.resolution_u=3
        fnt.space_character=1.05
        obj=bpy.data.objects.new('CarrierGlyphs',fnt)
        bpy.context.collection.objects.link(obj)
        try:
            evaluated=obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
            me=evaluated.to_mesh()
            me.calc_loop_triangles()
            xy=[p.co.xy for p in me.vertices]
            xmin,xmax=min(p.x for p in xy),max(p.x for p in xy)
            ymin,ymax=min(p.y for p in xy),max(p.y for p in xy)
            inds=self.points([fun(w*((p.x-xmin)/(xmax-xmin)-.5),h*((p.y-ymin)/(ymax-ymin)-.5)) for p in xy])
            for face in me.loop_triangles:
                self.face([inds[i] for i in face.vertices],m)
            evaluated.to_mesh_clear()
        finally:
            bpy.data.objects.remove(obj,do_unlink=True)
            bpy.data.curves.remove(fnt)

    def finish(self):
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.v,[],self.f)
        for k in self.mats:
            mesh.materials.append(M[k])
        mesh.polygons.foreach_set('material_index',self.ids)
        mesh.polygons.foreach_set('use_smooth',[True]*len(self.f))
        mesh.update()
        mesh.set_sharp_from_angle(angle=radians(43))
        obj=bpy.data.objects.new(self.name,mesh)
        self.parent.users_collection[0].objects.link(obj)
        obj.parent=self.parent
        return obj


def _font():
    for filename in ('C:/Windows/Fonts/Dengb.ttf','C:/Windows/Fonts/simhei.ttf',
                     'C:/Windows/Fonts/msyhbd.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'):
        if os.path.isfile(filename):
            return bpy.data.fonts.load(filename,check_existing=True)
    raise RuntimeError('Install a Chinese font for the helmet and basket labels.')


def _rect(w,h,r,n=5,steps=1):
    pts=[]
    r=min(r,.499*w,.499*h)
    for j,(dx,dy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        x,y=dx*(w/2-r),dy*(h/2-r)
        for i in range(n+1):
            a=(j+i/n)*pi/2
            pts.append((x+r*cos(a),y+r*sin(a)))
        if j in (1,3):
            pts.extend([(dx*w/2,y*(1-2*i/steps)) for i in range(1,steps)])
    return pts


def _ease(a,b,v):
    t=min(1,max(0,(v-a)/(b-a)))
    return t*t*(3-2*t)


def _outline():
    # Raised shoulders meet a flat back with a pair of short radiused corners.
    path=[(0,.425),(.078,.425)]
    def curve(ctrl,ctrl2,end,n):
        p=path[-1]
        for i in range(n):
            t=(i+1)/n
            s=1-t
            path.append(tuple(s**3*p[j]+3*s*s*t*ctrl[j]+3*s*t*t*ctrl2[j]+t**3*end[j] for j in (0,1)))
    curve((.082,.425),(.085,.427),(.088,.430),4)
    path.append((.142,.491))
    curve((.170,.522),(.1825,.566),(.1825,.604),9)
    curve((.1825,.675),(.146,.717),(.099,.738),10)
    curve((.070,.751),(.040,.754),(0,.754),6)
    return path+[(-x,y) for x,y in path[-2:0:-1]]


def _top(y):
    return .773+.013*_ease(.565,.425,y)+.003*_ease(.63,.754,y)


def _bin(frame):
    part=_Parts('Basket | flared tub and return lip',frame)
    outline=_outline()
    # Cross-section of the entire tub, including rolled mouth, underside and inner floor.
    # Distances are in millimetres. Heights tagged 'r' follow the sloping upper edge.
    sections=[
        (44,42,595,'Joint'),(40,38,595,'Hull'),(36,34,596,'Hull'),(33,31,598,'Hull'),
        (31,29,602,'Hull'),(30,28,609,'Hull'),(29,27,613,'Joint'),(28,26,615,'Hull'),
        (27,25,616,'Hull'),(25,23,622,'Hull'),(20,18,651,'Hull'),
        (11,11,'r-29','Hull'),(10,10,'r-24','Hull'),(9,9,'r-22','Joint'),
        (7,7,'r-21','Joint'),(5,5,'r-20','Rim'),(4,4,'r-18','Hull'),
        (2,2,'r-10','Hull'),(.6,.6,'r-8','Rim'),(0,0,'r-5','Rim'),
        (0,0,'r-3','Rim'),(1,1,'r-1','Rim'),(3,3,'r0','Rim'),
        (5,5,'r0','Rim'),(6,6,'r-1','Joint'),(6.5,6.5,'r-2','Joint'),
        (8,8,'r-2','Rim'),(9,9,'r-1','Rim'),(10,10,'r0','Rim'),
        (14,13,'r0','Rim'),(16,15,'r-1','Rim'),(17,16,'r-3','Inner'),
        (17,16,'r-8','Inner'),(16,15,'r-13','Inner'),(16,15,'r-22','Inner'),
        (25,23,649,'Inner'),(30,28,624,'Inner'),(31,29,620,'Inner'),
        (35,33,614,'Inner'),(41,39,611,'Inner'),(47,45,611,'Runner')]
    rings=[]
    for a,b,z,mat in sections:
        rings.append([(x*(1-a/.1825*.001),.596+(y-.596)*(1-b/.165*.001),
                       _top(y)+int(z[1:])*.001 if isinstance(z,str) else z*.001) for x,y in outline])
    part.loft(rings,[p[-1] for p in sections])
    part.finish()

    part=_Parts('Basket | rubber cradle and reinforcement',frame)
    for i in range(-4,5):
        l=.186-.075*abs(i/4)**2
        part.box((i*.027,.595,.612),.011,l,.005,.005,'Runner',b=.0017,n=3)
        part.box((i*.027,.595,.595),.013,l,.006,.005,'Mount',b=.0015,n=3)
    for s in (-1,1):
        part.box((s*.078,.596,.616),.032,.127,.008,.012,'Joint',b=.002,n=5)
        for j in range(-4,5):
            part.box((s*.078,.596+.012*j,.620),.027,.004,.0017,.0019,'Runner',b=.0006,n=2)
    # Moulded external ribs run into the lower skirt with the same draft as the tub.
    for s in (-1,1):
        for k in [0,1]:
            loops=[]
            for t,scale in [(0,.4),(.015,.76),(.04,1),(.90,1),(.975,.67),(1,.24)]:
                z=.617+.135*t
                a=(.010+(.026-.010)*(1-t)**1.21)
                b=(.010+(.024-.010)*(1-t)**1.21)
                if k==0:
                    cx,cy=.057,.7495
                    normal=V((s*.172,.985,0))
                else:
                    cx,cy=.1818,.617
                    normal=V((s*.997,.073,0))
                center=V((s*cx*(1-a/.1825),.596+(cy-.596)*(1-b/.165),z))-.001*normal
                u=normal.cross(Z)
                loops.append([center+u*x+normal*y for x,y in _rect(.017*scale,.010*scale,.004*scale,3)])
            part.loft(loops,'Hull')
    part.finish()

    mount=_Parts('Basket | twin steel stays',frame)
    for s in (-1,1):
        mount.box((s*.055,.410,.700),.029,.090,.106,.011,'Mount',b=.004)
        mount.box((s*.055,.409,.639),.022,.099,.026,.009,'Joint',
                  X,V((0,.866,-.50)).normalized(),.003)
        mount.box((s*.053,.458,.718),.034,.118,.012,.010,'Mount',-X,Z,.002)
        for z in (.687,.752):
            c=(s*.053,.464,z)
            mount.bolt(c,Y,.009,[(1,-.001),(1,.002),(.86,.003)],'Joint')
            mount.bolt(c,Y,.0062,[(1,.001),(1,.0047),(.85,.0055)],'Steel',8)
            mount.bolt(c,Y,.0026,[(1,.0045),(1,.0058)],'Mount',6)
    mount.box((0,.448,.718),.161,.124,.017,.015,'Inner',-X,Z,.002)
    mount.box((0,.454,.738),.052,.074,.018,.010,'Mount',-X,Z,.003)
    mount.finish()

    # Twin-bolt registration plate angled up and forward into the tub.
    tag=_Parts('Basket | blue whale demonstrator plate',frame)
    u=-X
    v=V((0,-.40,.9165)).normalized()
    normal=u.cross(v)
    c=V((0,.463,.792))
    tag.box(c-v*.011-normal*.013,.047,.039,.023,.007,'Mount',u,v,.002)
    tag.box(c,.136,.067,.004,.005,'TagEdge',u,v,.001)
    tag.box(c+normal*.002,.133,.064,.001,.004,'Tag',u,v,.0003)
    tag.box(c+normal*.0027,.129,.060,.0007,.003,'Ink',u,v,.0001)
    tag.box(c+normal*.0032,.126,.057,.0007,.002,'Tag',u,v,.0001)
    # The curved registration artwork and module matrix are supplied by build.py.
    for s in (-1,1):
        p=c+u*s*.013-v*.026
        tag.bolt(p,normal,.0052,[(1,.0033),(1,.005),(.90,.006),(.60,.007)],'Steel')
        tag.bolt(p,normal,.002,[(1,.006),(1,.0072)],'Mount',6)
    tag.finish()

    warning=_Parts('Basket | load warning',frame)
    def mark(x,y,z=.00025):
        return V((.1724-x-2.91*y*y,.604-y,.773+z))
    warning.patch(mark,.011,.066,.001,'Warning',3,14)
    for y,txt in [(.020,'请勿'),(-.020,'载人')]:
        warning.ink(txt,.016,.007,lambda a,b:mark(-b,a+y,.00039),'Red')
    for d in (-.0023,.0023):
        pts=[(0,.003),(.004,0),(.004,-.002),(0,.0006),(-.004,-.002),(-.004,0)]
        warning.face(warning.points([mark(x,y+d,.00042) for x,y in pts][::-1]),'Joint')
    warning.finish()


def _crown(x,y):
    d=abs(x)
    z=.038+.103*max(0,1-(d/.121)**2-(y/.139)**2)**.455
    # Paired, aft-tapering recesses with a short steep inner wall and broad outer return.
    cut=_ease(-.068,.063,y)*_ease(.084,.063,y)
    z-=.0115*_ease(.046,.0505,d)*_ease(.084,.051,d)*cut
    # A moulded raised land underneath the instructions, with a narrow perimeter bevel.
    dr=sqrt(max(0,d-.006)**2+max(0,abs(y+.012)-.036)**2)
    z+=.0039*_ease(.016,.009,dr)
    return z


def _hat(helmet):
    part=_Parts('Helmet | pressed dome and co-moulded lining',helmet)
    # Longitudinal dome patches concentrate vertices around the moulded vents.
    samples=[0,6,10,13,15,17,19,21,23,26,32,39,43,45,46,47.4,49.3,50.5,
             52.8,57,64,71,77,83,89,95,101,106,110,114,117,119,120.5,121]
    xs=[-i*.001 for i in samples[:0:-1]]+[i*.001 for i in samples]
    angles=sorted(set(range(-90,91,5))|{-29,-27,-26,-24,-22,-18,11,13,14,16,17,27,28,29,31,32,33,34,36,37,38,39})
    rows=[]
    for i,a in enumerate(angles):
        row=[]
        for j,x in enumerate(xs):
            if i>0 and j in (0,len(xs)-1):
                row.append(rows[0][j])
                continue
            y=.139*sqrt(max(0,1-(x/.121)**2))*sin(radians(a))
            row+=part.points([(x,y,_crown(x,y))])
        rows.append(row)
    for i,(a,b) in enumerate(zip(rows,rows[1:])):
        for j in range(len(a)-1):
            face=list(dict.fromkeys((a[j],a[j+1],b[j+1],b[j])))
            d=abs((xs[j]+xs[j+1])/2)
            mat='Shell'
            if .0474<=d<.0505 and -13<=angles[i]<29:
                mat='Sill'
            part.face(face,mat)

    # The open bottom is a continuation of the dome.  Carry the same perimeter
    # through a flared brow, rolled seal and narrowed EPS liner back inside.
    last=rows[0]+rows[-1][-2:0:-1]
    rim=[(part.v[idx][0],part.v[idx][1]) for idx in last]
    def skirt(x,y,t,shrink=0,h=0):
        a=_ease(.26,.95,y/.139)
        back=_ease(.05,-.97,y/.139)
        lip=.016*a*(t*t*(3-2*t))
        floor=-.058+.087*a-.013*back
        return V((x*(1+.011*sin(t*pi)-.037*t*t-shrink/.121),
                  y*(1+.012*sin(t*pi)-.038*t*t-shrink/.139)+lip,
                  .038+t*(floor-.038)+h))
    # Starting on the dome, these rings travel down, so join with the opposite winding.
    for t,shrink,h,mat in [
        (.095,0,0,'Shell'),(.24,0,0,'Shell'),(.42,0,0,'Shell'),
        (.62,.0003,0,'Shell'),(.76,.0005,0,'Shell'),(.86,.0005,0,'Shell'),
        (.92,.0002,0,'Shell'),(.96,0,0,'Shell'),(1,0,0,'Shell'),
        (1,.0007,-.0016,'Shell'),(1,.002,-.0028,'Sill'),(1,.0026,-.0033,'Seal'),
        (1,.0014,-.0043,'Seal'),(1,.0011,-.006,'Seal'),(1,.0025,-.008,'Seal'),
        (1,.005,-.009,'Seal'),(1,.01,-.009,'Foam'),(1,.014,-.007,'Foam'),
        (1,.017,-.004,'Foam'),(1,.019,0,'Textile'),(.96,.021,0,'Textile'),
        (.9,.022,.001,'Textile'),(.72,.0225,.002,'Textile'),(.65,.022,.003,'Textile'),
        (.61,.019,.003,'Foam'),(.56,.019,.003,'Foam'),(.52,.021,.003,'Foam'),
        (.27,.021,.002,'Foam'),(0,.021,0,'Foam')]:
        ring=part.points([skirt(x,y,t,shrink,h) for x,y in rim])
        part.join(ring,last,mat)
        last=ring
    for j in range(1,11):
        a=pi*j/22
        ring=part.points([(x*(1-.021/.121)*cos(a),y*(1-.021/.139)*cos(a),.038+.081*sin(a)) for x,y in rim])
        part.join(ring,last,'Foam')
        last=ring
    point=part.points([(0,0,.119)])
    part.join(point*len(last),last,'Foam')
    part.finish()

    trim=_Parts('Helmet | crown graphics',helmet)
    def label(x,y,d=.0006):
        return V((x,y,_crown(x,y)+d))
    trim.patch(lambda x,y:label(x,y-.012),.024,.091,.01175,'Label',6,21)
    trim.ink('戴盔通电',.074,.0163,
             lambda x,y:label(-y,x-.012,.0011),'Letter')
    # Follow the rolled forehead down with three individually bent chevrons.
    for t in (.043,.055,.067):
        for side in (-1,1):
            rows=[]
            for j in range(5):
                x=.0115*side*j/4
                y=t+.0073*(1-j/4)
                rows.append(trim.points([label(x,y+dy,.00062) for dy in (-.0023,.0023)]))
            for a,b in zip(rows,rows[1:]):
                face=[a[0],b[0],b[1],a[1]]
                trim.face(face if side>0 else face[::-1],'Label')
    trim.finish()

    fittings=_Parts('Helmet | pivot rivets, rear band and cheek pads',helmet)
    # Metal pivots above the cheek pads.
    for s in (-1,1):
        n=X*s
        c=V((.1187*s,.001,-.024))
        fittings.bolt(c,n,.0103,[(.90,-.002),(1,.001),(.89,.0028)],'Sill',24)
        fittings.bolt(c,n,.0073,[(1,.002),(1,.0032),(.81,.004)],'Seal',20)
        fittings.bolt(c,n,.0039,[(1,.0036),(1,.0042),(.78,.0049)],'Steel',16)
        fittings.bolt(c,n,.00165,[(1,.0046),(1,.005)],'Seal',6)
        # Padded liner stays with the shell when straps are hidden.
        fittings.box((s*.093,-.008,-.012),.078,.061,.011,.024,'Textile',Y*s,Z,.005,5)
        fittings.box((s*.093,.007,-.030),.035,.016,.012,.006,'Foam',Y*s,Z,.003,4)
    # Two curved shallow seams around the rear shell and a reflectance patch.
    def nape(x,h,t=.827,d=.0007):
        y=-.139*sqrt(max(0,1-(x/.121)**2))
        p=skirt(x,y,t-h/.109)
        p.y-=d
        return p
    for j in (-1,1):
        band=[]
        for i in range(-20,21):
            x=i*.0045
            band.append(fittings.points([nape(x,h+.004*(i/20)**2,.802+j*.029,.00065)
                                         for h in (-.00069,.00069)]))
        for a,b in zip(band,band[1:]):
            fittings.face([a[0],b[0],b[1],a[1]],'Sill')
    for space,mat,d in [(.013,'Seal',.00075),(.010,'Label',.00115)]:
        panel=[]
        for i in range(-10,11):
            x=i*.0031
            h=space*.5*sqrt(1-(max(0,abs(i)-8)/2.1)**2)
            panel.append(fittings.points([nape(x,z,.666,d) for z in (-h,h)]))
        for a,b in zip(panel,panel[1:]):
            fittings.face([a[0],b[0],b[1],a[1]],mat)
    fittings.finish()


def _strap(chin):
    part=_Parts('Helmet | split adjustable chin webbing',chin)
    for s in (-1,1):
        def ribbon(points,w=.017):
            points=[V((s*x,y,z)) for x,y,z in points]
            loops=[]
            for i,p in enumerate(points):
                f=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
                front=(Y-f.dot(Y)*f).normalized()
                thickness=f.cross(front)
                loops.append([p+front*x+thickness*y for x,y in _rect(w,.003,.0012,2)])
            part.loft(loops,'Webbing')
        ribbon([(.096,-.055,-.031),(.093,-.049,-.055),(.084,-.033,-.076),
                (.078,-.018,-.089),(.074,.008,-.100)],.014)
        ribbon([(.096,.043,.005),(.092,.041,-.040),(.087,.033,-.063),
                (.079,.022,-.084),(.074,.012,-.097),(.068,.010,-.111),
                (.055,.011,-.124),(.045,.014,-.130),(.028,.017,-.135),
                (.008,.018,-.137)])
        part.box((s*.074,.012,-.096),.026,.015,.009,.004,'Buckle',Y*s,Z,.001,3)
        part.box((s*.074,.012,-.096),.018,.004,.010,.0018,'Stitch',Y*s,Z,.0008,3)
    part.box((0,.018,-.137),.042,.024,.013,.005,'Buckle',b=.002)
    part.box((.003,.018,-.142),.019,.019,.005,.004,'Release',b=.001)
    part.box((.003,.018,-.144),.011,.002,.002,.0008,'Red',b=.0003,n=2)
    part.finish()


def build(frame):
    """Create the fixed carrier, a freely poseable helmet, and a separate strap root."""
    _palette()
    _bin(frame)
    helmet=_empty('Helmet',frame,(0,.598,.6955),-pi/2)
    chin=_empty('Chinstrap',helmet,(0,0,0))
    _hat(helmet)
    _strap(chin)
    return helmet,chin
