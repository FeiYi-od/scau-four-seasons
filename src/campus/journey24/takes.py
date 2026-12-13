# SPDX-License-Identifier: GPL-3.0-only
"""五山来信。文本编辑器中运行，按 N，选择五山 → 游历镜头。"""
import bpy
def getshot(i):
 return next(o for o in bpy.data.objects if o.type=='CAMERA' and o.name.startswith('J%02d · '%i))
def set_take(i,context=None,go=True):
 ctx=context or bpy.context
 cam=getshot(i);scene=bpy.data.scenes[cam['拍摄季节']+' · 五山']
 if go and ctx.window and scene!=ctx.window.scene:ctx.window.scene=scene
 scene.camera=cam
 scene.frame_start=cam['素材首帧'];scene.frame_end=cam['素材末帧']
 scene.frame_set(scene.frame_start)
 scene.view_settings.exposure=cam['曝光 EV']
 scene.world.node_tree.nodes['Mapping'].inputs[2].default_value.z=cam['天光角度']
 for ob in scene.objects:
  if ob.name.startswith('湖上风 · '):
   for md in ob.modifiers:
    if md.type=='NODES':md.show_render=cam['启用水域'] in ob.name
 scene.render.filepath='//游历输出/J%02d/'%i
 return scene
class WUSHAN_OT_travel_shot(bpy.types.Operator):
 bl_idname='wushan.travel_shot'
 bl_label='进入游历镜头'
 bl_description='切换到对应季节、光照、相机和素材帧段'
 number:bpy.props.IntProperty(min=1,max=42)
 def execute(self,context):
  set_take(self.number,context)
  for a in context.screen.areas:
   if a.type=='VIEW_3D':a.spaces.active.region_3d.view_perspective='CAMERA'
  return {'FINISHED'}
class WUSHAN_PT_journey(bpy.types.Panel):
 bl_label='五山来信 · 游历镜头'
 bl_space_type='VIEW_3D';bl_region_type='UI';bl_category='五山'
 bl_order=-5
 def draw(self,context):
  layout=self.layout
  for n in range(1,43):
   if n in (1,11,22,33):
    layout.separator()
    layout.label(text={1:'春　00:00',11:'夏　00:57',22:'秋　01:54',33:'冬　02:51'}[n])
   ob=getshot(n);label=ob.name+'    %.1f s'%((1+ob['素材末帧']-ob['素材首帧'])/24)
   layout.operator('wushan.travel_shot',text=label,depress=(context.scene.camera==ob)).number=n
def register():
 for cls in (WUSHAN_OT_travel_shot,WUSHAN_PT_journey):
  old=getattr(bpy.types,cls.__name__,None)
  if old:bpy.utils.unregister_class(old)
  bpy.utils.register_class(cls)
if __name__=='__main__':register()
