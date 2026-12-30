# SPDX-License-Identifier: GPL-3.0-only
"""Check the packed LS-013 graphics against the separate collision payload."""
import argparse
import gzip
import json
from pathlib import Path
import sys
import numpy as np

ENGINE = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ENGINE / "scripts"))
from inspection.gates.geometry import GLB


def read_mesh(path):
    blob = path.read_bytes()
    assert blob[4:8] == bytes(4)
    model = GLB(gzip.decompress(blob))
    assert len(model.gl["nodes"]) == len(model.gl["meshes"]) == 7
    ids, faces, trace = set(), [], {}
    for node in model.gl["nodes"]:
        assert not {"children", "matrix", "rotation", "scale"} & node.keys()
        prim, = model.gl["meshes"][node["mesh"]]["primitives"]
        vertices = model.array(prim["attributes"]["POSITION"]) + node["translation"]
        ix = model.array(prim["indices"]).reshape(-1, 3)
        assert np.isfinite(vertices).all()
        offset = 0
        for start, size, key in node["extras"]["sourceSpans"]:
            assert offset == start and size > 0
            assert key.startswith("ls013.") and key not in ids
            if key.endswith((".Sill.sill14", ".SillDrip.drip14", ".apron.top")):
                trace[key] = vertices[ix[start:start+size]]
            ids.add(key)
            offset += size
        assert offset == len(ix)
        faces.append(vertices[ix])
    assert len(ids) == 201 and {"ls013.apron.top", "ls013.apron.lip"} <= ids
    faces = np.concatenate(faces)
    assert len(faces) == 131660
    check_low_windows(trace)
    return faces


def check_low_windows(trace):
    # Reconstruct the exposed edge of each of the six basement windows from
    # indexed GLB faces, including the narrow drip moulding below each sill.
    a, b, c = trace["ls013.apron.top"].transpose(1, 0, 2)
    u, v = b-a, c-a
    det = u[:, 0]*v[:, 2] - u[:, 2]*v[:, 0]
    assert np.all(det < 0)
    gaps = []
    for name in ("North", "W.Stair"):
        for part in ("Sill.sill14", "SillDrip.drip14"):
            points = np.unique(trace["ls013."+name+"."+part].reshape(-1, 3), axis=0)
            for x, h, z in points:
                if h >= 0 or .01194663253*x-.99992865324*z < 5.96:
                    continue
                dx, dz = x-a[:, 0], z-a[:, 2]
                i = (dx*v[:, 2]-dz*v[:, 0])/det
                j = (dz*u[:, 0]-dx*u[:, 2])/det
                bed = (a[:, 1]+i*u[:, 1]+j*v[:, 1])[(i >= 0) & (j >= 0) & (i+j <= 1)]
                if len(bed):
                    gaps.append(h-max(bed))
    # Four exposed sill corners and eight drip corners per window.
    assert len(gaps) == 72 and min(gaps) > .009, (len(gaps), min(gaps))
    print("LS-013: exposed sill/drip clearance (m)", round(float(min(gaps)), 4))


def horizontal(faces, x, z):
    # Select a floor by height as well as footprint. A single vertical ray
    # through the entrance can intersect a tread, a canopy and a downpipe.
    a, b, c = faces.transpose(1, 0, 2)
    u, v = b-a, c-a
    det = u[:, 0]*v[:, 2] - u[:, 2]*v[:, 0]
    dx, dz = x-a[:, 0], z-a[:, 2]
    with np.errstate(divide="ignore", invalid="ignore"):
        i = (dx*v[:, 2]-dz*v[:, 0])/det
        j = (dz*u[:, 0]-dx*u[:, 2])/det
        return a[(i >= 0) & (j >= 0) & (i+j <= 1) & (np.abs(det) > 1e-7) &
                 (np.abs(u[:, 1])+np.abs(v[:, 1]) < .0001), 1]


def verify(root):
    site = json.loads((root/"scripts/inspection/five/house15/site.json").read_bytes())
    assert site["key"] == "house15" and site["entry"] == site["road"][-1]
    mesh = read_mesh(root/"public/models/house15.glb.gz")
    origin = np.array(site["p"])
    support = np.array(site["support"]).reshape(-1, 3, 3)
    walls = np.array(site["walls"]).reshape(-1, 3, 3)
    for group, flat in ((support, True), (walls, False)):
        # Match the centimetre grid of the physical pages, not just the raw site.
        a, b, c = np.rint(group*100).transpose(1, 0, 2)
        n = np.cross(b-a, c-a)
        assert np.all(np.any(n != 0, axis=1))
        if flat:
            assert (n[:, 1] > 0).all()
        else:
            assert (n[:, 1] == 0).all()
    probes = [
        (-19.48, -.96, -1.90), (-18.86, -.96, -1.74), (-18.86, -.96, .9685),
        (19.8, -1.27, -.28), (19.47, -1.27, -.14), (18.8, -1.27, 0),
        (18.88, -.6, 3.179), (-16.2, .1, 14.8335), (.3, 0, 14.4735),
        (16.31, 0, 14.9935)]
    for u, v, h in probes:
        c, s = .99992865324, .01194663253
        x, z = c*u+s*v, s*u-c*v
        for shape in (mesh, support-origin):
            elevations = horizontal(shape, x, z)
            assert np.min(abs(elevations-h), initial=1.) < 1e-4, (u, v, h, elevations)
    print("LS-013:", len(mesh), "triangles,", len(support), "walk faces,",
          len(walls), "barriers,", len(probes), "paired heights")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, nargs="?", default=ENGINE)
    verify(parser.parse_args().root)
