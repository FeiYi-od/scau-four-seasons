# SPDX-License-Identifier: MIT
"""Read long45343's PR #41 directly in Blender. No .blend or external assets."""
from hashlib import sha256
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[4]
SOURCE = ROOT/'src/campus/fields.py'
SIGNATURE = '83f12afd9913b94611994c11ec33f759bd39be4f8334c74270f5c88e3144af00'


class Survey:
    """Keep one triangle range and original dimensions for every source primitive."""
    def __init__(self, fields):
        self.fields = fields
        self.items = []

    def primitive(self, kind, pigment, *args):
        if pigment == '标黄':
            return
        m = self.fields.Mesh(None, '', None, None, None)
        getattr(m, kind)(pigment, *args)
        faces = [(f[0], f[i], f[i+1]) for f in m.f for i in range(1, len(f)-1)]
        self.items.append(dict(kind=kind, pigment=pigment, args=args, vertices=m.v, faces=faces))

    def rod(self, c, p, q, r, sides):
        self.primitive('rod', c, p, q, r, sides)

    def box(self, c, *args):
        self.primitive('box', c, *args)

    def deck(self, c, *args):
        self.primitive('deck', c, *args)

    def quad(self, c, *args):
        self.primitive('quad', c, *args)

    def path(self, seq, width, color, z):
        if color != '标黄':
            raise ValueError('Review non-marking field paths')


def export(path):
    if sha256(SOURCE.read_bytes()).hexdigest() != SIGNATURE:
        raise ValueError('Review the new fields.py before exporting fixtures')
    sys.path.insert(0, str(SOURCE.parent))
    import fields
    data = json.loads((SOURCE.parent/'terrain74/inputs/geo/base.json').read_bytes())
    sport = {s['id']: s for s in data['sport']}
    (_, _, yaw), length, width = fields.frame(sport[969710161])
    pose = [*sport[969710160]['center'], yaw]
    field = Survey(fields)
    fields._liuyi_details(field, min(width, 68), min(length, 105))
    lights = Survey(fields)
    fields._liuyi_lamps(lights)
    raw = dict(pose=pose, width=width, length=length, colors=fields.COLORS,
               fixtures=field.items, lights=lights.items)
    with path.open('x', encoding='utf-8') as f:
        json.dump(raw, f, ensure_ascii=False, allow_nan=False, separators=(',', ':'))


if __name__ == '__main__':
    export(Path(sys.argv[sys.argv.index('--')+1]))
