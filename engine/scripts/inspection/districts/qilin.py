# SPDX-License-Identifier: MIT
"""Three linked pairs of residence blocks. The Blender frame is rigid:
do not drape a window, a storey or a bridge over the terrain grid.
"""
import re
import numpy as np
from furnishings import groups,instances
from structure import approach,solid,amend,bridge_steps,replant
from junctions import tower_landing,end_passage,east_gate,east_return,gallery_flight,paving

PARCEL={31:'1159609636',32:'1159609637',35:'1159609635',36:'1159609640',37:'1159609634',40:'1159609638'}

def shell_contacts(a,shell,linked):
    # The spans of a gallery and the two landings must be solid independently
    # of the close furniture. A printed doormat cannot hold the player up.
    broad=re.compile('踏板|平台|过道板|廊板|廊楼板|肩板|连廊.*板|承重体|楼板|勒脚|架空层|屋面|屋顶|廊道|塔基座|连廊基座|石板|铺地|散水灰缝|防水卷材|扶手|实心栏板|裙墙|外廊横杆|廊.*蓝边梁|圆弧横杆|石坎')
    include=[i for i in shell if broad.search(a.p(i).name)]
    flat=[i for i in shell if re.search('外廊板|连廊楼板|过道板|平台|踏板|楼梯塔东过梁|散水灰缝|半圆门廊石板',a.p(i).name)]
    profiles=paving(a,shell)
    solid(a,include=include+[i for i in profiles if '垫层' in a.p(i).name],
          no_walls=flat+profiles,parts=shell)
    # Only take actual leaf faces, never the lock, insert or hinges.
    block=[]
    for i,ids in linked.items():
        if '门扇' not in a.p(i).name:continue
        src=a.p(i).p
        area=np.cross(src[:,1]-src[:,0],src[:,2]-src[:,0])
        v=src[(np.linalg.norm(area,axis=1)>.28)&(np.abs(area[:,1])<.02)]
        for j in ids:
            obj=a.packet.objects[j]
            tx=np.asarray(obj.get('relative',np.eye(4)[:3]))
            block.extend(v@tx[:,:3].T+tx[:,3])
    if block:a.add('leaves',np.asarray(block),False)

def q31(a):
    tower_landing(a)
    replant(a,10972,987.41,-111.73)
    replant(a,7374,968.0,-109.04)
    bridge_steps(a,'foot',[[979.65,-8.12,-114.30],[982.39,-8.12,-114.29]],[.005,-1],run=.315,rise=.167)
    approach(a,'south','南立面',965.81,-74.48,[969.98,-2.21,-100.67])
    approach(a,'entry','塔梯北口',981.03,-118.1,[976.05,-5.05,-109.72])
    approach(a,'bridge','东连廊',980.43,-110.08,[977.27,-6.84,-112.32],-8.12)
    approach(a,'upper','三层平台',980.11,-111.99,[980.51,-3.73,-121.35],-5.08)
    approach(a,'gallery','北外廊',976.71,-103.94,[958.31,-6.83,-104.11],-8.12)
    approach(a,'roof','屋面连廊',980.66,-103.83,[971.6,12.68,-125.73],10.197)
    a.notes='游戏版补齐顶层落脚板及出口净高。保留原作楼梯塔、东连廊和跨楼层差。沿东连廊北端外缘接到场坪，原楼梯踏板不随地形变形。'

def q32(a):
    end_passage(a)
    replant(a,10971,946.30,-138.69)
    replant(a,10974,987.76,-140.84)
    approach(a,'east','东侧庭院',998.41,-139.15,[976.64,-1.62,-120.67])
    approach(a,'entry','核心筒西侧',946.22,-134.07,[953.8,-6.19,-132.83])
    approach(a,'north','北外廊',971.48,-130.13,[946.23,-3.62,-130.04],-5.08)
    approach(a,'west','西接驳廊',914.22,-130.04,[935.21,-3.75,-130.23],-5.08)
    a.notes='在无房间、窗洞及家具的端墙内留出六层跨楼连接，属游戏整合通道。复用原模型西接驳廊、核心筒和东连廊。首层核心筒目前是外观门洞，未虚构电梯与室内。'

