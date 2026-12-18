# SPDX-License-Identifier: MIT
"""Baked planting in local metres. Requires only planting.json and NumPy.
The first pass keeps the full silhouette, stems and an interior mass of foliage.
Closer cells add leaf folds, secondary shoots, bark strips and palm pinnae.
"""
from pathlib import Path
import json
import numpy as np

_TAU = np.pi * 2
_GOLDEN = 2.399963229728653
_UP = np.array([0., 0., 1.])
_TINT = np.array([[75,115,56],[91,124,54],[66,109,62],[102,127,56],[75,112,49],[82,125,67]],float)
_ICO = np.array([(x,y*1.618,0) for x in (-1,1) for y in (-1,1)]+
                [(0,x,y*1.618) for x in (-1,1) for y in (-1,1)]+
                [(y*1.618,0,x) for x in (-1,1) for y in (-1,1)],float)/1.9021

def _faces(v):
    from itertools import combinations
    for a,b,c in combinations(range(len(v)),3):
        n=np.cross(v[b]-v[a],v[c]-v[a])
        d=(v-v[a])@n
        if d.max()<1.e-6:yield a,b,c
        elif d.min()>-1.e-6:yield a,c,b
_ICO_FACES=np.array(list(_faces(_ICO)),int)
assert len(_ICO_FACES)==20

def _dir(a):
    return np.array([np.cos(a),np.sin(a),0.])

def _unit(delta):
    return delta/max(1.e-9,np.linalg.norm(delta))

