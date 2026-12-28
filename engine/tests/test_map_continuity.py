# SPDX-License-Identifier: MIT
"""Protect near details without needing author archives, Blender or recorded footage."""
from pathlib import Path
import copy
import sys
import tempfile
import unittest

import numpy as np

ENGINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ENGINE/'scripts/inspection/continuity'))
import facades  # noqa: E402
import source_audit as audit  # noqa: E402
from roster import Source, read, write  # noqa: E402
from reserve import reserve  # noqa: E402


def chair():
    return dict(source='hall', group='dining', name='chair', row=0, mesh=0, kind='fitting',
                packets=[], lod=[6, 2], lost=[], state='selected', kept=[[0, 0, 0], [1, 1, 1]])


def survey(*rows):
    return dict(schema=1, rows=list(rows), unboundSelections=[])


class SourceCoverage(unittest.TestCase):
    def test_thin_faces_may_drop_but_seat_only_is_not_a_chair(self):
        raw = np.array([[0., 0., 3.692], [.45, .5, 4.53]])
        seat = np.array([[.005, .03, 4.072], [.435, .47, 4.15]])
        self.assertEqual(audit.dropped(raw, seat), ['foot', 'top'])
        self.assertFalse(audit.dropped(raw, raw+[.001, .001, .001]))

    def test_both_additive_lods_and_repeat_placements(self):
        earlier = survey(chair())
        moved = survey(dict(chair(), row=50, lod=[0, 3]))
        self.assertFalse(list(audit.regressions(earlier, moved)))
        shortened = survey(dict(chair(), kept=[[0, 0, .4], [1, 1, .48]], lost=['foot', 'top']))
        self.assertIn('foot', next(audit.regressions(earlier, shortened))[1])
        self.assertTrue(list(audit.regressions(earlier, survey())))
        self.assertTrue(list(audit.regressions(earlier, survey(dict(chair(), lod=[0, 0])))))
        supplement = survey(dict(chair(), packets=['west'], state='packet', lod=[0, 0]))
        self.assertFalse(list(audit.regressions(earlier, supplement)))
        self.assertTrue(list(audit.regressions(supplement, earlier)))
        self.assertTrue(list(audit.regressions(earlier, dict(moved, staleReceipts=['hall']))))
        self.assertTrue(list(audit.regressions(earlier, dict(moved, unboundSelections=[['g', 'unknown']]))))
        self.assertRaises(ValueError, list, audit.regressions(earlier, survey(chair(), chair())))

    def test_additive_coverage_and_sparse_material_round_trip(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            m = np.eye(3, 4)
            points = np.array([[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1]], '<f4')
            index = np.array([[0, 1, 2], [1, 2, 3]], '<i4')
            ink = np.array([2, 1], '<u2')
            (root/'hall.bin').write_bytes(points.tobytes()+index.tobytes()+ink.tobytes())
            m2 = m.copy()
            m2[1, 3] = -6
            write(root/'hall.json', dict(
                meshes=[['chairs', 0, 4, 2]], materials=[[0, 'unused', 'aaaaaa'], [1, 'a', '010203'], [2, 'b', '654321']],
                items=[['dining', 'chair', 0, m.tolist(), 'MESH'], ['dining', 'chair.001', 0, m2.tolist(), 'MESH']]))
            sel = [['dining', 'chair', 0, 1, [0, 0, 0], [1, 1, 0]],
                   ['dining', 'chair', 1, 1, [1, 0, 0], [1, 1, 1]]]
            write(root/'selected.json', sel)
            rows = audit.selected_rows(root/'selected.json')
            model = Source(root, 'hall')
            obj = audit.summarize(model, 0, rows['dining', 'chair'], [], '')
            self.assertEqual(obj['state'], 'selected')
            self.assertEqual(obj['lost'], [])
            write(root/'selected.json', sel+[sel[1]])
            self.assertRaises(ValueError, audit.selected_rows, root/'selected.json')
            report = survey(obj, audit.summarize(model, 1, {}, [], ''))
            report['inputs'] = {f.name: audit.digest(f) for f in root.glob('hall.*')}
            proof = reserve(root, report, 'hall', 'dining', 'chair.*', root/'trial')
            self.assertEqual((proof['prototypes'], proof['objects'], proof['materials']), (1, 2, 2))
            self.assertEqual((proof['storedFaces'], proof['instancedFaces']), (2, 4))
            self.assertEqual(Source(root/'trial', 'near').mesh(1)[0][0, 1], -6)
            report['rows'].pop()
            self.assertRaises(ValueError, reserve, root, report, 'hall', 'dining', 'chair.*', root/'missing')
            (root/'hall.bin').write_bytes(b'changed')
            self.assertRaises(ValueError, reserve, root, report, 'hall', 'dining', 'chair', root/'stale')


class FacadeCoverage(unittest.TestCase):
    def setUp(self):
        plot = dict(id='gallery', inventory=[], name='gallery', p=[6, 0, 1],
                    area='north', base=0, shape=[[[[0, 0], [12, 0], [12, 6], [0, 6]]]])
        self.probes = facades.Perimeters([plot])

    def report(self):
        return dict(schema=1, method={}, rows=list(self.probes.report()))

    def test_ground_or_side_wall_cannot_hide_a_missing_front(self):
        wrong = np.array([[[0, 0, 0], [12, 0, 0], [0, 0, 12]],
                          [[6, 0, 1], [6, 2, 1], [6, 2, 5]],
                          [[0, -3, 0], [12, -3, 0], [12, -1, 0]]], dtype=float)
        self.probes.observe(wrong, facades.FIXED)
        self.assertEqual(self.report()['rows'][0]['profiles'][0], '0'*12)
        wall = np.array([[[0, 0, 0], [12, 0, 0], [0, 3, 0]]], dtype=float)
        self.probes.observe(wall, facades.RETIRED)
        missing = self.report()
        self.assertEqual(missing['rows'][0]['losses'][0]['m'], 12)
        self.probes.observe(wall, facades.DETAIL)
        complete = self.report()
        self.assertFalse(complete['rows'][0]['losses'])
        self.assertFalse(list(facades.regressions(missing, complete)))
        self.assertTrue(list(facades.regressions(complete, missing)))
        changed = copy.deepcopy(complete)
        changed['rows'][0]['outline'] = 'different'
        self.assertTrue(list(facades.regressions(complete, changed)))

    def test_missing_span_is_not_hidden_by_its_corner(self):
        self.assertFalse(facades.runs([True]*5, np.arange(5), 1.))
        self.assertEqual(facades.runs([True]*6, np.arange(6), 1.)[0]['m'], 6.)
        self.assertFalse(facades.runs([True]*6, np.arange(6), .98))

    def test_shipped_south_return_still_covers_the_measured_line(self):
        root = ENGINE/'content/campus'
        geometry = read(root/'atlas.json')['geometry']['sha256']
        market = next(p for p in read(root/'plots.json') if 'SS-001' in p['inventory'])
        probes = facades.Perimeters([market])
        for row, _, points in facades.packets(ENGINE, geometry):
            if row['host'] == market['id']:
                probes.observe(points, facades.DETAIL)
        # Probe the actual restored line, independent of winding or polygon start.
        p = probes.p
        along = (p[:, 0] > -328) & (p[:, 0] < -288) & (p[:, 1] > 85.8)
        self.assertGreaterEqual(np.count_nonzero(along), 38)
        self.assertTrue(np.all(probes.flags[along] & facades.DETAIL))


if __name__ == '__main__':
    unittest.main()
