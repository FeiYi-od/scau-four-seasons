# SPDX-License-Identifier: GPL-3.0-only
"""Recheck one physical feature in a single SIMPLE_RADIAL camera sequence.

Use views = raw["poses"] or local_views(registration_record). Pixel marks
are keyed by frame name. For example, with marks = {"f0042": (921, 498), ...},

    for group in blocks(views, marks):
        if len(group) >= 3:
            report = check_track(views, group)

Catch ValueError per group. Results use the input camera coordinates only.
A small reprojection error alone does not validate the scale or feature.
"""
import math
import numpy as np


def local_views(record):
    """Use the original local poses even if the record also has world matrices."""
    if record["camera_model"] != "SIMPLE_RADIAL":
        raise ValueError("Expected SIMPLE_RADIAL")
    f, cx, cy, k1 = record["intrinsics"]
    return {p["id"]: dict(frame=int(p["id"][1:-4]), C=p["center_local"],
                          R_w2c=np.diag([1., -1., -1.]) @ np.array(p["basis_local"]).T,
                          model="SIMPLE_RADIAL", f_px=f, cx=cx, cy=cy, k1=k1)
            for p in record["cameras"]}


def blocks(views, observations, step=1, max_gap=6):
    """Split marks at missing cameras, component boundaries and long gaps.

    step is the actual sampling interval in frame IDs, e.g. 2 for even IDs.
    Unposed marks are skipped. check_track instead rejects an incomplete group.
    """
    if not isinstance(step, int) or step < 1 or max_gap < step:
        raise ValueError("Invalid frame spacing")

    def key(name):
        q = views[name]
        return q.get("component"), int(q["frame"])

    available = {key(name) for name in views}
    group = {}
    for name in sorted(views.keys() & observations.keys(), key=lambda k: key(k)[1]):
        component, i = key(name)
        if group:
            gap = i - previous
            if (component != last or not 0 < gap <= max_gap or gap % step
                    or any((component, j) not in available for j in range(previous + step, i, step))):
                yield group
                group = {}
        group[name] = observations[name]
        previous, last = i, component
    if group:
        yield group


def _ray(q, uv):
    if q.get("model", "SIMPLE_RADIAL") != "SIMPLE_RADIAL" or q["f_px"] <= 0:
        raise ValueError("Invalid lens")
    rotation = np.asarray(q["R_w2c"], dtype=float)
    if (rotation.shape != (3, 3) or not np.isfinite(rotation).all()
            or not np.isfinite([q[t] for t in ("cx", "cy", "f_px", "k1")]).all()
            or not np.allclose(rotation @ rotation.T, np.eye(3), atol=1e-5, rtol=0)
            or np.linalg.det(rotation) <= 0):
        raise ValueError("Invalid camera geometry")
    a = (np.asarray(uv, dtype=float) - [q["cx"], q["cy"]]) / q["f_px"]
    # Invert rd = r + k1*r^3 on its increasing branch.
    rd = r = float(np.linalg.norm(a))
    k = q["k1"]
    if k < 0 and rd >= 2 / (3 * math.sqrt(-3 * k)):
        raise ValueError("Pixel outside invertible radial model")
    for _ in range(24):
        residual = r * (1 + k * r*r) - rd
        if abs(residual) < 1e-12:
            break
        r -= residual / (1 + 3 * k * r*r)
    else:
        raise ValueError("Radial inversion failed")
    d = np.r_[a / (1 + k * r*r), 1.] @ rotation
    return d / np.linalg.norm(d)


def project(q, point):
    """Project in the original distorted image, with positive depth required."""
    v = np.asarray(q["R_w2c"]) @ (np.asarray(point) - q["C"])
    if not np.isfinite(v).all() or v[2] <= 0:
        raise ValueError("Point behind camera")
    a = v[:2] / v[2]
    distortion = q["k1"] * (a @ a)
    if 1 + 3 * distortion <= 0:
        raise ValueError("Projection outside invertible radial model")
    return q["f_px"] * (1 + distortion) * a + [q["cx"], q["cy"]]


def _fit(centers, rays, forward, huber):
    """Huber-weighted least-squares distance to viewing lines."""
    angle = math.degrees(math.acos(float(np.clip(np.abs(rays @ rays.T).min(), 0., 1.))))
    if angle < 1e-3:
        raise ValueError("Parallel viewing lines")
    planes = np.eye(3) - rays[:, :, None] * rays[:, None, :]
    rhs = np.einsum("ijk,ik->ij", planes, centers)
    weights = np.ones(len(centers))
    for _ in range(5):
        lhs = np.einsum("i,ijk->jk", weights, planes)
        if np.linalg.cond(lhs) > 1e10:
            raise ValueError("Ill-conditioned intersection")
        point = np.linalg.solve(lhs, weights @ rhs)
        distances = np.linalg.norm(planes @ point - rhs, axis=1)
        weights = huber / np.maximum(huber, distances)
    if np.any(np.sum((point - centers) * forward, axis=1) <= 0):
        raise ValueError("Intersection behind camera")
    return point, angle


def check_track(views, observations, middle=None, *, step=1, max_gap=6, huber_local=.06):
    """Hold out the middle mark, then measure sensitivity to every omission.

    huber_local is a distance in the solve's native units. Set it for the
    solve's scale. Its default reproduces the original survey procedure.
    """
    if not math.isfinite(huber_local) or huber_local <= 0:
        raise ValueError("Invalid Huber distance")
    groups = list(blocks(views, observations, step, max_gap))
    if len(groups) != 1 or len(groups[0]) != len(observations):
        raise ValueError("Missing poses or discontinuous track")
    names = list(groups[0])
    n = len(names)
    middle = names[n // 2] if middle is None else middle
    if n < 3 or middle not in names[1:-1]:
        raise ValueError("Need observations before and after the held-out frame")
    cameras = [views[name] for name in names]
    centers = np.array([q["C"] for q in cameras], dtype=float)
    pixels = np.array(list(groups[0].values()), dtype=float)
    if (centers.shape != (n, 3) or pixels.shape != (n, 2)
            or not np.isfinite(centers).all() or not np.isfinite(pixels).all()):
        raise ValueError("Invalid camera centers or pixels")
    rays = np.array([_ray(q, uv) for q, uv in zip(cameras, pixels)])
    forward = np.array([q["R_w2c"][2] for q in cameras])
    point, angle = _fit(centers, rays, forward, huber_local)
    delta = np.array([project(q, point) for q in cameras]) - pixels
    errors, drifts = [], []
    for i, name in enumerate(names):
        keep = np.arange(n) != i
        test, span = _fit(centers[keep], rays[keep], forward[keep], huber_local)
        prediction = project(cameras[i], test)
        diff = prediction - pixels[i]
        errors.append(float(np.linalg.norm(diff)))
        drifts.append(float(np.linalg.norm(test - point)))
        if name == middle:
            blind = dict(frame=name, point_local=test.tolist(), angle_deg=span,
                         predicted_px=prediction.tolist(), delta_px=diff.tolist(),
                         error_px=errors[-1])
    return dict(frames=names, point_local=point.tolist(), angle_deg=angle, blind=blind,
                median_error_px=float(np.median(np.linalg.norm(delta, axis=1))),
                median_delta_px=np.median(delta, axis=0).tolist(),
                loo_worst_frame=names[errors.index(max(errors))],
                loo_max_drift_frame=names[drifts.index(max(drifts))],
                loo_max_error_px=max(errors), loo_max_drift_local=max(drifts))
