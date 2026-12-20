# SPDX-License-Identifier: MIT
"""Check authored replacements against a reviewed campus, in metres, not via bounds."""
from argparse import ArgumentParser
from collections import Counter, defaultdict
import gzip
from hashlib import sha256
import json
from pathlib import Path
import struct
import subprocess

import numpy as np


HERE = Path(__file__).resolve().parent
EPS = .002
TARGETS = ("eastlab", "dorm9", "ts13")
IDENTITY = np.eye(4)


def snapshot(root, assets=TARGETS):
    # Compile from the supplied folder, but execute only this tree's loader.
    cmd = ["node", "--import", "tsx", str(HERE/"inspection.ts"), str(root.resolve()), *assets]
    return json.loads(subprocess.check_output(cmd, cwd=HERE.parents[2]))


def matrix(values):
    v = np.asarray(values, dtype="d").reshape(4, 4).T
    if not np.isfinite(v).all() or not np.allclose(v[3], [0, 0, 0, 1]) or abs(np.linalg.det(v[:3,:3])) < 1e-10:
        raise ValueError("Invalid placement")
    return v


def transform(p, frame):
    return p @ frame[:3,:3].T + frame[:3,3]


def rigid(a, b):
    """Best proper rotation for corresponding corners. Never allow a reflection or scale."""
    u, v = a.mean(0), b.mean(0)
    x, y = a-u, b-v
    left, _, right = np.linalg.svd(x.T @ y)
    if np.linalg.det(left @ right) < 0:
        left[:, -1] *= -1
    return x @ (left @ right) + v


def source(o):
    return {k:o[k] for k in ("id","name","role","packet","collection","meshName","parent","parentId",
                              "first","triangles","sourceDigest","source","site") if k in o}


def read(root, entry):
    model = entry["model"]
    path = (root/"public"/model["path"]).resolve()
    if not path.is_relative_to((root/"public/models").resolve()):
        raise ValueError("Model path outside model folder")
    blob = path.read_bytes()
    if sha256(blob).hexdigest()!=model["sha256"]:
        raise ValueError("Changed model during inspection")
    raw = gzip.decompress(blob)
    end = 20 + struct.unpack_from("<I", raw, 12)[0]
    return json.loads(raw[20:end]), memoryview(raw)[end+8:]


def triangles(g, binary, row):
    """The supported R79 and TS13 authored packets use float32 positions and indexed triangles."""
    def stream(k):
        a = g["accessors"][k]
        view = g["bufferViews"][a["bufferView"]]
        if a.get("sparse") or a.get("normalized") or view.get("byteStride"):
            raise ValueError("Unsupported vertex layout in "+row["id"])
        dtype = {5123:"<u2",5125:"<u4",5126:"<f4"}[a["componentType"]]
        dim = {"SCALAR":1,"VEC3":3}[a["type"]]
        return np.frombuffer(binary, dtype=dtype, count=dim*a["count"],
                             offset=view.get("byteOffset",0)+a.get("byteOffset",0)).reshape(-1, dim)
    span = row.get("range", {})
    primitives = g["meshes"][row["mesh"]]["primitives"]
    if "firstFace" in span and len(primitives)!=1:
        raise ValueError("Ambiguous primitive for "+row["id"])
    for number, p in enumerate(primitives):
        positions = stream(p["attributes"]["POSITION"])
        indices = stream(p["indices"]).reshape(-1, 3)
        first = span.get("firstFace",0)
        size = span.get("faces",len(indices))
        if first<0 or size<=0 or first+size>len(indices):
            raise ValueError("Invalid draw range "+row["id"])
        indices = indices[first:first+size]
        if indices.max()>=len(positions):
            raise ValueError('Source index outside vertex table')
        yield number, first, indices, positions


def connectivity(ix):
    # Canonicalize vertex table renumbering without treating a reordered
    # triangle stream as a proven old-to-new face correspondence.
    flat = ix.ravel()
    labels = np.full(int(flat.max())+1, len(flat), "i4")
    np.minimum.at(labels, flat, np.arange(len(flat), dtype="i4"))
    return sha256(labels[flat].astype("<i4").tobytes()).digest()


