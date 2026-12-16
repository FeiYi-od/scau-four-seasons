# SPDX-License-Identifier: GPL-3.0-only
"""泰山 3、4、7、8 栋与双列车棚。材质坐标按组装器中的局部米制顶点计算。"""
from functools import lru_cache
import bpy
from taishan.model import DORMS


# Each floor is measured from the site's R74.4 anchor, not the world origin.
PARK = "ts-park-78"
LAYOUT = {f"ts-dorm-{n:02}": (w, d, yaw, level, bays)
          for n, _, _, _, w, d, yaw, level, bays in DORMS}
FLOOR_Z = {key: value[3] for key, value in LAYOUT.items()}
FLOOR_Z[PARK] = .815


def rgb(hex_value):
    def lin(n):
        v = n/255.
        return v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
    return tuple(lin(v) for v in bytes.fromhex(hex_value.lstrip("#")))+(1.,)


def scaled(colour, intensity):
    return tuple(min(.98, max(0., v*intensity)) for v in colour[:3])+(1.,)


class Field:
    """One graph per finish and swatch. Geometry remains editable and image-free."""
    def __init__(self, material):
        self.t = material.node_tree
        self.shader = self.t.nodes.get("Principled BSDF")
        self.shader.location = (2500, 0)
        self.t.nodes.get("Material Output").location = (2840, 0)
        self.level = {}
        self.tiers = {}
        tex = self.node("TexCoord", "米制坐标")
        self.uv = tex.outputs["Object"]
        split = self.node("SeparateXYZ", "沿场地", self.uv)
        self.put(split.inputs[0], self.uv)
        self.x, self.y, self.z = split.outputs[:3]

    def node(self, kind, label, *args):
        item = self.t.nodes.new("ShaderNode"+kind)
        item.label = label
        tier = max((self.level[v.node] for v in args if hasattr(v, "node")), default=-1)+1
        self.level[item] = tier
        row = self.tiers.get(tier, 0)
        self.tiers[tier] = row+1
        item.location = (-3100+tier*223, 520-row*452)
        return item

    def put(self, dest, source):
        if hasattr(source, "node"):
            self.t.links.new(source, dest)
        else:
            dest.default_value = source

    def calc(self, op, a, b=0., label=""):
        node = self.node("Math", label, a, b)
        node.operation = op
        self.put(node.inputs[0], a)
        self.put(node.inputs[1], b)
        return node.outputs[0]

    def curve(self, factor, points, label):
        node = self.node("ValToRGB", label, factor)
        ramp = node.color_ramp
        self.put(node.inputs[0], factor)
        for i, (where, colour) in enumerate(points):
            elem = ramp.elements[i] if i < 2 else ramp.elements.new(where)
            elem.position = where
            elem.color = colour
        return node.outputs[0]

    def remap(self, field, a, b, lo=0., hi=1., label=""):
        node = self.node("MapRange", label, field)
        node.clamp = True
        for i, v in enumerate((field, a, b, lo, hi)):
            self.put(node.inputs[i], v)
        return node.outputs[0]

    def lerp(self, a, b, t, op="MIX", label=""):
        node = self.node("MixRGB", label, t, a, b)
        node.blend_type = op
        for i, v in enumerate((t, a, b)):
            self.put(node.inputs[i], v)
        return node.outputs[0]

    def noise(self, label, scale, detail=4.1, warp=.24, axes=(1., 1., 1.)):
        co = self.uv
        if axes != (1., 1., 1.):
            ratio = self.node("VectorMath", label+" · 比例", co)
            ratio.operation = "MULTIPLY"
            self.put(ratio.inputs[0], co)
            ratio.inputs[1].default_value = axes
            co = ratio.outputs[0]
        node = self.node("TexNoise", label, co)
        self.put(node.inputs["Vector"], co)
        for key, value in (("Scale", scale), ("Detail", detail), ("Roughness", .631),
                           ("Distortion", warp)):
            node.inputs[key].default_value = value
        return node.outputs["Fac"]

    def distance(self, value, origin, period=None):
        u = self.calc("SUBTRACT", value, origin)
        if period is not None:
            u = self.calc("PINGPONG", u, period*.5)
        return self.calc("ABSOLUTE", u)

    def finish(self, colour, rough, bump, height, metal=0., strength=.47):
        node = self.node("Bump", "实体表层颗粒", bump)
        self.put(node.inputs["Height"], bump)
        node.inputs["Strength"].default_value = strength
        node.inputs["Distance"].default_value = height
        for name, value in (("Base Color", colour), ("Roughness", rough), ("Metallic", metal),
                            ("Normal", node.outputs[0])):
            self.put(self.shader.inputs[name], value)
        self.shader.location.x = max(200, max(n.location.x for n in self.level)+348)
        self.t.nodes.get("Material Output").location.x = self.shader.location.x+325


