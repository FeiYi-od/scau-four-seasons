# SPDX-License-Identifier: MIT
"""Verify complete furniture groups against the original survey, then replace
only their contact prisms. Run fixtures.ts --check against the visible asset
first. The normal surface bake shares this same fail-closed filter."""
import argparse
import subprocess
from common import *


def check(condition, message):
    if not condition:
        raise ValueError(message)


def index_of(rows, expected, label):
    found=np.flatnonzero(np.all(np.abs(rows-expected)<.001,axis=1))
    check(len(found)==1,f'{label}: expected exactly one matching surveyed wall, got {len(found)}')
    return int(found[0])


def raw_tops(entities):
    # Independent, pre-batch site triangles. Bound the read to the candidate
    # cluster, not the entire campus, and include both coarse and detail faces.
    lo,hi=np.min([t['p'] for t in entities],axis=0)-1,np.max([t['p'] for t in entities],axis=0)+1
    for tag in ('site-base','site-xy'):
        for points,_,_,normal,_ in get_meshes(tag):
            at=points[:,0]
            near=((at>=lo)&(at<=hi)).all(axis=1)&(normal[:,2]>80)
            yield points[near].astype('f8')


def verify_host(t, surfaces, expected, yaw, nominal):
    key=t['id']
    check(t['body']['mode']=='fixed' and t['body']['shape']=='box' and 'view' not in t,key+': invalid solid')
    w,h,d=t['body']['size']
    x,y,z=t['p']
    check(abs(math.remainder(t['yaw']-yaw,math.tau))<.0001,key+': axis drift')
    check(np.max(np.abs(np.array([x,y-h/2,z])-expected))<.004,key+': misplaced support')
    check(np.max(np.abs(np.array([w,h,d])-nominal))<.016,key+': unexpected size')
    c,s=math.cos(yaw),math.sin(yaw)
    xy=(surfaces[:,:,[0,2]]-[x,z])@np.array([[c,s],[-s,c]])
    m=np.all(np.abs(xy)<[w/2+.025,d/2+.025],axis=(1,2))
    m&=(np.abs(surfaces[:,:,1]-y-h/2).max(axis=1)<.006)&(np.ptp(surfaces[:,:,1],axis=1)<.002)
    r=xy[m]
    check(len(r)>0,key+': missing source geometry')
    # Table placards add <2% projected area. The scene extractor independently
    # verifies connectivity, actual coverage, and gaps under potential slots.
    a,b=r[:,1]-r[:,0],r[:,2]-r[:,0]
    ratio=np.sum(abs(a[:,0]*b[:,1]-a[:,1]*b[:,0]))/2/(w*d)
    check(.94<ratio<1.02,key+': unverified original plane')
    check(np.max(abs(np.max(r,axis=(0,1))-[w/2,d/2]))<.002 and
          np.max(abs(np.min(r,axis=(0,1))+[w/2,d/2]))<.002,key+': raw geometry disagrees with scene')


def retained_walls(walls, instances=None, previous=None):
    anchors=json.loads(Path(__file__).with_name('fixtures.xiyuan.json').read_text())
    site=next(s for s in load('walk')['sites'] if s['id']=='xy')
    check(anchors['placement']==site['placement'],'XY placement has changed')
    pack=json.loads(Path('content/packs/campus.fixtures.json').read_text())
    hosts={e['id']:e for e in pack['entities']}
    check(pack['id']=='campus.fixtures' and len(hosts)==len(pack['entities'])==3*len(anchors['groups']),
          'Incomplete or duplicated replacement solids')
    local=np.array(site['walls'])
    surfaces=np.concatenate(list(raw_tops(hosts.values())))
    keep=np.ones(len(walls),dtype=bool)
    if instances is not None:
        found={i for i,row in enumerate(instances) if row[0]=='picnic'}
        check(found=={g['index'] for g in anchors['groups']},'Incomplete XY11 picnic inventory')
    for g in anchors['groups']:
        label='xy.picnic.'+g['id']
        width=g['width']
        if instances is not None:
            expected=['picnic',g['p'],g['yaw'],1,round(width*1000)]
            check(instances[g['index']]==expected and instances.count(expected)==1,label+': original XY11 instance was changed')
        p=np.array(world(site,g['p']))
        yaw=site['placement']['angle']+g['yaw']
        verify_host(hosts[label+'.table'],surfaces,p,yaw,[width,.751,.746])
        # Both benches must be present even when one has no exposed slots.
        for side in (-1,1):
            pos=p-side*.725*np.array([math.sin(yaw),0,math.cos(yaw)])
            verify_host(hosts[label+('.a' if side<0 else '.b')],surfaces,pos,
                        yaw+(math.pi if side<0 else 0),[width-.128,.456,.278])
        # The old XY11 proxy was cut in half along local X. Match complete
        # oriented line segments in both walk.json and walls.f32. No array
        # indices, bounding-box deletions or proximity-only guesses.
        a=g['yaw']
        along=np.array([math.cos(a),math.sin(a)])
        inset=np.array([-math.sin(a),math.cos(a)])*(1.728-.3*width)/2
        for side in (-1,1):
            mid=np.array(g['p'][:2])+side*width/4*along
            h=g['p'][2]
            j=index_of(local,[*(mid-inset),*(mid+inset),h-.06,h+.753,width/4],label)
            x,y,u,v,l,b,r=local[j]
            x,l,z=world(site,[x,y,l])
            u,b,w=world(site,[u,v,b])
            i=index_of(walls,[x,-z,l+DATUM,u,-w,b+DATUM,r],label)
            check(keep[i],label+': reused prism')
            keep[i]=False
            if previous is not None and g['id'] in {
                    'west.south','west.north','east.south','east.north','arc.corner','arc.west','arc.east'}:
                previous[i]=False
    return walls[keep]


