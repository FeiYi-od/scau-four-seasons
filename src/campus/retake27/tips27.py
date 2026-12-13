# SPDX-License-Identifier: GPL-3.0-only
"""Rolled tertials on the existing 27B wing. Run after plumage27."""
import json
import bpy
import numpy as np
from swan27 import skin
from plumage27 import points

TAG = '27C · 后翼回卷'
# Peak heights above the local back (mm). Each bird has one or two
# pronounced rolls, separated by smaller folded vanes.
CRESTS = (
    ((24,14, 9), (49,22,11), (24,36, 8)),
    ((20,31,14), (38,49,20), (60,17,13)),
    ((19,11, 8), (31,19,10), (40,28,13)),
    ((30,17, 9), (48,29,18), (30,40, 9)),
)


def refold(bird, i):
    wing = next(o for o in bird.children if o.name.startswith('两湖 · 覆羽与卷曲飞羽'))
    src = wing.data
    assert src.name.startswith('27B · 顺肩细羽与后翼') and not src.shape_keys
    body = points(bird.data)[:2508].reshape(57, 44, 3)
    # Preserve all shoulder coverts, the separate tail fan, and original
    # face winding. Replace only the 6 x 3 long feathers of each wing.
    ids = np.r_[143:161, 444:462]
    row, band = np.divmod((ids % 301 - 143)[:, None, None], 3)
    side = np.where(ids[:, None, None] < 301, -1, 1)
    rng = np.random.default_rng(271024 + i * 113)

    def jitter(a, b):
        return rng.uniform(a, b, (len(ids), 1, 1))

    t = np.array([0,.13,.24,.35,.45,.54,.61,.68,.74,.80,.86,.91,.953,.985,1])[None,:,None]
    u = np.array([-1,-.94,-.80,-.60,-.33,-.055,0,.055,.33,.60,.80,.94,1])[None,None,:]
    phase = jitter(0, 2*np.pi)
    upper = np.clip((row - 1.5)/2.8, 0, 1)
    level = np.array([[3,4,3],[6,5,4],[12,8,5], *CRESTS[i]])
    h = level[row, band] * .001 * jitter(.86,1.08)
    h *= np.where(side == (1 if i % 2 else -1), 1., jitter(.59,.91))
    # Vary the turn at the distal third. The summit runs obliquely
    # across the rachis. The two edges start descending at different x.
    peak = jitter(.685,.842)
    span = jitter(.149,.206)
    end = -.365 + .079*band + jitter(-.018,.023) + .007*np.sin(row*2.1+phase)
    width = (.011 + np.sin(np.pi*t**1.09)**.59) * (1 + .17*u)
    width *= 1 - .17*t**3
    x = end + span*(1-t) + width*(.005*u*u + jitter(-.012,.012)*u)
    theta = .245 + .236*row + jitter(-.065,.073) + jitter(-.09,.11)*(1-t)
    theta = theta + width*u*jitter(.151,.231) + .046*t*np.sin(5*t+phase)
    surface = skin(body, x, theta)
    roll = t - peak + jitter(-.136,.136)*u*width
    crest = np.exp(-(roll/np.where(roll < 0, .224, jitter(.116,.205)))**2)
    # Raise the rachis, curl one edge inward, and return the tip toward
    # the rump. A small part of the displacement is lateral at the flank.
    lift = -.006*(1-t)**2 + (.003+.004*upper)*t
    lift = lift + width*(.0028*(1-u*u)+.00052*(u==0))
    lift += h * crest * (.98 - .55*u*u*width + jitter(-.28,.28)*width*u)
    lift += .00062*width*np.sin(12*u+phase+9*t)*u*u
    y = side*(surface[...,1]+lift*np.cos(theta) + .005*upper*crest)
    z = surface[...,2]+lift*np.sin(theta)
    p = np.stack((x,y,z), -1)
    assert np.isfinite(p).all()
    m = src.copy()
    m.name = '27C · 后翼回卷 %02d' % i

    def replace(data, field, values):
        a = np.empty((602,15,13) + values.shape[3:], dtype='f')
        data.foreach_get(field, a.ravel())
        a[ids] = values
        data.foreach_set(field, a.ravel())

    replace(m.vertices, 'co', p)
    def attr(name, field, values):
        replace(m.attributes[name].data, field, values)
    attr('中性体姿', 'vector', p)
    attr('沾水', 'value', np.clip((.068-z)*7.,0,.28))
    # V-shaped barb coordinates and broken, satin-grey keratin rims.
    rim = (abs(u)**8 + .55*t**10) * (.5+.46*np.sin(t*11+phase+u*1.2))
    pigment = jitter(.84,1.11)*(.72+.24*t+.39*rim+.09*(u==0)+.06*np.sin(11*u-8*t+phase))
    col = pigment[...,None] * [.0154,.016,.020,1.]
    col[...,3] = 1.
    attr('色素','color',col)
    attr('纤维','vector',np.stack(np.broadcast_arrays(5*u,(t-.18*abs(u)*width)*span*398,phase),-1))
    attr('羽面粗糙度','value',jitter(.50,.61)+.065*rim-.046*crest)
    m.update()
    src.use_fake_user = True
    wing['回卷前网格'] = src.name
    wing.data = m
    return dict(回卷羽数=len(ids), 最高羽脊_mm=round(float(z.max())*1000,1),
                强卷羽数=int(np.sum(h>.030)), 原网格=src.name)


def apply():
    birds = sorted((o for o in bpy.data.objects if o.type=='MESH'
                    and o.name.startswith('黑天鹅 · Cygnus atratus')), key=lambda o:o.name)
    assert len(birds)==4
    for i, bird in enumerate(birds):
        if TAG not in bird:
            bird[TAG] = json.dumps(refold(bird,i),ensure_ascii=False)
    return {bird.name:json.loads(bird[TAG]) for bird in birds}
