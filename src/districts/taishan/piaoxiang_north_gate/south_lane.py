# SPDX-License-Identifier: GPL-3.0-only
"""泰山北大门南延段。采用五山世界坐标，长度单位为米。

实拍参照 n2s 008/009/012/014/018/020、s2n 078/082/085/090/092。
平面与纵坡来自 layout.json。板房背面、棚架深度、五金及排水坡按邻近
已知尺度估计。坡垫、弹力柱和候收桶的位置取自实拍机位反投影。
"""
from bisect import bisect_right
from collections import Counter
from math import ceil, cos, hypot, pi, radians, sin, tau
from pathlib import Path
import json

import bpy
from mathutils import Vector

if __package__:
    from . import config as C, textures as T
else:
    import config as C
    import textures as T


__all__ = ["build_south_lane"]

ASSETS = ("NG_C07", "NG_C08", "NG_C09", "NG_C10", "NG_B05_SOUTH", "NG_D08",
          "NG_B06", "NG_E01", "NG_E02", "NG_E03", "NG_E04", "NG_E05",
          "NG_E06", "NG_E07", "NG_E08")
WALL_START, BLUE_CHANGE, WALL_END = C.BLUE_WALL_MIN_S, 66., 85.
WALL_FIRST = WALL_START + .002  # 实体退 2 mm，世界半平面仍以设计桩号 53.000 为准。
WHITE, CHROME = "tex_white_painted_steel", "tex_brushed_stainless"
PAVING, CURB = "tex_weathered_concrete_plaza", "tex_weathered_granite_curb"
BRICK, WALL = "tex_red_interlock_brick", "tex_raw_cement_wall"
PAD, YELLOW = "tex_rubber_ramp_pad", "tex_yellow_exit_barrier"
GREEN, FADED, ROYAL = "tex_dark_green_corrugated", "tex_se_faded_blue_steel", "tex_se_royal_blue_steel"
PLINTH, ROOF = "tex_weathered_concrete_plinth", "tex_dark_corrugated_roof"
RED, TAN = "tex_red_water_barrier_hnbw", "tex_tan_barrier_parkingsystem"
HDPE_RED, HDPE_WHITE = "tex_red_water_barrier", "tex_white_water_barrier"
IRON, PAINT, BLACK = "galvanized", "rail_red", "rubber"
UNIT_UV = ((0., 0.), (1., 0.), (1., 1.), (0., 1.))


def lerp(a, b, t):
    return a + (b - a) * t


def mix(a, b, t):
    return tuple(lerp(x, y, t) for x, y in zip(a, b))


def steps(a, b, count):
    return [lerp(a, b, i / count) for i in range(count + 1)]


def sample_plaza_z(p):
    return max([p["center_z"]] + [v["z"] for k, v in p["lateral"].items()
                                 if -3.5 <= float(k) <= 12.5]) + .05


class Road:
    """沿用主路的地表射线采样剖面。空场景和带底本场景共用同一铺面基准。"""

    def __init__(self, layout):
        rows = sorted(layout["profile_samples"], key=lambda p: p["s"])
        self.s = [p["s"] for p in rows]
        self.xyz = [tuple(p[k] for k in ("x", "y", "tx", "ty", "nx", "ny"))
                    + (sample_plaza_z(p),) for p in rows]

    def frame(self, s):
        i = max(0, min(len(self.s) - 2, bisect_right(self.s, s) - 1))
        t = (s - self.s[i]) / (self.s[i + 1] - self.s[i])
        if s <= self.s[-1]:
            x, y, tx, ty, nx, ny, z = mix(self.xyz[i], self.xyz[i + 1], t)
        else:
            # 剖面止于 68 m。沿末切向和末段纵坡延至 85 m。
            x, y, tx, ty, nx, ny, z = self.xyz[-1]
            ds = s - self.s[-1]
            x, y, z = x + ds * tx, y + ds * ty, lerp(self.xyz[i][-1], z, t)
        # sn_to_xy、point 与墙体共用单位法线，避免弯道偏距随插值缩水。
        length = hypot(nx, ny)
        return x, y, tx, ty, nx / length, ny / length, z

    def sn_to_xy(self, s, n):
        x, y, _, _, nx, ny, _ = self.frame(s)
        return x + n * nx, y + n * ny

    def plaza_z(self, s):
        return self.frame(s)[-1]

    def west_curb_z(self, s):
        return self.plaza_z(s) + .14

    def east_exit_z(self, s):
        return self.plaza_z(s) + .12

    def point(self, s, n, h):
        x, y, _, _, nx, ny, z = self.frame(s)
        return x + n * nx, y + n * ny, z + h

    def deck_h(self, s):
        # 6..36 m 黄线、立柱与水马均处在完整抬高面上。
        return (self.east_exit_z(s) - self.plaza_z(s)) * max(0., min(1., s - 5., 37. - s))

    def west(self, s, n, h):
        # 60..62 两根实测法线转了 67 度。车道边沿用 B01 的 56..65 圆角，
        # 外缘单独平移两条直线再做圆角，避免直接内偏 4.8 m 后发生回折。
        a, b = 56., 65.
        if not a < s < b:
            return self.point(s, n, h)
        u, v = self.frame(a)[2:4], self.frame(b)[2:4]

        def fillet(offset, station):
            p, r = self.sn_to_xy(a, offset), self.sn_to_xy(b, offset)
            d = ((r[0]-p[0])*v[1] - (r[1]-p[1])*v[0]) / (u[0]*v[1] - u[1]*v[0])
            q = (p[0] + d*u[0], p[1] + d*u[1])
            t = (station-a) / (b-a)
            a0, a1 = mix(p, q, t), mix(q, r, t)
            x, y = mix(a0, a1, t)
            if offset:
                return x, y
            dx, dy = a1[0]-a0[0], a1[1]-a0[1]
            k = 2./hypot(dx, dy)
            return x+k*dy, y-k*dx

        # B01 在圆角内逐米布点，贴同一组折边，不在弦与弧之间留缝。
        i = int(s)
        seam = mix(fillet(0, i), fillet(0, i+1), s-i)
        xy = mix(fillet(-4.8, s), seam, (n+4.8)/2.8)
        return (*xy, self.west_curb_z(s)-.14+h)


def linear(hex_color):
    def channel(byte):
        c = int(byte, 16) / 255
        return c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(channel(hex_color[i:i+2]) for i in (1, 3, 5)) + (1.,)


