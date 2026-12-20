# SPDX-License-Identifier: MIT
"""Move a signed site artifact across a disjoint change of road sample heights."""
from pathlib import Path
import json
import gzip
import argparse
from hashlib import sha256

def unpack(data):
    b=gzip.decompress(data)
    n=int.from_bytes(b[:4],'little')
    return json.loads(b[4:n+4]),b[n+4:]

def need(ok,message):
    if not ok:
        raise ValueError(message)

def changes(a,b):
    x,y=({r[0]:r[1:] for r in v} for v in [a,b])
    need(len(x)==len(a) and len(y)==len(b),'Duplicated grid offset')
    return {i for i in x.keys()|y.keys() if x.get(i)!=y.get(i)}

def compose_display(fit,placements):
    # Baked Huashan replacement footprints own hidden source faces and
    # their buried vertices, including while a detailed GLB is streaming.
    # Retain the street-side vertices of a triangle crossing a footprint.
    owners={}
    for site in placements:
        for row in site['render']:
            key=row['page'],row['chunk']
            removed,lower=owners.setdefault(key,(set(),{}))
            for start,n in row['drop']:
                removed.update(range(start,start+n))
            for i,src,dst in row['lower']:
                lower[3*i+1]=src
    stats={'retired':0,'graded':0}
    for block in fit['display']:
        removed,lower=owners.get((block['page'],block['chunk']),(set(),{}))
        if not removed and not lower:
            continue
        for k in ('omit','finish'):
            for start,n,*_ in block.get(k,[]):
                need(all(i not in removed for i in range(start,start+n)),'Conflict on a painted or omitted surface')
        active=[]
        for index,src,dst in block.get('move',[]):
            if index//9 in removed:
                stats['retired']+=1
            elif index in lower:
                need(src==lower[index],'Different source survey on a shared vertex')
                stats['graded']+=1
            else:
                active.append([index,src,dst])
        if 'move' in block:
            block['move']=active
    fit['display']=[r for r in fit['display'] if r.get('move') or r.get('finish') or r.get('omit')]
    return stats

def remap(site,old,new,terrain,footprints):
    art,tail=unpack(site)
    fit=art['fit']
    before,src=unpack(old)
    after,dst=unpack(new)
    need(art['name']=='sitefit' and fit['roadbed']==sha256(old).hexdigest(),'Incorrect input roadbed')
    need(art['contact']==sha256(terrain).hexdigest(),'Different terrain')
    ground,_=unpack(terrain)
    need(ground['step']==2,'Unexpected campus grid step')
    first=before.pop('roadbed')
    second=after.pop('roadbed')
    need(src==dst and before==after,'Changes outside the grade table require a new survey')
    for grades in (first,second):
        grades.pop('navigation')
    stats={}
    for key,factor in [('grid',1),('refine',4)]:
        changed=changes(first.pop(key),second.pop(key))
        cols=ground['width']//2+1
        width=(cols-1)*factor+1
        # A moved height touches its adjacent triangles. Exclude the whole
        # surrounding cell, including a diagonal and all sub-cell samples.
        for offset,*_ in fit['grid']:
            x,z=offset%cols*factor,offset//cols*factor
            for u in range(max(0,x-factor),min(width,x+factor+1)):
                for v in range(max(0,z-factor),z+factor+1):
                    need(v*width+u not in changed,f'New {key} intersects survey at {offset}')
        stats[key]=len(changed)
    need(first==second,'Tree, contact or rendered road data changed')
    areas,_=unpack(footprints)
    need(areas['geometry']==art['geometry'] and areas['contact']==art['contact'],'Different site mesh')
    stats.update(compose_display(fit,areas['placements']))
    fit['roadbed']=sha256(new).hexdigest()
    body=json.dumps(art,ensure_ascii=False,separators=(',',':')).encode()
    return gzip.compress(len(body).to_bytes(4,'little')+body+tail,mtime=0),stats

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site',type=Path,help='Input sitefit.bin.gz, retained in the survey checkout')
    parser.add_argument('out',type=Path,help='New artifact folder for sitefit/install.py')
    parser.add_argument('--previous',type=Path,default=Path('content/authoring/huashan/base/roadbed.bin.gz'))
    args=parser.parse_args()
    result,stats=remap(args.site.read_bytes(),args.previous.read_bytes(),
        Path('public/campus/roadbed.bin.gz').read_bytes(),Path('public/campus/surface.bin.gz').read_bytes(),
        Path('public/campus/hsreal.bin.gz').read_bytes())
    args.out.mkdir(exist_ok=False,parents=True)
    (args.out/'sitefit.bin.gz').write_bytes(result)
    report=dict(file=dict(path='campus/sitefit.bin.gz',bytes=len(result),sha256=sha256(result).hexdigest()),
                source=sha256(args.site.read_bytes()).hexdigest(),reconciliation=stats)
    (args.out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
    print(report)
if __name__=='__main__':
    main()
