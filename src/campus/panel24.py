# SPDX-License-Identifier: GPL-3.0-only
"""五山镜位面板 · 可以在 Blender 文本编辑器中运行，也可作为单文件插件安装。

在 3D 视图按 N，选择「五山」。使用季节按钮可保留镜位、帧和子帧。
静态镜位按 W01 · 地点、W02 · 地点… 命名，编号可以继续增加。
四景快捷键随季节显示，可展开其他地点。切换 C 和 W 镜位时自动匹配季节曝光。
天况调节仅作用于当前季节。原光恢复天光、日照、介质和地面留水。
W00 为动态环飞，地标跳转适用于本版 122 秒的五山航线。
手动运行只在本次 Blender 会话中生效。若已启用插件，无需运行文本。
"""
bl_info = {
    "name": "五山 · 校园镜位",
    "author": "SCAU Campus Studio",
    "version": (1, 2, 0),
    "blender": (5, 2, 0),
    "location": "3D 视图 > 侧栏 > 五山",
    "description": "查找五山镜位，切换当季四景、天气与连续环飞，换季时保留镜位和时间",
    "category": "3D View",
}

import re

import bpy
from bpy.props import FloatProperty, IntProperty, StringProperty


_RX = re.compile(r"^W([0-9]{2,})\s*·\s*(.+)$")
_SEASONS = ("春", "夏", "秋", "冬")
_ROWS = 8
_SITES = ("行政楼", "宁荫湖", "牌坊门", "洪泽湖")
_VIEWS = ("航拍", "中景", "地面", "局部")
_SCENES = tuple(name + " · 五山" for name in _SEASONS)
_DETAIL_EV = (1.61, 1.93, 1.46, 1.17)
_CAMPUS_EV = (1.05, 1.26, 1.09, 1.06)
_DIFFUSE = (.422, .493, .394, .467)
_STRENGTH = "五山_光强"
_DENSITY = "五山_初始介质密度"
_WET = "五山_雨后湿度"
_SKY = "五山_天况"
# Preset, cloud mix, pavement wetness, scatter multiplier, direct sunlight.
_WEATHER = (
    ("原光", 0., 0., 1., 1.),
    ("阴天", 1., 0., 1.34, 0.),
    ("雨后", 1., 1., 2.08, 0.),
    ("初晴", .26, .71, 1.43, .74),
)

# Times refer to the actual 24 fps campus flight, not the order of the static cameras.
_STOPS = (
    (0, "全校"), (11, "体育馆"), (15, "紫荆桥"),
    (20, "泰山"), (30, "启林南"), (35, "启林北"),
    (40, "试验田"), (50, "树木园"), (55, "昭阳湖"),
    (60, "六一"), (75, "华山"), (85, "五号楼"),
    (90, "红满堂"), (95, "湿地"), (100, "茶山"),
    (110, "图书馆"), (115, "中轴"), (122, "终点"),
)


def _key(obj):
    if obj is not None and obj.type == 'CAMERA':
        found = _RX.match(obj.name)
        if found:
            return int(found.group(1))
    return None


def _detail(obj):
    if obj and obj.type == 'CAMERA' and re.fullmatch(r"C[1-4][1-4]", obj.name):
        return int(obj.name[1]) - 1, int(obj.name[2]) - 1
    return None


def _exposure(scene, camera):
    if scene.name not in _SCENES:
        return
    season = _SCENES.index(scene.name)
    if _detail(camera) is not None or (camera and camera.get('近景')):
        scene.view_settings.exposure = _DETAIL_EV[season]
    elif _key(camera) is not None:
        scene.view_settings.exposure = _CAMPUS_EV[season]
    # Recalling a photographic setup rotates the whole sky for every light path.
    # Stock W00 and C11–44 always restore the original orientation and EV.
    if camera is not None and scene.world and "五山_基准角度" in scene.world:
        import math
        name = _SEASONS[season]
        mapping = scene.world.node_tree.nodes.get("Mapping")
        turn = camera.get(name + "季天光偏转", 0.0)
        if mapping:
            mapping.inputs['Rotation'].default_value.z = scene.world["五山_基准角度"] + math.radians(turn)
        if _key(camera) is not None:
            scene.view_settings.exposure += camera.get(name + "季曝光补偿", 0.0)


