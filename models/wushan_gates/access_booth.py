# SPDX-License-Identifier: GPL-3.0-only
"""Outward-swinging booth doors. Hardware dimensions and handing are inferred."""


def add_door(g, pos, ang, u0, u1, a, b, side):
    """Fit the existing panelwall opening in metres, with north-side hinges.

    pos uses increasing u along the wall and positive v outside the booth.
    Local t runs from the hinge axis toward the latch on either wall.
    All geometry is authored closed in world coordinates.
    """
    hand = {"West": 1, "East": -1}[side]
    leaf = "Leaf" + side
    jamb = "DoorJamb"
    hinge = u0 + 0.057 if hand == 1 else u1 - 0.057
    axis = 0.020
    # The existing jamb and horizontal rails intrude 56 and 56.5 mm.
    # Leave room for the leading inside corner as the door begins to turn.
    left, right = 0.004, u1 - u0 - 0.057 - 0.063
    bottom, top = a + 0.063, b - 0.062
    mid = -0.021
    panel, sash, seal = "e_white_steel", "e_sash", "e_rubber"
    alu, steel = "e_alu", "e_steel"

    def p(t, v, z):
        return pos(hinge + hand * t, v, z)

    def rect(mat, t0, t1, v0, v1, z0, z1, part=leaf):
        g.box(
            part, mat, p((t0 + t1) / 2, (v0 + v1) / 2, (z0 + z1) / 2), (t1 - t0, v1 - v0, z1 - z0), ang
        )

    def tube(mat, start, end, r, n=12, part=leaf):
        g.rod(part, mat, p(*start), p(*end), r, n)

    def rim(mat, x0, x1, z0, z1, v0, v1, w):
        for x in (x0, x1 - w):
            rect(mat, x, x + w, v0, v1, z0, z1)
        for z in (z0, z1 - w):
            rect(mat, x0 + w, x1 - w, v0, v1, z, z + w)

    if not hasattr(g, "joints"):
        g.joints = {}
    g.joints[leaf] = (p(0, axis, bottom), "Z", -100.0 * hand, "booth", 0.0)

    # Full-depth stiles, top/bottom rails and lock rail. The glass and
    # recessed lower panel sit inside separate apertures, with glazing beads
    # visible from both sides. The bottom sweep clears the existing threshold.
    x0, x1 = left + 0.088, right - 0.108
    sill, rail, head = bottom + 0.146, a + 0.740, top - 0.107
    for lo, hi in ((left, x0), (x1, right)):
        rect(panel, lo, hi, mid - 0.024, mid + 0.024, bottom, top)
    for lo, hi in ((bottom, sill), (rail - 0.101, rail), (head, top)):
        rect(panel, x0, x1, mid - 0.024, mid + 0.024, lo, hi)
    rect(panel, x0 + 0.005, x1 - 0.005, mid - 0.012, mid + 0.012, sill + 0.005, rail - 0.106)
    rim(sash, x0, x1, sill, rail - 0.101, mid - 0.014, mid + 0.014, 0.006)
    rim(alu, x0 + 0.006, x1 - 0.006, sill + 0.006, rail - 0.107, mid - 0.017, mid + 0.017, 0.012)
    rim(panel, x0, x1, rail, head, mid - 0.020, mid + 0.020, 0.014)
    rim(seal, x0 + 0.014, x1 - 0.014, rail + 0.014, head - 0.014, mid - 0.012, mid + 0.012, 0.008)
    rect("glass_e_pane2", x0 + 0.022, x1 - 0.022, mid - 0.005, mid + 0.005, rail + 0.022, head - 0.022)
    rect(seal, left + 0.006, right - 0.006, mid - 0.008, mid + 0.008, bottom - 0.002, bottom)

    # Brushed kick plates with small fasteners, lever roses, lock and
    # interior thumbturn. Duplicating only the hardware keeps a single pane.
    lock, grip = a + 1.00, a + 1.100
    t = right - 0.054
    for s in (1, -1):

        def face(d):
            return mid + s * (0.024 + d)

        def stud(mat, x, z, d0, d1, r, n=12):
            tube(mat, (x, face(d0), z), (x, face(d1), z), r, n)

        v0, v1 = sorted((face(0), face(0.003)))
        rect(alu, left + 0.012, right - 0.012, v0, v1, bottom + 0.017, sill - 0.018)
        for x in (left + 0.026, right - 0.026):
            for z in (bottom + 0.031, sill - 0.032):
                stud(steel, x, z, 0.003, 0.0045, 0.0035, 8)
        for z in (grip, lock):
            stud(seal, t, z, 0, 0.0025, 0.029, 20)
            stud(alu, t, z, 0.0025, 0.008, 0.027, 20)
            for x in (t - 0.020, t + 0.020):
                stud(sash, x, z, 0.008, 0.0092, 0.0025, 8)
        stud(sash, t, grip, 0.008, 0.011, 0.016, 16)
        stud(steel, t, grip, 0.011, 0.054, 0.013, 16)
        tube(steel, (t + 0.010, face(0.054), grip), (t - 0.123, face(0.054), grip), 0.012, 16)
        stud(steel, t - 0.113, grip, 0.032, 0.054, 0.010)
        stud(sash, t, lock, 0.008, 0.011, 0.015, 16)
        stud(steel, t, lock, 0.011, 0.015, 0.011, 16)
        if s > 0:
            rect(seal, t - 0.0015, t + 0.0015, face(0.015), face(0.016), lock - 0.007, lock + 0.006)
        else:
            rect(alu, t - 0.017, t + 0.017, face(0.030), face(0.015), lock - 0.005, lock + 0.005)

    # Fixed strike faces the moving edge; its recess is dark, without
    # modelling a permanently extended bolt that would obstruct rotation.
    q = right + 0.007
    rect(alu, q - 0.0015, q, -0.048, 0.003, lock - 0.032, grip + 0.032, jamb)
    for z in (lock, grip):
        rect(sash, q - 0.002, q - 0.0015, -0.030, -0.012, z - 0.013, z + 0.013, jamb)
        rect(steel, right, right + 0.001, -0.033, -0.009, z - 0.016, z + 0.016)

    # Three surface hinges. The stationary lower/upper sections of each
    # barrel and the moving middle knuckle share exactly the same Z axis.
    for z in (bottom + 0.205, (bottom + top) / 2, top - 0.205):
        rect(alu, -0.037, -0.019, 0.009, 0.013, z - 0.058, z + 0.058, jamb)
        rect(steel, 0.012, 0.051, 0.003, 0.007, z - 0.058, z + 0.058)
        for dz in (-0.043, 0.043):
            for part, x, v in ((jamb, -0.028, 0.013), (leaf, 0.038, 0.007)):
                tube(sash, (x, v, z + dz), (x, v + 0.002, z + dz), 0.0036, 8, part)
        for lo, hi in ((z - 0.059, z - 0.028), (z + 0.028, z + 0.059)):
            rect(alu, -0.032, -0.004, 0.013, axis, lo + 0.002, hi - 0.002, jamb)
            tube(steel, (0, axis, lo), (0, axis, hi), 0.009, 16, jamb)
        # Exposed pin shoulders between the rotating and fixed sections.
        for dz in (-1, 1):
            tube(steel, (0, axis, z + dz * 0.028), (0, axis, z + dz * 0.0262), 0.0065, 12, jamb)
        rect(steel, 0.004, 0.021, 0.007, axis, z - 0.024, z + 0.024)
        tube(alu, (0, axis, z - 0.026), (0, axis, z + 0.026), 0.009, 16)
        tube(steel, (0, axis, z + 0.059), (0, axis, z + 0.062), 0.008, 12, jamb)
