# SPDX-License-Identifier: GPL-3.0-only
"""五山来信 · 可选积雪节点和一处虚构的雪地小景。广州常规冬季不启用。

在 Blender 中调用 snow_copy(material) 得到覆雪副本，返回 None 表示跳过。
默认从材质名推断积雪量。用 spec=(偏移, 迎风权重, 保留比例) 显式指定。
需联动时先创建 group = snowgroup()，再向各次调用传入 group=group。
可在节点组内调整“总积留率 · 0至1”。仅改变表面着色，不生成雪花或冰层几何。

blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  -P src/campus/addons/snow.py -- --out Wushan-parts --preview
"""

import bpy as b, math, re
from mathutils import Vector


def snowgroup():
    g = b.data.node_groups.new("积雪 · 迎风积留和融雪边缘", "ShaderNodeTree")
    for k, typ, val in [
        ("基底", "Shader", None),
        ("积雪偏移", "Float", 0),
        ("迎风权重", "Float", 1),
        ("保留比例", "Float", 1),
    ]:
        p = g.interface.new_socket(name=k, in_out="INPUT", socket_type="NodeSocket" + typ)
        if val != None:
            p.default_value = val
    g.interface.new_socket(name="覆雪", in_out="OUTPUT", socket_type="NodeSocketShader")

    def create(t, x, y, tag=""):
        n = g.nodes.new(t)
        n.location = x, y
        n.label = tag
        if tag:
            n.name = tag
        return n

    def put(a, c):
        if isinstance(a, b.types.NodeSocket):
            g.links.new(a, c)
        else:
            c.default_value = a

    def op(t, a, k, x, y):
        n = create("ShaderNodeMath", x, y)
        n.operation = t
        put(a, n.inputs[0])
        put(k, n.inputs[1])
        return n.outputs[0]

    i = create("NodeGroupInput", -1600, 80)
    out = create("NodeGroupOutput", 1280, 200)
    geo = create("ShaderNodeNewGeometry", -1620, 680)
    norm = create("ShaderNodeVectorMath", -1410, 580, "风雪方向")
    norm.operation = "DOT_PRODUCT"
    put(geo.outputs["Normal"], norm.inputs[0])
    norm.inputs[1].default_value = (0.102, -0.041, 0.993)
    nz = op("MULTIPLY", norm.outputs["Value"], i.outputs[2], -1010, 560)

    def noise(q, x, y, detail):
        n = create("ShaderNodeTexNoise", x, y)
        n.inputs["Scale"].default_value = q
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = 0.585
        put(geo.outputs["Position"], n.inputs["Vector"])
        return n.outputs["Fac"]

    coarse = noise(0.78, -1420, -230, 3.2)
    fine = noise(6.2, -1420, -595, 2.1)
    micro = noise(134.0, -370, -700, 1.7)
    a = op("MULTIPLY", coarse, 1.13, -1080, -260)
    c = op("MULTIPLY", fine, 0.54, -1080, -505)
    n = op("ADD", a, c, -862, -200)
    n = op("ADD", n, i.outputs[1], -660, -134)
    n = op("ADD", n, nz, -439, 370)
    w = create("ShaderNodeValue", -441, 98, "雪线 · 升高则雪少")
    w.outputs[0].default_value = 1.50
    n = op("SUBTRACT", n, w.outputs[0], -212, 330)
    n = op("MULTIPLY", n, 9.5, 0, 350)
    n.node.use_clamp = True
    n = op("MULTIPLY", n, i.outputs[3], 211, 372)
    power = create("ShaderNodeValue", 206, 582, "总积留率 · 0至1")
    power.outputs[0].default_value = 1.0
    n = op("MULTIPLY", n, power.outputs[0], 415, 436)
    n.node.use_clamp = True
    color = create("ShaderNodeMixRGB", -68, -55, "雪窝和冰晶")
    put(coarse, color.inputs[0])
    color.inputs[1].default_value = (0.54, 0.639, 0.771, 1)
    color.inputs[2].default_value = (0.968, 0.974, 0.988, 1)
    bump = create("ShaderNodeBump", 110, -503, "细粒")
    put(micro, bump.inputs["Height"])
    bump.inputs["Strength"].default_value = 0.21
    bump.inputs["Distance"].default_value = 0.0026
    m = create("ShaderNodeBump", 388, -372, "风蚀")
    put(fine, m.inputs["Height"])
    put(bump.outputs[0], m.inputs["Normal"])
    m.inputs["Strength"].default_value = 0.395
    m.inputs["Distance"].default_value = 0.019
    diffuse = create("ShaderNodeBsdfDiffuse", 654, 28, "散射")
    put(color.outputs[0], diffuse.inputs[0])
    diffuse.inputs["Roughness"].default_value = 0.29
    put(m.outputs[0], diffuse.inputs["Normal"])
    comb = create("ShaderNodeMixShader", 955, 196)
    put(n, comb.inputs[0])
    put(i.outputs[0], comb.inputs[1])
    put(diffuse.outputs[0], comb.inputs[2])
    put(comb.outputs[0], out.inputs[0])
    return g