def entrance(g, sid, style, mid, speck):
    """Weathering follows each doorway, the actual arcaded piers and west-wall returns."""
    width, depth, yaw, level, bays = LAYOUT[sid]
    axes = g.node("VectorRotate", "沿宿舍长边", g.uv)
    axes.rotation_type = 'Z_AXIS'
    axes.inputs["Angle"].default_value = -yaw
    g.put(axes.inputs["Vector"], g.uv)
    split = g.node("SeparateXYZ", "门口坐标", axes.outputs[0])
    g.put(split.inputs[0], axes.outputs[0])
    x = g.calc("ADD", split.outputs[0], .5*width)
    y = split.outputs[1]
    ay = g.calc("ABSOLUTE", y)

    def patch(px, py, rx, ry, v=y):
        dx, dy = g.distance(x, px), g.distance(v, py)
        radius = g.calc("ADD", g.calc("MULTIPLY", dx, 1./rx), g.calc("MULTIPLY", dy, 1./ry))
        return g.remap(radius, .12, 1.399, 1., .0)

    detail = g.lerp(mid, speck, .308)
    where = .0
    if sid == "ts-dorm-03":
        # Late-summer check-in photo: two dark patches just outside the orange canopy.
        left = g.calc("MAXIMUM", patch(-2.881, 2.089, .873, .689),
                      patch(-3.285, 1.341, .691, .556))
        right = g.calc("MAXIMUM", patch(-2.614, -2.912, .781, 1.295),
                       patch(-3.283, -1.879, .805, .947))
        field = g.calc("MAXIMUM", left, right)
        split = g.remap(detail, .342, .679, -.756, .734)
        where = g.remap(g.calc("ADD", g.calc("MULTIPLY", field, .624), split),
                        .313, .473, .0, .588)
        where = g.calc("MULTIPLY", where, g.remap(field, .0, .27), "橙门外石材水痕")
    elif sid == "ts-dorm-04":
        where = g.calc("MULTIPLY", patch(-2.751, 3.255, 1.152, 1.092, ay), .537,
                       "入口方柱")
    elif sid == "ts-dorm-07":
        # Moss under the south return and beside the standpipe in the 7 west photo.
        wall = g.remap(g.distance(x, -.129), .053, .799, .899, .0)
        wall = g.calc("MULTIPLY", wall, g.remap(y, -3.421, -2.902, 1., 0.))
        where = g.calc("MAXIMUM", wall, patch(-.635, -4.45, .813, 1.126))
        where = g.calc("MAXIMUM", where, g.remap(x, -2.505, -1.55, .655, 0.), "路缘积灰")
    if style == "铺地":
        # The ends stop before the corners rather than tiling out onto the pavement.
        dx = g.distance(x, 1.90, (width-3.80)/bays)
        dy = g.distance(ay, depth/2.-.93)
        pier = g.remap(g.calc("MAXIMUM", dx, dy), .315, .892, .824, .0)
        door = g.remap(g.distance(ay, 3.452), .02, .336, .328, .0)
        where = g.calc("MAXIMUM", where, g.calc("MAXIMUM", pier, door), "柱脚及门槛")
    return g.calc("MULTIPLY", where, g.remap(detail, .303, .62, .56, 1.))


