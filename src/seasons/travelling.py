# SPDX-License-Identifier: GPL-3.0-only
"""Wushan motion cameras. Invoke build(common) after C14 is established.
Standalone: run this text in a Blender document with the same metre coordinates.
No dependencies on other source files when used as an independent rig.
"""
import bpy
from mathutils import Vector as V
D = bpy.data
try:
    from studio import section, add
except ImportError:
    def section(name, parent):
        c = D.collections.new(name)
        parent.children.link(c)
        return c
    def add(name, data, group, loc=(0,0,0)):
        obj = D.objects.new(name,data)
        group.objects.link(obj)
        obj.location = loc
        return obj

GROUP='摄影机 | 运动镜头'
# Four cubic control points per movement. Frames 1/240 are exact endpoints.
def routes():
    obj = D.objects.get('C14')
    if obj and obj.type=='CAMERA' and '构图中心' in obj:
        p=V(obj.location)
        a=V(obj['构图中心'])
        mm=obj.data.lens
    else:
        p=V((-521.57092285,-268.73114014,3.53802347))
        a=V((-521.81939697,-268.22808838,3.31983662))
        mm=91.
    view=(a-p).normalized()
    right=view.cross(V((0,0,1))).normalized()
    up=right.cross(view)
    return [
        ('T01','航拍 · 稻香草海缓降','春',30.,7.1,
         [(-500.2,-381.,45.),(-494.8,-355.6,39.5),(-489.4,-329.4,20.6),(-487.15,-306.,15.1)],
         [(-492.3,-216.4,13.2),(-492.1,-219.6,12.7),(-491.5,-216.,16.2),(-491.27,-210.2,18.9)],
         [(1,(-491.27,-209.,27.)),(240,(-491.27,-209.,19.))]),
        ('T02','低空 · 宁荫湖过荷','夏',43.,4.5,
         [(-449.65,224.47,1.78),(-451.24,223.87,1.64),(-454.16,221.52,.78),(-455.55,220.48,.43)],
         [(-454.2,224.74,.04),(-457.2,223.46,.08),(-459.82,220.72,-.14),(-459.12,221.33,-.316)],
         [(1,(-454.21,225.25,.13)),(43,(-455.69,224.4,.02)),(143,(-459.77,220.64,-.22)),(240,(-458.94,221.22,-.202))]),
        ('T03','步行 · 茶山牌坊入校','秋',24.,8.,
         [(-131.64,-553.14,1.651),(-131.99,-547.53,1.655),(-132.95,-541.38,1.655),(-132.61,-536.16,1.646)],
         [(-134.21,-540.1,5.93),(-134.2,-537.92,6.84),(-132.32,-529.,1.73),(-132.75,-516.6,1.84)],
         [(1,(-134.44,-542.2,7.4)),(66,(-134.44,-540.18,6.96)),(183,(-132.22,-529.1,1.66)),(240,(-132.75,-516.6,1.84))]),
        ('T04','微距 · 宫粉移焦','春',mm,9.,
         [p-right*.031-view*.013+up*.003,p-right*.017+view*.002,p+right*.018+view*.009,p+right*.029+view*.003-up*.002],
         [a-right*.011,a-right*.008,a+right*.0002,a+right*.005],
         [(1,a+view*.029),(41,a+view*.029),(128,a-view*.015),(173,a-view*.015),(240,a-view*.003)])]

def _key(obj, origin, samples):
    for frame,p in samples:
        obj.location=V(p)-origin
        obj.keyframe_insert(data_path='location',frame=frame,group='轨迹 · 米')
    act=obj.animation_data.action
    act.name=obj.name+' | 位置'
    obj.location=V(samples[0][1])-origin
    return act

def _bezier(obj, origin, pts):
    act=_key(obj,origin,[(1,pts[0]),(240,pts[3])])
    if hasattr(act,'fcurves'):
        curves=act.fcurves
    else:
        st=act.layers[0].strips[0]
        curves=st.channelbag(obj.animation_data.action_slot).fcurves
    for fc in curves:
        k0,k1=fc.keyframe_points
        k0.interpolation='BEZIER'
        k0.handle_right_type='FREE'
        k1.handle_left_type='FREE'
        k0.handle_right=(1+239/3,(V(pts[1])-origin)[fc.array_index])
        k1.handle_left=(240-239/3,(V(pts[2])-origin)[fc.array_index])
        fc.update()

