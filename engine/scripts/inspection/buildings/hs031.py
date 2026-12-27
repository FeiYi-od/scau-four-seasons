# SPDX-License-Identifier: GPL-3.0-only
"""HS-031 / job16. Apply once after node transforms, before parcel placement.
UV contract: uv(node, primitive, repair(...)) or keep original face order when None.
The surveyed forecourt is part of the building. The public road and outer steps
are separate, live assets. No support or carving is requested outside the rim.
"""
import numpy as np

SOURCE = "b8582307b10a9fa254326ba785612cf68c967b0f8bfd53e1e206644d57d215bc"
SURVEY = "410842e46116d4e7b399d6fb079ff89e648e95cab20c92b3a985082e0996f172"
COUNTS = (132, 348, 348, 132, 12, 12, 12, 34, 2, 2240, 36, 36, 24)
# WorldGLB [X,Z]. The original first tread and the portico finish on either
# side of the lower landing. Leave the live 5 m road past the right-hand edge.
XS = (20.95, 21.50, 22.20, 24.45, 25.48, 26.29, 27.72)
ZS = (3.668, 4.38, 9.05, 9.96)
# Ground in the 1 m capture, relative to the +3.87 m foyer. The lower rows
# are 35 mm above this, the first two rows keep the author's -1.05 m landing.
BED = (
    (-1.307019, -1.478013, -1.724658, -2.386158, -2.554171, -2.604468, -2.644635),
    (-1.492506, -1.659678, -1.906323, -2.475028, -2.606343, -2.648850, -2.669444),
    (-2.375090, -2.446090, -2.533356, -2.727789, -2.771056, -2.764319, -2.748154),
    (-2.500446, -2.539195, -2.615039, -2.770027, -2.797011, -2.789715, -2.774487),
)

def _landing():
    x, z = np.meshgrid(XS, ZS)
    bed = np.r_[np.ravel(BED), -2.626001, -2.640436]
    x, z = np.r_[x.ravel(), 33.45, 33.45], np.r_[z.ravel(), ZS[:2]]
    y = np.where(z >= ZS[2], bed + .035, -1.05)
    xyz = np.column_stack((x, y, z))
    ids = np.arange(28).reshape(4, 7)
    cells = ids[:-1, :-1].reshape(-1, 1) + [0, 1, 8, 7]
    cells = np.vstack((cells, [6, 28, 29, 13]))
    faces = cells[:, [[0, 2, 1], [0, 3, 2]]].reshape(-1, 3)
    edges = {}
    for face in faces:
        for i, j in zip(face, np.roll(face, -1)):
            if (j, i) in edges:
                del edges[j, i]
            else:
                edges[i, j] = None
    # One-sided walls at exposed boundaries only. The first row backs onto
    # the kickboard, the two outer ends already touch the portico cheeks.
    foot = xyz.copy()
    foot[:, 1] = bed - .15
    sides = []
    for i, j in edges:
        if z[i] == z[j] == ZS[0]:
            continue
        if x[i] == x[j] and max(z[i], z[j]) == ZS[1]:
            continue
        sides.extend([[xyz[j], xyz[i], foot[i]], [xyz[j], foot[i], foot[j]]])
    return np.concatenate((xyz[faces], sides))

def repair(node: int, primitive: int, triangles: np.ndarray) -> np.ndarray:
    if node != 3:
        return triangles
    if not (0 <= primitive < len(COUNTS)) or triangles.shape != (COUNTS[primitive], 3, 3):
        raise ValueError("HS-031 forecourt primitive changed")
    if primitive > 3:
        return triangles[:0]
    out = triangles[:(12, 84, 84, 24)[primitive]].copy()
    z = out[:, :, 2]
    end = (2.65, 5.068, 5.10, 5.25)[primitive]
    if abs(float(z.max()) - end) > .0001:
        raise ValueError("HS-031 stair end changed")
    if primitive == 0:
        if not np.allclose(triangles[12:24].max((0, 1)), [36.4, -1.05, 23.5]):
            raise ValueError("HS-031 plaza datum changed")
        z[np.isclose(z, .50)] = .55
        z[np.isclose(z, end)] = 1.25
        return np.concatenate((out, _landing().astype(out.dtype)))
    if primitive == 3:
        z[np.isclose(z, end)] = ZS[1]
    else:
        z -= 1.40
    return out

def uv(node: int, primitive: int, triangles: np.ndarray):
    """Per-corner glTF TEXCOORD_0; None means preserve the original UVs.
    Consume the repaired worldGLB coordinates, not the rotated campus mesh.
    """
    if node != 3 or primitive not in (0, 1, 2, 3):
        return None
    n = np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])
    axis = np.argmax(np.abs(n), axis=1)[:, None]
    x, y, z = np.moveaxis(triangles, -1, 0)
    if primitive in (1, 2):
        z = z + 1.40  # keep the original 35 cm treads in phase
    scale = .4 if primitive == 3 else .5
    u = np.where(axis == 0, -z, x) * scale
    v = 1 + np.where(axis == 1, z, -y) * scale
    return np.stack((u, v), axis=-1)
