# SPDX-License-Identifier: MIT
"""HS17 registered floor levels and storey joints, in game metres.

The retained tower owns the east landing. On the west of each construction
joint a complete bay moves as one piece. The adjacent lifts meet in the
open gallery, outside the rooms. None of the original room labels change.
"""
import math
import numpy as np
import arc

B1 = .945
OLD = np.array([2.995,6.595,10.395,13.895,17.395,20.895,24.395])
NEW = np.r_[B1, B1+3.175+np.arange(6)*3.30]
DELTA = NEW-OLD
SOUTH = -.50847368421052 + 9*3.536 + 78/19
NORTH = -17.37752631578948 + 13*3.536 + 2*78/19
RUN = 2.91
JAMB = .68
PIVOT = 47*.935
C,S = math.cos(.003), math.sin(.003)
X0,Z0 = -1106+.935*(24*C-8*S),-377.1-.935*(24*S+8*C)


def local(p):
    a,b = p[...,0]-X0,Z0-p[...,2]
    return np.stack((a*C+b*S,b*C-a*S,p[...,1]),axis=-1)


def global_xyz(p):
    u,v,h = np.moveaxis(p,-1,0)
    return np.stack((X0+C*u-S*v,h,Z0-S*u-C*v),axis=-1)


def joint(v):
    return np.where(v>0,NORTH,SOUTH)


def stairs(u,v):
    return (((20.69<u)&(u<24.84)&(-18.68<v)&(v<-9.60)) |
            ((3.81<u)&(u<7.97)&(9.60<v)&(v<17.71)) |
            ((32.67<u)&(u<36.82)&(9.60<v)&(v<18.68)))


def elevation(u,v,h):
    """Retain human-scale openings; shorten the head above the frame.

    Both landings and the intermediate turn stay horizontal. The original
    two flights keep their plan and tread count with a new uniform rise.
    The buried lowest course keeps its original excavation depth.
    """
    low = np.r_[-4.07,1.75,np.column_stack((OLD[:-1]+2.29,OLD[1:]-.65)).ravel()]
    dy = np.r_[0.,DELTA[0],np.column_stack((DELTA[:-1],DELTA[1:])).ravel()]
    dz = np.interp(h,low,dy)
    flight = stairs(u,v)&(h>=OLD[0])&(h<=OLD[-1])
    return h+np.where(flight,np.interp(h,OLD,DELTA),dz)


def clip(poly,dist,west):
    """Half-plane clip, retaining all attributes in their original order."""
    result = []
    a = poly[-1]
    da = dist[-1]
    for b,db in zip(poly,dist):
        if da*db < 0:
            result.append(a+(b-a)*(da/(da-db)))
        if (db<=0 if west else db>=0):
            result.append(b)
        a,da = b,db
    for i in range(1,len(result)-1):
        yield np.array([result[0],result[i],result[i+1]])


def mapping(p):
    """Lift mounted world support triangles to their new storey.

    Returns world-metre triangles and their source row numbers. A triangle
    crossing a construction joint contributes to each side. The original
    horizontal footprint is retained, up to the native centimetre lattice.
    Feed mounted HS17 floor, wall, roof or cover triangles independently.
    """
    p = np.asarray(p,dtype=float)
    if p.ndim!=3 or p.shape[1:]!=(3,3):
        raise ValueError("Expected n world-space HS17 triangles")
    q = local(p)
    d = q[:,:,0]-joint(q[:,:,1])
    d[abs(d)<.007] = 0
    mixed = (d.min(1)<0)&(d.max(1)>0)
    ii = np.flatnonzero(~mixed)
    r = p[ii].copy()
    west = (d[ii].min(1)<0)
    u,v,h = np.moveaxis(q[ii[west]],-1,0)
    r[west,:,1] = elevation(u,v,h)
    # The return beside the first B1 tread is a non-bearing partition.
    # Its end stops before the final approach between two parked cycles.
    ends = ((u>3.81)&(u<3.99)&(abs(v-17.73)<.014)&
            ((abs(h-2.94)<.01)|(abs(h-6.44)<.01)))
    j = np.nonzero(west)[0]
    rows,cols = np.nonzero(ends)
    r[j[rows],cols,0] += JAMB*S
    r[j[rows],cols,2] += JAMB*C
    extra, ids = [], []
    for i in np.flatnonzero(mixed):
        for w in (True,False):
            for face in clip(p[i],d[i],w):
                if w:
                    face[:,1] = elevation(*local(face).T)
                extra.append(face)
                ids.append(i)
    if ids:
        r = np.concatenate((r,extra))
        ii = np.r_[ii,ids]
        order = ii.argsort(kind="stable")
        r,ii = r[order],ii[order]
    r,ii = arc.openings(q,r,ii,local,global_xyz,clip)
    # A nominal half-centimetre release level can have been stored on
    # either side of the tie. Bring its slab back to one target plane.
    for floor in NEW[1:]:
        mask = abs(r[:,:,1]-floor)<.00501
        r[:,:,1][mask] = floor
    cm = np.rint(r*100+1.e-8).astype(np.int64)
    area = np.cross(cm[:,1]-cm[:,0],cm[:,2]-cm[:,0])
    live = (area!=0).any(1)
    return cm[live]*.01,ii[live]


