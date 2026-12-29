# SPDX-License-Identifier: GPL-3.0-only
"""HS-031 south entrance. Run after the source's signed coplanar.resolve().

The camera survey W04K-one (f0516..0526) puts the blue disc at
(-814.4564, 7.8954, -175.6651) and the third-floor centre at
(-814.5889, 12.7785, -178.9977). These are independent fits to four
shared views each, not parcel coordinates. The adjacent west window
confirms the facade plane. Keep the two wings, roof and cadastral pose.

All dimensions below are in the existing GLB's local metres. The placement
of the central doorway and name panels follows the measured axes. Outer
jamb spacing, transom height and the transition onto the installed terrain
are fits to the existing construction, not additional surveyed points.
"""
from dataclasses import replace

import numpy as np

from . import hs031
from .source import require

# Origin and yaw are part of the survey registration, in world metres/degrees.
POSE = (-854.958, 3.87, -180.124, -1.618911742)
AXIS, UPPER = 40.6114, 40.3848
RISE, EXTEND = .4754, .6529
LEFT, RIGHT = 34.10, 46.40


def _door(x):
    # Leave the opening, the two granite piers and the central stair full size.
    return np.interp(x, [20.4, 20.95, 24.15, 29.4, 33.45, 34.25],
                     [LEFT-.55, LEFT, AXIS-2.925, AXIS+2.325, RIGHT, RIGHT+.80])


def _bays(x, west):
    # Three bays each side of the expansion joint. The outer half-mullion
    # stays with its neighbouring fourth window on each side.
    if west:
        return np.interp(x, [20.73, 21.17, 24.23, 24.67, 27.075, 29.48, 29.92, 32.98],
                         [34.10, 34.32, 37.42, 37.86, UPPER, 42.91, 43.35, 46.18])
    return np.interp(x, [34.10, 34.32, 46.18], [20.73, 21.17, 32.98])


