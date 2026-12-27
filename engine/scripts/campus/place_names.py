# SPDX-License-Identifier: MIT
"""Small, reproducible crosswalk. No landmark is attached by nearest distance.

All external labels below are excerpts from the files whose hashes are in
upstream.json. Verify them with campus_index.py --check --survey local/survey.
The two authored corridors are not surveys of the corresponding entire wings.
"""
import csv
import hashlib
import json
from collections import Counter
from pathlib import Path

FO='docs/progress/districts/footprints.csv'
BASE='src/campus/terrain74/inputs/geo/base.json'
SITES='web/source/web/districts.json'
NAV='web/source/web/site-nav.gz'
PLOTS='content/campus/plots.json'
LOCATIONS='content/campus/locations.json'
LEDGER='content/campus/buildings.csv'
# A footprint ledger code is NOT a building inventory assignment. In
# particular the three Zhu Yuan wings have no established A/B/C letters.
FOOTPRINTS=[
    (20,'03148d54-005f-426a-99f6-f6ea00ca288f','ZX-024','竹园宾馆湖畔东翼（工程分区）'),
    (23,'72bc83a8-6cd6-49a7-ab75-4d7b633a5998','ZX-023','竹园宾馆湖畔西翼（工程分区）'),
    (30,'986109451','ZX-022','竹园宾馆南排（工程分区）'),
    (44,'1492101746','NQ-019','综合体育馆附属环廊及连桥'),
    (60,'693383712','NQ-023','华瑞亭（底图暂名）'),
    (72,'693481410','NQ-024','湿地水亭（底图暂名）'),
    (74,'1065818658','LS-037','玉泉山庄南楼'),
    (78,'1065818657','LS-038','玉泉山庄北楼'),
    (98,'693481413','LS-029','惠泽亭'),
    (187,'693341430','HS-061','感恩亭'),
    (311,'205495150','TS-008','东区运动场西看台（主席台）'),
]
WAY_NAMES=[
    (86,'614119192','alt_name','丁颖楼'),
    (134,'875393862','name:zh-Hans','农业工程实验楼'),
]
# Both are explicit map points inside one outline. Neither confirms the
# disputed building number (18 vs 28) or supplies a door.
POINTS=[
    (137,8941899260,'创客空间',[1071.329,-666.239]),
    (138,8941899261,'华南农业大学 创新创业学院',[1091.901,-665.962]),
]
POI_PLOT='205502513'
PATCHES=[
    ('chashan-north','8c70f840-59f0-46bb-a9aa-939b605e7554','茶山教工住宅 · 牌坊对景'),
    ('ts-shop-13','205502524','泰山 13 栋 · 西亚兴安校园超市西门'),
    ('ts-dorm-04','205381525','泰山 4 栋 · 学生社区服务中心'),
    ('center-zhuyuan','986109451','竹园宾馆 · 接待厅和南排客房'),
]
# Shared footprints only. The source does not identify the individual wings.
GROUPS={
    '614119148':('华山 8、9 栋组团',['HS-008','HS-009']),
    '614119150':('华山 10、11 栋组团',['HS-010','HS-011']),
    '317145478':('华山 14 至 16 栋组团',['HS-014','HS-015','HS-016']),
    '584464449':('华山 17、18 栋组团',['HS-017','HS-018']),
    '957193796':('第五教学楼 · 共用轮廓',['QN-002','QN-003','QN-004']),
}
HALL='613986275'
LANDINGS={'HS-012':('campus.hs.dorm12',2,'12 栋首层走廊'),'HS-013':('campus.hs.dorm13',3,'13 栋首层走廊')}

def require(ok,where):
    if not ok:raise ValueError('Location evidence mismatch: '+str(where))

def inside(ring,x,y):
    hit=False
    for i,(a,b) in enumerate(ring):
        u,v=ring[i-1]
        if (b>y)!=(v>y) and x<(u-a)*(y-b)/(v-b)+a:hit=not hit
    return hit

