# SPDX-License-Identifier: GPL-3.0-only
"""Stair-foot panels preserve source addresses and contact-grade corners."""
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import shapely as sh
from claims import reservations
from game_relief import FACES
from review_plantings import overlap
from stair_paving import (ASPHALT, SOURCE, check_claims, check_south_edges, contact_cells, local,
                          maker_south, path_weld, settle, source, subdivide)
from street_clearance import constraints
from survey import read


def ramp(points):
    x, z = points[..., 0], points[..., 2]
    return .16 * np.clip(np.minimum(x, 4. - x), 0, 1) + .02 * z


class StairPaving(unittest.TestCase):
    def setUp(self):
        a, b, c, d = [0, 0, 0], [0, .02, 1], [4, .02, 1], [4, 0, 0]
        self.deck = np.array([[a, b, c], [a, c, d]], dtype=float)
        self.box = sh.box(0, 0, 4, 1)

    def test_road_and_sidewalk_share_reversed_chain_and_parent_pairs(self):
        mesh, ids = subdivide(ramp, self.deck, [True, True], self.box, .002)
        ends = []
        for group in (0, 1):
            cuts = mesh[ids == group]
            self.assertGreater(len(cuts), 1)
            self.assertEqual(len(cuts) % 2, 1)
            self.assertLess(np.max(abs(cuts[:, :, 1] - ramp(cuts))), .0021)
            corners = cuts.reshape(-1, 3)
            shared = corners[abs(corners[:, 0] - corners[:, 2] * 4) < .0041]
            ends.append(set(map(tuple, shared)))
        self.assertEqual(*ends)
        self.assertGreater(len(ends[0]), 2)

    def test_underlay_cannot_change_grade_or_become_visible(self):
        grass = self.deck.copy()
        grass[:, :, 1] += .025
        old = grass.copy()
        result = settle({}, self.deck, grass, self.box, np.array([.002, .001]))
        np.testing.assert_array_equal(grass, old)
        np.testing.assert_array_equal(result[:, :, ::2], grass[:, :, ::2])
        np.testing.assert_array_equal(result[0, [0, 2]], result[1, [0, 1]])
        tested = overlap(self.deck, result, [0, -1, 0], [4, 1, 1])
        self.assertEqual(tested["aboveM2"], 0)
        self.assertLessEqual(tested["highestM"], -.004)

    def test_path_preserves_the_coarse_witness_without_reopening_half_mm_welds(self):
        steps = np.array([.001, .0005])
        deck = np.stack([self.deck[0], self.deck[0]])
        deck[1, :, 1] += [.0005, -.0005, .0005]
        old = deck.copy()
        result = path_weld(deck, steps, .001)
        np.testing.assert_array_equal(deck, old)
        np.testing.assert_array_equal(result[0], result[1])
        np.testing.assert_array_equal(result[0], deck[0])
        deck[1, 0, 1] = .001
        with self.assertRaisesRegex(ValueError, "different path levels"):
            path_weld(deck, steps, .001)
        deck[1, 0, 2] += .001
        with self.assertRaisesRegex(ValueError, "missing path endpoint"):
            path_weld(deck, steps, .001)

    def test_path_contact_refinement_bounds_every_intersection_not_only_vertices(self):
        # A 1.9 m path broken into oblique strips at the Songshan stair.
        def rise(p):
            x, z = p[..., 0] - 1., p[..., 2] - 1.5
            return .15 * np.maximum(0., 1 - 2 * np.maximum.reduce([abs(x), abs(z), abs(x + z)]))

        strip = np.array([[[0., .0, 1.9], [3.6, .0, 1.1], [0., .0, 1.4]]])
        strip[:, :, 1] = rise(strip)
        cells = contact_cells(rise, strip)
        window = sh.box(0, 1, 4, 2)
        original, _ = subdivide(rise, strip, [True], window, .001)
        self.assertGreater(np.abs(constraints(cells, original)[1]).max(), .02)
        refined, _ = subdivide(rise, strip, [True], window, .001, path=True)
        self.assertEqual(len(refined) % 2, 1)
        self.assertLessEqual(np.abs(constraints(cells, refined)[1]).max(), .003)

    def test_crossing_reserved_terrain_or_its_guard_cell_is_rejected(self):
        distant = self.deck[0] + [0, 0, 10]
        with patch("stair_paving.reservations", return_value=[{"owner": "gate", "bounds": [1, 0, 2, 2]}]):
            check_claims([(0, distant, distant)])
            for road in [self.deck[0], self.deck[0] + [0, 0, 3.5]]:
                with self.assertRaisesRegex(ValueError, "gate"):
                    check_claims([(0, distant, road)])
                with self.assertRaisesRegex(ValueError, "gate"):
                    check_claims([(0, road, distant)])
        with self.assertRaisesRegex(ValueError, "outside WSP"):
            local(distant + [100, 0, 0], [9, 0, 0, 0, .001, 9, False])

    def test_maker_south_never_unlocks_the_depot_page_or_its_guard_cell(self):
        claim = next(row for row in reservations() if row["owner"] == "tsexpress")
        sheet = read(SOURCE.with_name("maker_south.json"))
        self.assertEqual(len(sheet["seams"]), 19)
        page, chunk, band, fragment, size, frame, rows = sheet["fragments"][0]
        self.assertIn(page, claim["pages"])
        self.assertEqual((chunk, fragment, size), (7, 4904, 1544))
        face, patch = next(pair for pair in rows if pair[0] == 317)
        blocks = [[page, chunk, band, fragment, size, 1]]
        ids = {(page, chunk): 0}
        data = np.zeros(1, dtype=FACES)
        data["face"], data["ink"] = face, ASPHALT
        data["p"][0] = [[1092, -3.314, 689.5], [1089.4, -3.488, 691], [1092, -3.33, 694.4]]
        surface = SimpleNamespace(v=data, chunks=np.array([0]), ordinal=np.array([face]), frames=[frame])
        # The whole page remains unavailable to automatic fitting even here,
        # 38 metres from the nearest protected point.
        dynamic = {**sheet, "fragments": [[*blocks[0][:5], [face], [], True]]}
        with self.assertRaisesRegex(ValueError, "different stair approach frame"):
            source(dynamic, surface, blocks, ids, set(claim["pages"]))

        single = {**sheet, "fragments": [[*blocks[0][:5], frame, [[face, patch]]]]}
        # Geometry for the original site but an incomplete record cannot pass.
        with self.assertRaisesRegex(ValueError, "geometry or support"):
            maker_south(single, ramp, surface, blocks, ids)
        # Move one child into the actual depot or into the 2-m buffer.
        for z in (648, 652):
            moved = list(patch)
            moved[2] = round((z - frame[3]) / frame[4])
            single["fragments"][0][-1][0][1] = moved
            with self.assertRaisesRegex(ValueError, "intersects tsexpress"):
                maker_south(single, ramp, surface, blocks, ids)
        single["fragments"][0][-1][0][1] = patch
        data["p"][0, 0, 2] = 648
        with self.assertRaisesRegex(ValueError, "intersects tsexpress"):
            maker_south(single, ramp, surface, blocks, ids)

    def test_maker_south_checks_both_endpoints_and_requires_opposite_incidents(self):
        seam = [[0, 0, 8000, 2000]]
        left, right = self.deck[0:1], self.deck[1:]
        check_south_edges(seam, [(5, left), (0, right)])
        for invalid in ([], seam + seam):
            with self.assertRaisesRegex(ValueError, "missing or repeated"):
                check_south_edges(invalid, [(5, left), (0, right)])
        for panels in [[(5, left)], [(5, left), (0, right[:, ::-1])], [(5, left), (5, right)]]:
            with self.assertRaisesRegex(ValueError, "unpaired"):
                check_south_edges(seam, panels)
        for endpoint in (0, 1):
            stale = right.copy()
            stale[0, endpoint, 1] += .0005
            with self.assertRaisesRegex(ValueError, "unpaired"):
                check_south_edges(seam, [(5, left), (0, stale)])