def values(n):
    if re.search(
        r"玻|花粉|羽绒|帽子|发光|灯|水面|水底|水草|水下|阴影|贴花|贴纸|窗内|树影|耕牛|湖光|积水|水域|褶边|门窗|羊毛|服装|人物|布料|校名|卷帘|字样|内窗|果蔬|菜档|柜台|店铺|蜂窝|障碍|羽毛|天鹅|翼羽|唇|皮肤|裤|性别|人物|衣领|云雾|湿空气|^市集|^货|湖水|[Ll]ake|[Gg]lass|[Rr]iver|[Ww]ater|[Cc]urtain|人像|袖|连衣|瞳孔|头发|肤|积雪|雪絮",
        n,
    ):
        return
    if n.startswith("S54 /") and not re.search(
        "青棚|灰棚|绿棚|卷材|屋面皮|瓷白|檐角|步砖|旧砖|暗砖|淡砖|路面|灰粉|百叶|深棚", n
    ):
        return
    if re.search(
        "五山 / (lawn|woods|mud|crop|outerground|distant)|草层|修剪草|竹铭｜草海|地被|草坪|草甸|细草|带状草|土壤|野草|泥土|绒面|地衣|叶凋落",
        n,
    ):
        return (0.985, 0.0, 0.986)
    if re.search(
        "青棚|雨棚|屋面|顶棚|女儿墙|釉瓦|板瓦|筒瓦|瓦头|老化瓦|压脊|绿瓦|瓦当|卷材|黏土瓦|ledge|/ (slate|tin|tar)",
        n,
    ):
        return (0.146, 1.0, 0.993)
    if re.search("树皮|裸枝|树干|侧枝|枝条|枝干|小枝|枝梗", n):
        return (-0.079, 1, 0.944)
    if n.startswith("S54 /") and re.search("步砖|暗砖|旧砖|淡砖|路面", n):
        return (-0.30, 1, 0.53)
    if re.search(
        "细叶|绿篱|树篱|梢叶|勒杜鹃|油绿|灌丛|浅绿|绿带|绿化|新尖|青筋|剑叶|叶背|扇叶|扇芯|扇青|杉羽|杉叶|复叶|枝叶|落羽|枯叶|花序|十二月|灌木|樟叶|行道树|庭树|勘景植被|林缘|香樟|园叶|木棉|榕叶|叶片|黄叶|鲜叶|叶簇|嫩叶|树冠|棕榈|茶叶|绿叶|秋叶",
        n,
    ):
        return (0.296, 0.87, 0.939)
    if re.search(
        "铺地|铺装|步道|沿石|路沿|地面|广场|楼梯|礓|火烧|地砖|浅色步道|行道铺|淡砖|暗砖|旧砖|步砖|木栈道|/ walk",
        n,
    ):
        return (-0.154, 1, 0.955)
    if re.search("asphalt|沥青|路面|车道|/ stripe", n):
        return (-0.247, 1.0, 0.92)
    if re.search(
        "窗|饮|教具|轮胎|衣|饮料|课桌|教学椅|家具|海报|纸|架子|广告|裤|脸|鞋|车轮|单车|[a-zA-Z]+_Skin", n
    ):
        return
    if re.search("岸石|黄蜡石|rock_moss|台阶|路缘|驳岸|草丛|近岸|凳|石栏|栏杆|树池|栏板", n):
        return (0.007, 1, 0.993)
    if re.search(
        "三角市|五山|馆|亭|牌坊|教三|绿榕|校车|外墙|红砖|门楼|植物|顶|石|檐|瓦|楼|墙|路|瓷砖|雨篷|遮阳|校园|护栏|栏|台基|墙|檐口|桥面|踏步|铜柱|百叶|柱|砖|塔|亭|水泥|门廊|广场|^C1|器材|设施",
        n,
    ):
        return (-0.073, 1.0, 0.973)


