# SPDX-License-Identifier: GPL-3.0-only
"""院区路网复核图。使用 Python 3.10+、Matplotlib、NumPy、Shapely 2 和思源黑体或微软雅黑。
在本目录执行 python draw_plan.py，无需打开 Blender。场地三角面直接取自 network.json，
泊位范围取自 lines.json，采样路径取自 hospital_routes.py，建筑和雨廊轮廓与 build.py 对齐。
"""

import json
import math
import os
from pathlib import Path

import matplotlib

from hospital_routes import paths

matplotlib.use("Agg")
import matplotlib.patheffects as pe
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.collections import LineCollection, PolyCollection
from matplotlib.font_manager import FontProperties
from matplotlib.patches import Circle, Polygon
from shapely.geometry import LineString
from shapely.geometry import Polygon as Shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent
N = json.loads((ROOT / "out" / "network.json").read_text(encoding="utf-8-sig"))
CAD = json.loads((ROOT / "lines.json").read_text(encoding="utf-8-sig"))
W, H = 2400, 1920
PAPER, INK, SUB = "#fcfbf7", "#15394a", "#425e64"
GRASS, BUILD, LOW = "#e7eddf", "#204b5c", "#426774"
ROAD, DRIVE, TRACE = "#a3c7c9", "#c0d5d6", "#006a70"
WALK, BAY, ISLE = "#f9f4e8", "#f1d198", "#91bd87"
ACCENT, BRIDGE = "#b44a2c", "#d7784b"
fig = plt.figure(figsize=(W / 144, H / 144), dpi=144, facecolor=PAPER)


def fonts(bold=False):
    files = [
        os.getenv("SCAU_FONT" if bold else "SCAU_FONT_REGULAR"),
        "C:/Windows/Fonts/Noto Sans SC " + ("Bold " if bold else "") + "(TrueType).otf",
        "C:/Windows/Fonts/msyh" + ("bd" if bold else "") + ".ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-" + ("Bold" if bold else "Regular") + ".ttc",
        "/System/Library/Fonts/PingFang.ttc",
    ]
    return FontProperties(fname=next(p for p in files if p and Path(p).is_file()))


normal, bold = fonts(), fonts(True)

R = paths()
surfaces = {k: np.array(d["xy"])[np.array(d["faces"])] for k, d in N["surface"].items()}
footprint = unary_union([Shape(t) for t in surfaces["road"]])
A0, A1 = CAD["sw_ext"][-1], CAD["s_outer"][-1]
w0 = math.dist(A0, A1)


def cut(a, b):
    g = footprint.intersection(LineString([a, b]))
    return list(g.coords)[0], list(g.coords)[-1], g.length


p1, p2, w1 = cut((0, -31), (0, -22))
p3, p4, w2 = cut((0, -42), (0, -33.5))
p5, p6, w3 = cut((34, -9), (46, -9))


def panel(x, y, w, h, cx, cy, span):
    ax = fig.add_axes((x / W, 1 - (y + h) / H, w / W, h / H))
    ax.scale = w / span
    ax.set_xlim(cx - span / 2, cx + span / 2)
    ax.set_ylim(cy - h / (2 * ax.scale), cy + h / (2 * ax.scale))
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_facecolor("#f2f3ed")
    for spine in ax.spines.values():
        spine.set_color("#cad4cc")
        spine.set_linewidth(0.6)
        spine.set_zorder(100)
    return ax


def text(a, x, y, s, size=24, col=INK, b=False, align="center", angle=0, halo=None, z=32):
    t = a.text(
        x,
        y,
        s,
        fontsize=size / 2,
        ha=align,
        va="center",
        fontproperties=bold if b else normal,
        color=col,
        rotation=angle,
        linespacing=1.17,
        zorder=z,
        clip_on=True,
    )
    if halo:
        t.set_path_effects([pe.withStroke(linewidth=2.8, foreground=halo)])
    return t


def line(a, p, col, width=1.5, z=10, dash=None, alpha=1):
    (l,) = a.plot(
        *zip(*p),
        color=col,
        lw=width / 2,
        solid_capstyle="round",
        solid_joinstyle="round",
        alpha=alpha,
        zorder=z,
    )
    if dash:
        l.set_dashes(dash)
    return l


