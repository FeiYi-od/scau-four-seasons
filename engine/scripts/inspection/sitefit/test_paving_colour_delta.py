# SPDX-License-Identifier: MIT
"""Offline delta tests, including the positive evidence missing in v1 jump lists."""
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import tempfile
import unittest

from paving_colour import colours
from paving_colour_delta import against, compare


def contact(left=1, right=2, low=0., high=2., *, broken=False, gap=0., grade=0., role="asphalt"):
    rows = []
    status = [7, 0 if broken else 7]
    for i, f in enumerate((left, right)):
        line = [[x, grade * i, i * gap] for x in (low, high)]
        rows.append(dict(asset="lane", sha256="a" * 64, node="roads", material="plain",
                         source="survey.lane", face=f, side=i, line=line,
                         proposedDeck=[status[i]] * 3))
    return dict(kind=role, profile="near" if gap > .001 else "fitted" if gap else "shared",
                origins=rows, metres=high - low, rgb=["797b77", "727575"],
                mapped=["5f6361", "63696c" if broken else "5f6361"],
                decks=[[0, s] for s in status])


def report(*sites):
    return dict(schema=1, world="map", geometry="wsp", rect=[-4, -4, 5, 5],
                thresholdsMm=dict(fitted=1, near=10, step=240),
                glb=dict(fixed="models", streetTone="5f6361"),
                close=dict(sites=[]), distant=dict(sites=[]), joined=dict(sites=list(sites)))


class TestStreetDelta(unittest.TestCase):
    def test_reverse_and_equal_counts_do_not_hide_another_seam(self):
        a = report(contact(), contact(3, 4, broken=True))
        b = report(contact(broken=True), contact(3, 4))
        diff = compare(a, b)
        self.assertTrue(diff["failed"])
        self.assertEqual(diff["joined"]["regressions"]["metres"], 2)
        self.assertEqual(diff["joined"]["resolved"]["metres"], 2)
        self.assertEqual(diff["joined"]["regressions"], compare(b, a)["joined"]["resolved"])
        self.assertFalse(compare(a, a)["failed"])
        self.assertEqual(compare(a, a)["joined"]["existing"]["metres"], 2)

    def test_wsp_uses_original_page_face_and_grade_not_ordinal_or_raw_rgb(self):
        def side(mapped, ordinal):
            data = report()
            data["streetId"] = "path.asphalt"
            row = contact()
            row.update(mapped=mapped, decks=[[None, None], [None, None]])
            for i, origin in enumerate(row["origins"]):
                row["origins"][i] = dict(page=f"page{i}", chunk=1, band=i, fragment=4,
                                         face=i, ordinal=ordinal, line=origin["line"], ink=row["rgb"][i]+"05")
            data["close"]["sites"].append(row)
            return data
        first = side(["111111", "111111"], 1)
        other_tone = side(["222222", "222222"], 3)
        gap = side(["222222", "111111"], 3)
        self.assertFalse(compare(first, other_tone)["failed"])
        self.assertTrue(compare(first, gap)["failed"])
        gap["close"]["sites"][0]["origins"][0]["page"] = "new-page"
        self.assertFalse(compare(first, gap)["failed"])

    def test_split_and_reversed_ends_use_only_the_common_interval(self):
        old = report(contact(high=1.), contact(low=1., high=2.))
        for r in old["joined"]["sites"]:
            r["origins"].reverse()
            for o in r["origins"]:
                o["line"].reverse()
        new = report(contact(low=.75, high=3., broken=True), contact(low=1., high=1.5, broken=True))
        d = compare(old, new)["joined"]
        self.assertEqual((d["regressions"]["metres"], d["unmatched"]["metres"]), (1.25, 1.))

    def test_nearby_stripes_lawns_and_high_decks_never_fail_the_gate(self):
        for row in [contact(broken=True, gap=.008), contact(broken=True, grade=.25),
                    *(contact(broken=True, role=k) for k in ("turf", "paving", "road-edge", "stripe"))]:
            diff = compare(report(contact()), report(row))
            self.assertFalse(diff["failed"])
        d = compare(report(contact()), report(contact(broken=True, gap=.008)))
        self.assertEqual(d["joined"]["sourceMetres"]["reviewNeighbour"], 2.)

    def test_signed_old_positive_evidence_not_site_disappearance(self):
        new = report(contact(broken=True))
        old = report(contact(1, 3), contact(2, 4))
        self.assertEqual(compare(old, new)["joined"]["regressions"]["sites"][0]["proof"], "signedFaces")
        for key in ("world", "geometry"):
            other = deepcopy(old)
            other[key] = "changed"
            self.assertFalse(compare(other, new)["failed"])
        self.assertFalse(compare(report(), new)["failed"])
        self.assertFalse(compare(report(contact(2, 4)), new)["failed"])
        old["glb"]["fixed"] = "different"
        self.assertFalse(compare(old, new)["failed"])

    def test_model_registration_runs_are_face_scoped(self):
        old = report()
        old["glb"]["tops"] = [dict(asset="lane", sha256="a" * 64, node="roads", material="plain",
                                   kind="asphalt", deck=[7, 7], registered=[[1, 2]])]
        self.assertTrue(compare(old, report(contact(broken=True)))["failed"])
        self.assertFalse(compare(old, report(contact(2, 3, broken=True)))["failed"])

    def test_no_global_exemption_for_authored_model(self):
        first, second = report(contact()), report(contact(broken=True))
        draw = dict(asset="lane", sha256="a" * 64, node="roads", material="plain",
                    firstFace=2, faces=10, drawing="signed", texture="own")
        second["glb"]["authored"] = [draw]
        self.assertFalse(compare(first, second)["failed"])
        draw["firstFace"] = 3
        self.assertTrue(compare(first, second)["failed"])
        draw.update(firstFace=2, sha256="b" * 64)
        self.assertTrue(compare(first, second)["failed"])

    def test_legacy_palette_and_position_or_signature_changes_are_review_only(self):
        old, new = report(contact()), report(contact(broken=True))
        old.pop("distant")
        old["glb"]["streetTone"] = None
        self.assertFalse(compare(old, new)["failed"])
        self.assertEqual(compare(old, new)["skipped"], ["distant"])
        self.assertEqual(colours(dict(schema=1, units="m", up="+Y", finishes=[])), {})
        old = report(contact())
        new["joined"]["sites"][0]["origins"][1]["sha256"] = "different"
        self.assertFalse(compare(old, new)["failed"])
        for o in old["joined"]["sites"][0]["origins"]:
            for p in o["line"]:
                p[1] += 2
        self.assertFalse(compare(old, report(contact(broken=True)))["failed"])

    def test_link_to_reference_bytes_and_refuse_malformed_rows(self):
        current = report(contact(broken=True))
        with tempfile.TemporaryDirectory() as temp:
            ref = Path(temp) / "baseline.json"
            raw = json.dumps(report(contact()), indent=2).encode()
            ref.write_bytes(raw)
            result = against(ref, current)
            self.assertEqual(result["referenceSHA256"], sha256(raw).hexdigest())
            self.assertEqual((result["baseline"], result["world"]), ("map", "map"))
        current["joined"]["sites"][0]["metres"] += 10
        with self.assertRaisesRegex(ValueError, "length"):
            compare(report(), current)
        with self.assertRaisesRegex(ValueError, "rect"):
            compare(report(), {**report(), "rect": []})


if __name__ == "__main__":
    unittest.main()
