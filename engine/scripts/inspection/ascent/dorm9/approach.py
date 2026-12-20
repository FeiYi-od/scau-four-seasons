# SPDX-License-Identifier: MIT
"""Trace the legacy warped flagstones to the original R79 paving, using ordered corners."""
import argparse
from collections import Counter
import json
from pathlib import Path

import numpy as np

from cut import SITE,contact,legacy,read
from pack import PACKET,DOOR
from audit import local
from shells import source_frames,scene_frames,signed_scene,unpack

PAVING={"泰九 · 紫荆路至架空层 · 六列铺石":24840,"泰九 · 入口铺装整体找平层":148}


def match(target,points):
    # Preserve winding and vertex order. Bevels share plan-view coordinates
    # with long vertical edges. A support patch cannot change the thickness
    # of a vertical wall, or displace the two endpoints of a short edge far
    # apart. The allowance is local to this source, never to a whole parcel.
    near=np.flatnonzero(np.abs(points.mean(1)[:,[0,2]]-target.mean(0)[[0,2]]).max(1)<.00065)
    v=points[near]
    error=np.abs(v[:,:,[0,2]]-target[:,[0,2]]).max((1,2))
    dy=v[:,:,1]-target[:,1]
    edge=np.linalg.norm(np.diff(target[[0,1,2,0]][:,[0,2]],axis=0),axis=1)
    allowed=(np.abs(np.diff(dy[:,[0,1,2,0]],axis=1))<(.004+.21*edge)).all(1)
    hits=np.flatnonzero((error<.0006)&(np.abs(dy).max(1)<.40)&allowed)
    if len(hits)>1:
        raise ValueError("Ambiguous approach face")
    if not len(hits):
        return None
    i=hits[0]
    return int(near[i]),round(float(error[i]),7),round(float(abs(dy[i]).max()),7)


def tops(q,x,y):
    # Sample the actual triangle decks, including the seams of 102 stones.
    top=np.full((len(y),len(x)),-np.inf)
    a=q[:,0]
    b,c=q[:,1]-a,q[:,2]-a
    det=b[:,0]*c[:,1]-b[:,1]*c[:,0]
    low,high=q[:,:,:2].min(1),q[:,:,:2].max(1)
    left=np.searchsorted(x,low[:,0])
    right=np.searchsorted(x,high[:,0],side="right")
    start=np.searchsorted(y,low[:,1])
    end=np.searchsorted(y,high[:,1],side="right")
    for i in np.flatnonzero((abs(det)>1e-9)&(right>left)&(end>start)):
        u=slice(left[i],right[i])
        v=slice(start[i],end[i])
        dx,dy=x[u]-a[i,0],y[v,None]-a[i,1]
        r=(dx*c[i,1]-dy*c[i,0])/det[i]
        t=(dy*b[i,0]-dx*b[i,1])/det[i]
        hit=(r>=-1e-6)&(t>=-1e-6)&(r+t<=1.000001)
        z=a[i,2]+r*b[i,2]+t*c[i,2]
        np.maximum(top[v,u],z,out=top[v,u],where=hit)
    return top


