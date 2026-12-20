# SPDX-License-Identifier: MIT
"""Trace Dorm 9 WSP faces to R79 and archived obstacle triangles. No polygon wipe."""
import argparse
from hashlib import sha256
import importlib
from pathlib import Path
import sys
import json
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from shells import read,signed_scene,unpack,scene_frames
matcher=importlib.import_module("map-geometry-eastlab")
contact=importlib.import_module("map-geometry-contacts")

SITE="taishan-dorm-09"
BOUNDS=(890,952,437,485)

def legacy(atlas):
    blob=signed_scene(Path("public/campus"),atlas["geometry"])
    header,_=unpack(blob)
    pages={tuple(page[:3]):page[11] for page in header["pages"]}
    parts,refs=[],[]
    a,b,c,d=BOUNDS
    for label,q,centre,step,_,_ in scene_frames(blob):
        pad=step*32768
        if np.any(centre+pad<[a,-18,c]) or np.any(centre-pad>[b,36,d]):
            continue
        level,x,z,chunk=map(int,label.split("/"))
        points=(q*step+centre).astype("f4")
        xx,yy,zz=points.mean(1).T
        ids=np.flatnonzero((xx>a)&(xx<b)&(zz>c)&(zz<d)&(yy>-18)&(yy<36)&(np.ptp(points,axis=1).max(1)>=.02))
        if len(ids):
            refs.append((pages[level,x,z],chunk,ids))
            parts.append(points[ids])
    return np.concatenate(parts),refs

def current(folder):
    m=read(folder/(SITE+".json"))
    path=folder/(SITE+".bin")
    with path.open("rb")as f:
        import hashlib
        sha=hashlib.file_digest(f,"sha256").hexdigest()
    size=m["counts"]["triangles"]
    if m["id"]!=SITE or m["geometry"]!="raw" or m["keys"]!=["205502451"] or m["binarySha256"]!=sha or \
       path.stat().st_size!=size*80 or m["sha256"]!=read(Path("content/authoring/r79.json"))["blend"]:
        raise ValueError("Stale or corrupt R79 Dorm 9")
    xyz=np.memmap(path,dtype="<f4",mode="r",shape=(size,3,3))
    pieces,owners=[],[]
    for i,o in enumerate(m["objects"]):
        p=xyz[o["start"]:o["start"]+o["triangles"]]
        mask=np.ptp(p,axis=1).max(1)>=.012
        if mask.any():
            pieces.append(p[mask])
            owners.append(np.full(mask.sum(),i,'i4'))
    return np.concatenate(pieces),np.concatenate(owners),m

def trace(folder,capture):
    atlas=read(Path("content/campus/atlas.json"))
    inputs=read(capture/"inputs.json")
    sources=read(Path("content/campus/upstream.json"))["sources"]
    if inputs["rev"]!=atlas["source"] or any(inputs["sources"].get(k)!=v for k,v in sources.items()):
        raise ValueError("Different map source")
    old,refs=legacy(atlas)
    new,owner,m=current(folder)
    ids,best=matcher.correspond(old,new,owner)
    mask=ids>=0
    print(len(old),len(new),mask.sum(),flush=True)
    if not mask.any():
        raise ValueError("No common Dorm 9 geometry")
    counts=np.bincount(ids[mask],minlength=len(m["objects"]))
    matches=[dict(id=o["id"],name=o["name"],matched=int(n))for o,n in zip(m["objects"],counts) if n]
    render=dict(schema=1,source=atlas["source"],geometry=atlas["geometry"]["sha256"],
        contact=atlas["contact"]["sha256"],site=SITE,packet=m["binarySha256"],
        matched=int(mask.sum()),maxError=float(best[mask].max()),spans=matcher.spans(refs,ids),objects=matches)
    p,ref,step=contact.selected_faces(atlas,render)
    found=contact.contacts(capture,p,step,BOUNDS)
    physical,evidence=[],[]
    for page,kind,triangles in contact.archive(atlas,BOUNDS):
        for i,tri in enumerate(triangles):
            key=(kind,tuple(tri.ravel()))
            if key not in found:
                continue
            record,frame,face,link=found[key]
            evidence.append([page,i,record,frame,face,*ref[link]])
            if physical and physical[-1][0]==page and sum(physical[-1][1:])==i:
                physical[-1][2]+=1
            else:
                physical.append([page,i,1])
    if not evidence:
        raise ValueError("No confirmed Dorm 9 contact spans")
    print(len(evidence),len(physical))
    render.update(physical=physical,contacts=len(evidence),
        evidenceColumns=["key","face","obstacle","frame","rawFace","page","chunk","sourceFace"],evidence=evidence)
    return render

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("raw",type=Path)
    parser.add_argument("capture",type=Path)
    parser.add_argument("out",type=Path)
    args=parser.parse_args()
    data=trace(args.raw,args.capture)
    with args.out.open("x",encoding="utf-8")as out:
        json.dump(data,out,ensure_ascii=False,separators=(",",":"))