def _weather_nodes(scene):
    tree = scene.world.node_tree if scene.world else None
    if tree:
        mix = tree.nodes.get("五山 · 云层")
        background = next((n for n in tree.nodes if n.type == 'BACKGROUND'), None)
        power = background.inputs.get("Strength") if background else None
        if mix and len(mix.inputs) and power is not None and not power.is_linked and not mix.inputs[0].is_linked:
            return mix.inputs[0], power
    return None


def set_weather(scene, choice):
    """Apply a noncumulative preset to this scene, preserving the current camera and EV."""
    sockets = _weather_nodes(scene)
    if scene.name not in _SCENES or not sockets or not 0 <= choice < len(_WEATHER):
        return False
    season = _SCENES.index(scene.name)
    label, cloud, wetness, mist_scale, direct = _WEATHER[choice]
    mix, power = sockets
    world = scene.world
    if _STRENGTH not in world:
        world[_STRENGTH] = float(power.default_value)
    mix.default_value = cloud
    power.default_value = world[_STRENGTH] * (1.0 - cloud) + _DIFFUSE[season] * cloud
    # Atmosphere volumes and the winter sun belong to seasonal subcollections.
    for ob in scene.objects:
        if ob.type == 'LIGHT' and ob.data.type == 'SUN':
            light = ob.data
            if _STRENGTH not in light and ob.name.startswith("低角度日光"):
                light[_STRENGTH] = float(light.energy)
            if _STRENGTH in light:
                light.energy = light[_STRENGTH] * direct
        elif ob.name.startswith(("天河 · 空气", "湖盆散射域")) and ob.active_material:
            material = ob.active_material
            tree = material.node_tree
            scatter = next((n for n in tree.nodes if n.type == 'VOLUME_SCATTER'), None) if tree else None
            density = scatter.inputs.get("Density") if scatter else None
            if density is None or density.is_linked:
                continue
            if _DENSITY not in material:
                material[_DENSITY] = float(density.default_value)
            density.default_value = material[_DENSITY] * mist_scale
    if _WET not in scene:
        scene[_WET] = 0.0
        scene.id_properties_ui(_WET).update(min=0., max=1., soft_min=0., soft_max=1.)
    scene[_WET] = wetness
    scene[_SKY] = label
    scene.update_tag()
    return True


def _cameras(scene):
    shots = []
    for obj in scene.objects:
        if obj.type == 'CAMERA':
            number = _key(obj)
            if number is not None:
                shots.append((number, obj.name))
    return sorted(shots)


def _filtered(shots, query):
    tokens = query.strip().casefold().split()
    return [name for number, name in shots if number and
            all(token in name.casefold() for token in tokens)]


def _flight(scene, shots):
    return scene.objects.get(shots[0][1]) if shots and shots[0][0] == 0 else None


def _span(scene, cam):
    anim = cam.animation_data if cam is not None else None
    if anim and anim.action:
        a, b = map(round, anim.action.frame_range)
        if b > a:
            return a, b
    return scene.frame_start, max(scene.frame_end, scene.frame_start + 1)


def _rate(scene):
    return scene.render.fps / scene.render.fps_base


def _get_progress(self):
    s = bpy.context.scene
    if not s or _key(s.camera) != 0:
        return 0.0
    a, b = _span(s, s.camera)
    return min(100.0, max(0.0, (s.frame_current + s.frame_subframe - a) * 100 / (b - a)))


def _set_progress(self, value):
    s = bpy.context.scene
    if s and _key(s.camera) == 0:
        a, b = _span(s, s.camera)
        s.frame_set(round(a + (b - a) * value / 100))


def _reset_page(self, context):
    self.wushan_page = 0


def _focus(context, scene, obj):
    scene.camera = obj
    _exposure(scene, obj)
    screen = context.window.screen if context.window else context.screen
    if not screen:
        return
    for area in screen.areas:
        if area.type != 'VIEW_3D':
            continue
        space = area.spaces.active
        if not space.region_3d:
            continue
        # Leave other viewports with local cameras or free navigation alone.
        if area == context.area:
            if space.use_local_camera:
                space.camera = obj
            space.region_3d.view_perspective = 'CAMERA'
        area.tag_redraw()


