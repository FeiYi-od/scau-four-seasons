# SPDX-License-Identifier: GPL-3.0-only
"""Create a review scene with camera cuts, without overwriting the source .blend."""
from pathlib import Path
import bpy,json
from mathutils import Vector
views=['G1','G7','G4','T7','T6','C7','C6','C1','L2','L3','G3']
labels=['绿榕园 · 雨棚题字','绿榕园 · 西北转角','绿榕园 · 门厅','三角市 · 弧窗和西翼','三角市 · 转角','教三 · 圆廊','教三 · 题石','教三 · 双院','草海 · 望向教三','草海 · 节气广场','绿榕园与三角市 · 屋面比对']
def save(out,clouds):
 target=Path(out).expanduser().resolve()
 assert target.suffix=='.blend' and not target.exists(),str(target)
 assert target.parent.is_dir()
 # Match the test light rig, respect all four existing seasons and their original takes.
 source=bpy.data.scenes['夏 · 五山'];review=bpy.data.scenes.new('00 · 教三到绿榕园 · 机位复核')
 for c in source.collection.children:review.collection.children.link(c)
 for ob in source.collection.objects:review.collection.objects.link(ob)
 review.world=source.world.copy();review.world.name='R41 · 多云日光'
 sky=review.world.node_tree
 sky.animation_data_clear();clouds(review)
 sky.nodes['Mapping'].inputs[2].default_value.z=2.0298178196
 review.unit_settings.system='METRIC'
 review.render.engine='CYCLES';review.render.resolution_x=1920;review.render.resolution_y=1080;review.render.resolution_percentage=100
 review.render.image_settings.file_format='PNG';review.render.image_settings.color_mode='RGB'
 review.render.fps=24;review.render.filepath='//R41_stills/';review.render.use_motion_blur=False
 review.view_settings.view_transform='AgX';review.view_settings.look='AgX - Medium High Contrast'
 c=review.cycles;c.device='GPU';c.samples=32;c.use_denoising=True;c.max_bounces=6;c.diffuse_bounces=2;c.glossy_bounces=4;c.transmission_bounces=3;c.seed=7307;c.filter_width=1.28;c.transparent_max_bounces=9
 review.frame_start=60;review.frame_end=59+len(views)
 readme=bpy.data.texts.new('00 · 取景与校核说明')
 readme.write('华南农业大学  /  五山  /  R41 外景校核版\n\n时间轴 60 到 70 帧，每帧切换一台核对相机。不是动画剪辑。\n四季场景共享建筑和常绿树网格，旧镜头标记保留。\n\n')
 for i,(k,label) in enumerate(zip(views,labels),60):
  ob=bpy.data.objects['R41 · '+k];mk=review.timeline_markers.new(k+' '+label,frame=i);mk.camera=ob
  review.view_settings.exposure=ob['曝光 EV']
  try:review.keyframe_insert(data_path='view_settings.exposure',frame=i)
  except (TypeError,RuntimeError):pass
  readme.write(f'{i}    {k}    {ob.data.lens:.1f} mm   {label}\n')
 readme.write('\n结构参照校方照片、楼层图与航片。入口下部、层高、屋面及店铺局部推估，非测绘。\n三角市与绿榕园是两栋建筑。详细来源及盲审见同目录核对页。\n地理数据 © OpenStreetMap contributors / ODbL 1.0。\n')
 readme.use_fake_user=True
 review.frame_set(60);review.camera=bpy.data.objects['R41 · G1']
 if bpy.context.window:bpy.context.window.scene=review
 for screen in bpy.data.screens:
  for a in screen.areas:
   if a.type!='VIEW_3D':continue
   area=a.spaces.active;area.clip_end=12000;area.clip_start=.052
   area.shading.type='SOLID';area.shading.color_type='MATERIAL';area.overlay.show_overlays=False
   area.region_3d.view_distance=13;area.region_3d.view_location=(-371.3,-103.1,15.9)
   area.region_3d.view_perspective='CAMERA';area.region_3d.view_camera_zoom=9
 for cu in list(bpy.data.curves):
  if cu.users==0 and cu.name.startswith('绿榕园 · '):bpy.data.curves.remove(cu)
 for font in list(bpy.data.fonts):
  if font.filepath not in ('','<builtin>') and not font.packed_file:
   attached=[o.name for o in bpy.data.objects if o.type=='FONT' and font in [o.data.font,o.data.font_bold,o.data.font_italic,o.data.font_bold_italic]]
   assert not attached,(font.name,attached)
   print('discard converted outline font',font.name,flush=True)
   bpy.data.fonts.remove(font,do_unlink=True)
 assert not bpy.data.libraries
 assert all(i.packed_file or not i.filepath for i in bpy.data.images if i.source in ('FILE','SEQUENCE','MOVIE'))
 for col in list(bpy.data.collections):
  if col.name.startswith('R41 · '):
   assert all(col.name in s.collection.children for s in bpy.data.scenes)
   print('VERIFIED',col.name,len(col.all_objects),flush=True)
 print('SAVING',target,flush=True)
 bpy.context.preferences.filepaths.save_version=0
 assert 'FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True,relative_remap=True)
 print('R41',target.stat().st_size,flush=True)
