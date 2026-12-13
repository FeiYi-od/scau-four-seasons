# SPDX-License-Identifier: GPL-3.0-only
"""五山 · 植被视口。构建时调用 apply()，可选运行本文以启用 N 侧栏按钮。
只替换高负荷散布组在交互视口中的母株。原渲染母株、树位与变换保持原样。
"""
bl_info = {
    "name": "五山 · 植被视口",
    "author": "SCAU Campus Studio",
    "version": (1, 0, 0),
    "blender": (5, 2, 0),
    "location": "3D 视图 > 侧栏 > 五山",
    "description": "独立切换五山校园植被的轻量视口与原始精模，正式渲染保持精模",
    "category": "3D View",
}
import bpy
import math
import random
from bpy.props import BoolProperty
from math import cos, sin, tau

_TAG = "五山_视口分支"
_SWITCH = "五山 · 仅视口代理"
_CONTROL = "五山 · 视口启用"
_VIEW = "五山 · 当前为视口"
_PROXY = "五山 · 预览母株"
_FAMILIES = ("全域 · 乔木 ", "全域 · 林下 ", "全域 · flame",
             "花径 · 展叶 ", "庭院植株 · ", "林缘 · 斑块 ")
_BASE = 1_000_000


def _material(code):
    name = "勘景植被 · " + code
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
        rgba = tuple(((int(code[i:i+2], 16) / 255. + .055) / 1.055) ** 2.4
                     for i in (0, 2, 4)) + (1.,)
        mat.diffuse_color = rgba
        mat.roughness = .83
        mat.use_nodes = True
        bs = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bs.inputs['Base Color'].default_value = rgba
        bs.inputs['Roughness'].default_value = .83
    return mat


def _proxy(ref, shrub, blossom):
    """Low-poly crown lobes preserve each unscaled parent plant's own bounds and origin."""
    source = ref.data
    code = source.name
    key = "勘景母株 · " + code
    old = bpy.data.objects.get(key)
    if old and old.get('五山_原网格') == code:
        return old
    rng = random.Random(code)
    rand = rng.uniform
    xyz = list(zip(*[tuple(x) for x in ref.bound_box]))
    cx, cy, cz = [(min(a)+max(a))*.5 for a in xyz]
    rx, ry, h = (max(a)-min(a) for a in xyz)
    rx *= .5
    ry *= .5
    z = min(xyz[2])
    if min(rx, ry, h) <= 0:
        raise RuntimeError("无有效母株轮廓 " + ref.name)
    verts, faces, colors = [], [], []
    def face(ids, index):
        faces.append(tuple(ids))
        colors.append(index)
    def pt(x, y, zz):
        verts.append((x, y, zz))
        return len(verts)-1
    def pod(x, y, zz, a, b, c, index, size):
        base = pt(x, y, zz-c)
        top = pt(x+a*rand(-.17,.17), y+b*rand(-.17,.17), zz+c)
        rings = []
        phase = rand(0,tau)
        for level, width in ((-.38,.96),(.43,.86)):
            ring = []
            for j in range(size):
                angle = (j+.13*level)*tau/size + phase
                r = width*rand(.82,1.12)
                ring.append(pt(x+a*cos(angle)*r,y+b*sin(angle)*r,zz+c*(level+rand(-.14,.14))))
            rings.append(ring)
        low, high = rings
        for j in range(size):
            k = (j+1) % size
            face((base,low[k],low[j]),index)
            face((low[j],low[k],high[k],high[j]),index)
            face((top,high[j],high[k]),index)
    if shrub:
        pod(cx,cy,z+.49*h,.93*rx,.91*ry,.49*h,rng.choice((1,2)),5)
        pod(cx+.34*rx,cy-.33*ry,z+.43*h,.53*rx,.48*ry,.42*h,3,4)
        palette = ('554733','355534','527038','70904C')
    else:
        roots, tips = [], []
        for k in range(6):
            a=k*tau/6
            roots.append(pt(.023*h*cos(a),.023*h*sin(a),z))
            tips.append(pt(.38*cx+.011*h*cos(a),.38*cy+.011*h*sin(a),z+h*.63))
        for j in range(6):
            k=(j+1)%6
            face((roots[j],roots[k],tips[k],tips[j]),0)
        pod(cx,cy,z+h*.745,rx*.66,ry*.64,h*.255,2,7)
        phase=rand(0,tau)
        for j in range(6):
            a=phase+j*tau/6
            x=cx+rx*.56*cos(a)
            y=cy+ry*.56*sin(a)
            pod(x,y,z+h*rand(.54,.71),rx*rand(.39,.52),ry*rand(.38,.50),
                h*rand(.18,.27),1+(j%3),6)
        palette = (
            ('594335','2D4F2E','46642F','577643'),
            ('504737','34543A','526F39','6C8742'),
            ('594837','2F542F','3E6430','68854A'),
            ('584638','274D33','42663B','5F7941')
        )[sum(map(ord,code))%4]
        if blossom:
            palette += ('B74928','D15C31')
            for j in range(6):
                a=phase+j*tau/6
                pod(cx+.50*rx*cos(a),cy+.50*ry*sin(a),z+h*rand(.76,.88),
                    .26*rx,.21*ry,.075*h,4+(j%2),5)
    mesh = bpy.data.meshes.new(key)
    mesh.from_pydata(verts,[],faces)
    for color in palette:
        mesh.materials.append(_material(color))
    mesh.polygons.foreach_set('material_index', colors)
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.update()
    obj = bpy.data.objects.new(key,mesh)
    obj['五山_原网格'] = code
    obj.hide_render = True
    obj.hide_viewport = True
    ref.users_collection[0].objects.link(obj)
    return obj


