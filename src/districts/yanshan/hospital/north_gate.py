# SPDX-License-Identifier: GPL-3.0-only
"""Old north gate, estimated from the photo captioned 北门 in
https://www.sohu.com/a/569025005_121124217 . Loaded by garden.py.
The 2022 picture predates the hospital opening. Dimensions are illustrative.
"""

import math
from math import atan2, pi

from hospital_scene import C9, Batch, label


def build():
    from mathutils import Matrix

    # +u points to the viewer's left from outside, +v towards the underpass.
    ang = atan2(0.49, 0.872)
    scale = math.hypot(0.872, 0.49)

    def xyz(u, v, z):
        return -114.45 + 0.872 * u - 0.49 * v, 29.6 + 0.49 * u + 0.872 * v, z

    def block(u, v, z, w, d, h, k):
        batch.box(*xyz(u, v, z), w * scale, d * scale, h, k, ang)

    def post(u, v, z0, z1, r, k):
        batch.rod(xyz(u, v, z0), xyz(u, v, z1), r, k, 12)

    def letters(text, u, v, z, w, h, name):
        # label() faces -Y. Rotate its baked mesh to +v with local X along -u.
        ob = label(text, 0, 0, z, w, h, "seal", 0.005, C9, "SITE_北门 · " + name)
        ob.data.transform(Matrix.Translation(xyz(u, v, 0)) @ Matrix.Rotation(ang + pi, 4, "Z"))
        ob.data.update()

    batch = Batch(C9, "北门 · 翼墙与双柱", 0.008)
    # Outer attachment points (-118.81,27.15), (-110.09,32.05).
    # The side entrance from u=2.50 to u=4.25 stays open.
    for a, b, h in [(-5, -3.86, 2.02), (4.25, 5, 1.94)]:
        u, w = (a + b) / 2, b - a
        block(u, 0, h / 2, w, 0.28, h, "plinth")
        block(u, 0, 0.13, w, 0.34, 0.26, "shadow")
        block(u, 0, h - 0.04, w, 0.36, 0.08, "edge")
        block(u, 0, h - 0.1, w, 0.305, 0.04, "shadow")
    for u, w, d, h in [(-3.46, 0.80, 0.76, 2.85), (2.23, 0.54, 0.58, 2.47)]:
        block(u, 0, h / 2, w, d, h, "granite" if u < 0 else "shadow")
        for i in range(4):
            dz = (h - 0.72) / 4
            block(u, 0, 0.58 + dz * (i + 0.5), w + 0.018, d + 0.018, dz - 0.012, "grill" if u < 0 else "stone2")
        block(u, 0, 0.07, w + 0.07, d + 0.07, 0.14, "granite")
        block(u, 0, 0.56, w + 0.04, d + 0.04, 0.045, "vent")
        block(u, 0, h - 0.1, w + 0.06, d + 0.06, 0.09, "grill")
        block(u, 0, h - 0.025, w + 0.18, d + 0.18, 0.065, "granite")
    block(-3.46, 0.411, 1.63, 0.627, 0.04, 2.055, "steel")
    block(-3.46, 0.436, 1.63, 0.58, 0.016, 2.01, "ivory")
    for u in (-3.72, -3.20):
        for z in (0.666, 2.594):
            batch.rod(xyz(u, 0.444, z), xyz(u, 0.456, z), 0.012, "steel")
    block(2.23, 0.311, 1.88, 0.41, 0.025, 0.355, "steel")
    block(2.23, 0.331, 1.88, 0.383, 0.018, 0.326, "blue")
    block(2.23, 0.342, 1.775, 0.32, 0.007, 0.014, "white")
    batch.build()
    letters("\n".join("华南农业大学"), -3.46, 0.449, 1.787, 0.222, 1.52, "校名竖牌")
    letters("北门", -3.46, 0.449, 0.822, 0.285, 0.126, "门名")

    batch = Batch(C9, "北门 · 对开钢格栅与铰链", 0.003)
    for side in (-1, 1):
        mid = -0.55 + side * 1.242
        for du in (-1.171, 1.171):
            block(mid + du, 0, 1.23, 0.106, 0.116, 2.28, "vent")
        for z, h in [(0.11, 0.065), (0.46, 0.052), (1.16, 0.053), (1.948, 0.055), (2.364, 0.064)]:
            block(mid, 0, z, 2.445, 0.102, h, "vent")
        for z, h in [(0.286, 0.298), (2.154, 0.364)]:
            block(mid, 0, z, 2.25, 0.066, h, "roof")
        for i in range(15):
            block(mid + (i - 7) * 0.142, 0, 1.202, 0.032, 0.042, 1.48, "grill")
        hinge = -0.55 + side * 2.482
        for z in (0.35, 1.19, 2.125):
            block(hinge, 0.047, z, 0.18, 0.084, 0.091, "grill")
            post(hinge, 0.09, z - 0.103, z + 0.103, 0.042, "steel")
        block(-0.55 + side * 0.106, 0.078, 1.16, 0.186, 0.042, 0.114, "grill")
        post(-0.55 + side * 0.113, 0.109, 1.09, 1.235, 0.017, "steel")
    block(-0.55, 0.137, 1.16, 0.318, 0.035, 0.032, "steel")
    batch.build()

    batch = Batch(C9, "北门 · 防撞墩与行人入口", 0.01)
    for u in (-1.96, -0.55, 0.86):
        block(u, 0.876, 0.227, 0.341, 0.365, 0.478, "plinth")
        block(u, 0.876, 0.476, 0.336, 0.36, 0.035, "edge")
    for u in (2.64, 4.11):
        post(u, 0.71, 0, 0.042, 0.115, "granite")
        for z0, z1, k in [
            (0.042, 0.39, "white"),
            (0.39, 0.53, "red"),
            (0.53, 0.65, "white"),
            (0.65, 0.78, "red"),
        ]:
            post(u, 0.71, z0, z1, 0.056, k)
        post(u, 0.71, 0.78, 0.81, 0.061, "steel")
    batch.build()
