# SPDX-License-Identifier: GPL-3.0-only
"""Independent season and camera controls for the Wushan four-scene file.
Run in Blender's text editor or install as a legacy single-file add-on.
Uses only native Blender scene data. No callbacks, drivers or network access.
"""
bl_info = {
    "name": "五山 · 四季摄影台",
    "author": "KevinYoung-Kw",
    "version": (1, 3, 0),
    "blender": (5, 2, 0),
    "location": "3D View > Sidebar > 五山",
    "category": "3D View",
}
import bpy
from bpy.props import IntProperty, StringProperty, FloatProperty, BoolProperty

SCENES = ("春 · 稻香草海", "夏 · 宁荫湖", "秋 · 牌坊门", "冬 · 洪泽湖")
VIEWS = ("航拍", "中景", "地面", "细部")
MOVES = ("缓降", "过荷", "入校", "移焦")
DENSITY_BASE = "五山_初始介质密度"


def find_socket(tree, kind, socket):
    if tree:
        node = next((n for n in tree.nodes if n.type == kind), None)
        if node:
            return node.inputs.get(socket)


def atmosphere(scene):
    # Directly linked to the scene root, never to shared geometry.
    for obj in scene.collection.objects:
        if obj.name.startswith(("天河 · 空气", "湖盆散射域")) and obj.active_material:
            mat = obj.active_material
            density = find_socket(mat.node_tree, 'VOLUME_SCATTER', 'Density')
            if density is not None and not density.is_linked:
                return mat, density
    return None, None


def motion_keys(group):
    if group == 'WATER':
        for lake in ('hongze', 'ningyin'):
            ob = bpy.data.objects.get('湖上风 · ' + lake)
            if ob and ob.type == 'MESH' and ob.data.shape_keys:
                for k in ob.data.shape_keys.key_blocks:
                    if k.name.endswith((' cm · 同相', ' cm · 正交')):
                        yield k
    elif group == 'TREES':
        for data in bpy.data.shape_keys:
            for k in data.key_blocks:
                if k.name in ('梢端 · 阵风', '支脉 · 回弹'):
                    yield k


class WUSHAN_OT_view(bpy.types.Operator):
    bl_idname = "wushan.view"
    bl_label = "五山镜位"
    bl_description = "切换到选定季节或摄影机，保留当前时间轴帧"
    season: IntProperty(min=-1, max=3, default=-1)
    camera: StringProperty(default="")

    def execute(self, context):
        cur = context.scene
        dest = bpy.data.scenes.get(SCENES[self.season]) if self.season >= 0 else cur
        if not dest or not context.window:
            self.report({'WARNING'}, "请打开带四季场景的五山工程")
            return {'CANCELLED'}
        cam = dest.objects.get(self.camera) if self.camera else cur.camera
        if cam is None or cam.type != 'CAMERA' or dest.objects.get(cam.name) != cam:
            self.report({'WARNING'}, "目标场景缺少这台摄影机，请先选用共享机位")
            return {'CANCELLED'}
        frame, sub = cur.frame_current, cur.frame_subframe
        if dest != cur:
            context.window.scene = dest
            dest.frame_set(frame, subframe=sub)
        dest.camera = cam
        space = context.space_data
        if space and space.type == 'VIEW_3D':
            if space.use_local_camera:
                space.camera = cam
            if space.region_3d:
                space.region_3d.view_perspective = 'CAMERA'
        return {'FINISHED'}


class WUSHAN_OT_haze(bpy.types.Operator):
    bl_idname = "wushan.haze"
    bl_label = "空气散射"
    bl_description = "相对当前季节首次调节前的体积散射密度设置倍率"
    bl_options = {'UNDO'}
    factor: FloatProperty(min=0, max=3, default=1)

    def execute(self, context):
        mat, density = atmosphere(context.scene)
        if density is None:
            return {'CANCELLED'}
        if DENSITY_BASE not in mat:
            mat[DENSITY_BASE] = float(density.default_value)
        density.default_value = mat[DENSITY_BASE] * self.factor
        return {'FINISHED'}


WEATHER = (
    ('原光', 0., 0., 1., 1.),
    ('阴天', 1., 0., 1.34, 0.),
    ('雨后', 1., 1., 2.08, 0.),
    ('初晴', .26, .71, 1.43, .74)
)
def set_weather(s, choice):
    label, cloud, wetness, mist, direct = WEATHER[choice]
    w = s.world
    cover = w.node_tree.nodes.get('五山 · 云层')
    if not cover:
        return False
    background = find_socket(w.node_tree, 'BACKGROUND', 'Strength')
    cover.inputs[0].default_value = cloud
    idx = SCENES.index(s.name)
    diffuse_energy = (.422, .493, .394, .467)[idx]
    background.default_value = w['五山_光强'] * (1-cloud) + diffuse_energy * cloud
    mat, density = atmosphere(s)
    if density is not None:
        density.default_value = mat[DENSITY_BASE] * mist
    for ob in s.collection.objects:
        if ob.type == 'LIGHT' and ob.data.type == 'SUN' and '五山_光强' in ob.data:
            ob.data.energy = ob.data['五山_光强'] * direct
    s['五山_雨后湿度'] = wetness
    s['五山_天况'] = label
    s.update_tag()
    return True


