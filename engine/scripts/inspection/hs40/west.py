# SPDX-License-Identifier: MIT
"""Surface the cut away between No. 13 and the west ramp on its final grade."""
import gzip
from pathlib import Path

import numpy as np

from prepare import original
from rebase import digest,unpack

SOURCE = 'engine/scripts/inspection/hs40/west.py'


def shoulder(bed,fit):
    shape,data=unpack(gzip.decompress(original('public/campus/surface.bin.gz')))
    assert (shape['width'],shape['height'],shape['step'])==(3200,1984,2)
    n=1601*993
    raw=np.frombuffer(data,dtype='u1',count=2*n).reshape(2,n).astype('i4')
    h=np.cumsum((raw[0]+256*raw[1]).reshape(993,1601),axis=1,dtype='i2').ravel()
    for layer in [bed,fit]:
        for i,a,b in layer['grid']:
            assert h[i]==a
            h[i]=b
    fine=dict(bed['refine'])
    # The parent terrain no longer covers the bank removed with the two
    # old wings. Join the new walk to the 3 m plinth. Use the surveyed
    # diagonal, including half-metre offsets along the 3.2 m ramp.
    def vertex(x,z):
        i,j=(x+1600)/2,(z+1152)/2
        a,b,c,d=[float(h[int(i)+1601*int(j)+k]) for k in (0,1,1601,1602)]
        u,v=i%1,j%1
        y=a+(b-a)*u+(c-a)*v+max(0,u+v-1)*(a+d-b-c)
        y+=fine.get(int(i*4)+int(j*4)*6401,0)
        # Keep the crown under the road and buildings. Match the ramp
        # edge at grade, with a reveal below the brick stripe.
        y=min(2.865,y*.01-.018)-max(0,min(1,(-x-1109)/2))*.105
        return x,y,z
    fields=[]
    def quad(a,b,c,d):
        fields.extend([[a,b,d],[d,b,c]])
    def border(z):
        # The landing cuts surface.land.-35.-13 diagonally, from the
        # ramp toe to the 13-side stair, then turns along the platform.
        return -1096.58+(-z-386)*.704 if z>=-390 else -1091.07
    for j in range(36):
        z=-402+j*.5
        for i in range(40):
            x=-1118+i*.5
            if x>=-1106 and z<-392.5:continue
            quad(vertex(x,z),vertex(x,z+.5),vertex(x+.5,z+.5),vertex(x+.5,z))
        if -392.5<=z<-386:
            left=-1098
            right=border(z) if z>=-390 else -1091.07
            end=border(z+.5) if z>=-390 else -1091.07
            for u in range(10):
                def strip(t):
                    return vertex(left+(right-left)*t/10,z),vertex(left+(end-left)*t/10,z+.5)
                a,b=strip(u)
                d,c=strip(u+1)
                quad(a,b,c,d)
    turf=len(fields)
    rim=[(-1098,-386),(-1096.58,-386)]
    rim+=[(border(z),z)for z in np.arange(-386.5,-390.01,-.5)]
    rim+=[(-1091.07,-390),(-1091.07,-392.5)]
    for (x,z),(u,v) in zip(rim,rim[1:]):
        a,b=vertex(x,z),vertex(u,v)
        quad(a,b,(u,.44,v),(x,.44,z))
    # In the cut under the railing the original floor is still solid
    # but its cladding was owned by the retired dorm. Follow the exact
    # 1.18 m landing outline below any surviving tile finish.
    slab=len(fields)
    corner=[(-1093.74,1.168,-389.95),(-1096.68,1.168,-385.78),
            (-1096.67,1.168,-383.44),(-1091.03,1.168,-379.3),(-1091.06,1.168,-389.95)]
    for i in (1,2,3):
        fields.append([corner[0],corner[i],corner[i+1]])
    # Cap to the existing sloped approach, including the lip below its
    # narrow side stripe. The north rail sits on this cheek wall.
    quad(corner[0],corner[1],(-1096.68,.43,-385.78),(-1093.74,.43,-389.95))
    quad(corner[1],corner[2],(-1096.67,.43,-383.44),(-1096.68,.43,-385.78))
    tri=np.array(fields,dtype='<f4')
    normal=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    normal/=np.linalg.norm(normal,axis=1)[:,None]
    colors=[]
    for k,(x,y,z) in enumerate(tri.mean(axis=1)):
        light=round(3*np.sin(x*1.6+z)+2*np.cos(z*.84)+2*np.sin(x+2*z))
        color=[24+light,43+light,9+light,255] if k<turf else [96,86,70,255]
        colors.append([134,127,111,255] if slab<=k<slab+3 else color)
    vertices=tri.reshape(-1,3)
    packed=np.c_[np.rint(normal*127),np.zeros(len(normal))].astype('i1').repeat(3,axis=0)
    paint=np.array(colors,'u1').repeat(3,axis=0)
    faces=np.arange(len(vertices),dtype='<u2').reshape(-1,3)
    obj=dict(id='huashan-yard.west-bank',name='华山西门北侧护坡',role='ground',
             source=SOURCE,sha256=digest(Path(__file__).read_bytes()))
    return 'hsyard-west-bank',(vertices,packed,paint),faces,obj,'furnishing'