class Finishes:
    """同一装配共享材质。标牌用单幅 UV，铺面和金属板使用米制 UV。"""

    def __init__(self, layout, directory):
        self.directory = Path(directory)
        manifest = self.directory / "texture_manifest.json"
        data = json.loads(manifest.read_text("utf-8-sig")) if manifest.is_file() else {}
        self.entries = {}
        self.cache, self.loaded, self.loaded_channels = {}, set(), set()

        def visit(obj):
            if isinstance(obj, list):
                for item in obj:
                    visit(item)
            if isinstance(obj, dict):
                key = obj.get("tex_key") or obj.get("key") or obj.get("id")
                if isinstance(key, str) and key.startswith("tex_"):
                    self.entries[key] = obj
                for key, val in obj.items():
                    if key.startswith("tex_"):
                        self.entries[key] = val
                    else:
                        visit(val)
        visit(data)
        sw = layout["color_swatches_real_photo_hex"]
        self.signs = {int(e["id"][-2:]): e for e in layout["signs"]}
        self.palette = {
            # sRGB, roughness, metallic, physical repeat length
            PAVING: (sw["concrete_plaza_main"], .88, 0, 4.5),
            CURB: ("#928C81", .86, 0, 1.05), BRICK: (sw["red_brick_sidewalk"], .81, 0, 1.6),
            WALL: (sw["east_shed_cement_wall"], .89, 0, 2.45),
            PLINTH: ("#77766D", .95, 0, 1.9), ROOF: ("#414645", .63, .38, 1.95),
            GREEN: (sw["east_dark_green_hoarding"], .64, .26, 2.2),
            FADED: (sw["se_faded_blue_wall"], .68, .27, 1.95),
            ROYAL: (sw["se_royal_blue_wall"], .49, .31, 1.95),
            WHITE: ("#D0D1CE", .45, .24, .8), CHROME: ("#B5B8B9", .32, .83, .75),
            IRON: ("#888983", .53, .64, .8), PAINT: ("#972544", .46, .18, .5),
            "sign_zinc": ("#B4B7B4", .49, .57, .8),
            BLACK: ("#242426", .81, 0, .5), "steel": ("#393937", .65, .51, 1.),
            "reader": ("#2B2E30", .36, .34, .5), "glass": ("#101C22", .13, .41, .5),
            "tan": (sw["tan_bike_barrier_cabinet"], .38, .36, .7),
            "tex_yellow_exit_barrier": (sw["exit_yellow_barrier"], .43, .29, 1.),
            HDPE_WHITE: (sw["white_water_barrier"], .52, 0, .83),
            HDPE_RED: (sw["red_water_barrier"], .44, 0, .824),
            "divider_red": ("#89374B", .69, .06, .5),
            "divider_white": ("#C3C1B7", .71, .08, .8),
            "rose_shadow": ("#80253E", .53, 0, .9), "oxide": ("#764F38", .88, .12, .8),
            PAD: ("#292A27", .82, 0, .5),
            "tape": ("#F4F3EB", .23, .07, .2), "signal_red": ("#D12C2D", .24, .12, .2),
            "signal_green": ("#53C88C", .21, .09, .2), "amber": ("#E1B740", .62, 0, .3),
            "flex": ("#D63B32", .44, 0, .4), "bin": ("#25282A", .78, 0, .65),
            "bin_rim": ("#393937", .71, 0, .5), "soil": ("#52453B", 1., 0, .7),
            "bin_ink": ("#AAA99F", .84, 0, .5), "bin_faded": ("#63635E", .88, 0, .5),
            "brick_edge": ("#855F51", .82, 0, .24), "wash": ("#686054", .93, 0, .9),
            "enamel": ("#DBDAD0", .69, .05, 2.), "fascia": ("#2E527D", .48, .28, 1.),
            "film": ("#F0F0E6", .62, 0, 2.), "film_seam": ("#BDC1B6", .69, .17, 2.),
        }
        self.palette[TAN] = self.palette["tan"]
        for item in self.signs.values():
            bg = item.get("bg_hex") or item.get("upper_bg_hex") or "#D9D8D0"
            self.palette[item["tex_key"]] = (bg, .48, .04, 1.)

    def lookup(self, key, channel):
        record = self.entries.get(key, {})
        aliases = {"color": ("color", "base_color", "albedo", "diffuse", "png", "path", "file"),
                   "rough": ("rough", "roughness"), "bump": ("bump", "height"),
                   "normal": ("normal", "normal_map")}[channel]
        paths = []
        if isinstance(record, str) and channel == "color":
            paths.append(record)
        if isinstance(record, dict):
            for group in (record, record.get("maps"), record.get("files")):
                if isinstance(group, dict):
                    for k in aliases:
                        val = group.get(k)
                        if isinstance(val, dict):
                            val = val.get("path") or val.get("file")
                        if isinstance(val, str):
                            paths.append(val)
        if channel == "color":
            paths.append(key + ".png")
        paths.append(f"{key}_{channel}.png")
        for candidate in paths:
            path = self.directory / candidate
            if path.is_file():
                return path
        return None

    def __getitem__(self, key):
        if key in self.cache:
            return self.cache[key]
        color, roughness, metal, _ = self.palette[key]
        mat = bpy.data.materials.new("NG2C · " + key)
        mat.diffuse_color = linear(color)
        if not mat.node_tree:
            mat.use_nodes = True
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        shader = nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = mat.diffuse_color
        shader.inputs["Roughness"].default_value = roughness
        shader.inputs["Metallic"].default_value = metal
        if key == "film":
            shader.inputs["Transmission Weight"].default_value = .14
            shader.inputs["Subsurface Weight"].default_value = .065
        if key in ("signal_green", "signal_red"):
            shader.inputs["Emission Color"].default_value = linear(color)
            shader.inputs["Emission Strength"].default_value = .65
        if key in ("bin", "bin_rim"):
            # 世界坐标采样，让各桶的灰尘斑纹随落位变化。
            point = nodes.new("ShaderNodeNewGeometry")
            noise = nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 8.
            noise.inputs["Detail"].default_value = 5.
            dust = nodes.new("ShaderNodeValToRGB")
            dark, light = dust.color_ramp.elements
            dark.position, dark.color = .36, linear(color)
            light.position, light.color = .75, linear("#555047")
            point.location, noise.location, dust.location = (-900, 0), (-670, 0), (-390, 0)
            links.new(point.outputs["Position"], noise.inputs["Vector"])
            links.new(noise.outputs["Fac"], dust.inputs["Fac"])
            links.new(dust.outputs["Color"], shader.inputs["Base Color"])
        if key in (HDPE_RED, HDPE_WHITE, RED):
            shader.inputs["IOR"].default_value = 1.52
            shader.inputs["Coat Weight"].default_value = .055
            shader.inputs["Coat Roughness"].default_value = .42
        if key.startswith("tex_"):
            mat["tex_key"] = key
            normal_path = self.lookup(key, "normal")
            channels = ("color", "rough", "normal" if normal_path else "bump")
            for i, channel in enumerate(channels):
                path = self.lookup(key, channel)
                if path is None:
                    continue
                node = nodes.new("ShaderNodeTexImage")
                node.image = bpy.data.images.load(str(path.resolve()), check_existing=True)
                node.location = (-680, 380 - i*320)
                if channel != "color":
                    node.image.colorspace_settings.name = "Non-Color"
                if channel == "normal":
                    normal = nodes.new("ShaderNodeNormalMap")
                    normal.inputs["Strength"].default_value = .42 if key in (HDPE_RED, HDPE_WHITE, RED) else .78
                    normal.location = (-340, -360)
                    links.new(node.outputs["Color"], normal.inputs["Color"])
                    links.new(normal.outputs["Normal"], shader.inputs["Normal"])
                elif channel == "bump":
                    bump = nodes.new("ShaderNodeBump")
                    bump.inputs["Strength"].default_value = .34
                    bump.inputs["Distance"].default_value = .016
                    bump.location = (-330, -300)
                    links.new(node.outputs["Color"], bump.inputs["Height"])
                    links.new(bump.outputs["Normal"], shader.inputs["Normal"])
                else:
                    socket = "Base Color" if channel == "color" else "Roughness"
                    links.new(node.outputs["Color"], shader.inputs[socket])
                    if channel == "color":
                        self.loaded.add(key)
                self.loaded_channels.add((key, channel))
        self.cache[key] = mat
        return mat


def rounded(cx, cy, width, depth, r=0., segments=3):
    a, b = width / 2, depth / 2
    if r == 0:
        return [(cx+i*a, cy+j*b) for i, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
    assert 0 < r < min(a, b)
    points = []
    for k, (i, j) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for t in steps(k*pi/2, (k+1)*pi/2, segments):
            points.append((cx+i*(a-r)+r*cos(t), cy+j*(b-r)+r*sin(t)))
    return points


class Part:
    """在本地右手系内收集一件部件。默认轴为 (s,n,离场坪高)，最后一次性装网格。"""

    def __init__(self, site, asset, label, mapping=None, station=None):
        self.site, self.asset, self.label = site, asset, label
        self.mapping, self.station = mapping or site.road.point, station
        self.points, self.index, self.faces, self.uv = [], {}, [], []
        self.materials, self.slots, self.smooth = {}, [], []
        self.uv_projectors = {}
        site.parts.append(self)

    def vertex(self, co):
        co = tuple(co)
        if co not in self.index:
            self.index[co] = len(self.points)
            self.points.append(co)
        return self.index[co]

    def face(self, verts, mat, uv=None, smooth=False):
        ids = tuple(self.vertex(p) for p in verts)
        if len(set(ids)) < len(ids):
            raise ValueError((self.asset, self.label, verts))
        if uv is None:
            a, b, c = (Vector(p) for p in verts[:3])
            normal = (b-a).cross(c-a)
            axis = max(range(3), key=lambda j: abs(normal[j]))
            if mat in self.uv_projectors:
                uv = [self.uv_projectors[mat](axis, *p) for p in verts]
            else:
                u, v = (axis+1)%3, (axis+2)%3
                scale = self.site.finishes.palette[mat][-1]
                uv = [(p[u]/scale, p[v]/scale) for p in verts]
        self.faces.append(ids)
        self.uv.extend(uv)
        self.slots.append(self.materials.setdefault(mat, len(self.materials)))
        self.smooth.append(smooth)

    def skin(self, rings, mat, caps=True, smooth=False):
        """各环沿挤出方向看为顺时针，末端盖的法线指向前进方向。"""
        for j, (a, b) in enumerate(zip(rings, rings[1:])):
            for k in range(len(a)):
                i = (k+1) % len(a)
                key = mat(j, k) if callable(mat) else mat
                self.face((a[k], a[i], b[i], b[k]), key, smooth=smooth)
        cap0, cap1 = caps if isinstance(caps, tuple) else (caps, caps)
        if cap0:
            self.face(rings[0][::-1], mat(0, 0) if callable(mat) else mat)
        if cap1:
            self.face(rings[-1], mat(len(rings)-2, 0) if callable(mat) else mat)

    def box(self, center, size, key, radius=0., bevel=0.):
        x, y, z = center
        w, d, h = size
        bottom, top = z-h*.5, z+h*.5
        levels = [(bottom, 0), (top, 0)]
        if bevel:
            assert 2*bevel < min(w, d, h)
            levels = [(bottom, bevel), (bottom+bevel, 0), (top-bevel, 0), (top, bevel)]
        rings = [[(u, v, height) for u, v in rounded(x, y, w-2*delta, d-2*delta,
                                                     max(radius-delta, .0006) if radius else 0)]
                 for height, delta in levels]
        self.skin(rings, key)

    def pipe(self, path, radius, mat, sides=12, caps=True):
        path = [Vector(p) for p in path]
        tangents = [(b-a).normalized() for a, b in zip(path, path[1:])]
        axis = tangents[0].orthogonal().normalized()
        rings = []
        for j, p in enumerate(path):
            t = (tangents[max(0, j-1)] + tangents[min(j, len(path)-2)]).normalized()
            axis = (axis - axis.dot(t)*t).normalized()
            side = t.cross(axis)
            r = radius[j] if isinstance(radius, (tuple, list)) else radius
            ring = [tuple(p + r*(axis*cos(i*tau/sides) + side*sin(i*tau/sides))) for i in range(sides)]
            rings.append(ring)
        self.skin(rings, mat, caps, smooth=True)

    def cylinder(self, a, b, r, mat, sides=12):
        self.pipe([a, b], r, mat, sides)

    def post(self, x, y, z0, z1, r, mat, sides=12):
        self.cylinder((x, y, z0), (x, y, z1), r, mat, sides)

    def print_face(self, center, w, h, key, direction="S", uv_box=(0., 0., 1., 1.)):
        # 观察者右方向 × 上方向 = 面外法线，杜绝南向出口牌和北向读卡贴镜像。
        x, y, z = center
        dx, dy = {"S": (0, 1), "N": (0, -1), "W": (1, 0), "E": (-1, 0)}[direction]
        verts = [(x+dx*(u-.5)*w, y+dy*(u-.5)*w, z+(v-.5)*h) for u, v in UNIT_UV]
        left, bottom, right, top = uv_box
        self.face(verts, key, [(lerp(left, right, u), lerp(bottom, top, v)) for u, v in UNIT_UV])

    def sign(self, number, center, direction="S", backing=True):
        spec = self.site.finishes.signs[number]
        w, h = spec["size_wh_m"]
        x, y, z = center
        sign = 1 if direction == "S" else -1
        if backing:
            self.box((x-sign*.013, y, z), (.023, w+.013, h+.013), IRON, bevel=.004)
        self.print_face(center, w, h, spec["tex_key"], direction)

    def finish(self):
        name = self.asset + " · " + self.label
        vertices = [self.mapping(*co) for co in self.points]
        origin = tuple(round(x) for x in vertices[0])
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(x-origin[0], y-origin[1], z-origin[2]) for x, y, z in vertices],
                         [], self.faces)
        for key in self.materials:
            mesh.materials.append(self.site.finishes[key])
        mesh.polygons.foreach_set("material_index", self.slots)
        mesh.polygons.foreach_set("use_smooth", self.smooth)
        layer = mesh.uv_layers.new(name="UVMap")
        layer.uv.foreach_set("vector", [v for pair in self.uv for v in pair])
        if self.station:
            values = [self.station(*p) for p in self.points]
            att = mesh.attributes.new("road_s", "FLOAT", "POINT")
            att.data.foreach_set("value", values)
        mesh.update()
        ob = bpy.data.objects.new(name, mesh)
        ob.location = origin
        ob["asset_id"] = self.asset
        ob["module"] = "build_south_lane"
        if self.station:
            ob["s_min"], ob["s_max"] = min(values), max(values)
        self.site.col.objects.link(ob)
        return ob


