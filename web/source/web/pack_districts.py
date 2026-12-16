# SPDX-License-Identifier: MIT
"""Bake only reviewed district parts. Usage: python3 pack_districts.py <repo>/src/districts --check
Sources are the same local-metre mesh collectors used by the district Blender assembler.
"""
from __future__ import annotations

import argparse
import csv
import gzip
from hashlib import sha256
import importlib.util
import json
from math import dist, hypot, isfinite, ulp
from pathlib import Path
import struct
import sys

HERE = Path(__file__).resolve().parent
APPROVED = {
    'chashan-north': ('8c70f840-59f0-46bb-a9aa-939b605e7554', 6.31878782398784),
    'huashan-wood': ('371878330', 8.86526906587423),
    'huashan-teach1': ('614119192', 9.99905961573933),
    'huashan-teach2': ('362332924', 8.8),
    'yanshan-liuyi': ('liuyi', 3.1),
    'yanshan-store': ('liuyi', 3.1)
}
def digest(data):
    return sha256(data).hexdigest()

def unpack(buf):
    if len(buf)<8 or buf[:4]!=b'DS01':
        raise ValueError('Not a DS01 district bundle')
    size=struct.unpack('<I',buf[4:8])[0]
    return json.loads(buf[8:8+size]), buf[8+size:]

def same_header(a, b):
    # libm hypot/sin can differ by 1-2 ulp between macOS and glibc. The packed
    # vertex payload and per-site report are compared exactly; only the derived
    # header floats (centre/scale/radius) tolerate last-bit rounding.
    if len(a)!=len(b): return False
    for row, col in zip(a,b):
        if len(row)!=12 or len(col)!=12: return False
        for index,(x,y) in enumerate(zip(row,col)):
            if index < 2:
                if type(x) is not int or type(y) is not int or x != y: return False
            elif (type(x) not in (int,float) or type(y) not in (int,float)
                  or not isfinite(x) or not isfinite(y)
                  or abs(x-y) > 4 * max(ulp(x),ulp(y))):
                return False
    return True

def compare_bundle(prior, stamp, old_gz, new_buf, report):
    """Compare a rebuilt bundle with the committed one; raise SystemExit on change."""
    changed=[name for name in sorted(set(report)|set(prior['sites']))
             if report.get(name)!=prior['sites'].get(name)]
    for name in changed:
        print('Geometry changed:',name)
    if changed:
        raise SystemExit('District report changed. Review before publishing.')
    if prior!=stamp:
        raise SystemExit('District metadata changed. Review before publishing.')
    old_header,old_payload=unpack(gzip.decompress(old_gz))
    new_header,new_payload=unpack(new_buf)
    if old_payload!=new_payload:
        raise SystemExit('District packed payload changed. Review before publishing.')
    if not same_header(old_header,new_header):
        raise SystemExit('District header geometry changed beyond float rounding. Review before publishing.')
    if old_header!=new_header:
        print('Header floats differ within rounding tolerance; payload and report unchanged.')

