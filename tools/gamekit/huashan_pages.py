# SPDX-License-Identifier: MIT
"""Mask the old Huashan geometry in-place using the engine's placement layer.

Face numbers are relative to the unmodified upstream archive. Never rewrite a
shared page, its visibility tiers, or the terrain and building contact meshes.
"""
from bisect import bisect_right
from collections import defaultdict
from itertools import accumulate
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
# R74 puts the risers, stone returns, tread strips, plate feet and tubular
# rails in separate LOD pages, outside the architecture run directory.
_STAIR_TRIM = {0x28a19f97, 0x29807a6e, 0x2a4e5051, 0x008f9494, 0x00515b5c,
               0x297e776a, 0x2899958a}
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


def _fragments(directory, pages, selected, expected):
    """Resolve absolute triangle runs to local indices in each source page."""
    ends = list(accumulate(row[3] for row in pages))
    out = defaultdict(set)
    for first, count, part in struct.iter_unpack("<IHH", directory):
        if part not in selected:
            continue
        end = first+count
        page = bisect_right(ends, first)
        while first < end:
            base = ends[page]-pages[page][3]
            stop = min(end, ends[page])
            out[page].update(range(first-base, stop-base))
            first, page = stop, page+1
    if sum(map(len, out.values())) != expected:
        raise ValueError("华山旧楼面索引不完整")
    return out


_CHEM = "campus.plot.614119153"
_AGRO = "campus.plot.614119152"


def _chem_shell(atlas, out):
    # Unlike No.3, the historic No.2 landmark only registers its roof in
    # architecture. These complete runs in the original built/fine pages
    # cover the rotated shell, stair and glazed trim, excluding grass and
    # the path. Check page hashes before using any absolute face numbers.
    ranges = {
        81: ("b7ee4a7a8d1382cf", [(8082,47), (8289,1187), (10057,844)]),
        712: ("9734f9dc84a451b3", [(126,1174), (1522,867)]),
        713: ("bfc9dcf6823adf91", [(899,2510), (3457,3455)]),
        2066: ("5066f238f3fd7478", [(40,27), (88,8)]),
        2067: ("3e3f482a89a76b26", [(695,89)]),
        2089: ("f4f71af5cc872046", [(0,17)]),
        2090: ("412efa92e73f8d78", [(0,86)]),
    }
    for page, (digest, runs) in ranges.items():
        if atlas["pages"][page][11] != digest:
            raise ValueError("二号楼旧模型分片已变")
        for start, length in runs:
            out[page].update(range(start, start+length))


def _college_contacts(site, atlas, header, targets):
    # These wall fragments are in the immutable surface archive. Page
    # 2955 also contains the neighbouring block: keep the last 174 faces.
    if not targets.intersection({_CHEM, _AGRO}):
        return []
    if atlas["contact"]["sha256"] != "ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236":
        raise ValueError("二、三号楼碰撞底图已变")
    contact, _ = _read(site, atlas["contact"])
    drops = []
    for owner, start, lengths in (
            (_CHEM, 2954, [48,76,65,280]), (_CHEM, 3043, [280,340,182,582]),
            (_AGRO, 2958, [127,379,176,284]), (_AGRO, 3047, [272,284,502,518])):
        if owner in targets:
            for i, length in enumerate(lengths):
                tx,tz,name,n = contact["pages"][start+i][:4]
                drops.append(dict(id=f"surface.{name}.{tx}.{tz}", faces=n, drop=[[0,length]]))
    for tx,tz,name,n,*_ in header["pages"]:
        if name.startswith(("architecture-roof-", "architecture-edge-")) and (
                "campus.plot."+name.split("-")[-1] in targets.intersection({_CHEM, _AGRO})):
            drops.append(dict(id=f"surface.{name}.{tx}.{tz}", faces=n, drop=[[0,n]]))
    return drops


