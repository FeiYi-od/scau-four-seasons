# SPDX-License-Identifier: MIT
"""Build a single offline review HTML. All observations are revision-bound.
Only explicit human-reviewed examples are shown as confirmed reproductions.
"""
import argparse
import base64
import csv
from hashlib import sha256
import json
from pathlib import Path


def read(path):
    return json.loads(Path(path).read_bytes())


def compact(v):
    return json.dumps(v,ensure_ascii=False,allow_nan=False,separators=(',',':'))


def media(path,mime):
    return f'data:{mime};base64,'+base64.b64encode(path.read_bytes()).decode()


def coords(path):
    return [[round(x,2),round(-north,2)] for x,north in path]


def key(row):
    return (row['type'],row['color'],*(float(row[k]) for k in ('x1','z1','x2','z2')))


def stage_counts(data):
    return {name:{field:sum(group.get(field,0) for group in family.values())
                  for field in ('faces','paired','over3cm','over12cm','over50cm','sameInkCopies','conflicts')}
            for name,family in data['stages'].items()}


def join_rows(folder):
    with (folder/'joins.csv').open(newline='',encoding='utf8') as f:
        stages = {}
        for row in csv.DictReader(f):
            group = stages.setdefault(row['stage'],{})
            if key(row) in group:
                raise ValueError('Ambiguous edge '+str(key(row)))
            group[key(row)] = row
    def pair(r):
        return [r['frameA'],int(r['faceA']),r['frameB'],int(r['faceB'])]
    rows = []
    for k,r in stages['game'].items():
        previous = stages['web'].get(k)
        rows.append({'k':r['type'],'ink':r['color'],'x':float(r['east']),'z':float(r['south']),
                     'a':[float(r[f]) for f in ('x1','z1','y1A','y1B')],
                     'b':[float(r[f]) for f in ('x2','z2','y2A','y2B')],
                     'gap':float(r['gap']),'source':pair(r),
                     'web':pair(previous) if previous else None,
                     'stages':{s:group[k]['gap'] for s,group in stages.items() if k in group}})
    return sorted(rows,key=lambda r:-r['gap'])


def track_row(sample):
    return {k:sample[k] for k in ['anchor','angle','part','tick','p','support','mesh','y','error','off'] if k in sample} | {
        'meshY':sample['face']['y'],'kind':sample['face']['kind']}


def build(a):
    experiment=read(a.tracks/'summary.json')
    meta=experiment['meta']
    geo=read(a.geometry/'surfaces.json')
    joints=read(a.joints/'joins.json')
    data=read(a.witness/'report.json')
    review=read(a.editorial)
    current=read('content/campus/atlas.json')
    for src in (current['geometry']['sha256'],geo['geometry'],joints['geometry'],review['geometry']):
        if meta['geometry']!=src:
            raise ValueError('Geometry revisions differ. Reconfirm the examples.')
    if not meta['contact']==current['contact']['sha256']==review['contact']:
        raise ValueError('Contact version mismatch')
    if not meta['source']==geo['upstream']==joints['upstream']==current['source']:
        raise ValueError('Survey belongs to a different upstream')
    if data['errors']:
        raise ValueError('Browser errors in capture')
    captures={item['shot']['name']:item for item in data['result']}
    cards=[]
    attachments={}
    for record in review['cards']:
        shot=captures[record['key']]
        sample=next(d for d in shot['data'] if d['step']==record['step'])
        if not shot['first']['still']:
            raise ValueError('An observing camera moved the player')
        if max(abs(v-w) for v,w in zip(sample['p'],record['expectedActor'],strict=True))>.12:
            raise ValueError('Review this changed approach '+record['key'])
        if 'expectedRange' in record:
            lo,hi=record['expectedRange']
            if not lo<=sample['hits'][0]['distance']<=hi:
                raise ValueError('Geometric witness changed '+record['key'])
        if shot['shot']['name']=='lakeside':
            hits=sample['hits']
            if {h['tile']['sourceFace'] for h in hits[:2]}!={396,400} or abs(hits[0]['distance']-hits[1]['distance'])>.0001:
                raise ValueError('Recheck the source pair')
        clip=record.get('clip')
        if clip and a.clip:
            attachments['movie']=media(a.clip,'video/mp4')
        src=a.witness/record['key']/sample['path']
        attachments[record['key']]=media(src,'image/jpeg')
        cards.append({**record,'shot':shot['shot'],'actual':sample,'imageHash':sha256(src.read_bytes()).hexdigest()})
    locations=read('content/campus/locations.json')
    plots=read('content/campus/plots.json')
    survey=read(a.survey/'base.json')
    upstream=read(a.survey/'inputs.json')
    if upstream['rev']!=meta['source']:
        raise ValueError('Base map revision mismatch')
    districts=read(a.survey/'regions.json')
    base={'plots':[{'name':o.get('label') or o['name'],'id':o['key'],'area':o['area'],
                    'codes':o['inventory'],'x':o['p'][0],'z':o['p'][2],'shape':o['shape']} for o in plots],
          'locations':[[o['id'],o['name'],o['p'][0],o['p'][2]] for o in locations],
          'districts':[[k['id'],k['name'],k['at'][0],-k['at'][1]] for k in districts],
          'roads':[[round(o.get('width_m') or 4,1),coords(o['xy'])] for o in survey['roads']+survey['context_roads']],
          'water':[coords(o['xy']) for o in survey['water']+survey['context_water']]}
    tracks=read(a.tracks/'evidence.json')
    rows=join_rows(a.joints)
    clusters=read(a.tracks/'clusters.json')
    if (len(rows)!=stage_counts(joints)['game']['over3cm'] or len(clusters)!=experiment['grid']['clusters']
        or len(tracks['worst'])!=experiment['totals']['offTracks'] or tracks['meta']!=meta):
        raise ValueError('Counts differ from snapshot')
    bundle={'meta':meta,'review':cards,'tracks':[track_row(q) for q in tracks['worst']],
            'grid':experiment['grid'],'clusters':clusters,'stats':experiment['totals'],
            'seams':rows,'joins':stage_counts(joints),'meshes':stage_counts(geo),
            'sourceCount':geo['inputs'],'base':base}
    text=Path(__file__).with_name('review.html').read_text()
    # Treat all geometry names as data, including imported content.
    payload=compact(bundle).replace('<','\\u003c')
    text=text.replace('/*REVIEW_DATA*/',payload).replace('/*MEDIA_DATA*/',compact(attachments))
    a.out.mkdir(exist_ok=False,parents=True)
    (a.out/'review.json').write_text(compact(bundle))
    (a.out/'index.html').write_text(text)
    print(len(rows),'edges,',sum(bool(r['web']) for r in rows),'upstream matches,',len(clusters),'clusters,',len(cards),'reviews')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('survey','geometry','joints','tracks','witness','out'):
        p.add_argument('--'+name,type=Path,required=True)
    p.add_argument('--clip',type=Path)
    p.add_argument('--editorial',type=Path,default=Path(__file__).with_name('review.json'))
    build(p.parse_args())
