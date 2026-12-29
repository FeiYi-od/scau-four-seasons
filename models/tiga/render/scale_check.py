# SPDX-License-Identifier: GPL-3.0-only
"""Read actual skinned world bounds and lens geometry of the six campus shots."""
from pathlib import Path
import sys,ast,math
sys.path.insert(0,str(Path(__file__).parent))
from import_model import *
from math import radians
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene;s.render.fps=24
items,hero=rig()
arm=b.data.objects['StageRig']
source=(out/'location.py').read_text(encoding='utf-8-sig')
exec(source[source.index('def posebody('):source.index('def shot(')])
def measure():
    b.context.view_layer.update()
    deps=b.context.evaluated_depsgraph_get()
    h={}
    for obj in items:
        if obj.type!='MESH':continue
        ob=obj.evaluated_get(deps)
        co=np.empty(len(ob.data.vertices)*3,dtype=np.float32)
        ob.data.vertices.foreach_get('co',co)
        M=np.asarray(ob.matrix_world,dtype=np.float64)
        z=co.reshape(-1,3)@M[2,:3]+M[2,3]
        h[obj.name]=(float(z.min()),float(z.max()))
    lo=h['TigaBody'][0];hi=h['Stage_Mask_Silver'][1]
    return dict(foot=lo,crown=hi,height=hi-lo,highest=max(a[1] for a in h.values()))
rows={'rest':measure()}
def shot(name,place,yaw,eye,at,focal,aspect,light,pose='Idle',frame=0,roll=0,look=14,tilt=0):
    hero.matrix_world=Matrix.Translation(place)@Matrix.Rotation(radians(yaw),4,'Z')
    posebody(pose,frame,look,tilt)
    result=measure()
    result.update(ground=place[2],horizontal=math.dist(place[:2],eye[:2]),scale=list(hero.scale),pose=pose,frame=frame,eye=eye,place=place)
    rows[name]=result
for f in ['frames.py','balcony.py']:
    for n in ast.walk(ast.parse((out/f).read_text(encoding='utf-8-sig'))):
        if isinstance(n,ast.Call) and isinstance(n.func,ast.Name) and n.func.id=='shot':
            shot(*[ast.literal_eval(x) for x in n.args],**{k.arg:ast.literal_eval(k.value) for k in n.keywords})
assert len(rows)==7 and abs(rows['rest']['height']-53)<.001
(out/'height.json').write_text(json.dumps(rows,indent=2))
for k,v in rows.items():pp(k,*[round(v[t],4) for t in ('foot','crown','height','highest')])