def _building_faces(atlas, header, body, targets, removed=()):
    import huashan_dorms
    dorms = {f"campus.plot.{key}" for key in (*huashan_dorms.IDS, huashan_dorms.ANNEX_ID)}
    # The architecture stream starts with local supports, followed by runs of
    # (absolute first triangle, count, part). A run may straddle several pages.
    elevation = header["elevation"]
    parts = elevation["parts"]
    shells = {host for host, role, *_ in parts if role == "shell"}
    if targets - shells - {_CHEM}:
        raise ValueError(f"缺少原楼体构件 {sorted(targets-shells)}")
    replace = set()
    for i, (host, role, *_) in enumerate(parts):
        if host not in targets:
            continue
        if (host, role) not in removed:
            if host in _RETAIN_STEPS and role.startswith("entry-"):
                continue
            # The runtime also retires a landing's physical support when
            # all of its entry faces disappear in a wall-ground placement.
            if host in dorms and role.startswith(("entry-", "apron-")):
                continue
        replace.add(i)
    offset = sum(row[3] for row in header["pages"])*18
    directory = body[offset:offset+elevation["mesh"][0]*8]
    expected = sum(parts[i][3] for i in replace)
    out = _fragments(directory, atlas["pages"], replace, expected)
    if _CHEM in targets:
        _chem_shell(atlas, out)
    return out


def _removed_entries(targets):
    import huashan_dorms, huashan_north, huashan_south
    return {(f"campus.plot.{key}", f"{role}-{number}")
            for module in (huashan_dorms, huashan_north, huashan_south)
            for key, numbers in module.REMOVED_ENTRIES.items()
            if f"campus.plot.{key}" in targets
            for number in numbers for role in ("entry", "apron", "portico")}


def _terrace_opening(atlas, pages, cuts):
    """Open only the agricultural engineering building's east stair bay."""
    # Pinned R74 faces. The east wall spans two tiles and crosses the new
    # landing. Its two triangles are replaced below, except for the opening.
    # The remaining wall-ground faces are the old straight stair's bases and
    # railings. The glazing and handles are in the shared wall-walls page.
    if atlas["contact"]["sha256"] != "ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236":
        raise ValueError("农业工程楼东阶碰撞底图已变")
    for page, row, first in ((533, [-42, -1, "wall-ground", 1], 0),
                             (534, [-42, 0, "wall-ground", 28], 0),
                             (3157, [-42, 0, "wall-walls", 71], 53)):
        if pages[page][:4] != row:
            raise ValueError("农业工程楼东阶碰撞分片已变")
        cuts[page].update(range(first, row[3]))


def _contact_triangle(body, offset, row, i):
    tx, tz, _, n = row[:4]
    corners = []
    for j in (0, 3, 6):
        point = []
        for axis, origin in enumerate((32*tx, 0, 32*tz)):
            k = offset+2*(j+axis)*n+i
            value = body[k] | body[k+n] << 8
            point.append(origin+((value+32768) % 65536-32768)*.01)
        corners.append(point)
    return corners


def _stair_walls(pages, data, directory, boxes, cuts):
    """The old R74 stair sides and rails are independent wall-ground faces."""
    # Never remove an indexed building part just because its bounds cross a
    # stair. Leave those to the architecture directory and the terrace opening.
    runs = sorted((first, first+n) for first,n,_ in struct.iter_unpack("<IHH", directory))
    starts = [a for a,b in runs]
    base = len(data)-sum(p[3] for p in pages)*18
    first = 0
    for page, row in enumerate(pages):
        tx,tz,name,n,x0,z0,x1,z1 = row
        if name == 'wall-ground':
            local = [(a,b,c,d,e,f) for a,b,c,d,e,f in boxes
                     if a <= x1 and b >= x0 and e <= z1 and f >= z0]
            for i in range(n if local else 0):
                index = bisect_right(starts, first+i)-1
                if index >= 0 and first+i < runs[index][1]:
                    continue
                tri = _contact_triangle(data, base+18*first, row, i)
                if any(all(a <= x <= b and c <= y <= d and e <= z <= f for x,y,z in tri)
                       for a,b,c,d,e,f in local):
                    cuts[page].add(i)
        first += n


