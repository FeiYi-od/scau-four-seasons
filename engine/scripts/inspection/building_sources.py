# SPDX-License-Identifier: GPL-3.0-only
"""Read the dimensions, frames and entry grades of authored roots.

All paths are inputs. No Blender, Python from the archive, or archived
expressions are executed. The output is portable, keyed by original host.
"""
import argparse
import hashlib
import json
from pathlib import Path
import math


def digest(file):
    with file.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def lower_landing(block, model):
    """Repeat the source's successive 346 mm tread search on its yard grid."""
    x, y = block['uv']
    first = y-block['depth']*.5-1.411
    grid = model['height_grid']
    for count in range(1,11):
        at = first-count*.346-.014
        i,j = math.floor(x),math.floor(at)
        u,v = x-i,at-j
        a,b = grid[i+4],grid[i+5]
        j += 59
        g = ((1-u)*a[j]+u*b[j])*(1-v)+((1-u)*a[j+1]+u*b[j+1])*v
        step = (block['floor']-g-.038)/count
        if 0 < step < .153:
            return dict(treads=count, rise=step, run=.346, apron=1.411,
                        width=3.462 if block['ordinal']==0 else 5.566,
                        outer=first-count*.346-y)
    raise ValueError('Source entry no longer fits its original terrain')


def collect(model,terrain):
    inputs = {'R60/'+f:model/f for f in ('palms.py','layout.json','meta.json','backcourt.blend')}
    inputs.update({'R74/'+f:terrain/f for f in ('anchors.json','model/moves.json','place.py')})
    layout = json.loads((model/'layout.json').read_bytes())
    inventory = json.loads((terrain/'anchors.json').read_bytes())
    moves = json.loads((terrain/'model/moves.json').read_bytes())
    roots = []
    for block in layout['buildings']:
        code = block['code']
        group = '棕榈庭 · '+code+'座 · 高层住宅'
        meshes = {name:row for name,row in inventory.items()
                  if group in row[0] and row[1]=='MESH'}
        if not meshes:
            raise ValueError('Missing source group '+group)
        mode = {moves[name][0] for name in meshes}
        prior = {round(moves[name][1],6) for name in meshes if moves[name][0]=='Z'}
        # Split assignments are evidence of the original defect. Never
        # choose one child to stand in for a parent with mixed datums.
        unified = len(prior)==1 and mode=={'Z'}
        az = layout['az']
        c,s = math.cos(az),math.sin(az)
        x,y = layout['origin']
        u,v = block['uv']
        if math.dist(block['xy'],[x+c*u-s*v,y+s*u+c*v])>.002:
            raise ValueError('Inconsistent parent transform '+group)
        corners = [obj[11] for obj in meshes.values()]
        low = [min(row[j] for row in corners) for j in range(3)]
        high = [max(row[j] for row in corners) for j in range(3,6)]
        floor = block['floor']
        if abs(low[2]-(block['low']-.168))>.04 or high[2]<floor+3*block['n']:
            raise ValueError('Unexpected source extent '+group)
        identity = 'campus.exterior.backcourt.'+code.lower()
        roots.append(dict(id=identity,group=group,code=code,center=block['xy'],azimuth=az,
                          footprint=[block['width'],block['depth']],floor=floor,stories=block['n'],
                          foundation=block['low']-.168,top=high[2],bounds=[low,high],
                          entry=lower_landing(block,layout),sourceModes=sorted(mode),
                          sourceShift=next(iter(prior)) if unified else None,
                          originalAssignments={n:moves[n] for n in sorted(meshes)} if not unified else {},
                          objects=sorted(meshes)))
    if len(set(r['id'] for r in roots))!=len(roots):
        raise ValueError('Repeated parent')
    return dict(schema=1,frame='ENU',collection='R60 · 教四南望',origin=layout['origin'],
                evidence='背景住宅为原作者依据照片估建，字母为制作编号。',
                inputs={k:digest(v) for k,v in inputs.items()},roots=roots)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('backcourt',type=Path)
    p.add_argument('terrain',type=Path)
    p.add_argument('--file',type=Path,default=Path('content/authoring/structures/backcourt.json'))
    p.add_argument('--check',action='store_true')
    args = p.parse_args()
    data = collect(args.backcourt,args.terrain)
    payload = json.dumps(data,ensure_ascii=False,indent=2,allow_nan=False)+'\n'
    if args.check:
        if args.file.read_text(encoding='utf-8')!=payload:
            raise ValueError('Backcourt sources changed, recheck registration before updating')
    else:
        args.file.parent.mkdir(exist_ok=True,parents=True)
        with args.file.open('x',encoding='utf-8') as f:
            f.write(payload)
    for b in data['roots']:
        print(b['id'],len(b['objects']),b['sourceModes'],b['entry']['treads'])


if __name__ == '__main__':
    main()
