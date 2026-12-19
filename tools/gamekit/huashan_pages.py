# SPDX-License-Identifier: MIT
"""Mask the old Huashan geometry in-place using the engine's placement layer.

Face numbers are relative to the unmodified upstream archive. Never rewrite a
shared page, its visibility tiers, or the terrain and building contact meshes.
"""
from bisect import bisect_right
from collections import defaultdict
import gzip
import json
import struct

from road_preview import _read
from runtime import regular, sha

# The pinned outdoor sports meshes share the palette of src/campus/fields.py,
# with additional track and turf pigments in the published scene. These are
# material/RGB keys; restrict them to the surveyed venues, never campus-wide.
_SPORT = {
    0xab5746, 0xbb5842, 0xaf4937, 0xc6634b, 0x4c8158, 0x73a54d, 0x6e9d4b,
    0x689747, 0xece9d9, 0xe4c04c, 0xad5943, 0x43738b, 0x538575, 0x326c61,
    0xaba799, 0x797b72, 0xc6c3af, 0x426ea0, 0x4c5558, 0xb6c0be, 0x23574f,
    0xc4a071, 0xc64226, 0x389bb1, 0x59b1bf, 0x1a596c, 0xe3733d, 0x83c4c2,
    0xe0e1d5, 0x8caba9, 0x356c89, 0xebe9de, 0xb7b5a6, 0x934d42,
}
_ASPHALT = {0x05797b77, 0x05747775, 0x05727575, 0x05777773}
_GRASS = 0x0499b761
_PAVING = _ASPHALT | {0xb5ad99, 0xaeaa99}
_RETAIN_STEPS = {f"campus.plot.{key}" for key in (
    865860587, 693341416, 1065818651, 1065818652, 614119144, 8503653, 8503652, 8503654)}


def _page(site, row):
    name = row[11]
    data = regular(site.root, f"campus/pages/{name}.gz").read_bytes()
    if len(data) != row[10] or sha(data)[:16] != name:
        raise ValueError(f"分区网格校验失败 {name}")
    raw = gzip.decompress(data)
    offset = 4 + int.from_bytes(raw[:4], "little")
    chunks = json.loads(raw[4:offset])
    if sum(c[0] for c in chunks) != row[3]:
        raise ValueError(f"分区面数不符 {name}")
    return chunks, raw[offset:]


def _building_faces(atlas, header, body, targets):
    # The architecture stream starts with local supports, followed by runs of
    # (absolute first triangle, count, part). A run may straddle several pages.
    elevation = header["elevation"]
    parts = elevation["parts"]
    shells = {host for host, role, *_ in parts if role == "shell"}
    if targets - shells:
        raise ValueError(f"缺少原楼体构件 {sorted(targets-shells)}")
    replace = {i for i, (host, role, *_) in enumerate(parts) if host in targets
               and not (host in _RETAIN_STEPS and role.startswith("entry-"))
               and not (host == "campus.plot.1207105385" and role.startswith(("entry-", "apron-")))}
    offset = sum(row[3] for row in header["pages"])*18
    directory = body[offset:offset+elevation["mesh"][0]*8]
    pages = atlas["pages"]
    ends = []
    for row in pages:
        ends.append((ends[-1] if ends else 0)+row[3])
    out = defaultdict(set)
    for first, count, part in struct.iter_unpack("<IHH", directory):
        if part not in replace:
            continue
        end = first+count
        page = bisect_right(ends, first)
        while first < end:
            base = ends[page]-pages[page][3]
            stop = min(end, ends[page])
            out[page].update(range(first-base, stop-base))
            first, page = stop, page+1
    expected = sum(parts[i][3] for i in replace)
    if sum(map(len, out.values())) != expected:
        raise ValueError("华山旧楼面索引不完整")
    return out


def _venue(x, z, key):
    # The new stadium reuses all four floodlights outside the track. Their
    # footings, poles and housings share pigments with the court fittings.
    if key in (0x797b72, 0xb6c0be, 0x4c5558, 0xebe9de):
        for u, v in ((-1425, -352.9), (-1436, -235.4), (-1332.4, -344.1), (-1343.5, -226.7)):
            if abs(x-u) < .93 and abs(z-v) < (.93 if key == 0x797b72 else 2.7):
                return False
    # OSM 922693988/989 + 316797587 (track, stands, pitch), 693383725 and
    # 912254646/647 (tennis), 693383728/729 + 693294863 (pools), 922693990–996.
    return (-1443 < x < -1328 and -388 < z < -199
            or -1475 < x < -1433 and -383 < z < -326
            or -1432 < x < -1369 and -206 < z < -132
            or -1503 < x < -1433 and -203 < z < -125)


