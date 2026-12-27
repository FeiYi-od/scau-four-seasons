# SPDX-License-Identifier: MIT
"""West stand, looking west from the track. Local +X faces the camera, +Y is right.

letters.json contains eight simplified outlines from Ma Shan Zheng, Copyright
2018 The Ma Shan Zheng Project Authors, SIL OFL 1.1. See INSCRIPTION.md for
the font, licence and the university's separately credited crest.
"""
from hashlib import sha256
import json
from pathlib import Path
import re
from xml.etree import ElementTree

from fontTools.pens.basePen import BasePen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
import numpy as np
import shapely as sh
from shapely.affinity import rotate, translate

HERE = Path(__file__).resolve().parent
CREST = HERE.parents[2] / 'content/campus/scau-logo-green.svg'
LETTERS = HERE / 'letters.json'
FONT_SHA = '6d2546bb189c732a8ca29af9e22457b152387d158aa459e4ac2ce1e51788b7fb'
MOTTO = '修德博学求实创新'
CENTRES = (-5.65, -4.35, -2.95, -1.45, 1.45, 2.95, 4.35, 5.65)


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


def extract(font):
    """Optional offline refresh. The normal game build reads no system fonts."""
    if sha256(font.read_bytes()).hexdigest() != FONT_SHA:
        raise ValueError('Expected the Ma Shan Zheng revision in INSCRIPTION.md')
    with TTFont(font) as f:
        glyphs, cmap = f.getGlyphSet(), f.getBestCmap()
        letters = {}
        for char in MOTTO:
            pen = Outline(glyphs)
            glyphs[cmap[ord(char)]].draw(pen)
            shape = sh.set_precision(pen.shape.simplify(2.8), 1)
            letters[char] = [[np.asarray(r.coords[:-1], int).tolist()
                              for r in (p.exterior, *p.interiors)]
                             for p in sh.get_parts(shape) if p.area > 2]
    LETTERS.write_bytes((json.dumps(letters, ensure_ascii=False, separators=(',', ':')) + '\n').encode())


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
        yield sh.transform(shape, lambda xy: (xy-47.368)*[.0071, -.0071] + [0, .6])


def build(add):
    letters = json.loads(LETTERS.read_bytes())
    for index, (char, centre) in enumerate(zip(MOTTO, CENTRES)):
        shape = sh.MultiPolygon([sh.Polygon(p[0], p[1:]) for p in letters[char]])
        x0, y0, x1, y1 = shape.bounds
        mid = np.array([(x0+x1)/2, (y0+y1)/2])
        shape = sh.transform(shape, lambda xy: (xy-mid)*(.45/(y1-y0)) + [centre, .6])
        face, sides = plate(shape, .041, 0.)
        key = f'motto-{index+1}'
        add(key, '立体校训 · '+char, '#edbf69', face)
        add(key+'-edge', '校训铜边 · '+char, '#805123', np.concatenate(sides))

    disk = sh.Point(0, .6).buffer(.35, quad_segs=20)
    face, sides = plate(disk, .052, 0.)
    add('seal-edge', '校徽铜座', '#805123', np.concatenate(sides))
    add('seal-face', '校徽金色底盘', '#d9ae60', face)
    relief, lettering = emblem()
    crest, returns = plate(relief, .056, .052)
    ink, _ = plate(lettering, .0535)
    add('seal-green', '校徽绿釉浮雕', '#11603b', np.concatenate([crest, *returns, ink]))


if __name__ == '__main__':
    import argparse
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--extract', type=Path)
    options = cli.parse_args()
    if options.extract:
        extract(options.extract)
    batches = {}
    build(lambda key, name, colour, triangles: batches.update({key: triangles}))
    print(len(batches), 'batches,', sum(map(len, batches.values())), 'triangles')
