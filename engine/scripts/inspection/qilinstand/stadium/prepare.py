# SPDX-License-Identifier: MIT
"""Rebuild the stadium's local geometry inputs with ordinary Python, before Blender."""

import argparse
import json
from pathlib import Path
import sys

import numpy as np
import shapely as sh

STAND = Path(__file__).resolve().parents[1]
SCRIPTS = STAND.parents[1]
sys.path[:0] = [str(STAND), str(SCRIPTS), str(SCRIPTS / "campus"), str(STAND.parent)]
import inscription
from stand import stand


def sections():
    """Keep only stair profiles and mark labels, plus the shared SVG relief."""
    batches = stand().batches
    steps = []
    for key, title, points, _, ink in batches["step"]:
        if ".stair." in key or ".bank." in key:
            steps.append([title, ink.tolist(), key, points.tolist()])

    marks = []
    for key, title, points, _, ink in batches["mark"]:
        # The detailed model rebuilds the disks procedurally and the text
        # from the measured curves. Only the enamel needs the game mesh.
        mesh = []
        if key.endswith(".seal-green"):
            # The Blender scene applies its own surveyed centre to the
            # reference wall (Y = 0, Z = .60). Preserve every depth layer.
            dy, dz = inscription.SEAL
            mesh = (points + [0.0, -dy, 0.60 - dz]).tolist()
        marks.append([title, ink.tolist(), key, mesh])

    if len(steps) != 24 or not marks or not marks[-1][3]:
        raise ValueError("Expected two 9 + 3 stand sections and the SVG crest")
    for i, char in enumerate(inscription.MOTTO):
        if not marks[2 * i][0].endswith(char):
            raise ValueError("Unexpected inscription order")
    return {"step": steps, "mark": marks}


def lettering():
    """Keep the measured YZ curves, including the counters, at source resolution."""
    outlines = json.loads(inscription.LETTERS.read_bytes())
    result = {}
    for char in inscription.MOTTO:
        shape = sh.MultiPolygon([sh.Polygon(p[0], p[1:]) for p in outlines[char]])
        if not shape.is_valid or shape.is_empty:
            raise ValueError("Invalid wall outline for " + char)
        front, sides = inscription.plate(shape, 0.046, 0.0004)
        result[char] = [front.tolist(), np.concatenate(sides).tolist()]
    return result


def prepare(output):
    data, letters = sections(), lettering()
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    for name, payload in (("editable.json", data), ("trace.json", letters)):
        path = output / name
        path.write_text(
            json.dumps(payload, ensure_ascii=False, allow_nan=False, separators=(",", ":")),
            encoding="utf-8",
        )
        print(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Directory for editable.json and trace.json")
    prepare(parser.parse_args().output)
