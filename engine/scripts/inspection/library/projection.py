# SPDX-License-Identifier: GPL-3.0-only
"""Compare actual source triangle corners to the mounted static draws, without exporting geometry."""
from argparse import ArgumentParser
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import sys

import numpy as np

from rigidity import EPS, HERE, Scene, snapshot, source, transform, witness

sys.path.insert(0,str(HERE.parent))
sys.path.insert(0,str(HERE.parent/"eastlab/roof"))
from geometry import Upgrade
from eastlab import model
from ascent.dorm9.model import shade
from ts13 import pack as shop


def r79(scene, folder, inputs):
    dorm = scene.entry["id"]=="dorm9"
    source_packet = model.raw if dorm else Upgrade(clear_landings=True)
    bank = {}
    for name in (["taishan-dorm-09"] if dorm else model.PACKETS):
        metadata=(folder/(name+".json")).read_bytes()
        page=json.loads(metadata)
        inputs[name]=dict(page=sha256(metadata).hexdigest(),packet=page["binarySha256"],blend=page["sha256"])
        for obj,p,_,mats,table in source_packet(folder/name):
            if obj["id"]in scene.records:
                bank[obj["id"]] = obj,p,mats,table
    retained = {}
    for key in scene.records:
        row, = scene.records[key]
        ref = row["node"]
        # Degenerate faces were culled on the prototype, not on independent
        # instance poses. Use the same surviving original triangle indices.
        if ref not in retained:
            _,template,indices,table = bank[ref]
            classes=np.array([(shade if dorm else model.material)(m) for m in table])[indices]
            scale=1000000 if row["site"].endswith("-signs")or (dorm and row["role"]=="sign"
                         and ("层牌"in row["name"]or "公寓门牌"in row["name"])) else 10000
            cross=np.cross(template[:,1]-template[:,0],template[:,2]-template[:,0])
            ok=np.abs(cross).max(1)>1.e-10
            centre=template.reshape(-1,3).mean(0,dtype="d")
            q=np.rint((template-centre)*scale).astype("i8")
            ok &= np.any(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)
            retained[ref]={k:np.flatnonzero(ok&(classes==k))for k in np.unique(classes[ok])}
        _,p,_,_=bank[key]
        yield key,p,retained[ref]


def ts13(scene, folder, inputs):
    """The store intentionally simplifies detail. Compare to the specified local reduction, then pose it."""
    metadata=(folder/"index.json").read_bytes()
    page=json.loads(metadata)
    inputs["index"]=sha256(metadata).hexdigest()
    inputs["meshes"]={}
    by_key=defaultdict(list)
    for o in page["objects"]:
        by_key[o["key"]].append(o)
    by_name={rows[0]["name"]:key for key,rows in scene.records.items()}
    if len(by_name)!=len(scene.records):
        raise ValueError("Ambiguous store object name")
    mode=np.array([1 if a["name"].endswith(("13透片","13亚克力","13橱窗")) else
        2 if a["name"].endswith("13乳罩")else 0 for a in page["mats"]])
    for k,obs in by_key.items():
        spec=page["meshes"][k]
        stock=json.loads(spec["stock"]) if spec["stock"]else []
        label=obs[0]["group"].split("/ ")[1][:2]
        step=.041 if stock and stock[0]=="pack" else .018 if stock and stock[0]=="ts13-display" else \
             .022 if label in ("07","08","47") else .001 if label in ("01","02","03","05","32") else .008
        with (folder/(str(k)+".npz")).open("rb")as handle:
            inputs["meshes"][str(k)]=sha256(handle.read()).hexdigest()
            handle.seek(0)
            with np.load(handle,allow_pickle=False)as data:
                vertices,indices,mats=shop.reduce_mesh(data,step)
        groups={kind:np.flatnonzero(mode[mats]==kind) for kind in np.unique(mode[mats])}
        for ob in obs:
            key=by_name[ob["name"]]
            row=scene.records[key][0]
            if row["collection"]!=ob["group"] or row["meshName"]!=spec["name"] or row.get("parent")!=ob["parent"]:
                raise ValueError("Store object reassigned "+key)
            world=transform(vertices,np.array(ob["matrix"]))@shop.axis.T-[0,6.13,0]
            yield key,world[indices],groups


def validate(scene, folder):
    issues=[]
    verified=[]
    count=0
    is_shop=scene.entry["id"]=="ts13"
    inputs={}
    for key,p,groups in (ts13 if is_shop else r79)(scene,folder,inputs):
        row=scene.records[key][0]
        materials=set()
        maximum=0.
        n=0
        for block in scene.surfaces(key):
            b,primitive,_,_,actual=block
            material=scene.doc["meshes"][b["mesh"]]["primitives"][primitive]["material"]
            indices=groups.get(material)
            materials.add(material)
            if indices is None or len(actual)!=3*len(indices):
                issues.append(dict(kind="changed-topology",source=source(row),node=b["node"],material=material,
                    observed=len(actual)//3,expected=None if indices is None else len(indices)))
                continue
            expected=transform(p[indices].reshape(-1,3),scene.host)
            delta=np.linalg.norm(expected-actual,axis=1)
            k=int(delta.argmax())
            error=float(delta[k])
            if error>EPS:
                issues.append(dict(kind="projection-drift",source=source(row),localFace=int(indices[k//3]),
                    expected=expected[k].round(6).tolist(),actual=witness([block],k,actual[k]),maxMetres=round(error,7)))
            maximum=max(maximum,error)
            n+=len(indices)
        count+=n
        if materials!=set(groups):
            issues.append(dict(kind="material-groups",source=source(row)))
        verified.append(dict(id=key,role=row["role"],compared=n,maxMetres=round(maximum,7)))
    if len(verified)!=len(scene.records) or {r["id"]for r in verified}!=set(scene.records):
        raise ValueError("Incomplete instance coverage")
    return dict(asset=scene.entry["id"],model=scene.entry["model"]["sha256"],objects=len(verified),
                inputs=inputs,compared=count,installed=scene.entry["model"]["triangles"],issues=issues,checks=verified,
                maxMetres=max(r["maxMetres"]for r in verified),
                stage="local simplification and authored matrix"if is_shop else "R79 post-authoring, pre-quantization")


def run(root,inspection,folders):
    results=[]
    for a in inspection["assets"]:
        if a["id"]in folders:
            results.append(validate(Scene(root,a),folders[a["id"]]))
    return dict(schema=1,version=inspection["version"],threshold=EPS,assets=results)


if __name__=="__main__":
    parser=ArgumentParser(description=__doc__)
    parser.add_argument("campus",type=Path)
    parser.add_argument("out",type=Path)
    for key in ["eastlab","dorm9","ts13"]:
        parser.add_argument("--"+key,type=Path)
    args=parser.parse_args()
    folders={k:v for k,v in vars(args).items()if k not in ("campus","out")and v}
    if not folders:parser.error("Choose at least one source folder")
    report=run(args.campus,snapshot(args.campus,folders),folders)
    with args.out.open("x")as out:
        json.dump(report,out,ensure_ascii=False,allow_nan=False,separators=(",",":"))
    for result in report["assets"]:
        print(result["asset"],result["objects"],result["compared"],result["maxMetres"],len(result["issues"]))
    if any(r["issues"]or r["compared"]!=r["installed"]for r in report["assets"]):
        raise SystemExit(2)
