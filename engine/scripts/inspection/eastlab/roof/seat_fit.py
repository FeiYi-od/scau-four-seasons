# SPDX-License-Identifier: MIT
"""Compare minimum pull-back estimates against the original scene without moving any chair."""
import argparse
import json
from pathlib import Path

import numpy as np

from geometry import model, lab, local


def overlaps(q, low, high):
    selected = np.all((q.min((0,1)) <= high) & (q.max((0,1)) >= low),1)
    if not selected.any():
        return 0
    a, b = q.min(1), q.max(1)
    return sum(int(np.any(np.all((a <= hi) & (b >= lo),1))) for lo,hi in zip(low[selected], high[selected]))


def check(folder, study, evidence):
    data = json.loads((study/"source.json").read_bytes())
    if evidence["version"] != json.loads((study/"evidence.json").read_bytes())["version"]:
        raise ValueError("Different map version")
    lookup = {row["source"]:row for row in evidence["rows"]}
    seats,other = {},[]
    for obj,points,*_ in model.raw(folder/"taishan-eastlab"):
        lo,hi = obj["bounds"]
        if "423" not in obj.get("collection","") or lo[1]>14.8 or hi[1]<13.949:
            continue
        if obj["collection"] == "423 · 座椅":
            row = lookup.get(obj["id"])
            offset = np.zeros(3)
            if row and "pullback" in row:
                offset = np.array(row["pullback"]["q"])-row["dock"]
            seats[obj["name"]] = (row,local(points),local(points+offset))
        else:
            q = local(points)
            mask = (q[:,:,2].max(1)>11.924) & (q[:,:,2].min(1)<12.75)
            if mask.any():
                other.append((obj["name"],q[mask].min(1),q[mask].max(1)))
    if len(seats)!=48 or sum(row is not None for row,_,_ in seats.values())!=47:
        raise ValueError("Unlinked source chairs")
    path = local(np.array(data["upstairs"][-12:]))[:,:2]
    samples = np.concatenate([np.linspace(a,b,200) for a,b in zip(path,path[1:])])

    def distance(q):
        low,high = q.min((0,1))[:2],q.max((0,1))[:2]
        delta = np.maximum(np.maximum(low-samples,samples-high),0)
        return float(np.linalg.norm(delta,axis=1).min())

    touched = []
    for name,(row,q,r) in seats.items():
        if not row or "pullback" not in row:
            continue
        moved = np.concatenate([q,r],axis=1)
        candidates = [obj for obj,low,high in other if overlaps(moved,low,high)]
        for obj,(_,p,t) in seats.items():
            if name==obj:
                continue
            sweep = np.concatenate([p,t],axis=1)
            if overlaps(moved,sweep.min(1),sweep.max(1)):
                candidates.append(obj)
        touched.append(dict(name=name,mm=row["pullback"]["mm"],before=distance(q),
                            after=distance(r),overlaps=candidates))
    # Project chair extents onto the transverse aisle normal. The bag on
    # seat 20 remains at its original position throughout the sweep.
    aisles = []
    for field in [1,2]:
        for boundary in [1.222,-2.485]:
            x = lab.LAB-lab.A+boundary
            outer = [v[field][:,:,0].min() for v in seats.values() if v[field][:,:,0].mean()>x]
            inner = [v[field][:,:,0].max() for v in seats.values() if v[field][:,:,0].mean()<x]
            aisles.append(dict(after=field==2,boundary=boundary,minimum=float(min(outer)-max(inner))))
    return dict(version=evidence["version"],shift=touched,aisles=aisles)


if __name__=="__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("raw",type=Path)
    cli.add_argument("study",type=Path)
    cli.add_argument("report",type=Path)
    args = cli.parse_args()
    print(json.dumps(check(args.raw,args.study,json.loads(args.report.read_bytes())),ensure_ascii=False))