def _axis(data, offset, count, face, origin, step, axis):
    # In a geometry page, vertices 2/3 use deltas from vertex 1. Signed
    # 16-bit components occupy separate low/high byte planes.
    def value(component):
        k = offset+2*component*count+face
        return data[k] | data[k+count] << 8

    first = value(axis)
    return [origin+step*((first+delta+32768) % 65536-32768)
            for delta in (0, value(axis+3), value(axis+6))]


def verges(scene, cover):
    """A dark subgrade beneath the retained turf beside the new walks."""
    from huashan_sport import surface
    from math import hypot
    seen = set()
    for row in scene.site.world["atlas"]["pages"]:
        if row[0] or row[4]>-1150 or row[7]<-1510 or row[6]>20 or row[9]<-409:
            continue
        chunks, data = _page(scene.site,row)
        offset = 0
        for ch, (n,x,y,z,step,tex) in enumerate(chunks):
            ink = offset+18*n
            if tex < 2:
                for i in range(n):
                    if (data[ink+3*n+i],data[ink+i],data[ink+n+i],data[ink+2*n+i]) != (4,0x99,0xb7,0x61):
                        continue
                    xs = _axis(data,offset,n,i,x,step,0)
                    zs = _axis(data,offset,n,i,z,step,2)
                    tri = tuple(zip(xs,zs))
                    near = min(cover.margin(u,v) for u,v in tri) < .35
                    centre = sum(xs)/3,sum(zs)/3
                    near |= cover.margin(*centre) < .4
                    # The berm immediately behind the track is separated
                    # from the asphalt by a narrow, steep change of level.
                    if not near and not (-1356 < centre[0] < -1330 and -254 < centre[1] < -208):
                        continue
                    if max(hypot(u-xs[0],v-zs[0]) for u,v in tri)>13:
                        continue
                    # Match the source topology, taking the lower of the
                    # original surface and the new grade at every corner.
                    heights = _axis(data,offset,n,i,y,step,1)
                    points = []
                    for (u,v),old in zip(tri,heights):
                        pad = surface(u,-v)
                        h = min(old, scene.ground(u,-v), 1e3 if pad is None else pad)
                        points.append((u,-v,h-.56))
                    scene.mesh(points,[(0,1,2)],"#495e32")
                    seen.add((row[11],ch,i))
            offset = ink+n*(4 if tex<2 else 9)
    cover.turf = seen


def _surfaces(row, chunks, data, road_cover, edits):
    from huashan_sport import surface

    sports = row[7] >= -1503 and row[4] <= -1328 and row[6] <= -125 and row[9] >= -388
    offset = fragment = 0
    for chunk, (n, x, y, z, step, texture) in enumerate(chunks):
        ink = offset+18*n
        address = (row[11], chunk)
        lower = edits.get(address, {})
        if texture < 2:
            # Reassemble flat colours in bulk before decoding candidate triangles.
            pigment = bytearray(n*4)
            for k in range(4):
                pigment[(k+1) % 4::4] = data[ink+k*n:ink+(k+1)*n]
            for i, (key,) in enumerate(struct.iter_unpack(">I", pigment)):
                if sports and key in _SPORT:
                    decor = True
                elif sports and key == 0xe2ddd0:
                    # The white porch lip and two posts extend past the
                    # architecture index of the swimming pool service house.
                    xs = _axis(data, offset, n, i, x, step, 0)
                    zs = _axis(data, offset, n, i, z, step, 2)
                    if all(-1392 < u < -1388.9 and -183 < v < -176 for u, v in zip(xs, zs)):
                        yield fragment+i
                    continue
                elif key == _GRASS or key in _PAVING:
                    decor = False
                else:
                    continue
                xs = _axis(data, offset, n, i, x, step, 0)
                zs = _axis(data, offset, n, i, z, step, 2)
                if decor:
                    if _venue(sum(xs)/3, sum(zs)/3, key):
                        yield fragment+i
                    continue
                # Grass and kerb faces often straddle the replacement. Dropping
                # the whole face leaves a hole on the outside. Lower its covered
                # vertices using the engine's checked placement edits instead.
                heights = None
                # Grade each strip of sod according to the distance of its
                # centroid from the walk. A continuous level lawn is snapped
                # back up to the original terrain by automatic grass fitting.
                sod = (row[11],chunk,i) in road_cover.turf
                pool = (key == _GRASS and min(xs) < -1370 and max(xs) > -1431
                        and min(zs) < -135 and max(zs) > -195)
                if sod:
                    centre = road_cover.margin(sum(xs)/3,sum(zs)/3)
                    relief = min(.03, max(0., .015-.007*centre))
                for corner, (u, v) in enumerate(zip(xs, zs)):
                    pad = surface(u, -v) if sports and key == _GRASS else None
                    if pool and -1432 <= u <= -1368.26 and -196 <= v <= -132.25:
                        pad = -6.29
                    deck = road_cover.level(u, v, grass=key == _GRASS) if road_cover else None
                    if deck is None and pad is None:
                        continue
                    if heights is None:
                        heights = _axis(data, offset, n, i, 0, 1, 1)
                    old = heights[corner]
                    target = min(deck if deck is not None else 1e3,
                                 pad-.4 if pad is not None else 1e3)
                    if sod:
                        target -= relief
                    elif pool:
                        # Continue the cut under the concrete coping and
                        # stagger the turf joints at the retaining wall.
                        target -= .004*(1+i%5)
                    new = round((target-y)/step)
                    vertex = 3*i+corner
                    if -32768 < new < old and vertex not in lower:
                        lower[vertex] = [vertex, old, new]
                if road_cover and key in _PAVING and all(road_cover(u, v) for u, v in zip(xs, zs)):
                    yield fragment+i
        if lower:
            edits[address] = lower
        offset = ink+n*(4 if texture < 2 else 9)
        fragment += n


