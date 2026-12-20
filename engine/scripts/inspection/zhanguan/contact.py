# SPDX-License-Identifier: MIT
"""Contacts for Qilin 37, in the same local metres as the submitted scene."""
import json
import struct

import numpy as np
from common import binary
from assembly import approach, axes, ORIGIN, subtract, touched


def fixtures():
    # A lamp cord or a plaque is too small to influence pedestrian movement.
    # Solid surfaces retain the measured clearances of both openings and the
    # central aisle; the rear wooden door is closed in the submitted model.
    walls, floors = [], []

    def box(left, right, front, rear, top, bottom=0, yaw=0):
        base = np.array([[left,front], [right,front], [right,rear], [left,rear]])
        if yaw:
            c, s = np.cos(yaw), np.sin(yaw)
            center = base.mean(0)
            base = (base-center) @ np.array([[c,s],[-s,c]]) + center
        ring = np.tile(base, (2, 1))
        v = np.column_stack((ring, np.repeat([bottom,top],4)))
        for a,b,c,d in [(0,3,2,1), (4,5,6,7), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)]:
            walls.extend((v[[a,b,c]], v[[c,d,a]]))

    def floor(x0, x1, y0, y1):
        corners = np.array([[x0,y0,0], [x1,y0,0], [x1,y1,0], [x0,y1,0]])
        floors.extend((corners[[0,1,2]], corners[[2,3,0]]))
    floor(-3.65, 5.45, 0, 8.85)
    floor(-4.20, 6, -.34, 0)
    box(-3.80, -3.6, 0, 9, 3.25)
    box(5.40, 5.6, 0, 9, 3.25)
    box(-3.6, 5.4, 8.8, 9, 3.25)
    box(-3.7, 5.5, 0, 8.9, 3.27, 3.25)
    box(-3.65, 5.45, 1.85, 2.35, 3.25, 2.72)
    box(-3.65, 5.45, 5.15, 5.55, 3.25, 2.78)
    box(-.22, .05, 0, 8.85, 3.25, 2.72)
    # Glazing, external portal, open glass leaves including handles.
    box(-4.2, .30, -.04, .04, 3.25, -.10)
    box(2.10, 6, -.04, .04, 3.25, -.10)
    box(.30, 2.10, -.03, .03, 3.25, 2.20)
    box(-3.45, -3.15, -.42, 0, 2.6, -.10)
    box(3.73, 4.07, -.38, 0, 2.6, -.10)
    box(-3.45, 5.85, -.40, 0, 2.94, 2.60)
    for x, side in [(.30, 1), (2.10, -1)]:
        xx = x + side*.023
        box(xx-.01, xx+.01, -.89, 0, 2.19, 0, side*np.deg2rad(3))
        xx = x + side*.041
        box(xx-.09, xx+.09, -.80, -.75, 1.46, .72)
    # Foyer wings, the two columns, award galleries, reception and spine.
    for x in (-.02, 2.42):
        box(x-.06, x+.06, .04, .95, 2.60)
    box(-.56, .01, 1.84, 2.41, 3.25)
    box(.02, .28, 1.87, 2.47, .50)
    box(2.05, 2.29, .15, .37, .51)
    box(2.38, 2.97, 1.83, 2.42, 3.25)
    box(-3.6, -.55, 1.79, 2.03, 3.25)
    box(2.95, 5.4, 1.79, 2.05, 3.25)
    box(2.96, 5.36, 2.05, 2.24, 2.34)
    box(-3.55, -.59, 1.28, 1.79, .82)
    box(3.02, 4.86, 1.22, 1.79, 1.14)
    box(3.20, 4.88, .96, 1.22, .32)
    box(5, 5.38, .18, 1.8, 2.08)
    box(-.18, 0, 2.4, 5.2, 3.25, 2.45)
    box(-.12, -.05, 3.16, 4.44, 2.45, 2.22)
    box(-.18, 0, 5.2, 6.35, 2.72)
    box(-.18, 0, 6.35, 7.35, 2.72, 2.32)
    box(-.18, 0, 7.35, 8.8, 2.72)
    # Display island. Its 34 mm metal base is a step, not a solid oval.
    for x,y,yaw in [(2.32,4.20,.20), (3.78,4.20,-.20), (2.32,6.50,-.20), (3.78,6.50,.20)]:
        box(x-.46, x+.46, y-.15, y+.15, 2.21, 0, yaw)
    box(.25, 1.35, 7.90, 8.65, .76)
    box(.31, 1.27, 8.02, 8.46, 1.30, .76)
    box(.1, .44, 7.20, 7.62, .42)
    box(.48, .70, 7.36, 7.82, .44)
    box(.74, 1.32, 7.08, 7.71, 1.05)
    for x,y in ((.23,6.08), (1.52,7.72), (1.85,8.35)):
        box(x-.15, x+.15, y-.15, y+.15, .44)
    box(5.32, 5.40, 2.25, 8.73, 2.30)
    # Computer repair benches and the six-chair central table.
    box(-2.85, -1.25, 2.08, 2.82, .80)
    box(-.92, -.32, 2.42, 3.55, .75)
    box(-1.39, -.92, 2.51, 3.49, .97)
    box(-1.24, -1, 3.60, 3.84, .28)
    box(-2.50, -1.58, 3.05, 3.55, .43)
    box(-3.55, -2.95, 2.08, 2.46, 1.94)
    box(-3.58, -3, 3.45, 7.05, .76)
    box(-3.58, -3.14, 7.12, 8.08, 1.86)
    box(-3.13, -2.82, 7.22, 8.03, .58)
    box(-1.60, -.82, 8.42, 8.78, 1.16)
    box(-2.36, -1, 4.30, 7, .75)
    for y in (4.85, 5.65, 6.45):
        for x in (-2.58, -.77):
            box(x-.29, x+.29, y-.27, y+.27, .98)
    return axes(floors)+ORIGIN, axes(walls)+ORIGIN