def source(root):
    spec = importlib.util.spec_from_file_location("wushan_scene", root / "scene.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

def layers(module):
    result = module.MeshCollector()
    for region in sorted({k.split('-')[0] for k in APPROVED}):
        result.add(region)
    # Use the same authoring modules, world XY and fitted Z as the R78
    # Blender assembly. Blender-only furnishings, particles and lights stay out.
    here=Path(module.__file__).parent / 'facade78'
    sys.path.insert(0,str(here))
    from package import gather, DEFAULT
    collected,*_=gather(DEFAULT)
    result.sites.update(collected.sites)
    for k,site in collected.sites.items():
        APPROVED[k]=(site['pad'],site['z'])
    return result.sites

def triangles(site, module):
    # All faces in the collector are triangles or convex polygons.
    for part in site['parts']:
        mat = part['material']
        paint = module.color(mat)
        glass = mat == 'glass' or ('玻璃' in part['name'] and not any(t in part['name'] for t in ['框','压','胶','边','杆']))
        district='source_module' in site
        keep = any(t in part['name'] for t in ['字','题','标识','铭牌','店招','门牌','校徽','标志'])
        if district and not keep and any(t in part['name'] for t in
            ['羽状叶片','石缝','砖缝','陶砖错缝','铆钉','螺帽','螺栓','防滑纹','螺丝','螺钉','窗角','胶条','地脚','蓝砖拼缝','滴水线','钢套','踏步槽','雨痕','树冠','枝叶']):
            continue
        surface = district and any(t in part['name'] for t in (
            '踏步','石踏面','台阶','中休平台','门内地坪','门坪','石阶','前沿缓坡','通道地面','前场 · 台基',
            '前场 · 石板','前场 · 铺地石','前场 · 侧廊路面','前场 · 短毯','砾石铺地','砖地坪','小平台',
            '停车区地坪','书苑地面灰石','社区平台','棚下平台','错层平台','接地平台','木平台窄板',
        )) and not any(t in part['name'] for t in ('防滑','金属','侧栏','拼缝','拼接','灯'))
        rgba = bytes((*paint, 6 if glass else 0))
        for face in part['faces']:
            a = part['verts'][face[0]]
            for j in range(2, len(face)):
                b,c = (part['verts'][face[k]] for k in (j-1, j))
                n = module.cross(module.sub(b,a),module.sub(c,a))
                length = hypot(*n)
                # Keep opaque building shells, recessed openings and signs.
                # Omit sub-pixel fittings on the mobile mesh only.
                if district and not keep and length < .010: continue
                if length < 1e-10:
                    raise ValueError('Degenerate face in '+part['name'])
                yield (a,b,c), rgba + bytes(round(v*127/length)&255 for v in n) + bytes([int(surface and n[2]>.72*length)])

def encode(sites, module):
    chunks,meta,counts = [], [], {}
    for key,(pad,z) in APPROVED.items():
        site = sites[key]
        if site['pad'] != pad:
            raise ValueError('Check base for '+key)
        points = [v for p in site['parts'] for v in p['verts']]
        centre,scale = [],[]
        for axis in zip(*points):
            lo,hi = min(axis),max(axis)
            centre.append((lo+hi)*.5)
            scale.append(max(0.00005,(hi-lo)/65530))
        # Quantize once relative to one centre per structure. Duplicated
        # edges are bit-identical even when adjacent materials differ.
        data=bytearray()
        shell=bytearray()
        replace=site.get('source_module') in ('center','south','taishan','qilin_south','shop')
        for face,style in triangles(site,module):
            # Put the large shell/window faces first. A single vertex buffer
            # covers both nearby detail and the campus-scale aerial view.
            a,b,c=face
            coarse=replace and hypot(*module.cross(module.sub(b,a),module.sub(c,a)))>=.60
            target=shell if coarse else data
            for p in face:
                target.extend(struct.pack('<3h',*(round((p[i]-centre[i])/scale[i]) for i in range(3))))
                target.extend(style)
        data=shell+data
        n=len(data)//14
        counts[key] = dict(name=site['name'], base=z, pad=pad, triangles=n//3, shell=len(shell)//42,
                           sha256=digest(data), maxErrorMm=round(500*hypot(*scale),3))
        r=max(dist(centre,p) for p in points)+.01
        world=[centre[0],centre[1],centre[2]+z]
        meta.append([n,0,*world,*scale,*world,r])
        chunks.append(data)
    header=json.dumps(meta,separators=(',',':')).encode('ascii')
    buf=b''.join(chunks)
    split=b''.join(buf[i::14] for i in range(14))
    return struct.pack('<4sI',b'DS01',len(header))+header+split,counts

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('districts',type=Path)
    parser.add_argument('--pads',type=Path,help='R74.4 terrain74/model/pads.csv')
    parser.add_argument('--out',type=Path,default=HERE)
    parser.add_argument('--check',action='store_true',help='Compare source geometry with this bundle, no writes')
    args=parser.parse_args()
    module=source(args.districts)
    result=layers(module)
    if args.pads:
        with args.pads.open(encoding='utf-8-sig') as fh:
            rows={r[0]:r[-1] for r in csv.reader(fh)}
        for k,(pad,z) in APPROVED.items():
            if pad!='liuyi' and abs(float(rows[pad])-z)>.0005:
                raise SystemExit('Ground plane changed, recheck '+k)
    buf,report=encode(result,module)
    stamp=dict(format='DS01',terrain='R74.4',facades='R78',sites=report)
    archive=args.out/'districts.gz'
    index=args.out/'districts.json'
    if args.check:
        compare_bundle(json.loads(index.read_text(encoding='utf-8')),stamp,archive.read_bytes(),buf,report)
    else:
        args.out.mkdir(exist_ok=True,parents=True)
        archive.write_bytes(gzip.compress(buf,compresslevel=9,mtime=0))
        index.write_text(json.dumps(stamp,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('OK',len(report),'sites,',sum(a['triangles'] for a in report.values()),'triangles,',archive.stat().st_size,'compressed bytes')
    print('Not in this layer:',', '.join(sorted(set(result)-set(report))))

if __name__=='__main__':
    sys.dont_write_bytecode=True
    main()