def segs(a, seq, col, width, z, alpha=1):
    a.add_collection(LineCollection(seq, colors=col, linewidths=width / 2, zorder=z, alpha=alpha))


def poly(a, p, c, z=6, edge="none", width=1.0, alpha=1):
    a.add_patch(
        Polygon(
            p,
            closed=True,
            facecolor=c,
            edgecolor=edge,
            linewidth=width / 2,
            joinstyle="round",
            alpha=alpha,
            zorder=z,
        )
    )


def rect(a, x, y, X, Y, c, z=6, edge="none", width=1, alpha=1):
    poly(a, [(x, y), (X, y), (X, Y), (x, Y)], c, z, edge, width, alpha)


def dot(a, x, y, r, col, z, edge="none", w=1, alpha=1):
    a.add_patch(Circle((x, y), r, fc=col, ec=edge, lw=w / 2, alpha=alpha, zorder=z))


def pin(a, x, y, letter, r=21):
    dot(a, x, y, r / a.scale, ACCENT, 35, PAPER, 3)
    text(a, x, y, letter, r * 1.23, "white", True, z=36)


def botany(a):
    xl, xh = a.get_xlim()
    yl, yh = a.get_ylim()
    for is_palm, group in enumerate(("trees", "palms")):
        for x, y, s in N["plants"][group]:
            if not (xl - 4 < x < xh + 4 and yl - 4 < y < yh + 4):
                continue
            r = s * (1.04 if is_palm else 1.76)
            dot(a, x + 0.23, y - 0.28, r, "#a1b699", 1, alpha=0.28)
            dot(a, x, y, r, "#ccdeba" if is_palm else "#d1e1c8", 1, "#b5cead", 0.93, alpha=0.9)
            if is_palm:
                segs(
                    a,
                    [
                        [(x, y), (x + 0.84 * r * math.cos(i * 0.7), y + 0.84 * r * math.sin(i * 0.7))]
                        for i in range(9)
                    ],
                    "#91b78c",
                    1.2,
                    1.1,
                )
            else:
                dot(a, x - 0.15, y + 0.18, r * 0.66, "#bfd6b4", 1.1, alpha=0.64)
            dot(a, x, y, 0.115, "#8da88b", 1.15)
    for x, y, s in N["plants"]["bush"]:
        if xl < x < xh and yl < y < yh:
            dot(a, x, y, s * 0.48, "#a8c3a0", 1, alpha=0.45)