class WUSHAN_OT_season(bpy.types.Operator):
    bl_idname = "wushan.season"
    bl_label = "切换五山季节"
    bl_description = "保持摄影机和时间，切到对应季节的五山场景"

    season: StringProperty(options={'SKIP_SAVE'})

    def execute(self, context):
        scene = context.scene
        target = bpy.data.scenes.get(self.season + " · 五山")
        if not target or self.season not in _SEASONS or context.window is None:
            self.report({'WARNING'}, "没有找到对应的五山场景")
            return {'CANCELLED'}
        shot = scene.camera
        obj = target.objects.get(shot.name) if shot else None
        number = _key(shot)
        if not obj and number is not None:
            candidate = next((name for idx, name in _cameras(target) if idx == number), None)
            obj = target.objects.get(candidate) if candidate else None
        if (number is not None or _detail(shot) is not None) and not obj:
            self.report({'WARNING'}, "目标季节缺少同编号镜位，已保留当前场景")
            return {'CANCELLED'}
        frame = scene.frame_current
        subframe = scene.frame_subframe
        if context.window.scene != target:
            context.window.scene = target
        if target.frame_current != frame or target.frame_subframe != subframe:
            target.frame_set(frame, subframe=subframe)
        if obj:
            _focus(context, target, obj)
        return {'FINISHED'}


class WUSHAN_OT_shot(bpy.types.Operator):
    bl_idname = "wushan.shot"
    bl_label = "选择五山镜位"
    bl_description = "在当前视口和渲染中使用这个镜位，不更改选中的物体"

    camera_name: StringProperty(options={'SKIP_SAVE'})
    step: IntProperty(default=0, min=-1, max=1, options={'SKIP_SAVE'})

    def execute(self, context):
        scene = context.scene
        wm = context.window_manager
        names = _filtered(_cameras(scene), wm.wushan_filter)
        if self.step:
            if not names:
                return {'CANCELLED'}
            key = scene.camera.name if scene.camera else ""
            if key in names:
                index = (names.index(key) + self.step) % len(names)
            else:
                index = 0 if self.step > 0 else len(names) - 1
            name = names[index]
        else:
            name = self.camera_name
        obj = scene.objects.get(name)
        if _key(obj) is None and _detail(obj) is None:
            self.report({'WARNING'}, "找不到镜位，请重新选择")
            return {'CANCELLED'}
        _focus(context, scene, obj)
        if name in names:
            wm.wushan_page = names.index(name) // _ROWS
        return {'FINISHED'}


class WUSHAN_OT_climate(bpy.types.Operator):
    bl_idname = "wushan.climate"
    bl_label = "切换五山天况"
    bl_description = "控制当前季节的天光、薄雾、冬季直射光和铺装留水。保留镜位与曝光"
    bl_options = {'UNDO'}

    choice: IntProperty(default=0, min=0, max=3, options={'SKIP_SAVE'})

    def execute(self, context):
        if not set_weather(context.scene, self.choice):
            self.report({'WARNING'}, "当前场景缺少五山天气节点")
            return {'CANCELLED'}
        return {'FINISHED'}


class WUSHAN_OT_page(bpy.types.Operator):
    bl_idname = "wushan.page"
    bl_label = "镜位翻页"
    bl_description = "浏览其他镜位，当前摄影机保持不变"

    index: IntProperty(default=0, min=0, options={'SKIP_SAVE'})

    def execute(self, context):
        context.window_manager.wushan_page = self.index
        return {'FINISHED'}


class WUSHAN_OT_flight(bpy.types.Operator):
    bl_idname = "wushan.flight"
    bl_label = "五山环飞"
    bl_description = "切换到 W00 环飞镜位，可跳到指定地点或播放航线"

    frame: IntProperty(default=-1, min=-1, options={'SKIP_SAVE'})
    play: IntProperty(default=0, min=0, max=1, options={'SKIP_SAVE'})

    def execute(self, context):
        scene = context.scene
        obj = _flight(scene, _cameras(scene))
        if not obj:
            self.report({'WARNING'}, "当前场景未找到 W00 环飞摄影机")
            return {'CANCELLED'}
        a, b = _span(scene, obj)
        _focus(context, scene, obj)
        if self.frame >= 0:
            scene.frame_set(min(b, max(a, self.frame)))
        elif scene.frame_current < a or scene.frame_current > b:
            scene.frame_set(a)
        if self.play and not bpy.app.background:
            if context.screen.is_animation_playing:
                bpy.ops.screen.animation_cancel(restore_frame=False)
            else:
                if scene.frame_current >= b:
                    scene.frame_set(a)
                bpy.ops.screen.animation_play()
        return {'FINISHED'}


