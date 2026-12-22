# SPDX-License-Identifier: MIT
"""Rebuild the shared grade after a later parcel added its approach paths.

Work from the final ground capture, not the initial path export. Use only the
identified road strip and its own courses. The source model retains its draw
ranges, index buffer and entity identity. Never bend buildings or street lamps.
"""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
import shapely as sh
from shapely.geometry import LineString

from fixed import Model, read
from join_parcels import packed
from parcel_grades import digest, encode
from path_roots import live_grade
from pool_rims import LAYER, ROADS, install
from roster import check, unpack
from section import Field
from strip_fit import meet
from verge_pairs import join


# road_mesh.pavement / Surface.band. Signed reveals relative to the final
# grade: walk, joints, edge, inlay and the corresponding buried skirt.
COURSES = {(114,98,79):.087, (72,64,54):.102, (106,98,82):.106,
           (123,64,39):.099, (48,45,39):.106-.87}
ROUTES = Path('../game/roads/huashan.json')
APPROACHES = Path('../game/roads/huashan-entries.json')
INDEX = Path('content/authoring/huashan/index.json')


def coordinates(points):
    return LineString([(x,-north) for x,north in points])


def route(name):
    _,_,width,path = read(ROUTES)['pathsEN'][name]
    axis = coordinates(path)
    entrances = {k:coordinates(p) for k,p in read(APPROACHES)['walksEN'].items()
                 if k.startswith(name+'.') and axis.distance(coordinates(p))<width/2}
    check(entrances, 'Check the new branch origins on '+name)
    return axis, width, entrances


def direction(part, xyz, changed):
    # Update surface normals on faces touching the new stations. Do not
    # average vertical skirt normals into the top, or touch dormant faces.
    m = part.resource
    a = m.g['accessors'][part.prim['attributes']['NORMAL']]
    v = m.g['bufferViews'][a['bufferView']]
    check(a['componentType']==5120 and a['normalized'] and a['count']==len(xyz)
          and v['byteStride']==4, 'Use the signed road normal format')
    normals = np.ndarray((len(xyz),3),dtype='i1',buffer=m.buffer,
                         offset=v['byteOffset']+a.get('byteOffset',0),strides=(4,1))
    faces = part.index
    u,w,r = xyz[faces].astype(float).transpose(1,0,2)
    n = np.cross(w-u,r-u)
    local = (n[:,1]>1.e-7)
    sums = np.zeros_like(xyz,dtype=float)
    for col in range(3):np.add.at(sums,faces[local,col],n[local])
    picked = np.unique(faces[local&changed[faces].any(1)])
    check((sums[picked,1]>0).all(),'An inverted course has no valid normal')
    normals[picked] = np.rint(127*sums[picked]/np.linalg.norm(sums[picked],axis=1)[:,None]).astype('i1')


def skirts(p,ink,mask,kerb):
    # Every authored wall connects a lip and a buried edge on the same XZ.
    # Lower the bottom with its own top, preserving the original wall depth.
    tops = {(x,z):y for x,y,z in p[mask&(ink==kerb)]}
    for i in np.flatnonzero(mask&(ink==48)):
        x,_,z = p[i]
        p[i,1] = tops[x,z]-.87


