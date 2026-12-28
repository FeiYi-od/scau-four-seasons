# SPDX-License-Identifier: MIT
"""The grass stencil follows actual path elevations and cutouts."""
from pathlib import Path
import sys
import unittest

import numpy as np
import shapely as sh

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/inspection/sitefit'))
from path_roots import APRON, outline, panels as authored_panels
from strip_fit import contact, clearance, solve, separate


def panels(x,z,y=0.066):
    a,b,c,d = (x,y,z),(x+1,y,z),(x,y,z+1),(x+1,y,z+1)
    return [[a,c,b],[b,c,d]]


class Planting(unittest.TestCase):
    def test_preserve_island_and_grade_separation(self):
        p = np.array([t for x in range(3) for z in range(3) if (x,z)!=(1,1)
                      for t in panels(x,z)]+panels(1,1,2.)+panels(4,0,-.7))
        a, mask = outline(p,lambda q: np.zeros(len(q)))
        self.assertEqual(a.area,8)
        xy = np.array(mask['points']).reshape(-1,2)+mask['origin']
        faces = xy[np.array(mask['indices']).reshape(-1,3)]*.001
        region = sh.coverage_union_all(sh.polygons(faces))
        self.assertTrue(sh.contains_xy(region,1+APRON,1.5))
        self.assertFalse(sh.contains_xy(region,1.5,1.5))
        self.assertFalse(sh.contains_xy(region,4.5,.5))
        self.assertFalse(sh.contains_xy(region,3+APRON+.04,1.5))
        self.assertEqual(outline(p[::-1],lambda q: np.zeros(len(q)))[1],mask)

    def test_entry_tiles_share_the_grade_test_but_not_line_or_skirt_ink(self):
        class Entrance:
            node = {'name': 'hscourts-entries-mesh'}
            repeated = False
            index = np.arange(12).reshape(-1,3)

            def attrib(self, key):
                if key != 'COLOR_0':
                    raise KeyError(key)
                return np.array([(105,78,58)]*3 + [(142,136,128),(146,139,128),(149,142,133)] +
                                [(72,68,63)]*3 + [(97,35,23)]*3) / 255

            def positions(self):
                tiles = np.array(panels(0,0)+panels(2,0))
                tiles[-1] = tiles[-1,::-1]
                return tiles.reshape(-1,3)

        part = Entrance()
        np.testing.assert_array_equal(authored_panels(part), panels(0,0))
        part.node = {'name': 'other-detail'}
        self.assertIsNone(authored_panels(part))

    def test_full_width_stone_is_bound_to_its_author_and_not_the_street(self):
        class Stone:
            repeated = False
            index = np.arange(12).reshape(-1,3)

            def attrib(self, key):
                if key != 'COLOR_0':
                    raise KeyError(key)
                return np.repeat([(147,136,121),(100,91,77),(104,96,83),(105,94,83)],3,axis=0)/255

            def positions(self):
                return np.array(panels(0,0)+panels(2,0)).reshape(-1,3)

        stone = Stone()
        for key in ('hslake','hslane','hseast','other'):
            stone.node = {'name': key+'-road_mesh-0'}
            self.assertIsNone(authored_panels(stone))
            found = authored_panels(stone,court=True)
            if key=='other':
                self.assertIsNone(found)
                continue
            expected = [1,2] if key=='hseast' else [0]
            np.testing.assert_array_equal(found,stone.positions()[stone.index[expected]])

    def test_no_projection_on_unverified_high_spans(self):
        top, mask = outline(np.array(panels(-1000,-230,4)),lambda q: np.zeros(len(q)))
        self.assertTrue(top.is_empty)
        self.assertIsNone(mask)


class Lamination(unittest.TestCase):
    def test_opposite_diagonals_reveal_a_hidden_crossing(self):
        # All four corners have a centimetre of clearance. At the centre
        # the red inlay cuts through the deck between the two high corners.
        bed = np.array([[0.,0,0],[1.,.12,0],[1.,0,1],[0.,.12,1]])
        seed = np.vstack([bed,bed+[0.,.01,0]])
        top = np.array([[4,5,6],[6,7,4]])
        base = np.array([[0,1,3],[3,1,2]])
        pair = contact(seed,top,base,.01)
        self.assertAlmostEqual(clearance(seed,pair).min(),-.11)
        for above in (False,True):
            pos = seed.copy()
            solve(pos,[pair])
            prior = pos.copy()
            separate(pos,pair,above)
            gaps = clearance(pos,pair)
            self.assertGreaterEqual(gaps.min(),.00349)
            self.assertLess(gaps.max(),.05)
            np.testing.assert_array_equal(pos[:,[0,2]],seed[:,[0,2]])
            locked = base if above else top
            np.testing.assert_array_equal(pos[locked],prior[locked])


if __name__=='__main__':
    unittest.main()
