# SPDX-License-Identifier: GPL-3.0-only
"""Three existing students at the pool, entrance landing and footbridge. Metres, 24 fps."""
from importlib.util import module_from_spec, spec_from_file_location
from math import pi
from pathlib import Path

import bpy

# Frame handles extend 2–3 frames beyond the active camera range.
# Each path includes its own measured root elevation, just below the paving.
ROUTES = (
    ('三馆 · 课间.009', 59, 184, 121.5, -30.70, -560.43, -pi/2, 1.032, 1.084, .31, .0018),
    ('三馆 · 课间.010', 34, 169, 101.5, 43.89, -543.87, -pi/2, .774, 1.186, .72, .7561),
    ('三馆 · 同行.001', 33, 170, 101.5, 72.40, -563.80, -pi/2-.148, 1.116, 1.098, .08, 5.2319),
)


def apply():
    # A private module keeps the R25 floor callback untouched in any other caller.
    path = Path(__file__).resolve().parents[1] / 'retake25' / 'walk25.py'
    module = spec_from_file_location('_walk25_for_arena', path)
    gait = module_from_spec(module)
    module.loader.exec_module(gait)
    report = {}
    for spec in ROUTES:
        name, first, last = spec[:3]
        ob = bpy.data.objects.get(name)
        if ob is None:
            report[name] = {'skip': 'absent'}
            continue
        if '步距周期' in ob or ob.animation_data or ob.data.shape_keys or ob.parent:
            report[name] = {'skip': 'already animated or attached'}
            continue
        start = list(ob.location)
        gait.floor = lambda *args, ground=spec[-1]: (ground, 0.)
        data = gait.setup(ob, spec[:-1])
        data.update(before=start, first=first, last=last, distance_m=(last-first)*spec[7]/24)
        report[name] = data
    return report