class _Plant:
    def __init__(self,seed):
        self.rand=np.random.default_rng(seed)
        self.pieces=[]
        self.colors=[]
        self.flags=[]
    def put(self,v,tri,rgb,base=False):
        tri=np.asarray(tri,int)
        self.pieces.append(np.asarray(v)[tri])
        rgb=np.asarray(rgb)
        self.colors.append(rgb[tri] if rgb.ndim>1 else np.broadcast_to(rgb,(len(tri),3,3)))
        self.flags.append(np.full(len(tri),base))
    def finish(self):
        p=np.concatenate(self.pieces)
        rgb=np.concatenate(self.colors)
        c=np.zeros((*p.shape[:2],4),'u1')
        c[:,:,:3]=np.clip(np.rint(rgb),0,255)
        return p,c,np.concatenate(self.flags)
    def pipe(self,pts,rr,colors,n=6,base=True,rough=.045):
        """Continuous tapered wood. Per-ring colour also describes the whitewashed foot."""
        points=np.array(pts)
        axis=_unit(points[-1]-points[0])
        side=_unit(np.cross(axis,[0,1,0] if abs(axis[1])<.82 else [1,0,0]))
        other=np.cross(axis,side)
        a=np.arange(n)*(_TAU/n)+self.rand.random()*.5
        rings=(np.outer(np.cos(a),side)+np.outer(np.sin(a),other))
        rings*=self.rand.uniform(1-rough,1+rough,(n,1))
        tone=self.rand.uniform(.88,1.09,(n,1))
        if np.asarray(colors).ndim==1:colors=[colors]*(len(pts)-1)
        tri=[]
        for i in range(n):
            j=(i+1)%n
            tri.extend(((i,j,i+n),(i+n,j,j+n)))
        circle=points[:,None,:]+rings[None,:,:]*np.asarray(rr)[:,None,None]
        for i,color in enumerate(colors):
            self.put(circle[i:i+2].reshape(-1,3),tri,np.tile(tone*color,(2,1)),base)
    def clump(self,center,rgb,scale,angle,base):
        c,s=np.cos(angle),np.sin(angle)
        unit=_ICO@np.array([[c,s,.03],[-s,c,-.06],[.08,.06,1.]])
        v=center+unit*scale*self.rand.uniform(.84,1.16,(12,1))
        # Cool inner shadows and a warm, light-catching upper edge.
        light=.98+unit[:,2]*.23+unit[:,0]*.067+self.rand.uniform(-.08,.08,12)
        color=light[:,None]*rgb+np.outer(unit[:,2],[5.,1.,-6.])
        self.put(v,_ICO_FACES,color,base)
    def leaves(self,origin,axis,side,length,width,rgb,base=False):
        # A lanceolate leaf with an asymmetric crease. Both halves are real triangles.
        a=origin
        v=[a,a+axis*length*.39-side*width,a+axis*length*.51+_UP*width*.32,
           a+axis*length*.47+side*width,a+axis*length-_UP*width*.48]
        self.put(v,[(0,1,2),(0,2,3),(2,1,4),(2,4,3)],
                 np.array([.72,.94,1.12,.89,1.04])[:,None]*rgb,base)
    def foliage(self,center,radii,rgb,density=5):
        angle=self.rand.uniform(0,_TAU)
        # Keep a compact, dark core. Allow daylight into each gap between twigs.
        self.clump(center,rgb*.90,radii*[.64,.64,.55],angle,True)
        for j in range(density):
            a=angle+_GOLDEN*j
            f=_dir(a)
            tilt=self.rand.uniform(-.48,.59)
            vec=f*np.sqrt(1-tilt**2)+_UP*tilt
            q=center+radii*vec*self.rand.uniform(.58,.80)
            small=radii*self.rand.uniform(.29,.40)
            t=rgb*self.rand.uniform(.91,1.22)
            self.pipe([center,q],[.034,.009],[90,74,54],n=3,base=False)
            self.clump(q,t*.90,small*.84,a,False)
            # Fans join the same tip but open in different directions. The low
            # drape is visible from below the plate, the new growth from above.
            for h in range(6 if density==5 else 5):
                u=a+_GOLDEN*h
                d=_dir(u);s=_dir(u+np.pi/2)
                tier=.13-.15*h
                foot=q+small*(d*.49+_UP*tier)
                fan=t*self.rand.uniform(.94,1.23)
                length=min(.55,max(.24,float(np.mean(small))*1.04))
                for sign in ((-1,1) if density==6 and h==4 else (-1,0,1)):
                    fwd=.88*d+sign*.62*s+_UP*self.rand.uniform(-.63,.13)
                    side=_unit(s*.89-sign*.62*d+_UP*self.rand.uniform(-.45,.31))
                    extent=length*self.rand.uniform(.80,1.11)
                    self.leaves(foot,fwd,side,extent,extent*.32,fan*self.rand.uniform(.85,1.09))
    def tree(self,key,t,index):
        x,y,z=t['at'];root=np.array([x,y,z]);r=t['r'];angle=self.rand.uniform(0,_TAU)
        if 'clusters' in t:
            clusters=np.array(t['clusters'],float)
            top=clusters[:,2].max()
            axis=clusters[np.argsort(clusters[:,2])[-4:],:2].mean(axis=0)
            sway=np.r_[np.clip(axis-root[:2],-.96,.96),0.]
        else:
            # The source tree in the teaching court is much taller than the lake banyans.
            h=t['h'];rad=t['reach'];top=z+h*.94
            tall=key=='js'
            sway=_dir(angle)*(.36 if tall else .23)
            clusters=[]
            for j in range(19 if tall else 15):
                a=angle+j*_GOLDEN
                d=(j+.5)/(19 if tall else 15)
                lift=.28+.66*d if tall else .39+.53*d
                reach=rad*(.37+.23*np.sin(d*np.pi))*self.rand.uniform(.73,1.07)
                q=root+_UP*(h*lift)+sway*lift+_dir(a)*reach
                size=rad*(.51+.14*np.sin(d*np.pi))
                clusters.append([*q,size,size*.91,(1.45 if tall else size*.77)])
            clusters.append([*(root+_UP*(top-z)+sway),rad*.65,rad*.64,1.02])
            clusters=np.array(clusters)
        bark=np.array([102,83,64],float)*self.rand.uniform(.91,1.08)
        def trunk(h):
            a=(h-z)/(top-z)
            return np.r_[root[:2],h]+sway*a+_dir(angle+1.7)*(r*.9*np.sin(a*5))
        levels=[z-.09,z+.17,z+.51,z+1.10,z+1.15,z+(top-z)*.32,z+(top-z)*.62,z+(top-z)*.85,top]
        radii=np.array([1.47,1.22,.98,.96,.96,.79,.56,.32,.095])*r
        white=np.array([205,201,185],float)
        colors=[bark,white*.91,white,bark*.92,bark,bark*.96,bark*.91,bark*.8]
        if key=='js':colors=[bark*(.96+.04*(i%2)) for i in range(8)]
        n=10 if key=='hs' and index==0 else 7
        self.pipe(list(map(trunk,levels)),radii,colors,n=n,rough=.073)
        # Low flared buttresses, not separate poles around the trunk.
        for i in range(6):
            f=_dir(angle+_GOLDEN*i)
            self.pipe([trunk(z+.48)+f*r*.53,root+f*r*1.09+_UP*.08,root+f*r*1.95-_UP*.026],
                      [r*.16,r*.31,r*.027],[white*.89,bark*.86],n=4,base=False)
        for j,row in enumerate(clusters):
            center=row[:3].copy();rad=row[3:].copy()
            if key=='hs':
                # Keep the canopy in the 16-metre light well and clear the south lane.
                center[2]=max(center[2],-1.52+rad[2]*1.41)
                rad[1]=min(rad[1],(center[1]-.99)*.66,(14.97-center[1])*.66)
                rad[0]=min(rad[0],(62.10-center[0])*.67)
            h=max(z+2.12,center[2]-max(rad[2]*1.45,1.08))
            foot=trunk(h)
            knee=foot+(center-foot)*.52+_dir(angle+j*.7)*.22
            knee[2]=max(foot[2]+.26,knee[2]-.23)
            diameter=r*(.29 if key=='hs' else .32)
            self.pipe([foot,knee,center],[diameter,diameter*.62,.018],bark*.91,n=4,base=(j%2==0))
            for side in (-1,1):
                self.pipe([knee,center+_dir(angle+.7*j+side*1.47)*min(rad[0],rad[1])*.61],
                          [diameter*.31,.009],bark*.88,n=3,base=False)
            self.foliage(center,rad,_TINT[(index+j//3)%len(_TINT)]*self.rand.uniform(.90,1.09),5 if key!='js'else 6)
    def palm(self,key,args):
        x,y,z=args[:3];tip=np.array([x,y,z])
        small=key=='hs';shrub=key=='js';angle=self.rand.uniform(0,_TAU)
        extent=args[-1]
        if not small:
            stem=args[3]
            radius=.195 if not shrub else .075
            heights=[-.075,.16,.97,1.01,stem*.44,stem*.73,stem] if not shrub else [-.07,.16,.52,.9,stem]
            centers=[tip+_UP*h+_dir(angle)*(.056*np.sin(h*.76)) for h in heights]
            color=np.array([129,119,95])
            colors=[color*(1.03 if i%2==0 else .91)for i in range(len(heights)-1)]
            if not shrub:colors[0]=colors[1]=np.array([202,201,186])
            self.pipe(centers,radius*np.linspace(1.16,.72,len(heights)),colors,7)
            tip=centers[-1]
            # Narrow rings wrap the trunk below the crown.
            for i in range(5,24):
                t=i/25;v=t*(len(centers)-1);j=int(v)
                point=centers[j]+(centers[j+1]-centers[j])*(v-j)
                w=radius*(1.16-.44*t)+.006
                self.pipe([point,point+_UP*.021],[w,w],[100,93,71],6,False)
        count=8 if small else 14 if shrub else 18
        segs=3 if small else 5
        for j in range(count):
            a=angle+j*_GOLDEN;f=_dir(a);s=_dir(a+np.pi/2)
            layer=j/count;reach=extent*self.rand.uniform(.86,1.06)
            def point(t):
                return tip+reach*(f*(t*(1.-layer*.46))+_UP*((1.17+.46*layer)*t-(1.57-.87*layer)*t*t))
            shade=np.array([72,115,52])*(.78+.37*layer)*self.rand.uniform(.87,1.08)
            for h in range(segs):
                t=h/segs;v=(h+1)/segs
                q0,q1=point(t),point(v)
                w0=extent*(.067*(1-t)+.0007);w1=extent*(.067*(1-v)+.0007)
                self.put([q0-s*w0,q0+s*w0,q1-s*w1,q1+s*w1],[(0,2,1),(2,3,1)],shade,bool(not small or j<6))
            pairs=5 if small else 10 if shrub else 13
            for k in range(pairs):
                t=.11+.82*(k+.22)/pairs
                base=point(t);width=reach*(.068+.24*np.sin(np.pi*t))
                for sign in (-1,1):
                    axis=f*.30+sign*s*.84+_UP*(.03-.44*t)
                    self.leaves(base,axis,f,width,reach*.046,shade*self.rand.uniform(.85,1.21))
    def shrub(self,args):
        x,y,z,h=args;p=np.array([x,y,z-.013]);a=self.rand.uniform(0,_TAU)
        self.clump(p+_UP*h*.39,np.array([66,103,46]),np.array([.203,min(.203,h*.39),h*.37]),a,False)
        for k in range(13):
            d=a+_GOLDEN*k;r=.5+.42*k/13
            f=_dir(d);s=_dir(d+np.pi*.5)
            self.leaves(p,f*(.72-r*.58)+_UP*r,s,h,h*.124,_TINT[k%6],k in (1,4,8,11))

def greenery(site):
    """Yield local XYZ triangles, byte RGBA and a permanent-layer selector."""
    key=site['id']
    spec=json.loads(Path(__file__).with_name('planting.json').read_text(encoding='utf8'))[key]
    seed={'hs':4200,'js':6400,'xy':9100}[key]
    for name,rows in spec.items():
        for i,data in enumerate(rows):
            plant=_Plant(seed+i+(0 if name=='trees' else 100 if name=='palms' else 300))
            if name=='trees':plant.tree(key,data,i)
            elif name=='palms':plant.palm(key,data)
            else:plant.shrub(data)
            yield plant.finish()