class Scene:
    def __init__(self, root, entry):
        self.entry = entry
        self.host = matrix(entry["matrix"])
        self.doc, self.raw = read(root, entry)
        self.records = defaultdict(list)
        self.issues = []
        self.contacts = {e["id"]:e for e in entry["entities"]}
        for row in entry["objects"]:
            self.records[row["id"]].append(row)
        for key, rows in self.records.items():
            # TS13 legitimately splits one source into two material draws.
            if len(rows)>1 and (not all("firstFace" in r.get("range",{}) for r in rows)
                                or len({r["node"]for r in rows})!=len(rows)):
                self.issues.append(dict(kind="duplicate-source",source=source(rows[0]),count=len(rows)))
            rows.sort(key=lambda x:x["node"])
        self.anchors = {}
        for key, rows in self.records.items():
            r = rows[0]
            parent = self.records.get(r.get("parentId"))
            if parent and len(parent)==1 and "firstFace" not in parent[0].get("range",{}):
                self.anchors[key] = ("parent", matrix(parent[0]["matrix"]))
            else:
                self.anchors[key] = ("external" if r.get("parent") else "host", self.host)
        self.cache = {}

    def surfaces(self, key):
        for r in self.records[key]:
            span = r.get("range", {})
            cache = r["mesh"],span.get("firstFace"),span.get("faces")
            if cache not in self.cache:
                parts = []
                for number,first,indices,v in triangles(self.doc,self.raw,r):
                    parts.append((number,first,connectivity(indices),indices,v))
                self.cache[cache] = parts
            for number,first,layout,indices,v in self.cache[cache]:
                pts = v[indices.ravel()].astype("d")
                if not np.isfinite(pts).all():
                    raise ValueError("Non-finite position "+key)
                yield r,number,first,layout,transform(pts,matrix(r["matrix"]))

    def inspect(self):
        return dict(host=self.entry["host"],model=self.entry["model"]["sha256"],
                    records=len(self.records),draws=len(self.entry["objects"]),
                    sourcePages=self.entry["pages"],owner=self.entry["owner"],
                    parentModes=dict(Counter(k for k,_ in self.anchors.values())),
                    roles=dict(Counter(v[0]["role"]for v in self.records.values())),
                    contacts=len(self.contacts),anchors=sum("anchor"in e for e in self.contacts.values()))


def witness(blocks, i, point):
    for row,primitive,first,_,xyz in blocks:
        if i<len(xyz):
            return dict(node=row["node"],instance=row.get("ordinal"),primitive=primitive,face=first+i//3,
                        corner=i%3,world=point.round(6).tolist())
        i -= len(xyz)
    raise IndexError(i)


def collision_pose(e):
    x,y,z = e.get("body",{}).get("rotation",[0,e.get("yaw",0),0])
    a,b,c = np.cos([x,y,z])
    u,v,w = np.sin([x,y,z])
    r = np.eye(4)
    r[:3,:3] = [[b*c,-b*w,v],[u*v*c+a*w,a*c-u*v*w,-u*b],[u*w-a*v*c,a*v*w+u*c,a*b]]
    r[:3,3] = e["p"]
    return r


def compare_contacts(a,b):
    issues=[]
    relocate = b.host @ np.linalg.inv(a.host)
    for key in sorted(set(a.contacts)|set(b.contacts)):
        old,new = a.contacts.get(key),b.contacts.get(key)
        if old is None or new is None:
            issues.append(dict(kind="removed-contact" if old else "added-contact",source=source(old or new)))
            continue
        ref = relocate @ collision_pose(old)
        now = collision_pose(new)
        offset = float(np.linalg.norm(now[:3,3]-ref[:3,3]))
        anchor = "anchor" in old or "anchor" in new
        old_target,new_target = (x.get("anchor",{}).get("target")for x in [old,new])
        target = 0.
        if old_target is not None and new_target is not None:
            target = float(np.linalg.norm(transform(np.array(old_target),relocate)-new_target))
        def structural(x):
            return [{k:v for k,v in x.get("body",{}).items()if k!="rotation"},
                    {k:v for k,v in x.get("anchor",{}).items()if k!="target"},x.get("seat")]
        if offset>EPS or target>EPS or (old_target is None)!=(new_target is None) or structural(old)!=structural(new) or (
                not anchor and np.abs(now[:3,:3]-ref[:3,:3]).max()>1.e-5):
            issues.append(dict(kind="anchor-change"if anchor else "contact-change",source=source(new),
                fromWorld=old["p"],toWorld=new["p"],metres=round(offset,6),targetMetres=round(target,6),
                shapeChanged=structural(old)!=structural(new)))
    return issues


