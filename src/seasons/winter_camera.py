# SPDX-License-Identifier: GPL-3.0-only
"""Add the T05 Hongze Lake glide to a Wushan project or to its camera library.
Run as text in Blender 5.2.2 or use winter_camera.install(). The script neither
saves the file nor changes the active camera, timeline, units, or existing shots.
"""
import bpy
from mathutils import Vector
CODE='T05'
PARENT='摄影机 | 运动镜头'
CHILD='T05　冬 · 洪泽湖渡水'
MARKER='Wushan.Hongze.T05.1'
# World-space controls. At 24 fps there are 239 time intervals between the
# first and last exposures. Keep velocity on both ends for continuous cuts.
RAIL=[(-781.30,-216.20,1.34),(-783.12,-212.81,1.14),
      (-786.55,-208.35,.61),(-788.30,-205.0,.40)]
AIM=[(-819.00,-209.00,2.96),(-819.18,-209.25,2.62),
     (-817.75,-209.88,2.21),(-817.00,-210.70,2.16)]
# Constant focus on the front columns, then a manually paced pull to the waterfowl.
PULL=[(1,(-818.653,-209.38,2.04)),(79,(-818.653,-209.38,2.04)),
      (168,(-805.13,-209.16,-.28)),(240,(-804.95,-208.76,-.28))]

def _position(obj, origin, controls, bezier=False):
    for frame,world in controls:
        obj.location=Vector(world)-origin
        obj.keyframe_insert(data_path='location',frame=frame,group='位置 · 米')
    anim=obj.animation_data
    act=anim.action
    act.name=obj.name+' | 路径'
    curves=act.fcurves if hasattr(act,'fcurves') else act.layers[0].strips[0].channelbag(anim.action_slot).fcurves
    for fc in curves:
        for k in fc.keyframe_points:
            k.interpolation='BEZIER'
            k.handle_left_type='AUTO_CLAMPED'
            k.handle_right_type='AUTO_CLAMPED'
        if bezier:
            k0,k1=fc.keyframe_points
            k0.handle_right_type='FREE'
            k1.handle_left_type='FREE'
            k0.handle_right=(1+239/3,(Vector(bezier[1])-origin)[fc.array_index])
            k1.handle_left=(240-239/3,(Vector(bezier[2])-origin)[fc.array_index])
        fc.update()
    obj.location=Vector(controls[0][1])-origin

def install():
    data=bpy.data
    current=data.objects.get(CODE)
    if current:
        if current.get('rig_id')==MARKER:return current
        raise ValueError('同名 T05 已存在，原机位不变。')
    if data.collections.get(CHILD):raise ValueError('已有 T05 集合，请先核对摄影机。')
    parent=data.collections.get(PARENT)
    if parent is None:
        parent=data.collections.get('五山 | 四季共享') or bpy.context.scene.collection
    if parent.library is not None:raise ValueError('此集合引用外部文件，请在本地工程副本中安装。')
    group=data.collections.new(CHILD)
    parent.children.link(group)
    def obj(name,value=None):
        ob=data.objects.new(name,value)
        group.objects.link(ob)
        return ob
    origin=Vector(RAIL[0])
    root=obj('T05 | 机组原点');root.location=origin;root.empty_display_size=.23
    root['轨迹说明']='X 东 Y 北 Z 上。移动此空物体可平移整组镜头。'
    look=obj('T05 | 视轴')
    focus=obj('T05 | 焦点')
    look.empty_display_type='CIRCLE';look.empty_display_size=.22;look.rotation_euler.x=1.57079632679
    focus.empty_display_type='SPHERE';focus.empty_display_size=.14
    lens=data.cameras.new('冬 · 洪泽湖渡水')
    lens.lens=56.;lens.sensor_width=36.;lens.sensor_fit='HORIZONTAL'
    lens.clip_start=.035;lens.clip_end=17700.;lens.display_size=.5
    lens.dof.use_dof=True;lens.dof.aperture_fstop=3.2;lens.dof.aperture_blades=9
    lens.dof.focus_object=focus;lens.passepartout_alpha=1.
    cam=obj(CODE,lens);cam['rig_id']=MARKER
    cam['建议场景']='冬';cam['建议时基']='24 fps · 240 帧';cam['轴线']='洪泽湖 · 西岸惠泽亭与水鸟'
    cam['焦点']='1–79 帧对准亭前柱列，随后转至两只天鹅之间，168–240 帧沿水面跟焦。'
    for child in (cam,look,focus):child.parent=root
    for ob,pts in ((cam,RAIL),(look,AIM)):
        _position(ob,origin,[(1,pts[0]),(240,pts[-1])],pts)
    _position(focus,origin,PULL)
    constraint=cam.constraints.new('TRACK_TO');constraint.name='稳定地平线'
    constraint.track_axis='TRACK_NEGATIVE_Z';constraint.up_axis='UP_Y';constraint.target=look;constraint.use_target_z=False
    return cam

if __name__=='__main__':
    install()
