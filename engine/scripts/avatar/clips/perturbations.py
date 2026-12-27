# SPDX-License-Identifier: MIT
"""Adapt selected DeCIMo C3D trials to additive Wushan reactions.

Data: Thomas Chatagnon (2024), doi:10.5281/zenodo.10512652, CC BY 4.0.
Usage: python perturbations.py <Push-Recovery-OpenSource> <new json>
Dependencies: ezc3d, scipy, numpy. No inverse-dynamics model is needed.
"""
from hashlib import sha256
import json
from pathlib import Path
import sys

import ezc3d
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation

TAKES = [
    ("touch", "S12_NI", "PL90_1", 408,
     "6f4bf67a4feebfe756cf4e7f7020134f6e874ee2d488fac4abfeaf2c080d5001",
     "d7f574ddd00078c70200cde9cf3209304962c863f005e32ec985bbc07f54b81b"),
    ("side-touch", "S11_NI", "PL0_1", 336,
     "10662dc061788da8d62f9b39806c75c35942105d5cbbd3b5b9cbdd255805f85f",
     "5db7dec5a0a64944a5eeb0a79e0abd8fcbe0330fd2359c51c9a0f51e8eb7e1fb"),
    ("stagger", "S11_NI", "PH90_1", 408,
     "5516bc0a1084e5e3c85ecd9e964c94cf3a0a62fa0f2f5b41808b28c68088d82b",
     "63b57b1e347e3116ad09402c11d7f164eb03c46916f2aa4a629c37ab4ed1dee7"),
    ("glance", "S11_NI", "PH135_1", 408,
     "1013eb175b915603dd10e4f27c23f3fdcc4505e25c698e3b57cdfd2a407abcab",
     "2dda9dbb4947a481a1dcae27d7601e0e4fff91b3fb6525470cf69c1a7ec332c7"),
    ("lateral", "S11_NI", "PH0_1", 444,
     "dd811b789d0f41ec51b09e30167a5d6d27464780de3ac91a88e0766cfa40b6f2",
     "a70a137143f7e669af38238be6628fa5e2063823b91ab6cc64e758a2be447e00"),
]


def unit(v):
    return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def basis(across, vertical):
    y = unit(vertical)
    z = unit(np.cross(across, y))
    return Rotation.from_matrix(np.stack((np.cross(y, z), y, z), axis=-1))


def swing(directions):
    v = unit(directions)
    axis = np.cross(v[0], v)
    angle = np.arctan2(np.linalg.norm(axis, axis=1), v @ v[0])
    return Rotation.from_rotvec(unit(axis) * angle[:, None])


def delta(r):
    return r * r[0].inv()


def capture(folder, subject, take, span, body_hash, force_hash):
    source = folder / subject / take
    markers = source / (take + ".c3d")
    load = source / "CSV_export" / "ForceSensor.csv"
    for file, digest in ((markers, body_hash), (load, force_hash)):
        if sha256(file.read_bytes()).hexdigest() != digest:
            raise ValueError("Unexpected trial " + str(file))
    raw = ezc3d.c3d(str(markers))
    channels = raw["parameters"]["POINT"]
    data = raw["data"]["points"][:3].transpose(1, 2, 0)
    force = np.abs(np.loadtxt(load, delimiter=",").flatten())
    if len(force) != data.shape[1] or channels["RATE"]["value"][0] != 200:
        raise ValueError("Out-of-sync force and point data")
    peak = np.argmax(force)
    before = np.arange(max(0, peak - 150), peak + 1)
    start = int(before[force[before] > .075 * force[peak]][0])
    end = start + span
    if start < 12 or end >= len(force):
        raise ValueError("Invalid capture window")
    p = {}
    for key, original in zip(channels["LABELS"]["value"], data):
        if key.startswith("P"):  # Markers on the instrument
            continue
        x = original[:, [1, 2, 0]] * .001  # mm, +Z up to m, +Y up
        good = np.isfinite(x).all(axis=1)
        if not good.all():
            t = np.arange(len(x))
            for j in range(3):
                x[:, j] = np.interp(t, t[good], x[good, j])
        p[key] = gaussian_filter1d(x, 3, axis=0)[start:end + 1]

    def mean(names):
        return np.mean([p[k] for k in names.split()], axis=0)

    across = (p["RSHO"] - p["LSHO"])[:6].mean(axis=0)
    transform = basis(across, [0., 1., 0.]).as_matrix()
    for key in p:
        p[key] = p[key] @ transform
    center = mean("LFWT RFWT LBWT RBWT")
    shoulders = mean("LSHO RSHO")
    top = mean("LFHD RFHD")
    back = mean("LBHD RBHD")
    waist = delta(basis(mean("RFWT RBWT") - mean("LFWT LBWT"), shoulders - center))
    trunk = delta(basis(p["RSHO"] - p["LSHO"], shoulders - center))
    head_x = mean("RFHD RBHD") - mean("LFHD LBHD")
    head = delta(basis(head_x, np.cross(back - top, head_x)))
    path = center - center[0]
    # Rotations use the log map, in radians. The response is applied to
    # each resident's live pose, not the participant's neutral stance.
    fields = [trunk.as_rotvec(), (head * trunk.inv()).as_rotvec(),
              waist.as_rotvec(), path[:, 1],
              np.linalg.norm(path[:, [0, 2]], axis=1),
              force[start:end + 1] / force[peak]]
    for k in "LR":
        elbow = (p[k + "HUM"] + p[k + "RAD"]) * .5
        wrist = (p[k + "WRA"] + p[k + "WRB"]) * .5
        arm = swing(elbow - p[k + "SHO"])
        fore = swing(wrist - elbow)
        heel, toe = p[k + "HEE"], p[k + "TOE"]
        ankle = (p[k + "ANE"] + p[k + "ANI"]) * .5
        shift = ankle[:, [0, 2]] - ankle[0, [0, 2]]
        target = shift[-15:].mean(axis=0)
        travel = np.clip(shift @ target / max(.001, target @ target), 0, 1)
        if np.linalg.norm(target) < .10:
            travel.fill(0)
        lift = np.maximum(0, np.minimum(heel[:, 1] - heel[0, 1], toe[:, 1] - toe[0, 1]))
        pitch = np.arcsin(np.clip(unit(toe - heel)[:, 1], -1, 1))
        fields.extend([(arm * trunk.inv()).as_rotvec(), (fore * arm.inv()).as_rotvec(),
                       travel, lift, pitch - pitch[0], shift[:, 0]])
    # Integer scale 1e-4. Decimate only after the centred marker filter.
    series = np.column_stack(fields)
    if not np.isfinite(series).all() or series.shape[1] != 32:
        raise ValueError("Invalid markers for " + take)
    return dict(subject=subject, take=take, body=body_hash, force=force_hash,
                start=start, peak=int(peak), end=end,
                frames=np.rint(series[::4] * 10000).astype(int).tolist())


def main():
    folder = Path(sys.argv[1])
    result = dict(schema="wushan.reaction.v1", license="CC BY 4.0",
                  url="https://zenodo.org/records/10512652",
                  credit="Thomas Chatagnon (2024). Full Body Motion Capture of Single Individuals Following External Perturbations from Different Directions. DeCIMo. Filtered, trimmed, retimed and retargeted for Wushan.",
                  rate=50, trials={name: capture(folder, *args) for name, *args in TAKES})
    with Path(sys.argv[2]).open("x", encoding="utf-8", newline="\n") as out:
        json.dump(result, out, separators=(",", ":"), allow_nan=False)
        out.write("\n")


if __name__ == "__main__":
    main()