class WUSHAN_OT_weather(bpy.types.Operator):
    bl_idname = "wushan.weather"
    bl_label = "天况"
    bl_description = "本季节的天空、冬季直射光、雾和铺装留水。原光恢复初始天光与介质，不改曝光"
    bl_options = {'UNDO'}
    choice: IntProperty(min=0, max=3, default=0)

    def execute(self, context):
        return {'FINISHED'} if set_weather(context.scene, self.choice) else {'CANCELLED'}


class WUSHAN_OT_motion(bpy.types.Operator):
    bl_idname = "wushan.motion"
    bl_label = "共享形态键"
    bl_description = "启用或静音此组共享形态键，保留关键帧。对四季均生效"
    bl_options = {'UNDO'}
    group: StringProperty()
    mute: BoolProperty()

    def execute(self, context):
        keys = list(motion_keys(self.group))
        if not keys:
            return {'CANCELLED'}
        for k in keys:
            k.mute = self.mute
        return {'FINISHED'}


def shot(row, label, name, current):
    op = row.operator("wushan.view", text=label, depress=(current == name))
    op.camera = name


class WUSHAN_PT_seasons(bpy.types.Panel):
    bl_idname = "WUSHAN_PT_seasons"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = "五山"
    bl_label = "四季摄影台"

    @classmethod
    def poll(cls, context):
        return context.scene.name in SCENES

    def draw(self, context):
        s = context.scene
        idx = SCENES.index(s.name)
        cam = s.camera.name if s.camera else ""
        layout = self.layout
        layout.label(text=f"{s.name}    {cam}")
        if cam in ("C14", "T04") and idx != 0:
            layout.label(text="此处花枝仅春季可见", icon='INFO')
        if cam == "C24" and idx != 1:
            layout.label(text="此处荷花仅夏季可见", icon='INFO')
        layout.label(text="同机位换季")
        row = layout.row(align=True)
        for i, title in enumerate(SCENES):
            row.operator("wushan.view", text=title[0], depress=(i == idx)).season = i
        shot(layout, "回到当季中景", f"C{idx + 1}2", cam)
        box = layout.box()
        box.label(text="选地点与景别，保留季节")
        for i, title in enumerate(SCENES):
            box.label(text=("行政楼", "宁荫湖", "牌坊门", "洪泽湖")[i])
            row = box.row(align=True)
            for j, label in enumerate(VIEWS):
                shot(row, label, f"C{i+1}{j+1}", cam)
        box = layout.box()
        box.label(text="运镜  ·  24 fps")
        row = box.row(align=True)
        for j, label in enumerate(MOVES):
            shot(row, label, f"T0{j+1}", cam)
        if "T05" in s.objects:
            shot(box, "T05 · 洪泽湖渡水", "T05", cam)
        shot(box, "C15 · 行政楼复核", "C15", cam)
        box.prop(s, "frame_current", text="帧")
        box = layout.box()
        box.label(text="当前季节")
        if '五山_天况' in s:
            row = box.row(align=True)
            for j, setting in enumerate(WEATHER):
                row.operator("wushan.weather", text=setting[0], depress=(setting[0] == s['五山_天况'])).choice = j
            box.prop(s, '["五山_雨后湿度"]', text="地面留水", slider=True)
        box.prop(s.view_settings, "exposure", text="曝光 EV")
        bg = find_socket(s.world.node_tree if s.world else None, 'BACKGROUND', 'Strength')
        if bg is not None and not bg.is_linked:
            box.prop(bg, "default_value", text="天光强度")
        m, val = atmosphere(s)
        if val is not None:
            box.label(text=f"散射密度   {val.default_value:.6f}")
            row = box.row(align=True)
            for factor in (0., .5, 1., 2.):
                row.operator("wushan.haze", text=f"{factor:g}×").factor = factor
        box = layout.box()
        box.label(text="四季共用形态键")
        for group, label in [('TREES', '枝叶摆动'), ('WATER', '湖面重力波')]:
            keys = list(motion_keys(group))
            if not keys:
                continue
            row = box.row(align=True)
            row.label(text=label)
            for mute, title in [(False, "开"), (True, "关")]:
                op = row.operator("wushan.motion", text=title,
                                  depress=all(k.mute == mute for k in keys))
                op.group, op.mute = group, mute


CLASSES = (WUSHAN_OT_view, WUSHAN_OT_weather, WUSHAN_OT_haze, WUSHAN_OT_motion, WUSHAN_PT_seasons)


def register():
    for cls in CLASSES:
        bpy.utils.register_class(cls)


def unregister():
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)


if __name__ == '__main__':
    # Allow running this same text twice during a session.
    for cls in reversed(CLASSES):
        previous = getattr(bpy.types, cls.__name__, None)
        if previous is not None:
            bpy.utils.unregister_class(previous)
    register()
