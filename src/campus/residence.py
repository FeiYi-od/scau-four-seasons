# SPDX-License-Identifier: GPL-3.0-only
"""1934 五山老宿舍。四栋轮廓逐一校正，照片、结构推定见 residence.md。"""
import bpy,sys,json,math
from pathlib import Path
from random import Random
import numpy as np
HERE=Path(__file__).resolve().parent
if str(HERE) not in sys.path: sys.path.insert(0,str(HERE))
import archkit as kit
REPLACE_IDS={516062691,516062693,516063459,516063460}
URL='https://scau.edu.cn/2025/0220/c18772a399734/page.htm'
# Local rects: west, east, south, north. SW faces the opposite direction.
PLANS={
516062691:('西北',(-15.40,12.12,-11.78,7.27),[(-22.15,-15.40,1.93,12.02),(-18.22,-15.4,-11.78,1.93),(12.12,22.14,-11.78,11.75)]),
516062693:('东北',(-14.51,12.61,-11.63,6.84),[(-22.46,-14.51,-11.63,10.52),(12.61,22.44,-11.63,11.62)]),
516063459:('西南',(-8.08,17.54,-10.34,5.70),[(-17.53,-8.08,-4.45,10.55),(-9.40,-8.08,-10.34,-4.45)]),
516063460:('东南',(-13.26,13.17,-12.83,7.29),[(-23.72,-13.26,-12.83,13.71),(13.17,24.,-1.91,12.45),(13.17,16.88,-12.83,-1.91)])
}
W='宿舍清水墙';D='宿舍深色砖';S='基座花岗石';C='女儿墙收边';P='走廊米白漆';M='铝窗框';F='黑色龙骨';B='内衬阴影';H=3.48
def palette():
    kit.palette.update({
      W:('B66445',.8,0,'brick'),D:('894833',.86,0,'brick'),
      '土红窗楣':('994932',.81,0,''),'砖缝':('6E5447',.84,0,''),
      '宿舍露台':('A6A398',.83,0,'plaster'),'框灰':('C5C1AD',.49,.14,''),
      '宿舍茶玻':('594D40',.30,.17,''),'宿舍青玻':('365061',.18,.21,''),
      '宿舍灰玻':('527075',.22,.14,''),'宿舍暗玻':('24393C',.22,.15,'')})
    for k in (W,D):
        b=kit.material(k)
        for n in b.node_tree.nodes:
            if n.type=='TEX_BRICK':
                n.inputs['Brick Width'].default_value=.247;n.inputs['Row Height'].default_value=.075
                n.inputs['Mortar Size'].default_value=.0045
                n.inputs['Mortar'].default_value=kit.rgb('755F55')
                n.inputs['Color2'].default_value=kit.rgb('7D3925' if k==W else '572C20')
            elif n.type=='VALTORGB':
                n.color_ramp.elements[0].position=.31
                n.color_ramp.elements[0].color=kit.rgb('402D21')
            elif n.type=='MIX_RGB':n.inputs[0].default_value=.66

def elevation(terrain,x,y):
    i=(x+1780)/2-.5;j=(1270-y)/2-.5;u,v=int(i),int(j);a,b=i-u,j-v
    return float((1-b)*((1-a)*terrain[v,u]+a*terrain[v,u+1])+b*((1-a)*terrain[v+1,u]+a*terrain[v+1,u+1]))

