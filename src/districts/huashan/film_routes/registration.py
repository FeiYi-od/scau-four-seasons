# SPDX-License-Identifier: GPL-3.0-only
"""Register one independent SIMPLE_RADIAL solve. Requires NumPy.

python -I -B registration.py A.json pose-A/local-2.json local.json
python -I -B registration.py A.json pose-A/local-2.json review.json --controls measured.json

Copy source_id from local.json to the survey JSON. Supply tolerance_m and
points, each with id, local [x,y,z], engine_m [east,up,south] and evidence
(survey reference). Include an elevated landmark to resolve handedness.
All matrices are row-major. Pose columns are right, up, back, position.
"""
import argparse
from fractions import Fraction
from hashlib import sha256
from itertools import combinations
import json
import math
from pathlib import Path
import random

import numpy as np


ENGINE_TO_BLENDER = np.array([[1., 0., 0.], [0., 0., -1.], [0., 1., 0.]])


def _numbers(values, shape):
    a = np.asarray(values, dtype=float)
    if a.shape != shape or not np.isfinite(a).all():
        raise ValueError(f"Expected finite array of shape {shape}")
    return a


def _fit(x, y):
    """Least squares similarity for column vectors y = scale R x + offset."""
    a, b = x - x.mean(axis=0), y - y.mean(axis=0)
    u, s, vt = np.linalg.svd(b.T @ a)
    rotation = u @ vt
    # Rank two cannot distinguish reflection through the measured plane.
    if s[-1] <= s[0] * 1e-8 or np.linalg.det(rotation) < 0:
        return None
    scale = float(s.sum() / np.sum(a * a))
    return scale, rotation, y.mean(axis=0) - scale * rotation @ x.mean(axis=0)


