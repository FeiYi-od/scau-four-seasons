# SPDX-License-Identifier: GPL-3.0-only
"""Audit travel-relative road halves without editing camera positions.

Use raw engine poses (X east, Y up, Z south), one surveyed road record and
two tracks of opposite, stationary curb points from the same cross-section.
Each track maps frame names to original (u, v) pixels. Pass just one continuous
approach. A disagreement is a review candidate, never a commanded lane shift.
"""
import math
import numpy as np

if __package__:
    from .triangulation import _ray, check_track
else:
    from triangulation import _ray, check_track


def _xz(point):
    return np.asarray(point, dtype=float)[[0, 2]]


def _unit(v):
    length = np.linalg.norm(v)
    if not math.isfinite(length) or length < 1e-6:
        raise ValueError("Stationary or invalid trajectory")
    return v / length


def _travel(before, now, after):
    # In this engine eastbound travel has south on its right. The camera
    # optical axis can look at a building and is not the travel direction.
    centers = [_xz(q["C"]) for q in (before, now, after)]
    a, b = np.diff(centers, axis=0)
    if _unit(a) @ _unit(b) < math.cos(math.radians(15)):
        raise ValueError("Turning or reversing")
    forward = _unit(a + b)
    return forward, np.array([-forward[1], forward[0]])


def _road_fraction(road, center, forward):
    """Measure between the two road edges, independent of road digitizing order."""
    path = np.asarray(road["path"], dtype=float)[:, [0, 2]]
    segments = np.diff(path, axis=0)
    lengths2 = (segments ** 2).sum(axis=1)
    t = np.clip(((center - path[:-1]) * segments).sum(axis=1)
                / np.maximum(lengths2, 1e-12), 0., 1.)
    delta = center - (path[:-1] + segments * t[:, None])
    i = int(np.argmin((delta ** 2).sum(axis=1)))
    axis = _unit(segments[i])
    if abs(axis @ forward) < math.cos(math.radians(12)) or abs(axis @ delta[i]) > .01:
        raise ValueError("Off road segment or travel crosses road axis")
    if axis @ forward < 0:
        axis = -axis
    normal = np.array([-axis[1], axis[0]])
    width = float(road["width"])
    if not math.isfinite(width) or width <= 0:
        raise ValueError("Invalid road width")
    if "cross" not in road:
        return .5 + float(delta[i] @ normal) / width

    # Use actual sampled curb stations when provided. Do not substitute
    # an arbitrary sidewalk or an outer shoulder for a missing edge.
    offsets = np.asarray(road["offsets"])
    edges = []
    for target in (-width/2, width/2):
        j = int(np.argmin(abs(offsets - target)))
        if abs(offsets[j] - target) > .01:
            raise ValueError("No sampled road edge at half width")
        samples = [road["cross"][k][j] for k in (i, i+1)]
        if any(row[2] is None for row in samples):
            raise ValueError("Unsupported road edge")
        a, b = (np.array([row[1], row[3]]) for row in samples)
        edges.append(float(((1 - t[i])*a + t[i]*b - center) @ normal))
    left, right = sorted(edges)
    if right - left < .9 * width:
        raise ValueError("Unreliable road section")
    return -left / (right - left)


def _fraction(center, forward, right, pair):
    """Lateral fraction from a transverse pair. Left edge is 0 and right is 1."""
    rel = pair - center
    left, edge = rel @ right
    depth = rel @ forward
    width = edge - left
    if width <= 0 or min(depth) <= 0:
        raise ValueError("Reversed edges or section behind the rider")
    if abs(depth[1] - depth[0]) > .3 * width or max(depth) > 4 * width:
        raise ValueError("Oblique or distant section")
    return float(-left / width)