def verify_dump(survey,upstream):
    """Optional independent source check; never downloads or rebuilds terrain."""
    root=Path(survey)
    def checked(filename,origin):
        data=(root/filename).read_bytes()
        require(hashlib.sha256(data).hexdigest()==upstream['sources'][origin],origin)
        return data
    raw=checked('footprints.csv',FO).decode('utf-8-sig')
    rows=list(csv.DictReader(raw.splitlines(keepends=True)))
    for row,key,code,name in FOOTPRINTS:
        r=rows[row-2]
        require((r['轮廓编号'],r['核查编号'],r['楼名或定位线索'])==(key,code,name),code)
    data=json.loads(checked('base.json',BASE))
    for i,key,field,name in WAY_NAMES:
        r=data['buildings'][i]
        require(str(r['id'])==key and r['tags'].get(field)==name,key)
    for i,key,name,center in POINTS:
        r=data['pois'][i]
        require((r['id'],r['name'],r['center'])==(key,name,center),key)
    sites=json.loads(checked('districts.json',SITES))['sites']
    for tag,key,name in PATCHES:
        require(sites[tag]['pad']==key and sites[tag]['name']==name,tag)
    # walk.json is a decoded JSON export; check its recorded compressed
    # hash and individual names without claiming the decoded bytes are gzip.
    hashes=json.loads((root/'site-assets.json').read_bytes())
    require(hashes['packs']['nav']['sha256']==upstream['sources'][NAV],NAV)
    hs=json.loads((root/'walk.json').read_bytes())['sites'][0]
    require(hs['id']=='hs' and hs['name']=='华山 12、13 栋',NAV)
    for target,i,title in LANDINGS.values():
        spawn=hs['spawns'][i]
        require((spawn['id'],spawn['label'])==(target.split('.')[-1],title),target)

def bind_district_entries(links, sites, read_pack):
    """Attach reviewed playable sites to their existing plots, not to a
    second list of manually maintained spawn positions. Return the ids we
    resolved in an installed district so the legacy catalog can verify them.
    """
    installed = set()
    for site in sites:
        if site['id'] == 'history-art-college-24':
            uid, group = 'LS-027', 'art24'
        elif 'buildingGroup' in site:
            uid, = site['codes']
            group = site['buildingGroup']
            require(group.isascii() and group.isalnum() and group.islower(), uid)
        else:
            continue
        rel = links['bindings'][uid]
        name = 'content/packs/campus.'+group+'.json'
        pack = read_pack(name)
        anchors = [e['id'] for e in pack['entities'] if e.get('anchor',{}).get('travel')
                   and e['id'].startswith(site['owner']+'.')]
        destinations = {p['destination'] for p in pack['paths'] if p.get('walkOnly')
                        and p.get('site')==site['asset'] and p.get('destination')}
        owner, = [e for e in pack['entities'] if e['id']==site['owner']]
        require(site['status']=='installed' and uid in site['codes'] and site['parcel']==rel['outline']
                and owner['view']['asset']==site['asset'] and pack['map']=='campus'
                and anchors and anchors==site['anchors'] and set(anchors)<=destinations,uid)
        prior = [v for v in rel['entries'] if not v.startswith(site['owner']+'.')]
        require(pack['id']=='campus.'+group and site['asset'] in pack['models'], uid)
        rel.update(entries=prior+anchors, status=site.get('occupancy','indoor-model'),
                   site=site['asset'], pack=pack['id'], scope=site['note'])
        for source in (name,'content/authoring/districts/index.json'):
            if source not in rel['evidence']:
                rel['evidence'].append(source)
        installed.update(anchors)
    return installed


def bind_corridors(plots,links,rows,catalog,paths):
    """Called by plots.py on rebuild and by --check on a disposable copy."""
    i,plot=next((i,p) for i,p in enumerate(plots) if p['key']==HALL)
    require(plot.get('site')=='hs' and plot['hits'].get('site-hs',0)>0 and plot['contacts']>0,HALL)
    require(set(plot['inventory'])<=LANDINGS.keys(),HALL)
    branches=next(x for x in paths if x['id']=='hs')['branches']
    for code,(entry,spawn,title) in LANDINGS.items():
        row=next(r for r in rows if r['编号']==code)
        require(row['对应轮廓或候选']==HALL and row['建模情况']=='待对号',code)
        j,e=next((j,x) for j,x in enumerate(catalog) if x['id']==entry)
        require(e['name']=='华山 · '+title and e['origin']==NAV+'#/sites/0/spawns/'+str(spawn),entry)
        require(e['kind']=='interior' and entry in branches and len(branches[entry])>=2,entry)
        links['candidates'].pop(code,None)
        links['bindings'][code]=dict(map='campus',entity=entry,plot=plot['id'],outline=HALL,
            entries=['campus.hs.front',entry],status='model-corridor',site='hs',
            scope='上游模型明确标注的'+title+'。共用组团轮廓，未核实独立门牌、房间或整栋可达性。',
            evidence=[PLOTS+'#/'+str(i),LOCATIONS+'#/'+str(j),'content/campus/corridors.json#/0/branches/'+entry,
                      'scripts/campus/place_names.py','scripts/qa/floors.ts'])
    require(paths[0]['id']=='hs','corridor pointer')
    plot['inventory']=list(LANDINGS)
    links['bindings']=dict(sorted(links['bindings'].items()))