def _install(tree, original, instance, proxy):
    def add(kind, name, x, y):
        n=tree.nodes.new(kind)
        n.name=n.label=name
        n.location=(x,y)
        return n
    original.location=(-640,25)
    original.label="原始母株 · 渲染"
    p=add('GeometryNodeObjectInfo',_PROXY,-640,-308)
    p.inputs['Object'].default_value=proxy
    vp=add('GeometryNodeIsViewport',_VIEW,-650,366)
    en=add('FunctionNodeBooleanMath',_CONTROL,-409,375)
    en.operation='AND'
    en.inputs[1].default_value=True
    sw=add('GeometryNodeSwitch',_SWITCH,-116,101)
    sw.input_type='GEOMETRY'
    link=tree.links.new
    link(vp.outputs[0],en.inputs[0])
    link(en.outputs[0],sw.inputs['Switch'])
    link(original.outputs['Geometry'],sw.inputs['False'])
    link(p.outputs['Geometry'],sw.inputs['True'])
    link(sw.outputs[0],instance.inputs['Instance'])
    tree[_TAG]=1


def _trees():
    return [g for g in bpy.data.node_groups if g.get(_TAG) and g.nodes.get(_CONTROL)]


def set_lightweight(enable=True):
    """Change only the boolean fed to the second input of IsViewport AND enabled."""
    groups=_trees()
    for group in groups:
        value=group.nodes[_CONTROL].inputs[1]
        if value.default_value != bool(enable):
            value.default_value=bool(enable)
            group.update_tag()
    return len(groups)


def apply():
    """Enable and return a summary. Repeated calls never duplicate branches."""
    report=[]
    seen=set()
    for ob in list(bpy.data.objects):
        if ob.type!='MESH' or not ob.name.startswith(_FAMILIES):
            continue
        for modifier in ob.modifiers:
            if modifier.type!='NODES' or modifier.name!='林分':
                continue
            tree=modifier.node_group
            if not tree or tree in seen:
                continue
            seen.add(tree)
            inst=next((n for n in tree.nodes if n.bl_idname=='GeometryNodeInstanceOnPoints'),None)
            if not inst or not inst.inputs['Instance'].is_linked:
                continue
            node=inst.inputs['Instance'].links[0].from_node
            exists=bool(tree.get(_TAG))
            if exists:
                if node.name!=_SWITCH:
                    continue
                node=node.inputs['False'].links[0].from_node
            if node.bl_idname!='GeometryNodeObjectInfo':
                continue
            ref=node.inputs['Object'].default_value
            if not ref or ref.type!='MESH' or not ref.name.startswith('母株 ') or not ref.users_collection:
                continue
            count=len(ob.data.vertices)
            high=len(ref.data.polygons)
            if count*high < _BASE and not exists:
                continue
            if exists:
                low=tree.nodes[_PROXY].inputs['Object'].default_value
            else:
                shrub=any(key in ob.name for key in ('林下','灌木','斑块'))
                low=_proxy(ref,shrub,'花' in ob.name and 'flame' in ob.name)
                _install(tree,node,inst,low)
            report.append((ob.name,count,high,len(low.data.polygons)))
    set_lightweight(True)
    return {'groups':len(report),'rows':report}


class WUSHAN_OT_limit_foliage(bpy.types.Operator):
    bl_idname='wushan.limit_foliage'
    bl_label='切换植被显示'
    bl_description='仅切换视口的校园散布植被。正式渲染始终使用精模'
    bl_options={'UNDO'}
    lightweight: BoolProperty(default=True,options={'SKIP_SAVE'})
    def execute(self,context):
        if not _trees() and self.lightweight:
            apply()
        if not set_lightweight(self.lightweight):
            self.report({'WARNING'},'尚未找到五山植被散布节点')
            return {'CANCELLED'}
        return {'FINISHED'}


class WUSHAN_PT_tree_preview(bpy.types.Panel):
    bl_label='植被视口'
    bl_space_type='VIEW_3D'
    bl_region_type='UI'
    bl_category='五山'
    bl_order=-10
    @classmethod
    def poll(cls,context):
        return context.scene and context.scene.name.endswith(' · 五山')
    def draw(self,context):
        controls=[t.nodes[_CONTROL].inputs[1].default_value for t in _trees()]
        row=self.layout.row(align=True)
        row.operator('wushan.limit_foliage',text='轻量代理',depress=bool(controls) and all(controls)).lightweight=True
        row.operator('wushan.limit_foliage',text='原始精模',depress=not any(controls)).lightweight=False
        self.layout.label(text='正式渲染始终使用精模',icon='RENDER_STILL')


_CLASSES=(WUSHAN_OT_limit_foliage,WUSHAN_PT_tree_preview)
def unregister():
    for cls in reversed(_CLASSES):
        old=getattr(bpy.types,cls.__name__,None)
        if old:
            bpy.utils.unregister_class(old)


def register():
    unregister()
    for cls in _CLASSES:
        bpy.utils.register_class(cls)


if __name__=='__main__':
    if not _trees():
        apply()
    register()