def _image_fraction(camera, forward, right, pixels):
    """Independent per-frame bearing check, assuming a transverse section."""
    rays = np.array([_xz(_ray(camera, p)) for p in pixels])
    ahead = rays @ forward
    if min(ahead) <= 0:
        raise ValueError("Curb not ahead")
    left_slope, right_slope = (rays @ right) / ahead
    if left_slope >= right_slope:
        raise ValueError("Reversed curb bearings")
    return float(-left_slope / (right_slope - left_slope))


def check_side(views, frame, road, left, right, *, margin=.08):
    """Compare a target and its two immediate neighbors. Raise ValueError
    on incomplete evidence. Fractions around the midpoint remain undecided.
    The conflict screen admits some noisy tracks. Check survey limits
    independently before using any result for a geometry change.
    """
    if not 0 < margin < .5 or frame not in views:
        raise ValueError("Invalid margin or missing frame")
    marks = left.keys() | right.keys()
    if not marks <= views.keys():
        raise ValueError("Missing camera")
    ordered = sorted(marks, key=lambda k: views[k]["frame"])
    if frame not in left or frame not in right:
        raise ValueError("Missing target observation")
    i = ordered.index(frame)
    window = ordered[i-1:i+2]
    if len(window) != 3 or not set(window) <= left.keys() & right.keys():
        raise ValueError("Need both visible boundaries before and after target")
    if any(views[k]["frame"] != views[frame]["frame"] + j
           for k, j in zip(window, (-1, 0, 1))):
        raise ValueError("Frame gap")
    ordered_views = [views[k] for k in ordered]
    for field in ("pts", "seconds"):
        if any(a[field] >= b[field] for a, b in zip(ordered_views, ordered_views[1:])):
            raise ValueError("Invalid camera timing")
    if len({q.get("component") for q in ordered_views}) != 1:
        raise ValueError("Mixed reconstruction components")
    tracks = [check_track(views, side, middle=frame) for side in (left, right)]
    if any(len(t["frames"]) < 4 or t["angle_deg"] < 5 or t["blind"]["angle_deg"] < 3
           or t["blind"]["error_px"] > 12 or t["loo_max_error_px"] > 20 for t in tracks):
        raise ValueError("Weak or inconsistent curb tracks")
    # Only the other frames determine the two curb coordinates for the target.
    pair = np.array([_xz(t["blind"]["point_local"]) for t in tracks])
    fitted = np.array([_xz(t["point_local"]) for t in tracks])
    width = np.linalg.norm(pair[1] - pair[0])
    if any(t["loo_max_drift_local"] > .1 * width for t in tracks):
        raise ValueError("Curb uncertainty exceeds a tenth of the cross-section")
    forward, rightward = _travel(*(views[k] for k in window))
    rows = []
    for key in window:
        center = _xz(views[key]["C"])
        observed = _fraction(center, forward, rightward, pair)
        full = _fraction(center, forward, rightward, fitted)
        image = _image_fraction(views[key], forward, rightward, (left[key], right[key]))
        model = _road_fraction(road, center, forward)
        if not all(0 <= f <= 1 for f in (observed, full, image, model)):
            raise ValueError("Outside measured road boundaries")
        rows.append(dict(frame=key, observed=observed, refit=full, image=image, model=model))

    def side(values):
        if min(values) > .5 + margin:
            return "right"
        if max(values) < .5 - margin:
            return "left"
        return "uncertain"

    actual = side([r[k] for r in rows for k in ("observed", "refit", "image")])
    mapped = side([r["model"] for r in rows])
    status = "uncertain" if "uncertain" in (actual, mapped) else (
        "consistent" if actual == mapped else "conflict")
    return dict(frame=frame, road_id=road["id"], status=status,
                observed_side=actual, model_side=mapped, forward_xz=forward.tolist(),
                fractions=rows, road_source="cross" if "cross" in road else "nominal_width",
                blind_error_px=[t["blind"]["error_px"] for t in tracks],
                worst_drift_local=[t["loo_max_drift_local"] for t in tracks],
                worst_error_px=[t["loo_max_error_px"] for t in tracks])
