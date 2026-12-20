# SPDX-License-Identifier: MIT
"""Read the author's per-part controls. Pose in glTF space before fitting the grade."""
import numpy as np
from scipy.spatial.transform import Rotation

# Both vehicle lanes, all four side gates open. The retractable barrier
# ships folded in its published GLB. Do not apply its travel a second time.
POSE = {'driveL':1,'driveR':1,'cycle1':1,'cycle2':1,'walk1':1,'walk2':1,
        'boothW':0,'boothE':0,'fold':1}

def pose(m):
    seen = {}
    slots = {}
    for node in m.gl['nodes']:
        e = node.get('extras',{})
        if 'axis' not in e:
            continue
        control = e['control']
        if control not in POSE or node['name'] in seen:
            raise ValueError('Unreviewed East Gate joint')
        step = POSE[control]-e['home']
        pivot = node['translation']
        if step:
            # Blender (X,Y,Z) -> glTF (X,Z,-Y). Only pure, rigid pivots
            # may be opened this way. Never infer travel from a mesh name.
            if e['axis'] not in ('Y','Z') or 'rotation' in node or e['slide']:
                raise ValueError('Unexpected moving pivot')
            axis = 'z' if e['axis']=='Y' else 'y'
            deg = e['travel']*step*(-1 if axis=='z' else 1)
            node['rotation'] = Rotation.from_euler(axis,deg,degrees=True).as_quat().tolist()
        seen[node['name']] = dict(control=control,channel=e['channel'],pivot=pivot,
                                  axis=e['axis'],angle=e['travel'],slide=e['slide'],home=e['home'])
        for i in node['children']:
            key=m.gl['nodes'][i]['name']
            if key in slots:raise ValueError('Ambiguous moving part')
            slots[key]=node['name']
    if len(seen)!=53 or {r['control'] for r in seen.values()}!=set(POSE):
        raise ValueError('Missing East Gate joint')
    return dict(pose=POSE,pivots=seen,space='source glTF'),slots

def category(group):
    if group in ('Turnstile','CycleAccess','SpeedHump') or group.startswith(('Walk','Cycle')):
        return 'Pedestrian'
    if group.startswith('DriveArm'):return 'Drive'
    if group.startswith('Fold'):return 'StainlessGate'
    if group.startswith('Takeaway'):return 'Rack'
    if group.startswith('Leaf') or group=='DoorJamb':return 'Doors'
    return group

def lane(group,x,offset):
    # Follow the previous motor island, leaving the two fixed outer
    # receivers next to the fence. Both arms stay full length.
    if group.startswith('DriveArm'):x+=offset
    elif group=='Drive':x[np.abs(x)<1]+=offset
