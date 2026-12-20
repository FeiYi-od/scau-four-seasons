# SPDX-License-Identifier: MIT
"""Keep both surveyed pool outlines. Replace the still Blender sheets by game water."""
import numpy as np
from authored import normals
from structure import cap,amend,habitat,approach,solid
from terraces import tiers

def carve(part):
    # Preserve the original shallow lips at both ends. Split the underwater
    # lane markings, liners, and tile slab at identical stations so the
    # coloured stripes cannot float above the deep swimming lane.
    cuts=[415.3,416.55,421.28,458.32,463.19,464.37]
    delta=[.192,.192,-1.36,-1.36,.192,.192]
    triangles=[];colors=[]
    for t,rgb in zip(part.p.astype(float),part.rgb):
        pieces=[list(t)]
        for z in cuts[1:-1]:
            pending=[]
            for p in pieces:
                if min(pt[2]for pt in p)<z<max(pt[2]for pt in p):
                    for sign in [1,-1]:
                        polygon=[]
                        for a,b in zip(p,p[1:]+p[:1]):
                            if (a[2]-z)*sign>=0:polygon.append(a)
                            if (a[2]-z)*(b[2]-z)<0:polygon.append(a+(b-a)*((z-a[2])/(b[2]-a[2])))
                        if len(polygon)>2:pending.append(polygon)
                else:pending.append(p)
            pieces=pending
        for p in pieces:
            v=np.array(p)
            v[:,1]+=np.interp(v[:,2],cuts,delta)*np.clip((-3.145-v[:,1])/.33,0,1)
            for k in range(1,len(v)-1):
                triangles.append(v[[0,k,k+1]]);colors.append(rgb)
    t=np.array(triangles)
    return t,normals(t),np.asarray(colors)

def retire(t,kind,ink):
    x,y,z=t.mean(1).T
    footprint=(x>683.2)&(x<735)&(z>388.1)&(z<470.94)
    if ink is None:return footprint&(kind=='wall-ground')&(x>=704.1)&(z>394)&(z<466.1)
    return footprint&(kind==0)&(ink[:,3]==0)&(x>704.1)&(z>394)&(z<466.2)|(
        footprint&(kind==0)&(ink[:,3]==0)&np.all(ink[:,:3]==[183,181,166],axis=1))

def water(item,i,key,title,depth):
    t=item.p(i).surfaces()
    origin=(t.min((0,1))+t.max((0,1)))*.5
    # Native rectangular water volumes use the source's local basis (the
    # camera map is rotated by a fraction of a degree at this site).
    axis=t[0,1]-t[0,0]
    if abs(axis[0])<.1:axis=t[0,2]-t[0,0]
    axis=axis/np.linalg.norm(axis)
    across=np.array([-axis[2],0,axis[0]])
    size=np.ptp(t.reshape(-1,3).astype(float)@np.stack([axis,across],axis=1),axis=0)
    if not np.allclose(np.ptp(t[:,:,1]),0,atol=.0005)or abs(axis[2])>.02:raise ValueError('Pool outline changed')
    item.bindings.append(dict(source=item.p(i).source,entity=item.host+'.'+key,kind='water',
                              name=item.p(i).name,triangles=len(item.p(i).p)))
    item.entity(key,title,origin,yaw=float(np.arctan2(-axis[2],axis[0])),
        water=dict(size=np.round(size,4).tolist(),depth=depth))

def pools(region,Site):
    a=Site(region,'taishan-eastpool','eastpool','东区游泳场','853584767')
    def deck(x,z):
        ramp=np.clip(-.036-.415*(x-685),-3.25,-.04)
        return np.where((x<694.5)&(z>462.9),ramp,-3.25)
    a.grade=cap((684.12,388.39,733.9,469.9,deck,1.8),
        (705.02,414.24,732.32,465.45,-5.12,1.84),
        (705.02,395.01,731.07,408.54,-3.74,1.2))
    a.mask=retire
    a.bindings=[]
    water(a,0,'shallow','东区游泳场 · 25 米浅池',.39)
    water(a,6,'lanes','东区游泳场 · 50 米主池',1.83)
    for i in [7,8,11]:amend(a,i,*carve(a.p(i)))
    for i in [39,40]:tiers(a,i,'游泳场 · 观众坐阶',.4)
    # Suppress the two opaque Blender water sheets; the renderer uses a
    # real fluid surface, ripples, reflection and underwater effects.
    a.notes='R79 双池与西侧三段看台。原水面 0、6 转为独立水体实体。主池底沿长边在游戏内下沉 1.36 米，两端保留浅坡便于出水。主池水深为游戏设定。'
    solid(a,include=[2,4,5,8,9,10,11,21,24,27,33,57,64,73,75,80,89],
        # 38 is the inclined substrate below the concrete steps, 56 is
        # their painted nosing. Register the actual step solids only, or a
        # second invisible ramp will intersect a spectator's lower legs.
        exclude=[0,6,7,12,38,39,40,56],no_walls=[2,4,8,9,10,11,33,38,57,64,73,75,80],style=[86])
    habitat(a,[709,-.4,430],[52,10,82])
    approach(a,'entry','西南入口',681.43,467.82,[694.3,-1.48,467.86])
    approach(a,'deck','五十米池',702.48,444.3,[728.21,-3.43,433.91],-3.08)
    approach(a,'start','北岸出发台',718.87,411.39,[718.37,-3.15,453.7],-3.08)
    approach(a,'small','浅池池岸',702.6,401.85,[720,-3.15,401.98],-3.08)
    approach(a,'hall','更衣室门厅',703.85,432.2,[696,-1.57,432.2],-3.08)
    a.models.authored([a.p(i)for i,o in enumerate(a.packet.objects) if o['triangles']and i not in (0,6)])
    a.assemble()