def apron(g, base, style, sid):
    """Broken-in paving with a finer matrix visible between the dull damp patches."""
    exposed = style in ("停车坪", "车棚坡口", "车棚边坡")
    roughstone = style in ("门外坡道", "红砖", "梯面")
    broad = g.noise("水泥色差", .624 if exposed else .92, 5.1, .51, (.89, 1.21, 1.))
    mid = g.noise("潮迹边缘", 3.05 if exposed else 4.38, 4.7, .72)
    speck = g.noise("旧骨料", 24.8 if exposed else 32.1, 3.45, .25)
    tooth = g.noise("砂粒", 128., 2.6, .12)
    stained = g.lerp(broad, mid, .329)
    dry = g.lerp(stained, speck, .217)
    palette = (.51, .775, .951, 1.121, 1.327) if exposed else (.647, .839, .951, 1.116, 1.221)
    col = g.curve(dry, [(p, scaled(base, t)) for p, t in zip((.28, .422, .5, .59, .729), palette)],
                  "水泥和石屑")
    wet = g.remap(stained, .321, .451, .92 if exposed else .49, .0, "褪去的水痕")
    grain = g.curve(speck, ((.28, (.353, .329, .317, 1.)), (.415, (.761, .747, .712, 1.)),
                           (.535, (.992, .991, .982, 1.)), (.64, (.793, .772, .728, 1.)),
                           (.726, (.457, .424, .389, 1.))), "细碎石斑")
    col = g.lerp(col, grain, .383 if exposed else .25, "MULTIPLY", "石骨料")
    bump = g.lerp(tooth, speck, .418)
    if exposed:
        # 7/8 柱列和隔板落脚处。与 Frame.parking 及 shelters 的柱距对齐。
        edge = g.calc("ABSOLUTE", g.y)
        post_x = g.distance(g.x, -21.939, 4.872)
        post_y = g.distance(edge, 2.57, 2.75)
        post_y = g.calc("MAXIMUM", post_y, g.remap(edge, 1.65, 2.25, .8, 0.))
        near = g.calc("MAXIMUM", post_x, post_y)
        column = g.remap(near, .109, .543, 1., 0., "钢柱脚溅水")
        panel = g.distance(g.x, -22.056, 4.872)
        span = g.calc("MINIMUM", g.remap(edge, 1.906, 2.137), g.remap(edge, 5.814, 6.021, 1., 0.))
        span = g.calc("MULTIPLY", span, g.remap(g.x, -18.8, -18.4))
        divider = g.calc("MULTIPLY", g.remap(panel, .054, .253, .626, 0.),
                         span, "隔板积灰")
        edge_dust = g.remap(edge, 5.663, 6.476, .0, .533, "棚后雨痕")
        wear = g.calc("MAXIMUM", column, g.calc("MAXIMUM", divider, edge_dust))
        dust = g.calc("MULTIPLY", wear, g.remap(mid, .351, .618, .414, .966))
        col = g.lerp(col, rgb("#665539"), dust, "MULTIPLY", "柱根积灰")
        wet = g.calc("MAXIMUM", wet, g.calc("MULTIPLY", dust, .721))
        pits = g.remap(speck, .32, .63, -.009, .009)
        x = g.calc("ADD", g.x, pits)
        y = g.calc("ADD", edge, pits)
        sx = g.distance(x, -22.501, 4.872)
        if style == "车棚坡口":
            sx = g.distance(x, -24.416)
            sy = g.calc("MINIMUM", g.distance(y, 2.247), g.distance(y, 5.82))
            # The ramp runs to x=-26.27. Keep the central wheel track lighter.
            curb = g.calc("MULTIPLY", g.remap(g.x, -26.31, -25.64, .955, 0.),
                          g.remap(edge, 1.356, 2.207))
            col = g.lerp(col, rgb("#69634A"), curb, "MULTIPLY", "混凝土边沿")
            wet = g.calc("MAXIMUM", wet, g.calc("MULTIPLY", curb, mid))
            # Rectangular cover on the existing south cheek, by the ragged verge.
            u = g.calc("SUBTRACT", g.distance(g.x, -25.786), .385)
            v = g.calc("SUBTRACT", g.distance(g.y, -2.606), .463)
            joint = g.remap(g.calc("MAXIMUM", u, v), -.002, .151, .964, .0)
            buildup = g.calc("MULTIPLY", joint, g.remap(speck, .38, .59, 1., .178))
            col = g.lerp(col, rgb("#495132"), buildup, "MULTIPLY", "井沿积垢")
        elif style == "停车坪":
            sy = g.calc("MINIMUM", g.distance(y, 2.247), g.distance(y, 5.82))
        else:
            sy = g.distance(y, 6.498)
        seam = g.calc("MINIMUM", sx, sy)
        score = g.remap(seam, .003, .014, 1., 0., "分仓缝")
        margin = g.remap(seam, .002, .068, .442, .0)
        bump = g.lerp(bump, (0., 0., 0., 1.), score)
        col = g.lerp(col, rgb("#776D5F"), g.calc("MAXIMUM", score, margin), "MULTIPLY", "接缝磨边")
    elif roughstone:
        drift = g.remap(mid, .284, .408, .52, .0)
        col = g.lerp(col, rgb("#887664"), drift, "MULTIPLY", "踏口积尘")
    if style in ("铺地", "门外坡道"):
        ground = entrance(g, sid, style, mid, speck)
        extra = "#6A6B49" if sid == "ts-dorm-07" else "#836F5C"
        col = g.lerp(col, rgb(extra), g.calc("MULTIPLY", .572, ground), "MULTIPLY", "铺地边角")
        wet = g.calc("MAXIMUM", wet, ground)
    col = g.lerp(col, rgb("#6F674E"), wet, "MULTIPLY", "局部湿斑")
    rough = g.calc("SUBTRACT", g.remap(tooth, .24, .79, .64, .839),
                   g.calc("MULTIPLY", wet, .351 if exposed else .227))
    g.finish(col, rough, bump, .006 if exposed else .003, strength=.54)


