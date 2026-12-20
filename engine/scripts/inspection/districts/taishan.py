# SPDX-License-Identifier: MIT
"""Install sport, teaching and gate models from Taishan's separate Blender packages."""
import numpy as np
from structure import approach,habitat,solid,cap,replant,amend,bridge_steps
from terraces import tiers,lobby_benches
from pools import pools

def former_grandstand(t,source,c):
    x,y,z=t.mean(1).T
    within=(x>545.21)&(x<572.46)&(z>299.25)&(z<427.7)
    if c is None:return within&(source=='wall-ground')
    old=np.zeros(len(c),bool)
    for tint in (0xaba799,0xb6c0be,0xc6c3af,0xd0d5d2,0x709fb4,0x426ea0,0x364047):
        old|=np.all(c[:,:3]==list(tint.to_bytes(3,'big')),axis=1)
    return within&(source==0)&(c[:,3]==0)&old

def stand(region,Site):
    a=Site(region,'taishan-weststand','weststand','东区运动场西看台','205495150')
    a.mask=former_grandstand
    a.grade=cap((562.72,309.36,570.61,417.73,.138,1.9))
    for i,n in enumerate(('红区','蓝区','北看台','黄区','南看台'),51):
        tiers(a,i,'西看台 · '+n,.36,coated=True)
    solid(a,include=[5,7,8,14,19,23,28,49,56,57,61,62,65,68],exclude=[51,52,53,54,55],
        no_walls=[5,7,8,14,19,23,28,49,56,57,61,62,65,68])
    a.notes='沿原 129 米看台长轴布置，按五色坐阶的上层板分排注册座位。保留径向楼梯、上下通廊和外挑拱架。'
    approach(a,'south','南端外梯',569.18,422.18,[568.59,4.87,406.7],.26)
    approach(a,'north','北端外梯',568.18,304.23,[568.04,4.85,318.19],.26)
    approach(a,'aisle','二层通廊',566.74,397.68,[560.2,6.71,396.4],3.77)
    approach(a,'field','跑道边',584.61,358.01,[558.62,7.85,363.97])
    habitat(a,[557.1,5.95,363.48],[27,16,108])
    a.assemble()

def former_maker(t,source,c):
    x,y,z=t.mean(1).T
    footprint=(x>1054.6)&(x<1140.26)&(z>650.25)&(z<685.65)
    portals=(x>1049.2)&(x<1055.9)&(z>652.2)&(z<683.67)
    if c is None:return (portals|footprint)&(source=='wall-ground')&(y>-7.9)
    return (source==0)&((footprint&(y>3)&(c[:,3]==0))|((portals|footprint)&np.isin(c[:,3],[40,41,42]))|
         (portals&(c[:,3]==0)&np.all(c[:,:3]==[81,91,92],axis=1)))