def campus(a, detailed):
    botany(a)
    for k, c in [
        ("land", GRASS),
        ("walks", WALK),
        ("rear", WALK),
        ("westwalk", WALK),
        ("equipment", WALK),
        ("court", WALK),
        ("bands", "#ebdfcc"),
        ("campusWalk", WALK),
        ("bikes", "#d2dedc"),
        ("ramp", "#c5d6d9"),
        ("road", ROAD),
        ("campus", DRIVE),
        ("islands", ISLE),
    ]:
        a.add_collection(
            PolyCollection(
                surfaces[k], facecolors=c, edgecolors="none", antialiased=False, zorder=0 if k == "land" else 2
            )
        )
    for g in N["grooves"].values():
        segs(a, g, "#d7d1bb", 0.8 if detailed else 0.47, 2.1, 0.65)
    for k, c, w in [
        ("wall", INK, 2.6),
        ("gateWing", INK, 2.6),
        ("curb", "#6d9496", 1.45),
        ("outerCurb", "#738e95", 1.35),
        ("walkCurb", "#c5bea9", 1),
        ("white", "#fbffff", 1.5),
        ("cycles", "#97afa9", 1.1),
        ("islands", "#598969", 1.65),
        ("islePaint", "white", 1.25),
    ]:
        segs(a, N["lines"][k], c, w * (1.2 if detailed else 1), 3)
    for x, y in [(-117.47, 27.9), (-112.50, 30.69)]:
        dot(a, x, y, 0.6, INK, 5)
    line(a, [(-118.81, 27.15), (-110.09, 32.05)], INK, 3, 4)
    for x in (-12.95, 12.95):
        for j in range(8):
            y = -29.69 - j * 0.742
            rect(a, x - 1.54, y - 0.17, x + 1.54, y + 0.17, "#fff", 5)
    for k, n in [
        ("lot_w22", 22),
        ("lot_e6", 6),
        ("lot_e12", 12),
        ("lot_n2", 2),
        ("lot_n2b", 2),
        ("lot_s_access", 1),
        ("lot_s_amb", 2),
        ("lot_s_taxi", 1),
        ("lot_freight", 1),
    ]:
        g = CAD[k]
        poly(a, g, BAY, 4, PAPER, 1.5)
        (x, y), (X, Y) = np.min(g, 0), np.max(g, 0)
        for i in range(1, n):
            u = x + i * (X - x) / n
            line(a, [(u, y), (u, Y)], PAPER, 1.5, 4.1)
    for k in (
        "ramp_w1",
        "ramp_w2",
        "w_access_s1",
        "w_access_s2",
        "w_access_n1",
        "w_access_n2",
        "access_amb1",
        "access_main1",
    ):
        line(a, CAD[k], "#799498", 1.2, 4.5)
    # 主楼与两栋附楼，以及门诊前九跨雨棚。
    for sign in (-1, 1):
        for x, X, y, Y in [(35.62, 44.40, -1.10, 2.00), (35.62, 48.32, -20.32, -15.52)]:
            x, X = sorted((sign * x, sign * X))
            rect(a, x, y, X, Y, "#efc3a5", 7, BRIDGE, 2, 0.67)
            t = np.arange(x - (Y - y), X, 0.58)
            segs(
                a,
                [[(max(x, i), y + max(0, x - i)), (min(i + Y - y, X), y + min(Y - y, X - i))] for i in t],
                "#ba653f",
                1.34,
                7.3,
                0.72,
            )
    for apts, c in [
        ([(-35.22, -15.53), (35.22, -15.53), (35.22, 9.1), (-35.22, 9.1)], BUILD),
        ([(-54.02, -16.01), (-43.98, -16.01), (-43.98, 9.1), (-54.02, 9.1)], LOW),
        (
            [
                (43.98, -16.01),
                (52.23, -16.01),
                (52.23, -5.52),
                (62.43, -5.52),
                (62.43, 9.1),
                (43.98, 9.1),
                (43.98, 9.12),
                (42.60, 9.12),
                (42.60, 6.1),
                (43.98, 6.1),
            ],
            LOW,
        ),
    ]:
        poly(a, [(u + 0.34, v - 0.46) for u, v in apts], "#324d56", 8, alpha=0.16)
        poly(a, apts, c, 9, "#153846", 1.25)
    rect(a, -35.22, -15.53, 35.22, -9.08, "#355e70", 9.5)
    rect(a, -35.7, -20.32, 35.7, -15.53, "#95adb4", 9.3)
    for i in range(10):
        x = (i - 4.5) * 7.8
        rect(a, x - 0.45, -20.32, x + 0.45, -15.53, "#7c989e", 9.5)
    for i in (0, -31.2):
        rect(a, i - 3.4, -16.12, i + 3.4, -15.49, "#f4c591", 10)
    for u in [0, -31.2]:
        for j in range(4):
            width = 9.19 if u == 0 else 6.51
            y = -20.55 - j * 0.34
            line(a, [(u - width * 0.5, y), (u + width * 0.5, y)], "#c4baa6", 1.2, 6)
    for k, q in R.items():
        if "横过路面" in k:
            continue
        w = 4.9 if detailed else 3.6
        line(a, q, "#f9fffc", w + 3, 11)
        line(a, q, TRACE, w, 12)

    def gate(u, v):
        return -41.996 + u * 0.758 - v * 0.652, -43.845 + u * 0.652 + v * 0.758

    plinth = LineString([gate(0.275, 0), gate(3.385, 0)]).buffer(0.497)
    poly(a, list(plinth.exterior.coords), "#fff4d7", 15, "#725947", 1.4)
    for u, v in [(0.63, -0.212), (3.03, 0.212)]:
        dot(a, *gate(u, v), 0.188, ACCENT, 16)


def dimension(a, start, end, x, y, label, angle=0):
    p = np.asarray(start)
    q = np.asarray(end)
    d = q - p
    tangent = np.array([-d[1], d[0]]) / np.linalg.norm(d) * 0.34
    for m in [p, q]:
        line(a, [m - tangent, m + tangent], INK, 2.7, 21)
    line(a, [p, q], INK, 2, 20)
    for m in [p, q]:
        dot(a, *m, 0.105, INK, 22)
    text(a, x, y, label, 23, INK, True, angle=angle, halo=PAPER)


