# SPDX-License-Identifier: GPL-3.0-only
"""Pair the character with Yanshan 8 without perspective foreshortening."""
from pathlib import Path
import sys
from math import radians
out=Path(__file__).resolve().parent
sys.argv=[sys.argv[0],'--','yan',sys.argv[-1],'36']
code=(out/'location.py').read_text(encoding='utf-8-sig')
exec(code[:code.index("def posebody(")])
# Rest mesh, same pad as the dorm, no action offsets.
s.frame_set(0)
hero.matrix_world=Matrix.Translation((-26,607,0))@Matrix.Rotation(radians(180),4,'Z')
b.context.view_layer.update()
lo,hi=bounds(items)
assert abs(lo[2])<.001 and abs(hi[2]-53)<.001,(lo,hi)
# With the scene camera horizontal, a metre maps to the same number of
# pixels on both sides. Field width = 128 m. ground at 90.625% from top.
cam.location=(-62,438,26);cam.rotation_euler=(radians(90),0,0)
cam.data.type='ORTHO';cam.data.ortho_scale=128
cam.data.dof.use_dof=False
s.render.resolution_x=limit;s.render.resolution_y=limit//2
sunlight(-62,4.38,.08,.03,34)
sun.data.color=(1,.948,.91);sun.data.angle=radians(2.35)
s.render.filepath=str(out/('scale-'+str(limit)+'.png'))
b.ops.render.render(write_still=True)
