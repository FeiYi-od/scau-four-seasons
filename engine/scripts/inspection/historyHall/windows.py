# SPDX-License-Identifier: GPL-3.0-only
"""Cut each external wall to the opaque R24 window sheet in its WSP frame."""
from collections import Counter, defaultdict
import numpy as np
from scipy.spatial import cKDTree


def match(source, survey, candidates):
    """Match ordered ABC, ACD pairs, including pairs split across pages."""
    pair = source.reshape(-1, 4, 3)[:, [[0, 1, 2], [0, 2, 3]]].reshape(-1, 3, 3)
    dist = np.linalg.norm(pair[:, None]-survey[candidates], axis=3).max(axis=2)
    assert np.all(dist.min(1) < .009)
    result = candidates[dist.argmin(1)]
    assert len(set(result)) == len(pair)
    return result.reshape(-1, 2)


def strip(lo, hi):
    """Triangulate a horizontal wall strip without T-junctions at the sills.

    Each opening contributes both jambs. The two rows need not have the
    same number of mullions, but their difference must be even.
    """
    i = j = 0
    previous = None
    while i+1 < len(lo) or j+1 < len(hi):
        if j+1 == len(hi) or (i+1 < len(lo) and lo[i+1][0] <= hi[j+1][0]):
            triangle = (lo[i], lo[i+1], hi[j])
            i += 1
        else:
            triangle = (lo[i], hi[j+1], hi[j])
            j += 1
        if previous is None:
            previous = triangle
            continue
        # Two adjacent triangles share their diagonal even in a fan.
        k = next(k for k, p in enumerate(previous) if p not in triangle)
        yield previous[k-1], previous[k], previous[(k+1) % 3], next(p for p in triangle if p not in previous)
        previous = None
    assert previous is None