class Site:
    def __init__(self, col, layout, tex_dir):
        self.col, self.road = col, Road(layout)
        self.objects = {o["id"]: o for o in layout["objects"]}
        self.finishes = Finishes(layout, tex_dir)
        self.parts = []

    def part(self, asset, label, mapping=None, station=None):
        return Part(self, asset, label, mapping, station)


def flange(m, s, n, h, r, mat=IRON):
    m.post(s, n, h, h+.016, r, mat, 16)
    for x, y in ((.68, 0), (-.68, 0), (0, .68), (0, -.68)):
        m.post(s+x*r, n+y*r, h+.016, h+.023, .0065, IRON, 6)


def lane_rails(site):
    # 固定整段的平面方位，避免道路采样法线的微小转角传到横管和立柱。
    # 纵坡仍逐点跟随铺面。中心线东偏 11 cm，给西侧 D07 杆头留出净距。
    start_s, end_s = 16., 27.6
    mid_s = (start_s + end_s) / 2
    mid_x, mid_y, _, _, nx, ny, _ = site.road.frame(mid_s)

    def divider_point(s, n, h):
        ds = s - mid_s
        return mid_x + ds*ny + n*nx, mid_y - ds*nx + n*ny, site.road.plaza_z(s) + h

    m = site.part("NG_C07", "入口分流 · 48 管与分色竖杆", divider_point)
    stations = steps(start_s, end_s, 58)
    n = .11
    for z in (.196, .896):
        m.pipe([(s, n, z) for s in stations], .024, "divider_white", 16)
    for i, s in enumerate(stations):
        foot = i in (0, 9, 18, 27, 36, 44, 50, 58)
        if foot:
            flange(m, s, n, 0, .064)
            m.post(s, n, .022, .047, .026, "oxide")
        lower, upper = .245 + .007*sin(5*i), .727 + .009*cos(i*3)
        m.pipe([(s, n, .016 if foot else .197), (s, n, lower), (s, n, upper),
                (s, n, .895)],
               .021 if foot else .016, lambda j, k: "divider_red" if j == 1 else "divider_white")
    # 短铁马的两脚内收，给东边连续栏杆和西边的车行栅栏臂让位。
    m = site.part("NG_C10", "短铁马 · SGN_17 禁机动车")
    x, rail_n = 18.12, 8.46
    for sign in (-1, 1):
        end = rail_n + sign*.701
        m.pipe([(x, end, z) for z in (.04, .38, .75, .965)] +
               [(x, end-sign*.061*(1-cos(t)), .965+.061*sin(t))
                for t in steps(0, pi/2, 6)[1:]], .024,
               lambda j, k: PAINT if j == 1 else WHITE)
        m.cylinder((x-.205, end, .035), (x+.205, end, .035), .028, IRON)
        for side in (-1, 1):
            m.box((x+.18*side, end, .015), (.056, .08, .03), BLACK, .012)
    for z, extent in ((1.026, .64), (.175, .699)):
        m.cylinder((x, rail_n-extent, z), (x, rail_n+extent, z), .024, WHITE)
    for y1 in steps(rail_n-.5, rail_n+.5, 5):
        m.pipe([(x, y1, z) for z in (.18, .39, .74, 1.02)], .014,
               lambda j, k: PAINT if j == 1 else WHITE, 10)
    # 牌向东上移；背面横箍压在东立管上，右边沿与新增拱栏留缝。
    for z in (.665, 1.002):
        m.box((x+.022, 9.01, z), (.012, .51, .028), IRON)
    m.sign(17, (x+.048, 9.01, .837))

    n = 9.395
    # t085 前景：两跨白拱管接通 16.60..21.15，弹力柱并排在通道侧。
    spans = [(7., 10.), (10., 13.), (13., 16.), (16., 16.6),
             (16.6, 18.85), (18.85, 21.15),
             (21.15, 23.45), (23.45, 25.75), (25.75, 28.)]
    for section, (a, b) in enumerate(spans):
        m = site.part("NG_E01", f"弯管栏 {section+1:02d}")
        start = section == 0 or a != spans[section-1][1]
        end = section == len(spans)-1 or b != spans[section+1][0]
        for profile in (rounded(n, .288, .042, .046, .003, 1),
                        rounded(n+.009, .99, .013, .045)):
            m.skin([[(s, y, z) for y, z in profile] for s in (a, b)],
                   WHITE, caps=(start, end))
        count = round((b-a)/.3)
        for i in range(count):
            q = lerp(a, b, (i+.5)/count)
            path = [(q-.07, n, .3)]
            path += [(q-.07*cos(t), n, 1.187+.07*sin(t)) for t in steps(0, pi, 12)]
            path += [(q+.07, n, .3)]
            m.pipe(path, .013, WHITE, 10)
        for s in ([a, b] if end else [a]):
            flange(m, s, n, .12, .052)
            m.post(s, n, .136, 1.065, .029, WHITE, 16)
            m.post(s, n, 1.063, 1.08, .032, IRON, 16)
    # 近端底盘完整留在 t085 画内；整根连同法兰上抬 2 mm，避开 B06 三角面。
    for i, x in enumerate(steps(17.44, 18.72, 4), 1):
        n = 9.72 - .015*(i-1)
        base = site.road.deck_h(x) + .002
        m = site.part("NG_E02", f"反光弹力柱 {i:02d}")
        flange(m, x, n, base, .10, "flex")
        m.pipe([(x, n, base+z) for z in (.016, .043, .064, .257, .332, .441, .516, .625,
                                        .70, .768, .78)],
               [.094, .061, .04]+[.04]*7+[.033],
               lambda j, k: "tape" if j in (3, 5, 7) else "flex", 20)
        m.post(x, n, base+.78, base+.782, .012, BLACK)


def blow_mold(m, length, red):
    """局部 +x 沿水马，-y 朝观察者。上肩、下裙与贯通孔分别放样。"""
    mat = HDPE_RED if red else HDPE_WHITE
    half = length/2
    cap_z = .824 if red else .830

    def shell_uv(axis, x, y, h):
        # 裙边的黑泥在 v=0。身、肩、孔口及肋条按同一高度展开；顶面只取肩色。
        if axis == 2:
            return .5+x/length, min(.948, max(.052, h/cap_z))+.20*y
        return (.5 + (y/.45 if axis == 0 else x/length), min(.995, h/cap_z))

    m.uv_projectors[mat] = shell_uv
    bottom, top, d = (.310, .625, .115) if red else (.182, .446, .149)
    foot = [(0., .201), (.014, .225), (.083, .225), (.113, .207), (bottom-.025, d+.006),
            (bottom, d)]
    shoulder = ([(top, d), (.652, .122), (.666, .118), (.785, .118), (.806, .109),
                 (.824, .084)] if red else
                [(top, d), (.501, .158), (.531, .146), (.748, .146), (.762, .152),
                 (.778, .141), (.805, .119), (.83, .095)])

    def section(levels):
        rings = [[(-half, -r, h), (half, -r, h), (half, r, h), (-half, r, h)] for h, r in levels]
        m.skin(rings, mat, caps=False)
        return rings

    base, crown = section(foot), section(shoulder)
    m.face(base[0][::-1], mat)
    m.face(crown[-1], mat)
    for i in (1, 3):
        j = (i+1)%4
        m.face((base[-1][i], base[-1][j], crown[0][j], crown[0][i]), mat)
    # 矩形外沿到喇叭口，再到孔喉和背面。孔内没有遮挡面。
    count = 3 if red else 1
    for i in range(count):
        x = (i+.5)*length/count-half
        z = (top+bottom)/2
        a, b = half/count, (top-bottom)/2
        rx, rz = (.157, .115) if red else (.201, .075)
        loops = []
        for y, extra in ((-d, None), (-d, .028), (-d+.011, .009), (-d+.034, 0.),
                         (d-.034, 0.), (d-.011, .009), (d, .028), (d, None)):
            ring = []
            for angle in range(24):
                t = angle*tau/24
                u, v = cos(t), sin(t)
                if extra is None:
                    r = max(abs(u), abs(v))
                    ring.append((x+a*u/r, y, z+b*v/r))
                else:
                    ring.append((x+(rx+extra)*u, y, z+(rz+extra)*v))
            loops.append(ring)
        m.skin(loops, lambda j, k: "rose_shadow" if red and j == 3 else mat, caps=False)
    if red:
        # 斜裙的四组向北凸纹，沿斜面放样，不在通孔前垫整张不透明贴图。
        for side in (-1, 1):
            for x in steps(-.34*length, .34*length, 3):
                for z in (.141, .264):
                    a = .207 + (z-.113)*(.121-.207)/(.285-.113)
                    m.cylinder((x+.053, side*(a+.004), z),
                               (x-.042, side*.167, .2025), .014, mat, 8)
            m.box((0, side*.125, .653), (length-.14, .014, .025), mat, .005)
        for x in (-half+.042, half-.042):
            m.box((x, 0, .526), (.084, .264, .573), mat, .024, .008)
        # SGN_12 原图上方箭头与中间竖排字分区取样，字印在端肋，不能封住过风孔。
        m.print_face((0, -.119, .731), .344, .107, RED, "W", (.28, .846, .72, .984))
        m.print_face((half-.042, -.133, .522), .078, .351, RED, "W",
                     (.430, .158, .570, .789))
    else:
        for sign in (-1, 1):
            direction = "W" if sign < 0 else "E"
            m.print_face((0, sign*.147, .649), .64, .163, m.site.finishes.signs[11]["tex_key"], direction)
            for x in (-half+.052, half-.052):
                m.box((x, sign*.149, .641), (.095, .015, .19), mat, .006, .004)
            # MAX 水位刻线及压印
            x0 = -half+.018
            for i, path in enumerate((((0, 0), (0, 1), (.5, .4), (1, 1), (1, 0)),
                                      ((0, 0), (.5, 1), (1, 0)),
                                      ((0, 0), (1, 1)), ((0, 1), (1, 0)))):
                for a, b in zip(path, path[1:]):
                    points = [(x0+min(i, 2)*.025+u*.018, sign*.157, .614+v*.032) for u, v in (a, b)]
                    m.cylinder(*points, .0023, mat, 6)
        # 两端浅圆提手，根部沉入肩面，连续圆弧收至 22 mm 高的顶缘。
        for x in (-half+.155, half-.155):
            rings = []
            for t in steps(0., pi/2, 5):
                inset = .024*(1.-cos(t))
                rings.append([(u, v, .828+.024*sin(t)) for u, v in
                              rounded(x, 0., .206-2*inset, .109-2*inset, .051-inset, 5)])
            m.skin(rings, mat, smooth=True)
    # 旋盖、颈圈及端部销扣耳。相邻两节的扣耳错层咬合。
    m.post(0, 0, cap_z, cap_z+.007, .052, mat, 20)
    m.post(0, 0, cap_z+.007, cap_z+(.019 if red else .017), .044, HDPE_WHITE, 24)
    for i, h in enumerate((.17, .36, .55, .73)):
        x = (half+.015)*(1 if i%2 else -1)
        m.box((x, 0, h), (.062, .097, .068), mat, .021, .006)
        m.post(x, 0, h+.034, h+.037, .018, "rose_shadow" if red else IRON)