def _site_buttons(box, scene, index, current, label):
    box.label(text=label, translate=False)
    row = box.row(align=True)
    for j, title in enumerate(_VIEWS):
        name = f"C{index+1}{j+1}"
        cell = row.row(align=True)
        cell.enabled = _detail(scene.objects.get(name)) is not None
        cell.operator("wushan.shot", text=title, translate=False,
                      depress=current == name).camera_name = name


class WUSHAN_PT_campus(bpy.types.Panel):
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = "五山"
    bl_label = "五山 · 校园镜位"

    @classmethod
    def poll(cls, context):
        return context.scene is not None and any(
            bpy.data.scenes.get(s + " · 五山") for s in _SEASONS
        )

    def draw(self, context):
        layout = self.layout
        wm = context.window_manager
        scene = context.scene
        active = scene.camera
        current = active.name if active else ""
        shots = _cameras(scene)
        names = _filtered(shots, wm.wushan_filter)
        flight = _flight(scene, shots)
        row = layout.row(align=True)
        row.scale_y = 1.28
        for season in _SEASONS:
            cell = row.row(align=True)
            dest = bpy.data.scenes.get(season + " · 五山")
            cell.enabled = dest is not None
            cell.operator("wushan.season", text=season, translate=False,
                          depress=dest == scene).season = season
        detail = _detail(active)
        if current:
            description = current
            if detail is not None:
                site, viewpoint = detail
                description += f" · {_SITES[site]} · {_VIEWS[viewpoint]}"
            layout.label(text=description, translate=False, icon='CAMERA_DATA')
        elif not shots:
            layout.label(text="请选择五山场景", icon='INFO')
        if scene.name in _SCENES:
            season = _SCENES.index(scene.name)
            if any(_detail(scene.objects.get(f"C{i}2")) for i in range(1, 5)):
                box = layout.box()
                _site_buttons(box, scene, season, current,
                              f"当季四景  ·  {_SITES[season]}   C{season+1}1–C{season+1}4")
                if current == "C14" and season != 0:
                    box.label(text="此处花枝仅春季可见", icon='INFO')
                if current == "C24" and season != 1:
                    box.label(text="此处荷花仅夏季可见", icon='INFO')
                box.prop(wm, "wushan_all_sites", text="同一季节看其他地点", emboss=False,
                         icon='TRIA_DOWN' if wm.wushan_all_sites else 'TRIA_RIGHT')
                if wm.wushan_all_sites:
                    for index, name in enumerate(_SITES):
                        if index != season:
                            _site_buttons(box, scene, index, current, name)
            if _weather_nodes(scene):
                box = layout.box()
                row = box.row(align=True)
                for i, (label, *_) in enumerate(_WEATHER):
                    row.operator("wushan.climate", text=label, translate=False,
                                 depress=scene.get(_SKY, "原光") == label).choice = i
                row = box.row(align=True)
                row.prop(scene.view_settings, "exposure", text="曝光 EV")
                if _WET in scene:
                    row.prop(scene, '["五山_雨后湿度"]', text="留水", slider=True)
        if flight:
            a, b = _span(scene, flight)
            running = _key(active) == 0
            seconds = (b - a) / _rate(scene)
            box = layout.box()
            row = box.row(align=True)
            row.operator("wushan.flight", text=f"W00  环飞  {seconds:g} 秒", translate=False,
                         icon='CAMERA_DATA', depress=running)
            playing = context.screen and context.screen.is_animation_playing
            row.operator("wushan.flight", text="", icon='PAUSE' if playing else 'PLAY').play = 1
            row = box.row(align=True)
            row.operator("wushan.flight", text="", icon='REW').frame = a
            sub = row.row(align=True)
            sub.enabled = running
            sub.prop(wm, "wushan_progress", text="进度", slider=True)
            row.operator("wushan.flight", text="", icon='FF').frame = b
            if running:
                row = box.row(align=True)
                row.prop(scene, "frame_current", text="帧")
                row.label(text=f" / {b}    {(scene.frame_current-a)/_rate(scene):.1f} 秒")
            # Hide chapter labels for flights with a different duration.
            if abs(seconds - 122.0) < .01:
                row = box.row(align=True)
                expanded = wm.wushan_chapters
                row.prop(wm, "wushan_chapters", text="沿途地标", emboss=False,
                         icon='TRIA_DOWN' if expanded else 'TRIA_RIGHT')
                if expanded:
                    grid = box.grid_flow(columns=3, row_major=True, even_columns=True, align=True)
                    for sec, label in _STOPS:
                        frame = a + round(sec * _rate(scene))
                        grid.operator("wushan.flight", text=label, translate=False,
                                      depress=running and scene.frame_current == frame).frame = frame
        layout.separator()
        row = layout.row(align=True)
        row.label(text=f"W 镜位   {len(names)}")
        sub = row.row(align=True)
        sub.enabled = bool(names)
        sub.operator("wushan.shot", text="上一个", icon='PREV_KEYFRAME').step = -1
        sub.operator("wushan.shot", text="下一个", icon='NEXT_KEYFRAME').step = 1
        layout.prop(wm, "wushan_filter", text="", icon='VIEWZOOM', placeholder="W 编号或地点")
        if not names:
            layout.label(text="没有匹配的固定镜位", icon='INFO')
            return
        pages = (len(names) + _ROWS - 1) // _ROWS
        page = min(wm.wushan_page, pages - 1)
        col = layout.column(align=True)
        for name in names[page*_ROWS:(page+1)*_ROWS]:
            selected = current == name
            col.operator("wushan.shot", text=name, translate=False, depress=selected,
                         icon='RADIOBUT_ON' if selected else 'RADIOBUT_OFF').camera_name = name
        if pages > 1:
            row = layout.row(align=True)
            row.operator("wushan.page", text="", icon='TRIA_LEFT').index = (page - 1) % pages
            center = row.row()
            center.alignment = 'CENTER'
            center.label(text=f"{page+1} / {pages}")
            row.operator("wushan.page", text="", icon='TRIA_RIGHT').index = (page + 1) % pages


