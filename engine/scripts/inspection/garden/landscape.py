# SPDX-License-Identifier: MIT
"""Small park fixtures at the surveyed planting beds and terrace foot."""
import numpy as np
from authored import Part,linear,normals
from ridge import herbarium

def approach():
    # Meet the existing last tread with three flush stone courses. Leave
    # the apron south of z=466 clear for boarding, including a car door
    # sweep and the forecourt spawn. Use the same strips for contact.
    courses,run=3,.906
    rng=np.random.default_rng(856024876)
    faces,shades=[],[]
    def at(dx,t,depth=0):
        z=465.094+t*run
        return [99-.011*(z-450.4)+dx,.487-.391*t-depth,z]
    def quad(a,b,c,d,tint):
        faces.extend([[a,b,c],[a,c,d]])
        shades.extend([tint,tint])
    stone=linear([198,191,174])
    for i in range(courses):
        u=i/courses
        v=(i+1)/courses
        for left,right in ((-1.365,-1.19),(-1.19,0),(0,1.19),(1.19,1.365)):
            trim=abs(left)>1.20 or right>1.20
            color=stone*(.85 if trim else (.96+.085*rng.random()))
            a=at(left,u);b=at(left,v);c=at(right,v);d=at(right,u)
            quad(a,b,c,d,color)
            # Fine inlaid joints; they never add a collision ridge.
            w=u+.005
            quad(at(left,u,-.003),at(left,w,-.003),at(right,w,-.003),at(right,u,-.003),stone*.47)
            quad(at(left,u,-.002),at(left,v,-.002),at(left+.012,v,-.002),at(left+.012,u,-.002),stone*.55)
        for s in [-1,1]:
            x=1.365*s
            quad(at(x,u),at(x,v),at(x,v,.46),at(x,u,.46),stone*.75)
    p=np.asarray(faces)
    part=Part('way.856024876.approach','白石阶 · 广场接坡',p,normals(p),np.asarray(shades))
    return part,p.reshape(courses,28,3,3)[:,:24].reshape(courses,4,6,3,3)[:,:,:2].reshape(-1,3,3)

class Planting:
    def __init__(self,name,display,seed):
        self.rng=np.random.default_rng(seed)
        self.id='garden.plants.'+name
        self.name=display
        self.faces=[]
        self.rgb=[]

    def fan(self,base,w,h,count,accent=False):
        rng=self.rng
        angle=rng.uniform(0,np.pi*2)
        for i in range(count):
            a=angle+i*2.39996+rng.uniform(-.3,.3)
            tip=i/count
            xz=np.array([np.cos(a),0,np.sin(a)])
            side=np.array([-xz[2],0,xz[0]])
            reach=w*(1.05-.63*tip)*rng.uniform(.85,1.22)
            peak=h*(.65+.56*tip)*rng.uniform(.7,1.08)
            width=side*w*rng.uniform(.085,.183)
            start=base+xz*(.07*w)-[0,.022,0]
            mid=base+.55*reach*xz+[0,peak*.9,0]
            apex=base+reach*xz+[0,peak*(.29+.76*tip),0]
            vein=mid+[0,peak*.16,0]
            if accent:
                tint=linear([177,184,79]) if tip>.5 else linear([84,140,62])
            else:
                tint=linear([69,121,51]) if tip>.4 else linear([43,91,41])
            tint=tint*rng.uniform(.64,1.23)
            self.faces.extend([[start,mid+width,vein],[start,vein,mid-width],
                               [vein,mid+width,apex],[vein,apex,mid-width]])
            self.rgb.extend([tint*.68,tint*.79,tint*1.08,tint*1.24])

    def cascade(self,x,z,y,h):
        rng=self.rng
        for i in range(9):
            t=i/8
            a=2.39996*i
            centre=np.array([x+.02*np.sin(a),y-h*t,z+.022*np.cos(a)])
            side=np.array([.044*np.cos(a),0,-.044*np.sin(a)])
            outward=np.array([.071*np.sin(a),-.045,.071*np.cos(a)])
            c=centre+outward*.51+[0,.023,0]
            self.faces.extend([[centre,c+side,centre+outward],[centre,centre+outward,c-side]])
            color=linear([102,149,62])*rng.uniform(.75,1.3)
            self.rgb.extend([color,color*1.13])

    def build(self):
        t=np.array(self.faces)
        return Part(self.id,self.name,t,normals(t),np.array(self.rgb))

def gate_plants(r):
    bed=Planting('gate','正门 · 花槽与东翼花台',10)
    for i,lx in enumerate(np.linspace(-5.58,-4.59,10)):
        x,z=herbarium(-.36,lx)
        bed.fan(np.array([x,5.089,z]),.268,.265,11,i%4==1)
        x,z=herbarium(-.568,lx)
        bed.cascade(x,z,5.22,bed.rng.uniform(.21,.61))
    for j,lx in enumerate(np.linspace(6.42,8.2,10)):
        x,z=herbarium(-.2,lx)
        bed.fan(np.array([x,3.618,z]),.345,.33,12,j%4==1)
    verge=Planting('verge','树木园 · 入口边植',91)
    for lx,ly,dx,dy,n in [(-6.7,-.42,3,.55,32),(4.73,-.77,2.18,.49,27),
                          (-4.03,3.8,.74,5.6,18),(4.25,3.72,.78,3.4,14),
                          (-5.08,-7.27,1.8,8.3,23),(5.42,-9.2,2.4,8.8,28),
                          (4.68,9.59,.95,7.6,17),(-5.2,9.8,2,8.3,22)]:
        for i in range(n):
            x,z=herbarium(ly+dy*verge.rng.uniform(-.48,.48),lx+dx*verge.rng.uniform(-.48,.48))
            w=verge.rng.uniform(.17,.49)
            verge.fan(np.array([x,r.sample(x,z)-.028,z]),w,w*verge.rng.uniform(.61,1.35),7,i%11==1)
    return [bed.build(),verge.build()]

def stair_plants(r):
    row=Planting('stairs','林风亭 · 阶畔与石旁地被',104)
    for i in range(78):
        z=row.rng.uniform(453.71,463.27)
        x=99-.011*(z-450.4)+(-1 if i%2 else 1)*row.rng.uniform(1.54,2.38)
        scale=row.rng.uniform(.17,.51)
        row.fan(np.array([x,r.sample(x,z)-.035,z]),scale,.28+.52*scale,8,i%9==0)
    for cx,cz,rx,rz,n in [(101.6,462.13,1.15,.74,25),(105,457,1.5,1.8,18),
                          (92.5,456,2.8,2,28),(104.7,449.36,1.7,2,20),(93.4,448,1.6,1.5,22),
                          (108.36,460.76,2.12,.55,18)]:
        for i in range(n):
            ang=i*2.399963
            d=row.rng.uniform(.74,1.03)
            x=cx+rx*d*np.cos(ang);z=cz+rz*d*np.sin(ang)
            scale=row.rng.uniform(.21,.5)
            if z>462.6:scale*=.71
            row.fan(np.array([x,max(.1,r.sample(x,z))-.03,z]),scale,scale*1.22,9,i%12==0)
    return [row.build()]
