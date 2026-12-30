# SPDX-License-Identifier: GPL-3.0-only
"""Installable geometry and contact data for QN-006 / OSM 205491391."""
import ast
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from batch import Mesh, box, stable, swatch
from contacts import Site, east

AUTHOR = Path(__file__).resolve().parents[2] / 'heyuan'
RIM = ast.literal_eval(next(n.value for n in ast.parse((AUTHOR/'wings.py').read_text()).body
                           if isinstance(n,ast.Assign) and n.targets[0].id=='RIM'))
DECK = set('轮廓板 两侧楼板 后廊楼板 厅顶板 疏散中平台 后出口外平台 下层出口平台 檐板 东圆弧檐板 高檐天井边'.split())
DECK.add('平台 · 白砖包边')
BLOCK = set('厅侧框柱 后廊上层立柱 梯柱 砾石种植箱 封闭楼梯侧墙 封闭楼梯后墙 一楼侧出口上沿 一楼楼梯间右墙 小门边墙 首层疏散转弯 首层疏散短廊 首层疏散弯道 首层疏散边墙 首层疏散里墙 侧梯墙 楼梯间前墙 中庭白竖井'.split())
DROP = set('建筑基座地坪 通铺方砖 灰瓷地砖 铺地基层 临路平台 平台分缝 平台横缝 车道下行台阶 台阶防滑 平台栏杆 平台水平杆 百毫米釉砖缝 苏铁叶脉 梯级压纹 剪纸羊纹 梯栏座 节点钢钉 侧梯踏脚线 下垂叶簇 帘扣 帘片下沿 软帘筋 帘边筋 帘脚坠条 筒后壁 展牌标题 帘扣 玻璃垫 铆钉 不锈钢扣件 柱内衬 分缝 立柱背缝 竖向嵌缝 踏步砖平缝 踏步砖竖缝 平台浅灰缝 踏鼻灰缝 栏板浅浮雕 踏面三道防滑槽 吊筋 屏体螺丝 叶片 叶茎 留样盒贴 散热孔 风幕出风缝'.split())
DROP.update(['建筑基座地坪','寄伞格 · 卷口管'])
SKIP_MATERIALS = set('家具锌合金拉钉 曲木椅 曲木横枨 脚塞与台垫 灰米坐垫 灯笼暖白纸 挂灯暗铜 笼纸花印 三叶吊扇 金边绿萝 三楼榉木 实木封边'.split())
SKIP = ('消火栓箱','消防标识','贴图','门上圆贴','火锅海报 · 印章','营业时段','监督服务','隐去号码','楼梯餐牌 · ',
        '冷饮','瓶身横标','瓶肩','柜内饮品','柜内瓶盖','罐标','冰店罐饮','扇罩','灯笼分层下座','叶片','寄伞架层板')
# Remove the movable infill of the two interior emergency doors for the walk
# through. Frames, signs, and the measured clear 2.04-m opening remain.
DROP.update('安全磨砂带 应急门玻璃 小门拉手 拉手连接柱 玻璃夹 新春窗花 门贴'.split())


def table_mesh(scene, kind):
    w, seat = (.695, 'd8ad77') if kind=='oak' else (.61, '95bf80')
    if kind=='cross':
        w,seat=.61,'7caf79'
    def slab(x,y,z,a,b,c,colour):
        geo=box(x-a/2,x+a/2,y-b/2,y+b/2,z,z+c)
        if kind=='cross':
            geo=geo @ [[0,1,0],[-1,0,0],[0,0,1]]
        scene.add('set','四人台',geo,colour,kind)
    slab(0,0,.72,2*w,.73,.044,dict(oak='cc9b61',aqua='a4cfda').get(kind,'efe8d8'))
    for s in [-1,1]:
        slab(s*(w-.09),0,0,.046,.49,.72,'83847e')
        for side in [-1,1]:
            x,y=s*w*.46,side*.55
            slab(x,y,.421,.40,.389,.046,seat)
            slab(x,y+side*.185,.462,.39,.044,.365,seat)
            slab(x,y,0,.26,.045,.421,'86694a' if kind=='oak' else '91968d')


