# SPDX-License-Identifier: MIT
"""Export R74.4's 12.5 cm terrain samples and conforming display mesh.

Run in source/web with Python, NumPy, Shapely 2.2 and Node 18+.
    python3 pack_relief.py /path/to/Wushan/terrain74/model

Only needed when updating the model. The shipped web build uses relief.bin.
Heights are absolute orthometric model coordinates, not additions to WS74.
"""
import argparse
import csv
import gzip
import json
from pathlib import Path
import struct
import subprocess
import tempfile

import numpy as np
import shapely as sh


def quads(z, address, count):
    """Coarsen nearly planar regions. Retain all existing edge breakpoints."""
    masks = np.zeros((len(z), 16, 16), bool)
    marked = np.zeros(count, bool)
    batches = []
    for m in (16, 8, 4, 2, 1):
        y = np.arange(0, 16, m)
        whole = ~masks[:, ::m, ::m]
        # The original diagonal joins the south-west and north-east corners.
        if m > 1:
            u = np.arange(m+1) / m
            a = u[None, None, None, None, :]
            b = u[None, None, None, :, None]
            grid = z[:, y[:, None, None, None]+np.arange(m+1)[None, None, :, None],
                      y[None, :, None, None]+np.arange(m+1)[None, None, None, :]]
            nw = grid[..., :1, :1]
            ne = grid[..., :1, -1:]
            sw = grid[..., -1:, :1]
            se = grid[..., -1:, -1:]
            interp = np.where(a+b <= 1, nw+a*(ne-nw)+b*(sw-nw),
                              se+(1-a)*(sw-se)+(1-b)*(ne-se))
            whole &= np.max(abs(grid-interp), axis=(-2,-1)) <= 7.0
        i, r, c = np.nonzero(whole)
        masks |= whole.repeat(m, 1).repeat(m, 2)
        v = (r*17+c)*m
        for offset in (0, m, 17*m, 18*m):
            marked[address[i, v+offset]] = True
        batches.append((m,i,v))

    assert masks.all()
    blocks = []
    for m, i, v in batches:
        # All neighbors use the same set of retained points along a shared edge.
        ring = np.concatenate([np.arange(m)*17, m*17+np.arange(m),
                               18*m-np.arange(m)*17, m-np.arange(m)])
        p = v[:,None]+ring
        valid = marked[address[i[:,None], p]]
        fan = valid.sum(axis=1) != 4
        k, a = i[~fan], v[~fan]
        blocks += [np.stack([k,a,a+m*17,a+m],1), np.stack([k,a+m,a+m*17,a+m*18],1)]
        if fan.any():
            j, local = np.nonzero(valid[fan])
            nxt = np.roll(local, -1)
            nxt[j != np.roll(j, -1)] = 0
            p = p[fan]
            blocks.append(np.stack([i[fan][j],p[j,local],p[j,nxt],v[fan][j]+9*m],1))
    b = np.vstack(blocks)
    b = b[np.lexsort((b[:,1], b[:,0]))]
    ids = b[:,0]
    faces = b[:,1:]
    x = faces % 17
    y = faces // 17
    area = (y[:,1]-y[:,0])*(x[:,2]-x[:,0])-(x[:,1]-x[:,0])*(y[:,2]-y[:,0])
    assert (area > 0).all() and (np.bincount(ids, weights=area) == 512).all()
    return np.bincount(ids).astype('<u2'), faces.astype('<i2')