def grade(atlas,paving):
    # Only the five shared turf vertices from the left verge that occlude
    # the entrance (direct intrusion or visible vegetation through stone).
    # Move all incidences together in the rendering layer. No survey edit.
    corrections={(910.5,471.1):(-8.373,.180),(910.5,476.7):(-8.221,.150),
                 (912.9,473.2):(-8.370,.170),(912.9,470.4):(-8.453,.120),
                 (908.,474.7):(-8.157,.055)}
    blob=signed_scene(Path("public/campus"),atlas["geometry"])
    header,_=unpack(blob)
    pages={tuple(page[:3]):page[11]for page in header["pages"]}
    changes=[]
    before,after=[],[]
    affected=Counter()
    for label,p,centre,step,_,kind in scene_frames(blob):
        if np.any(centre+step*32768<[907,-9,469]) or np.any(centre-step*32768>[914,-7,478]):
            continue
        level,x,z,chunk=map(int,label.split("/"))
        page=pages[level,x,z]
        points=(p*step+centre).reshape(-1,3)
        adjusted=points.copy()
        for (sx,sz),(sy,amount)in corrections.items():
            for k in np.flatnonzero(np.abs(points-[sx,sy,sz]).max(1)<=.0011):
                if kind[k//3]!=4 or step[1]!=.001:
                    raise ValueError("Junction with non-soil material")
                old=int(p.reshape(-1,3)[k,1])
                changes.append([page,chunk,int(k),old,old-round(amount/step[1])])
                affected[sx,sz]+=1
                adjusted[k,1]-=amount
        if level==0:
            soil=(kind==4)|(kind==7)
            if soil.any():
                before.append(points.reshape(-1,3,3)[soil])
                after.append(adjusted.reshape(-1,3,3)[soil])
    if [affected[key]for key in corrections]!=[4,4,7,6,8]:
        raise ValueError("Unexpected seam ownership")
    x=DOOR+np.arange(-1.785,1.8,.03)
    y=np.arange(-23.45,-13.45,.05)
    deck=tops(local(paving),x,y)
    old=deck-tops(local(np.concatenate(before)),x,y)
    new=deck-tops(local(np.concatenate(after)),x,y)
    if not np.isfinite([old,new]).all() or new.min()<.07 or (old<0).sum()!=1746:
        raise ValueError("Review soil coverage or approach registration")
    print("R79 pavement",new.size,"samples, intrusion count",int((old<0).sum()),int((new<0).sum()),
          "minimum separation",round(float(new.min()),6))
    return sorted(changes)


def resolve(folder,capture,study):
    atlas=read(Path("content/campus/atlas.json"))
    base=read(study/"cut.json")
    source=folder/SITE
    m=read(source.with_suffix(".json"))
    if base["packet"]!=PACKET or base["source"]!=atlas["source"] or m["binarySha256"]!=PACKET:
        raise ValueError("Stale site")
    from hashlib import file_digest
    with source.with_suffix(".bin").open("rb")as f:
        if file_digest(f,"sha256").hexdigest()!=PACKET:
            raise ValueError("Stale model")
    p=np.memmap(source.with_suffix(".bin"),mode="r",dtype="<f4",shape=(m["counts"]["triangles"],3,3))
    entries=[o for o in m["objects"]if o["name"]in PAVING]
    if {o["name"]:o["triangles"]for o in entries}!=PAVING or len(entries)!=len(PAVING):
        raise ValueError("Unknown pavement source")
    pieces=np.concatenate([p[o["start"]:o["start"]+o["triangles"]]for o in entries]).astype("f8")
    owners=[(o["id"],k)for o in entries for k in range(o["triangles"])]
    # Collect candidates near the approach, excluding all previously retired
    # faces. A proximity hit alone never qualifies for retirement.
    old,refs=legacy(atlas)
    already={(page,chunk,k)for page,chunk,start,n in base["spans"]for k in range(start,start+n)}
    if len(already)!=base["matched"]:
        raise ValueError("Conflicting base ranges")
    addr=[(page,chunk,int(k))for page,chunk,ids in refs for k in ids]
    x,h,z=old.mean(1).T
    sel=np.flatnonzero((x>908)&(x<915)&(z>468)&(z<482)&(h>-10)&(h<-7))
    keys=[addr[i]for i in sel if addr[i] not in already]
    mask=dict(source=atlas["source"],geometry=atlas["geometry"]["sha256"],
              spans=[[*a,1]for a in keys],matched=len(keys))
    v,refs,step=contact.selected_faces(atlas,mask)
    result=[]
    taken=set()
    for tag in ("urban","urban_near"):
        for frame,q,centre,s,_,kind in source_frames(capture,tag):
            if np.any(centre+abs(s)*32768<[908,-10,468]) or np.any(centre-abs(s)*32768>[915,-7,482]):
                continue
            points=q*s+centre
            x,h,z=points.mean(1).T
            ids=np.flatnonzero((x>908)&(x<915)&(z>468)&(z<482)&(h>-10)&(h<-7)&(kind==0))
            if not len(ids):
                continue
            linked=contact.source_matches(points[ids],v,step)
            for row in np.flatnonzero(linked>=0):
                j=int(ids[row])
                hit=match(points[j],pieces)
                if hit is None:
                    continue
                face,error,dy=hit
                if face in taken or np.ptp(points[j,:,1])>=.39:
                    raise ValueError("Duplicate or obstacle candidate")
                taken.add(face)
                result.append([*refs[linked[row]],tag,int(frame),j,*owners[face],error,dy])
    if len(set(tuple(row[:3])for row in result))!=841 or len(result)!=841 or \
        Counter((r[3],r[4])for r in result)!={("urban",102):63,("urban_near",1039):778}:
        raise ValueError("Unverified capture or model revision")
    spans=[]
    for page,chunk,i,*_ in sorted(result):
        if spans and spans[-1][:2]==[page,chunk] and sum(spans[-1][2:])==i:
            spans[-1][3]+=1
        else:
            spans.append([page,chunk,i,1])
    return dict(schema=1,packet=PACKET,site=SITE,geometry=mask["geometry"],source=mask["source"],
                matched=len(result),spans=spans,
                columns=["page","chunk","sourceFace","archive","frame","face","object","triangle","maxXZ","maxY"],
                evidence=result,soil=grade(atlas,pieces))


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("raw",type=Path)
    parser.add_argument("capture",type=Path)
    parser.add_argument("study",type=Path)
    args=parser.parse_args()
    body=resolve(args.raw,args.capture,args.study)
    with (args.study/"approach.json").open("x")as stream:
        json.dump(body,stream,separators=(",",":"))
    print(body["matched"],len(body["spans"]),max(r[-2]for r in body["evidence"]))