def openings(scene, source, local, wall_faces, pane_faces, leaves, inserts):
    walls = match(source['walls'], local, wall_faces)
    glass = match(source['glass'], local, pane_faces).reshape(-1, 2, 2)
    # Work in integer millimetres. Both 1 and 2 mm fragment frames share
    # the original 10 mm corner lattice of the all-distance WSP layer.
    xyz = np.rint(scene.tris['p'].astype('d')*1000).astype(int)

    def outline(ids, grid=2):
        p, q = xyz[ids]
        assert np.array_equal(p[[0, 2]], q[:2])
        ring = np.array([*p, q[2]])
        assert not np.any(ring[:2, ::2]-ring[3:1:-1, ::2])
        assert not np.any(ring % grid)
        return ring

    openings = defaultdict(list)
    vertices = {}
    front = source['glass'][:, :4, :].astype('d')
    residuals, used = [], set()
    for face, model in zip(walls, source['walls'].astype('d')):
        across = model[1]-model[0]
        length = np.linalg.norm(across)
        axis = across/length
        normal = np.cross(axis, [0, 0, 1])
        # R24 moves the exterior surface of the 50 mm block inward
        # by 31 mm. Its two faces now straddle the wall by 9 and 10 mm.
        # The rear door at +18.055 m differs from the red wall by 1 mm.
        exposed = (front-model[0])@normal
        x = (front-model[0])@axis
        ids = np.flatnonzero((abs(exposed-.009).max(1)<.00101) &
                             (x.min(1)>0) & (x.max(1)<length) & (x[:, 1]>x[:, 0]))
        if not len(ids):
            continue
        assert not set(ids) & used
        used.update(ids)
        base = outline(face)
        a, b = base[:2, ::2]
        length = np.linalg.norm(b-a)
        e = (b-a)/length
        wall_lo, wall_hi = base[0, 1], base[2, 1]
        sections, outer = [], []
        levels = {wall_lo, wall_hi}
        for i in ids:
            window = outline(glass[i, 0])
            rear = outline(glass[i, 1])
            assert np.all(rear[:, 1] == window[:, 1])
            u, v = (window[:2, ::2]-a)@e
            low, high = window[0, 1], window[2, 1]
            assert 0 < u < v < length and wall_lo < low < high < wall_hi
            residuals.extend((window[:2, ::2]-a)@np.array([-e[1], e[0]]))
            # Meet the original glass at the inside of its steel jamb.
            # The narrow return sits inside the 65 x 78 mm frame from
            # landmarks.panes. It avoids drawing a second flat side cap.
            lo = low-min(38, (low-wall_lo)//4*2)
            hi = high+min(38, (wall_hi-high)//4*2)
            left, right = u-32, v+32
            assert 0 < left < right < length and wall_lo < lo < hi < wall_hi
            levels.update([lo, hi])
            sections.append((left, right, lo, hi))
            outer.append(window)

        def vertex(at, y):
            x, z = np.rint((a+e*at)*.5).astype(int)*2
            return (int(x), int(y), int(z))

        boundary = Counter()

        def loop(corners):
            for v0, v1 in zip(corners, corners[1:]+corners[:1]):
                assert v0 != v1
                boundary[v0, v1] += 1

        def add(corners):
            loop(corners)
            centre = np.mean(corners, axis=0)
            horizontal = (centre[::2]-a)@e/length
            vertical = (centre[1]-wall_lo)/(wall_hi-wall_lo)
            parent = face[int(vertical > horizontal)]
            refs = [vertices.setdefault(p, len(vertices)) for p in corners]
            openings[scene.si[parent]].extend([int(scene.tris['face'][parent]), *refs])

        # On each outer wing the door is lower and taller than adjacent
        # sills. Insert a common course in their intersection. This leaves
        # an even number of vertices on both sides of each reveal.
        crossing = [(lo, hi) for _, _, lo, hi in sections
                    if sum(lo < y < hi for y in levels) % 2]
        if crossing:
            lower, upper = max(a for a, _ in crossing), min(b for _, b in crossing)
            assert lower < upper
            levels.add((lower+upper)//4*2)
        levels = sorted(levels)
        for lo, hi in zip(levels, levels[1:]):
            middle = (lo+hi)/2
            covering = sorted((u, v) for u, v, y0, y1 in sections if y0 < middle < y1)
            for start, end in zip([0]+[r for _, r in covering], [l for l, _ in covering]+[length]):
                assert start < end

                def stations(y):
                    cuts = [x for u, v, y0, y1 in sections if y in (y0, y1)
                            for x in (u, v) if start < x < end]
                    return [(x, y) for x in [start, *sorted(cuts), end]]

                for cell in strip(stations(lo), stations(hi)):
                    add([vertex(*pos) for pos in cell])
        # Join each returned reveal to the exact four original pane
        # corners. A neighbouring door can split an adjacent jamb in two.
        for (left, right, lo, hi), window in zip(sections, outer):
            p, q, r, t = [tuple(map(int, v)) for v in window]
            add([vertex(left, lo), vertex(right, lo), q, p])
            add([t, r, vertex(right, hi), vertex(left, hi)])
            stops = [y for y in levels if lo <= y <= hi]
            for x, low, high, flip in ((left, p, t, False), (right, q, r, True)):
                # One fan keeps the glass edge whole when a taller
                # neighbour crosses a sill or lintel.
                nodes = [vertex(x, y) for y in stops]
                assert len(nodes) % 2 == 0
                rim = [low, high, *reversed(nodes)]
                for j in range(1, len(rim)-1, 2):
                    cell = [rim[0], rim[j], rim[j+1], rim[j+2]]
                    add([cell[0], *reversed(cell[1:])] if flip else cell)
            loop([p, q, r, t])
        # The side edges stay exactly on their two original plumb lines.
        loop([vertex(0, y) for y in levels]+[vertex(length, y) for y in reversed(levels)])
        # Opposite oriented edges cancel, including glass borders and
        # original four wall corners. Never leave an unsealed slot.
        assert all(n == 1 and boundary[b, a] == 1 for (a, b), n in boundary.items())
    # The inset west door is mounted on its own sandstone reveal and is
    # the only glass backing which does not touch a red wall.
    assert len(used) == 157
    skip, = set(range(len(front)))-used
    assert abs(front[skip, :, 1].mean()+1.755) < .001
    # Each oak door leaf has a real glazed insert, just 3 mm in front
    # of two opaque wooden surfaces. Return both faces to its four edges.
    oak = match(source['wood'], local, leaves).reshape(2, 2, 2)
    panels = match(source['inserts'], local, inserts)
    for leaf, insert in zip(oak, panels):
        pane = outline(insert, 1)
        for side, face in enumerate(leaf):
            outer = outline(face, 1)
            inner = pane[[1, 0, 3, 2]] if side else pane
            for j in range(4):
                cell = [outer[j-1], outer[j], inner[j], inner[j-1]]
                parent = face[int(j in (0, 3))]
                refs = [vertices.setdefault(tuple(map(int, p)), len(vertices)) for p in cell]
                openings[scene.si[parent]].extend([int(scene.tris['face'][parent]), *refs])
    styles, cuts = linings(source, scene, glass, xyz)
    return openings, [v for point in vertices for v in point], np.array(residuals), styles, cuts, panels.ravel()


def linings(source, scene, glass, xyz):
    """Recover the R24 curtain runs and steel grid on the coarse glazing."""
    fabric = source['cloth'].astype('d')
    styles = defaultdict(list)
    panes = source['lights'].astype('d')
    cuts = []
    for slab, pair in zip(source['glass'].astype('d'), glass):
        a, b, c, d = slab[:4]
        width = np.linalg.norm(b-a)
        height = d[2]-a[2]
        if height > 3:
            continue
        axis = (b-a)/width
        along = (fabric-a)@axis
        depth = (fabric-a)@np.cross(axis, [0, 0, 1])
        rise = fabric[:, 2]-a[2]
        # The opaque face lies 31 mm behind the original plane, while
        # the curtains undulate 18 +/- 6 mm behind that same plane.
        sel = ((abs(depth-.013) < .0061) & (along >= -.0001) & (along <= width+.0001) &
               (rise > .1) & (rise < height-.05))
        marks = np.sort(along[sel])
        coverage = [0, 0]
        if len(marks):
            # Pleats use round(width/48 mm) with at least five folds.
            # Their spacing stays below the 73 mm minimum run width.
            runs = np.split(marks, np.flatnonzero(np.diff(marks)>.073)+1)
            assert len(runs) <= 2
            for run in runs:
                side = int(run[0] > .0001)
                assert not side or abs(run[-1]-width) < .0001
                coverage[side] = (run[-1]-run[0])/width
            assert sum(coverage) < .941
        outer, inner = pair
        # paneCorners orients U in increasing dominant world coordinate.
        delta = xyz[outer[0], 1]-xyz[outer[0], 0]
        flip = delta[abs(delta).argmax()] < 0
        grid = 0 if width > 2.4 else 1 if width > 2.30 else 2 if width > 2.1 else 3
        family = grid+4*int(a[2] >= 10)
        # R24 builds the individual lights column by column. Keep the
        # original tilt and intersect the two cloth runs with each column.
        cols, rows = ((7, 6), (6, 4), (4, 5), (5, 5))[grid]
        for i in range(cols):
            left = min(1., max(0., coverage[0]*cols-i))
            right = min(1., max(0., coverage[1]*cols-(cols-i-1)))
            l, r = (right, left) if flip else (left, right)
            for j in range(rows):
                light = panes[len(cuts)]
                assert abs((light[0]-a)@axis-width*i/cols) < .00002
                assert abs(light[0, 2]-a[2]-height*j/rows) < .00002
                assert abs(np.linalg.norm(light[1]-light[0])-width/cols) < .00002
                flags = family*16+4*(j == 0)+8*(j == rows-1)
                cuts.append((round(255*l) << 16)+(round(255*r) << 8)+flags)
        if flip:
            coverage.reverse()
        widths = [round(255*w) for w in coverage]
        for row in outer:
            styles[scene.si[row]].extend([int(scene.tris['face'][row]), *widths, family])
        for row in inner:
            styles[scene.si[row]].extend([int(scene.tris['face'][row]), 0, 0, -1])
    assert sum(len(x) for x in styles.values()) == 154*4*4
    assert len(cuts) == len(panes) == 4696
    return styles, cuts


def lights(scene, source, local, ids, cuts, door, overhead):
    """Match every sloped glass cell. Split runs retain the same two styles."""
    data = source['lights'][:, [[0, 1, 2], [0, 2, 3]]].reshape(-1, 3, 3)
    tree = cKDTree(local[ids].mean(1))
    matched = ids[tree.query(data.mean(1))[1]]
    assert len(set(matched)) == 2*4696
    assert np.linalg.norm(data-local[matched], axis=2).max() < .002
    # All the R24 dark lights were baked as opaque k0, even though they
    # use the glass shader in Blender. Clear and aged were merged into k6.
    shade = np.repeat(source['tints'], 2)
    colors = scene.tris['ink'][matched].copy().view('>u4').ravel()
    assert np.all(colors == np.where(shade == 2, 0xa9c4c200, 0x52696e06))
    # The two actual door inserts are also R24 dark glass, without fabric.
    assert len(door) == 4
    matched = np.r_[matched, door]
    style = np.r_[np.repeat(cuts, 2)+shade, np.full(len(door), 2)]
    # R26 clearstory. Preserve the six authored glass inks and the exact
    # tilt in both axes. Negative entries identify original k6 materials.
    upper = match(source['transom'], local, overhead).ravel()
    assert len(upper) == 80
    cells = scene.tris['ink'][upper].copy().view('>u4').ravel().astype(int)
    assert len(set(cells)) == 6
    # A single R26 pane is planar. Independent WSP rounding shifts the
    # two normals by up to 0.29 degrees, enough to cut a reflected cloud
    # in two. Carry both original rises in units of 50 micrometres.
    quads = source['transom'].reshape(-1, 4, 3).astype('d')
    rise = quads[:, [1, 3], 1]-quads[:, :1, 1]
    assert abs(quads[:, 2, 1]-quads[:, 0, 1]-rise.sum(1)).max() < .000001
    assert np.allclose(quads[:, 1, 0]-quads[:, 0, 0], .326)
    assert np.allclose(quads[:, 3, 2]-quads[:, 0, 2], .286)
    steps = np.rint(rise/.00005).astype(int)
    assert abs(steps).max() <= 120
    slopes = (steps[:, 0]+128)*256+steps[:, 1]+128
    matched = np.r_[matched, upper]
    style = np.r_[style, -(cells*65536+np.repeat(slopes, 2))]
    result = {}
    for block in np.unique(scene.si[matched]):
        sel = np.flatnonzero(scene.si[matched] == block)
        order = sel[np.argsort(scene.tris['face'][matched[sel]])]
        faces = scene.tris['face'][matched[order]]
        runs = np.split(order, np.flatnonzero(np.diff(faces) != 1)+1)
        result[block] = [[int(scene.tris['face'][matched[row[0]]]), *style[row].tolist()] for row in runs]
    return result
