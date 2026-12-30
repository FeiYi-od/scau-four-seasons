# SPDX-License-Identifier: GPL-3.0-only
"""Close the open tops of the three stepped East Court retaining walls.

The two long faces of a single block can be in different WSP fragments.
The flight pitch comes from terrain743/courtqa.py. Wall width, end details
and heights come from the original stone triangles, not the terrain grid.
"""

import numpy as np

STONE = [128, 137, 130, 0]


def wall_faces(site, pages):
    """Key oriented wall triangles in mm, with their original addresses."""
    result = {}
    for i, (page, chunk, band, fragment, *_) in enumerate(site.blocks):
        if page not in pages or band != 1:
            continue
        faces = site.faces[site.rows(i)]
        sel = (faces["ink"] == STONE).all(axis=1)
        for face in faces[sel]:
            p = face["p"].astype(float)*1000
            if not (798000 < p[0, 0] < 806650 and 572200 < p[0, 2] < 623200):
                continue
            if np.ptp(p[:, 2]) or not 373 < np.ptp(p[:, 0]) < 381:
                continue
            points = np.rint(p).astype(int)
            if abs(points-p).max() > .05:
                raise ValueError("changed East Court wall lattice")
            key = page, tuple(points.ravel())
            if key in result:
                raise ValueError("duplicate East Court wall")
            result[key] = [page, chunk, fragment, int(face["face"])]
    return result


def parent(site, faces, page, x0, x1, z0, z1, foot, top, *, north=False):
    """Require both long faces. Keep the upper triangle facing the lawn."""
    ends = {}
    for a, b, z in ((x0, x1, z1), (x1, x0, z0)):
        for tail in ((b, foot, z, b, top, z), (b, top, z, a, top, z)):
            anchor = faces.get((page, (a, foot, z, *tail)))
            if anchor is None:
                raise ValueError(f"missing East Court side at {a}, {z}, {top}")
            site.face(anchor)
        ends[z] = anchor
    return ends[z0 if north else z1]


def strip(anchor, z0, z1, x0, x1, y0, y1):
    points = [[x0, y0, z0], [x0, y0, z1], [x1, y1, z1], [x1, y1, z0]]
    return anchor, np.asarray(points)/1000, STONE


def end_post(site, faces, page, z0, z1, *, north):
    """Two end stones straddle the corners of the long planting bed.
    Return the 3 mm bevel to the white cap, not over the facing below it.
    The intersections are rounded to the half-mm lattice of this fragment.
    """
    if north:
        a, b, edge, original = 603549, 603916, 603845, [page, 40, 44494, 1210]
    else:
        a, b, edge, original = 572245, 572612, 572315, [page, 46, 32703, 749]
    i, k = site.face(original)
    face = site.faces[k]
    ends = [[806.331, -.234, edge/1000], [806.659, -.234, edge/1000]]
    match = (site.local(i, face["p"])[:, None] == site.local(i, ends)).all(2)
    if (site.frames[i][4] != .0005 or not np.all(face["ink"] == [196, 196, 188, 0])
            or not match.any(0).all()):
        raise ValueError("changed East Court end stone")
    anchor = parent(site, faces, page, 806263, 806641, a, b, -892, -144, north=north)
    # Cut out the upper wall rather than stacking a second hidden lid.
    for l, r in ((a, z0), (z1, b)):
        yield strip(anchor, l, r, 806263, 806641, -144, -144)
        yield strip(anchor, l, r, 806260, 806263, -892, -144)
    yield strip(anchor, z0, z1, 806577.5, 806641, -144, -144)
    yield strip(anchor, a, b, 806641, 806641.5, -144, -234)
    l, r = (edge, b) if north else (a, edge)
    yield strip(anchor, l, r, 806641.5, 806644, -234, -892)


def joints(site, pages):
    faces = wall_faces(site, pages)
    quads = []
    for page, z0, z1, head, foot, inset in (
            (pages[0], 572280, 572520, 2606, -1133, 3),
            (pages[1], 603640, 603880, 2606, -1133, 3),
            (pages[1], 622840, 623170, 2360, -1227, 0)):
        north = z0 == 603640
        for flight, start in enumerate((798060, 803160)):
            for j in range(9):
                x = start + 380*j
                y = head - 143*(flight*10+j+1)
                anchor = parent(site, faces, page, x+inset, x+380-inset, z0, z1, foot, y, north=north)
                # The last two inner blocks lack the other blocks'
                # transverse faces. Meet the opposite bevel and post.
                if inset and x >= 805820:
                    left, right = x + (inset if j == 8 else 0), x+380-inset
                    quads.append(strip(anchor, z0, z1, left, right, y, y))
                    if j == 7:
                        quads.append(strip(anchor, z0, z1, right, x+380+inset, y, y-143))
                    else:
                        quads.append(strip(anchor, z0, z1, right, 806577.5, y, -144))
                        quads.extend(end_post(site, faces, page, z0, z1, north=north))
                else:
                    quads.append(strip(anchor, z0, z1, x, x+380, y, y))
    return quads