def maker(region,Site):
    a=Site(region,'taishan-maker18','maker18','泰山18栋 · 创新创业学院与创客空间','205502513')
    a.mask=former_maker
    a.grade=cap((1050.05,654.69,1053.04,679.54,
        lambda x,z:np.maximum(np.where(z>668,-5.82,-6.74),-1.82-.57*np.maximum(0,np.abs(z-667.9)-2.75)),.9),
        (1054.9,651.18,1139.5,684.73,-1.73,1.8))
    for i,x,z in [(3444,1049.93,652.69),(3445,1049.94,664.09),(7499,1050.28,681.4)]:
        replant(a,i,x,z)
    # The two lips are full-width 22 cm raised curbs terminating the
    # stock pads. Return them to the sides and join the centres to grade.
    original=a.p(66)
    boxes=original.p.reshape(-1,12,3,3)
    pieces=[boxes[i] for i in range(len(boxes))if i not in (25,55)]
    normals=[o for i,o in enumerate(original.normal.reshape(-1,12,3,3)) if i not in (25,55)]
    paints=[o for i,o in enumerate(original.rgb.reshape(-1,12,3)) if i not in (25,55)]
    for i,s,name in ((25,1,'southtoe'),(55,-1,'northtoe')):
        p=boxes[i];v=np.array([1.,0,-.0122]);v/=np.linalg.norm(v)
        low,high=(p@v).min(),(p@v).max()
        if abs(high-low-3.22)>.03:raise ValueError('Maker pad profile changed')
        for u,w in [(low,low+.33),(high-.33,high)]:
            pieces.append(p+(np.interp(p@v,[low,high],[u,w])-p@v)[...,None]*v)
            normals.append(original.normal[i*12:i*12+12])
            paints.append(original.rgb[i*12:i*12+12])
        d=np.array([.0122*s,0,s]);d/=np.linalg.norm(d)
        edge=np.array([(low+.33)*v,(high-.33)*v])+(p@d).max()*d
        edge[:,1]=p[:,:,1].min()
        bridge_steps(a,name,edge,d[[0,2]],run=.34)
    amend(a,66,np.concatenate(pieces),np.concatenate(normals),np.concatenate(paints))
    lobby_benches(a)
    solid(a,include=[0,1,2,8,10,11,15,16,39,41,65,66,84,98,99,112,113,114,115],
          no_walls=[8,15,16,66,67,83,84,112],exclude=[97],style=[10])
    a.notes='保留双向花岗岩外阶、门架、首层展厅及接待台。基于两侧落差在原石阶端头收边、补阶。将重叠的游戏树实例移至外阶侧面。接待组收窄让出过道，移出贴墙的候坐凳并从上板定位六个座席。'
    approach(a,'north','北侧石阶',1051.36,652.02,[1051.4,-1.61,667.9])
    approach(a,'south','南侧石阶',1051.45,683.28,[1051.59,-.8,667.9])
    approach(a,'door','创客空间',1051.28,667.9,[1059.24,.75,667.87],-1.60)
    approach(a,'lobby','展厅',1058.53,667.86,[1064.42,.32,667.84],-1.15)
    habitat(a,[1060,.77,667.9],[10,5,6.1])
    a.assemble()

def northgate(region,Site):
    a=Site(region,'taishan-northgate','tsnorth','泰山宿舍北门')
    solid(a,include=[0,3,4,6,16,18,19,20,21,25,26,45,46,48,62],
          no_walls=[19,20,25])
    a.notes='沿用原作伸缩门收拢姿态，入口中间保留通行净空。'
    approach(a,'entry','门前',837.52,484.31,[825.33,-2.61,483.74])
    approach(a,'inside','门内',815.3,483.29,[826.14,-2.31,484.71])
    a.assemble()

def eastwall(region,Site):
    a=Site(region,'taishan-eastwall','eastwall','东区运动场东门')
    a.grade=cap((669,445.68,672.7,452.52,lambda x,z:.045-.193*(x-669),1.5))
    solid(a,include=[0,1,18,19,20,21,25,30,34,36,38,40,41,42,48,51,82,87,89,95,96],
          no_walls=[0,1,2,3,4,18,19,20,22,25,37,38,82,87,89,97])
    a.notes='坡道、人行小门、球场内坪及两翼围墙。保留原件开启的人行门扇和原位公示牌。'
    approach(a,'entry','紫荆路口',679.78,446.63,[666.4,1.72,447.53])
    approach(a,'track','跑道东侧',658.39,446.61,[668.14,1.98,448.8])
    a.assemble()

def huijing(region,Site):
    a=Site(region,'taishan-huijinggate','huijinggate','东南校门 · 汇景北门')
    solid(a,include=[0,8,9,50,51,58,70,71,79,105,106,121,123,136,140],no_walls=[8,9,10,105,106,121,136,140])
    a.notes='原门房、门禁、抬杆、门前广场、石碑。保留现有校道和汇景隧道的高差。'
    approach(a,'entry','入校侧',955.85,715.74,[956.15,-5.28,702.87])
    approach(a,'square','东广场',974.91,690.38,[981.6,-5.97,695.51])
    approach(a,'inside','校内侧',955.65,687.3,[961.75,-5.62,700.68])
    a.assemble()

def taishan(region,Site):
    for function in [pools,stand,maker,northgate,eastwall,huijing]:
        function(region,Site)
