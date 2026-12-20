# SPDX-License-Identifier: MIT
"""Centre district. Preserve the different entrance directions and original pivots."""
import numpy as np
from structure import adjusted,amend,swing,old_facade,approach,cap,habitat,solid,bridge_steps,replant

def archives(region,Site):
    a=Site(region,'center-archives','archives','华南农业大学档案馆')
    # The technical foundation is capped above the authored red carpet.
    # Leave it under the real lobby slab and retain the raised tower plinths.
    foundation=a.p(0).p.copy()
    foundation[:,:,1]=np.minimum(foundation[:,:,1],5.095)
    amend(a,0,foundation)
    ids=[53,54,55,56]
    swing(a,ids,(-483.211,-91.776),np.pi*.5,lambda p:p[:,2]<-91.135)
    swing(a,ids,(-482.936,-90.491),-np.pi*.5,lambda p:p[:,2]>-91.135)
    a.grade=cap((-488,-94,-471,-87,4.815,2.2))
    a.notes='原西门双扇与把手沿铰边打开，毛石基座降至首层中庭地面下；四角塔基保持原高。'
    from galleries import archive_stairs
    archive_stairs(a)
    solid(a,include=[11,12,13,221,222,226,227],no_walls=[0,9,11,12,221,222,226,227],style=[48,52,53])
    approach(a,'entry','西门',-493.61,-89.03,[-483.1,6.98,-91.13])
    approach(a,'atrium','门厅',-481.58,-91.52,[-480.22,6.47,-98.39],5.135)
    approach(a,'gallery','三楼回廊',-481.66,-92.1,[-471.5,10.14,-94],12.88)
    habitat(a,[-475,10,-93],[22,11,18])
    a.assemble()

def gym(region,Site):
    a=Site(region,'center-tianjiabing','tianjiabing','田家炳体育馆')
    replant(a,9810,-100.68,303.68)
    # The forecourt grade continues through the eastern planting strip.
    a.trees[6048]=[-71.,5.67,303.1]
    swing(a,range(88,93),(-96.18,298.83),np.pi*.5,lambda p:p[:,0]<-93.75)
    a.grade=cap((-118.5,196,-69,299.8,4.68,3.7),(-97.5,297,-90.2,301.4,4.73,3.3))
    a.notes='主场、波浪桁架和南北立面来自原模。南侧靠西的玻璃门打开到门厅，门厅背墙保留。'
    solid(a,include=[1,2,87,88,89,93,94,95],no_walls=[0,1,2],style=[88])
    approach(a,'entry','南广场',-95.257,310.1,[-93.71,8.56,298.83])
    approach(a,'vestibule','南门厅',-95.24,296.45,[-95.24,6.45,309.1],4.78)
    habitat(a,[-93.82,9.74,246.7],[47,14,104])
    a.assemble()

def hotel(region,Site):
    a=Site(region,'center-zhuyuan','zhuyuan','竹园宾馆','986109451')
    replant(a,13462,-205.56,294.53,487)
    a.mask=old_facade([-255.3,244.1,-170.35,284.1])
    a.grade=cap((-216.6,288.4,-209,295.52,lambda x,z:.6+.33*(295.3-z),1.86))
    a.notes='R80 校正稿覆盖旧南排及旧门厅。保留原模型处于拉开状态的两扇玻璃门、完整前场和两跑石阶。'
    solid(a,include=[234,245,248,257,258,458,459,460,461,462,463,467,468,470,471,472,477,478,479],
          no_walls=[458,467,233,459],style=[245,248,255])
    approach(a,'entry','南门石阶',-212.88,301.55,[-212.83,5.32,282.42])
    approach(a,'lobby','接待厅',-212.84,277.94,[-212.83,4.73,273.4],3.11)
    habitat(a,[-212.82,5.61,279],[10.5,6.1,15.8])
    a.assemble()

