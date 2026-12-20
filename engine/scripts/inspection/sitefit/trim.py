# SPDX-License-Identifier: MIT
"""Boundary construction shared by a community shopfront, two dorms and the
Xiyuan terraces. The visible top and the support share measured stations.
No changes to the source rooms, no generic walkable proxy over the site."""
from assembly import work_frame,check,Section,read
from section import Field
from pathlib import Path
import numpy as np
import struct,math,random

from landscape_kit import PAVING,COVER
SLAB,BRICK,COPING=[PAVING[key][0] for key in ('path.stone','path.clay','path.edge')]
DRAIN,SOIL,LEAF,PLINTH,ACCENT=range(91,96)
STEP=.002

class Grade:
    def __init__(self,e,survey=None):
        self.h=e.meta['frame']
        self.s=survey if survey is not None else np.fromfile(e.path/'survey.i16','<i2')
        ink=e.tris['ink']
        hits=np.isin(ink[:,3],[4,5,7])|np.all(ink==[181,173,153,0],axis=1)|np.all(ink==[174,170,153,0],axis=1)
        p=e.view.p[hits]
        self.visible=Field(p)
    def raw(self,x,z):
        h=self.h
        u=(x-h['x'])/h['cell'];v=(z-h['z'])/h['cell']
        i,j=int(u),int(v);n=h['cols'];k=i+j*n
        u-=i;v-=j
        a,b,c,d=self.s[[k,k+1,k+n,k+n+1]].astype(float)
        return (a+(b-a)*u+(c-a)*v+max(0,u+v-1)*(a-b-c+d))*.01
    def __call__(self,x,z):
        h=self.raw(x,z)
        _,found=self.visible.ray(x,z)
        take=found[abs(found-h)<.33]
        return max(h,max(take)if len(take)else h)

