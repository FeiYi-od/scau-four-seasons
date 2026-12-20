# SPDX-License-Identifier: MIT
"""Isolated adapter for nine hash-pinned numerical generators, without the public runtime or builder."""
import gzip
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent
IN = ROOT/'inputs'
OUT = ROOT/'output'
PINNED = ROOT/'audited'


def read(_, key):
    return json.loads((PINNED/Path(key).name).read_bytes())


def digest(data):
    return sha256(data).hexdigest()


def unpack(raw):
    n = struct.unpack_from('<I',raw)[0]+4
    return json.loads(raw[4:n]), raw[n:]


def packed(head, data):
    info = json.dumps(head, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()
    return struct.pack('<I',len(info))+info+data


def source(name):
    return dict(path='campus/'+name,sha256=digest((IN/name).read_bytes()))


class Page:
    def __init__(self, data):
        self.data = data

    def read_bytes(self):
        return self.data


def site_data():
    head, raw = unpack((IN/'scene.wsp').read_bytes())
    pages = {}
    offset = 0
    for row in head['pages']:
        length, key = row[10:12]
        pages['campus/pages/'+key+'.gz'] = Page(raw[offset:offset+length])
        offset += length
    if offset != len(raw):
        raise ValueError('Invalid geometry archive')
    atlas = dict(geometry=source('scene.wsp'), contact=source('surface.bin.gz'),
                 layers=[source('architecture.bin.gz'),source('roadbed.bin.gz')],pages=head['pages'])
    entities = json.loads((IN/'plots.json').read_bytes())
    return SimpleNamespace(root=pages,world=dict(entities=entities,atlas=atlas))


def read_bin(name):
    return unpack(gzip.decompress((IN/name).read_bytes()))


def install(site, roads, cost, glb, triangles, *, refine, grid, buildings, obstacles,
            poles, road_cover, trees, steps, walls, colleges):
    import huashan_pages
    nav = read_bin('navigation.bin.gz')[0]
    nav['roads'] = roads
    (OUT/'navigation.bin').write_bytes(packed(nav,cost))
    bed, body = read_bin('roadbed.bin.gz')
    bed['roadbed'].update(grid=grid,refine=refine)
    (OUT/'roadbed.bin').write_bytes(packed(bed,body))
    (OUT/'huashan.glb').write_bytes(glb)
    group = []
    position = triangles-sum(size for _,size in spans)
    if position < 0:
        raise ValueError('Invalid source spans')
    group.append(['road_mesh',0,position])
    for key,size in spans:
        group.append([key,position,size])
        position += size
    objects = dict(barrier=obstacles,wall=walls,college=colleges,lamp=poles)
    (OUT/'sources.json').write_text(json.dumps(dict(triangles=triangles,spans=group,
        plots=buildings,objects=objects),indent=1))
    layer = huashan_pages.make_layer(site, buildings, 'hsreal', digest(glb), road_cover=road_cover,
                                   roadbed=bed['roadbed'], trees=trees, steps=steps)
    (OUT/'layer.bin').write_bytes(gzip.decompress(layer))


# The public release rewriter is intentionally excluded. Only adapt its
# three data access points, always against the verified, local base bytes.
sys.modules['runtime'] = SimpleNamespace(Release=lambda site: site,ROOT=ROOT,sha=digest,
                                        regular=lambda pages,name: pages[name])
sys.modules['build'] = SimpleNamespace(read=read)
sys.modules['road_preview'] = SimpleNamespace(_read=lambda _,ref:read_bin(Path(ref['path']).name),
    install=install,read_navigation=lambda _: read_bin('navigation.bin.gz'))
sys.path.append(str(PINNED))
import huashan
import road_mesh

# Record source ranges before spatial paging. No edits to the author's
# geometry or coordinate convention. Surface.encode puts road faces first.
spans = []


def record(module,name,identifier):
    original = getattr(module,name)

    def measured(*args,**kwargs):
        scene = args[0].m if name=='_college' else args[0]
        start = len(scene.indices)
        result = original(*args,**kwargs)
        count = (len(scene.indices)-start)//3
        if count:
            spans.append((identifier(*args),count))
        return result

    setattr(module,name,measured)


sport, dorm, north, south, college = huashan.MODELS
record(sport,'pool_deck',lambda *_:sport.IDS[0])
record(sport,'stadium',lambda *_:'track')
record(sport,'court',lambda _,r:'court'+str(r['id']))
record(dorm,'_block',lambda _,num,*p:dorm.BLOCKS[num])
record(dorm,'_annex',lambda *_:dorm.ANNEX_ID)
for module, names in [(north,('courtyard','auditorium')),
                      (south,('agricultural','engineering','training','mechanical'))]:
    for name in names:
        record(module,name,lambda _,r:r['id'])
record(college,'_college',lambda _,chem:college.IDS[0 if chem else 1])
record(road_mesh,'streetlights',lambda *_:'lamp')
# The remaining scene geometry from pavement (aprons, ramp, turf) occurs
# after the streetlights. Preserve its offset separately from the roads.
original_encode = road_mesh.Surface.encode


def encode(mesh,scene):
    rest = len(scene.indices)//3-sum(n for _,n in spans)
    spans.append(('verge',rest))
    return original_encode(mesh,scene)


road_mesh.Surface.encode = encode
huashan.apply(site_data(), read(ROOT,'huashan.json'))