def _relocate(source, item, cuts):
    """Move intact primitives with their own UVs, including clipped corners."""
    key = item.key
    p = item.position.copy()
    old = item.position

    def faces(start, end):
        groups = [source.faces[start:end].ravel()]
        # resolve() appends interpolated vertices and reindexes faces. Its
        # provenance records refer to the uncut source face numbers.
        for parent, first, count, *_ in cuts:
            if start <= parent < end:
                groups.append(item.faces[first:first+count].ravel())
        return np.unique(np.concatenate(groups))

    def move(idx, offset):
        p[idx] = old[idx] + offset

    def box(start, x, y, z):
        idx = faces(start, start+12)
        a = old[idx]
        require(np.all(np.ptp(a, axis=0) > 0), "HS-031 solid lost its extent")
        p[idx] = np.where(a == a.min(0), [x[0], y[0], z[0]], [x[1], y[1], z[1]])

    def portal(idx):
        p[idx, 0] = _door(old[idx, 0])
        # Raise only the lintel and transom. Preserve door leaves and handles.
        y = old[idx, 1]
        p[idx, 1] = y + RISE*np.clip((y-2.65)/.54, 0., 1.)

    def window(idx, west):
        p[idx, 0] = _bays(old[idx, 0], west)
        # Existing east and west rooflines differ by 20 cm.
        y = old[idx, 1]
        p[idx, 1] = y + np.maximum(y-15.98, 0.) * (-.20/2.22 if west else .20/2.02)

    if item.node == 0:
        # Move every bracket, casing and grille as a rigid unit. Keep the
        # double-height units clear of the new opening, and the four single
        # outdoor units above the name panels in the observed row.
        single, double = ((48, 48), (72, 132), (44, 88))[item.primitive]
        for i in range(10, 25):
            start = min(i, 19)*single + max(i-19, 0)*double
            idx = faces(start, start+(single if i < 19 else double))
            if i < 19:
                dx = (13.31, 13.31, 13.31, 12.92, 12.62, 12.32, 12.02, 12.99, 12.99)[i-10]
                move(idx, [dx, .45 if i <= 12 else (.44 if 13 <= i <= 16 else 0.), 0.])
            else:
                move(idx, [-13.16, 0., 0.])
    elif key == "1.0":
        # Close the former recess. The east core now stops at the back of
        # a real foyer; no wall or window glass across the entrance.
        box(12, (-11.683, 33.49), (-4.75, 18.45), (-4.50, -.55))
        box(24, (33.81, RIGHT), (3.85, 18.25), (-10.72, -.55))
        box(36, (RIGHT, 62.066), (-4.75, 18.25), (-10.72, -.55))
        idx = faces(900, 936)
        p[idx, 0] = np.interp(old[idx, 0], [34.1, 34.32, 46.18], [20.73, 21.17, 33.2])
        idx = faces(936, 948)
        p[idx, 0] = np.interp(old[idx, 0], [46.18, 46.62], [RIGHT, 46.62])
        for floor in range(4):
            a, b = 384+156*floor, 1044+144*floor
            window(faces(a, a+36), True)
            window(faces(b, b+36), False)
        portal(faces(1644, 1668))
        move(faces(1668, 1708), [UPPER-27.075, .15, 0.])
        portal(faces(1708, 1738))
    elif key == "1.1":
        box(0, (33.81, RIGHT), (-4.75, -.02), (-10.72, -.55))
        idx = faces(24, 36)
        portal(idx)
        p[idx, 2] += np.where(old[idx, 2] > 0., EXTEND, 0.)
    elif key == "1.2":
        box(264, (LEFT, RIGHT), (3.20+RISE, 3.85), (-4.5, -.25))
    elif key == "1.3":
        box(276, (33.81, RIGHT), (-.02, 3.85), (-10.72, -4.50))
        # Where the author omitted curtains, the bay has a dark backing.
        for start in (156, 204):
            window(faces(start, start+12), True)
        window(faces(240, 252), False)
    elif key in ("1.4", "1.5", "1.8", "1.9"):
        # Glass, profiles, curtain backing and security grilles.
        a, b = {4: (828, 864), 5: (6600, 6888), 8: (612, 648), 9: (4008, 4872)}[item.primitive]
        idx = faces(a, b)
        p[idx, 0] = np.interp(old[idx, 0], [34.1, 34.32, 46.18], [20.73, 21.17, 33.2])
        if key == "1.4":
            portal(faces(1488, 1620))
        elif key == "1.5":
            portal(faces(11880, 11976))
        x, y, z = old.T
        front = (y > 4.9) & (z > -.53) & (z < -.08)
        window(front & (x > 21.15) & (x < 33.), True)
        window(front & (x > 34.3) & (x < 46.19), False)
    elif key in ("1.6", "1.7"):
        # Re-seat both split sill runs; the full-width bands stay in place.
        a, b = faces(12, 24), faces(72, 84) if key == "1.6" else faces(120, 132)
        p[a, 0] = np.where(old[a, 0] > 20., 33.2, old[a, 0])
        p[b, 0] = np.where(old[b, 0] < 34., 46.18, old[b, 0])
    elif key == "1.10":
        idx = faces(0, 12)
        portal(idx)
        p[idx, 2] += np.where(old[idx, 2] > 0., EXTEND, 0.)
        move(faces(12, 36), [AXIS-27.075, 0., 0.])
    elif key == "1.11":
        move(slice(None), [AXIS-27.075, RISE, EXTEND])
    elif key == "1.13":
        box(0, (LEFT, RIGHT-.04), (-.20, 0.), (-4.50, .55))
    elif key == "1.15":
        move(slice(None), [AXIS-27.075, 0., 0.])
    elif item.node == 1 and 16 <= item.primitive <= 19:
        move(slice(None), [UPPER-27.075, .15, 0.])
    elif item.node == 1 and 12 <= item.primitive <= 22:
        portal(slice(None))
    elif item.node == 3:
        p[:, 0] = _door(old[:, 0])
    else:
        return item
    uv = item.uv
    if key in ("1.0", "1.1", "1.2", "1.3", "1.6", "1.7", "1.10"):
        # Keep the original stone tiling density when extending a sill or
        # filling a former recess. Leave the authored sign and badge UVs alone.
        dx, dy, dz = (p-old).T
        a = np.argmax(np.abs(item.normal), axis=1)
        scale = np.full(len(p), .35 if key == "1.6" else .32)
        if key == "1.0":
            scale[faces(84, 1620)] = .35
        elif key == "1.10":
            scale[faces(0, 12)] = .30
        uv = uv + np.column_stack((np.where(a == 0, -dz, dx), np.where(a == 1, dz, -dy)))*scale[:, None]
    return replace(item, position=p, uv=uv)

# Way 884012014.0 is a 5 m service lane. Its north verge in this local
# frame runs from z=4.499 at LEFT to 4.326 at the far stair cheek. Turn the
# pedestrian descent west outside this interval, leaving the lane at grade.
INSET = .58
BACK, FRONT = 3.70-INSET, 4.24
TOE, RUN, TURN = 26.48, 27.72, 33.55
PATH_Z = (BACK+FRONT)/2