_CLASSES = (WUSHAN_OT_season, WUSHAN_OT_shot, WUSHAN_OT_page, WUSHAN_OT_flight, WUSHAN_OT_climate, WUSHAN_PT_campus)
_PROPS = ("wushan_filter", "wushan_page", "wushan_progress", "wushan_chapters", "wushan_all_sites")


def unregister():
    # A second Text Editor Run Script creates fresh Python class objects.
    # Unregister the actual RNA classes so rerunning the text is harmless.
    for cls in reversed(_CLASSES):
        existing = getattr(bpy.types, cls.__name__, None)
        if existing:
            bpy.utils.unregister_class(existing)
    for key in _PROPS:
        if hasattr(bpy.types.WindowManager, key):
            delattr(bpy.types.WindowManager, key)


def register():
    unregister()
    wm = bpy.types.WindowManager
    wm.wushan_filter = StringProperty(name="筛选镜位", description="输入 W 编号或地点关键词",
                                       update=_reset_page, options={'SKIP_SAVE', 'TEXTEDIT_UPDATE'})
    wm.wushan_page = IntProperty(default=0, min=0, options={'SKIP_SAVE'})
    wm.wushan_progress = FloatProperty(name="环飞进度", min=0, max=100, precision=1,
                                        subtype='PERCENTAGE', options={'SKIP_SAVE'},
                                        get=_get_progress, set=_set_progress)
    wm.wushan_all_sites = bpy.props.BoolProperty(name="其他四景镜位", default=False, options={'SKIP_SAVE'})
    wm.wushan_chapters = bpy.props.BoolProperty(name="沿途地标", default=False, options={'SKIP_SAVE'})
    for cls in _CLASSES:
        bpy.utils.register_class(cls)


if __name__ == "__main__":
    register()
