# SPDX-License-Identifier: GPL-3.0-only
"""Signed pavement, vegetation and fixture edits at zone boundaries."""

import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from review_relief import changed_cells
from street_access import ties
from street_clearance import constraints, lower
from street_fixtures import bind, depot_lamp
from street_grade import patch
from survey import ROOT, read, write
from west_course import ribbon


class Street(unittest.TestCase):
    def test_depot_lamp_keeps_its_socket_on_the_outer_verge(self):
        class Course:
            recipe = read(Path(__file__).with_name("west_course.json"))

        def lawn(points):
            np.testing.assert_allclose(points, [[-963.36, 4.63, -313.27]])
            return np.array([4.7767])

        self.assertEqual(depot_lamp(Course, lawn)["part"], "hscourts-lamp-0")
        for height in (np.nan, 4.61, 4.996):
            with self.assertRaisesRegex(ValueError, "footing"):
                depot_lamp(Course, lambda _: [height])

    def test_street_access_keeps_authored_bays_and_fails_on_changed_inputs(self):
        entrance = read(Path(__file__).with_name("west_course.json"))["entrance"]
        # The ramp was retired; its signed checkpoint is still used by old
        # saves. Re-create the pre-ramp input as in priorSurvey(), without
        # applying a historical edit to the new 12/13 stair and apron.
        current = ROOT / "engine/content"
        (revision,) = [
            row["reliefHistory"]["revision"]
            for row in read(current / "campus/checkpoints.json")
            if "revision" in row.get("reliefHistory", {})
        ]
        plan = revision["access"]
        anchors = {p["id"]: p["p"] for p in plan["adjacent"]}
        anchors[plan["arrival"]] = plan["before"][0]
        units = {u["key"]: u for u in read(current / "vehicles/commuter.json")["units"]}
        entities = [e for e in read(current / "packs/campus.hsroads.json")["entities"] if e["id"] in anchors]
        self.assertEqual(
            {e["id"]: e["p"] for e in entities},
            {
                "huashan.lowsteps": [-1106.4, -1.878, -388.32],
                "huashan.westgarden": [-1116, -2.114, -405.56],
                "huashan.shore": [-1109, -1.88174, -380.6],
            },
        )
        self.assertTrue(all(e["anchor"]["travel"] and not e.get("body") for e in entities))
        branches = [
            r for r in read(current / "campus/parking.json")["branches"] if r["key"].startswith("hs-067-")
        ]
        self.assertEqual(["walk.fleet.commuter." + r["key"] for r in branches], plan["paths"])
        # hs1113/install.py moved only the shared approach, then lowered
        # the original aisle by 2.05 m. All sixteen boarding pairs remain.
        approach = [
            [-1112.54, -1.9595, -383.52],
            [-1110.12, -1.922, -388.2],
            [-1106.0217, -1.862, -388.34],
            [-1102.2818, -1.802, -388.35],
            [-1097.7006, -1.74, -388.35],
            [-1092.15, -1.73, -388.1],
            [-1089.2, -1.73, -384.4002],
            [-1086.7, -0.53, -384.4065],
            [-1085.53, -0.53, -384.4083],
        ]
        prior = []
        for branch, key in zip(branches, plan["paths"], strict=True):
            path = [revision["points"][i] for i in revision["paths"][key]]
            self.assertEqual(path[:4], plan["after"][1:])
            self.assertEqual(path[4], plan["before"][-1])
            self.assertEqual(branch["points"], approach + [[x, round(y - 2.05, 3), z] for x, y, z in path[9:]])
            bike = units[branch["key"]]
            self.assertEqual(branch["points"][-2:], [bike["entry"], bike["approach"]])
            prior.append(dict(branch, points=plan["before"][1:] + path[5:]))
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        content = Path(tmp.name)
        (content / "packs").mkdir()
        (content / "campus").mkdir()
        write(
            content / "packs/campus.hsroads.json", {"entities": [dict(e, p=anchors[e["id"]]) for e in entities]}
        )
        write(content / "campus/parking.json", {"branches": prior})

        def original(points):
            return points[:, 1] - 0.013

        def active(points):
            return original(points) - np.arange(len(points))[::-1] * 0.13

        with self.assertRaisesRegex(ValueError, "changed approach"):
            ties(entrance, current, original, active)
        result = ties(entrance, content, original, active)
        self.assertEqual(result["before"], plan["before"])
        self.assertEqual(result["paths"], plan["paths"])
        self.assertEqual(len(result["paths"]), 16)
        self.assertEqual(len(result["after"]), len(result["before"]) - 1)
        self.assertEqual(result["after"][3][0], result["before"][0][0])
        self.assertEqual(result["before"][1:], entrance["sharedPath"]["prefix"])
        self.assertEqual(result["before"][0], entrance["arrival"]["p"])

        for which in ("arrival", "other", "branch", "count"):
            proposal = deepcopy(entrance)
            if which == "arrival":
                proposal["arrival"]["p"][0] += 0.01
            elif which == "other":
                proposal["adjacent"][1]["p"][1] -= 0.01
            elif which == "branch":
                proposal["sharedPath"]["prefix"][3][2] -= 0.01
            else:
                proposal["sharedPath"]["count"] -= 1
            with self.subTest(which=which), self.assertRaises(ValueError):
                ties(proposal, content, original, active)
        with self.assertRaisesRegex(ValueError, "unsupported station"):
            ties(entrance, content, original, lambda p: original(p) + 0.07)

    def test_partial_tile_writes_are_rejected(self):
        frame = {"cols": 5, "rows": 5}
        k = 6 * 17 + 8
        base = patch([], frame, [(k, 0, -5)])
        self.assertEqual([row[0] for row in base], [6, 7])
        installed = patch(base, frame, [(k, -5, 8)])
        self.assertEqual((installed[0][15], installed[1][11]), (8, 8))
        self.assertEqual((base[0][15], base[1][11]), (-5, -5))
        self.assertEqual(patch(base, frame, [(k, -5, 0)]), [])
        with self.assertRaisesRegex(ValueError, "changed parent"):
            patch(base[:1], frame, [(k, -5, 8)])
        for updates in [
            [(8 * 17 + 8, 0, 8)],
            [(17, 0, -1)],
            [(17 * 18 + 9, 0, 1)],
            [(k, 0, 4), (k, 0, 5)],
        ]:
            with self.assertRaisesRegex(ValueError, "invalid subdivision"):
                patch([], frame, updates)

    def test_probes_cover_all_owners_of_a_fine_only_edit(self):
        change = np.zeros((5, 5), np.int16)
        change[3, 3] = 1
        r, c, fine = changed_cells(change, [6, 7])
        self.assertEqual(
            list(zip(r, c, fine)),
            [
                (1, 1, True),
                (1, 2, True),
                (2, 2, False),
                (2, 3, False),
                (3, 2, False),
                (3, 3, False),
            ],
        )
        with self.assertRaises(ValueError):
            changed_cells(change, [4])

    def test_one_weld_drives_both_sides_of_the_street(self):
        grid = np.array([[[x, 0.013 * x, z] for x in range(9)] for z in range(3)])
        faces = np.array(
            [
                [
                    grid[z, x],
                    grid[z + 1, x],
                    grid[z + 1, x + 1],
                    grid[z, x],
                    grid[z + 1, x + 1],
                    grid[z, x + 1],
                ]
                for x in range(8)
                for z in range(2)
            ]
        ).reshape(-1, 3, 3)
        np.testing.assert_array_equal(ribbon(faces, 0, 2), grid)
        faces[5, 0, 1] += 0.001
        with self.assertRaisesRegex(ValueError, "unwelded"):
            ribbon(faces, 0, 2)

    def test_bury_only_new_vertices_with_the_same_drop_on_both_triangles(self):
        a, b, c, d = [0, -0.04, 0], [0, 0.02, 1], [1, -0.04, 1], [1, -0.04, 0]
        turf = np.array([[a, b, d], [d, b, c]], float)
        road = turf.copy()
        road[:, :, 1] = 0
        fixed = {(0, 0), (1000, 1000), (1000, 0)}
        adjusted, summary = lower(road, turf, fixed, np.inf)
        self.assertEqual(summary["vertices"], 1)
        self.assertAlmostEqual(adjusted[0, 1, 1], adjusted[1, 1, 1])
        self.assertLessEqual(constraints(road, adjusted)[1].max(), -0.00799)
        np.testing.assert_allclose(adjusted[:, [0, 2]], turf[:, [0, 2]])
        with self.assertRaisesRegex(ValueError, "protected"):
            lower(road, turf, fixed | {(0, 1000)}, np.inf)
        turf[:, 1, 1] = 0.154
        with self.assertRaisesRegex(ValueError, "unbounded"):
            lower(road, turf, fixed, np.inf)

    def test_relocate_a_physical_light_only_with_an_unambiguous_mesh(self):
        a = ("block", 3, [-2.1, 0, 0], "a")
        b = ("block", 2, [30, 0, 0], "b")
        volumes = [
            ("west", 0, [-13, 0, -13, 13, 570, 13]),
            ("east", 12, [2987, 0, -13, 3013, 570, 13]),
        ]
        changes, summary = bind([b, a], volumes)
        self.assertEqual((summary["posts"], summary["moved"]), (2, 1))
        self.assertEqual(
            (changes[0]["page"], changes[0]["post"], changes[0]["base"]),
            ("west", 3, [-210, 8, 0]),
        )
        for items in [
            [],
            [a],
            [b, b],
            [b, ("block", 4, [0, 1, 0], "b")],
            [a, ("block", 5, [np.nan, 0, 0], "a")],
        ]:
            with self.assertRaises(ValueError):
                bind(items, volumes)


if __name__ == "__main__":
    unittest.main()