def marking(g, base):
    paint = g.noise("磨耗", 4.32, 4.6, .392, (.624, 1.067, 1.))
    chips = g.noise("漆粒", 42.92, 3.1, .7)
    fine = g.noise("露底", 123., 2.7, .19)
    shape = g.lerp(paint, chips, .448)
    y = g.distance(g.calc("ABSOLUTE", g.y), 1.957)
    rim = g.remap(y, .037, .05, .0, .129, "黄线起边")
    defects = g.calc("SUBTRACT", shape, rim)
    mask = g.remap(defects, .358, .402, .87, 0., "磨损和剥落")
    coat = g.curve(shape, ((.233, scaled(base, .434)), (.41, scaled(base, .79)),
                           (.579, base), (.736, scaled(base, 1.069))), "褪色黄漆")
    col = g.lerp(coat, rgb("#938B76"), mask)
    g.finish(col, g.remap(fine, .267, .712, .414, .671), g.lerp(fine, defects, .348), .0017)


def contact(g, base, style, level):
    """Rain wash above the shoe and contact oxidation on painted steel."""
    is_metal = style in ("门架", "钢柱", "挡板", "钢座", "涂装")
    is_scrim = style == "挡板"
    dust = g.noise("沿立面淌水", 8.74 if is_metal else 5.63, 4.2, .371, (1., 1., .102))
    uneven = g.noise("收水边界", 3.83, 4.7, .273)
    speck = g.noise("漆皮" if is_metal else "砖面挂灰", 68.35 if is_metal else 46.19, 3.8, .443)
    rough = g.noise("细砂面", 139., 2.2, .069)
    h = g.calc("SUBTRACT", g.z, level)
    ragged = g.remap(uneven, .314, .662, -.099, .119)
    low = g.calc("ADD", h, ragged)
    heel = g.remap(low, -.031, .285 if is_metal else .58, 1., .0, "近地返潮")
    var = g.lerp(dust, speck, .317)
    drips = g.remap(var, .352, .586, .7, .0)
    if is_scrim:
        y = g.calc("ABSOLUTE", g.y)
        grid = g.distance(y, 2.113, 1.212)
        rim = g.remap(grid, .018, .087, .76, .0, "板缝积灰")
        head = g.remap(h, 1.539, 1.682, 0., .644)
        heel = g.calc("MAXIMUM", heel, g.calc("MAXIMUM", head, rim))
    elif style in ("钢柱", "钢座"):
        foot = g.remap(g.distance(h, .227), .011, .057, .958, 0., "座板铁锈")
        heel = g.calc("MAXIMUM", heel, foot)
    soft = g.lerp(uneven, var, .597)
    col = g.curve(soft, ((.271, scaled(base, .596 if is_metal else .746)),
                         (.464, scaled(base, .942)), (.582, scaled(base, 1.049)),
                         (.744, scaled(base, 1.106))), "漆面" if is_metal else "瓷面")
    dark = "#4A412F" if not is_metal else ("#554B36" if is_scrim else "#723818")
    tint = g.calc("MULTIPLY", heel, g.remap(var, .339, .621, .926, .229))
    col = g.lerp(col, rgb(dark), tint, "MULTIPLY", "沿下缘积灰")
    if style == "墙脚" and level == FLOOR_Z["ts-dorm-07"]:
        # A more pronounced tide mark just above the ground around the south-west corner.
        corner = g.calc("MINIMUM", g.remap(g.x, -26.326, -25.96, .87, .0),
                        g.remap(g.y, -2.883, -2.421, .87, .0))
        moss = g.calc("MULTIPLY", corner, g.remap(low, .089, .436, .891, .0))
        moss = g.calc("MULTIPLY", moss, g.remap(uneven, .295, .578, .05, 1.))
        col = g.lerp(col, rgb("#62502C"), moss, "MULTIPLY", "墙根返潮")
    if is_metal:
        edge = g.calc("MAXIMUM", heel, g.calc("MULTIPLY", .284, drips))
        chip = g.calc("MULTIPLY", edge, g.remap(speck, .27, .394, .82, .0))
        col = g.lerp(col, rgb("#754630") if not is_scrim else rgb("#6B6E61"), chip,
                     label="露底细点")
    gloss = g.remap(rough, .176, .827, .369 if is_metal else .545, .582 if is_metal else .806)
    g.finish(col, gloss, g.lerp(speck, drips, .134), .0012 if is_metal else .0024,
             metal=.179 if is_metal else .0, strength=.381)