def old_surface():
    """Use the same decoder and bridge/ground splitting as the deployed page."""
    script = r"""
const fs=require('fs'), z=require('zlib');
const bytes=f=>{const b=z.gunzipSync(fs.readFileSync(f));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const decode=require('./src/decoder.js').expandCells;
const grade=new Function(fs.readFileSync('src/grade.js','utf8')+'\nreturn readGrade')()(bytes('grade.gz'));
const raw=Buffer.from(decode(bytes('assets/area.bin.gz'))), start=4+raw.readUInt32LE(0);
const groups=JSON.parse(raw.subarray(4,start)), mesh=grade.split(groups,raw.subarray(start));
grade.elevate('ground',groups,mesh);
fs.writeFileSync(process.argv[1],mesh);
console.log(JSON.stringify(groups));
"""
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp)/'mesh'
        g = np.array(json.loads(subprocess.check_output(['node', '-e', script, path])))
        raw = np.fromfile(path,dtype='3<i2,3u1,u1,4i1').reshape(-1,3)
    kinds = raw[:,0]['f2']
    keep = np.flatnonzero(np.isin(kinds,[4,7,8,9]))
    groups = np.searchsorted(np.cumsum(g[:,0].astype(int)//3), keep, side='right')
    xyz = raw[keep]['f0']*g[groups,None,5:8]+g[groups,None,2:5]
    # Leave the distant background plane untouched.
    ok = np.max(np.ptp(xyz[:,:,:2], axis=1),axis=1)<150
    palette = raw[:,0]['f1']
    rgb = palette[:,0].astype('i')*65536 + palette[:,1].astype('i')*256 + palette[:,2]
    is_walk = (kinds==0) & np.isin(rgb, [0xaeaa99,0xb5ad99,0xaa947a])
    hard = np.flatnonzero((kinds==5)|is_walk)
    gr = np.searchsorted(np.cumsum(g[:,0].astype(int)//3), hard, side='right')
    roads = raw[hard]['f0']*g[gr,None,5:8]+g[gr,None,2:5]
    return len(raw), keep[ok], xyz[ok], np.column_stack([palette[keep],kinds[keep]])[ok],roads


def protect(roads, points, address):
    """Keep terrain below the web's asphalt and paving. Both meshes use
    absolute coordinates. Store this clearance separately from source heights.
    """
    unique, undo = np.unique(address, return_inverse=True)
    xyz = points[unique].astype('d')
    triangle = sh.polygons(roads[:,:,:2])
    normal = np.cross(roads[:,1]-roads[:,0],roads[:,2]-roads[:,0])
    slope = np.linalg.norm(normal[:,:2],axis=1) < .7*abs(normal[:,2])
    tri = roads[slope]
    n = normal[slope]
    # dwithin includes the vertices of the smallest straddling triangles.
    tree = sh.STRtree(triangle[slope])
    i,j = tree.query(sh.points(xyz[:,:2]),predicate='dwithin',distance=.18)
    dz = (n[j]*(xyz[i]-tri[j,0])).sum(1)/n[j,2]
    mask = (dz>-.85)&(dz<1.25)
    depth = np.full(len(xyz), -1., 'd')
    np.maximum.at(depth,i[mask],dz[mask]+.021)
    mm = np.rint(np.maximum(depth,0)*1000).astype('<i2')
    # Zero means bare soil. Nonzero values flag road contact and encode
    # the downward correction in mm + 1, even where the soil was lower.
    pad = np.where(depth>-.90,mm+1,0)
    return pad[undo].reshape(len(address),17,17), tri[np.unique(j[mask])]


def bury(faces, counts, points, address, sculpt, roads):
    """Do not upload soil triangles fully hidden underneath an opaque
    paved triangle. The entire height lattice remains available for sampling.
    """
    ids = np.repeat(np.arange(len(counts)),counts)
    p=points[address[ids[:,None],faces]].astype('d')
    p[:,:,2]=sculpt.reshape(-1,289)[ids[:,None],faces]*.001
    tree=sh.STRtree(sh.polygons(roads[:,:,:2]))
    i,j=tree.query(sh.points(p[:,:,:2].mean(1)),predicate='intersects')
    rd=roads[j]
    edge=np.roll(rd,-1,axis=1)-rd
    delta=p[i,:,None,:]-rd[:,None,:,:]
    check=delta[:,:,:,1]*edge[:,None,:,0]-delta[:,:,:,0]*edge[:,None,:,1]
    inside=(check.min((1,2))>1e-8)|(check.max((1,2))<-1e-8)
    normal=np.cross(rd[:,1]-rd[:,0],rd[:,2]-rd[:,0])
    dz=(normal[:,None,:]*(p[i]-rd[:,0,None])).sum(2)/normal[:,2,None]
    taken=np.zeros(len(faces),bool)
    taken[i[inside & (dz.max(1)<-.01)]] = True
    counts = np.bincount(ids[~taken],minlength=len(counts)).astype('<u2')
    return counts,faces[~taken]


def join(xy, z, source, folder):
    """Cut matching turf out of the original mesh. Stitch the remaining
    per-triangle pieces onto the new heights without changing roads or water.
    """
    total, indices, pos, colors, roads = source
    boxes = sh.box(xy[:,0], xy[:,1]-2, xy[:,0]+2, xy[:,1])
    islands = sh.get_parts(sh.coverage_union_all(boxes))
    geo = sh.polygons(pos[:,:,:2])
    f,t = sh.STRtree(geo).query(islands, predicate='intersects')
    owners, ix, n = np.unique(t, return_index=True, return_counts=True)
    masks = islands[f[ix]]
    for i in np.flatnonzero(n>1):
        masks[i] = sh.union_all(islands[f[t==owners[i]]])
    # Clip pieces of the legacy decimated terrain which rise through the
    # outside of the new staircases beyond the detailed cut/fill boundary.
    treads = []
    for name in ('stairs','returnT','steps'):
        arr = np.load(folder/(name+'.npz'))
        p = arr['p'].reshape(-1,8,3)[:,4:]
        if name!='steps':p=p[arr['m'][::12]==0]
        treads.extend(p)
    treads = np.array(treads)
    poly = sh.buffer(sh.polygons(treads[:,:,:2]),.003,join_style="mitre")
    i,j = sh.STRtree(geo).query(poly,predicate='intersects')
    top = pos[j]
    norm = np.cross(top[:,1]-top[:,0],top[:,2]-top[:,0])
    norm[abs(norm[:,2])<1e-8]=[0,0,1]
    h = ((top[:,0,None,:]-treads[i])*norm[:,None,:]).sum(2)/norm[:,None,2]
    dangerous = h.max(1)>-.015
    extra = np.unique(j[dangerous])
    if len(extra):
        more = np.setdiff1d(extra,owners)
        masks = np.r_[masks,np.array([sh.Polygon() for _ in more],object)]
        owners = np.r_[owners,more]
        for key in extra:
            q = np.flatnonzero(owners==key)[0]
            under = sh.union_all(poly[i[dangerous&(j==key)]])
            masks[q] = sh.union(masks[q],under)
    cut = sh.difference(geo[owners], masks)
    mesh, owner = sh.get_parts(sh.constrained_delaunay_triangles(cut), return_index=True)
    pt = sh.get_coordinates(mesh).reshape(-1,4,2)[:,:3]
    src = owners[owner]
    a, b, c = pos[src].transpose(1,0,2)
    norm = np.cross(b-a,c-a)
    ok = abs(norm[:,2]) > 1e-8
    a,norm,pt,src = a[ok],norm[ok],pt[ok],src[ok]
    h = a[:,2,None] - ((pt-a[:,None,:2])*norm[:,None,:2]).sum(2)/norm[:,2,None]
    # At the rim of the refined region each outer two-metre edge is straight.
    edges = {}
    for i,(x,y) in enumerate(xy):
        for dx,dy in [(0,0),(0,1),(1,0),(1,1)]:
            edges[x+dx*2,y-dy*2] = z[i,dy*16,dx*16]*.001
    flat = pt.reshape(-1,2)
    for i,(x,y) in enumerate(flat):
        a = int(np.floor((x+1)/2))*2-1
        b = int(np.floor((y+1)/2))*2-1
        if abs(x-a)<1e-7 and (a,b) in edges:
            if abs(y-b)<1e-7:
                h.flat[i] = edges[a,b]
            elif (a,b+2) in edges:
                h.flat[i] = edges[a,b]+(edges[a,b+2]-edges[a,b])*(y-b)*.5
        if abs(y-b)<1e-7 and (a,b) in edges and (a+2,b) in edges:
            h.flat[i] = edges[a,b]+(edges[a+2,b]-edges[a,b])*(x-a)*.5
    p = np.dstack((pt,h))
    p[:,:,:2] = np.rint(p[:,:,:2]*200)/200
    p[:,:,2] = np.rint(p[:,:,2]*1000)/1000
    nx = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])[:,2]
    p[nx<0] = p[nx<0,::-1,:]
    return total, np.sort(indices[owners]), p[nx!=0], colors[src[nx!=0]]


def bucket(xy):
    v = np.floor(xy/200).astype(int)
    return (v[:,0]+16)*32 + v[:,1]+16


def toes(folder):
    # The last tread is the lowest stone. Orient its outer lip away from the
    # entrance, including flights that turn along a wall instead of going out.
    with (folder/'doorfinal.csv').open(encoding='utf-8-sig') as f:
        rows = list(csv.reader(f))[1:]
    result = []
    for key, label in [('stairs','顺坡接台阶'),('returnT','沿墙转向')]:
        data = np.load(folder/(key+'.npz'))
        steps = data['p'].reshape(-1,8,3)[data['m'][::12]==0,4:]
        entries = [r for r in rows if r[-1]==label]
        ids = np.cumsum([int(r[5]) for r in entries])-1
        assert ids[-1] == len(steps)-1
        p = steps[ids].astype('d')
        centers = np.array([r[2:4] for r in entries],float)
        ends = .5*(p[:,[0,2],:2]+p[:,[1,3],:2])
        axis = ends[:,1]-ends[:,0]
        center = p[:,:,:2].mean(1)
        axis *= np.sign(((center-centers)*axis).sum(1))[:,None]
        tip = center+.5*axis
        width = np.linalg.norm(p[:,1,:2]-p[:,0,:2],axis=1)
        axis /= np.linalg.norm(axis,axis=1)[:,None]
        result.append(np.column_stack([tip,axis,width*.5,p[:,0,2]]))
    return np.vstack(result).astype('<f4')


def export(folder, out):
    surface = np.load(folder/'relief744.npz')
    cells = surface['cells']
    x = (cells%1779)*2-1779
    y = 1269-(cells//1779)*2
    order = np.argsort(bucket(np.column_stack([x,y])),kind='stable')
    cells = cells[order]
    xy = np.column_stack([x[order],y[order]]).astype('d')
    address = surface['address'][order]
    points = surface['p']
    np.testing.assert_array_equal(points[address[:,0],:2],xy)
    height = points[address,2].reshape(-1,17,17).astype('d')*1000
    assert abs(height).max()<32767
    z = np.rint(height).astype('<i2')
    source = old_surface()
    mask, paving = protect(source[-1],points,address)
    sculpt = z - np.maximum(mask-1,0)
    counts, faces = quads(sculpt.astype('i'), address, len(points))
    counts,faces = bury(faces,counts,points,address,sculpt,paving)
    total, removed, extra, rgba = join(xy,sculpt,source,folder)
    key = bucket(xy)
    edge = bucket(extra[:,:,:2].mean(1))
    tables, xyz, material = [], [], []
    for bid in sorted(np.unique(np.r_[key,edge])):
        sel = key==bid
        rim = edge==bid
        origin = np.array([(bid//32-16)*200+100,(bid%32-16)*200+100,0])
        coords = np.rint((extra[rim]-origin)*[200,200,1000])
        assert abs(coords).max(initial=0)<32767
        xyz.append(coords.astype('<i2'))
        material.append(rgba[rim])
        tables.append([*origin[:2],sel.sum(),rim.sum()])
    delta = np.diff(z,axis=2,prepend=np.zeros_like(z[:,:,:1]))
    delta = np.diff(delta,axis=1,prepend=np.zeros_like(delta[:,:1,:]))
    def lanes(seq):
        return np.ascontiguousarray(seq).view('u1').reshape(len(seq),-1).T.tobytes()
    b = struct.pack('<4s6I',b'RL44',total,len(removed),len(tables),len(z),len(faces),len(extra))
    b += np.asarray(tables,dtype='<i2').tobytes()
    b += np.diff(removed,prepend=0).astype('<u4').tobytes()
    b += cells.astype('<u4').tobytes() + counts.tobytes() + lanes(delta.reshape(-1))
    b += lanes(np.diff(faces,axis=1,prepend=np.zeros_like(faces[:,:1])))
    b += lanes(np.vstack(xyz)) + lanes(np.vstack(material))
    b += lanes(mask.reshape(-1))
    b += toes(folder).tobytes()
    out.write_bytes(b)
    print(json.dumps(dict(cells=len(cells), groups=len(tables), triangles=len(faces), old=len(removed),
                          rim=len(extra), raw=len(b), gzip=len(gzip.compress(b,6)),
                          height_error_mm=float(abs(height-z).max()))))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model',type=Path)
    parser.add_argument('--out',type=Path,default=Path('relief.bin'))
    args = parser.parse_args()
    export(args.model,args.out)