def _entry_cuts(site, atlas, header, body, removed, terrace=False):
    """Mask tread supports and only the corresponding old portico collisions."""
    groups = {f"architecture-{role}-{host.rsplit('.', 1)[1]}" for host, role in removed
              if role.startswith(("entry-", "apron-"))}
    missing = {s for s in groups if s.startswith("architecture-entry-")}
    physical = []
    footprints = defaultdict(list)
    offset = 0
    for row in header["pages"]:
        tx, tz, name, n = row[:4]
        if name in groups:
            missing.discard(name)
            physical.append(dict(id=f"surface.{name}.{tx}.{tz}", faces=n, drop=[[0, n]]))
            for i in range(n):
                footprints[name].extend(_contact_triangle(body, offset, row, i))
        offset += 18*n
    if missing:
        raise ValueError(f"华山门阶支撑页缺失 {sorted(missing)}")

    # Each box covers just one discontinued landing or run, including its
    # rail above and footing below. Restrict the colour match to these boxes.
    boxes = []
    for points in footprints.values():
        xs, ys, zs = zip(*points)
        boxes.append((min(xs)-.26, max(xs)+.26, min(ys)-2, max(ys)+1.12,
                      min(zs)-.26, max(zs)+.26))
    if ("campus.plot.693341427", "entry-1") in removed:
        # Short freestanding toe of the old south retaining wall. The new
        # curve sits on the uphill side of this same strip.
        boxes.append((-1340.,-1337.45,-2.75,-1.4,-204.89,-204.19))

    # Wall hits are in the base contact stream. Its run directory in the
    # architecture layer follows both the mesh runs and their three heights.
    elevation = header["elevation"]
    parts = elevation["parts"]
    selected = {i for i, (host, role, *_) in enumerate(parts) if (host, role) in removed}
    expected = sum(parts[i][4] for i in selected)
    if boxes:
        runs, faces = elevation["mesh"]
        start = sum(row[3] for row in header["pages"])*18 + runs*8 + faces*6
        directory = body[start:start+elevation["contact"][0]*8]
        contact, data = _read(site, atlas["contact"])
        pages = contact["pages"]
        cuts = _fragments(directory, pages, selected, expected)
        _stair_walls(pages, data, directory, boxes, cuts)
        if terrace:
            _terrace_opening(atlas, pages, cuts)
        for page, indices in cuts.items():
            tx, tz, name, n, *_ = pages[page]
            drops = []
            for face in sorted(indices):
                if drops and sum(drops[-1]) == face:
                    drops[-1][1] += 1
                else:
                    drops.append([face, 1])
            physical.append(dict(id=f"surface.{name}.{tx}.{tz}", faces=n, drop=drops))
    return physical, boxes


def _return_supports(world, header, body, targets):
    """Move the old high roof over the curved bays down to the first slab."""
    import huashan_dorms as dorm
    blocks = {str(dorm.BLOCKS[n]):n for n in (20, 21, 24)}
    plans, pads, cuts = {}, [], []
    for entity in world["entities"]:
        if entity["id"] not in targets:
            continue
        plot = entity["plot"]
        key = str(plot["key"])
        if key not in blocks:
            continue
        # The engine stores clockwise XZ coordinates, without the closing point.
        ring = [(x,-z) for x,z in plot["shape"][0][0]]
        ring = ring[:1]+ring[:0:-1]
        edges = [dorm.Edge(None,a,b) for a,b in zip(ring,ring[1:]+ring[:1])]
        n = blocks[key]
        upper, main, low = dorm._return_plan(None,n,edges)
        base = plot["base"]+.44
        top = base+dorm.FLOOR-.05
        plans[key] = (main[3 if n == 24 else 1], top)
        for face, height in ((upper, base+int(plot["floorsHint"])*dorm.FLOOR+.67), (low,top)):
            for tri in dorm._roof(face):
                pads.append(tuple((*face[i],height) for i in tri))
    offset = 0
    for row in header["pages"]:
        tx,tz,name,count = row[:4]
        key = name.rsplit("-",1)[-1]
        if key in plans and name.startswith(("architecture-roof-", "architecture-edge-",
                                            "architecture-guard-", "architecture-balcony-")):
            edge, top = plans[key]
            drops = []
            for i in range(count):
                if not name.startswith("architecture-roof-"):
                    tri = _contact_triangle(body, offset, row, i)
                    if not any(h >= top-.3 and edge.local((x,-z))[1] > 1.45
                               for x,h,z in tri):
                        continue
                if drops and sum(drops[-1]) == i:
                    drops[-1][1] += 1
                else:
                    drops.append([i,1])
            if drops:
                cuts.append(dict(id=f"surface.{name}.{tx}.{tz}", faces=count, drop=drops))
        offset += count*18
    return cuts, pads


