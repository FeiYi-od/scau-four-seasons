# SPDX-License-Identifier: GPL-3.0-only
"""Compile the submitted Gym.blend recipe's bird room, retaining its seven courts.
Run with python3 -IB scripts/inspection/shuttles.py [--install] from engine.
No Blender session, web bundle, archived gameplay or external textures required.
"""
from pathlib import Path
import argparse
import gzip
import json
import math
import struct
import sys

ROOT=Path(__file__).resolve().parents[2]
SOURCE='src/campus/arena/indoor'
sys.path.insert(0,str(ROOT.parent/SOURCE))
import model
import engine_layer as geom

def encode(obj):
    return json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()

def block(data,padding=b'\0'):
    return data + padding*((-len(data))%4)

def geometry(data,room):
    buf=bytearray()
    gl=dict(asset=dict(version='2.0',generator='Wushan / indoor.shuttles',
            copyright='SCAU campus contributors / GPL-3.0-only / PR 7'),
            scenes=[dict(nodes=[])],scene=0,nodes=[],meshes=[],materials=[],bufferViews=[],accessors=[])
    def field(v,kind):
        start=len(buf)
        buf.extend(block(struct.pack('<'+'f'*len(v),*v)))
        gl['bufferViews'].append(dict(buffer=0,byteOffset=start,byteLength=len(v)*4,target=34962))
        a=dict(bufferView=len(gl['bufferViews'])-1,componentType=5126,count=len(v)//3,type='VEC3')
        if kind=='position':
            a.update(min=[min(v[i::3]) for i in range(3)],max=[max(v[i::3]) for i in range(3)])
        gl['accessors'].append(a)
        return len(gl['accessors'])-1
    # Use the same ENU triangulator and precalculated font outlines as the original.
    # Keep each court separate so an active match can replace just its net and mat.
    linear=[(v/255/12.92 if v<=10 else ((v/255+.055)/1.055)**2.4) for v in range(256)]
    for layer,rows in room['layers'].items():
        builder=geom._Builder(data)
        for rec in rows:
            builder.add(rec,layer,'bird',(1,0,0,0,0))
        bats={}
        for cell in builder.cells.values():
            for i in range(len(cell.paint)//4):
                r,g,b,k=cell.paint[i*4:i*4+4]
                luminous=k==geom.KIND['light']
                xyz,norm,color=bats.setdefault(luminous,([],[],[]))
                for j in range(3):
                    o=i*18+j*6
                    x,y,z,u,v,w=cell.data[o:o+6]
                    xyz.extend([x,z,-y]);norm.extend([u,w,-v]);color.extend([linear[r],linear[g],linear[b]])
        for luminous,(xyz,norm,color) in bats.items():
            mat=dict(name='灯带' if luminous else '羽馆 · '+layer,doubleSided=True,
                     pbrMetallicRoughness=dict(roughnessFactor=.79,metallicFactor=0))
            if luminous:mat['emissiveFactor']=[.94,.97,1]
            attrs=dict(POSITION=field(xyz,'position'),NORMAL=field(norm,'normal'),COLOR_0=field(color,'color'))
            node=len(gl['nodes'])
            gl['materials'].append(mat)
            gl['meshes'].append(dict(primitives=[dict(attributes=attrs,material=node)]))
            extras=dict(origin=SOURCE+'/training.py#shuttles',layer=layer)
            if layer.startswith('shuttle.'):extras['courtId']='sport.bird.'+str(int(layer.split('.')[1])+1)
            gl['nodes'].append(dict(name='bird.'+layer+('.light' if luminous else ''),mesh=node,extras=extras))
            gl['scenes'][0]['nodes'].append(node)
    gl['buffers']=[dict(byteLength=len(buf))]
    meta=block(encode(gl),b' ')
    return gzip.compress(struct.pack('<4s4I',b'glTF',2,28+len(meta)+len(buf),len(meta),0x4e4f534a)+meta+
                         struct.pack('<I4s',len(buf),b'BIN\0')+buf,compresslevel=8,mtime=0)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install',action='store_true')
    args=parser.parse_args()
    data=model.build(web=True)
    room=data['rooms']['bird']
    x,y,h=room['world']
    assert room['origin'][3]==0 and room['level']=='4F'
    def at(u,v,z):
        return [round(x+u,5),round(h+z,5),round(-y-v,5)]
    entities=[dict(id='sport.bird',name='羽毛球训练馆',p=at(0,0,0),tags=['sport.indoor'],
                   view=dict(kind='model',asset='bird')),
              dict(id='sport.bird.zone',name='综合体育馆 · 四楼羽毛球馆',p=at(0,0,4.4),tags=['interior'],
                   zone=dict(size=[17.19,9.3,67.9],place=True,priority=10))]
    def body(key,name,x,y,z,w,d,t,**extras):
        entities.append(dict(id='sport.bird.'+key,name=name,p=at(x,y,z),
            body=dict(mode='fixed',shape='box',size=[w,t,d],friction=.73),**extras))
    walls=room['layers']['building']
    for i,label in enumerate(('floor','ceiling')):
        _,_,u,v,z,w,d,t,_=walls[i]
        body(label,'训练馆楼板',u,v,z,w,d,t)
    for side in (-1,1):
        suffix='w' if side<0 else 'e'
        body('side.'+suffix,'训练馆侧墙',8.52*side,0,4.75,.34,67.9,9.5)
        body('end.'+suffix,'训练馆端墙',0,33.89*side,4.75,17.19,.32,9.5)
    for j,rec in enumerate(r for r in walls if r[:3]==['@','','bench.1800']):
        _,_,key,u,v,z,yaw=rec
        # The centre of the plank is only 225 mm from the wall. Sit on
        # the front half so the 290 mm body radius clears the wall skin.
        # Keep the bench mesh and its support exactly where the author put it.
        body('bench.'+str(j),'场边长凳',u,v,.2335,.453,1.8,.467,
            seat=dict(slots=[dict(id='seat'+str(i),at=[-math.copysign(.112,u),.2335,d],yaw=math.copysign(math.pi/2,u),
                height=.467,depth=.453,source=SOURCE+'/training.py#bench.'+str(j)) for i,d in enumerate((-.46,.46))]))
    for j in range(7):
        row=room['layers']['shuttle.'+str(j)][0]
        assert row[:3]==['b','court',0.0]
        v=row[3]
        # Destination labels use the upstream lettering and wall palette.
        # Keep them on the room, so replacing the mat never hides the number.
        for side in (-1,1):
            a=-side*math.pi/2
            panel=v+side*2.22
            walls.append(['b','teal',side*8.245,panel,3.075,2.28,.083,.68,a])
            walls.append(['b','oak',side*8.19,panel,2.73,2.28,.035,.036,a])
            walls.append(['t','chalk','SCAU   /   %02d'%(j+1),side*8.194,panel,3.075,1.93,.34,a])
        extra=dict(tags=['sport.singles'])
        if j==3:
            # No connected stair mesh is present in this source. Keep
            # directions to the lobby separate from the explicit floor change.
            link=dict(entrance='arena.point.lobby',room='sport.bird.zone',label='上四楼',
                      lanes=[[at(u,v+s*3.96,0) for u in (-1.1,1.1)] for s in (-1,1)])
            extra.update(anchor=dict(travel=True,target=at(8.125,-1.56,1.23),transfer=link),
                         tags=['sport.singles','sport.featured'])
        entities.append(dict(id='sport.bird.'+str(j+1),name='四楼羽毛球馆 · '+str(j+1)+' 号场',
            p=at(6.12,-1.46,0) if j==3 else at(-5.3,v-2,0),court=dict(sport='badminton',center=at(0,v,0),
                partner=dict(id='sport.bird.chen',name='阿澄',seat='sport.bird.bench.11.seat0',invite='我搭档刚去赶校巴了。你接着打？五分一局，想怎么打？',
                             win='最后这分我可没让啊。还打吗？',loss='要不换你挑打法？这片场还没到点。')),**extra))
        body('net.'+str(j+1),'羽毛球网',0,v,1.15,.042,6.12,.78)
        for side in (-1,1):
            body('post.'+str(j+1)+('.n' if side>0 else '.s'),'网柱',0,v+side*3.05,.79,.082,.082,1.58)
    pack=dict(schema=1,id='campus.shuttles',map='campus',title='综合体育馆 · 四楼羽毛球训练馆',
              requires=['campus.sport','arena'],models=dict(bird='models/bird.glb.gz'),entities=entities)
    for rel,blob in [('public/models/bird.glb.gz',geometry(data,room)),
                     ('content/packs/campus.shuttles.json',json.dumps(pack,ensure_ascii=False,indent=2).encode()+b'\n')]:
        target=ROOT/rel
        if args.install:target.write_bytes(blob)
        elif target.read_bytes()!=blob:raise ValueError('Output differs: '+rel)
        print(rel,len(blob))
if __name__=='__main__':main()
