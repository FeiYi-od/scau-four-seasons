# SPDX-License-Identifier: MIT
"""Prepare the source patch for a host with later, independently authored parcels.
Use before that branch's rebase.py. Only removes competing ownership. The
original signed roadbed, its grade checks and all non-terrain finishes stay intact.
"""
from hashlib import sha256
from pathlib import Path
import gzip,json,argparse

def unpack(path):
    data=gzip.decompress(path.read_bytes())
    cut=4+int.from_bytes(data[:4],'little')
    return json.loads(data[4:cut]),data[cut:]

def check(condition,text):
    if not condition:raise ValueError(text)

def release(art,area):
    check(art['name']=='sitefit' and area['name']=='hsreal','Mixed map layers')
    for k in ('contact','geometry'):check(art[k]==area[k],'Different '+k)
    fit=art['fit']
    displaced={}
    buried={}
    for r in area['placements']:
        for index,x,y,z,*target in r.get('trees',[]):
            check(index not in displaced,'Duplicate tree in active parcels')
            displaced[index]=(r['site'],y)
        for row in r['render']:
            key=row['page'],row['chunk']
            owned=buried.setdefault(key,set())
            owned.update(i//3 for i,*_ in row['lower'])
            for i,n in row['drop']:owned.update(range(i,i+n))
    stats={'transplants':[],'excludedSlopes':0}
    shared=[]
    for index,h,target in fit['roots']:
        if index in displaced:
            parcel,old=displaced[index]
            check(old==h,'Different tree provenance')
            stats['transplants'].append([index,parcel])
        else:shared.append([index,h,target])
    fit['roots']=shared
    for b in fit['display']:
        skip=buried.get((b['page'],b['chunk']))
        if not skip or not b.get('finish'):continue
        spans=[]
        for first,n,k in b['finish']:
            start=first
            for j in range(first,first+n):
                if j not in skip:continue
                check(100<k<=163,'A structure or path is being overwritten')
                if j>start:spans.append([start,j-start,k])
                start=j+1
                stats['excludedSlopes']+=1
            if start<first+n:spans.append([start,first+n-start,k])
        if spans:b['finish']=spans
        else:del b['finish']
    fit['display']=[b for b in fit['display']if any(b.get(k)for k in ('move','finish','omit'))]
    return stats

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('site',type=Path)
    p.add_argument('active',type=Path)
    p.add_argument('out',type=Path)
    a=p.parse_args()
    source,tail=unpack(a.site)
    area,_=unpack(a.active)
    report=release(source,area)
    body=json.dumps(source,ensure_ascii=False,separators=(',',':')).encode()
    packed=gzip.compress(len(body).to_bytes(4,'little')+body+tail,mtime=0)
    with a.out.open('xb')as f:f.write(packed)
    print(dict(file=sha256(packed).hexdigest(),**report))

if __name__=='__main__':main()
