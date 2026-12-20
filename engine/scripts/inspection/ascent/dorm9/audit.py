# SPDX-License-Identifier: MIT
"""Sample actual R79 mesh vertically at stair treads, thresholds and the porch."""
import argparse
from pathlib import Path
import json
import sys

import numpy as np

from pack import BASE,C,S,X,Z,DOOR,PACKET

sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from eastlab import model


def local(p):
    return (p-np.array([X,BASE,Z])) @ np.array([[C,-S,0],[0,0,1],[-S,-C,0]])


def measure(folder,study):
    source=folder/"taishan-dorm-09"
    if json.loads(source.with_suffix(".json").read_bytes())["binarySha256"]!=PACKET:
        raise ValueError("Check source geometry version")
    pack=json.loads((study/"pack.json").read_bytes())
    samples=[]
    for e in pack["entities"]:
        if ".run" in e["id"] and ".t" in e["id"] or e["id"].startswith("dorm9.step"):
            x,y,z=local(np.array(e["p"]))
            for dx in (-.38,0.,.38):
                samples.append((e["id"],x+dx,y,z+e["body"]["size"][1]/2))
    if len(samples)!=3*(2*7*18+3):
        raise ValueError("Incomplete physical steps")
    for key,y,h in [("glass",-9.755,0),("door",-1.306,6.312),("balcony",-7.718,6.3285)]:
        for x in [-.255,.0,.255]:
            samples.append((key,DOOR+x,y,h))
    probes=np.array([s[1:]for s in samples])
    support=np.full(len(samples),-np.inf)
    overhead=np.full(len(samples),np.inf)
    for o,v,*_ in model.raw(source):
        q=local(v)
        inside=(probes[:,:2]>=q[:,:,:2].min((0,1)))&(probes[:,:2]<=q[:,:,:2].max((0,1)))
        if not inside.all(1).any():
            continue
        a=q[:,0]
        b,c=q[:,1]-a,q[:,2]-a
        det=b[:,0]*c[:,1]-b[:,1]*c[:,0]
        valid=abs(det)>1e-9
        low,high=q[:,:,:2].min(1),q[:,:,:2].max(1)
        for i in np.flatnonzero(inside.all(1)):
            x,y,h=probes[i]
            keep=(low[:,0]<=x)&(low[:,1]<=y)&(high[:,0]>=x)&(high[:,1]>=y)&valid
            if not keep.any():
                continue
            u,w,t=a[keep],b[keep],c[keep]
            dx,dy=x-u[:,0],y-u[:,1]
            r=(dx*t[:,1]-dy*t[:,0])/det[keep]
            s=(dy*w[:,0]-dx*w[:,1])/det[keep]
            z=(u[:,2]+r*w[:,2]+s*t[:,2])[(r>=-1.e-6)&(s>=-1.e-6)&(r+s<=1.000001)]
            if z.size:
                support[i]=max(support[i],z[z<h+.035].max(initial=-np.inf))
                overhead[i]=min(overhead[i],z[z>=h+.035].min(initial=np.inf))
    report={}
    for i,(key,x,y,h) in enumerate(samples):
        label="stairs" if ".run" in key else "entry" if key.startswith("dorm9.step") else key
        gap=overhead[i]-support[i]
        offset=abs(support[i]-h)
        if offset>.01 or gap<1.80:
            raise ValueError((key,x,y,h,support[i],overhead[i]))
        row=report.setdefault(label,dict(samples=0,maxOffset=0,minHeight=None))
        row["samples"]+=1
        row["maxOffset"]=max(row["maxOffset"],round(float(offset),5))
        if np.isfinite(gap):
            row["minHeight"]=round(float(min(gap,row["minHeight"] or np.inf)),5)
    return report


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("folder",type=Path)
    cli.add_argument("study",type=Path)
    args=cli.parse_args()
    print(json.dumps(measure(args.folder,args.study)))