def q35(a):
    east_return(a)
    replant(a,10978,944.18,-207.86)
    replant(a,3346,971.5,-211.28)
    approach(a,'front','东侧庭院',1002.3,-202.68,[981.12,1.74,-200.0])
    approach(a,'entry','东楼梯',986.52,-204.27,[981.05,-3.9,-208.11])
    approach(a,'bridge','东连廊',979.76,-205.13,[979.55,-.47,-213.01],-1.69)
    approach(a,'gallery','北外廊',977.74,-201.85,[954.25,-.42,-201.88],-1.69)
    a.notes='原作东梯 144 级与西侧过道分开承托，石阶衔接首层台基。保留通往 36 栋的两处连廊。'

def q36(a):
    east_gate(a)
    replant(a,10849,871.0,-207.0)
    replant(a,3288,928.73,-208.26)
    replant(a,15045,885.55,-207.66)
    # Finish the return from the open western canopy to the existing first
    # landing. Trim the end of one short ground-floor infill, leaving columns.
    v=a.p(3828).p.copy()
    k=(v[:,:,2]<-212.25)&(v[:,:,2]>-213.05)
    if not k.any():raise ValueError('Check western brick return')
    v[:,:,2][k]-=2.48
    amend(a,3828,v)
    bridge_steps(a,'foot',[[876.38,-5.11,-214.72],[876.38,-5.11,-213.23]],[-1,-.002],run=.28,rise=.179)
    approach(a,'front','北立面',907.72,-244.75,[920.9,3.14,-221.91])
    approach(a,'entry','西雨棚',870.58,-213.98,[879.79,-3.06,-210.51])
    approach(a,'west','西楼梯平台',878.16,-213.72,[877.45,-.47,-209.8],-1.69)
    approach(a,'gallery','南外廊',976.85,-216.84,[950.57,-.33,-216.96],-1.69)
    a.notes='使用原作 144 级双跑楼梯。游戏版在首层西侧柱间收短一块填充墙，并按落差补接阶。东端栏板收口至 35 栋连廊，接缝用盖板收平。'

def q37(a):
    gallery_flight(a)
    replant(a,10801,817.9,-274.4)
    replant(a,10805,831.96,-288.76)
    approach(a,'yard','内院阶梯',838.52,-281.27,[827.56,-3.85,-281.33])
    approach(a,'entry','四柱半圆门廊',814.3,-286.47,[825.13,-5.32,-286.42])
    approach(a,'arc','半圆连廊',822.91,-286.59,[817.89,-3.57,-286.28],-4.82)
    approach(a,'north','北外廊',829.14,-276.75,[854.38,-3.44,-276.73],-4.82)
    a.notes='原作四根圆柱、圆弧连廊、北廊和方格洞楼梯塔，保留与 40 栋的同标高连接。内院增加一处可拆分的双段接梯，属于游戏设计。'

def q40(a):
    replant(a,15055,857.66,-288.21)
    approach(a,'front','北立面',896.02,-328.67,[916.9,-.3,-304.62])
    approach(a,'entry','西山墙门牌',811.45,-298.78,[822.11,-4.62,-301.6])
    approach(a,'gallery','南外廊西口',830.71,-296.51,[862.9,-3.44,-296.39],-4.82)
    approach(a,'east','东段',987.63,-290.59,[981.14,-4.21,-304.65])
    a.notes='复用原作坡地台基与西山墙门牌，保留 37 栋半圆连廊的开敞端头。'

def install(region,Site,number):
    a=Site(region,'qilin-south-'+str(number),'qilin'+str(number),'启林南 '+str(number)+' 栋',PARCEL[number])
    shell,linked=groups(a.packet)
    globals()['q'+str(number)](a)
    shell_contacts(a,shell,linked)
    a.models.authored([a.p(i)for i in shell]+a.extra)
    instances(a,linked)
    a.assemble()

def qilin(region,Site):
    for number in PARCEL:install(region,Site,number)