def key(a, x, y, c, name):
    rect(a, x, y - 10, x + 30, y + 10, c, 11)
    text(a, x + 43, y, name, 25, SUB, True, "left")


def index(a, x, y, mx, my, key):
    line(a, [(x, y), (mx, my)], PAPER, 4.0, 27)
    line(a, [(x, y), (mx, my)], ACCENT, 2.1, 28)
    dot(a, mx, my, 0.444, ACCENT, 29, PAPER, 2.0)
    pin(a, x, y, key, 23)


def draw():
    page = fig.add_axes([0, 0, 1, 1], frameon=False)
    page.set_xlim(0, W)
    page.set_ylim(H, 0)
    page.set_axis_off()
    page.scale = 1
    text(page, 65, 48, "华南农业大学医院    /    北门新院", 28, TRACE, True, "left")
    text(page, 62, 112, "院区道路复核图", 58, INK, True, "left")
    key(page, 1215, 58, BUILD, "建筑")
    key(page, 1398, 58, ROAD, "机动车道")
    key(page, 1620, 58, BAY, "停车与临停")
    key(page, 1867, 58, ISLE, "分隔绿地")
    key(page, 2086, 58, "#ebaf8e", "连廊投影")
    line(page, [(1216, 115), (1280, 115)], TRACE, 5)
    text(page, 1298, 115, "复核采样线仅表示模型道路的衔接关系，不表示实际行驶方向。", 25, SUB, False, "left")
    # 总图长边与医院主体平行。图上为本地 +Y。
    a = panel(66, 177, 2268, 1086, -14, -1.8, 218)
    campus(a, False)
    text(a, 0, 1.35, "门诊综合楼", 35, "#fff", True)
    text(a, 0, -3.07, "地上六层", 23, "#c7e0e2")
    text(a, -49, -3.24, "发热门诊", 26, "#fff", True, angle=90)
    text(a, 53.35, 2.33, "设备用房", 25, "#fff", True)
    text(a, 0, -12.24, "主入口", 23, "white", True)
    text(a, -30.62, -12.24, "急诊", 22, "white", True)
    text(a, -58.4, 17.78, "地下车库入口", 24, INK, True)
    text(a, -63.6, 5.28, "非机动车", 22, SUB, True, angle=90)
    text(a, 59.2, 18.86, "非机动车", 23, SUB, True)
    text(a, -40.1, -8.18, "步行区", 21, INK, True, angle=90, halo=WALK)
    text(a, -113.5, 36.27, "校园北门", 26, INK, True, halo=GRASS)
    text(a, -88.75, -4.97, "北门校道", 26, INK, True, angle=-49, halo=DRIVE)
    text(a, -66.7, 42.31, "北侧环路", 25, INK, True, halo=GRASS)
    text(a, 0, 45.54, "北侧开口", 24, INK, True, halo=GRASS)
    text(a, 74.31, 44.06, "东北开口", 23, INK, True, halo=GRASS)
    text(a, -72.6, -8.07, "西侧环路", 22, INK, True, "right", halo=GRASS)
    line(a, [(-72, -8.07), (-68.72, -8.07), (-65.57, -9.22)], INK, 1.65, 23)
    dot(a, -65.57, -9.22, 0.25, INK, 24)
    text(a, -24.0, -24.04, "救护车位", 20, INK, True, halo=WALK)
    index(a, -60, -45.55, -41.92, -43.77, "A")
    index(a, 0, -46.02, 0, -32.3, "B")
    index(a, 56.7, -12.55, 39.65, -9.0, "C")
    text(a, -63.5, -45.55, "西南口", 26, INK, True, "right", halo=GRASS)
    text(a, 3.46, -46.02, "门诊落客岛", 26, INK, True, "left", halo=GRASS)
    text(a, 60.04, -12.55, "东侧通道", 26, INK, True, "left", halo=GRASS)
    # 主图比例尺以模型米为单位。
    for j, col in enumerate((INK, PAPER, INK)):
        rect(a, -116 + j * 10, -48.1, -106 + j * 10, -47.35, col, 23, INK, 1.25)
    for j, s in enumerate(("0", "10", "20", "30 m")):
        text(a, -116 + j * 10, -44.98, s, 22, INK, True)
    text(a, -116, -39.86, "主图比例尺", 22, SUB, True, "left")
    text(a, 88.9, -44.09, "图上方为后场（+Y）", 24, INK, True, "right", halo=GRASS)
    text(a, 88.86, -47.69, "与正北方向不同", 22, SUB, False, "right", halo=GRASS)
    for x, letter, title, caption in [
        (66, "A", "西南口与校道", "两侧路缘相距约 9 米，含中间的分道台。"),
        (830, "B", "门诊落客岛", "在主入口中轴线上测量岛两侧的路面宽度。"),
        (1594, "C", "东侧通道", "路面穿过两道连廊，图中标注的是平面宽度。"),
    ]:
        pin(page, x + 22, 1315, letter, 22)
        text(page, x + 62, 1315, title, 33, INK, True, "left")
        text(page, x, 1810, caption, 25, SUB, False, "left")
    sw = panel(66, 1360, 740, 410, -39.1, -38.55, 43.7)
    campus(sw, True)
    text(sw, -39.54, -27.82, "西侧环路", 22, INK, True, halo=WALK)
    line(sw, [(-42.64, -27.82), (-43.45, -27.82), (-45.66, -29.82)], INK, 1.75, 20)
    dot(sw, -45.66, -29.82, 0.16, INK, 21)
    text(sw, -54.7, -42.83, "北门校道", 24, INK, True, angle=-49, halo=DRIVE)
    text(sw, -24.83, -27.81, "救护车位", 22, INK, True)
    text(sw, -28.45, -41.25, "分流岛", 23, INK, True, halo=GRASS)
    line(sw, [(-35.45, -36.2), (-32.38, -41.26), (-31.39, -41.26)], INK, 1.8, 19)
    dot(sw, -35.45, -36.2, 0.17, INK, 21)
    dimension(sw, A0, A1, -44.15, -45.24, f"{w0:.2f} m", -54.25)
    b = panel(830, 1360, 740, 410, 0, -32.35, 39.50)
    campus(b, True)
    dimension(b, p1, p2, 3.29, -26.45, f"{w1:.2f} m")
    dimension(b, p3, p4, 3.29, -38.1, f"{w2:.2f} m")
    text(b, -12.95, -25.22, "人行横道", 22, INK, True, halo=WALK)
    line(b, [(-12.95, -26.21), (-12.95, -29.88)], INK, 1.6, 20)
    dot(b, -12.95, -29.88, 0.15, INK, 20)
    text(b, 0, -23.42, "主入口", 23, INK, True, halo=WALK)
    e = panel(1594, 1360, 740, 410, 39.65, -8.71, 52.70)
    campus(e, True)
    text(e, 25.1, -3.2, "门诊综合楼", 27, "white", True)
    text(e, 53.13, 1.7, "设备用房", 26, "white", True)
    dimension(e, p5, p6, 48.18, -9, f"{w3:.2f} m")
    line(e, [(42.72, -9), (44.44, -9)], INK, 1.8, 21)
    for y, X in [(0.45, 44.55), (-17.92, 49.4)]:
        line(e, [(41.31, y), (X, y)], PAPER, 4, 21)
        line(e, [(41.31, y), (X, y)], INK, 1.5, 22)
        dot(e, 41.31, y, 0.16, INK, 23)
        text(e, X + 0.61, y, "连廊", 22, INK, True, "left", halo=PAPER)
    line(page, [(66, 1852), (2334, 1852)], "#bacac5", 1.7)
    text(
        page,
        66,
        1883,
        "图源   广州市规划和自然资源局   /   穗规划资源核实〔2024〕2638 号总平面示意图",
        23,
        SUB,
        False,
        "left",
    )
    text(
        page,
        2334,
        1883,
        "尺寸由模型量取。标线、道闸及校道局部为示意，不作导航或验收依据。",
        23,
        SUB,
        False,
        "right",
    )
    path = ROOT / "out" / "renders" / "guide.png"
    path.parent.mkdir(exist_ok=True)
    fig.savefig(
        path,
        dpi=180,
        facecolor=fig.get_facecolor(),
        metadata={
            "Title": "华南农业大学医院 · 院区道路复核图",
            "Source": "https://ghzyj.gz.gov.cn/attachment/7/7665/7665678/9874203.pdf",
        },
    )
    plt.close(fig)
    print(path)


if __name__ == "__main__":
    draw()
