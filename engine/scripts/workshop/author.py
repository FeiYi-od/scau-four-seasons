"""Blender's Scripting workspace > Open this file > Run Script.

The 五山 panel lives in the 3D View's sidebar for the current Blender session.
All persistent data uses Blender's own ID properties, including object references.
"""
import importlib.util
from pathlib import Path
import re

import bpy
from bpy.props import EnumProperty, PointerProperty, StringProperty
from mathutils import Vector


def exporter():
    # Do not resolve the exporter relative to the user's .blend or working directory.
    # Blender's Run Script fabricates __file__ from the text-block name.
    # Its original on-disk path is on SpaceTextEditor.text.filepath.
    text = getattr(bpy.context.space_data, 'text', None)
    filename = text.filepath if text is not None else __file__
    source = Path(bpy.path.abspath(filename)).resolve()
    path = source.with_name('export.py')
    if not source.is_file() or source.name != 'author.py' or not path.is_file():
        raise ValueError('请在脚本编辑器从磁盘打开 author.py。export.py 需要在同一文件夹。')
    spec = importlib.util.spec_from_file_location('wushan_blender_export', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


ws = exporter()


class WS_PG_Author(bpy.types.PropertyGroup):
    package: StringProperty(name='地图 ID', default='studio', maxlen=40)
    title: StringProperty(name='地图名', maxlen=68)
    suffix: StringProperty(name='局部 ID', description='以小写英文字母开头，例如 entry 或 loading.door', maxlen=64)
    label: StringProperty(name='显示名', maxlen=64)
    kind: EnumProperty(name='类型', items=[
        ('anchor', '旅行点', '光标在地面。首个旅行点作为出生点'),
        ('zone', '触发区', '默认 2 米见方。物件进入或落稳时产生事件'),
        ('place', '室内地点', '位置感知和室内光照。缩放到实际房间大小'),
        ('solid', '固定碰撞盒', '给复杂形状手动布置碰撞盒'),
        ('crate', '木箱', '48 厘米立方体，3 公斤'),
        ('bench', '长凳', '长 2.1 米，12 公斤'),
        ('ball', '球', '半径 12.2 厘米，0.61 公斤'),
    ])
    binding: EnumProperty(name='用途', items=[
        ('fixed', '固定实体', '按世界轴得到简单的包围盒'),
        ('slider', '滑门', '选择薄门板，自动添加感应区和全开限位'),
    ])
    destination: StringProperty(name='输出目录', subtype='DIR_PATH')


def settings(context):
    return context.window_manager.wushan_author


def identity(context, gate=False):
    scene = context.scene
    s = settings(context)
    key = ws.check_key(scene['ws_package']+'.'+ws.check_key(s.suffix.strip()))
    label = ws.label(s.label, key)
    taken = {o.get('ws_id') for o in scene.objects}
    taken.add(scene['ws_package']+'.shell')
    for k in ([key, key+'.sensor'] if gate else [key]):
        ws.require(ws.check_key(k) not in taken, '请换一个未占用的局部 ID · '+k)
    if gate:
        ws.label('ws_'+key.replace('.', '__'), key)
    return key, label


def empty(context, name, pos, display='ARROWS', size=.25, scale=(1., 1., 1.)):
    ob = bpy.data.objects.new(name, None)
    context.collection.objects.link(ob)
    ob.empty_display_type = display
    ob.empty_display_size = size
    ob.scale = scale
    ob.location = pos
    return ob


def tag(ob, key, label, role):
    ob['ws_id'] = key
    ob['ws_label'] = label
    ob['ws_role'] = role


def select(context, ob):
    for old in context.selected_objects:
        old.select_set(False)
    ob.select_set(True)
    context.view_layer.objects.active = ob
    context.view_layer.update()
    s = settings(context)
    s.suffix = s.label = ''


class WS_OT_CreateMap(bpy.types.Operator):
    bl_idname = 'wushan.create_map'
    bl_label = '在当前场景建立地图'
    bl_options = {'UNDO'}

    def execute(self, context):
        scene, s = context.scene, settings(context)
        try:
            ws.require('ws_package' not in scene, '已有地图，不能重复初始化')
            slug = ws.check_key(s.package.strip())
            ws.require(re.fullmatch('[a-z][a-zA-Z0-9_-]*', slug), '地图 ID 请使用英文、数字、横杠或下划线')
            name = ws.label(s.title, '地图名')
            ws.require(abs(scene.unit_settings.scale_length-1) < 1e-6, '请先核实尺寸并将单位缩放设为 1')
        except ValueError as error:
            self.report({'ERROR'}, str(error))
            return {'CANCELLED'}
        scene.unit_settings.system = 'METRIC'
        scene['ws_package'] = slug
        scene['ws_asset'] = slug
        scene['ws_label'] = name
        return {'FINISHED'}


PREFABS = {
    'crate': ((.48, .48, .48), 3., .71, '#bc8859'),
    'bench': ((2.1, .41, .48), 12., .91, '#bd8044'),
    'ball': ((.244, .244, .244), .61, .45, '#de682c'),
}


class WS_OT_Place(bpy.types.Operator):
    bl_idname = 'wushan.place'
    bl_label = '在 3D 光标处放置'
    bl_options = {'UNDO'}

    def execute(self, context):
        try:
            key, label = identity(context)
        except (ValueError, KeyError) as error:
            self.report({'ERROR'}, str(error))
            return {'CANCELLED'}
        scene = context.scene
        pos = scene.cursor.location.copy()
        kind = settings(context).kind
        title = label+' · '+key
        if kind == 'anchor':
            ob = empty(context, title, pos)
            tag(ob, key, label, 'anchor')
            ob['ws_target'] = empty(context, '视线 · '+key, pos+Vector((0, 4, 1.6)), 'CIRCLE')
            ob['ws_travel'] = True
            if not scene.get('ws_spawn'):
                scene['ws_spawn'] = ob
        elif kind in PREFABS:
            full, mass, reach, color = PREFABS[kind]
            half = Vector(full)*.5
            pos.z += half.z+.01
            ob = empty(context, title, pos, 'SPHERE' if kind == 'ball' else 'CUBE', 1., half)
            tag(ob, key, label, 'dynamic')
            ob['ws_view'] = kind
            ob['ws_mass'] = mass
            ob['ws_reach'] = reach
            ob['ws_color'] = color
            ob['ws_restitution'] = .79 if kind == 'ball' else .12
            ob['ws_friction'] = .45 if kind == 'ball' else .82
        else:
            size = {'solid': (.5,.5,.5), 'zone': (1.,1.,1.), 'place': (2.,2.,1.75)}[kind]
            pos.z += size[2]
            ob = empty(context, title, pos, 'CUBE', 1., size)
            tag(ob, key, label, 'fixed' if kind == 'solid' else 'zone')
            if kind == 'place':
                ob['ws_place'] = True
                ob['ws_priority'] = 1
                ob['ws_tags'] = 'interior'
        select(context, ob)
        return {'FINISHED'}


class WS_OT_Bind(bpy.types.Operator):
    bl_idname = 'wushan.bind'
    bl_label = '给所选网格添加碰撞'
    bl_options = {'UNDO'}

    def execute(self, context):
        gate = settings(context).binding == 'slider'
        try:
            key, label = identity(context, gate)
            mesh = context.active_object
            ws.require(mesh and mesh.type == 'MESH' and len(context.selected_objects) == 1, '单选一个网格')
            ws.require(mesh.parent is None and not mesh.library and 'ws_id' not in mesh,
                       '请选择没有父级、可编辑且未绑定过的网格。复杂形状可另放固定碰撞盒。')
            ws.require(len(mesh.material_slots) and all(s.material for s in mesh.material_slots),
                       '请先为网格指定材质，并检查材质的视口显示颜色')
            obj = mesh.evaluated_get(context.evaluated_depsgraph_get())
            corners = [obj.matrix_world @ Vector(v) for v in obj.bound_box]
            lo = Vector(min(c[i] for c in corners) for i in range(3))
            hi = Vector(max(c[i] for c in corners) for i in range(3))
            half, pos = (hi-lo)*.5, (hi+lo)*.5
            ws.require(min(half) > .001, '需要有厚度的网格，平面请另放碰撞盒')
            if gate:
                ws.require(min(half.x, half.y)*2 < .5,
                           '请选择与世界轴平行的薄门扇，厚度需小于 50 厘米')
        except (ValueError, KeyError) as error:
            self.report({'ERROR'}, str(error))
            return {'CANCELLED'}

        ob = empty(context, label+' · '+key, pos, 'CUBE', 1., half)
        tag(ob, key, label, 'slider' if gate else 'fixed')
        mesh.parent = ob
        mesh.matrix_parent_inverse = ob.matrix_basis.inverted()
        if gate:
            along_x = half.x >= half.y
            offset = Vector((2*half.x+.06,0,0) if along_x else (0,2*half.y+.06,0))
            span = max(half.x, half.y)+.62
            sensor_size = (span,3.9,half.z+.22) if along_x else (3.9,span,half.z+.22)
            sensor = empty(context, '感应区 · '+key, pos, 'CUBE', 1., sensor_size)
            tag(sensor, key+'.sensor', label+' · 感应区', 'sensor')
            ob['ws_sensor'] = sensor
            ob['ws_end'] = empty(context, '全开限位 · '+key, pos+offset)
            ob['ws_seconds'] = .8
            ob['ws_delay'] = .48
        select(context, ob)
        return {'FINISHED'}


class WS_OT_Start(bpy.types.Operator):
    bl_idname = 'wushan.choose_start'
    bl_label = '把所选旅行点设为出生点'
    bl_options = {'UNDO'}

    def execute(self, context):
        ob = context.active_object
        if not ob or ob.get('ws_role') != 'anchor':
            self.report({'ERROR'}, '请先选择旅行点')
            return {'CANCELLED'}
        context.scene['ws_spawn'] = ob
        return {'FINISHED'}


class WS_OT_Compile(bpy.types.Operator):
    bl_idname = 'wushan.compile'
    bl_label = '检查或导出'
    save: bpy.props.BoolProperty(default=False, options={'SKIP_SAVE'})

    def execute(self, context):
        try:
            if self.save:
                directory = settings(context).destination.strip()
                ws.require(directory and (Path(directory).is_absolute() or directory.startswith('//')),
                           '请选择输出目录')
                ws.require(not directory.startswith('//') or bpy.data.filepath,
                           '相对路径需要先保存 .blend 文件')
                pack, model = ws.publish(Path(bpy.path.abspath(directory)).resolve())
                self.report({'INFO'}, f'已导出 {pack.name} 和 {model.name}')
            else:
                pack = ws.compile_pack()
                raw = ws.cooked_glb(pack)
                self.report({'INFO'}, f"{len(pack['entities'])} 个实体，模型未压缩大小 {len(raw)/1e6:.2f} MB")
        except (ValueError, TypeError, KeyError, OSError, RuntimeError) as error:
            self.report({'ERROR'}, str(error))
            return {'CANCELLED'}
        return {'FINISHED'}


class WS_PT_Author(bpy.types.Panel):
    bl_label = '世界内容包'
    bl_idname = 'WS_PT_world_authoring'
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = '五山'
    bl_context = 'objectmode'

    def draw(self, context):
        layout, scene, s = self.layout, context.scene, settings(context)
        if 'ws_package' not in scene:
            layout.prop(s, 'package')
            layout.prop(s, 'title')
            layout.operator('wushan.create_map')
            return
        layout.label(text=scene['ws_package'], icon='WORLD')
        layout.prop(scene, '["ws_label"]', text='地图名')
        if not scene.get('ws_spawn'):
            layout.label(text='请先放置旅行点', icon='INFO')
        if not context.space_data.overlay.show_overlays:
            layout.prop(context.space_data.overlay, 'show_overlays', text='显示碰撞与锚点')
        box = layout.box()
        box.label(text='新增实体')
        box.prop(s, 'suffix')
        box.prop(s, 'label')
        box.prop(s, 'kind')
        box.operator('wushan.place')
        box.separator()
        box.prop(s, 'binding')
        box.operator('wushan.bind')

        ob = context.active_object
        if ob and 'ws_id' in ob:
            box = layout.box()
            box.label(text=ob['ws_id'])
            for key, name in [('ws_label','显示名'), ('ws_reach','持物距离'), ('ws_mass','质量'),
                              ('ws_color','颜色'), ('ws_seconds','开门秒数'), ('ws_delay','延时'),
                              ('ws_tags','标签'), ('ws_priority','地点优先级')]:
                if key in ob:
                    box.prop(ob, '["'+key+'"]', text=name)
            if ob.get('ws_role') == 'anchor':
                box.operator('wushan.choose_start')
        layout.operator('wushan.compile', text='检查场景').save = False
        layout.prop(s, 'destination')
        layout.operator('wushan.compile', text='导出到新目录', icon='EXPORT').save = True


classes = (WS_PG_Author, WS_OT_CreateMap, WS_OT_Place, WS_OT_Bind, WS_OT_Start, WS_OT_Compile, WS_PT_Author)


def unregister():
    previous = getattr(bpy.types.WindowManager, '_wushan_author_types', ())
    if previous:
        del bpy.types.WindowManager.wushan_author
        for cls in reversed(previous):
            bpy.utils.unregister_class(cls)
        del bpy.types.WindowManager._wushan_author_types


def register():
    unregister()
    for cls in classes:
        bpy.utils.register_class(cls)
    bpy.types.WindowManager.wushan_author = PointerProperty(type=WS_PG_Author)
    bpy.types.WindowManager._wushan_author_types = classes


if __name__ == '__main__':
    register()