def fit_controls(points, tolerance_m):
    """Deterministic four-point consensus, followed by refitting the inliers."""
    n = len(points)
    if n < 4 or not math.isfinite(tolerance_m) or tolerance_m <= 0:
        raise ValueError("Need four non-coplanar survey points and positive tolerance_m")
    if any(not isinstance(p[k], str) or not p[k].strip()
           for p in points for k in ("id", "evidence")):
        raise ValueError("Missing survey id or evidence")
    x = _numbers([p["local"] for p in points], (n, 3))
    y = _numbers([p["engine_m"] for p in points], (n, 3)) @ ENGINE_TO_BLENDER.T
    if min(len({p["id"] for p in points}), len(np.unique(x, axis=0)),
           len(np.unique(y, axis=0))) < n:
        raise ValueError("Duplicate control")

    def evaluate(fit):
        scale, rotation, offset = fit
        residual = np.linalg.norm(scale * (x @ rotation.T) + offset - y, axis=1)
        return residual, residual <= tolerance_m

    samples = combinations(range(n), 4)
    if math.comb(n, 4) > 512:
        rng = random.Random(0)
        samples = (rng.sample(range(n), 4) for _ in range(512))
    best, mask = (0, 0.), None
    for sample in samples:
        idx = list(sample)
        fit = _fit(x[idx], y[idx])
        if fit is None:
            continue
        errors, keep = evaluate(fit)
        score = (int(keep.sum()), -float(np.sum(errors[keep] ** 2)))
        if score > best:
            best, mask = score, keep

    for _ in range(10):
        if mask is None or mask.sum() < max(4, n // 2 + 1):
            break
        fit = _fit(x[mask], y[mask])
        if fit is None:
            break
        errors, keep = evaluate(fit)
        if np.array_equal(mask, keep):
            scale, rotation, offset = fit
            good = errors[keep]
            return dict(scale_m_per_unit=scale, rotation=rotation.tolist(),
                        offset_m=offset.tolist(), tolerance_m=tolerance_m,
                        inliers=len(good), rmse_m=float(np.sqrt(np.mean(good ** 2))),
                        max_m=float(good.max()), all_max_m=float(errors.max()),
                        controls=[dict(p, inlier=bool(k), residual_m=float(e))
                                  for p, k, e in zip(points, keep, errors)])
        mask = keep
    raise ValueError("Reflected, degenerate or inconsistent survey controls")


def register(manifest, solution, controls=None):
    """Freeze original PTS and camera parameters, without filling gaps."""
    raw, poses = Path(manifest).read_bytes(), Path(solution).read_bytes()
    source_id = sha256(sha256(raw).digest() + sha256(poses).digest()).hexdigest()
    clip, solve = json.loads(raw), json.loads(poses)
    meta = solve["meta"]
    frames = clip["frames"]
    index = {f["id"]: f for f in frames}
    tick = Fraction(clip["time_base"])
    if not frames or len(index) != len(frames) or tick <= 0:
        raise ValueError("Ambiguous frame or invalid time base")
    for key in ("index", "pts"):
        stamps = [f[key] for f in frames]
        if any(type(i) is not int for i in stamps) or stamps != sorted(set(stamps)):
            raise ValueError(f"Missing or non-increasing {key}")
    # Elapsed seconds subtract the stream start. PTS itself need not start at zero.
    first = frames[0]
    if first["index"] < 0 or frames[-1]["index"] >= clip["frame_count"]:
        raise ValueError("Frame index outside source clip")
    if any(not math.isclose(f["t"] - first["t"], float((f["pts"] - first["pts"]) * tick),
                            rel_tol=0, abs_tol=1e-6) for f in frames):
        raise ValueError("Elapsed seconds disagree with source PTS")
    ids = [p["frame"] for p in solve["poses"]]
    if (not ids or len(ids) != meta["registered"] or ids != sorted(set(ids))
            or ids[0] != meta["first"] or ids[-1] != meta["last"]
            or not index.keys() >= set(ids)):
        raise ValueError("Pose group does not match the clip")
    intrinsics = _numbers(meta["intrinsics"], (4,))
    if intrinsics[0] <= 0:
        raise ValueError("Invalid focal length")
    result = dict(source_id=source_id, file=clip["file"], time_base=clip["time_base"],
                  model=meta["model"], group_reprojection_px=meta["error"],
                  camera_model="SIMPLE_RADIAL", intrinsics=intrinsics.tolist(),
                  image_size_px=[720, 1280], intrinsics_order=["f_px", "cx_px", "cy_px", "k1"],
                  basis_columns=["right", "up", "back"],
                  space="local_unscaled", cameras=[])
    if controls is not None:
        if controls["source_id"] != source_id:
            raise ValueError("Controls belong to another clip or solve")
        fit = fit_controls(controls["points"], controls["tolerance_m"])
        result.update(space="blender_east_north_up_m", registration=fit)
        rotation = np.array(fit["rotation"])

    for p in solve["poses"]:
        f = index[p["frame"]]
        center = _numbers(p["center"], (3,))
        basis = _numbers(p["basis"], (3, 3))
        if np.linalg.det(basis) < 0 or not np.allclose(
                basis.T @ basis, np.eye(3), rtol=0., atol=1e-6):
            raise ValueError(f"Invalid pose basis for {p['frame']}")
        camera = {key: f[key] for key in ("id", "index", "pts", "t")}
        camera.update(center_local=center.tolist(), basis_local=basis.tolist())
        if controls is not None:
            world = np.eye(4)
            # solve already applied diag(1, -1, -1) in camera space.
            world[:3, :3] = rotation @ basis
            world[:3, 3] = fit["scale_m_per_unit"] * (rotation @ center) + fit["offset_m"]
            camera["matrix_world"] = world.tolist()
        result["cameras"].append(camera)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("solution", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--controls", type=Path)
    args = parser.parse_args()
    try:
        survey = json.loads(args.controls.read_bytes()) if args.controls else None
        if args.controls and not isinstance(survey, dict):
            raise ValueError("Expected a survey object")
        result = register(args.manifest, args.solution, survey)
        data = json.dumps(result, ensure_ascii=False, allow_nan=False, indent=2)
        with args.output.open("x", encoding="utf-8") as out:
            out.write(data + "\n")
    except (OSError, ValueError, KeyError, TypeError, ZeroDivisionError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