def snow_copy(material, *, group=None, spec=None):
    """Return a local copy, never rewire a shared source material.

    An existing coated copy is returned as is. Unrecognised materials and
    materials without a connected surface are skipped unless a surface and
    an explicit accumulation profile are both available.
    """
    if not material or not material.node_tree:
        return None
    marker = "wushan_snow_layer"
    if material.get(marker):
        return material
    if spec is None:
        spec = values(material.name)
    if spec is None:
        return None
    spec = tuple(map(float, spec))
    if len(spec) != 3 or not all(math.isfinite(x) for x in spec) or not 0 <= spec[2] <= 1:
        raise ValueError("Expected (offset, wind, retention), retention in [0, 1]")

    def outputs(tree):
        return [
            n
            for n in tree.nodes
            if n.type == "OUTPUT_MATERIAL" and n.is_active_output and n.inputs[0].is_linked
        ]

    if not outputs(material.node_tree):
        return None
    if group is None:
        group = snowgroup()
    copy = material.copy()
    copy.name = "积雪 · " + material.name
    copy[marker] = True
    tree = copy.node_tree
    for output in outputs(tree):
        orig = output.inputs[0].links[0].from_socket
        layer = tree.nodes.new("ShaderNodeGroup")
        layer.node_tree = group
        layer.location = output.location.copy()
        output.location.x += 238
        layer.width = 198
        for j, v in enumerate(spec, 1):
            layer.inputs[j].default_value = v
        tree.links.new(orig, layer.inputs[0])
        tree.links.new(layer.outputs[0], output.inputs[0])
    return copy