class Trim:
    def __init__(self,key,name,hosts,origin,source,seed):
        self.key=key;self.origin=np.array(origin)
        self.desc=dict(id=key,name=name,hosts=hosts,origin=origin,source=source)
        self.draw=[];self.instances=[];self.contacts=[];self.rng=random.Random(seed)
    def point(self,p):
        q=np.rint((np.asarray(p)-self.origin)/STEP).astype(int)
        check(np.max(np.abs(q))<32767,'Split the boundary cell '+self.key)
        return q.tolist()
    def tri(self,tri,colour,style,solid=False):
        if np.linalg.norm(np.cross(np.subtract(tri[1],tri[0]),np.subtract(tri[2],tri[0])))<.000001:return
        p=self.point(np.asarray(tri).reshape(-1,3))
        if len(set(tuple(v)for v in p))<3:return
        col=bytes.fromhex(colour)+bytes([style])
        self.draw.append(struct.pack('<9h',*sum(p,[]))+col)
        if solid:
            t=np.round(np.array(tri)*100)/100
            n=np.cross(t[1]-t[0],t[2]-t[0])
            check(abs(n[1])>.0001,('Folded contact',self.key,tri))
            if n[1]<0:t=t[[0,2,1]]
            self.contacts.append(('floor',t))
    def quad(self,q,c,k,solid=False):
        for i in [[0,1,2],[2,3,0]]:self.tri([q[j]for j in i],c,k,solid)
    def side(self,a,b,c='867c69',d=.086):
        low=lambda p:[p[0],p[1]-d,p[2]]
        self.quad([a,b,low(b),low(a)],c,PLINTH)
    def rib(self,sections,layers,solid=True,skirt=.1):
        # Each section is measured across the tread. Join its foot with one
        # closed side strip, never a second plane over the paving.
        for left,right in zip(sections,sections[1:]):
            for i,(material,colour)in enumerate(layers):
                self.quad([left[i],left[i+1],right[i+1],right[i]],colour,material,solid)
            if skirt:
                self.side(left[0],right[0],d=skirt)
                self.side(right[-1],left[-1],d=skirt)
        if skirt:
            for edge in [sections[0],sections[-1]]:
                for a,b in zip(edge,edge[1:]):self.side(a,b,d=skirt)
    def tuft(self,p,size,form="cover.ribbon",hue=0):
        if isinstance(form,str):form=COVER[form]
        check(form in COVER.values() and 0<round(200*size)<=255 and hue in (0,1,2),"Invalid landscape specimen")
        self.instances.append(struct.pack('<3h4B',*self.point(p),round(200*size),form,hue,self.rng.randrange(256)))
    def garden(self,spine,width,bed,depth=.07,low=False,edge=True):
        # Bedded groundcovers. Leave the route between slabs empty. Every
        # planting has a stable order in a separately streamed arrangement.
        rows=[]
        rng=self.rng
        for i,(x,z)in enumerate(spine):
            a,b=spine[max(0,i-1)],spine[min(len(spine)-1,i+1)]
            norm=np.subtract(a,b)[[1,0]]*[-1.,1.]
            norm/=np.linalg.norm(norm)
            r=(width(i/(len(spine)-1))if callable(width)else width)*.5
            marks=[-r,-r+.074,r-.074,r] if edge else [-r,r]
            ends=[]
            for off in marks:
                u,v=[x,z]+norm*off
                ends.append([u,bed(u,v)+depth,v])
            rows.append(ends)
            if i==0:continue
            n=max(1,round(2*r/.42))
            for j in range(n):
                f=(j+rng.uniform(.18,.82))/n
                u,v=([x,z]+norm*((r-.084)*(f*2-1)))*.53+(np.array(a)+norm*((r-.084)*(f*2-1)))*.47
                y=bed(u,v)+depth-.032
                form='cover.sedge' if (j+i)%7==0 else 'cover.ribbon'
                if not low and j==n//2 and i%3==1:form='cover.broad'
                # Preserve the old seed order, root, rotation and bed outlines.
                # Alternate small pale blooms on the low border with shade
                # ferns or clipped clusters inside the deeper planter.
                elif low and (i+2*j)%6==0:form='cover.primrose'
                elif not low and j==0 and i%4==3:form='cover.fern'
                elif not low and j==n//2 and i%3==0:form='cover.hedge'
                size=(.71 if form=='cover.broad' else .36 if low else .485)*rng.uniform(.79,1.21)
                self.tuft([u,y,v],size,form,1 if (i//5+j)%5==1 else 0)
        stone=PAVING['path.edge']
        self.rib(rows,[stone,(SOIL,'544637'),stone] if edge else [(SOIL,'544637')],False,depth+.136)
    def finish(self):
        self.desc.update(faces=len(self.draw),clumps=len(self.instances),contacts=len(self.contacts))
        return self.desc,b''.join(self.draw+self.instances)
    def plan(self,hash):
        data=dict(roadbed=hash,grid=[],roots=[],display=[],contact=[])
        return (self.key,data,dict(triangles=len(self.draw),clumps=len(self.instances),supports=len(self.contacts)),self.contacts)

def stations(a,b,step=.41):
    return [a+(b-a)*s for s in np.linspace(0,1,max(2,math.ceil(np.linalg.norm(np.subtract(a,b))/step)+1))]

def line(a,b,step=.41):
    return stations(np.array(a),np.array(b),step)

def community(book,folder):
    base=Path(folder)/'community'
    e=Section(base)
    g=Grade(e,np.fromfile(base/'survey.i16','<i2'))
    hints={r['asset']:r['sha256'] for r in book['files']if r['asset']in ['qilin36','qilin37','sichuang36','sichuangfood']}
    check(len(hints)==4,'Missing community models')
    def measured(key,z,level):
        face=np.array([key in r[0]for r in e.physics])[e.ci]
        p=e.solid.p[face].reshape(-1,3)
        bound=p[(abs(p[:,2]-z)<.012)&(abs(p[:,1]-level)<.03)]
        check(len(bound)>=2,'Missing entrance datum '+key)
        return float(np.min(bound[:,0])),float(np.max(bound[:,0]))
    west,east=measured('qilin37-floor',-261.95,-8.5)
    check(abs(east-west-2.95)<.003,'Changed studio ramp')
    center=round((west+east)*.5,3)
    a=Trim('q37','37 栋 · 展厅门前至人行道',['district.qilin37'],[846,-9,-256],
        'qilin37 / R3.5 展厅石坡与现有园路之间的游戏补建',371)
    # Blend the existing 2.95 m ramp into the sidewalk between two real trees.
    # The dark bands and the joints are horizontal, not little raised steps.
    start,end=-261.95,-250.35
    rows=[]
    foot=stations(start,end,.31)
    for z in foot:
        t=(z-start)/(end-start)
        width=1.475+.67*max(0,(t-.84)/.16)**2
        r=[]
        for u in [-width,-width+.138,-width+.243,-.47,.47,width-.243,width-.138,width]:
            x=center+u
            native=g(x,z)
            y=native+.032
            y+=(max(0.,1-(z-start)/.8))*(-8.5-y)
            y-=.027*max(0,1-(end-z)/.78)
            r.append([x,y,z])
        rows.append(r)
    a.rib(rows,[(COPING,'beb39e'),(COPING,'796d5e'),PAVING['path.stone'],PAVING['path.stone'],PAVING['path.stone'],
                (COPING,'796d5e'),(COPING,'beb39e')],True,.112)
    for sign in [-1,1]:
        x=center+sign*2.15
        a.garden(line([x,-261.38],[x,-254.21],.355),lambda u:.63+.26*math.sin(u*math.pi),g,.058,True)
        a.garden(line([x+sign*.51,-262.48],[x+sign*5.82,-262.48],.37),.90,g,.068)
    b=Trim('q36','36 栋 · 通道两端与树带收边',['district.qilin36','district.sichuang36','district.sichuangfood'],
        [899,-7,-229],'36 栋 / 生科与食品原红砖尽端，向两侧原有草带顺接，游戏补建',361)
    # Walls and doors stay where the original surveys placed them. Take the
    # finished elevations directly from the signed forecourt support.
    for key,sign,limit in [('sichuang36-floor',-1,879.52),('sichuangfood-floor',1,915.54)]:
        use=np.array([key in r[0]for r in e.physics])[e.ci]
        p=e.solid.p[use].reshape(-1,3)
        p=p[(p[:,2]<-228.0)&(p[:,2]>-230.3)]
        x0=float(np.round(p[:,0].min()if sign<0 else p[:,0].max(),2))
        edge=np.unique(p[abs(p[:,0]-x0)<.008].round(2),axis=0)
        check(len(edge)==4,('Changed brick bay',x0,len(edge)))
        order=np.argsort(edge[:,2]);zs=edge[order,2];ys=edge[order,1]
        path=[]
        for t in np.linspace(0,1,9):
            x=x0+sign*1.73*t
            row=[]
            for i,z in enumerate([-230.2,-230.08,-229.47,-228.77,-228.19,-228.05]):
                z-=.435*(t**2)*(i/5.)
                target=g(x,z)+.032
                height=(1-t)*np.interp(z,zs,ys)+t*target
                height=max(height,g(x,z)+.019*t)
                row.append([x,height,z])
            path.append(row)
        b.rib(path,[(COPING,'978470'),PAVING['path.clay'],(BRICK,'ae7157'),(BRICK,'b0765d'),(COPING,'b29e85')],True,.55)
        b.garden(line([x0+sign*2.16,-229.30],[limit,-229.30],.368),lambda v:1.14+.24*math.sin(math.pi*v),g,.094)
    return [a,b],hints
