# SPDX-License-Identifier: MIT
"""Account for each shipped campus model, not just names in the source ledger.
Compare the nearest support at the real anchor with its rendered GLB surface."""
import re, argparse
from fixed import Model,read,write,require,defaultdict,Path,np
from section import Field

def horizontal(shape):
    n=np.cross(shape[:,1]-shape[:,0],shape[:,2]-shape[:,0])
    return (abs(n[:,1])>np.maximum(1e-6,np.linalg.norm(n,axis=1)*.84))

def inspect(row,points,root):
    m=Model(row,root)
    q=np.array([[x['p'][0],x['support']['y'],x['p'][2]]for x in points])
    hits=defaultdict(list)
    lo=np.full(3,np.inf);hi=-lo
    total=unique=named=repetitions=0
    records=defaultdict(lambda:dict(triangles=0,top=0,levels=set(),materials=set(),texture=False))
    names=set()
    for part in m.parts():
        n=len(part.index);unique+=n;total+=n*part.copies
        if part.repeated:repetitions+=1
        material=part.material.get('name','?')
        low,high=part.boxes
        lo=np.minimum(lo,low.min(0));hi=np.maximum(hi,high.max(0))
        for i,(start,count,key)in enumerate(part.spans):
            if key not in m.objects:continue
            named+=count;names.add(key)
            o=m.objects[key]
            # Report source-named surfaces only. A stair, balcony or wood
            # deck in the audit never turns into a tile assignment by default.
            if o.get('role')!='floor' and not re.search('地[砖板坪面]|楼板|铺装|铺地|门槛|台阶|连廊.*平台|转接平台|入户平台|防滑|踏步|台基铺|通长外廊板|过道板|硬地$|通风架空层 · 柱廊|瓷砖实缝|IN1_两翼走廊|IN1_门厅|中庭 · .*回廊',o['name']):continue
            if o.get('role')=='roof':continue
            record=records[key]
            record['triangles']+=count
            record['materials'].add(material)
            record['texture']|=part.albedo is not None
            instance=i if part.repeated else 0
            corners=part.positions(instance)[part.index[start:start+count]]
            normal=np.cross(corners[:,1]-corners[:,0],corners[:,2]-corners[:,0])
            upper=(normal[:,1]>.0001)&(np.ptp(corners[:,:,1],axis=1)<.006)
            if upper.any():
                record['top']+=int(upper.sum())
                record['levels'].update(np.round(corners[upper,0,1],3).tolist())
        if not len(q):continue
        # Narrow phase only for boxes spanning a player's XZ and foot level.
        # Skip no instances underfoot. Other furniture never needs expansion.
        margin=np.array([.0002,.5,.0002])
        candidates=np.flatnonzero(((q>=low.min(0)-margin)&(q<=high.max(0)+margin)).all(1))
        if not len(candidates):continue
        queries=defaultdict(list)
        for j in candidates:
            inside=((q[j]>=low-margin)&(q[j]<=high+margin)).all(1)
            for instance in np.flatnonzero(inside):queries[instance].append(j)
        for instance,ids in queries.items():
            corners=part.positions(instance)[part.index]
            top=np.flatnonzero(horizontal(corners))
            if not len(top):continue
            field=Field(corners[top])
            for j in ids:
                x,y,z=q[j]
                found,heights=field.ray(x,z)
                for face,h in zip(top[found],heights,strict=True):
                    if abs(h-y)>.5:continue
                    uid=part.source(face,instance)
                    o=m.objects.get(uid,{})
                    hits[points[j]['id']].append(dict(asset=m.key,id=uid,name=o.get('name',uid),
                        node=part.node['name'],primitive=part.order,instance=int(instance),face=int(face),
                        material=material,texture=part.albedo is not None,y=round(float(h),5),offset=round(float(h-y),5)))
    require(total==row['triangles'] and named<=total,'Source triangle accounting '+m.key)
    floor=[]
    for uid,r in sorted(records.items()):
        o=m.objects[uid]
        levels=sorted(r.pop('levels'));r['materials']=sorted(r['materials'])
        floor.append(dict(id=uid,name=o['name'],room=o.get('room'),role=o.get('role'),floors=o.get('floors'),
            levelCount=len(levels),levels=levels[:24],bounds=o.get('bounds'),**r))
    return dict(**row,source=m.path,objects=len(m.objects),associated=len(names),sourceTriangles=named,
        bounds=[lo.round(4).tolist(),hi.round(4).tolist()],textures=len(m.g.get('images',[])),
        unique=unique,instanceGroups=repetitions,materials=[v.get('name')for v in m.g['materials']],surfaces=floor),hits

def audit(book,root):
    points=[v for v in book['points']if v.get('support')]
    sites={s['asset']:s for s in book['sites']}
    rows=[];far=[];found=defaultdict(list)
    for f in book['files']:
        s=sites.get(f['asset'])
        require(not s or s['digest']==f['sha256']and not s.get('yaw')and not s.get('turn'),'Unknown placement '+f['asset'])
        report,hits=inspect(f,points,root)
        for k,records in hits.items():found[k].extend(records)
        if s and s.get('bounds'):
            lo,hi=report['bounds'];x,z,u,v=s['bounds']
            report['beyondRetirement']=round(max(0,x-lo[0],z-lo[2],hi[0]-u,hi[2]-v),3)
            if report['beyondRetirement']>1:far.append(f['asset'])
        rows.append(dict(**report,site=s))
    at=[]
    for p in book['points']:
        candidates=sorted(found.get(p['id'],[]),key=lambda a:abs(a['offset']))
        records=[];keys=set()
        for a in candidates:
            k=a['asset'],a['id'],a['y']
            if k not in keys:records.append(a)
            keys.add(k)
        state='no-support' if not p.get('support') else ('no-model-underfoot'if not records else
            'aligned'if abs(records[0]['offset'])<=.025 else 'review')
        at.append(dict(**p,outcome=state,nearby=records[:5]))
    src=read(root/'content/authoring/rooms.json')
    venues=read(root/'scripts/inspection/community/references.json')['entries']
    return dict(schema=1,atlas={k:book[k]for k in ['geometry','contact','layers','pages','triangles','trees']},
        assets=rows,points=at,legacy=[{k:r.get(k)for k in ['id','name','parcel','status','rooms','coverage','gaps','source']}for r in src['sites']],
        community=[{k:r.get(k)for k in ['id','title','period','mode','host','anchor','unknown']}for r in venues],
        expanded=far)

def buffers(data):
    # Display envelopes and the cut-out of the previous object have different
    # meanings. Extend requests only. Never widen the demolition mask.
    hints={}
    for row in data['assets']:
        site=row.get('site')
        if not site or not site['region'] or not site.get('bounds'):continue
        lo,hi=row['bounds']
        x,z,u,v=site['bounds']
        box=[min(x,int(np.floor(lo[0]))),min(z,int(np.floor(lo[2]))),
             max(u,int(np.ceil(hi[0]))),max(v,int(np.ceil(hi[2])))]
        if box==site['bounds']:continue
        hints[row['asset']]=dict(sha256=row['sha256'],owner=site['owner'],p=site['p'],fromBox=site['bounds'],visible=box)
    return hints

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('book',type=Path);p.add_argument('out',type=Path)
    p.add_argument('--buffers',type=Path)
    args=p.parse_args()
    data=audit(read(args.book),Path('.'))
    write(args.out,data)
    if args.buffers:write(args.buffers,buffers(data),True)
    print(len(data['assets']),'models,',len(data['points']),'observations,',
        sum(len(r['surfaces'])for r in data['assets']),'source surface candidates.')
