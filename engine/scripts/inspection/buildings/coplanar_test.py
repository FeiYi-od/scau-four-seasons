# SPDX-License-Identifier: MIT
"""From engine/: python -IB scripts/inspection/buildings/coplanar_test.py"""
import sys
import unittest
from dataclasses import dataclass, replace
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coplanar as cp


@dataclass
class Piece:
    """Local source.Part contract, no campus bundle or authoring GLB needed."""
    key: str
    position: np.ndarray
    faces: np.ndarray
    normal: np.ndarray
    uv: np.ndarray | None = None
    colors: np.ndarray | None = None
    name: str = "Trim"
    material: int = 4
    finish: str | None = None

    @property
    def triangles(self):
        return self.position[self.faces]


def panel(key, xyz):
    p = np.array(xyz, float)
    f = np.arange(len(p)).reshape(-1, 3)
    normals = np.repeat(cp._normals(p[f])[0], 3, axis=0)
    return Piece(key, p, f, normals, p[:, :2]/4, np.column_stack((p/4, np.ones(len(p)))))


def box(key, x):
    p = np.array([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
                  [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], float)
    q = np.array([[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4],
                  [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
    f = q[:, [[0, 1, 2], [0, 2, 3]]].reshape(-1, 3)
    return panel(key, p[f].reshape(-1, 3) + [x, 0, 0])


def area(part):
    return cp._normals(part.triangles)[1].sum()/2


class Coplanar(unittest.TestCase):
    def setUp(self):
        self.spec = {"glb": {"sha256": "a"*64}}
        self.a = panel("2.0", [[0, 0, 0], [4, 0, 0], [0, 4, 0]])
        self.b = panel("1.1", [[.5, .5, 0], [1.5, .5, 0], [.5, 1.5, 0]])
        self.parts = [self.a, self.b]
        self.cuts = [[self.a.key, self.b.key]]

    def apply(self, parts, cuts, sockets=None):
        rule = cp.prepare(parts, self.spec, cuts, sockets)
        return cp.resolve(parts, dict(self.spec, coplanar=rule))

    def test_identity_report_and_selective_clipping(self):
        out, evidence = cp.resolve(self.parts, self.spec)
        self.assertIs(out, self.parts)
        self.assertFalse(evidence)
        self.assertEqual(list(cp.audit(out)), [("2.0", 0, "1.1", 0, "+z", False, .5)])
        out, evidence = self.apply(self.parts, self.cuts)
        under, over = out
        self.assertIs(over, self.b)
        self.assertEqual((under.key, under.material, under.name), ("2.0", 4, "Trim"))
        self.assertAlmostEqual(area(under), 7.5)
        self.assertAlmostEqual(area(self.a), 8)
        self.assertEqual(len(self.a.position), 3)
        self.assertEqual(list(cp.audit(out)), [])
        self.assertEqual(evidence["parts"]["2.0"]["faces"], [[0, 0, 6, .5, [["1.1", 0]]]])
        np.testing.assert_allclose(under.uv, under.position[:, :2]/4)
        np.testing.assert_allclose(under.colors[:, :3], under.position/4)
        np.testing.assert_allclose(under.colors[:, 3], 1)
        np.testing.assert_allclose(under.normal[:, 2], 1)
        self.assertTrue(np.all(cp._normals(under.triangles)[0][:, 2] > .99999))

    def test_shared_edge_slope_back_and_different_layer_do_not_cut(self):
        back = replace(self.b, faces=self.b.faces[:, ::-1])
        self.assertTrue(next(cp.audit([self.a, back]))[5])
        for top in [back, replace(self.b, position=self.b.position + [0, 0, .0001]),
                    panel("1.1", [[0, 0, 0], [0, 1, 0], [-1, 0, 0]]),
                    panel("1.1", [[0, 0, -.1], [1, 0, .1], [0, 1, 0]])]:
            with self.assertRaisesRegex(ValueError, "without a source intersection"):
                self.apply([self.a, top], self.cuts)

    def test_same_primitive_only_selected_axis(self):
        points = np.vstack([self.a.position, self.b.position])
        stairs = panel("1.0", np.vstack([points[:, [1, 2, 0]], points]))
        [result], receipt = self.apply([stairs], [["1.0", "1.0", "+y"]])
        self.assertEqual(receipt["counts"], [1])
        self.assertAlmostEqual(area(result), 16.5)
        self.assertEqual([x[4] for x in cp.audit([result])], ["+z"])
        np.testing.assert_array_equal(result.faces[-3:], stairs.faces[-3:])

    def test_only_closed_intersecting_solids_allow_reciprocal_cut(self):
        a, b = box("3.4", 0), box("3.5", .5)
        joint = [["3.4", 0, "3.5", 0]]
        out, _ = self.apply([a, b], [], joint)
        self.assertAlmostEqual(sum(map(area, out)), 8)
        self.assertEqual(list(cp.audit(out)), [])
        for part in out:
            outward = part.triangles.mean(1) - [.75, .5, .5]
            self.assertTrue(np.all((cp._normals(part.triangles)[0]*outward).sum(1) > 0))
        for bad in [box("3.5", 1), box("3.5", 1.3), replace(b, faces=b.faces[:-1]),
                    replace(b, faces=np.vstack([b.faces[:-1], b.faces[0]]))]:
            with self.assertRaises(ValueError):
                self.apply([a, bad], [], joint)

    def test_signed_recipe_locks_glb_channels_and_priority(self):
        rule = cp.prepare(self.parts, self.spec, self.cuts)
        spec = dict(self.spec, coplanar=rule)
        for changed in [replace(self.b, uv=self.b.uv+.01), replace(self.b, material=55),
                        replace(self.b, normal=-self.b.normal), replace(self.b, colors=None),
                        replace(self.b, position=self.b.position+.01)]:
            with self.assertRaisesRegex(ValueError, "Changed source"):
                cp.resolve([self.a, changed], spec)
        for diff in [{"glb": {"sha256": "b"*64}},
                     {"coplanar": dict(rule, cuts=[["1.1", "2.0"]])}]:
            with self.assertRaisesRegex(ValueError, "Changed source"):
                cp.resolve(self.parts, spec | diff)

    def test_signed_source_ulp_never_widens_unreviewed_or_small_sites(self):
        def layers(z, gap):
            return [replace(self.a, position=self.a.position + [0, 0, z]),
                    replace(self.b, position=self.b.position + [0, 0, z+gap])]

        step = float(np.spacing(np.float32(76.)))
        parts = layers(76, step)
        self.assertEqual(list(cp.audit(parts)), [])
        self.assertEqual(len(list(cp.audit(parts, source_ulp=True))), 1)
        self.assertEqual(list(cp.audit(layers(76, step*2), source_ulp=True)), [])
        self.assertEqual(list(cp.audit(layers(4, step), source_ulp=True)), [])
        self.assertEqual(list(cp.audit(layers(130, step*2), source_ulp=True)), [])
        opt = cp.prepare(parts, self.spec, self.cuts, source_ulp=True)
        old = cp.prepare(parts, self.spec, self.cuts)
        self.assertNotIn("sourceUlp", old)
        self.assertNotEqual(opt["seal"], old["seal"])
        with self.assertRaisesRegex(ValueError, "Changed source"):
            cp.resolve(parts, dict(self.spec, coplanar=dict(old, sourceUlp=True)))
        with self.assertRaisesRegex(ValueError, "precision"):
            cp.resolve(parts, dict(self.spec, coplanar=dict(opt, sourceUlp=2)))
        distant = replace(self.a, key="other", position=self.a.position+[0, 0, 600])
        with self.assertRaisesRegex(ValueError, "without a source"):
            small = layers(4, step) + [distant]
            cp.resolve(small, dict(self.spec, coplanar=cp.prepare(small, self.spec, self.cuts, source_ulp=True)))
        out, _ = cp.resolve(parts, dict(self.spec, coplanar=opt))
        self.assertEqual(list(cp.audit(out, source_ulp=True)), [])
        np.testing.assert_array_equal(out[0].position[:, 2], 76.)
        self.assertIs(out[1], parts[1])

    def test_reject_cycles_retirement_glass_and_terrain_adjustments(self):
        spec = dict(self.spec, coplanar=cp.prepare(self.parts, self.spec, self.cuts))
        with self.assertRaisesRegex(ValueError, "Circular"):
            self.apply(self.parts + [replace(self.b, key="c")],
                       [*self.cuts, ["1.1", "c"], ["c", "2.0"]])
        with self.assertRaisesRegex(ValueError, "whole registered"):
            self.apply(self.parts, [["1.1", "2.0"]])
        for diff in [{"foundation": ["2.0"]}, {"apron": {"fittings": [{"parts": ["1.1"]}]}},
                     {"glass": {"1.1": "pane"}}]:
            with self.assertRaisesRegex(ValueError, "graded"):
                cp.resolve(self.parts, spec | diff)

    def test_seated_stage_pins_the_buried_foot_and_keeps_contacts_intact(self):
        spec = {**self.spec, "pose": [12., 4., -12., 3.], "foundation": ["2.0", "1.1"]}
        cuts = [["2.0", "1.1", "+z"]]
        self.assertIs(cp.resolve_seated(self.parts, spec)[0], self.parts)
        with self.assertRaisesRegex(ValueError, "graded"):
            cp.prepare(self.parts, spec, cuts)
        foot = self.a.position.copy()
        foot[0, 1] -= .3
        graded = [replace(self.a, position=foot), self.b]
        target = cp.prepare_seated(graded, spec, cuts)
        spec["coplanarSeated"] = target
        rows = graded[0].triangles.copy()
        render, audit = cp.resolve_seated(graded, spec)
        self.assertEqual(audit["counts"], [1])
        self.assertAlmostEqual(area(render[0]) + area(render[1]), area(graded[0]))
        np.testing.assert_array_equal(graded[0].triangles, rows)
        self.assertEqual(list(cp.audit(render)), [])
        with self.assertRaisesRegex(ValueError, "Changed seated"):
            cp.resolve_seated(self.parts, spec)
        for edits in [{"pose": [12., 4.01, -12., 3.]}, {"foundation": ["2.0"]}]:
            with self.assertRaisesRegex(ValueError, "Changed seated"):
                cp.resolve_seated(graded, spec | edits)
        with self.assertRaisesRegex(ValueError, "Invalid surface"):
            cp.resolve(graded, dict(self.spec, coplanar=target))

    def test_seated_stage_cannot_reuse_primary_faces_or_mask_steps(self):
        spec = {**self.spec, "pose": [0., 0., 0., 0.], "foundation": ["2.0"]}
        for cut in [["2.0", "1.1"], ["1.1", "2.0", "+z"], ["2.0", "1.1", "-y"]]:
            with self.assertRaisesRegex(ValueError, "seated foundation"):
                cp.prepare_seated(self.parts, spec, [cut])
        for edits in [{"contacts": {"steps": ["1.1"]}}, {"glass": {"1.1": "clear"}},
                      {"apron": {"parts": ["2.0"]}}, {"coplanar": {"cuts": [["1.1", "3.0"]]}}]:
            with self.assertRaisesRegex(ValueError, "graded"):
                cp.prepare_seated(self.parts, spec | edits, [["2.0", "1.1", "+z"]])
        with self.assertRaisesRegex(ValueError, "graded"):
            cp.prepare_seated([self.a, replace(self.b, finish="edge")], spec, [["2.0", "1.1", "+z"]])


if __name__ == "__main__":
    unittest.main()