def barriers(site):
    # 三节等距向东让 6 cm，保留原朝向，让“华农 保卫”露在上横管上方并避开 C09 岛裙。
    for i, (s, n, angle) in enumerate(((23.66, .823, -20.), (24.61, .802, -10.),
                                       (25.53, .793, -6.)), 1):
        c, t = cos(radians(angle)), sin(radians(angle))
        m = site.part("NG_C08", f"白水马 {i:02d} · SGN_11",
                      lambda u, v, h, s=s, n=n, c=c, t=t:
                      site.road.point(s+c*u-t*v, n+t*u+c*v, h))
        blow_mold(m, .846, False)

    def east_edge(s):
        # 保留 E04 机柜两侧原位，在前景缓收 14 cm；销扣和裙边按同一曲线衔接。
        t = min(1., max(0., (s-16.)/5.))
        return 11.45-.14*t*t*(3.-2.*t)

    serial = 0
    for lo, hi, count in ((9.02, 13.98, 3), (15.62, 35.98, 11)):
        length = (hi-lo)/count
        for i in range(count):
            serial += 1
            s = lo + (i+.5)*length
            a, b = east_edge(s-length/2), east_edge(s+length/2)
            n, slope = (a+b)/2, (b-a)/length
            m = site.part("NG_E03", f"连扣水马 {serial:02d} · SGN_12",
                          lambda u, v, h, s=s, n=n, slope=slope:
                          site.road.point(s+u, n+slope*u+v, .12+h))
            blow_mold(m, length-.058, True)


def arm(m, pivot, length, angle, radius=.038):
    s, n, z = pivot
    a = radians(angle)
    m.cylinder((s-.07, n, z), (s+.07, n, z), .084, "steel", 20)
    m.box(pivot, (.13, .144, .141), IRON, .012, .006)
    path = [(s, n-l*cos(a), z+l*sin(a)) for l in steps(.042, length, 7)]
    m.pipe(path, radius, lambda j, k: PAINT if j%2 == 0 else "tape", 20)
    for sign in (-1, 1):
        m.cylinder((s+sign*.068, n, z), (s+sign*.077, n, z), .033, CHROME)


def east_island(site):
    m = site.part("NG_C09", "黑黄岛 · 读卡与小闸")
    # 保持岛上机具相对位置，岛整体东让 12 cm，避开纵排 C08 的宽裙脚。
    s, n = 23.4, 1.57
    # 小岛实体侧面环周连续斜分色。每一条上沿较下沿顺周错开 65 mm。
    ring = rounded(s, n, 1.25, .55, .105, 5)
    ring += [ring[0]]
    distances = [0.]
    for (x, y), (u, v) in zip(ring, ring[1:]):
        distances.append(distances[-1]+hypot(x-u, y-v))

    def at(d, z):
        d %= distances[-1]
        i = bisect_right(distances, d)-1
        return (*mix(ring[i], ring[i+1], (d-distances[i])/(distances[i+1]-distances[i])), z)

    # 分带裁切到每个圆角折面，避免条带在转角处跨弦。
    for x, y in zip(distances, distances[1:]):
        w = distances[-1]/28
        for i in range(int(x/w)-1, int(y/w)+1):
            coords = [(i*w, 0.), ((i+1)*w, 0.), ((i+1)*w+.065, .14), (i*w+.065, .14)]
            for limit, sign in ((x, 1), (y, -1)):
                output = []
                for a, b in zip(coords, coords[1:]+coords[:1]):
                    if sign*(a[0]-limit) >= 0:
                        output.append(a)
                    if (a[0]-limit)*(b[0]-limit) < 0:
                        output.append(mix(a, b, (limit-a[0])/(b[0]-a[0])))
                coords = output
            if len(coords) >= 3:
                m.face([at(q, z) for q, z in coords], "amber" if i%2 else BLACK)
    m.face([(x, y, 0.) for x, y in ring[-1:0:-1]], CURB)
    m.skin([[(x, y, .14) for x, y in ring[:-1]],
            [(s+(x-s)*.983, n+(y-n)*.963, .15) for x, y in ring[:-1]]], CURB, caps=False)
    m.face([(s+(x-s)*.983, n+(y-n)*.963, .15) for x, y in ring[:-1]], PAVING)
    q = 23.16
    m.box((q, n, .172), (.298, .306, .044), "reader", .017, .004)
    m.box((q, n, .99), (.178, .23, 1.62), "reader", .012, .005)
    m.box((q-.091, n, 1.036), (.01, .154, 1.346), BLACK, .004)
    for h in (.532, .797, 1.071):
        m.box((q-.098, n, h), (.009, .035, .17), IRON, .004, .003)
    for h, height in ((1.398, .125), (1.59, .195)):
        m.box((q-.1, n, h), (.021, .143, height), "steel", .005, .004)
        m.box((q-.115, n, h), (.014, .116, height-.018), "glass", .004, .003)
    m.sign(10, (q-.116, n, 1.25), "N")
    m.box((q-.112, n, 1.693), (.058, .17, .012), "reader")
    s, n = 23.70, n-.026
    m.box((s, n, .66), (.35, .28, 1.02), "tan", .016, .008)
    m.box((s, n, 1.166), (.36, .293, .048), "reader", .013, .004)
    m.box((s, n, .169), (.372, .302, .038), IRON, .01)
    m.print_face((s-.176, n, .659), .261, .955, TAN, "N")
    m.box((s-.179, n, .976), (.009, .147, .045), BLACK)
    for i in range(8):
        m.box((s-.185, n+(i-3.5)*.015, .976), (.005, .007, .017), "signal_red")
    for a in range(4):
        for b in range(7):
            m.box((s+(a-1.5)*.029+(b%2)*.013, n-.141, .266+b*.027), (.014, .005, .012), BLACK)
    arm(m, (s-.072, n-.189, 1.044), 1.47, 1.5)


def ribbon(m, stations, cross, mat, close=False, uv_scale=1., caps=(True, True)):
    """以 (n,h) 逆时针断面沿 +s 扫掠。铺面 U 随实际弧长累计，转角不拉长砖缝。"""
    rows = [[(s, n, h) for n, h in cross(s)] for s in stations]
    u = 0.
    for a, b in zip(rows, rows[1:]):
        dist = sum(hypot(*(x-y for x, y in zip(m.mapping(*p)[:2], m.mapping(*q)[:2])))
                   for p, q in zip(a, b)) / len(a)
        v = 0.
        for i in range(len(a) if close else len(a)-1):
            j = (i+1) % len(a)
            w = hypot(a[i][1]-a[j][1], a[i][2]-a[j][2])
            key = mat(i) if callable(mat) else mat
            scale = m.site.finishes.palette[key][-1]*uv_scale
            m.face((a[i], a[j], b[j], b[i]), key,
                   [(x/scale, z/scale) for x, z in ((u, v), (u, v+w), (u+dist, v+w), (u+dist, v))])
            v += w
        u += dist
    if close:
        key = mat(0) if callable(mat) else mat
        if caps[0]:
            m.face(rows[0][::-1], key)
        if caps[1]:
            m.face(rows[-1], key)


