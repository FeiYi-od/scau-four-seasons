# SPDX-License-Identifier: MIT
"""Signed street-profile increments and linear colours at shared GLB rims."""
import unittest
from types import SimpleNamespace

import numpy as np
from paving_colour import Finish, report
from paving_colour_glb import decks, mask, primitive, srgb


def part(name, reverse=False, lo=0., hi=2., rgb=None):
    a, b = (hi, lo) if reverse else (lo, hi)
    xyz = np.array([[0., 0., a], [0., 0., b], [-1. if reverse else 1., 0., a]])
    colours = np.asarray(rgb) if rgb is not None else np.tile(np.array([32., 36., 38.]) / 255, (3, 1))
    return SimpleNamespace(
        node={"name": name}, resource=SimpleNamespace(key="lot", row={"sha256": "signed", "origins": [[0, 0, 0]]}),
        order=0, repeated=False, albedo=None, material={"name": "mineral"},
        prim={"indices": 0, "attributes": {"COLOR_0": 1}}, index=np.array([[0, 1, 2]]),
        local=xyz, positions=lambda: xyz, attrib=lambda _: colours, source=lambda _: "original",
    )


def profile(name):
    return dict(name=name, vertices=3, faces=1, material="mineral", runs=[[0, 1, 7]])


class TestStreetDecks(unittest.TestCase):
    def test_additive_by_node_and_signature(self):
        records = {"lot": {"sha256": "signed"}}

        def book(name, sha="signed"):
            return {"lot": {"sha256": sha, "parts": [profile(name)]}}

        base = book("court")
        extra = book("street")
        old, new = decks(records, [base], extra)
        self.assertIn(("lot", "court"), old)
        self.assertIn(("lot", "street"), new)
        self.assertEqual(base, book("court"))
        with self.assertRaisesRegex(ValueError, "Conflicting"):
            decks(records, [base], book("court"))
        with self.assertRaisesRegex(ValueError, "Stale"):
            decks(records, [base], book("street", "foreign"))

    def test_same_colour_different_finish_and_unsigned_neighbour(self):
        old = list(primitive(part("A"), profile("A"), None, None, True, None))
        raw = list(primitive(part("B", True), None, None, None, True, None))
        fixed = list(primitive(part("B", True), None, profile("B"), None, True, None))
        joined = report(old + raw, False, {}, None, False, joined=True, tone="5f6361")
        row, = joined["groups"]
        self.assertEqual((row["rgb"], row["delta"]), (["63696c", "63696c"], 0))
        self.assertEqual(row["mapped"], ["5f6361", "63696c"])
        self.assertEqual(row["metres"], 2)
        joined = report(old + fixed, False, {}, None, False, joined=True, tone="5f6361")
        self.assertEqual(joined["sites"][0]["decks"], [(7, 7), (0, 7)])
        self.assertEqual(joined["groups"][0]["mappedDelta"], 0)
        self.assertEqual(joined["changes"]["asphalt"]["shared"], {
            "rgbMetres": 0, "mappedRgbMetres": 0, "deckMetres": 2, "proposedDeckMetres": 0})

    def test_partial_gradient_uses_linear_interpolation_not_first_vertex(self):
        rgb = np.array([[0., 0., 0.], [1., 1., 1.], [0., 1., 0.]])
        a = list(primitive(part("A", rgb=rgb), None, profile("A"), None, False, None))
        b = list(primitive(part("B", True, .5, 1.), None, profile("B"), None, False, None))
        site, = report(a + b, False, {}, None, False, joined=True, tone="5f6361")["sites"]
        self.assertEqual(site["metres"], .5)
        self.assertEqual(site["origins"][0]["rgbEnds"], ["898989", "bcbcbc"])
        self.assertEqual(site["origins"][0]["source"], "original")
        self.assertEqual((site["delta"], site["mappedDelta"]), (89, 0))
        self.assertEqual(bytes(srgb(np.array([9445., 9072., 9635.]) / 65535)).hex(), "6a686b")
        self.assertFalse(list(primitive(part("other", rgb=rgb), None, None, None, False, None)))

    def test_cross_layer_neighbour_needs_both_signed_tone_and_close_grade(self):
        road = Finish("wsp", "asphalt", "797b77", part("R").local[None],
                      np.array([175]), lambda i: dict(page="wsp", chunk=2, face=i), np.array([True]))
        model, = primitive(part("A", True), None, profile("A"), None, True, None)
        palette = {"797b77": "5f6361"}
        results = report([road, model], False, palette, None, False, joined=True, tone="5f6361")
        self.assertEqual(results["sites"][0]["origins"][0]["face"], 175)
        self.assertEqual(results["sites"][0]["origins"][1]["asset"], "lot")
        changes = results["changes"]["asphalt"]["shared"]
        self.assertEqual((changes["rgbMetres"], changes["mappedRgbMetres"]), (2, 0))
        model.xyz[:, :, 1] += 2.
        above = report([road, model], False, palette, None, False, joined=True, tone="5f6361")
        self.assertEqual(above["changes"], {})
        self.assertEqual(above["groups"][0]["profile"], "separate")

    def test_strided_mask_and_graded_vertex_guard(self):
        p = dict(vertices=12, faces=4, runs=[[0, 1, 7, 2, 2]])
        faces = np.arange(12).reshape(-1, 3)
        tags = mask(p, faces, 12, {"asphalt": [4]})
        self.assertEqual(tags.tolist(), [7, 7, 7, 0, 7, 0, 7, 7, 7, 0, 0, 0])
        with self.assertRaisesRegex(ValueError, "Stale"):
            mask(p, faces, 12, {"asphalt": [2]})
        for invalid in ([1, 1, 7, 2, 3], [0, 1, 9], [0, 1, 7, 0, 2]):
            with self.assertRaisesRegex(ValueError, "Invalid"):
                mask(dict(p, runs=[invalid]), faces, 12, None)
        with self.assertRaisesRegex(ValueError, "material"):
            list(primitive(part("A"), dict(profile("A"), material="other"), None, None, True, None))


if __name__ == "__main__":
    unittest.main()