def build(common):
    """Populate four named camera rigs without changing the current scene or view."""
    if common.children.get(GROUP):
        return common.children[GROUP]
    parent=section(GROUP, common)
    for code,desc,season,mm,aperture,rail,pan,rack in routes():
        group=section(code+'　'+desc,parent)
        origin=V(rail[0])
        hub=add(code+' | 机组原点',None,group,origin)
        hub.empty_display_size=.018 if code=='T04' else .23
        hub['记录']='五山局部米制，X 东 Y 北 Z 上，24 fps，帧 1–240。移动此原点可整体平移机组。'
        lens=D.cameras.new(desc)
        lens.lens=mm
        lens.sensor_width=36
        lens.sensor_fit='HORIZONTAL'
        lens.clip_start=.008 if code=='T04' else .04
        lens.clip_end=4200
        lens.dof.use_dof=True
        lens.dof.aperture_fstop=aperture
        lens.dof.aperture_blades=9
        lens.passepartout_alpha=1.
        lens.display_size=.04 if code=='T04' else .6
        cam=add(code,lens,group)
        aim=add(code+' | 视轴',None,group)
        focus=add(code+' | 焦点',None,group)
        for child in (cam,aim,focus):
            child.parent=hub
        for child,shape in [(aim,'CIRCLE'),(focus,'SPHERE')]:
            child.empty_display_type=shape
            child.empty_display_size=.004 if code=='T04' else .18
        aim.rotation_euler[0]=1.57079632679
        _bezier(cam,origin,rail)
        _bezier(aim,origin,pan)
        _key(focus,origin,rack)
        c=cam.constraints.new('TRACK_TO')
        c.name='稳定地平线'
        c.target=aim
        c.track_axis='TRACK_NEGATIVE_Z'
        c.up_axis='UP_Y'
        c.use_target_z=False
        lens.dof.focus_object=focus
        cam['建议场景']=season
        cam['建议时基']='24 fps · 240 帧'
        cam['轴线']=desc
    return parent

def export_library(path):
    """Write camera-only .blend with the existing C-series and T-series rigs.
    Never overwrite an earlier version. Return the actual path used.
    """
    from pathlib import Path
    target=Path(path).expanduser().resolve()
    if target.suffix.lower()!='.blend':
        raise ValueError('Choose a .blend filename')
    if target.exists():
        raise FileExistsError(str(target))
    rigs=D.collections.get(GROUP)
    if not rigs:
        raise RuntimeError('Call travelling.build(common) first')
    target.parent.mkdir(parents=True,exist_ok=True)
    # Blender 5.2.2 can fault when libraries.write receives a whole temporary
    # Scene ID. Send collection IDs only, then wrap them in a new clean file.
    import subprocess,tempfile
    blocks={rigs}
    fixed=D.collections.get('00　摄影机 · 36 mm')
    if fixed:
        blocks.add(fixed)
    with tempfile.TemporaryDirectory(prefix='scau-motion-') as scratch:
        lib=str(Path(scratch)/'controls.blend')
        D.libraries.write(lib,blocks,compress=True)
        expr="""import bpy,sys
lib,target=sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
D=bpy.data
s=bpy.context.scene
s.name='五山 · 机位与运镜'
with D.libraries.load(lib,link=False) as (src,dst):
    dst.collections=[n for n in src.collections if n in ('摄影机 | 运动镜头','00　摄影机 · 36 mm')]
for group in dst.collections:
    s.collection.children.link(group)
s.render.fps=24
s.render.fps_base=1.
s.frame_start,s.frame_end=1,240
s.unit_settings.system='METRIC'
s.render.resolution_x,s.render.resolution_y=3840,2160
s.render.resolution_percentage=100
s.render.engine='CYCLES'
s.render.use_motion_blur=True
s.render.motion_blur_shutter=.46
s.camera=D.objects['T01']
s['用法']='追加相机集合到校园工程。此独立文件只包含摄影机和控制器，单独渲染无景物。'
s['投影']='WGS84 113.353 E / 23.160 N，米制，X 东 Y 北 Z 上'
s.frame_set(1)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        sp=area.spaces.active
        sp.clip_start=.02
        sp.clip_end=5000.
        sp.region_3d.view_location=(-463.,-158.,12.)
        sp.region_3d.view_distance=1040.
bpy.ops.wm.save_as_mainfile(filepath=target,compress=True)
"""
        subprocess.run([bpy.app.binary_path,'-b','--factory-startup','-t','2',
              '--python-exit-code','1','--python-expr',expr,'--',lib,str(target)],check=True)
    return target


if __name__=='__main__':
    build(D.collections.get('五山 | 四季共享') or bpy.context.scene.collection)
