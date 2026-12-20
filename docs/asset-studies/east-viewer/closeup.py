# SPDX-License-Identifier: GPL-3.0-only
"""Optionally reframe camera 01 for a close inspection of the forecourt."""
import bpy
from mathutils import Vector

def aim(i,location,target,lens):
    sc=bpy.context.scene
    sc.frame_set(i)
    cam=next(m.camera for m in sc.timeline_markers if m.frame==i)
    cam.location=location
    cam.rotation_euler=(Vector(target)-Vector(location)).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=lens
    cam.data.shift_y=0
    cam.name=f"{i:02d} 铺地 · 砖面与拼花"

aim(1,(4.78,-8.14,1.72),(6.47,-6.22,.13),32.5)