def east_deck(site):
    road = site.road
    m = site.part("NG_B06", "水泥出口道 · 端坡及挡土裙壁")
    stations = sorted(set(steps(5., 37., 32)) | {5.25, 5.5, 5.75, 36.25, 36.5, 36.75})

    def section(s):
        z = road.deck_h(s)
        # 车道净宽 2 m。西侧仅留 n=9.35 护栏/弹力柱的承座及 45 mm 圆角。
        return [(9.24, -.18), (11.45, -1.5), (11.45, z), (9.45, z)] + [
            (9.285-.045*sin(t), z-.045*(1.-cos(t))) for t in steps(0, pi/2, 6)]

    ribbon(m, stations, section, lambda i: PAVING if i < 3 else CURB, close=True)
    # 水马跨在东边缘，另做半侧窄座承脚，机箱处与同高的安装台相连。
    m = site.part("NG_B06", "水马东半承座")
    ribbon(m, steps(9., 36., 27), lambda s: [(11.45, -.92), (11.716, -.92),
                                            (11.716, .103), (11.70, .12), (11.45, .12)],
           CURB, close=True)


def crosswalk(site):
    road = site.road
    start, trough, end = 30., 30.9, 34.
    lip, west, east = .055, -3.50, -2.16
    # 按世界高程算坡，避免把道路自身约 4.7% 的纵坡再叠到南半段。
    # 前段平顺下探，过最低点用 40 cm 渐入纵坡，最后 60 cm 接回砖面纵坡。
    bottom = road.west_curb_z(start)-.045*(trough-start)
    run = end-trough
    rise = road.west_curb_z(end)-bottom
    last_grade = road.west_curb_z(end+1.)-road.west_curb_z(end)
    entry, exit_len = .4, .6
    grade = (rise-last_grade*exit_len/2)/(run-(entry+exit_len)/2)

    def ramp_h(s, n):
        d = s-trough
        if d < 0:
            return bottom+.045*d*d/(trough-start)-road.plaza_z(s)
        dz = grade*(d-entry/2) if d >= entry else grade*d*d/(2*entry)
        dz += (last_grade-grade)*max(0., d-run+exit_len)**2/(2*exit_len)
        # 仅西端沿砖边留出 55 mm 立缘；向东放缓至 0，车道侧仍与步道齐平。
        depth = lip*min(1., max(0., (east-n)/(east-west)))
        return bottom+dz*(1.-depth/rise)-road.plaza_z(s)

    m = site.part("NG_B05_SOUTH", "混凝土过街坡口")
    grid = steps(start, end, 40)
    cross = [-4.8, -4.2, west, -3.35, -2.55, east, -1.98]
    for s0, s1 in zip(grid, grid[1:]):
        for n0, n1 in zip(cross, cross[1:]):
            m.face([(s, n, ramp_h(s, n)) for s, n in
                    ((s0, n0), (s1, n0), (s1, n1), (s0, n1))], PAVING)
        for n, reverse in ((cross[0], True), (cross[-1], False)):
            side = ((s0, n, -.80), (s1, n, -.80),
                    (s1, n, ramp_h(s1, n)), (s0, n, ramp_h(s0, n)))
            m.face(side[::-1] if reverse else side, CURB)
    curb = site.part("NG_B05_SOUTH", "过街坡口 · 红砖横向立缘")
    for n0, n1 in zip(cross, cross[1:]):
        if n0 >= east:
            break
        edge = [(end, n0, ramp_h(end, n0)), (end, n0, .14), (end, n1, .14)]
        if n1 < east:
            edge.append((end, n1, ramp_h(end, n1)))
        curb.face(edge, CURB)

    # t014 的横缘在 s=34；两块东西并列，贴图的两枚黄方格各占一个闭合楔体。
    # 4 mm 埋底，路侧 8 mm、立缘侧 55 mm。各截面与混凝土 10 cm 采样线重合。
    toe, heel, width = 33.60, end-.002, .402
    for i in range(2):
        right = -3.535-i*(width+.006)
        left = right-width
        pad = site.part("NG_B05_SOUTH", f"橡胶坡垫 {i+1} · {PAD}")
        rings = []
        for s in (toe, toe+.006, 33.7, 33.8, 33.9, heel-.006, heel):
            t = (s-toe)/(heel-toe)
            inset = .006 if s in (toe, heel) else 0.
            a, b = left+inset, right-inset
            ground = ramp_h(s, west)
            h = lerp(.008, lip, t)
            rings.append([(s, n, ground+z) for n, z in (
                (a, -.004), (b, -.004), (b, h-.003), (b-.004, h),
                (a+.004, h), (a, h-.003))])
        for a, b in zip(rings, rings[1:]):
            for j in range(len(a)):
                k = (j+1)%len(a)
                face = (a[j], a[k], b[k], b[j])
                if j == 3:
                    pad.face(face, PAD, [((i+(right-n)/width)/2, (s-toe)/(heel-toe))
                                         for s, n, h in face])
                else:
                    pad.face(face, BLACK)
        pad.face(rings[0][::-1], BLACK)
        pad.face(rings[-1], BLACK)


def sidewalk(site):
    crosswalk(site)
    road = site.road
    pavers = site.part("NG_B05_SOUTH", "旧红砖 · 方池留洞", road.west)
    # 与行道树 W06..W10 对齐。W10 直段外推的世界点转回圆角局部坐标。
    centers = ((34.5, -2.90), (41., -2.90), (47.5, -2.92), (54., -3.03), (63.56, -2.70))
    cut = {30., 34., 34.07, 68.} | {float(i) for i in range(31, 68)}
    pits = []
    for i, (s, tree_n) in enumerate(centers):
        scale = hypot(*(x-y for x, y in zip(road.west(s+.5, tree_n, 0)[:2],
                                             road.west(s-.5, tree_n, 0)[:2])))
        a, b = s-.42/scale, s+.42/scale
        cut.update((a, b))
        pits.append((a, b, tree_n))
        pit = site.part("NG_B05_SOUTH", f"树池 {i+1:02d} · {s:g}m", road.west)
        pit.box((s, tree_n, .057), (b-a, .84, .088), "soil")
        for side in (-1, 1):
            for k in range(5):
                q = (k-2)*.168
                pit.box((s+q/scale, tree_n+side*.471, .123),
                        (.163/scale, .102, .047), "brick_edge", .004, .002)
                pit.box((s+side*.471/scale, tree_n+q, .123),
                        (.102/scale, .163, .047), "brick_edge", .004, .002)
    stations = sorted(cut | set(steps(56., 65., 45)))
    # 留出坡口与树池的铺地网格，所有面在洞边真实收口。
    us = [0.]
    for a, b in zip(stations, stations[1:]):
        us.append(us[-1]+hypot(*(x-y for x, y in zip(road.west(b, -3.4, 0)[:2],
                                                   road.west(a, -3.4, 0)[:2]))))
    for i, (a, b) in enumerate(zip(stations, stations[1:])):
        if 30. <= a and b <= 34.:
            continue
        tree_n = next((n for lo, hi, n in pits if lo <= (a+b)/2 <= hi), None)
        inset = tree_n is not None
        if not inset:
            tree_n = -3.
        for j, (l, r) in enumerate(((-4.8, tree_n-.42), (tree_n-.42, tree_n+.42),
                                    (tree_n+.42, -2.16))):
            if j == 1 and inset:
                continue
            pavers.face([(a, l, .14), (b, l, .14), (b, r, .14), (a, r, .14)],
                        CURB if a == 34. else BRICK,
                        [(u/1.6, v/1.6) for u, v in ((us[i], l), (us[i+1], l),
                                                       (us[i+1], r), (us[i], r))])
    profile = [(-2.16, -.35), (-2.02, -.35), (-2., 0.)] + [
        (-2.036+.036*cos(t), .104+.036*sin(t)) for t in steps(0, pi/2, 5)] + [(-2.16, .14)]
    runs = ([q for q in stations if q <= 30.], [q for q in stations if q >= 34.])
    for i, row in enumerate(runs):
        if len(row) < 2:
            continue
        rail = site.part("NG_B05_SOUTH", f"坡口外缘收边 {i+1}", road.west)
        ribbon(rail, row, lambda s: [(-4.8, -.80), (-4.8, .14)], CURB)
        ribbon(rail, row, lambda s: profile, CURB, close=True)
        for s in row:
            if 32. <= s <= 67.:
                rail.box((s, -2.097, .141), (.006, .118, .002), "wash")


def litter_bin(site):
    m = site.part("NG_D08", "不锈钢弧顶双桶", lambda x, y, z: site.road.west(50.3+x, -2.25+y, z+.14))
    m.box((0, 0, .036), (.852, .374, .072), BLACK, .023, .01)
    m.box((0, 0, .385), (.896, .419, .649), CHROME, .02, .008)
    for x in (-.426, 0., .426):
        m.box((x, 0, .80), (.047, .409, .23), CHROME, .013)
    for x in (-.213, .213):
        m.box((x, 0, .794), (.38, .32, .20), BLACK, .018)
        for side in (-1, 1):
            m.box((x, side*.21, .378), (.394, .012, .594), IRON, .005)
            m.box((x, side*.218, .377), (.382, .009, .579), CHROME, .004)
            for z in (.703, .878):
                m.box((x, side*.202, z), (.392, .035, .022), CHROME, .009)
            for q in (-1, 1):
                m.box((x+q*.184, side*.202, .791), (.02, .035, .17), CHROME)
            m.box((x, side*.222, .578), (.136, .007, .025), "steel")
    arc = [(.210*cos(t), .883+.097*sin(t)) for t in steps(0, pi, 20)]
    m.skin([[(x, y, h) for y, h in arc] for x in (-.45, .45)], CHROME)


