# SPDX-License-Identifier: GPL-3.0-only
"""Surveyed curb pairs and green-pixel witnesses at Teach 1 and Market."""

import tempfile
import unittest
from hashlib import sha256
from pathlib import Path
from types import SimpleNamespace

import lawn_trials as trial
import numpy as np
import paving_profiles as profiles
import shapely as sh
from game_relief import FACES, packed
from rim_geometry import SCALE, Unbound
from survey import read, write


class PavingJoins(unittest.TestCase):
    # Only the signed parents, incident returns and local grade cells of
    # the original pre-rim capture. No installed map or private GLBs needed.
    fixtures = read(Path(__file__).with_suffix(".json"))

    def load(self, name):
        data = self.fixtures[name]
        site = next(p for p in read(profiles.CATALOGUE) if p["site"] == name)
        folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        frame = data["frame"]
        grid = np.asarray(data["grid"], dtype="<i2")
        grid.tofile(folder / "survey.i16")
        for f in ("water.u8", "gaps.u8"):
            (folder / f).write_bytes(bytes(grid.size))
        write(folder / "capture.json", {"frame": frame})
        write(folder / "road-grade.json", {
            "cols": frame["cols"], "rows": frame["rows"], "divisions": 4, "patches": data["patches"],
        })
        rows, frames, ids, mesh, ink, walls = [], [], [], [], [], []
        for row, bounds, triangles in data["blocks"]:
            rows.append([*row, len(triangles)])
            frames.append(bounds)
            for face, ordinal, colour, vertices in triangles:
                c = list(bytes.fromhex(colour))
                p = np.reshape(vertices, (3, 3))
                if ordinal != face:
                    walls.append(p)
                ids.append(ordinal)
                ink.append(c * 3)
                mesh.append((face, c, p / SCALE))
        np.array(mesh, dtype=FACES).tofile(folder / "visible.bin")
        np.array(ids, dtype="<u4").tofile(folder / "ordinals.u32")
        np.array(ink, dtype="u1").tofile(folder / "corners.bin")
        write(folder / "visible.json", rows)
        write(folder / "fragment-frames.json", {"frames": frames})
        keys = [(p, c, f) for p, c, group in site["blocks"] for f in group]
        tape = profiles.inventory(folder, keys)
        ids = np.arange(len(keys))
        self.assertEqual(profiles.ledger(tape, ids), site["sha256"])
        return site, tape, ids, np.array(walls)

    def test_original_tops_walls_and_grass_clearance(self):
        for name, data in self.fixtures.items():
            with self.subTest(site=name):
                site, tape, ids, walls = self.load(name)
                profiles.patches(tape, ids, site["box"])
                top, owner, sides = trial.panels(tape)
                trial.check_seams(tape.p, top, owner, sides, walls)
                kept = top[np.isin(tape.parent[owner], data["old"])]
                self.assertEqual(sha256(packed(kept.tolist())).hexdigest(), data["topSHA256"])
                g = tape.grade
                grade = SimpleNamespace(frame=g.frame, grid=g.grid.ravel().astype(float),
                                        index=g.index, offsets=g.samples)
                low, high = trial.contact_limits(top / SCALE, grade)
                self.assertGreater(low, 0)
                self.assertLessEqual(high, .010)
                for parent, x, y, z in data["grass"]:
                    old = tape.p[tape.parent == parent] / SCALE
                    new = top[tape.parent[owner] == parent] / SCALE
                    hit = sh.intersects_xy(sh.polygons(new[:, :, ::2]), x, z)
                    self.assertTrue(hit.any())
                    point = [x, z, 1]
                    self.assertLess((trial.planes(old) @ point)[0], y)
                    self.assertGreaterEqual(min(trial.planes(new[hit]) @ point) - y, .006)

    def test_unpaired_wall_still_requires_its_exact_station(self):
        site, tape, ids, _ = self.load("survey-884012014-0")
        with self.assertRaisesRegex(Unbound, "off lattice"):
            profiles.patches(tape, ids[tape.parent != 8], site["box"])

    def test_changed_hidden_knot_fails_even_with_both_tops(self):
        site, tape, ids, _ = self.load("survey-884012014-0")
        edge = ((-1618600, -349000), (-1610800, -349000))
        knot = (-1615919, -349000)
        self.assertEqual(tape.junctions[edge][knot], 3157)
        tape.junctions[edge][knot] += 1
        with self.assertRaisesRegex(Unbound, "crossover"):
            profiles.patches(tape, ids, site["box"])

    def test_preexisting_side_stays_reserved(self):
        site, tape, ids, _ = self.load("survey-884012014-0")
        edge = ((-1618600, -349000), (-1610800, -349000))
        tape.seams[edge] = dict(zip(edge, tape.lips[edge], strict=True))
        with self.assertRaisesRegex(Unbound, "unpaired paving crossover"):
            profiles.patches(tape, ids, site["box"])
