# SPDX-License-Identifier: MIT
"""Measure real render/contact disagreement and changes on the adjacent road.
Usage: python seams.py <untreated xyfull> <capture of candidate> <report.json>
Run on capture.ts output, not on the compiler's projected grade.
"""
from assembly import argparse,check,Path,load,work_frame,np,Section,json

def evaluate(e,project):
    results={}
    for name,us,ts in [
        ('north',np.arange(.01,78.1,.3),np.arange(27.03,28.55,.18)),
        ('west',np.arange(-2.04,0.,.23),np.arange(16.02,27.,.24)),
        ('corner',np.arange(-2.,0.,.18),np.arange(27.,28.71,.18))
    ]:
        pairs=[]
        for u in us:
            for t in ts:
                x,y,z=project([u,t,-3.585])
                top=[];land=[]
                for mode,h,k,i in e.hits(x,z,y,9):
                    if mode=='contact' and k.startswith('surface.land.'):land.append(h)
                    if mode=='view' and k[4][:3]==[174,170,153]:top.append(h)
                if not top or not land:continue
                pairs.append((abs(max(land)-max(top)),x,z))
        check(len(pairs),'Missing clipped apron: '+name)
        worst=max(pairs)
        results[name]=dict(count=len(pairs),maxMm=round(worst[0]*1000,2),
            p95Mm=round(1000*np.quantile([p[0]for p in pairs],.95),2),location=list(worst[1:]))
    return results

def carriageway(e,project):
    strip={}
    for u in np.arange(72,86.9,.5):
        for v in np.arange(29.9,42.,.25):
            x,y,z=project([u,v,-3.585])
            for mode,h,k,i in e.hits(x,z,y,8):
                if mode=='view'and k[4][:3]==[121,123,119]:
                    strip[u,v]=h
    return strip

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ['original','after','out']:p.add_argument(name,type=Path)
    args=p.parse_args()
    site=next(r for r in load('walk')['sites']if r['id']=='hs')
    _,project=work_frame(site)
    e=Section(args.original);f=Section(args.after)
    before=evaluate(e,project);after=evaluate(f,project)
    old=carriageway(e,project);new=carriageway(f,project)
    check(len(old)>120 and set(old)==set(new),'Different road footprint')
    change=round(max(abs(old[i]-h) for i,h in new.items())*1000,2)
    results=dict(before=before,after=after,unchangedFootprint=len(old),roadMaxChangeMm=change)
    args.out.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
    print({k:(v['count'],v['maxMm'])for k,v in after.items()},len(old),change)
    check(all(v['count']==before[k]['count']and v['maxMm']<50 for k,v in after.items()),'Grade at the B1 cut')
    check(change<10,'Angled road changed')

if __name__=='__main__':main()
