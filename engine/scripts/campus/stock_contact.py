# SPDX-License-Identifier: MIT
"""Drop only certified vehicle contacts. The rest of each page stays exact."""
import argparse
from collections import defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import struct
import numpy as np

TAG = 'urban_near'


def family(stock):
    tag = stock.get('contactFamily',TAG)
    if tag not in ('urban_near','life','streets'):
        raise ValueError('Unsupported vehicle contact family')
    return tag


def digest(data):
    return hashlib.sha256(data).hexdigest()


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def select(stock, ids):
    rows = {u['id']: u for u in stock['units']}
    require(stock['schema'] == 1 and len(rows) == len(stock['units']), 'Bad stock index')
    if ids is None:
        return list(rows.values())
    require(ids and len(set(ids)) == len(ids) and set(ids) <= set(rows), 'Unknown or duplicate unit ID')
    return [rows[i] for i in ids]


def static_obstacles(stock, obstacles, kinds, ids=None):
    """Project one catalog, optionally limited to specific vehicle ids."""
    return project_static([(stock, ids)], obstacles, kinds)


def project_static(catalogs, obstacles, kinds):
    """Validate all catalogs against the same untouched source before removal."""
    keep = np.ones(len(obstacles), bool)
    sources = {}
    for stock, ids in catalogs:
        tag = family(stock)
        if tag not in sources:
            positions = np.flatnonzero(obstacles[:,8] == kinds.index(tag))
            sources[tag] = positions, digest(obstacles[positions].tobytes())
        positions, actual = sources[tag]
        require(actual == stock['summary']['contacts']['obstaclesSha256'], 'Stale barrier source: ' + tag)
        exclude = [i for row in select(stock, ids) for i in row['obstacles']]
        require(len(set(exclude)) == len(exclude) and
                all(type(i) is int and 0 <= i < len(positions) for i in exclude),
                'Incorrect barrier source index: ' + tag)
        selected = positions[exclude]
        require(keep[selected].all(), 'Duplicate barrier source index: ' + tag)
        keep[selected] = False
    return obstacles[keep]


def patch(stock, data, ids=None):
    """For existing exports, including concurrent edits to unrelated tiles."""
    drop = defaultdict(list)
    for row in select(stock, ids):
        for x,z,index in row['contacts']:
            drop[(x,z)].append(index)
    if not drop:
        return data, 0
    start = 4 + struct.unpack_from('<I',data)[0]
    header = json.loads(data[4:start])
    pages = header['pages']
    cursor = len(data) - 18*sum(r[3] for r in pages)
    require(start <= cursor, 'Invalid contact stream')
    blob = bytearray(data[start:cursor])
    result, total = [], 0
    hashes = stock['summary']['contacts']['pageSha256']
    layer = 'wall-'+family(stock)
    for row in pages:
        x,z,kind,count = row[:4]
        raw = data[cursor:cursor+18*count]
        cursor += len(raw)
        indices = drop.pop((x,z), []) if kind == layer else []
        if indices:
            require(digest(raw) == hashes.get(f'{x}/{z}'), 'Changed vehicle contact page: %d/%d' % (x,z))
            require(len(indices)==len(set(indices)) and min(indices)>=0 and max(indices)<count,
                    'Repeated or missing contact face')
            keep = np.ones(count, bool)
            keep[indices] = False
            total += len(indices)
            if not keep.any():
                continue
            values = np.frombuffer(raw, 'u1').reshape(18,count)[:,keep].T.copy()
            raw = values.T.tobytes()
            # The same broad phase bounds as surface.py::contact_pages.
            q = values.view('<i2').reshape(-1,3,3)
            tile = header['tile']
            p = q[:,:,[0,2]]*.01 + [x*tile,z*tile]
            lo = np.floor(p.min((0,1))).astype(int).tolist()
            hi = np.ceil(p.max((0,1))).astype(int).tolist()
            row = [x,z,kind,len(values),*lo,*hi]
        blob.extend(raw)
        result.append(row)
    require(not drop and cursor == len(data), 'Missing stock page or trailing bytes')
    header['pages'] = result
    prefix = json.dumps(header, separators=(',', ':'), ensure_ascii=False).encode()
    prefix += b' '*((-len(prefix))%4)
    return struct.pack('<I',len(prefix))+prefix+bytes(blob), total


def write_projection(stock, source, out, ids=None):
    """Produce only two replacement files. Never change the input tree."""
    atlas_file = Path('content/campus/atlas.json')
    atlas = json.loads((source/atlas_file).read_bytes())
    contact = atlas['contact']
    require(atlas['source'] == stock['revision'] and atlas['geometry']['sha256'] == stock['geometry'],
            'Wrong source or geometry')
    require(contact['path'] == 'campus/surface.bin.gz', 'Unexpected contact path')
    relative = Path('public') / contact['path']
    body = (source/relative).read_bytes()
    require(digest(body) == contact['sha256'] and len(body)==contact['bytes'], 'Damaged contact volume')
    clean, count = patch(stock,gzip.decompress(body),ids)
    output = gzip.compress(clean,compresslevel=8,mtime=0)
    atlas['triangles'] -= count
    contact.update(bytes=len(output), sha256=digest(output))
    require(not (out/atlas_file).exists() and not (out/relative).exists(), 'Output must be new')
    for name, value in [(relative,output),(atlas_file,(json.dumps(atlas,indent=2,ensure_ascii=False)+'\n').encode())]:
        (out/name).parent.mkdir(parents=True,exist_ok=True)
        with (out/name).open('xb') as f:
            f.write(value)
    return dict(removed=count,remaining=atlas['triangles'],contact=contact)


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--input',type=Path,default=Path('.'))
    args.add_argument('--output',type=Path,required=True)
    args.add_argument('--stock',type=Path,default=Path('content/vehicles/stock.json'))
    group = args.add_mutually_exclusive_group(required=True)
    group.add_argument('--all',action='store_true')
    group.add_argument('--ids',nargs='+')
    cfg = args.parse_args()
    print(json.dumps(write_projection(json.loads(cfg.stock.read_bytes()),cfg.input,cfg.output,cfg.ids)))
