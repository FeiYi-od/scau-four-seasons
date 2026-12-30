# SPDX-License-Identifier: GPL-3.0-only
"""Reject stale R78 treads, incomplete R80 cuts and altered paving."""

import unittest
from types import SimpleNamespace

import numpy as np
from ground import header
from survey import read
from zhuyuan_court import INDEX, PAGE, basin, retired, returns


class NorthCourt(unittest.TestCase):
    def setUp(self):
        self.data = read(INDEX)
        [self.model] = [
            r for r in header("central")["placements"] if r["site"] == "center-zhuyuan"
        ]

    def test_existing_upper_and_lower_fragments_must_have_opposite_ownership(self):
        retired(self.model, self.data)
        self.assertEqual(len({tuple(n[:2]) for n in self.data["nodes"]}), 69)
        self.assertIn([-182, 268, 176, -5, 8, 1236, 7, 33], self.data["nodes"])
        self.assertIn([-244, 268, 176, 24], [r[:4] for r in self.data["nodes"]])
        with self.assertRaisesRegex(ValueError, "replacement"):
            retired(
                self.model,
                {**self.data, "nodes": [[-182, 268, 176, -5, 8, 1236, 8, 1236]]},
            )
        with self.assertRaisesRegex(ValueError, "replacement"):
            retired(
                self.model, {**self.data, "nodes": [[-182, 268, 176, -5, 7, 33, 7, 33]]}
            )
        with self.assertRaisesRegex(ValueError, "entrance"):
            retired({**self.model, "asset": "bamboo"}, self.data)
        with self.assertRaisesRegex(ValueError, "source"):
            retired({**self.model, "render": []}, self.data)

    def test_eastern_low_cells_are_not_part_of_the_deep_tread_allowance(self):
        rows = basin(self.data)
        self.assertEqual(len({tuple(r[:2]) for r in rows}), 8)
        self.assertIn([-196, 266, -86, -16, 6, 2467, 5, 59], rows)
        for bad in [
            [-196, 266, -86, -15, 6, 2467, 5, 59],
            [-196, 266, -86, -16, 6, 2467, 6, 59],
        ]:
            with self.assertRaisesRegex(ValueError, "basin"):
                basin({**self.data, "basin": [bad]})

    def test_end_return_requires_one_continuous_bottom_edge(self):
        class Facade:
            def face(self, address):
                assert address == (PAGE, 17, 11673, 208)
                return 1, 208

            def sample(self, slot, index):
                assert (slot, index) == (1, 208)
                return [
                    -4000,
                    -6016,
                    -3700,
                    -7400,
                    -5986,
                    -3700,
                    -4000,
                    -5923,
                    -3200,
                ], [174, 170, 153, 102]

        face = (
            np.array(
                [
                    [
                        [-182400, 14, 268300],
                        [-179000, -35, 268300],
                        [-179000, -262, 267100],
                    ]
                ]
            )
            * 2
        )
        area = SimpleNamespace(panels={40: face})
        blocks = {(PAGE, 16): area}
        commands = returns(Facade(), blocks)
        self.assertEqual(commands[PAGE, 17][7], {624: (None, (-19, 0))})
        for stale in [face[:, ::-1], np.vstack([face, face]), face + [0, 1, 0]]:
            area.panels[40] = stale
            with self.assertRaisesRegex(ValueError, "fascia"):
                returns(Facade(), blocks)