def seating(scene, site, tables):
    banks=defaultdict(list)
    count=Counter()
    for x,y,z,kind in sorted(tables):
        level=1+round(z/4.8)
        count[level]+=1
        key=f'heyuan77.dining.{level}.{stable(f"{x:.3f}/{y:.3f}")}'
        scene.instances.setdefault(kind,[]).append(((x,y,z),key,f'{level}层四人台 {count[level]}'))
        if kind=='cross':
            site.block(x-.72,x+.72,y-.61,y+.61,z,z+.8)
        else:
            w=.695 if kind=='oak' else .61
            banks[round(y,3),z].append((x-w,x+w))
    for (y,z), ranges in banks.items():
        a,b=ranges[0]
        for left,right in ranges[1:]:
            if left>b+.045:
                site.block(a,b,y-.72,y+.72,z,z+.8)
                a=left
            b=right
        site.block(a,b,y-.72,y+.72,z,z+.8)
    for kind in scene.instances:
        table_mesh(scene,kind)
    print('four-seat settings',dict(count))
    assert count=={1:248,2:306,3:177}


def reduce_plates(t, name):
    # The last western bay's overhang and balustrade were wider than the gap
    # to existing stair 148. Keep the wall fixed; tuck the outer detail back
    # into 0.79 m along the normal (remaining 0.39 m clear of the stair).
    if name.startswith('后勤外墙'):
        normal=np.array([-20.1,8.9])/np.hypot(20.1,8.9)
        t=t.copy()
        d=(t[:,:,:2]-RIM[-1]) @ normal
        t[:,:,:2]-=np.maximum(d-.27,0)[:,:,None]*.875*normal
    return t


def lod(t, colour, name):
    # Straight extruded type has parallel outlines. Preserve both readable
    # faces of the original drawing, dropping the sub-1cm connecting rim.
    if len(t)>90 and np.ptp(t,axis=(0,1)).min()<=.011:
        axis=int(np.argmin(np.ptp(t,axis=(0,1))))
        cap=np.ptp(t[:,:,axis],axis=1)<.00004
        if cap.any():
            return t[cap],colour[cap]
    # Common.rod creates an n-quad band and two n-gons. Test connectivity
    # before replacing rings, to avoid changing arbitrary n-sided geometry.
    n=(len(t)+4)//4
    if 10<=n<=96 and len(t)==4*n-4:
        band=t[:2*n].reshape(n,2,3,3)
        a=band[:,0,0]
        b=band[:,1,2]
        if (np.allclose(band[:,0,1],np.roll(a,-1,axis=0),atol=.0001) and
                np.allclose(band[:,0,2],np.roll(b,-1,axis=0),atol=.0001)):
            take=16 if n>=56 else 6
            ids=np.arange(take)*n//take
            a,b=a[ids],b[ids]
            A,B=np.roll(a,-1,axis=0),np.roll(b,-1,axis=0)
            t=np.concatenate([np.stack([a,A,B],1),np.stack([a,B,b],1),
                              np.stack([a[0:1].repeat(take-2,axis=0),a[2:],a[1:-1]],1),
                              np.stack([b[0:1].repeat(take-2,axis=0),b[1:-1],b[2:]],1)])
            return t,np.broadcast_to(colour[0], (len(t),4))
    return t,colour