def update_contact(instances,write):
    from surface import prisms,contact_pages
    subprocess.run(['node_modules/.bin/tsx','scripts/campus/fixtures.ts','--check'],check=True,stdout=subprocess.DEVNULL)
    walls=floats('walls',7)
    # Also accept the exact seven-table baseline shipped before the full
    # inventory. Never merge if an unrelated building triangle has changed.
    previous=np.ones(len(walls),dtype=bool)
    revised=retained_walls(walls,instances,previous)
    def pages(data):
        return {(row[0],row[1]):(row,block) for row,block in contact_pages('building',prisms(data))}
    before,after=pages(walls),pages(revised)
    atlas_file=SOURCE/'atlas.json'
    atlas=json.loads(atlas_file.read_text())
    contact=DEST/'surface.bin.gz'
    contents=contact.read_bytes()
    check(len(contents)==atlas['contact']['bytes'] and hashlib.sha256(contents).hexdigest()==atlas['contact']['sha256'],
          'Contact file does not match atlas')
    raw=gzip.decompress(contents)
    n=struct.unpack('<I',raw[:4])[0]
    header=json.loads(raw[4:4+n])
    offset=len(raw)-sum(r[3]*18 for r in header['pages'])
    data=bytearray(raw[4+n:offset])
    current={}
    for index,row in enumerate(header['pages']):
        size=row[3]*18
        block=raw[offset:offset+size]
        offset+=size
        if row[2]=='building':
            key=tuple(row[:2])
            current[key]=(row,block)
            header['pages'][index],block=after[key]
        data.extend(block)
    check(current==before or current==after or current==pages(walls[previous]),'Survey disagrees with existing building pages')
    count=sum(r[3] for r in header['pages'])
    removed=sum(a[0][3]-after[k][0][3] for k,a in before.items())
    check(before.keys()==after.keys() and removed==12*(len(walls)-len(revised)),'Unexpected contact change')
    if current!=after:
        changed=sum(a[0][3]-after[k][0][3] for k,a in current.items())
        check(write,'Verified proxies are still missing. Re-run with --write.')
        check(count+changed==atlas['triangles'],'Incorrect baseline triangle count')
        atlas['contact']=store(contact,zipped(binary(header,bytes(data))))
        atlas['triangles']=count
        atlas_file.write_text(json.dumps(atlas,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
    check(count==atlas['triangles'],'Incorrect contact triangle count')
    print('Verified',len(walls)-len(revised),'prisms;',removed,'triangles replaced;',count,'triangles retained.')
    print(atlas['contact'])


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--instances',type=Path,help='Optional original V11 instances.json')
    cli.add_argument('--write',action='store_true',help='Patch verified building contacts in place')
    args=cli.parse_args()
    if args.instances:
        survey=json.loads(Path(__file__).with_name('fixtures.xiyuan.json').read_text())
        check(hashlib.sha256(args.instances.read_bytes()).hexdigest()==survey['instancesSha256'],
              'Original V11 instances digest changed')
    update_contact(json.loads(args.instances.read_text()) if args.instances else None,args.write)
