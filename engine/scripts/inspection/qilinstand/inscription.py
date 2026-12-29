# SPDX-License-Identifier: MIT
"""West stand, looking west from the track. Local +X faces the camera, +Y is right.

The eight wall-space outlines come from rectified video frames. The campus
crest retains its SVG paths. See INSCRIPTION.md for sources and dimensions.
"""
import json
from pathlib import Path
import re
from xml.etree import ElementTree

from fontTools.pens.basePen import BasePen
from fontTools.svgLib.path import parse_path
import numpy as np
import shapely as sh
from shapely.affinity import rotate, translate

HERE = Path(__file__).resolve().parent
CREST = HERE.parents[2] / 'content/campus/scau-logo-green.svg'
LETTERS = HERE / 'letters.json'
MOTTO = '修德博学求实创新'
SEAL = (-.01, .733)
TOLERANCE = .0018


class Outline(BasePen):
    """Sample curves before reducing complete contours, including counters."""
    def __init__(self, glyphs=None):
        super().__init__(glyphs)
        self.shape = sh.Polygon()

    def _moveTo(self, p):
        self.line = [p]

    def _lineTo(self, p):
        self.line.append(p)

    def _curveToOne(self, a, b, c):
        points = np.asarray((self.line[-1], a, b, c))
        for t in np.linspace(0, 1, 13)[1:]:
            u = 1 - t
            self.line.append((u**3, 3*u*u*t, 3*u*t*t, t**3) @ points)

    def _closePath(self):
        if len(self.line) >= 3:
            ring = sh.Polygon(self.line).buffer(0)
            self.shape = self.shape.symmetric_difference(ring)

    _endPath = _closePath


def glyph(parts):
    """Use measured YZ coordinates without translating or rescaling each glyph."""
    original = sh.MultiPolygon([sh.Polygon(p[0], p[1:]) for p in parts])
    if not original.is_valid:
        raise ValueError('Invalid wall outline')
    # A close pair of strokes (求) can exceed the tolerance in the reverse
    # direction. Check both boundaries and retain more points if needed.
    for factor in (1., .75, .5):
        reduced = original.simplify(TOLERANCE*factor, preserve_topology=True)
        if original.boundary.hausdorff_distance(reduced.boundary) <= TOLERANCE:
            return reduced
    return original


def plate(shape, front, back=None):
    """Triangulate the face and exposed returns. The wall covers the rear."""
    triangles = sh.get_parts(sh.constrained_delaunay_triangles(shape))
    yz = sh.get_coordinates(sh.orient_polygons(triangles)).reshape(-1, 4, 2)[:, :3]
    face = np.full((*yz.shape[:2], 3), front)
    face[:, :, 1:] = yz
    sides = []
    if back is not None:
        for p in sh.get_parts(sh.orient_polygons(shape)):
            for ring in (p.exterior, *p.interiors):
                edge = np.array(ring.coords)
                a = np.column_stack((np.full(len(edge), back), edge))
                b = np.column_stack((np.full(len(edge), front), edge))
                sides.extend((np.stack((a[:-1], a[1:], b[1:]), 1),
                              np.stack((a[:-1], b[1:], b[:-1]), 1)))
    return face, sides


def emblem():
    # The left 94.736-square portion of the campus lockup is the round crest.
    # Keep the central chevrons clipped to their inner circle, as in the SVG.
    svg = ElementTree.parse(CREST)
    clip = sh.Point(47.366, 47.32).buffer(29.195, quad_segs=24)
    relief, lettering = [], []
    for group in svg.getroot().findall('./{*}g/{*}g'):
        for path in group.findall('./{*}g/*'):
            number = int(path.get('id').split('_')[-1])
            # Three narrow strokes of the Latin lettering use rotated rectangles.
            if path.tag.endswith('}rect'):
                x, y, angle = map(float, re.findall(r'-?[\d.]+', path.get('transform')))
                bar = sh.box(0, 0, float(path.get('width')), float(path.get('height')))
                lettering.append(translate(rotate(bar, angle, origin=(0, 0)), x, y))
                continue
            if number < 53102:
                continue
            pen = Outline()
            parse_path(path.get('d'), pen)
            offset = np.zeros(2)
            for node in (group, path):
                offset += np.fromstring(re.fullmatch(r'translate\((.*)\)', node.get('transform'))[1], sep=' ')
            shape = sh.transform(pen.shape, lambda xy: xy + offset)
            if 53103 <= number <= 53107:
                shape = shape.intersection(clip)
            layer = relief if number < 53112 or number >= 53146 else lettering
            layer.append(shape.simplify(.13))
    for layer in (relief, lettering):
        shape = sh.union_all(layer, grid_size=.01)
        yield sh.transform(shape, lambda xy: (xy-47.368)*[.0071, -.0071] + SEAL)


def build(add):
    letters = json.loads(LETTERS.read_bytes())
    for index, char in enumerate(MOTTO):
        face, sides = plate(glyph(letters[char]), .046, 0.)
        key = f'motto-{index+1}'
        add(key, '立体校训 · '+char, '#edbf69', face)
        add(key+'-edge', '校训铜边 · '+char, '#805123', np.concatenate(sides))

    disk = sh.Point(SEAL).buffer(.35, quad_segs=20)
    face, sides = plate(disk, .052, 0.)
    add('seal-edge', '校徽铜座', '#805123', np.concatenate(sides))
    add('seal-face', '校徽金色底盘', '#d9ae60', face)
    relief, lettering = emblem()
    crest, returns = plate(relief, .056, .052)
    ink, _ = plate(lettering, .0535)
    add('seal-green', '校徽绿釉浮雕', '#11603b', np.concatenate([crest, *returns, ink]))


if __name__ == '__main__':
    batches = {}
    build(lambda key, name, colour, triangles: batches.update({key: triangles}))
    print(len(batches), 'batches,', sum(map(len, batches.values())), 'triangles')