def exit_controls(site):
    m = site.part("NG_E04", "明黄闸机与起杆")
    s, n = 14.8, 11.30
    m.box((s, n, .66), (.30, .35, 1.08), YELLOW, .014, .007)
    m.box((s, n, .141), (.315, .365, .042), "steel", .012, .005)
    m.box((s, n, 1.192), (.308, .358, .016), YELLOW, .012, .004)
    m.box((s, n-.177, .604), (.22, .009, .803), YELLOW, .003)
    m.box((s+.076, n-.19, .675), (.038, .031, .131), IRON, .007)
    m.cylinder((s+.15, n-.082, .362), (s+.16, n-.082, .362), .039, IRON, 16)
    arm(m, (s+.194, n-.075, 1.007), 1.76, 84., radius=.029)
    m = site.part("NG_E04", "读头信号灯与 SGN_18")
    x, y = s+.405, 11.294
    flange(m, x, y, .12, .102, BLACK)
    m.post(x, y, .136, 1.345, .044, "reader", 18)
    m.post(x, y, 1.265, 1.73, .029, IRON, 16)
    m.box((x+.063, y, 1.606), (.128, .246, .242), "enamel", .017, .012)
    m.box((x+.128, y, 1.606), (.021, .211, .207), "enamel", .009, .007)
    for i, key in enumerate(("signal_green", "signal_red")):
        z = 1.754+i*.081
        m.post(x, y, z-.028, z+.05, .042, key, 16)
        m.post(x, y, z+.048, z+.058, .044, "reader", 16)
    for z in (1.08, 1.286, 1.478):
        m.post(x, y, z, z+.022, .049, IRON)
    m.pipe([(x+.064, y-.113, 1.52), (x+.064, y-.112, 1.396),
            (x+.04, y-.084, 1.34), (x+.02, y, 1.36)], .007, BLACK, 8)
    m.box((x+.084, 11.568, .407), (.211, .254, .573), CHROME, .014, .007)
    m.box((x+.192, 11.568, .413), (.013, .239, .506), IRON, .005)
    m.box((x+.085, 11.568, .697), (.24, .28, .035), CHROME, .013, .006)
    for h in steps(.235, .33, 4):
        m.box((x+.2, 11.57, h), (.009, .137, .009), "steel")
    q, y = s+.595, 11.15
    m.box((q, y, .143), (.156, .165, .046), IRON, .009)
    m.box((q, y, .695), (.084, .106, 1.095), CHROME, .008)
    m.sign(18, (q+.063, y, .953))
    m.box((q+.02, y, 1.297), (.14, .146, .157), "reader", .016, .007)
    m.cylinder((q+.089, y, 1.29), (q+.103, y, 1.29), .041, IRON, 20)
    m.cylinder((q+.103, y, 1.29), (q+.112, y, 1.29), .029, "signal_green", 20)
    m.box((q+.062, y, 1.378), (.205, .171, .014), "steel")
    m = site.part("NG_E04", "悬臂与双枪摄像头")
    x, y = s-.57, 11.526
    flange(m, x, y, .12, .135)
    m.pipe([(x, y, z) for z in (.136, .25, 3.634, 3.70)], [.079, .065, .048, .048], IRON, 20)
    m.cylinder((x, y, 3.611), (x, 10.213, 3.611), .045, IRON, 16)
    m.cylinder((x, y, 3.322), (x, y-.411, 3.611), .019, IRON)
    m.box((x, y+.116, 2.53), (.317, .163, .455), IRON, .009)
    m.box((x, y+.13, 2.767), (.336, .184, .024), "steel")
    m.post(x, y, 3.56, 3.676, .061, "steel", 16)
    for i, n in enumerate((10.314, 10.78)):
        m.post(x, n, 3.65, 3.755, .031, "steel")
        m.cylinder((x, n, 3.727), (x+.049, n, 3.794), .025, "reader")
        # 相机机身与遮光罩均下俯，双镜头略微错开。
        offset = -.052 if not i else .038
        body = []
        for d, w, h in ((-.143, .061, .05), (.106, .066, .055), (.127, .06, .049)):
            body.append([(x+d, n+d*offset/.143+dy, 3.806-d*.31+dz)
                         for dy, dz in ((-w, -h), (w, -h), (w, h), (-w, h))])
        m.skin(body, "enamel")
        target = (x+.148, n+offset, 3.76)
        m.cylinder((x+.12, n+offset*.82, 3.77), target, .046, "reader", 20)
        m.cylinder(target, (x+.166, n+offset*1.06, 3.754), .033, "glass", 20)
        m.face([(x+d, n+q+offset*d/.143, 3.87-d*.31)
                for d, q in ((-.137, -.078), (.19, -.078), (.19, .078), (-.137, .078))], WHITE)


def exit_signs(site):
    # 原三块均在 daylight_03 的右框外。沿东路肩北移、错开立杆，牌底高于水马。
    for i, (s, z, number) in enumerate(((25.3, 1.85, 16), (28.4, 1.72, 16), (30.85, 2.25, 15))):
        m = site.part("NG_E05", f"SGN_{number} · 出口东侧 {i+1}")
        x, y = s-.104, 11.855
        if number == 15:
            m.pipe([(x, y, h) for h in (-.94, .18, .523, 4.9)],
                   [.091, .092, .06, .044], IRON, 18)
        else:
            m.post(x, y, -.84, z+.44, .031, IRON, 16)
            m.post(x, y, z+.432, z+.45, .034, "steel")
        for sign in (-1, 1):
            dz = (.309 if number == 16 else .134)*sign
            m.box((x+.052, y, z+dz), (.057, .506, .036), IRON, .007)
            m.post(x, y, z+dz-.018, z+dz+.018, .07 if number == 15 else .037, CHROME)
        m.sign(number, (s, y, z))


def shelter(site):
    s0, s1, n0, n1 = 23., 40., 18.501, 22.499
    bays = steps(s0+.12, s1-.12, 7)
    stations = sorted(set(bays + steps(s0, s1, 34)))
    def roof_level(n):
        return 2.94 - (n-n0)*.095
    def roof_height(s, n, ripple=0.):
        return roof_level(n) + ripple
    # 连续水泥墙在西檐，s=23 北端以完整斜顶山墙封闭。
    wall = site.part("NG_E06", "抹面墙 · 连续墙身与北端山墙", station=lambda s, n, h: s)
    for a, b in zip(stations, stations[1:]):
        front = [(a, n0, -1.60), (b, n0, -1.60), (b, n0, 2.40), (a, n0, 2.40)]
        rear = [(b, n0+.16, -1.60), (a, n0+.16, -1.60),
                (a, n0+.16, 2.40), (b, n0+.16, 2.40)]
        wall.face(front, WALL, [((s-s0)/3.4, h/2.38) for s, n, h in front])
        wall.face(rear, WALL)
        wall.face(((a, n0, -1.60), (a, n0+.16, -1.60),
                   (a, n0+.16, 2.40), (a, n0, 2.40)), WALL)
    wall.face(((s1, n0, -1.60), (s1, n0+.16, -1.60),
               (s1, n0+.16, 2.40), (s1, n0, 2.40)), WALL)
    gable = [(s0, n0, -1.60), (s0, n1, -1.60),
             (s0, n1, roof_level(n1)), (s0, n0, roof_level(n0))]
    wall.face(gable, WALL, [(0., 0.), (1., 0.), (1., 1.), (0., 1.)])
    apron = site.part("NG_E06", "深灰封檐板 · 贴合墙顶斜度", station=lambda s, n, h: s)
    for a, b in zip(stations, stations[1:]):
        apron.face(((a, n0, 2.40), (b, n0, 2.40),
                    (b, n0, roof_level(n0)-.035), (a, n0, roof_level(n0)-.035)), ROOF)
    steel = site.part("NG_E06", "棚架 · 立柱、檩条与斜撑", station=lambda s, n, h: s)
    for s in bays:
        for n in (n0+.13, n1-.13):
            top = roof_level(n)-.08
            steel.box((s, n, (top-.06)/2), (.085, .085, top+.06), "steel")
            steel.box((s, n, top-.055), (.14, .14, .11), IRON, .006)
        steel.cylinder((s, n0+.13, roof_level(n0+.13)-.03),
                       (s, n1-.13, roof_level(n1-.13)-.03), .033, IRON, 12)
    for n in (18.62, 19.40, 20.18, 20.96, 21.74, 22.40):
        steel.cylinder((s0, n, roof_level(n)-.04),
                       (s1, n, roof_level(n)-.04), .026, IRON, 10)
    for s in bays:
        steel.cylinder((s, n0+.16, 2.46), (s, n0+.63, roof_level(n0+.63)-.04), .018, IRON, 8)
    roof = site.part("NG_E06", "深灰波纹斜棚 · 连续四米坡面", station=lambda s, n, h: s)
    count = 153
    train = [(s0+(s1-s0)*(i+u)/count, h) for i in range(count)
             for u, h in ((0., 0.), (.18, .032), (.46, .032), (.64, 0.))]
    train.append((s1, 0.))
    n_grid = steps(n0, n1, 8)
    for (a, h0), (b, h1) in zip(train, train[1:]):
        for l, r in zip(n_grid, n_grid[1:]):
            points = [(a, l, roof_height(a, l, h0)), (b, l, roof_height(b, l, h1)),
                      (b, r, roof_height(b, r, h1)), (a, r, roof_height(a, r, h0))]
            roof.face(points, ROOF,
                      [((s-s0)/2., (n-n0)/2.) for s, n, h in points])


