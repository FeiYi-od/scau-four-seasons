# SPDX-License-Identifier: MIT
"""South district walkable piers, gardens and octagonal pavilions."""
import numpy as np
from seams import bank,fall
from landscape import Planting

def planted(item,part,n,ids):
    # Original trees keep their indices. Match each one to the nearest
    # authored soil pocket. Add low understorey, not duplicate tree crowns.
    boxes=item.p(part).p.reshape(n,-1,3)
    soil=(boxes.min(1)+boxes.max(1))/2
    soil[:,1]=boxes[:,:,1].max(1)
    origins=item.region.ledger.roots[ids,:3]
    from scipy.optimize import linear_sum_assignment
    rows,cols=linear_sum_assignment(np.linalg.norm(origins[:,None]-soil,axis=-1))
    for j,k in zip(rows,cols):item.trees[ids[j]]=soil[k]
    for k,(x,y,z) in enumerate(soil):
        understory=Planting(item.key+'.understory.'+str(k),item.name+' · 树池林下植物 '+str(k+1),720+k)
        for j in range(8):
            ang=j*np.pi/4
            understory.fan(np.array([x+np.cos(ang)*.49,y,z+np.sin(ang)*.49]),.32,.41,11,j%3==1)
        if k not in cols:understory.fan(np.array([x,y,z]),.58,.98,25)
        item.extra.append(understory.build())
    item.notes='树池沿用原始种植土几何，迁入与地坪冲突的原有树木，林下叶丛为游戏配植。'

def grade_pavilion(x,z,y):
    r=np.hypot(x+357.848,z-453.686)
    return y+np.minimum(0,-11.37-y)*fall((10.4-r)/4.2)

def grade_terrace(x,z,y):
    # North entrance at Poyang Road, six stepped landings and a long,
    # lower timber boardwalk. Only cut protrusions, leave the lake bed.
    dx=x+389-.22*(342-z)
    level=np.interp(z,[307.5,310,315,320,325,330,335,343,346],
                    [-6.45,-6.8,-7.14,-7.61,-7.95,-8.38,-8.69,-9.15,-9.4])
    f=fall((z-303)/5)*fall((349-z)/6)*fall((19-np.abs(dx))/5)
    y=y+np.minimum(0,level-y)*f
    f=fall((z-372)/7)*fall((435-z)/6)*fall((x+404)/5)*fall((-373-x)/4)
    return y+np.minimum(0,-11.46-y)*f

def original(descriptor):
    if isinstance(descriptor,str):return descriptor=='wall-ground'
    return descriptor==0

def hut(x,z,r,rad):
    def mask(t,source,c):
        px,py,pz=t.mean(1).T
        near=(np.hypot(px-x,pz-z)<rad)&(py>r-.77)
        if c is not None:near&=c[:,3]==0
        return near&original(source)
    return mask

def obsolete_shore(t,source,c):
    x,y,z=t.mean(1).T
    if c is not None:return np.zeros(len(t),bool)
    near=(x>-331)&(x<-315)&(z>379.5)&(z<439)&(y>-11.56)
    return near&original(source)

def lakeside(region,Site):
    item=Site(region,'south-huarui','huarui','华瑞亭')
    item.floor('tiles',[4,5,6,7])
    item.floor('steps',[10,12,15,17])
    item.walls([11,16,19,25,26,28,74])
    item.seats(item.p(21),6,(-509.05,313.99),-3.8,margin=.57,spacing=.55)
    item.mask=hut(-509.05,313.99,-4.56,4.15)
    item.anchor('entry','华瑞亭 · 奋进石',[-507.83,-3.72,306.1],[-509.05,-2.17,313.99])
    item.anchor('inside','华瑞亭 · 亭心',[-509.05,-3.8,313.99],[-509.95,-3.10,319.56])
    item.assemble()
    item=Site(region,'south-ruting','ruting','儒亭')
    item.floor('tiles',[2,3,5,6,7,8])
    item.walls([10,16,17,22,23,24])
    item.seats(item.p(12),7,(-357.846,453.688),-11.11,margin=.65)
    from ruting_walk import island
    island(item,grade_pavilion,hut(-357.846,453.688,-11.32,4.6))
    item.anchor('entry','儒亭 · 湖畔入口',[-357.25,-11.27,448.45],[-357.84,-9.72,453.68])
    item.anchor('inside','儒亭 · 亭心',[-357.846,-11.11,453.688],[-356.9,-10.3,445.8])
    item.assemble()
    item=Site(region,'south-poyangeast','poyang','鄱阳湖东岸')
    item.floor('court',[6,7,10,12,14,15,18,20])
    item.floor('stair',[26,28,39,41,42,45,46])
    item.floor('pier',[60,63,64,65,75,76,77,84,85,91,92,93,94,95,96])
    item.walls([9,11,16,27,29,31,33,34,35,37,38,47,50,56,70,87])
    item.seats(item.p(23),2,(0,0),-11.08,0.)
    planted(item,20,6,[1603,16075,16468])
    item.grade=bank
    item.mask=obsolete_shore
    item.anchor('upper','鄱阳湖东岸 · 大台阶',[-298.47,-5.78,400.27],[-326.2,-10.88,400.28])
    item.anchor('court','鄱阳湖东岸 · 观景台',[-324.9,-11.03,401.55],[-309.81,-6.77,401.61])
    item.anchor('south','鄱阳湖东岸 · 南栈桥',[-323.01,-11.14,432.27],[-328.1,-10.05,410.1])
    item.assemble()
    item=Site(region,'south-ruyuan','ruyuan','儒园')
    item.floor('terrace',[1,2,3,4,8,9,11,12,13,15,16,17,22,23])
    item.floor('bridge',[57,58,66,67,68,72,73,74,75])
    item.walls([5,6,10,18,25,28,54,55,56])
    planted(item,9,13,[1438,5489,5490,5491,13217])
    # Plant in the exposed bank soil. Preserve clear width on the new bridge.
    item.trees[9306]=[-394.68,-11.46,386.44]
    item.trees[13134]=[-404.,-10.29,381.8]
    item.grade=grade_terrace
    item.anchor('entry','儒园 · 鄱阳路入口',[-398.6,-6.31,310.75],[-390.4,-7.24,338.4])
    item.anchor('stone','儒园 · 题名石',[-423.42,-9.32,362.88],[-425.06,-7.86,357.45])
    item.anchor('boardwalk','儒园 · 亲水引桥',[-398.2,-10.45,382.85],[-381.32,-10.13,385.11])
    item.assemble()
