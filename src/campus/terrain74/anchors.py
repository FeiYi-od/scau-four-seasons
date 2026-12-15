# SPDX-License-Identifier: GPL-3.0-only
import bpy as b,json,numpy as np,os
from pathlib import Path
T=Path(os.environ['T'])
data=json.load(open(T/'inventory.json'))
snaps={}; actions={}; spatial={}
# Re-evaluate one instance of every root. Blender only updates the active scene by
# default, including on load, leaving other seasons at identity world matrices.
for key in ['春 · 五山','夏 · 五山','冬 · 五山','秋 · 五山','00 · R60 多算一步']+[s.name for s in b.data.scenes]:
 if key in snaps:continue
 sc=b.data.scenes[key]
 new=[o for o in sc.objects if o.name not in spatial]
 snaps[key]=[len(new),sc.frame_start,sc.frame_end,sc.frame_current]
 print('scene',key,snaps[key],flush=True)
 if not new:continue
 b.context.window.scene=sc
 b.context.view_layer.update()
 for o in new:
  n=o.name
  mt=np.asarray(o.matrix_world);typ=o.type
  bb=np.asarray(o.bound_box)@mt[:3,:3].T+mt[:3,3]
  if typ not in ('MESH','FONT','CURVE'):bb=mt[None,:3,3]
  loc=mt[:3,3]
  # Only inactive scenes can have missing matrices in the old inventory.
  if abs(loc[0])+abs(loc[1])<.01 and not o.parent and abs(o.location.x)+abs(o.location.y)>1:
   mt=np.asarray(o.matrix_basis);loc=mt[:3,3]
   bb=np.asarray(o.bound_box)@mt[:3,:3].T+mt[:3,3]
  data[n][10]=loc.round(5).tolist()
  data[n][11]=np.r_[bb.min(0),bb.max(0)].round(4).tolist()
  L=[key,mt.tolist(),len(o.data.polygons)if typ=='MESH'else -1, list(o.location),list(o.delta_location)]
  spatial[n]=L
  if o.animation_data and o.animation_data.action and not o.parent:
   ac=o.animation_data;groups=[]
   for l in ac.action.layers:
    for s in l.strips:
     if s.type!='KEYFRAME':continue
     for bag in s.channelbags:
      if bag.slot_handle!=ac.action_slot_handle:continue
      for fc in bag.fcurves:
       if fc.data_path=='location':groups.append([fc.array_index,[list(t.co)for t in fc.keyframe_points]])
   if groups:actions[n]=[ac.action.name,groups]
 (T/'anchors.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
 (T/'spatial.json').write_text(json.dumps(spatial,ensure_ascii=False,separators=(',',':')))
 (T/'actionloc.json').write_text(json.dumps(actions,ensure_ascii=False,separators=(',',':')))
(T/'snaps.json').write_text(json.dumps(snaps,ensure_ascii=False))
print(len(spatial),len(actions),'complete',flush=True)