class WallRun:
    """墙体以实长排瓦。局部 (d,退距,h) 在出网格时还原成原始道路桩号。"""

    def __init__(self, site, blue):
        self.site, self.blue = site, blue
        self.asset = "NG_E08" if blue else "NG_E07"
        self.stations = steps(WALL_START, WALL_END, 256) if blue else steps(36., 52., 64)
        if blue:
            self.stations[0] = WALL_FIRST  # 保留 61.375 门中心及 66.000 换色断面。
        self.xy = [site.road.sn_to_xy(s, self.offset(s)) for s in self.stations]
        self.distance = [0.]
        for (x, y), (u, v) in zip(self.xy, self.xy[1:]):
            self.distance.append(self.distance[-1] + hypot(x-u, y-v))
        self.end = self.distance[-1]

    def offset(self, s):
        if not self.blue:
            return 12.60
        return 12.32 - .58*max(0., min(1., (s-60.)/6.))

    def station(self, d, y=0., z=0.):
        i = max(0, min(len(self.distance)-2, bisect_right(self.distance, d)-1))
        t = (d-self.distance[i])/(self.distance[i+1]-self.distance[i])
        return lerp(self.stations[i], self.stations[i+1], t)

    def mapping(self, d, y, z):
        s = self.station(d)
        return self.site.road.point(s, self.offset(s)+y, z)

    def part(self, label):
        return self.site.part(self.asset, label, self.mapping, self.station)

    def panels(self, label, a, b, bottom, top, key, y=0., caps=(True, True)):
        m = self.part(label)
        count = max(1, round((b-a)/.123))
        # 波距约 123 mm，波深 32 mm。每 16 波与一幅 PBR 图对齐。
        ribs = [(a+(b-a)*(i+f)/count, y+h, (i+f)/16.) for i in range(count)
                for f, h in ((0., -.018), (.24, -.018), (.37, .014), (.87, .014))]
        ribs.append((b, y-.018, count/16.))
        for (d0, n0, u), (d1, n1, v) in zip(ribs, ribs[1:]):
            p, q = (d0, n0, bottom), (d1, n1, bottom)
            r, t = (d1, n1, top), (d0, n0, top)
            m.face((p, q, r, t), key, ((u, 0), (v, 0), (v, 1), (u, 1)))
            back = [(d, n+.006, h) for d, n, h in (p, q, r, t)]
            m.face(back[::-1], key, ((u, 1), (v, 1), (v, 0), (u, 0)))
            m.face((t, r, back[2], back[3]), IRON)
            m.face((q, p, back[0], back[1]), "steel")
        for d, side, cap in ((a, -1, caps[0]), (b, 1, caps[1])):
            if not cap:
                continue
            m.face([(d, y+n, z) for n, z in ((-.018, bottom), (-.012, bottom),
                                               (-.012, top), (-.018, top))][::side], IRON)
        for d in steps(a+.044, b-.044, max(1, ceil((b-a)/2.28))):
            m.box((d, y+.046, (bottom+top)/2), (.074, .063, top-bottom), "steel", .006)
            for h in (bottom+.103, top-.117):
                m.cylinder((d, y-.026, h), (d, y+.032, h), .009, IRON, 8)
        for h in (bottom+.023, top-.018):
            ribbon(m, steps(a, b, max(1, ceil((b-a)*3))),
                   lambda d: [(y-.029, h-.016), (y+.057, h-.016),
                              (y+.057, h+.016), (y-.029, h+.016)], IRON, True, caps=caps)
        return m

    def frame_door(self, a, b, top, key):
        m = self.panels("铁皮门 · 骨架与收边", a, b, .044, top, key, -.085)
        for d in (a+.042, b-.042, (a+b)/2):
            m.box((d, -.125, top*.5), (.075, .045, top), "steel", .004)
        for z in (.115, .893, top-.128):
            m.box(((a+b)/2, -.16, z), (b-a, .034, .062), IRON)
        for d in (a+.068, b-.068):
            for h in (.37, top-.44):
                m.post(d, -.152, h, h+.125, .015, "oxide")
        for d in ((a+b)*.5-.099, (a+b)*.5+.099):
            m.pipe([(d, -.095, 1.03), (d, -.187, 1.03), (d, -.187, 1.232),
                    (d, -.095, 1.232)], .012, IRON)
        m.box(((a+b)*.5, 0., -.021), (b-a, .38, .128), CURB)


def bin_number(m, number):
    # 按 t012/014 桶身手喷数字绘制连续白笔画，跟随桶身上宽下窄斜面。
    glyphs = {
        "1": [[(.19, .78), (.61, 1.), (.56, .045)]],
        "6": [[(.87, .94), (.6, .99), (.32, .87), (.13, .61), (.1, .26), (.22, .08),
               (.46, .00), (.77, .04), (.92, .21), (.87, .43), (.65, .54), (.37, .50), (.12, .34)]],
        "2": [[(.1, .76), (.17, .91), (.44, 1.), (.73, .96), (.9, .8), (.79, .58),
               (.11, .07), (.94, .05)]],
        "8": [[(.51, .53), (.16, .70), (.14, .86), (.34, .98), (.67, .98), (.86, .87), (.82, .68),
               (.51, .53), (.22, .4), (.085, .21), (.21, .044), (.53, 0.), (.81, .067),
               (.92, .26), (.79, .44), (.51, .53)]],
    }
    for col, char in enumerate(number):
        for stroke in glyphs[char]:
            path = []
            for u, v in stroke:
                x = -.178+col*.192+u*.157+.017*v
                z = .423+v*.28-.029*x
                y = -.263-(z-.156)*(.076/.706)-.004
                path.append((x, y, z))
            # 薄漆笔画共边拼接，允许 8 字两笔在交叉处交叠。
            for j, (a, b) in enumerate(zip(path, path[1:])):
                dx, dz = b[0]-a[0], b[2]-a[2]
                f = (.013 if number == "16" else .010)/hypot(dx, dz)
                m.face([(q[0]-r*dz*f, q[1]-.108*r*dx*f-j*.000035, q[2]+r*dx*f)
                        for q, r in ((a, -1), (b, -1), (b, 1), (a, 1))],
                       "bin_ink" if number == "16" else "bin_faded")


# 近端第一只在 t014 左缘切掉半幅。只保留有照片依据的 16、28，后者已褪色。
# s、n、偏航角、桶号、桶盖沿铰链的偏移及未扣紧量（米）。
BIN_LAYOUT = (
    (47.14, 7.88,   7., "",   -.009, .002),
    (48.30, 7.63, -11., "16",  .005, .000),
    (49.63, 7.54,   5., "",    .012, .005),
    (50.79, 7.28,  -8., "28", -.006, .003),
    (52.12, 7.17,  12., "",    .003, .001),
)


def sanitation(site):
    run = WallRun(site, False)
    run.panels("环卫点 · 深绿压型钢板北", 0., 3.81, .065, 2.10, GREEN)
    run.frame_door(3.81, 6.49, 2.10, GREEN)
    run.panels("环卫点 · 深绿压型钢板南", 6.49, run.end, .065, 2.10, GREEN)
    m = run.part("环卫点 · 连续基脚")
    ribbon(m, steps(0., run.end, 16), lambda s: [(-.105, -1.09), (.122, -1.09),
                                                 (.122, .082), (-.105, .082)], CURB, True)
    m = site.part("NG_E07", "环卫点 · 桶下水泥带")
    ribbon(m, steps(36., 52., 16), lambda s: [(11.434, -.987), (12.506, -.987),
                                               (12.506, .045), (11.47, .045),
                                               (11.434, .015)], PAVING, True)
    # 桶轮实际在 B01 大坪上，不能沿用 n>11.43 水泥带的 45 mm 台高。
    for i, (s, n, angle, number, dx, dz) in enumerate(BIN_LAYOUT, 1):
        yaw = radians(angle)
        c, t = cos(yaw), sin(yaw)
        m = site.part("NG_E07", f"240L 环卫桶 {i} · {number or '无号'}",
                      lambda x, y, h, c=c, t=t, s=s, n=n:
                      site.road.point(s+c*x-t*y, n+t*x+c*y, .955*h))
        sections = ((.047, .418, .485), (.075, .444, .511), (.156, .46, .526),
                    (.862, .565, .678), (.912, .572, .692), (.938, .572, .692))
        m.skin([[(x, y, h) for x, y in rounded(0, 0, w, d, .043)] for h, w, d in sections], "bin")
        m.box((0, 0, .934), (.601, .72, .065), "bin_rim", .036, .008)
        m.box((dx, 0, .983+dz), (.611, .731, .048), "bin", .042, .01)
        m.box((dx, .014, 1.01+dz), (.506, .595, .041), "bin_rim", .036, .013)
        for x in (-.191, -.074, .074, .191):
            m.box((x+dx, .031, 1.034+dz), (.022, .475, .012), "bin", .009)
        m.cylinder((-.291, .343, .996), (.291, .343, .996), .029, BLACK)
        m.pipe([(-.219, .314, .934), (-.219, .404, 1.044),
                (.219, .404, 1.044), (.219, .314, .934)], .022, "bin_rim")
        m.box((dx, -.371, .989+dz), (.231, .057, .031), "bin_rim", .013)
        m.cylinder((-.285, .214, .103), (.285, .214, .103), .017, "steel")
        for side in (-1, 1):
            m.box((side*.163, -.223, .037), (.083, .065, .074), "bin", .013)
            m.cylinder((side*.232, .214, .103), (side*.288, .214, .103), .103, BLACK, 22)
            m.cylinder((side*.287, .214, .103), (side*.297, .214, .103), .061, "bin_rim", 16)
            m.cylinder((side*.297, .214, .103), (side*.301, .214, .103), .015, IRON, 12)
            m.cylinder((side*.171, .343, .997), (side*.242, .343, .997), .043, "bin_rim")
            m.box((side*.236, -.35, .887), (.031, .062, .138), "bin", .007)
        bin_number(m, number)