def _terrace_wall():
    """Restore the original wall around a 3.18 m stair opening (game cm)."""
    def edge(z, low=None, high=None):
        t = (z+3710)/8980
        x = round(-131510+210*t)
        lo = round(-313+3*t) if low is None else low
        hi = round(1438+3*t) if high is None else high
        return (x, lo, z), (x, hi, z)

    for z0, z1, low, high in ((-3710, 620, None, None), (938, 5270, None, None),
                              (620, 938, None, 0), (620, 938, 300, None)):
        a, b = edge(z0, low, high)
        c, d = edge(z1, low, high)
        yield c, b, a
        yield c, d, b


def _step_pages(steps, terrace=False):
    """Encode ENU treads as upward-facing centimetre triangles in 32 m tiles."""
    tiles = defaultdict(list)
    for triangle in steps:
        a, b, c = points = [(round(100*x), round(100*z), round(-100*y))
                            for x, y, z in triangle]
        if (b[2]-a[2])*(c[0]-a[0]) <= (b[0]-a[0])*(c[2]-a[2]):
            raise ValueError(f"华山踏面翻转或退化 {triangle}")
        tile = tuple(sum(p[j] for p in points)//9600 for j in (0, 2))
        tiles[(*tile, "hsreal-steps")].append(points)
    if terrace:
        for points in _terrace_wall():
            tile = tuple(sum(p[j] for p in points)//9600 for j in (0, 2))
            tiles[(*tile, "hsreal-terrace-wall")].append(points)
    pages, payload = [], bytearray()
    for (tx, tz, name), triangles in sorted(tiles.items()):
        xs, _, zs = zip(*(p for tri in triangles for p in tri))
        pages.append([tx, tz, name, len(triangles),
                      min(xs)//100, min(zs)//100, -(-max(xs)//100), -(-max(zs)//100)])
        # The game stores nine signed int16 fields per face, each split into
        # low and high byte planes. Only horizontal coordinates are tile-local.
        for vertex in range(3):
            for axis, origin in enumerate((tx*3200, 0, tz*3200)):
                values = [tri[vertex][axis]-origin for tri in triangles]
                if min(values) < -32768 or max(values) > 32767:
                    raise ValueError("华山踏面超出分片范围")
                payload.extend(value & 255 for value in values)
                payload.extend((value >> 8) & 255 for value in values)
    return pages, payload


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
        observatory = row[4] <= -769 and row[7] >= -791 and row[6] <= -294 and row[9] >= -310
        if row[0] or (row[4]>-1150 and not observatory) or row[7]<-1510 or row[6]>20 or row[9]<-409:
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
                    if observatory and (max(xs)<-791 or min(xs)>-769 or max(zs)<-310 or min(zs)>-294):
                        continue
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


def _dorm_roofs(world, targets):
    """Old R74 roof fittings are outside the architecture part directory."""
    import huashan_dorms as dorm
    hosts = targets & {f"campus.plot.{key}" for key in (*dorm.IDS, dorm.ANNEX_ID)}
    for entity in world["entities"]:
        if entity["id"] in hosts:
            plot = entity["plot"]
            xs, zs = zip(*plot["shape"][0][0])
            h = plot["base"]+.44+float(plot["floorsHint"])*dorm.FLOOR+.67
            yield min(xs), max(xs), h-1.3, h+1.3, min(zs), max(zs)


def _surfaces(row, chunks, data, road_cover, edits, boxes, roofs):
    from huashan_sport import surface

    sports = row[7] >= -1503 and row[4] <= -1328 and row[6] <= -125 and row[9] >= -388
    def overlaps(box):
        return all(row[i+7] >= box[2*i] and row[i+4] <= box[2*i+1] for i in range(3))

    stairs = [box for box in boxes if overlaps(box)]
    court = road_cover and overlaps((-1164,-1135,-2,2,-70,-42))
    fittings = [box for box in roofs if overlaps(box)]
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
                # The old circular pool, paving and kerb between Nos. 2 and 3.
                # Keep identical materials elsewhere, even in the same tile.
                if court and key in (0xaa947a, 0x03517f77, 0xd8ceba, 0x3f6d61):
                    xs = _axis(data, offset, n, i, x, step, 0)
                    zs = _axis(data, offset, n, i, z, step, 2)
                    if (all((u+1149.52)**2+(v+56.23)**2 < 13.65**2 for u,v in zip(xs,zs))
                            and max(_axis(data, offset, n, i, y, step, 1)) < 2):
                        yield fragment+i
                    continue
                # The slanted metal racks would float beyond the new setbacks.
                # Check both the old roof envelope and its two palette keys.
                rack = fittings and key in (0x009fa9a7, 0x00aeb2b2)
                if rack or (stairs and key in _STAIR_TRIM):
                    u, h, v = (sum(_axis(data, offset, n, i, origin, step, axis))/3
                               for axis, origin in enumerate((x,y,z)))
                    if any(x0 <= u <= x1 and y0 <= h <= y1 and z0 <= v <= z1
                           for x0,x1,y0,y1,z0,z1 in (fittings if rack else stairs)):
                        yield fragment+i
                    continue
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
                sod = road_cover is not None and (row[11],chunk,i) in road_cover.turf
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


def _render(site, pages, selected, road_cover, bed, boxes, roofs):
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
            faces.update(_surfaces(row, chunks, data, road_cover, edits, boxes, roofs))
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


def make_layer(site, building_ids, asset, digest, *, road_cover, roadbed, trees, steps=()):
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
    removed = _removed_entries(targets)
    selected = _building_faces(atlas, header, body, targets, removed)
    terrace = bool(steps) and ("campus.plot.865860587", "entry-4") in removed
    physical, boxes = _entry_cuts(site, atlas, header, body, removed, terrace)
    physical.extend(_college_contacts(site, atlas, header, targets))
    if ("campus.plot.693341417", "entry-2") in removed:
        # Separate old curb returns protruding through the pool-side
        # stair cheeks. Match only the trim palette, leaving the lane alone.
        boxes.append((-1395.6, -1389.0, -2.35, -.72, -128.36, -126.50))
    cuts, roofs = _return_supports(world, header, body, targets)
    physical.extend(cuts)
    pages, payload = _step_pages([*steps, *roofs], terrace)
    roofs = list(_dorm_roofs(world, targets))
    render = _render(site, atlas["pages"], selected, road_cover, roadbed, boxes, roofs)
    placement = dict(site="huashan", asset=asset, sha256=digest, grid=[], physical=physical, render=render,
                     trees=trees)
    layer = dict(schema=1, name="hsreal", geometry=atlas["geometry"]["sha256"],
                 contact=atlas["contact"]["sha256"], parentLayer=arch["sha256"],
                 pages=pages, supports=["hsreal-steps"] if pages else [],
                 models={asset: digest}, placements=[placement])
    raw = json.dumps(layer, separators=(",", ":")).encode()
    return gzip.compress(struct.pack("<I", len(raw))+raw+payload, mtime=0)
