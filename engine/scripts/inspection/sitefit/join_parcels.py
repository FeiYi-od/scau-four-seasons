# SPDX-License-Identifier: MIT
"""Compose the signed West Garden package with the roads installed from PR 28.
Writes a new directory for inspection, never edits the source map.
"""
import argparse,importlib.util,numpy as np
from parcel_grades import *
from roster import release

# The integrated GLBs have the same source names and topology. Reject
# applying displacements to a previously exported set, even if its own
# catalogue and placement hashes agree.
UPSTREAM={
    'hslake':'846b4c55f14e3444a875fd3ec76678b5002430d760a769e14c4cecaf630fc326',
    'hsyard':'7604707aaa2fd23898311374f4fb4545ba280faa2ea3afc0dc383669c95fb4a5',
    'hsbank':'7d2c34ecba198446c5c5ddf9cf21abce1fbed2f3aa9ac20131d5ab9a38bc2b68'
}

def packed(h,tail):
    b=encode(h)
    return gzip.compress(struct.pack('<I',len(b))+b+tail,mtime=0)

def write_map(out,path,h,tail):
    data=packed(h,tail)
    target=out/'public'/path
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_bytes(data)
    return dict(path=path,sha256=digest(data),bytes=len(data))

def underpass(old,current,host):
    # Road/grass geometry in the old view is still used under a loading or
    # distant replacement. Move the underlying corner WITH the new surface,
    # keeping its signed depth allowance instead of the old absolute height.
    ground={}
    for region in host['placements']:
        for b in region['render']:
            row=ground.setdefault((b['page'],b['chunk']),({},set()))
            for j,v,t in b['lower']:row[0][3*j+1]=(v,t)
            for j,n in b['drop']:row[1].update(range(j,j+n))
    lookup={(b['page'],b['chunk']):b for b in current['display']}
    count=0
    for b in old['display']:
        key=b['page'],b['chunk']
        if key not in ground:continue
        edits,removed=ground[key]
        add=[]
        for j,src,dst in b.get('move',[]):
            if j//9 in removed or j not in edits:continue
            before,lowered=edits[j]
            check(src==before and lowered<src,'Changed buried corner')
            add.append([j,lowered,dst+lowered-src])
        if not add:continue
        if key not in lookup:
            row={k:b[k] for k in ('page','chunk','fragment','faces')}
            current['display'].append(row)
            lookup[key]=row
        target=lookup[key]
        changes=target.setdefault('move',[])
        changes.extend(add);changes.sort()
        check(len(set(r[0]for r in changes))==len(changes),'Two slopes own the same corner')
        count+=len(add)
    return count

def replant(h,plan,g):
    moves=plan['roots']
    taken={i for i,_,_ in moves}
    stats=[]
    for site in h['placements']:
        for i,x0,y0,z0,x,y,z in site['trees']:
            p=np.array([[x,y,z]])*.01
            delta=float(g.shift(p)[0])
            if abs(delta)<.000001:continue
            grade=float(g.grade(p)[0])
            check(abs(grade-y*.01)<.0051 and i not in taken,('Unexpected transplant',i,y,grade))
            target=round((grade+delta)*100)
            if target==y:continue
            moves.append([i,y,target]);taken.add(i)
            stats.append([site['site'],i,y,target])
    moves.sort()
    return stats

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path,help='sitefit.bin.gz from the original map assembly')
    p.add_argument('host',type=Path,help='release checkout with the source Huashan road GLBs and rebase.py')
    p.add_argument('out',type=Path)
    args=p.parse_args()
    root=args.host;out=args.out
    pub=root/'public';road=pub/'campus/roadbed.bin.gz';mesh=pub/'campus/surface.bin.gz'
    path='campus/hsreal.bin.gz';hs=pub/path
    author=Path('content/authoring/huashan')
    index=json.loads((root/author/'index.json').read_bytes())
    base=importlib.util.spec_from_file_location('survey_rebase',root/'scripts/inspection/sitefit/rebase.py')
    rebase=importlib.util.module_from_spec(base);base.loader.exec_module(rebase)
    source,tail=unpack(args.source)
    h,contact=unpack(hs)
    check(all(h['models'].get(k)==v for k,v in UPSTREAM.items()),
        'Use the unmodified PR 28 road models or re-survey the new contribution')
    stats=release(source,h)
    first=packed(source,tail)
    composed,metadata=rebase.remap(first,(root/author/'base/roadbed.bin.gz').read_bytes(),road.read_bytes(),
        mesh.read_bytes(),hs.read_bytes())
    stats['rebase']=metadata
    active,pixels=rebase.unpack(composed)
    check(pixels==tail,'Painting changed')
    fit=active['fit']
    stats['beneath']=underpass(source['fit'],fit,h)
    if any(r['id']=='hscross' for r in fit.get('aprons',[])):
        from lane_fit import align
        align(fit,unpack(root/author/'base/navigation.bin.gz')[0],*unpack(pub/'campus/navigation.bin.gz'),check)
        stats['lines']=[v['id']for v in fit['lanes']]
    g=Grade(mesh,road,fit)
    stats['roots']=replant(h,fit,g)
    stats['geometry']={}
    results={}
    for site in index['sites']:
        key=site['asset']
        if key not in h['models']:continue
        model_path=Path('public/models')/(key+'.glb.gz')
        raw=(root/model_path).read_bytes()
        old=h['models'][key]
        check(old==site['glbSHA256']==digest(raw),'Unexpected geometry '+key)
        data,patch,bounds=model(raw,g)
        if not patch:continue
        check(key in UPSTREAM,'Review additional affected parcel '+key)
        results[model_path]=data
        stats['geometry'][key]=patch
        site_file=author/(site['id']+'.json.gz')
        desc=(root/site_file).read_bytes()
        check(site['digest']==digest(desc)and site['bytes']==len(desc),'Stale catalogue')
        item=json.loads(gzip.decompress(desc))
        check(item['glbSHA256']==old,'Stale object directory')
        new=digest(data)
        item['glbSHA256']=new
        cooked=gzip.compress(encode(item),compresslevel=8,mtime=0)
        results[site_file]=cooked
        site.update(glbSHA256=new,bytes=len(cooked),digest=digest(cooked),bounds=bounds)
        h['models'][key]=new
        for record in h['placements']:
            if record['asset']==key:
                check(record['sha256']==old,'Stale placement')
                record['sha256']=new
    contact=g.posts(h,contact)
    stats['lights']=len(g.lamps)
    out.mkdir(parents=True,exist_ok=False)
    results[author/'index.json']=(json.dumps(index,ensure_ascii=False,indent=2)+'\n').encode()
    for path,data in results.items():
        (out/path).parent.mkdir(parents=True,exist_ok=True)
        (out/path).write_bytes(data)
    files=[write_map(out,'campus/hsreal.bin.gz',h,contact),write_map(out,'campus/sitefit.bin.gz',active,pixels)]
    sourceFiles={str(k):digest((root/k).read_bytes()) for k in list(results)+[Path('public')/f['path']for f in files]}
    (out/'receipt.json').write_bytes(encode(dict(source=digest(args.source.read_bytes()),before=sourceFiles,
        after={str(k):digest(v)for k,v in results.items()},files=files,measurements=stats))+b'\n')
    print(stats)

if __name__=='__main__':main()