class Hall(kit.Build):
    def __init__(self,uid):
        self.uid=uid
        label,self.core,self.wings=PLANS[uid]
        super().__init__('五山宿舍 · '+label)
        self.rand=Random(uid)
        self.old=uid==516063459
    def facade(self,start,end,n,style):
        x,y=start;dx=end[0]-x;dy=end[1]-y;length=math.hypot(dx,dy)
        a=math.atan2(dy,dx);c=math.cos(a);s=math.sin(a)
        # wall follows CCW perimeter, positive depth faces outdoors
        def loc(u,v,h):return x+c*u+s*v,y+s*u-c*v,h
        def box(u,w,v,d,lo,hi,mat):
            if hi-lo>.001 and w>.001:self.box(*loc(u,v,(lo+hi)*.5),w,d,hi-lo,mat,a)
        def solid(l,r,lo,hi,mat=W):box((l+r)*.5,r-l,-.157,.314,lo,hi,mat)
        def frame(u,w,lo,hi,stair,ground):
            mat=self.rand.choice(['宿舍青玻','宿舍灰玻','宿舍青玻','宿舍暗玻','宿舍灰玻','宿舍茶玻'])
            box(u,w,-.257,.034,lo,hi,B)
            box(u,w,-.19,.038,lo,hi,mat)
            t=hi-.46
            for j in range(4):box(u+(j/3-.5)*w,.052,-.141,.085,lo,hi,M)
            for h in (lo,t,hi):box(u,w,-.141,.085,h-.031,h+.031,M)
            if self.rand.random()<.32 and not stair:
                # tilted-out transom
                for j in range(4):
                    v=u+(j/3-.5)*w
                    self.rod(loc(v,.127,t+.068),loc(v,-.113,hi),.023,M,5)
                box(u,w,.127,.055,t+.044,t+.091,M)
                self.face([self.vertex(loc(u+du,v,h)) for du,v,h in [(-w/2,.127,t+.067),(w/2,.127,t+.067),(w/2,-.113,hi),(-w/2,-.113,hi)]],'宿舍灰玻')
            if ground or stair:
                for j in range(10):box(u+(j/9-.5)*w,.019,.012,.025,lo,hi,'框灰')
                for h in (lo,lo+.74,hi-.49,hi):box(u,w+.04,.016,.036,h-.013,h+.013,'框灰')
            box(u,w+.16,-.08,.378,lo-.08,lo,S if not self.old else F)
            box(u,w+.17,.009,.025,hi,hi+.236,'砖缝')
            for j in range(16):box(u+(j-7.5)*(w+.17)/16,(w+.17)/16-.007,.026,.02,hi+.003,hi+.23,'土红窗楣')
        def door(u,w):
            self.g('门厅与踏级')
            box(u,w,-.306,.024,.24,2.63,B)
            for j in [-1,1]:
                box(u+j*(w/2-.052),.089,-.063,.21,.24,2.66,S)
                box(u+j*(w/2+.063),.093,.047,.114,.22,2.72,S)
            box(u,w+.42,.109,.29,2.6,2.76,S)
            box(u,w+.55,.178,.45,2.76,2.82,F)
            for k in range(3):box(u,2.66-k*.18,.72-.207*k,1.44-.414*k,-.25,.097*(k+1),S)
            for k in range(9):box(u-w*.48+.031*k,.022,.018,.08,.3,2.58,M)
            box(u-1.35,.47,.014,.048,.96,2.48,'剁斧花岗石')
            if self.uid==516062691:
                box(u-.928,.304,.064,.038,1.81,2.14,'朱陶面砖')
        self.g('砌体')
        top=n*H+.28
        solid(0,length,-.67,.24,D)
        box(length*.5,length,.012,.058,.16,.26,S)
        front=style=='front'
        count=9 if front else max(1,round(length/3.18))
        if style=='side':count=max(2,round(length/3.53))
        if style=='blank' or length<2.55:count=0
        if style=='wing' and length>5.5:
            count=1
        for k in range(count):
            pitch=length/count
            u=(k+.5)*pitch
            stair=front and k==4
            w=(1.69 if stair else min(1.49,.52*pitch))
            if style=='wing':
                u=1.5 if k==0 and start[0]<0 else length-1.55;w=1.26
            l=0 if k==0 else k*pitch
            r=(k+1)*pitch
            self.g('砌体')
            solid(l,u-w/2,.24,top)
            solid(u+w/2,r,.24,top)
            last=.24
            if stair:
                door(u,w);last=2.63
            for level in range(n-int(stair)):
                lo=level*H+(3.61 if stair else 1.21);hi=lo+2.06
                self.g('砌体')
                solid(u-w/2,u+w/2,last,lo)
                self.g('钢窗与窗楣')
                frame(u,w,lo,hi,stair,level==0)
                last=hi
            self.g('砌体')
            solid(u-w/2,u+w/2,last,top)
        if not count:solid(0,length,.24,top)
        if style not in ('blank','wing'):
            self.g('檐口与落水')
            for u in ([.23,length-.23] if length>12 else [.23]):
                self.rod(loc(u,.085,.31),loc(u,.085,top+.61),.061,F if self.old else '框灰',8)
                for k in range(n):
                    z=k*H+1.36
                    box(u,.157,.052,.21,z,z+.059,M)
                self.rod(loc(u,.085,.33),loc(u,.23,.125),.06,M,8)
        if front:
            self.g('檐口与落水')
            for b in (0,length/2+1.):
                box(b+length/4-.5,length/2-1,.027,.061,2*H+.23,2*H+.41,S if self.old else P)
    def vertex(self,p):
        self.verts.append(p);return len(self.verts)-1
    def floor(self,rect,n):
        l,r,b,t=rect;w=r-l;d=t-b;cx=(l+r)/2;cy=(b+t)/2;z=n*H+.28
        self.g('露台与压顶')
        self.box(cx,cy,z-.12,w-.035,d-.035,.24,'宿舍露台')
        for j in range(1,round(w/3)):
            self.box(l+j*w/round(w/3),cy,z+.003,.019,d-.37,.009,S)
        for j in range(1,round(d/3)):
            self.box(cx,b+j*d/round(d/3),z+.003,w-.37,.019,.009,S)
        for sign in (-1,1):
            x=cx+sign*(w/2-.095);y=cy+sign*(d/2-.095)
            for k,mat in enumerate((W if n==2 else (S if self.old else P),C)):
                z0=z+(.59 if k else 0);h=.079 if k else .59;th=.266 if k else .19
                self.box(x,cy,z0+h/2,th,d-.207,h,mat)
                self.box(cx,y,z0+h/2,w-.172,th,h,mat)
        if n==3:
            # Small raised portion of rear coping seen against the trees.
            self.panel([(cx-2.1,z+.63),(cx+2.1,z+.63),(cx+2.1,z+1.01),(cx,z+1.68),(cx-2.1,z+1.01)],b+.095,.19,P)
            for sign in (-1,1):
                self.rod((cx,b+.095,z+1.68),(cx+sign*2.1,b+.095,z+1.01),.113,C,5)
                xx=cx+sign*(w/2-.69)
                for j in range(5):
                    yy=cy+(j-2)*d*.216
                    self.box(xx,yy,z+.255,.038,.038,.51,M)
                self.box(xx,cy,z+.51,.04,d*.869,.04,M)
            for j in range(6):
                self.box(cx+(j-2.5)*2.49,cy,z+.036,2.40,1.62,.07,C)
                self.box(cx+(j-2.5)*2.49,cy,z+.077,2.24,1.46,.019,S)
            return
        if w>5 and d>9:
            self.g('露台与晒架')
            x=cx;y=cy-.1*d
            if self.uid in (516063459,516062693) or l>0:
                for i in (-1,1):
                    for j in (-1,0,1):
                        self.box(x+i*2.1,y+j*3.8,z+1.17,.085,.085,2.34,M)
                for j in range(7):self.box(x,y+(j-3)*1.265,z+2.35,4.49,.066,.119,M)
                self.box(x,y,z+2.435,4.64,8.04,.055,'框灰')
                for j in range(20):self.box(x+(j-9.5)*.228,y,z+2.476,.056,8.04,.04,P)
            else:
                self.box(x,y,z+.93,w*.59,4.2,1.86,P)
                self.box(x,y,z+1.917,w*.61,4.41,.118,C)
            for j in (-1,1):
                x=cx+j*(w/2-.63)
                for k in range(5):self.box(x,cy+(k-2)*d*.212,z+.58,.043,.043,1.16,M)
                self.box(x,cy,z+1.159,.04,d*.85,.04,M)
    def generate(self):
        for i,rect in enumerate([self.core]+self.wings):
            l,r,b,t=rect;n=2 if i else 3
            self.floor(rect,n)
            self.facade((r,t),(l,t),n,'front' if not i else ('blank' if t<self.core[3] else 'wing'))
            self.facade((l,b),(r,b),n,'back')
            for side in (-1,1):
                x=l if side<0 else r
                if i==0:
                    self.g('砌体')
                    self.box(x-side*.138,(b+t)/2,(n*H+.28)/2,.274,t-b,n*H+.28,W)
                    continue
                outer=(x<self.core[0] if side<0 else x>self.core[1])
                a=b if outer else self.core[3]
                if t-a<.13:continue
                p,q=(x,a),(x,t)
                self.facade(*( (p,q) if side>0 else (q,p) ),n,'side')
    def emit(self,col,xy,z,a):
        out=[]
        for (group,bev),(verts,faces,ids,smooth,mats) in self.groups.items():
            if not verts:continue
            mesh=bpy.data.meshes.new(self.name+group);mesh.from_pydata(verts,[],faces)
            for m in mats:mesh.materials.append(kit.material(m))
            mesh.polygons.foreach_set('material_index',ids);mesh.update()
            ob=bpy.data.objects.new(mesh.name,mesh);col.objects.link(ob)
            ob.location=(*xy,z);ob.rotation_euler.z=a
            ob['五山老宿舍']=True;ob['定位资料']='OSM way '+str(self.uid);ob['形制依据']=URL
            ob['层次']='主楼三层，侧翼两层。背面分窗和露台构件属推定。';out.append(ob)
        return out
def build(parent_collection):
    palette()
    terrain=np.load(HERE/'build'/'relief.npy',mmap_mode='r')
    objects=[]
    for rec in json.loads((HERE/'geo'/'base.json').read_text())['buildings']:
        uid=rec['id']
        if uid not in PLANS:continue
        x,y=rec['center'];p,q=rec['xy'][:2]
        a=math.atan2(q[1]-p[1],q[0]-p[0])+math.pi*.5+math.pi*(uid==516063459)
        h=Hall(uid);h.generate();objects+=h.emit(parent_collection,(x,y),elevation(terrain,x,y),a)
    return objects