def contacts(native):
    """Refit the existing HS17 page records after terminal retirements."""
    head,payload = native.layers["hs17"]
    chunks = []
    at = 0
    for row in head["pages"]:
        x,z,key,n = row[:4]
        a = np.frombuffer(payload,'u1',n*18,at).reshape(18,n).T.copy()
        at += n*18
        src = a.view("<i2").reshape(n,3,3)*.01+[32*x,0,32*z]
        dst,ii = mapping(src)
        if len(np.unique(ii)) < len(src):
            raise ValueError("HS17 support collapsed at "+key)
        cm = np.rint(dst*100).astype("i4")
        lo = cm.min(axis=(0,1))//100
        hi = -((-cm).min(axis=(0,1))//100)
        row[3:] = [len(cm),int(lo[0]),int(lo[2]),int(hi[0]),int(hi[2])]
        cm -= [3200*x,0,3200*z]
        if abs(cm).max() >= 32767:
            raise ValueError("HS17 contact exceeds original page")
        chunks.append(cm.astype("<i2").view("u1").reshape(-1,18).T.tobytes())
    if at!=len(payload):
        raise ValueError("Unexpected data following HS17 contacts")
    native.layers["hs17"] = head,b"".join(chunks)


def mesh_local(pos):
    return np.stack((pos[:,0]+PIVOT,-pos[:,2],pos[:,1]+6.58),axis=1)


def backed_sill(dorm,node,q,faces):
    """Seat the curved 13-3F metalwork on the inside of its tiled coping.

    The front lip of this balcony is the top of the 2F floor band. Preserve
    the inside slab, doors and neighbouring panels. Return the lower trim
    behind the sill at the existing arc knots without sharing whole runs.
    """
    name = node["name"]
    u,v,h = q.T
    for start,n,ident in node["extras"]["sourceSpans"]:
        title = dorm.parts[ident]["name"]
        if title in ("HS_13栋_2F_01_结构","HS_13栋_2F_02_立面"):
            ids = np.unique(faces[start:start+n])
            knot = ((u[ids]>-6.77)&(u[ids]<-3.22)&(v[ids]>6.85)&(v[ids]<7.55)
                    &(h[ids]>13.26)&(h[ids]<13.89))
            ix = ids[knot]
            inset = .213*np.clip((7.55-v[ix])/.58,0.,1.)
            v[ix] += inset
        elif title=="HS_13栋_3F_02_立面" and name in ("hs17-part-11-fittings","hs17-part-12-paint"):
            group = faces[start:start+n]
            ids = np.unique(group)
            ix = ids[(u[ids]>-6.37)&(u[ids]<-3.365)&(v[ids]>7.15)&(v[ids]<7.485)
                     &(h[ids]>13.87)&(h[ids]<15.)]
            count = 512 if "fittings" in name else 40
            if len(ix)!=count or np.any(np.isin(group,ix).sum(1)%3):
                raise ValueError("Photographed north bay no longer has four intact posts")
            v[ix] += .207
        elif (title=="HS_12栋_B1_内院底廊_05_陈设" or title=="HS_12栋_B1_内院底廊_02_立面") and name in (
                "hs17-part-2-fittings","hs17-part-3-paint","hs17-part-7-brick"):
            # An existing closed double service door formerly straddled the
            # stair partition. Move both leaves, frame and brick reveal to a
            # single level on the same continuous solid basement wall.
            group = faces[start:start+n]
            ids = np.unique(group)
            ix = ids[(u[ids]>35.18)&(u[ids]<36.37)&(v[ids]<-9.29)&(v[ids]>-9.77)]
            if not len(ix):
                continue
            expected = {"hs17-part-2-fittings":600,"hs17-part-3-paint":120,"hs17-part-7-brick":40}
            if len(ix)!=expected[name] or ("brick" not in name and np.any(np.isin(group,ix).sum(1)%3)):
                raise ValueError("Unexpected service opening at the south lift")
            u[ix] -= 1.82


def shell(dorm,node,replaced):
    """Re-cut long slabs at the joint without warping the occupied bays.

    All render indices, source ranges, UV pitches and material references
    remain tied to a named architectural part. Only a face crossing the
    construction joint is re-triangulated.
    """
    draw = dorm.primitive(node["name"])
    fields = draw["attributes"]
    a = {key:dorm.array(i).copy() for key,i in fields.items()}
    old = a["POSITION"]
    q = mesh_local(old.astype(float))
    if node["name"] in ("hs17-part-7-brick","hs17-part-11-fittings","hs17-part-12-paint"):
        # Retain the whole 20 cm brick jamb, the white skirting and their
        # baked caps. Trim only the straight run. Both flights keep all treads.
        x,v,h = q.T
        brick = node["name"]=="hs17-part-7-brick"
        take = ((x>3.79)&(x<4.)&(v>17.64)&(v<17.89)&(h>2.97)&(h<6.581))
        dz = JAMB+(.14 if brick else 0)
        old[take,2] += dz
        q[take,1] -= dz
    faces = dorm.array(draw["indices"]).reshape(-1,3)
    backed_sill(dorm,node,q,faces)
    arc.mount(dorm,node,q,faces)
    old[:,0],old[:,2] = q[:,0]-PIVOT,-q[:,1]
    d = q[:,0]-joint(q[:,1])
    d[abs(d)<.00001] = 0.
    left = d < 0
    if not left.any():
        return
    lo,hi = d[faces].min(1),d[faces].max(1)
    mixed = np.flatnonzero((lo<0)&(hi>0))
    west = (lo<0)&(hi<=0)
    end = (d==0)
    copies = np.flatnonzero(end)
    u,v,h = q[left].T
    old[left,1] = elevation(u,v,h)-6.58
    new = faces.copy()
    if len(copies):
        remap = np.arange(len(q))
        remap[copies] = np.arange(len(copies))+len(q)
        new[west] = remap[faces[west]]
        for key,arr in a.items():
            tail = arr[copies].copy()
            if key=="POSITION":
                tail[:,1] = elevation(*q[copies].T)-6.58
            a[key] = np.concatenate((arr,tail))
    counts = np.ones(len(faces),int)
    if len(mixed):
        chunks = []
        corner = []
        for i in mixed:
            count = 0
            for w in (True,False):
                for part in clip(q[faces[i]],d[faces[i]],w):
                    if w:
                        part[:,2] = elevation(*part.T)
                    chunks.append(part)
                    count += 1
            counts[i] = count
            corner.extend([faces[i,0]]*(count*3))
        q2 = np.asarray(chunks).reshape(-1,3)
        pp = np.stack([q2[:,0]-PIVOT,q2[:,2]-6.58,-q2[:,1]],axis=1)
        n = len(a["POSITION"])
        for key,arr in a.items():
            tail = pp.astype("<f4") if key=="POSITION" else arr[corner]
            a[key] = np.concatenate((arr,tail))
        new = np.repeat(new,counts,axis=0)
        new[np.repeat(counts>1,counts)] = np.arange(n,n+len(pp)).reshape(-1,3)
    if int(new.max()) >= len(a["POSITION"]):
        raise ValueError("Invalid split HS17 face index")
    if new.dtype.itemsize==2 and len(a["POSITION"])>=65536:
        raise ValueError("HS17 split exceeds narrow element buffer")
    # Normals in HS17 are flat and shared between coplanar facets. Keep
    # untouched surfaces and correct the pitched stair stringers only.
    p = a["POSITION"][new]
    normals = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    mag = np.linalg.norm(normals,axis=1)
    normals /= np.maximum(mag[:,None],1e-13)
    oldnormal = a["NORMAL"][new[:,0]].astype(float)/127.
    changed = (mag>1.e-9)&(abs(oldnormal-normals).max(1)>.009)
    a["NORMAL"][new[changed]] = np.rint(normals[changed,None,:]*127).astype("i1")
    if "TEXCOORD_0" in a:
        vtx = a["POSITION"].astype(float)
        side = abs(a["NORMAL"].astype(int)).argmax(1)
        uv = np.c_[np.where(side==0,vtx[:,2],vtx[:,0]),np.where(side==1,vtx[:,2],vtx[:,1])]
        a["TEXCOORD_0"][:] = uv/dorm.module(fields)
    for key,arr in a.items():
        replaced[fields[key]] = arr
    replaced[draw["indices"]] = new.reshape(-1,1)
    starts = np.r_[0,np.cumsum(counts)]
    for span in node["extras"]["sourceSpans"]:
        i,n,ident = span
        first = int(starts[i])
        count = int(starts[i+n]-first)
        part = dorm.parts[ident]
        entry, = [v for v in part["draw"] if v["node"]==node["name"] and v["firstFace"]==i]
        if entry["faces"]!=n:
            raise ValueError("HS17 source address changed")
        entry.update(firstFace=first,faces=count)
        part["triangles"] += count-n
        span[:] = [first,count,ident]
        if np.any(lo[i:i+n]<0):
            dorm.changed.add(ident)


def instances(dorm,node):
    """Translate the room kits and their selection ranges together.

    Preserve each occupied volume, including the original loft, overhead,
    return wall and 2.95 m ceiling. Only the tall service risers sitting
    outside the rooms and intermediate stair panels change in height.
    """
    ids = node["extras"]["sourceIds"]
    attrs = node["extensions"]["EXT_mesh_gpu_instancing"]["attributes"]
    tr = dorm.array(attrs["TRANSLATION"])
    scale = dorm.array(attrs["SCALE"])
    rooms = node["extras"]["siteBands"].get("rooms")
    pos = mesh_local(tr.astype(float))
    last = pos[:,2].copy()
    u,v,h = pos.T
    west = u<joint(v)
    # Four horizontal runs of north eaves are instanced strips. End each
    # strip at the stair partition and close the other side in the return.
    if node["name"] in ("hs17-rail-0","hs17-rail-1","hs17-rail-21","hs17-rail-22"):
        points = dorm.array(dorm.primitive(node["name"])["attributes"]["POSITION"])
        if not np.allclose(points[:,0].max(),68.3225,atol=.001):
            raise ValueError("Unexpected north eave width")
        if np.ptp(u)>1e-6 or not np.allclose(scale[:,0],1):
            raise ValueError("Shared northern eaves must retain a common start")
        # Change the local run itself, not the instance scale: the original
        # 50 mm tiles keep their metric pitch when viewed in world space.
        points[:,0] *= (NORTH-u[0])/points[:,0].max()
        fields = dorm.primitive(node["name"])["attributes"]
        dorm.texture(fields,np.arange(len(points)))
    # Metal edge above the tiled sill sits inside the wall, away from the
    # front edge. A camera looking over the sill never intersects that rail.
    rail = node["name"]
    if rail in ("hs17-rail-9","hs17-rail-12"):
        band = (abs(u+6.311)<.001)&(abs(v-7.445)<.02)&(14.<h)&(h<15.)
        if int(band.sum()) != (1 if rail=="hs17-rail-9" else 4):
            raise ValueError("Unexpected photographed balcony railing")
        tr[band,2] -= .207
    if rail=="hs17-77-std-paint":
        tr[[961,962,963,964],2] -= .207
        arc.fasteners(u,v,h,tr)
    for i in np.flatnonzero(west):
        row = dorm.parts[ids[i]]
        name = row["name"]
        if "room" in row:
            floor = int(row["room"].split("/")[1][0])
            dy = DELTA[floor]
            if "悬空瓷砖洗台" in name:
                scale[i,1] *= (NEW[floor+1]-NEW[floor]-.204)/(OLD[floor+1]-OLD[floor]-.204)
            if rooms is not None:
                box = rooms[i]
                box[1] = round(float(box[1]+dy),5)
                box[4] = round(float(box[4]+DELTA[floor+1]),5)
        elif name.startswith("HS_StairRest_"):
            level = int(name.split("_")[-1])
            factor = (NEW[level+1]-NEW[level])/(OLD[level+1]-OLD[level])
            dy = DELTA[level]+(last[i]-OLD[level])*(factor-1)
            scale[i,1] *= factor
        else:
            dy = float(elevation(u[i],v[i],h[i]))-h[i]
        tr[i,1] += dy
        dorm.changed.add(ids[i])
    dorm.bounds(attrs["TRANSLATION"])
    dorm.bounds(attrs["SCALE"])


def rebuild(dorm):
    """Repack the existing GLB views once. No detached duplicate meshes."""
    changed = {}
    for node in dorm.doc["nodes"]:
        if "sourceSpans" in node["extras"]:
            shell(dorm,node,changed)
        else:
            instances(dorm,node)
    repl = {}
    for i,arr in changed.items():
        field = dorm.doc["accessors"][i]
        if field.get("byteOffset",0) or field["bufferView"] in repl:
            raise ValueError("Shared HS17 architectural buffer")
        repl[field["bufferView"]] = arr
        field["count"] = len(arr)
        if "min" in field:
            field.update(min=arr.min(0).tolist(),max=arr.max(0).tolist())
    new = bytearray()
    for j,view in enumerate(dorm.doc["bufferViews"]):
        off = view["byteOffset"]
        view["byteOffset"] = len(new)
        if j in repl:
            data = repl.pop(j)
            view["byteLength"] = data.nbytes
            new.extend(data.tobytes())
        else:
            new.extend(memoryview(dorm.buf)[off:off+view["byteLength"]])
        new.extend(b"\0"*(-len(new)%4))
    if repl:
        raise ValueError("Unbound HS17 buffer")
    dorm.doc["buffers"][0]["byteLength"] = len(new)
    dorm.buf = new
    return sum(r["triangles"] for r in dorm.parts.values())