def run(work, topo, out):
    scene=Mesh()
    site=Site(scene,json.loads((topo/'terrain.json').read_text()))
    palette,parts=json.loads((work/'parts.json').read_text())
    points=np.load(work/'source.npy',mmap_mode='r')
    colours=np.load(work/'colours.npy',mmap_mode='r')
    tally=Counter()
    tables=[]
    for group,full,m,i,j in parts:
        name=re.sub(r'\.\d+$','',full)
        if name in DROP or name.startswith(SKIP):
            continue
        t=points[i:j]
        rgba=colours[i:j]
        if name.startswith(('餐桌椅组合','四人方台')):
            top=t[:50].reshape(-1,3)
            x,y=(top.min(0)+top.max(0))[:2]/2
            kind='cross' if np.ptp(top[:,0])<1 else ('aqua' if '蓝' in m else 'mint')
            tables.append((float(x),float(y),4.8 if group=='43' else 0.,kind))
            continue
        if group in {'47','48','49','50'} and m=='实木封边':
            for rim in t.reshape(-1,68,3,3):
                a,b=rim.min((0,1)),rim.max((0,1))
                assert np.allclose((b-a)[:2],[1.39,.73],atol=.001)
                tables.append((*map(float,(a+b)[:2]/2),9.6,'oak'))
            continue
        if group in {'46','47','48','49','50'} and (m in SKIP_MATERIALS or m.startswith('桌贴')):
            continue
        if name=='悬垂软帘' and abs(t[:,:,0].mean())<.92:
            continue
        if name=='入口摆帘' and abs((t.mean((0,1))-east([1.9,0,1])) @ (east([1,0,0])-east([0,0,0])))<1.1:
            continue
        if name=='悬垂软帘':
            # Retain the exact top edge, silhouette and billow of each strip.
            band=t.reshape(16,10,2,3,3)
            a,b=band[::2,::5,0,0],band[1::2,::5,0,1]
            c,d=band[1::2,4::5,0,2],band[::2,4::5,1,2]
            t=np.concatenate([np.stack([a,b,c],2),np.stack([a,c,d],2)]).reshape(-1,3,3)
            rgba=rgba[:len(t)]
        if name=='轮廓板' and t[:,:,2].max()<14:
            t=t.copy()
            cap=t[:,:,2].max()
            t[:,:,2][t[:,:,2]>cap-.0001]=round(cap,1)
            rgba=rgba.copy()
            rgba[t[:,:,2].min(1)>cap,:3]=swatch('c7c3b8' if cap>9 else 'bbbab5')
        if name in DECK:
            site.upward(t)
        if name in BLOCK:
            a,b=t.min((0,1)),t.max((0,1))
            site.block(a[0],b[0],a[1],b[1],a[2],b[2])
        if group not in {'61','62','42','43','47','48','49','50'}:
            t,rgba=lod(t,rgba,name)
        t=reduce_plates(t,name)
        # Suppress micro-geometry from high-resolution still renders. Keep
        # structural pieces, typography, treads, and the atrium uninterrupted.
        if group in {'61','62','40','41','42','43','46','47','48','49','50'} and len(t)>150:
            area=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)
            threshold=.0025 if group in {'61','62'} else .004
            if name.startswith('下层餐区'):
                threshold=.024
            if m=='方管烤漆' and group in {'47','48','49','50'}:
                # Frame and seat furniture is carried by the instances.
                tkeep=t[:,:,2].max(1)>10.35
                t,rgba,area=t[tkeep],rgba[tkeep],area[tkeep]
            if '档口字' not in name and not name.startswith('三楼 · '):
                keep=area>threshold
                t,rgba=t[keep],rgba[keep]
        if not len(t):
            continue
        if name in ('银灰铝板圆柱','大堂外银柱'):
            # Original, coplanar circular end caps are invisible inside the join.
            keep=np.ptp(t[:,:,2],axis=1)>.02
            t,rgba=t[keep],rgba[keep]
        if name in ('羽状小叶','雨棚釉带','外推扇边','驳爪','灯箱彩印','餐牌图案'):
            keep=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)>.00042
            t,rgba=t[keep],rgba[keep]
        if not len(t):
            continue
        # Each original material retains its albedo in linear vertex colours.
        # One skin for paired glazed panes prevents two layers of tinted glass.
        finish='metal' if palette[m][5]>.4 else 'stone'
        if palette[m][3]<.99:
            finish='vinyl' if palette[m][3]<.4 else 'glass'
            if len(t)==12:
                areas=np.linalg.norm(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]),axis=1)
                n=int(np.argmax(areas))//2
                t,rgba=t[n*2:n*2+2],rgba[n*2:n*2+2]
        tally[group]+=len(t)
        scene.add('g'+group+'.'+stable(name),name,t,rgba,finish)
    # The atrium had 2,200 tiny tile solids and an overlapping bedding slab.
    slab=box(-15,15,0,26.4,-.27,0)
    scene.add('atrium','中庭瓷砖地坪',slab,'c1bfb6')
    site.upward(slab)
    site.perimeter(RIM)
    site.flights()
    site.rails()
    site.plaza()
    seating(scene,site,tables)
    print('collection triangles',dict(tally))
    scene.build(out/'heyuan77.glb.gz')
    data=site.record()
    print('contacts',len(data['support']),len(data['walls']),data['entry'],data['bounds'])
    (out/'site.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')


if __name__=='__main__':
    run(*[Path(q) for q in sys.argv[1:]])