def southeast(site):
    # 按道路桩号 53..85 和东侧偏距裁切围墙。
    wall = WallRun(site, True)
    change = wall.distance[wall.stations.index(BLUE_CHANGE)]
    door = wall.distance[wall.stations.index(61.375)]
    left, right = door-1.24, door+1.24
    for label, a, b, key in (("褪色灰蓝北段", 0., left, FADED),
                              ("褪色灰蓝南段", right, change, FADED),
                              ("宝蓝西段", change, wall.end, ROYAL)):
        wall.panels(label, a, b, .90, 2.58, key, caps=(a != change, b != change))
    wall.frame_door(left, right, 2.58, FADED)
    for i, (a, b) in enumerate(((0., left), (right, wall.end))):
        m = wall.part(f"斑驳水泥矮墙 {i+1}")
        stations = sorted({a, b, *(d for d in wall.distance if a < d < b)})
        ribbon(m, stations, lambda s: [(-.124, -1.50), (.124, -1.50), (.124, .846),
                                       (-.124, .846)], PLINTH, True)
        ribbon(m, stations, lambda s: [(-.147, .846), (.147, .846), (.147, .888),
                                       (.137, .9), (-.137, .9), (-.147, .888)], CURB, True)
        for d in steps(a+.094, b-.094, ceil((b-a)/3.25)):
            m.box((d, -.128, .393), (.135, .046, .883), PLINTH, .009)
    # n2s_t014（1920×1080）实拍牌心约 (750,445)。
    # 沿原牌心视线前移约 1.25 m，独立杆脚落在 B01 外缘内侧，避开墙脚及树帘。
    x, y = site.road.sn_to_xy(63.32, 11.10)
    z, height = site.road.plaza_z(64.), 1.47

    def sign_point(u, v, h):
        return x-.094+u, y+1.60+v, z+h

    pole = site.part("NG_E08", "路牌 · 独立前立杆与锚座", sign_point)
    pole.post(0, 0, -.36, .052, .109, PLINTH, 16)
    flange(pole, 0, 0, .052, .093)
    pole.post(0, 0, .068, height+.123, .034, "sign_zinc", 20)
    pole.post(0, 0, .068, .165, .041, IRON, 16)
    m = site.part("NG_E08", "SGN_14 · 华农泰山二路", sign_point)
    for h in (height-.111, height+.111):
        m.post(0, 0, h-.022, h+.022, .039, CHROME, 16)
        m.box((0, .046, h), (.78, .034, .039), IRON)
    m.box((0, .073, height), (1.117, .023, .396), CHROME, .009, .004)
    m.print_face((0, .086, height), 1.1, .38, site.finishes.signs[14]["tex_key"], "E")


def prefab(site, item, i):
    x, y = item["xy"]
    w, depth, peak = item["size_lwh"]
    c, t = cos(radians(item["yaw_deg"])), sin(radians(item["yaw_deg"]))
    z = site.road.plaza_z(62. if i == 0 else 74.)
    m = site.part("NG_E08", item["name"],
                  lambda a, b, h: (x+c*a-t*b, y+t*a+c*b, z+h))
    eave = 3.8
    # 照片可见两片朝路的白山墙与蓝包边。东栋前檐和不可见背墙局部收进，
    # 给植被 E11/E20 留树位，正立面宽度和屋脊高不变。
    low, high = -depth*.5, depth*.5
    high -= .57 if i == 0 else 0.
    spans = [(-w/2, w/2, low)] if i else [(-w/2, 2.39, low), (2.39, 4.16, -1.38),
                                          (4.16, w/2, low)]
    for a, b, rear in spans:
        m.box(((a+b)/2, (high+rear)/2, (eave-1.56)/2), (b-a, high-rear, eave+1.56), "enamel")
    for side in (-1, 1):
        edge = side*w/2
        m.box((edge, (low+high)/2, 1.56), (.068, high-low+.03, 4.46), "enamel")
    for a in steps(-w/2+.06, w/2-.06, round(w/1.15)):
        m.box((a, high+.012, 2.036), (.027, .029, 3.46), "film_seam")
    m.box((0, high+.018, eave-.183), (w, .05, .056), IRON)
    m.box((0, high+.022, .28), (w, .053, .258), CURB)

    def height(u):
        return peak-(peak-eave)*abs(2*u/w)

    # 每片屋面有檐口、封山板和接缝龙骨。山尖按同一屋面函数封口。
    for a, b, rear in spans:
        xs = [a] + ([0.] if a < 0 < b else []) + [b]
        for p, q in zip(xs, xs[1:]):
            for v, direction in ((high, 1), (rear, -1)):
                points = [(p, v, eave-.008), (p, v, height(p)),
                          (q, v, height(q)), (q, v, eave-.008)]
                m.face(points[::direction], "enamel")
            l = p - (.158 if p == -w/2 else 0.)
            r = q + (.158 if q == w/2 else 0.)
            m.skin([[(u, v, height(u)+dz) for v, dz in
                     ((rear-.134, -.013), (high+.157, -.013), (high+.157, .055), (rear-.134, .055))]
                    for u in (l, r)], ROOF, caps=(l < -w/2 or l == 4.16, r > w/2 or r == 2.39))
            for u in steps(l+.074, r-.074, max(1, round((r-l)/.41))):
                m.box((u, (rear+high)/2, height(u)+.066), (.023, high-rear+.262, .029), IRON)
            for v in (high+.167, rear-.148):
                m.skin([[(u, v+dv, height(u)+dz) for dv, dz in
                         ((-.028, -.136), (.028, -.136), (.028, .083), (-.028, .083))]
                        for u in (l, r)], "fascia", caps=(l < -w/2 or (v < 0 and l == a),
                                                         r > w/2 or (v < 0 and r == b)))
    for x1 in (-w/2-.143, w/2+.143):
        m.box((x1, (low+high)/2, eave-.089), (.086, high-low+.367, .171), "fascia", .014)
    m.box((0, (low+high)/2, peak+.048), (.175, high-low+.385, .093), "fascia", .018, .009)


def greenhouse(site, item):
    x, y = item["xy"]
    length, width, apex = item["size_lwh"]
    c, t = cos(radians(item["yaw_deg"])), sin(radians(item["yaw_deg"]))
    # 平面尺寸不变，向棚后让 28 cm，避让东栋的挑檐与压边。
    x, y = x+.28*t, y-.28*c
    z = site.road.plaza_z(69.)
    m = site.part("NG_E08", "农业大棚 · 薄膜起始跨",
                  lambda u, v, h: (x+c*u-t*v, y+t*u+c*v, z+h))
    eave = 2.42
    arc = [(width/2*cos(a), eave+(apex-eave)*sin(a)) for a in steps(0, pi, 32)]
    # 总长依规格，E29 树位留中间未覆膜跨。连续边梁、透光棚头、分道压膜线。
    for side in (-1, 1):
        m.box((0, side*width/2, eave), (length, .072, .088), IRON)
        m.box((0, side*width/2, .27), (length, .17, 2.63), PLINTH)
        m.box((0, side*width/2, (eave+1.55)/2), (length, .03, eave-1.55), "film")
    for start, end in ((-length/2, -1.065), (.81, length/2)):
        spans = steps(start, end, 7)
        for j, u in enumerate(spans):
            m.pipe([(u, .998*v, h-.024) for v, h in arc], .033, IRON, 8)
            m.pipe([(u, v, h+.009) for v, h in arc], .015, "film_seam", 7)
            for side in (-1, 1):
                m.post(u, side*(width/2-.025), .94, eave, .036, IRON)
            if j in (0, len(spans)-1):
                m.face([(u, v, h) for v, h in arc][::-1 if not j else 1], "film")
                m.box((u, 0, (eave-1.15)/2), (.08, width, eave+1.15), "enamel")
                for v in steps(-width*.37, width*.37, 4):
                    m.post(u, v, .93, eave+(apex-eave)*(1-(2*v/width)**2)**.5, .037, IRON)
        for a, b in zip(spans, spans[1:]):
            for (n, h), (v, k) in zip(arc, arc[1:]):
                m.face(((a, n, h), (a, v, k), (b, v, k), (b, n, h)), "film", smooth=True)
        m.box(((start+end)/2, 0, apex-.029), (end-start, .055, .066), "film_seam")


def build_south_lane(layout_path=None, tex_dir=None, collection_name=None, parent_collection=None) -> dict:
    """在指定父集合或当前场景下新建南延段集合，返回对象、材质与边界统计。"""
    layout_path = C.LAYOUT_PATH if layout_path is None else Path(layout_path)
    layout = (C.load_layout() if layout_path == C.LAYOUT_PATH
              else json.loads(layout_path.read_text(encoding="utf-8-sig")))
    if tex_dir is None:
        tex_dir = C.default_texture_cache_dir()
        T.ensure_textures(tex_dir, layout_path)

    parent = bpy.context.scene.collection if parent_collection is None else parent_collection
    col = bpy.data.collections.new(collection_name or C.SOUTH_LANE_COLLECTION_NAME)
    parent.children.link(col)
    site = Site(col, layout, tex_dir)
    lane_rails(site)
    barriers(site)
    east_island(site)
    sidewalk(site)
    litter_bin(site)
    east_deck(site)
    exit_controls(site)
    exit_signs(site)
    shelter(site)
    sanitation(site)
    southeast(site)
    buildings = site.objects["NG_E08"]["behind_prefab_sheds_world_xy"]
    for i, item in enumerate(buildings[:2]):
        prefab(site, item, i)
    greenhouse(site, buildings[2])
    objects = [part.finish() for part in site.parts]
    counts = Counter(obj["asset_id"] for obj in objects)
    boundary = [obj for obj in objects if obj["asset_id"] == "NG_E08" and "s_min" in obj]
    return {
        "module": "build_south_lane",
        "collection_name": col.name,
        "asset_ids": list(ASSETS),
        "objects": [obj.name for obj in objects],
        "object_count": len(objects),
        "vertex_count": sum(len(obj.data.vertices) for obj in objects),
        "face_count": sum(len(obj.data.polygons) for obj in objects),
        "by_asset": dict(counts),
        "texture_keys_used": sorted(k for k in site.finishes.cache if k.startswith("tex_")),
        "textures_loaded": sorted(site.finishes.loaded),
        "textures_fallback": sorted(k for k in site.finishes.cache
                                    if k.startswith("tex_") and k not in site.finishes.loaded),
        "rubber_pad_pbr_channels": sorted(channel for key, channel in site.finishes.loaded_channels
                                           if key == PAD),
        "blue_wall_min_s": min(ob["s_min"] for ob in boundary),
        "blue_wall_max_s": max(ob["s_max"] for ob in boundary),
    }