def seat_entries(part,entrance,xyz,edited,axis,width,entries,use):
    p = xyz.astype(float)
    original = entrance.attrib('POSITION')
    q = original.astype(float)
    inks = np.rint(entrance.attrib('COLOR_0')[:,0]*255).astype(int)
    colors = np.rint(part.attrib('COLOR_0')[:,0]*255).astype(int)
    xy = sh.points(q[:,[0,2]])
    close = np.min([sh.distance(xy,r) for r in entries.values()],axis=0)<1.2
    near = close & (sh.distance(xy,axis)<width/2+1.1)
    check(set(inks[near])=={48,97,105,108,161},'New porch profile')
    porch = entrance.index
    porch = porch[(inks[porch]!=48).all(1)&near[porch].any(1)]
    front = porch[inks[porch[:,0]]!=108]
    seams = porch[inks[porch[:,0]]==108]
    faces = part.index
    ground = faces[(colors[faces]==114).all(1)]
    marks = [(faces[(colors[faces]==kind).all(1)&edited[faces].any(1)],reveal-.087)
             for (kind,_,_),reveal in COURSES.items() if kind in (72,106,123)]
    report = meet(p,ground,marks,q,front,seams)
    skirts(p,colors,use,106)
    skirts(q,inks,near,105)
    check(np.max(abs(q[:,1]-original[:,1]))<.13,'Inspect the approach surface')
    xyz[:,1] = p[:,1]
    changed = (q[:,1].astype('f')!=original[:,1])
    lo,hi = original.min(0),original.max(0)
    original[changed,1] = q[changed,1]
    check(np.array_equal(lo,original.min(0)) and np.array_equal(hi,original.max(0)),'New approach bounds')
    direction(entrance,original,changed)
    return dict(report,approachVertices=int(changed.sum()))


def fit_walk(part, entrance, grid, name):
    axis,width,entries = route(name)
    check(not part.repeated and not any(n in part.node for n in ('scale','rotation','translation','matrix')),
          'Apply the walk in the authored frame')
    xyz = part.attrib('POSITION')
    lo,hi = xyz.min(0),xyz.max(0)
    p = xyz.astype(float)
    points = sh.points(p[:,[0,2]])
    side = sh.distance(points,axis)
    near = np.min([sh.distance(points,r) for r in entries.values()],axis=0)
    # An entrance can influence the neighbouring 2 m survey cell as well
    # as its own fine samples. The axis and the contributor's width decide
    # ownership, never an enclosing square around the building.
    use = (side<=width/2+.002)&(near<=2.9+np.sqrt(8))
    ink = np.rint(part.attrib('COLOR_0')[:,:3]*255).astype(int)
    check(set(map(tuple,ink[use]))==set(COURSES),'Changed road material bindings')
    reveal = np.zeros(len(p))
    reveal[use] = [COURSES[tuple(c)] for c in ink[use]]
    y = p[:,1].copy()
    y[use] = grid.grade(p[use])+reveal[use]
    active = np.abs(y-p[:,1])>.00012
    check(active.any() and np.max(abs(y-p[:,1]))<.9, 'Re-survey the new grade or use the original export')
    # Sample the inlays on the actual tessellated walk, not on their own
    # diagonals across a slope. Skirt bottoms share the identical top edge.
    faces = part.index
    base = faces[(ink[faces,0]==114).all(1)]
    points3 = p.copy()
    points3[:,1] = y
    road = Field(points3[base])
    edited = active.copy()
    for i in np.flatnonzero(use & (ink[:,0]!=114)):
        x,_,z = p[i]
        refs,h = road.ray(x,z)
        if not len(refs) or not (active[i] or active[base[refs]].any()):continue
        check(np.ptp(h)<.002,'Overlapping main walk')
        y[i] = h[0]+reveal[i]-.087
        edited[i] = True
    xyz[edited,1] = y[edited]
    detail = seat_entries(part,entrance,xyz,edited,axis,width,entries,use)
    edited |= xyz[:,1]!=p[:,1]
    check(np.array_equal(lo,xyz.min(0)) and np.array_equal(hi,xyz.max(0)),'Recalculate the asset bounds')
    direction(part,xyz,edited)
    return dict(detail,route=name,approaches=list(entries),stations=int(active.sum()),vertices=int(edited.sum()),
                maxDisplacement=float(np.abs(xyz[:,1]-p[:,1]).max()))


def opened(file,suffix):
    model = Model(file)
    check(file['origins']==[[0,0,0]], 'New path placement')
    buf = bytearray(gzip.decompress((Path('public')/file['path']).read_bytes()))
    model.buffer = memoryview(buf)[-len(model.buffer):]
    part, = [part for part in model.parts() if part.node['name']==file['asset']+suffix]
    return buf,part