def compare(a,b):
    if a.entry["id"]!=b.entry["id"]:
        raise ValueError("Different assets")
    issues = list(b.issues)
    if a.entry["host"]!=b.entry["host"]:
        issues.append(dict(kind="replaced-host",old=a.entry["host"],new=b.entry["host"]))
    no_changes = 0
    changed_host = not np.allclose(a.host,b.host,atol=1e-8,rtol=0)
    compared = 0
    occupancy = [defaultdict(set),defaultdict(set)]
    for key in sorted(set(a.records)|set(b.records)):
        pair = []
        for idx,scene in enumerate((a,b)):
            blocks = list(scene.surfaces(key)) if key in scene.records else []
            if blocks:
                points = np.concatenate([q[-1] for q in blocks])
                token = sha256(np.rint(points*10000).astype("<i4").tobytes()).digest()
                occupancy[idx][token].add(key)
                pair.append((blocks,points))
            else:
                pair.append(None)
        if not all(pair):
            issues.append(dict(kind="added-source" if pair[1]else "removed-source",
                               source=source((b if pair[1]else a).records[key][0])))
            continue
        (old,x),(new,y) = pair
        before,after = (v[0][0]for v in (old,new))
        src = source(after)
        def parent(r):return r.get("parent"),r.get("parentId")
        if parent(before)!=parent(after) or a.anchors[key][0]!=b.anchors[key][0]:
            issues.append(dict(kind="parent-link",source=src,old=parent(before),new=parent(after)))
        if (before.get("role"),before.get("collection"))!=(after.get("role"),after.get("collection")):
            issues.append(dict(kind="semantic-change",source=src,before=source(before)))
        if before.get("slots")!=after.get("slots"):
            issues.append(dict(kind="source-material-change",source=src))
        if [k[3] for k in old]!=[k[3] for k in new] or len(x)!=len(y):
            issues.append(dict(kind="changed-topology",source=src,fromFaces=len(x)//3,toFaces=len(y)//3))
            continue
        compared+=len(x)//3
        mode,ref = a.anchors[key]
        relocation = b.anchors[key][1] @ np.linalg.inv(ref)
        expected = transform(x,relocation)
        difference = np.linalg.norm(expected-y,axis=1)
        peak = float(difference.max())
        linear = relocation[:3,:3]
        proper = np.linalg.det(linear)>0 and np.allclose(linear.T @ linear,np.eye(3),rtol=0,atol=1.e-7)
        if peak<=EPS and proper:
            no_changes+=1
            continue
        residual = np.linalg.norm(rigid(x,y)-y,axis=1)
        worst = float(residual.max())
        if peak<=EPS and worst<=EPS:
            no_changes+=1
            continue
        i = int((residual if worst>EPS else difference).argmax())
        issues.append(dict(kind="non-rigid-shape" if worst>EPS else "shifted-placement",source=src,
            frame=mode,maxRelativeMetres=round(peak,6),maxShapeMetres=round(worst,6),
            before=witness(old,i,x[i]),after=witness(new,i,y[i])))
    def duplicated(occ):
        return {tuple(sorted(keys))for keys in occ.values()if len(keys)>1}
    existing,current = (duplicated(o)for o in occupancy)
    for keys in sorted(current-existing):
        issues.append(dict(kind="coincident-instance",sources=[source(b.records[k][0])for k in keys]))
    issues+=compare_contacts(a,b)
    return dict(asset=a.entry["id"],before=a.inspect(),after=b.inspect(),hostMoved=changed_host,
        comparedTriangles=compared,withinTolerance=no_changes,coincidentBaseline=len(existing),
        counts=dict(Counter(x["kind"]for x in issues)),issues=issues)


def upstream(r60, r79, review):
    """Use original vertex order, full 3x4 pose, and the recorded Z delta."""
    from hashlib import file_digest
    prior = json.loads((r60/"index.json").read_bytes())
    target = json.loads((r79/"taishan-eastlab.json").read_bytes())
    if prior["frame"]!="ENU" or target["datum"]!=6.13 or target["geometry"]!="raw":
        raise ValueError("Different source frame")
    raw = r79/"taishan-eastlab.bin"
    with raw.open("rb") as stream:
        if file_digest(stream,"sha256").hexdigest()!=target["binarySha256"]:
            raise ValueError("Damaged R79 triangle stream")
    vertices = np.memmap(r60/"vertices.f32","<f4",mode="r").reshape(-1,3)
    faces = np.memmap(r60/"faces.u32","<u4",mode="r").reshape(-1,4)
    points = np.memmap(raw,"<f4",mode="r",shape=(target["counts"]["triangles"],3,3))
    installed = {row["id"]for a in review["assets"]for row in a["objects"]}
    seen,excluded = set(),{k for k,_ in prior["other"]}
    classes = Counter()
    coverage = Counter()
    issues = []
    matched = []
    skipped = []
    def skip(obj, reason):
        coverage[reason]+=1
        skipped.append(dict(source=source(obj),installed=obj["id"]in installed,reason=reason))

    for o in target["objects"]:
        old = prior["objects"].get(o["name"])
        if not old or o["mesh"]!=old["mesh"] or o.get("collection")not in old["group"]:
            skip(o,"noExactAddress")
            continue
        if old["move"][0]!="Z" or o["name"]in excluded:
            skip(o,"unverifiedPose")
            continue
        spec = prior["meshes"][old["mesh"]]
        sv,nv = spec["vertices"]
        sf,nf = spec["faces"]
        if nf!=o["triangles"]:
            skip(o,"topologyMismatch")
            continue
        local = vertices[sv:sv+nv]
        index = faces[sf:sf+nf]
        if old["mesh"] not in seen:
            h=sha256(local.tobytes())
            h.update(index[:,:3].tobytes())
            h.update(index[:,3].tobytes())
            if h.hexdigest()!=spec["hash"]:
                raise ValueError("Stale R60 mesh "+old["mesh"])
            seen.add(old["mesh"])
        frame=np.array(old["transform"])
        world=transform(local,frame)
        world[:,2]+=old["move"][1]-target["datum"]
        expected=world[index[:,:3]][:,:,[0,2,1]]*[1,1,-1]
        actual=points[o["start"]:o["start"]+nf].astype("d")
        error=np.linalg.norm(expected-actual,axis=2)
        face,vertex=map(int,np.unravel_index(error.argmax(),error.shape))
        max_error=float(error[face,vertex])
        item=dict(source=source(o),installed=o["id"]in installed,maxMetres=round(max_error,7),
                  meshHash=spec["hash"],translationUp=old["move"][1],r60Face=sf+face,localFace=face,
                  r79Face=o["start"]+face,corner=vertex)
        if max_error<=.001:
            coverage["verified"]+=1
            coverage["triangles"]+=nf
            coverage["installedAddresses"]+=int(item["installed"])
            classes[o["role"]]+=1
            matched.append(item)
        else:
            item.update(expected=expected[face,vertex].round(6).tolist(),actual=actual[face,vertex].round(6).tolist())
            issues.append(item)
            coverage["divergent"]+=1
    return dict(terrain=prior["inputs"],sourceDigest=target["sha256"],packet=target["binarySha256"],
                baselineRows=len(prior["objects"]),misaligned=prior["other"],verifiedMeshes=len(seen),
                verifiedRoles=dict(classes),coverage=dict(coverage),issues=issues,skipped=skipped,verified=matched)


def run(before,after,keys,old=None,raw=None):
    a=snapshot(before,keys)
    b=snapshot(after,keys) if before.resolve()!=after.resolve()else a
    results=[]
    for x,y in zip(a["assets"],b["assets"],strict=True):
        source_scene=Scene(before,x)
        target_scene=Scene(after,y) if a is not b else source_scene
        results.append(compare(source_scene,target_scene))
    report=dict(schema=1,baseline=a["version"],candidate=b["version"],assets=results,
                frame="Three XYZ metres",threshold=EPS,compared=sum(r["comparedTriangles"]for r in results),
                changes=sum(len(r["issues"])for r in results))
    if old and raw:
        report["upstream"]=upstream(old,raw,b)
        report["changes"]+=sum(i["installed"]for i in report["upstream"]["issues"])
    return report


if __name__=="__main__":
    parser=ArgumentParser(description=__doc__)
    parser.add_argument("before",type=Path)
    parser.add_argument("after",type=Path)
    parser.add_argument("report",type=Path)
    parser.add_argument("--assets",nargs="+",choices=(*TARGETS,"ts13sign"),default=TARGETS)
    parser.add_argument("--r60",type=Path)
    parser.add_argument("--r79",type=Path)
    args=parser.parse_args()
    if bool(args.r60)!=bool(args.r79):
        parser.error("Use --r60 and --r79 together")
    report=run(args.before,args.after,args.assets,args.r60,args.r79)
    with args.report.open("x")as out:
        json.dump(report,out,ensure_ascii=False,allow_nan=False,indent=2)
    print(report["compared"],"corresponding triangle pairs,",report["changes"],"items to review")
    if report["changes"]:
        raise SystemExit(2)
