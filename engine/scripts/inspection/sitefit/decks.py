# SPDX-License-Identifier: MIT
"""Derive draw masks from installed source spans. No new plane, no editing the GLBs."""
from fixed import *
import re, argparse

# Grain uses an already jointed surface, tile restores the metric ceramic swatch,
# granite is reserved for outdoor mineral floors. Inlays and risers keep their paint.
GRAIN,TILE,GRANITE=1,2,3
def select(key,name,rgb,y,area):
    def ink(s):return (rgb==[int(s[k:k+2],16)for k in (0,2,4)]).all(1)
    def high(z):return abs(y-z)<.0021
    if key.startswith('qilin'):
        if name=='室内 0.80 m 分格地砖铺装':return GRAIN,high(-8.30)
        if re.search('通长外廊板|[东西南北]过道板|棚下硬地$|连廊下硬地$|接驳铺地$',name):return GRAIN,area>.004
        if name in ['阳台后室内楼板','南段室内楼板','北段室内楼板']:return TILE,area>.02
        if re.search('连廊.*(平台|平台板|楼板)$|跨栋通道 · 楼板与门槛',name):return GRANITE,area>.035
    if key=='eastlab':
        if '活动地板与周边踢脚'in name:return GRAIN,high(13.9424)&(ink('98825a')|ink('8e8063'))
        if '楼板与走廊梁柱'in name:return GRAIN,ink('8b826b')
    if key=='dorm9':
        if '瓷砖实缝'in name:return GRAIN,(area>.01)&high(-1.7527)
        if '架空层 · 柱廊'in name:return GRAIN,ink('68685d')
        if '真楼板和分隔墙'in name or '转接平台'in name:return GRAIN,ink('93937c')
    if key=='ts13'and '逐片地砖'in name:return GRAIN,high(-10.9)
    if key=='archives'and name in ['室内 · 首层中庭地面','室内 · 中庭回廊楼板']:return TILE,area>1
    if key=='maker18'and re.fullmatch('TS18 · (首层室内地坪|[234]层楼板)',name):return TILE,area>1.
    if key=='hospital'and name.startswith(('IN1_两翼走廊','IN1_门厅')):return TILE,ink('d8c4aa')&high(-8.32)
    if key=='infobldg'and re.fullmatch('中庭 · (.*回廊(楼板)?|首层大厅地坪)',name):return TILE,area>1
    if key=='eastpool'and name=='TS09 · 池岸大格防滑铺装':return GRAIN,area>.03
    if key=='weststand'and name in ['TS08 · 临跑道前坪铺装','TS08 · 二层前通廊结构楼板']:return GRANITE,area>.25

def mark(part):
    m=part.resource
    if not part.spans or part.albedo is not None or 'COLOR_0' not in part.prim['attributes']:return
    material=part.material.get('name')
    if material not in ('paint','TS13','qilin37.studio.facade','garden paint'):return
    candidates=[]
    for i,n,uid in part.spans[:1]if part.repeated else part.spans:
        o=m.objects.get(uid)
        if not o:continue
        name=o['name']
        if part.repeated and len({re.sub('[0-9]+','#',m.objects.get(k,{}).get('name',''))for _,_,k in part.spans})>1:continue
        if select(m.key,name,np.zeros((1,3)),np.zeros(1),np.zeros(1))is not None:candidates.append((i,n,uid))
    if not candidates:return
    p=part.positions()
    colour=np.rint(part.attrib('COLOR_0')[:,:3]*255).astype(int)
    selected=np.zeros(len(part.index),dtype='u1')
    stats={}
    dominant=0j
    for i,n,k in candidates:
        name=m.objects[k]['name'];ix=part.index[i:i+n];tri=p[ix]
        h=tri[:,:,1];e=tri[:,1]-tri[:,0];f=tri[:,2]-tri[:,0]
        area=.5*np.cross(e,f)[:,1]
        style,gate=select(m.key,name,colour[ix[:,0]],h.mean(1),area)
        take=(np.ptp(h,axis=1)<.002)&(area>.0009)&gate
        if not take.any():continue
        require(not selected[i:i+n][take].any(),'Conflicting deck')
        selected[i:i+n][take]=style
        sides=np.stack([e[take],f[take],e[take]-f[take]],axis=1)
        length=np.linalg.norm(sides,axis=2)
        leg=sides[np.arange(len(sides)),np.argsort(length,axis=1)[:,1]]
        dominant+=np.sum((leg[:,0]+1j*leg[:,2])**4/np.maximum(.001,(leg*leg).sum(1)))
        for j,(_,_,uid)in enumerate(part.spans if part.repeated else [(i,n,k)]):
            stats[uid]=dict(name=m.objects[uid]['name'],style=style,triangles=int(take.sum()),area=round(float(area[take].sum()),3))
    target=profile(part,selected,np.angle(dominant)/4)
    if target:return target,stats

def profile(part,selected,axis):
    m,material=part.resource,part.material.get('name')
    idx=np.flatnonzero(selected)
    if not len(idx):return
    # Mark the vertices of the existing top triangles. Check both material
    # ownership and adjacent triangles on indexed (including shared) vertices.
    vertex=np.zeros(len(part.local),dtype='u1')
    vertex[part.index[idx]]=selected[idx,None]
    emitted=vertex[part.index]
    require(np.all(emitted[idx]==selected[idx,None]),'Overlapping floor styles')
    unintended=(selected==0)&(emitted.min(1)>0)
    require(not unintended.any(),('Shared whole polygon',m.key,int(unintended.sum())))
    styles=selected[idx]
    cuts=np.r_[0,np.flatnonzero((np.diff(idx)!=1)|(np.diff(styles)!=0))+1,len(idx)]
    spans=[[int(idx[i]),int(k-i),int(styles[i])]for i,k in zip(cuts[:-1],cuts[1:])]
    # Trim large runs of repeating boxes. Content is still indexed by the
    # original first triangle so user picks and Agent queries never move.
    packed=[]
    for first,count,style in spans:
        if packed:
            prev=packed[-1]
            if (prev[1],prev[2])==(count,style) and (len(prev)==3 or first==prev[0]+prev[3]*prev[4]):
                if len(prev)==3:prev.extend([first-prev[0],2])
                else:prev[4]+=1
                continue
        packed.append([first,count,style])
    return dict(name=part.node['name'],vertices=len(vertex),faces=len(part.index),material=material,
                axis=round(float(axis),6),runs=packed)

def build(book,folder):
    out={};measures={}
    for row in book['files']:
        key=row['asset']
        if not key.startswith('qilin')and key not in ('ts13','eastlab','dorm9','maker18','infobldg','hospital','archives','eastpool','weststand'):continue
        m=Model(row);parts=[];inspected={}
        for p in m.parts():
            result=mark(p)
            if not result:continue
            target,stats=result
            parts.append(target);inspected.update(stats)
        require(parts,'No finish matched '+key)
        out[key]=dict(sha256=row['sha256'],parts=parts)
        measures[key]=inspected
        print(key,len(parts),'meshes,',len(inspected),'surfaces,',sum(v['triangles']for v in inspected.values()),'faces')
    folder.mkdir(exist_ok=True,parents=True)
    write(folder/'surfaceDecks.json',out)
    write(folder/'ledger.json',measures,True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('survey',type=Path);p.add_argument('out',type=Path)
    a=p.parse_args()
    build(read(a.survey),a.out)