def lakeside(region,Site):
    a=Site(region,'center-zhuyuan-east','bamboo','竹园宾馆湖畔东翼')
    a.grade=cap((-198.6,235.91,-196,243.9,lambda x,z:-1.18+np.maximum(z-237.7,0)*.56,1.9),
        (-180.1,228.4,-172.5,233.3,-2.51,1.6))
    bridge_steps(a,'apron',[[-198.12,-1.08,236.79],[-198.2,-1.08,237.67]],[-1,-.091])
    a.notes='东翼与南排分开分页。外梯、退台和滨湖廊外观来自 R79，房间门保持模型原状。西侧外梯落地处据平台与地面补短接阶。'
    solid(a,include=[151,152,153,155,157,162,163,235],no_walls=[151,152,154,162])
    approach(a,'entry','西侧外梯',-204.58,236.62,[-197.46,1.14,239.92])
    approach(a,'landing','西门平台',-197.58,244,[-197.03,.25,236.5],2.)
    approach(a,'lake','滨湖门廊',-176.2,219.96,[-177.1,-.44,234.3])
    a.assemble()

def info(region,Site):
    a=Site(region,'center-info-building','infobldg','图书馆信息楼','614119185')
    a.mask=old_facade([-546.4,29.9,-502.11,65.4])
    # The source represents the whole curtain wall by a single pane. The
    # two central bays retract behind adjacent glass; keep the transom.
    axis=np.array([.979,0,-.204]);axis/=np.linalg.norm(axis)
    center=np.array([-537.43,0,54.22])
    mid=center@axis
    adjusted(a,23,axis,(mid-1.19,mid+1.19),6.95)
    p=a.p(24).p.copy()
    mask=abs((p-center)@axis)<.28
    p[:,:,1][mask]=np.maximum(p[:,:,1][mask],7)
    amend(a,24,p)
    p=a.p(26).p.copy()
    sign=np.sign((p.mean(1)-center)@axis)
    p+=axis*sign[:,None,None]*1.013
    amend(a,26,p)
    a.grade=cap((-548.9,25.65,-526,57.73,4.29,2.2))
    a.notes='完整新楼替换旧入口与弧廊。按南门竖框让出中间两格，保留横梁上部，接入大厅与中庭弧梯。'
    from galleries import gallery
    gallery(a)
    a.notes+=' 末级到二层回廊按原边线补转角平台和防护栏板。'
    solid(a,include=[6,8,9,13,23,75,79,80,81,82,85],no_walls=[0,6,8,9,13,75,85],style=[23])
    approach(a,'entry','南入口坡阶',-534.16,69.31,[-537.43,6.63,54.22])
    from landscape import Planting
    bed=Planting('info','中庭 · 花槽绿植',348)
    for i in range(9):
        bed.fan(np.array([-538.95+.22*i,4.984,51.46-.045*i]),.46,.82,17,i%3==0)
    a.extra.append(bed.build())
    approach(a,'lobby','中庭',-540.16,49.62,[-537.46,6.65,47],4.47)
    habitat(a,[-537.29,9,42.61],[13,10,24])
    a.assemble()

def historic(region,Site):
    a=Site(region,'center-dingying','dingying','丁颖旧居','693341412')
    a.grade=cap((-499.25,92.68,-496.5,95.38,.29,1.62))
    a.notes='现场立面、老虎窗、阳台与东门廊。老宅门扇沿用封闭状态。'
    solid(a,include=[4,5,144,147,154],no_walls=[3,4,5])
    approach(a,'entry','东门廊',-496.13,99.72,[-499.35,2.74,92.7])
    approach(a,'gable','西山墙',-522.35,96.95,[-507.39,4.25,98.6])
    a.assemble()
    a=Site(region,'center-dulei','dulei','杜雷旧居','1987d96b-5dc1-478d-8bfe-a1ad89806164')
    a.grade=cap((-485.07,89.59,-484.12,90.78,.24,1.5))
    a.notes='南山墙、圆百叶和西门廊，保留住宅外门。'
    solid(a,include=[54,66,76])
    approach(a,'entry','西门',-490.08,92.02,[-484.22,2.60,90.12])
    approach(a,'gable','南山墙',-477.04,100.32,[-479.73,3.99,90.66])
    a.assemble()

def central(region,Site):
    for function in [archives,gym,hotel,lakeside,info,historic]:function(region,Site)