def cast_iron(g, base):
    pitting = g.noise("铸造砂面", 81., 3.2, .39)
    dark = g.noise("锈斑", 14.16, 4.2, .346)
    rust = g.remap(dark, .363, .462, .788, .0)
    tone = g.curve(pitting, ((.21, scaled(base, .328)), (.482, scaled(base, .81)),
                            (.659, scaled(base, 1.31)), (.825, scaled(base, 1.64))), "铸铁")
    colour = g.lerp(tone, rgb("#755744"), rust)
    g.finish(colour, g.remap(pitting, .287, .644, .373, .716), pitting, .00163, metal=.447)


@lru_cache(None)
def finish(style, swatch, sid):
    level = FLOOR_Z[sid]-(5.05*22/30 if style == "护壁" else 0.)
    mat = bpy.data.materials.new("泰山 · "+style+" "+swatch+" · "+str(level))
    mat.use_nodes = True
    base = rgb(swatch)
    mat.diffuse_color = base
    g = Field(mat)
    if style in ("停车坪", "车棚坡口", "车棚边坡", "门外坡道", "红砖", "梯面", "铺地"):
        apron(g, base, style, sid)
    elif style == "热熔标线":
        marking(g, base)
    elif style == "检查盖":
        cast_iron(g, base)
    else:
        contact(g, base, style, level)
    return mat


def dress(obj):
    sid = obj.get("site", "")
    if sid not in FLOOR_Z or obj.type != "MESH":
        return
    tag, swatch = obj["part"], obj["swatch"]
    style = None
    if sid == PARK:
        style = {
            "车道黄线": "热熔标线", "停车区地坪": "停车坪", "车棚坡口": "车棚坡口",
            "车棚两侧接坡": "车棚边坡", "分段挡板": "挡板", "挡板压条": "挡板",
            "分隔板铝收口": "挡板", "车棚方柱": "钢柱", "车棚柱脚": "钢座",
            "柱脚钢压板": "钢座", "车棚入口钢管": "门架", "入口钢管脚板": "钢座",
            "车棚纵梁": "门架", "车棚横梁": "门架", "车棚腋撑": "门架",
            "车棚入口红箱": "门架", "入口箱门": "门架", "车棚入口收边": "门架",
        }.get(tag)
        if tag.startswith("检查盖") and tag not in ("检查盖底缝", "检查盖提手缝"):
            style = "检查盖"
    elif tag in ("西侧接路铺装", "沿街挑台", "高台侧座", "高台中道", "架空层基座"):
        style = "门外坡道" if tag == "西侧接路铺装" else "铺地"
    elif tag in ("西侧栓体黑色底座", "西门红色立管", "西侧消防栓", "架空层排水立管",
                 "消防栓横口", "橙门侧向包板",
                 "橙门穿孔金属折面", "橙门折板内衬"):
        style = "涂装"
    elif tag in ("架空层后窗连梁", "书苑地面灰石", "走廊门槛灰石"):
        style = "墙脚"
    elif tag in ("北侧接坡", "北侧红砖台阶", "红砖梯沿"):
        style = "红砖"
    elif tag in ("东侧花岗岩台阶", "东阶花岗岩侧沿", "梯面分幅灰石", "梯口压顶"):
        style = "梯面"
    elif tag in ("山墙落地", "西门内侧包角", "架空层白砖柱", "通廊内柱", "架空层转角柱",
                 "西北角架空柱", "架空层内侧墙", "架空层后墙", "穿堂白砖端柱", "西北小室",
                 "西北窗洞侧墙", "店面砖墙", "入口砖柱", "北侧服务墙", "工作室米色柱",
                 "通廊门洞返边", "梯口矮墙", "端柱石勒脚", "西门根部石勒脚", "柱底石勒脚",
                 "社区柱脚石", "架空柱灰石勒脚", "走廊侧墙石勒脚", "高台侧座收边"):
        style = "墙脚"
    elif tag in ("东端白砖护壁", "东端下沉门廊", "东端护壁踢脚"):
        style = "护壁"
    if style is None:
        return
    # Materials on the older school and the 13 / 芷园 add-ons must not change.
    obj.data.materials[0] = finish(style, swatch, sid)
