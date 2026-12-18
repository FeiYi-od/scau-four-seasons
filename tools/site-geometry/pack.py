# SPDX-License-Identifier: MIT
"""Compile DS01 geometry, contact metadata and old mesh cut lists."""
import argparse
from pathlib import Path
import json
import gzip
from hashlib import sha256
from layers import layer,road_layer,write
from retire import WEB,retire

HERE=Path(__file__).resolve().parent
def encode(value):return json.dumps(value,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('models',type=Path)
    parser.add_argument('survey',type=Path)
    parser.add_argument('--out',type=Path,default=WEB)
    parser.add_argument('--layouts',type=Path,default=HERE/'layouts')
    args=parser.parse_args()
    out=args.out
    out.mkdir(exist_ok=True,parents=True)
    sites=[json.loads((args.layouts/(k+'.json')).read_text()) for k in ('hs','js','xy')]
    cuts,extras=retire(args.survey,sites)
    arena=json.loads((args.layouts/'arena-outside.json').read_text())
    sites.append(arena)
    packs={}
    bases=[]
    nav=[]
    for site in sites:
        key=site['id']
        if not site.get('existing'):
            base,detail=layer(args.models,site,extras[key])
            bases.append(base)
            if '_roadMesh' in site:bases.append(road_layer(site['_roadMesh']))
            packs[key]=write(out/('site-'+key+'.gz'),[detail])
        item={k:site[k] for k in ('id','name','placement','mask','terrain','spawns')}
        if site.get('existing'):item['existing']=True
        item['floors']=[[f['z'],f['poly'],f.get('holes',[])] for f in site['floors']]
        item['ramps']=[[*r['a'],*r['b'],r['width']] for r in site['ramps']]
        item['walls']=[[*w['a'],*w['b'],w['bottom'],w['top'],w.get('radius',0)] for w in site['walls']]
        # Keep the compact geometry tuples unchanged. Only surfaces with
        # explicit opt-in support wheels. Other sites keep their old encoding.
        ride={kind:[i for i,face in enumerate(site[kind]) if face.get('ride') is True]
              for kind in ('floors','ramps')}
        if any(ride.values()):item['ride']=ride
        if '_road' in site:item['road']=site['_road']
        nav.append(item)
    packs['base']=write(out/'site-base.gz',bases)
    paths=['assets/'+n+'.bin.gz' for n in ('urban','urban_near','walls','area','sites','details','life')]+['grade.gz','detail744.gz','site-signs.webp','site-facade.webp','tools/ride-lines.json.gz']
    source={f:sha256((WEB/f).read_bytes()).hexdigest() for f in paths}
    body=gzip.compress(encode(dict(sites=nav,cuts=cuts)),mtime=0)
    (out/'site-nav.gz').write_bytes(body)
    packs['nav']=dict(bytes=len(body),sha256=sha256(body).hexdigest())
    (out/'site-assets.json').write_text(json.dumps(dict(source=source,packs=packs),indent=2)+'\n')
if __name__=='__main__':main()
