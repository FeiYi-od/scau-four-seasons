# SPDX-License-Identifier: GPL-3.0-only
"""Run with python -B test_street_review.py ENGINE BASE SURVEY CLIENT REPORT."""

import copy
import sys
import unittest
from pathlib import Path

import numpy as np

from street_review import FORK, carriageway, require_clear, review
from survey import write


def rejects(check, fragment):
    try:
        check()
    except ValueError as err:
        if fragment in str(err):
            return
        raise
    raise AssertionError("accepted " + fragment)


def clip_lane():
    # The old lane extends across the outside verge. Clipping must keep
    # the visible in-road piece at its own Y, never the supporting plane.
    lane = np.array([[[0.0, 2.0, 0.0], [0.0, 4.0, 2.0], [2.0, 4.0, 0.0]]])
    contact = np.array([[[0.0, 0.0, 0.0], [0.0, 0.0, 1.0], [1.0, 0.0, 0.0]]])
    p = carriageway(lane, contact)
    return p


class StreetReview(unittest.TestCase):
    def test_visible_lane_keeps_its_plane_at_the_contact_boundary(self):
        p = clip_lane()
        self.assertEqual(p.shape, (1, 3, 3))
        np.testing.assert_allclose(p[:, :, 1], p[:, :, 0] + p[:, :, 2] + 2)
        self.assertEqual(np.max(p[:, :, ::2]), 1)

    def test_neighbouring_supports_do_not_double_count_an_overlap(self):
        lane = np.array([[[0., 1., 0.], [0., 1., 2.], [2., 1., 0.]]])
        deck = np.repeat(lane, 2, axis=0)
        deck[0, :, 1] = -2.
        deck[1, :, 1] = 3.
        p = carriageway(lane, deck)
        self.assertEqual(p.shape, (1, 3, 3))
        np.testing.assert_allclose(p[:, :, 1], 1.)


def audit(engine, base, survey, client, report):
    rejects(lambda: review(engine, base, survey), "mounted West")
    data = review(engine, base, client)
    require_clear(data)
    after = data["after"]
    assert after["footway"]["treads"]["samples"] == 2 * 7 * 37
    assert after["lighting"]["native"] == 4
    assert data["before"]["lighting"]["posts"] == after["lighting"]["posts"] + 1
    for section, key, field, changed in (
        ("footway", FORK[2], "missing", 1),
        ("footway", "landing", "over8cm", 1),
        ("footway", "treads", "samples", 0),
        ("intersections", "roadBank", "highestM", 0.0),
        ("intersections", "quaySoil", "aboveM2", 0.000001),
        ("anchors", "huashan.shore", "activeY", -2.7),
        ("anchors", "huashan.westgarden", "id", "surface.roadbed-edge.0.0"),
    ):
        bad = copy.deepcopy(data)
        bad["after"][section][key][field] = changed
        rejects(lambda bad=bad: require_clear(bad), key)
    bad = copy.deepcopy(data)
    bad["after"]["lighting"]["maxGapM"] = 0.0121
    rejects(lambda: require_clear(bad), "lamp")
    write(report, data)
    print(data["world"], data["verifiedPages"], after["footway"]["pavedSurface"], after["lighting"])


if __name__ == "__main__":
    if len(sys.argv) == 1:
        unittest.main()
    else:
        audit(*map(Path, sys.argv[1:]))