def contacts(binary_in, sha, directory):
    start = 4 + struct.unpack_from('<I', binary_in)[0]
    h = json.loads(binary_in[4:start])
    chunks = []
    floors, walls = fixtures()
    a = np.load(directory / 'triangles.npz', allow_pickle=False)
    plinth = a['p'][a['object'] == 25]
    top = plinth[np.all(np.abs(plinth[:,:,2]-.034) < .001, 1)]
    assert len(top) > 0
    ramp = approach()[[[0,1,2],[2,3,0]]]
    additions = {'qilin-qilin37-floor': np.vstack((floors, axes(top)+ORIGIN, ramp)),
                 'qilin-qilin37-shell': walls}
    # Reuse the same two bodies. The floor also supplies the existing grass
    # exclusion mask. No change to streamed collider count or load order.
    # Keep already signed exterior cuts and unrelated sites byte-for-byte.
    # Only two host pages intersect the shell. Reuse the same subtraction
    # as the visual mesh and restore untouched faces on their original page.
    for row in h['pages']:
        tx, tz, kind, n = row[:4]
        body = binary_in[start:start+n*18]
        start += n*18
        if (tx,tz) != (26,-9) or kind not in additions:
            chunks.append(body)
            continue
        faces = np.frombuffer(body, 'u1').reshape(18, n).T.copy().view('<i2').reshape(n,3,3)
        faces = faces * .01 + [tx*32, 0, tz*32]
        selected = [i for i in touched(faces) if faces[i,:,1].max() > -8.30]
        trimmed = [piece for i in selected for piece in subtract(faces[i])]
        added = additions.pop(kind)
        changed = np.concatenate((np.delete(faces, selected, 0), np.asarray(trimmed), added))
        # Repartitioning long host faces could create duplicate page IDs.
        cm = np.rint((changed-[tx*32,0,tz*32])*100)
        cm = cm[np.any(np.cross(cm[:,1]-cm[:,0],cm[:,2]-cm[:,0]),1)]
        if kind.endswith('-floor'):
            down = np.cross(cm[:,1]-cm[:,0],cm[:,2]-cm[:,0])[:,1] < 0
            cm[down] = cm[down,::-1]
        assert np.max(np.abs(cm)) <= 32766
        row[3] = len(cm)
        row[7] = max(row[7], int(np.ceil(added[:,:,2].max())))
        chunks.append(cm.astype('<i2').view('u1').reshape(-1,18).T.tobytes())
    assert start == len(binary_in) and not additions
    h['models']['qilin37'] = sha
    host = next(p for p in h['placements'] if p['asset']=='qilin37')
    host['sha256'] = sha
    # Door 154: only the tread tops and main walls were already retired.
    # Its risers, base and toe are still visible through the open doorway.
    # Address exactly their 82 source faces. The kerb adjacent to the east
    # wall and door 155 at the inner court must remain unchanged.
    def block(page, chunk):
        return next(r for r in host['render'] if r['page']==page and r['chunk']==chunk)
    old = block('47ed0821e176284e', 13)
    assert old['drop'] == [[80,2],[98,2],[104,2],[110,2],[116,36]]
    old['drop'] = [[0,2],[50,102]]
    block('4a714013f945cea4', 6)['drop'].insert(1, [1969,10])
    host['render'].append(dict(page='707c2c54c5c10f53', chunk=23, fragment=285, faces=26,
                               drop=[[14,12]], lower=[]))
    old = next(r for r in host['physical'] if r['id']=='surface.wall-ground.26.-9')
    assert old['faces'] == 52 and old['drop'] == [[0,4]]
    old['drop'] = [[0,28]]  # three original riser foundations, preserve 28..51 (north door)
    return binary(h, b''.join(chunks))