def _landing(item, ground):
    from .facade import face_normals

    # The lower lip follows the live ground; the stair landing remains at
    # the surveyed seven-riser elevation. Do not span the road to the statue.
    xs = np.array([TOE, 27.075, RUN, 29., 30.5, 32., TURN, LEFT, AXIS, RIGHT])
    zs = np.array([BACK, PATH_Z, FRONT])
    x, z = np.meshgrid(xs, zs)
    bed = ground.bed(np.c_[x.ravel(), z.ravel()]).reshape(x.shape)
    foot = bed[:, :3]+.035
    y = np.full_like(x, -1.05)
    y[:, :3] = foot
    y[:, 3:6] = foot[:, -1:] + (-1.05-foot[:, -1:])*(xs[3:6]-RUN)/(TURN-RUN)
    require(np.all(y > bed) and np.max(abs(np.diff(y)/np.diff(xs))) < .40,
            "HS-031 landing requires a new terrain survey")
    xyz = np.stack([x, y, z], -1)
    bottom = xyz.copy()
    bottom[:, :, 1] = bed-.15
    panels = []

    def panel(a, b, c, d):
        panels.extend(([a, b, c], [a, c, d]))

    for j in range(len(xs)-1):
        for i in range(len(zs)-1):
            panel(xyz[i, j], xyz[i+1, j], xyz[i+1, j+1], xyz[i, j+1])
        panel(xyz[-1, j], bottom[-1, j], bottom[-1, j+1], xyz[-1, j+1])
        if xs[j] < TURN:
            panel(xyz[0, j+1], bottom[0, j+1], bottom[0, j], xyz[0, j])
    for i in range(len(zs)-1):
        panel(xyz[i, 0], bottom[i, 0], bottom[i+1, 0], xyz[i+1, 0])
    # Underlap only the 32 mm tread overhang, as in the source.
    a, b = xyz[0, -3], xyz[0, -1]
    panel(a-[0, 0, .032], a, b, b-[0, 0, .032])
    platform = item.triangles[:12].copy()
    platform[:, :, 2] = np.minimum(platform[:, :, 2], 1.25-INSET)
    t = np.concatenate([platform, panels])
    return replace(item, position=t.reshape(-1, 3),
                   faces=np.arange(t.size//3, dtype=np.int32).reshape(-1, 3),
                   normal=face_normals(t, item.key).reshape(-1, 3),
                   uv=hs031.uv(3, 0, t).reshape(-1, 2))


def _access(spec, ground):
    # One route description for the packer and the engine movement witness.
    data = spec["portalSurvey"]
    require(set(data) == {"approach", "look", "arrival", "stops", "tracks", "note"},
            "Unexpected HS-031 survey fields")
    x, offset, z = data["arrival"]
    require(z == PATH_Z and data["approach"][0] == data["look"][0] == AXIS and
            np.allclose(data["stops"][0], [x, ground.bed([x, z])[0]+offset, z], atol=.01),
            "Review the HS-031 landing and approach")
    treads = [[AXIS, y, round(z-INSET, 4)] for _, y, z in spec["stops"][3:10]]
    require(data["stops"][3:10] == treads, "HS-031 tread witnesses changed")
    return {**spec, **data}


def calibrate(original, keep, edits, spec, ground):
    """Return new contact parts, display parts and site data. Inputs are retained.

    Call after resolve() on the unmodified HS-031 assembly. The old site spec
    and signed source remain usable for a direct before/after comparison.
    """
    require(spec["id"] == "HS-031" and spec["glb"]["sha256"] == hs031.SOURCE and
            tuple(spec["pose"]) == POSE and spec["arrival"] == [27.075, .035, 9.5] and
            edits.get("seal") == spec["coplanar"]["seal"] and
            set(original) == {p.key for p in keep}, "HS-031 registration changed")
    centre = original["1.11"].position
    require(np.allclose((centre.min(0)+centre.max(0))*.5, [27.075, 3.55, 2.66], atol=1e-5),
            "HS-031 portal already fitted or wrong source")
    contact, display = {}, []
    for part in keep:
        raw = original[part.key]
        updated = _relocate(raw, raw, ())
        if part.key == "3.0":
            updated = _landing(updated, ground)
        elif part.node == 3:
            p = updated.position
            if part.primitive in (1, 2):
                p[:, 2] -= INSET
            else:
                p[:, 2] = np.minimum(p[:, 2], np.where(p[:, 0] < AXIS, BACK, FRONT))
        contact[part.key] = updated
        if part is not raw:
            cuts = edits["parts"][part.key]["faces"]
            updated = _relocate(raw, part, cuts)
        display.append(updated)
    return contact, display, _access(spec, ground)
