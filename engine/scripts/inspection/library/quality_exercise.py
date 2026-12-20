# SPDX-License-Identifier: MIT
"""Change independent in-memory copies of actual installed packet records, never the input."""
from argparse import ArgumentParser
from copy import deepcopy
from pathlib import Path
import json

from rigidity import Scene, compare, snapshot, triangles


def test(root, snapshot_data):
    by_name = {a["id"]:a for a in snapshot_data["assets"]}
    def select(asset, names, contacts):
        e = deepcopy(by_name[asset])
        e["objects"]=[o for o in e["objects"] if o["name"]in names]
        e["entities"]=[v for v in e["entities"] if v["id"]in contacts]
        if {v["name"]for v in e["objects"]}!=set(names) or len(e["entities"])!=len(contacts):
            raise ValueError("Fixture changed "+asset)
        return e
    def run_case(name, before, after, expected, vertex=False):
        a,b=Scene(root,before),Scene(root,after)
        if vertex:
            b.raw=bytearray(b.raw)
            obj=b.entry["objects"][0]
            _,_,indices,v=next(triangles(b.doc,b.raw,obj))
            v[indices[0,0],1]+=.08
        result=compare(a,b)
        if result["counts"]!=expected:
            raise AssertionError((name,result["counts"],expected))
        return dict(test=name,**result)
    tests=[]
    a=select("eastlab",["东实 · 大门东 · 门扇"],["east.south"])
    tests.append(run_case("source-vertex",a,deepcopy(a),{"non-rigid-shape":1},True))
    b=deepcopy(a)
    del b["objects"][0]["parent"]
    b["entities"][0]["anchor"]["target"][0]+=.5
    tests.append(run_case("detached-hinge-and-anchor",a,b,{"parent-link":1,"anchor-change":1}))

    a=select("dorm9",["泰九 · 305 · 墙身及双窗","泰九 · 304 · 墙身及双窗","泰九 · 西梯 · 1 至 2"],["dorm9.south","dorm9.step0"])
    b=deepcopy(a)
    for o in b["objects"]:
        if "305"in o["name"]:
            o["matrix"][1]+=.05
        if "西梯"in o["name"]:
            o["matrix"][13]+=.17
    next(e for e in b["entities"]if "step0"in e["id"])["p"][1]+=.17
    tests.append(run_case("single-sheared-window-and-shifted-stairs",a,b,
                          {"non-rigid-shape":1,"shifted-placement":1,"contact-change":1}))

    b=deepcopy(a)
    for row in [b,*b["objects"]]:
        row["matrix"][13]+=2.25
    for row in b["entities"]:
        row["p"][1]+=2.25
        if "anchor"in row:row["anchor"]["target"][1]+=2.25
    tests.append(run_case("whole-host-lift",a,b,{}))

    a=select("ts13",["泰山13 / 带脚踏的高脚座","泰山13 / 带脚踏的高脚座.001",
                     "泰山13 / 滑轨、门机、门夹、反射玻璃与五金"],["ts13.step1"])
    b=deepcopy(a)
    stools=[o for o in b["objects"]if o["role"]=="seat"]
    stools[1]["matrix"]=stools[0]["matrix"][:]
    tests.append(run_case("coincident-seats",a,b,{"coincident-instance":1,"shifted-placement":1}))
    b=deepcopy(a)
    b["objects"].remove(next(o for o in b["objects"]if o.get("range",{}).get("firstFace")==0))
    tests.append(run_case("missing-material-span",a,b,{"changed-topology":1}))
    return tests


if __name__=="__main__":
    parser=ArgumentParser(description=__doc__)
    parser.add_argument("campus",type=Path)
    parser.add_argument("report",type=Path)
    args=parser.parse_args()
    data=snapshot(args.campus)
    cases=test(args.campus,data)
    with args.report.open("x")as out:
        json.dump(dict(schema=1,version=data["version"],simulated=True,cases=cases),out,ensure_ascii=False,indent=2)
    print(len(cases),"verified cases")