def unresolved(row):
    uid=row['编号']
    if row['建模情况']=='未匹配':return 'no-outline'
    if uid.startswith('ZX-'):return 'wing-unknown'
    if uid.startswith('SS-') or uid=='TS-012':return 'number-conflict'
    if uid=='HS-038':return 'name-conflict'
    if any(uid in ids for _,ids in GROUPS.values()):return 'group-only'
    return 'candidate-only'

def place_index(plots,links,rows,catalog):
    names={}
    by_key={p['key']:p for p in plots}
    by_code={r['编号']:(i+2,r) for i,r in enumerate(rows)}
    def add(key,name,kind,source,title=None,**meta):
        p=by_key[key]
        require(p['model']>=4 and p['contacts']>0,key)
        record=names.setdefault(key,{'aliases':[]})
        if title:record['name']=title
        record['aliases'].append(dict(name=name,kind=kind,source=source,**meta))
    for i,p in enumerate(plots):
        label=p['label']
        if p['inventory'] and label not in ('配套用房','住宅','教学科研楼','待核建筑') and label and label!=p['name']:
            add(p['key'],label,'label',PLOTS+'#/'+str(i)+'/label')
    for n,key,code,name in FOOTPRINTS:
        require(code not in by_code,code)
        kind='component' if by_key[key]['survey']=='部件' else 'landmark'
        add(key,name,kind,FO+'#row='+str(n),name,code=code)
    for i,key,field,name in WAY_NAMES:
        add(key,name,'label' if by_key[key]['inventory'] else 'landmark',
            BASE+'#/buildings/'+str(i)+'/tags/'+field,None if by_key[key]['inventory'] else name)
    for tag,key,name in PATCHES:
        p=by_key[key]
        require(tag in p['patches'] and p['hits'].get('districts',0)>0,tag)
        add(key,name,'component',SITES+'#/sites/'+tag+'/name',name if tag=='chashan-north' else None)
    for i,node,name,(x,y) in POINTS:
        rings=by_key[POI_PLOT]['shape']
        require(any(inside(rs[0],x,-y) and not any(inside(r,x,-y) for r in rs[1:]) for rs in rings),node)
        add(POI_PLOT,name,'point',BASE+'#/pois/'+str(i),'创客空间 · 创新创业学院')
    for key,(title,codes) in GROUPS.items():
        if by_key[key]['inventory']:
            for c in by_key[key]['inventory']:
                n,r=by_code[c]
                add(key,r['主体名称'],'label',LEDGER+'#row='+str(n),code=c)
        for c in codes:
            n,r=by_code[c]
            require(links['candidates'][c]['outline']==key and r['对应轮廓或候选']==key,c)
            add(key,r['主体名称'],'group',LEDGER+'#row='+str(n),title,code=c)
    for c,(entry,spawn,title) in LANDINGS.items():
        i=next(i for i,x in enumerate(catalog) if x['id']==entry)
        add(HALL,by_code[c][1]['主体名称'],'corridor',LOCATIONS+'#/'+str(i),entry=entry,code=c)
    pending=[r for r in rows if r['编号'] not in links['bindings']]
    summary=dict(bindingScope=dict(Counter(b['status'] for b in links['bindings'].values())),
        pending=dict(Counter(unresolved(r) for r in pending)),
        mappedPlots=sum(bool(p['inventory']) for p in plots),
        namedOutlines=sum(bool(p['inventory'] or p['key'] in names) for p in plots),
        aliases=dict(Counter(a['kind'] for rec in names.values() for a in rec['aliases'])))
    return dict(schema=1,ref=links['ref'],coverage=summary,places=dict(sorted(names.items())))