def _render(site, pages, selected, road_cover, bed):
    # The runtime takes drop ranges in chunk-local coordinates, with one
    # descriptor per affected chunk. Coalesce consecutive faces in each chunk.
    render = []
    # The engine forbids any overlap between roadbed chunks and placements,
    # even when individual vertices are disjoint.
    protected = {(r["page"], r["chunk"]) for r in bed["render"]}
    edits = {}
    for page, row in enumerate(pages):
        # Page bounds in the pinned game are [minX,minY,minZ,maxX,maxY,maxZ].
        nearby = (row[7] >= -1510 and row[4] <= (-570 if road_cover else -1328)
                  and row[6] <= (125 if road_cover else -125)
                  and row[9] >= (-730 if road_cover else -388))
        if not nearby and page not in selected:
            continue
        chunks, data = _page(site, row)
        faces = selected[page]
        if nearby:
            faces.update(_surfaces(row, chunks, data, road_cover, edits))
        start = 0
        for chunk, (count, *_) in enumerate(chunks):
            address = (row[11], chunk)
            if address in protected:
                start += count
                continue
            lower = [v for j, v in sorted(edits.get(address, {}).items()) if start+j//3 not in faces]
            drops = []
            for face in range(start, start+count):
                if face not in faces:
                    continue
                if drops and sum(drops[-1]) == face-start:
                    drops[-1][1] += 1
                else:
                    drops.append([face-start, 1])
            if drops or lower:
                render.append(dict(page=row[11], chunk=chunk, fragment=start,
                                   faces=count, drop=drops, lower=lower))
            start += count
    return render


def make_layer(site, building_ids, asset, digest, *, road_cover, roadbed, trees):
    """Mask buildings and sports grounds. Optional road_cover(x,z) uses game axes."""
    world = site.world
    atlas = world["atlas"]
    targets = {"campus.plot."+str(n).removeprefix("campus.plot.") for n in building_ids}
    allowed = {e["id"] for e in world["entities"] if e.get("plot", {}).get("area") == "huashan"
               and e["id"] != "campus.plot.613986275"}
    if not targets or targets - allowed:
        raise ValueError("仅支持替换华山普通楼体")
    arch = next(ref for ref in atlas["layers"] if ref["path"] == "campus/architecture.bin.gz")
    header, body = _read(site, arch)
    selected = _building_faces(atlas, header, body, targets)
    render = _render(site, atlas["pages"], selected, road_cover, roadbed)
    placement = dict(site="huashan", asset=asset, sha256=digest, grid=[], physical=[], render=render,
                     trees=trees)
    layer = dict(schema=1, name="hsreal", geometry=atlas["geometry"]["sha256"],
                 contact=atlas["contact"]["sha256"], parentLayer=arch["sha256"],
                 pages=[], supports=[], models={asset: digest}, placements=[placement])
    raw = json.dumps(layer, separators=(",", ":")).encode()
    return gzip.compress(struct.pack("<I", len(raw))+raw, mtime=0)
