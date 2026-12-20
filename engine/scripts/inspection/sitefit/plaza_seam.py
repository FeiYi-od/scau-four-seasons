# SPDX-License-Identifier: MIT
"""Join the signed HS plaza to the two road edges of the PR 28 survey.
The stair, cabinet, dorm and entry stay in their own local coordinates.
"""
import numpy as np
from trim import Trim, Grade, check, SLAB, COPING, DRAIN
from landscape_kit import PAVING

START, END = 19.50, 29.0
def edge(v):
    # The original stair has a 9.6 m landing. Keep the lamp and the cabinet
    # inside it, with a clear fan to the south-west end of the crossing.
    return 88.25 - .65*(v-START)

def contract(a):
    ids=np.flatnonzero(a.src==127)
    check(len(ids)==927 and {a.objects[k]['name'] for k in np.unique(a.owner[ids])}==
          {'HS_场地_广场_06_场地'},'Changed plaza source')
    q=a.local(a.stage[ids])
    u,v,h=q.transpose(2,0,1)
    rgb=a.ink[ids,0]
    lid=(rgb==245)|((rgb==202)&(h.min(1)>.27))
    lip=(rgb==170)&(h.min(1)>.23)&(v.min(1)>19.44)
    check(lid.sum()==26 and lip.sum()==14,'Inspect new landing profile')
    # This source is triangulated across multiple page cuts, including
    # intermediate vertices on the far edge. Bring both sides of each cut.
    t=np.clip((u[lid]-78.2)/(104.-78.2),0.,1.)
    u[lid]=78.2+t*(edge(v[lid])-78.2)
    u[lip]=np.where(u[lip]>90,88.25,u[lip])
    # Lower terrazzo and rust bands used to extend beneath the entire upper
    # deck. Retain only the rectangles south of the spring line. There is no
    # hidden second floor across the new driveway.
    back=(~lid)&(~lip)&(v.max(1)>START)&(h.max(1)<-.24)&(h.min(1)>-.38)
    check(set(rgb[back])=={170,176,202},'Inspect plaza backing')
    v[back]=np.minimum(v[back],START)
    drop=back&(np.ptp(v,axis=1)<.003)
    a.omit[ids[drop]]=True
    move=(lid|lip|back)&~drop
    a.apply(ids[move],a.world(q[move]))
    a.stats['plaza']=dict(fitted=int(move.sum()),retired=int(drop.sum()))

def split_landing(a,page,face):
    e=a.e
    row=next(r for r,b in enumerate(e.physics)if b[0]==page)
    raw=e.solid.p[e.ci==row]
    old=np.rint(raw[face]*100).astype(int)
    local=a.local(old*.01)
    check(np.max(abs(local[:,2]-.28))<.008 and
          np.max(abs(np.ptp(local,axis=0)[:2]-[25.8,9.5]))<.02,'New floor extent')
    gap=local[:,0]-edge(local[:,1])
    out=[]
    for i in range(3):
        j=(i+1)%3
        if gap[i]<0:out.append(old[i])
        if (gap[i]<0)!=(gap[j]<0):
            out.append(np.rint(old[i]+(old[j]-old[i])*gap[i]/(gap[i]-gap[j])).astype(int))
    if len(out)==4:
        cells=[[out[0],out[1],out[2]],[out[2],out[3],out[0]]]
    else:
        check(len(out)==3,'Changed floor fan')
        # A split only adds interior vertices. Shared edges are identical on
        # both sides even after the contact codec rounds to centimetres.
        center=np.rint(np.mean(out,axis=0)).astype(int)
        cells=[[center,p,q]for p,q in zip(out,out[1:]+out[:1])]
    a.contact[page]=dict(page=page,faces=len(raw),
        divide=[[face,old.ravel().tolist(),np.array(cells).ravel().tolist()]])

def shorten_wall(a):
    e=a.e;page='surface.building.-32.-13'
    row=next(r for r,b in enumerate(e.physics) if b[0]==page)
    raw=e.solid.p[e.ci==row]
    check(len(raw)==10,'Check plaza wall source')
    p=np.unique(np.rint(raw[:,:,[0,2]].reshape(-1,2)*100).astype(int),axis=0)
    local=a.local(np.c_[p[:,0]*.01,np.zeros(len(p)),p[:,1]*.01])
    check(len(p)==4 and np.max(abs(local[:,1]-19.5))<.1,'Expected narrow nosing')
    edges=[]
    for side in [-1,1]:
        ix=np.flatnonzero((local[:,1]-19.5)*side>0)
        left,right=ix[np.argsort(local[ix,0])]
        x,z=p[right];u,v=p[left]
        check(abs(local[left,0]-87.695)<.01 and abs(local[right,0]-104.06)<.01,'Changed wall run')
        t=(88.26-local[left,0])/(local[right,0]-local[left,0])
        edges.append(list(map(int,[x,z,u,v,round(u+(x-u)*t),round(v+(z-v)*t)])))
    a.contact[page]=dict(page=page,faces=len(raw),retract=edges)

def huashan(a):
    contract(a)
    split_landing(a,'surface.floor.-33.-13',21)
    split_landing(a,'surface.floor.-32.-13',4)
    shorten_wall(a)
    item=Trim('hscross','华山 13 栋 · 广场至斑马线',['district.hsroads.yard'],[-1016,6,-400],
              'HS_场地_广场_06_场地 / PR 28 · 广场接驳坡，游戏补建',502)
    a.e.path=a.base;g=Grade(a.e)
    rows=[]
    for v in np.linspace(START,END,25):
        base=edge(v)
        section=[]
        # 4.9 m of sloping paving, then return to the surveyed roadbed.
        # The PR road skin and its painted markings stay above this join.
        for u in [base,base+.144,*np.linspace(base+.31,base+4.55,10),base+4.68,base+4.86,
                  *np.linspace(base+5.12,104.,16)]:
            x,h,z=a.world(np.array([u,v,0.]))
            terrain=g.raw(x,z)-h
            fall=min(1.,(u-base)/4.68)
            spring=min(1.,(v-START)/3.75)
            y=(1.-spring)*(-.284)+spring*terrain
            y+=(.28-y)*(1.-fall)
            section.append([x,h+y,z])
        rows.append(section)
    item.rib(rows,[(COPING,'9c9283'),(COPING,'cec6b9')]+[PAVING['path.stone']]*9+
             [(DRAIN,'897e71'),(COPING,'b1a592')]+[(SLAB,'b8b1a3')]*16,True,1.12)
    return item
