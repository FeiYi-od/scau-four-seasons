# SPDX-License-Identifier: MIT
"""Run with python3 -E -S -B src/districts/yanshan/dorm8_test.py."""
from collections import Counter, defaultdict
import importlib.util
import json
import math
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from scene import MeshCollector


def volume(part):
    total = 0.0
    for face in part['faces']:
        a = part['verts'][face[0]]
        for j in range(1, len(face) - 1):
            b = part['verts'][face[j]]
            c = part['verts'][face[j + 1]]
            total += (a[0] * (b[1] * c[2] - b[2] * c[1])
                      - a[1] * (b[0] * c[2] - b[2] * c[0])
                      + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6.0
    return total


def boxes(site):
    """从合并后的部件里按 8 顶点还原单个轴对齐盒子；圆柱/斜梁/立体字等非轴对齐盒子跳过。"""
    for part in site['parts']:
        verts = part['verts']
        if len(verts) % 8:
            continue
        for i in range(0, len(verts), 8):
            chunk = verts[i:i + 8]
            spans = [sorted({round(v[k], 6) for v in chunk}) for k in range(3)]
            if any(len(s) != 2 for s in spans):
                continue
            yield part['name'], (spans[0][0], spans[0][1], spans[1][0], spans[1][1],
                                 spans[2][0], spans[2][1])


def exposed_coplanar(site, cell=2.0):
    """同向且外露的共面重合：最短边超过 60 mm 即判失败。"""
    items = list(boxes(site))
    grid = defaultdict(list)
    for n, (_, b) in enumerate(items):
        for cx in range(int(math.floor(b[0] / cell)), int(math.floor(b[1] / cell)) + 1):
            for cy in range(int(math.floor(b[2] / cell)), int(math.floor(b[3] / cell)) + 1):
                grid[cx, cy].append(n)

    def inside(point):
        x, y, z = point
        for n in grid.get((int(math.floor(x / cell)), int(math.floor(y / cell))), ()):
            b = items[n][1]
            if b[0] < x < b[1] and b[2] < y < b[3] and b[4] < z < b[5]:
                return True
        return False

    planes = defaultdict(list)
    for n, (_, b) in enumerate(items):
        for axis in range(3):
            low, high = b[2 * axis], b[2 * axis + 1]
            u, v = [k for k in range(3) if k != axis]
            rect = (b[2 * u], b[2 * u + 1], b[2 * v], b[2 * v + 1])
            for plane, side in ((low, -1), (high, 1)):
                planes[(axis, round(plane, 6), side)].append((n, rect))

    bad = []
    for (axis, plane, side), group in planes.items():
        for i in range(len(group)):
            for j in range(i + 1, len(group)):
                n1, r1 = group[i]
                n2, r2 = group[j]
                if n1 == n2:
                    continue
                du = min(r1[1], r2[1]) - max(r1[0], r2[0])
                dv = min(r1[3], r2[3]) - max(r1[2], r2[2])
                if du <= 1e-6 or dv <= 1e-6:
                    continue
                u, v = [k for k in range(3) if k != axis]
                probe = [0.0, 0.0, 0.0]
                probe[axis] = plane + side * 0.05
                probe[u] = (max(r1[0], r2[0]) + min(r1[1], r2[1])) / 2
                probe[v] = (max(r1[2], r2[2]) + min(r1[3], r2[3])) / 2
                if not inside(probe) and min(du, dv) > 0.06:
                    bad.append((items[n1][0], items[n2][0], 'xyz'[axis],
                                round(plane, 3), round(du, 3), round(dv, 3)))
    return bad


class YanshanDorm8(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location('yanshan_dorm8_test_mod', HERE / 'dorm8.py')
        cls.mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.mod)
        cls.mesh = MeshCollector()
        cls.mesh.district = 'yanshan'
        cls.mod.build(cls.mesh)
        cls.site = cls.mesh.sites['yanshan-dorm-8']
        cls.status = json.loads((HERE / 'dorm8.json').read_text(encoding='utf-8'))

    def test_site_and_replacement(self):
        self.assertEqual(self.site['pad'], '613936877')
        record = self.status['sites'][0]
        self.assertEqual(record['id'], 'yanshan-dorm-8')
        self.assertEqual(record['ids'], ['613936877'])
        self.assertEqual(record['replaceIds'], ['613936877'])
        self.assertEqual(record['xy'], list(self.mod.SITE[2]))

    def test_closed_manifold_and_positive_volume(self):
        for part in self.site['parts']:
            edges = Counter((a, b) for f in part['faces'] for a, b in zip(f, f[1:] + f[:1]))
            self.assertTrue(all(edges[a, b] == edges[b, a] == 1 for a, b in edges), part['name'])
            self.assertGreater(volume(part), 0.0, part['name'])

    def test_report_matches_status(self):
        report = self.mesh.report()[0]
        self.assertEqual(self.status['localCheck']['shell'], report)
        self.assertLess(report['triangles'], 180000)

    def test_no_exposed_coplanar_faces(self):
        bad = exposed_coplanar(self.site)
        self.assertEqual(bad, [], '外露面共面会导致黑缝：%s' % bad[:6])

    def test_clearance_to_neighbours_and_north_road(self):
        bounds = self.mesh.report()[0]['bounds']
        # 2 栋北墙 y=576.1、9 栋西墙 x=-33.6、7 栋东墙 x=-155.8
        self.assertGreater(bounds[1] - 576.1, 18.0)
        self.assertGreater(-33.6 - bounds[3], 12.0)
        self.assertGreater(bounds[0] - (-155.8), 30.0)
        # 北侧路缘 y=622.55（双排外侧车棚、电动车及树冠不得占道）
        self.assertLess(bounds[4], 622.50)

    def test_letters_and_props(self):
        glyphs = json.loads((HERE / 'dorm8_letters.json').read_text(encoding='utf-8'))
        for ch in '校园超市燕山店关东煮天润图文快印幸运咖现磨啡研8栋':
            self.assertIn(ch, glyphs)
        names = {p['name'] for p in self.site['parts']}
        for required in ('南超市字', '南关东煮字', '南快印字', '幸运咖字北', '幸运咖字西', '门牌字',
                         '南面晾衣杆', '南面挂衣', '北面晾衣杆', '北面挂衣', '小院树干', '东北角树干', '西南角树干'):
            self.assertIn(required, names, required)
        for row, count in (('内排', 18), ('外排', 14), ('小院', 4)):
            self.assertEqual(sum(n.startswith(row+'电动车') and n.endswith('轮') for n in names), count)
        self.assertGreater(sum(1 for n in names if '充电桩' in n), 0)

    def test_storeys_and_bays(self):
        def count(label):
            return sum(len(p['verts']) // 8 for p in self.site['parts'] if p['name'] == label)

        self.assertEqual(count('南面扶手1'), 16)
        self.assertEqual(count('南面扶手8'), 16)
        self.assertEqual(count('南面砖柱1'), 15)
        self.assertEqual(count('北面扶手1'), 14)
        self.assertEqual(count('北面扶手8'), 14)
        self.assertEqual(count('北面砖柱1'), 13)
        self.assertEqual(count('北翼二层砖栏'), 1)
        self.assertEqual(count('北翼扶手2'), 2)
        self.assertEqual(count('南面门扇8'), 16)
        self.assertEqual(count('北面门扇8'), 14)
        self.assertEqual(count('南面扶手9'), 0)
        self.assertEqual(count('北面扶手9'), 0)
        self.assertEqual(count('南面空调1'), 30)
        self.assertEqual(count('幸运咖招牌北'), 1)
        self.assertEqual(count('幸运咖招牌西'), 1)
        self.assertGreater(sum(1 for p in self.site['parts'] if '北内棚隔墙' in p['name']), 0)
        self.assertGreater(sum(1 for p in self.site['parts'] if '北外棚隔墙' in p['name']), 0)
        self.assertEqual(sum(1 for p in self.site['parts'] if '西山墙玻璃' in p['name']), 0)

    def test_east_steps_closed_and_inside_footprint(self):
        skip = ('散水', '空调', '招牌', '车棚', '内棚', '外棚', '压顶', '顶板',
                '板边', '挑梁', '雨棚', '白柱', '白横带', '白竖带', '灯箱', '小院',
                '北翼二层', '字', '门牌', '晾衣', '挂衣', '电动车', '充电', '灭火器',
                '树', '灌木', '绿篱', '消火栓', '伞', '椅', '副招')
        all_boxes = list(boxes(self.site))
        for name, b in all_boxes:
            if any(k in name for k in skip):
                continue
            cx, cy = (b[0] + b[1]) * 0.5, (b[2] + b[3]) * 0.5
            self.assertTrue(
                any(x0 - 0.01 <= cx <= x1 + 0.01 and y0 - 0.01 <= cy <= y1 + 0.01
                    for _, x0, x1, y0, y1 in self.mod.BLOCKS),
                f'墙体中心超出轮廓: {name} ({cx:.3f}, {cy:.3f})',
            )

        def hit(x, y, z):
            return any(b[0] <= x <= b[1] and b[2] <= y <= b[3] and b[4] <= z <= b[5]
                       for _, b in all_boxes)

        for x_in, y0, y1, label in (
            (-55.74, 614.68, 616.53, '东阶一东'),
            (-51.74, 606.48, 610.92, '东阶二东'),
        ):
            for z in (1.5, 5.5):
                y = y0 + 0.15
                while y <= y1 - 0.15:
                    self.assertTrue(hit(x_in, y, z), f'{label} 漏墙: ({x_in}, {y:.2f}, {z})')
                    y += 0.25

    def test_height_stack(self):
        mod = self.mod
        self.assertAlmostEqual(mod.ROOF_Z, 4.05 + 8 * 3.05, places=6)
        bounds = self.mesh.report()[0]['bounds']
        self.assertAlmostEqual(bounds[5], mod.ROOF_Z + 3.70, delta=0.02)
        self.assertGreaterEqual(bounds[2], -1.35)


if __name__ == '__main__':
    unittest.main()