def main():
    import argparse
    import sys
    import random
    from pathlib import Path

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--preview", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    out = args.out.expanduser().resolve()
    out.mkdir(parents=True, exist_ok=True)
    path = out / "Wushan-Snow.blend"
    if path.exists() or (args.preview and path.with_suffix(".png").exists()):
        parser.error("目标文件已存在，请使用新的 --out 目录。")

    b.ops.wm.read_factory_settings(use_empty=True)
    scene = b.context.scene
    scene.name = "雪地长椅 · 积雪材质演示"
    group = snowgroup()
    rng = random.Random(45)

    def surface(name, rgb, spec=None, *, wood=False):
        mat = b.data.materials.new(name)
        if not mat.node_tree:
            mat.use_nodes = True
        shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        shader.inputs["Base Color"].default_value = (*rgb, 1)
        shader.inputs["Roughness"].default_value = 0.82
        tree = mat.node_tree
        coord = tree.nodes.new("ShaderNodeTexCoord")
        coord.location = (-1240, 320)
        stretch = tree.nodes.new("ShaderNodeVectorMath")
        stretch.operation = "MULTIPLY"
        stretch.location = (-1010, 320)
        stretch.inputs[1].default_value = (1.4, 66.0, 66.0) if wood else (43.0,) * 3
        noise = tree.nodes.new("ShaderNodeTexNoise")
        noise.location = (-810, 320)
        noise.inputs["Scale"].default_value = 1.9
        noise.inputs["Detail"].default_value = 3.0
        ramp = tree.nodes.new("ShaderNodeValToRGB")
        ramp.location = (-585, 320)
        for stop, factor in zip(ramp.color_ramp.elements, (0.27, 1.33)):
            stop.color = (*(factor * c for c in rgb), 1.0)
        tree.links.new(coord.outputs["Object"], stretch.inputs[0])
        tree.links.new(stretch.outputs[0], noise.inputs["Vector"])
        tree.links.new(noise.outputs[0], ramp.inputs[0])
        tree.links.new(ramp.outputs[0], shader.inputs["Base Color"])
        result = snow_copy(mat, group=group, spec=spec)
        assert result is not None
        b.data.materials.remove(mat)
        return result

    def block(label, mat, xyz, size, edge=0.006):
        b.ops.mesh.primitive_cube_add(size=1, location=xyz)
        obj = b.context.object
        obj.name = label
        obj.dimensions = size
        b.ops.object.transform_apply(location=False, rotation=False, scale=True)
        obj.data.materials.append(mat)
        mod = obj.modifiers.new("倒角", "BEVEL")
        mod.width, mod.segments = edge, 3
        return obj

    timber = surface("长椅 · 木条", (0.28, 0.095, 0.03), (-0.141, 1.0, 0.99), wood=True)
    stone = surface("石凳 · 混凝土", (0.24, 0.22, 0.2))
    dark = surface("路缘 · 缝隙", (0.038, 0.04, 0.043), (-0.35, 1.0, 0.73))
    paving = [
        surface(f"铺装 · 细石板 {n}", (0.105 + n * 0.012, 0.12 + n * 0.013, 0.134 + n * 0.014))
        for n in range(4)
    ]
    block("路面基层", dark, (0, 0, -0.07), (16, 16, 0.08))
    tiles = {}
    for row in range(-8, 21):
        for col in range(-10, 6):
            paving_mat = rng.choice(paving)
            position = ((col + 0.5 * (row % 2)) * 0.6, row * 0.3, -0.022)
            if paving_mat not in tiles:
                tiles[paving_mat] = block("步道板", paving_mat, position, (0.594, 0.295, 0.044), 0.002)
            else:
                tile = tiles[paving_mat].copy()
                scene.collection.objects.link(tile)
                tile.location = position
    for i in (-1, 1):
        block("长凳 · 支座", stone, (i * 0.67, 0, 0.186), (0.19, 0.40, 0.37), 0.016)
        block(
            "长凳 · 靠背支柱", stone, (i * 0.67, 0.228, 0.616), (0.108, 0.068, 0.393)
        ).rotation_euler.x = -0.16
    for i in range(5):
        block("长凳 · 座板", timber, (0, i * 0.087 - 0.174, 0.397), (1.76, 0.076, 0.053))
    for i in range(3):
        block(
            "长凳 · 靠背", timber, (0, 0.162 + 0.016 * i, 0.56 + 0.101 * i), (1.76, 0.046, 0.089)
        ).rotation_euler.x = -0.16

    scene.world = b.data.worlds.new("冬日天空")
    if not scene.world.node_tree:
        scene.world.use_nodes = True
    sky = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    sky.inputs[0].default_value = (0.48, 0.63, 0.87, 1.0)
    sun = b.data.lights.new("低角度阳光", "SUN")
    sun.color = (1.0, 0.88, 0.73)
    sun.energy = 3.35
    sun.angle = 0.11
    lamp = b.data.objects.new(sun.name, sun)
    scene.collection.objects.link(lamp)
    lamp.location = (-4, 0.7, 2.5)
    lamp.rotation_euler = (-lamp.location).to_track_quat("-Z", "Y").to_euler()
    cam = b.data.cameras.new("雪地长椅")
    cam.lens = 55
    scene.camera = b.data.objects.new(cam.name, cam)
    scene.collection.objects.link(scene.camera)
    scene.camera.location = (2.1, -2.8, 1.98)
    scene.camera.rotation_euler = (
        (Vector((0, 0, 0.35)) - scene.camera.location).to_track_quat("-Z", "Y").to_euler()
    )
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1080, 720
    scene.render.resolution_percentage = 100
    scene.render.filepath = "//Wushan-Snow.png"
    b.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
    if args.preview:
        b.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
