# SPDX-License-Identifier: MIT
"""Install campus.five once, including its signed replacements in the base WSP."""
import gzip
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np


def verified(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Stale campus asset: {path}")
    return gzip.decompress(data)


def installed(engine, atlas):
    # Older checkouts have the base terrain only. Do not guess coordinates
    # or duplicate these buildings if this optional layer is absent.
    ref = next((p for p in atlas.get("layers", []) if p["path"] == "campus/five.bin.gz"), None)
    if not ref:
        return {}, []
    blob = verified(engine / "public" / ref["path"], ref["sha256"])
    layer = json.loads(blob[4:4 + int.from_bytes(blob[:4], "little")])
    if any(layer[k] != atlas[k]["sha256"] for k in ("geometry", "contact")):
        raise ValueError("campus.five does not match this atlas")
    pack = json.loads((engine / "content/packs/campus.five.json").read_text("utf8"))
    models = []
    for entity in pack["entities"]:
        view = entity.get("view", {})
        if view.get("kind") != "model":
            continue
        asset = view["asset"]
        if view.keys() != {"kind", "asset"} or "yaw" in entity:
            raise ValueError(f"Unsupported transform for {asset}")
        models.append((asset, entity["name"], entity["p"], engine / "public" / pack["models"][asset]))
    if sorted(m[0] for m in models) != sorted(layer["models"]):
        raise ValueError("Missing or duplicate campus.five models")
    return layer, models


def replacements(layer, trees):
    cuts = {}
    for site in layer.get("placements", []):
        if layer["models"][site["asset"]] != site["sha256"]:
            raise ValueError("Stale campus.five placement")
        for row in site["render"]:
            if row["lower"]:
                raise ValueError("Unexpected mesh lowering in campus.five")
            cuts.setdefault((row["page"], row["chunk"]), []).append(row)
        for i, ox, oy, oz, x, y, z in site["trees"]:
            # Tree X/Z are decimetres, Y is centimetres. Edits use centimetres.
            if not np.array_equal(trees[i, :3] * [10, 1, 10], [ox, oy, oz]):
                raise ValueError(f"Stale tree move {i}")
            trees[i, :3] = round(x / 10), y, round(z / 10)
    return cuts


def flyover(layer, models):
    for asset, name, origin, path in models:
        glb = verified(path, layer["models"][asset])
        data = subprocess.run(["node", str(Path(__file__).with_name("flyover.mjs"))],
                              input=glb, stdout=subprocess.PIPE, check=True).stdout
        rows = np.frombuffer(data, "<f4").reshape(-1, 12)
        pos = rows[:, :9].reshape(-1, 3, 3) + np.array(origin, "f")
        x, z, right, far = layer["regions"][asset]
        if not (np.isfinite(rows).all() and pos.size and
                x <= pos[:, :, 0].min() <= pos[:, :, 0].max() <= right and
                z <= pos[:, :, 2].min() <= pos[:, :, 2].max() <= far):
            raise ValueError(f"Invalid flyover placement: {asset}")
        # Drop slivers collapsed by the shared decimetre render/collision grid.
        q = np.rint(pos * 10)
        keep = np.any(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1)
        if not keep.any():
            raise ValueError(f"Empty flyover model: {asset}")
        print("installed", asset, "faces", keep.sum(), "origin", origin)
        yield pos[keep], np.clip(np.rint(rows[keep, 9:]), 0, 255).astype("u1")