def stage(folder,out,main,branch,name):
    fixed, grid, layers = live_grade(folder)
    layer = Path('public')/LAYER
    check(digest(layer.read_bytes())==layers[LAYER],'Changed parcel')
    head,tail = unpack(layer)
    index = read(INDEX)
    records = {r['asset']:r for r in fixed['files']}
    a,bank = opened(records[main],'-road_mesh-0')
    b,doors = opened(records[branch],'-entries-mesh')
    report = fit_walk(bank,doors,grid,name)
    outputs = {}
    for asset, raw in ((main,a),(branch,b)):
        row = records[asset]
        card, = [r for r in index['sites'] if r['asset']==asset]
        placement, = [r for r in head['placements'] if r['asset']==asset]
        check(placement['site']==card['id'] and asset not in read('src/adapters/commonsDecks.json'),
              'Rebind separately signed deck finishes')
        directory = INDEX.parent/(card['id']+'.json.gz')
        old = directory.read_bytes()
        check(len(old)==card['bytes'] and digest(old)==card['digest'],'Stale asset archive')
        desc = json.loads(gzip.decompress(old))
        check(card['glbSHA256']==desc['glbSHA256']==head['models'][asset]==placement['sha256']==row['sha256'],
              'Stale road links')
        mesh = gzip.compress(bytes(raw),compresslevel=9,mtime=0)
        outputs[Path('public')/row['path']] = mesh
        desc['glbSHA256'] = head['models'][asset] = placement['sha256'] = digest(mesh)
        buf = gzip.compress(encode(desc),compresslevel=8,mtime=0)
        outputs[directory] = buf
        card.update(glbSHA256=digest(mesh),digest=digest(buf),bytes=len(buf))
    outputs[INDEX] = (json.dumps(index,ensure_ascii=False,indent=2)+'\n').encode()
    axis,width,_ = route(name)
    rows = [b for site in head['placements'] for b in site['render']]
    before = [encode(b['lower']) for b in rows]
    edges = join(head,axis,width,grid,folder,{main,'hslake'})
    report['verge'] = [len(edges),sum(e[-1] for e in edges),max(e[-2] for e in edges)]
    layer_data = packed(head,tail)
    # The two grass swatches share corners on these WSP blocks. A road
    # overlay on the same owner would require a new source projection.
    pieces = {(b['page'],b['chunk']) for b,old in zip(rows,before) if old!=encode(b['lower'])}
    check(pieces, 'Rebuild a fresh terrain cut before joining')
    roads = read(ROADS)
    for patch in roads['parcels']:
        if LAYER not in patch['layers']:continue
        check(patch['layers'][LAYER]==layers[LAYER], 'Stale road surface')
        check(not pieces.intersection((b['page'],b['chunk']) for b in patch['chunks']),
              'Reproject overlapping road surfaces')
        patch['layers'][LAYER] = digest(layer_data)
    stripes = encode(roads)+b'\n'
    info = dict(before={str(k):digest(k.read_bytes()) for k in [*outputs,layer]},
                after={str(k):digest(v) for k,v in outputs.items()},
                files=[dict(path=LAYER,sha256=digest(layer_data),bytes=len(layer_data))],
                roads=[digest(ROADS.read_bytes()),digest(stripes)],repairs=report)
    out.mkdir(parents=True,exist_ok=False)
    for path,data in {**outputs,layer:layer_data,Path('roadSurfaces.json'):stripes}.items():
        (out/path).parent.mkdir(parents=True,exist_ok=True)
        (out/path).write_bytes(data)
    (out/'seams.json').write_bytes(encode(edges)+b'\n')
    (out/'receipt.json').write_bytes(encode(info)+b'\n')
    print(report)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument('--out',type=Path)
    mode.add_argument('--install',action='store_true')
    a = p.parse_args()
    if a.install:install(a.source)
    else:stage(a.source,a.out,'hsbank','hsporch','d19')
