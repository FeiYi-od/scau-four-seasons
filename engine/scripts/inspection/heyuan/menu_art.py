# SPDX-License-Identifier: GPL-3.0-only
"""荷园的餐牌图文分层。图集只供菜品与装饰取样，菜名使用中文网格。"""

import posters
from common import box, label, mat, rod

# 02:35–02:40. The foreground rice stand hides the middle of the red title.
ROWS = (
    ("烧腊", "大众美食", "热煲菜", "汤品", "热拌菜", "卤味猪脚"),
    ("营养套餐", "湘粤小炒", "小份菜", "黑椒牛扒饭", "粉面炒翻天", "煲仔饭"),
    ("梅县腌面", "笼仔饭", "铁板饭", "网红月亮馍", "自助酸菜鱼"),
    ("麻辣香锅", "自助炒饭"),
)


def paper():
    return mat("印品 · 透光白膜", "#ffffff", 0.64, glow=0.44)


def caption(name, text, x, y, z, w, h, ink):
    label(name + " · " + text, text, (x, y, z), w, h, ink, 0.0006)


def stair_board():
    ink = mat("菜名 · 石墨黑", "#201e20", 0.56, glow=0.13)
    red = mat("餐牌 · 招牌红", "#d61e32", 0.52, glow=0.19)
    # The board and the individual images have the same paper and backlight.
    # Leave a few millimetres between layers to keep depth precision in GLB.
    box("二楼餐牌印刷底", (0, 19.439, 4.95), (3.734, 0.002, 2.919), paper())
    index = 0
    for row, (line, z) in enumerate(zip(ROWS, (6.108, 5.441, 4.751, 4.024))):
        for i, name in enumerate(line):
            if row == 3:
                x = (0.585, 1.267)[i]
            else:
                x = (i - (len(line) - 1) / 2) * (0.564 if row < 2 else 0.675)
            size = 0.47 if row < 2 else 0.518
            posters.place(
                f"dish{index}", (x, 19.435, z), size, 0.399 if row < 2 else 0.407
            )
            caption(
                "楼梯餐牌",
                name,
                x,
                19.431,
                z - 0.278,
                len(name) * 0.086 if row < 2 else len(name) * 0.092,
                0.079 if row < 2 else 0.084,
                ink,
            )
            index += 1
    # Title centre is occluded in the clip. Leave it behind the stand.
    caption("推荐抬头", "二楼", -1.368, 19.431, 3.917, 0.495, 0.223, red)
    caption("推荐抬头", "推荐", -0.108, 19.431, 3.917, 0.515, 0.223, red)
    posters.place("lily", (-1.681, 19.435, 3.747), 0.354, 0.461)
    posters.place("reed", (1.676, 19.435, 3.972), 0.352, 0.624)


def rice_stand():
    wine = mat("米线立牌 · 绛红", "#692622", 0.46, glow=0.14)
    red = mat("米线立牌 · 朱红", "#c21d29", 0.47, glow=0.15)
    ivory = mat("米线立牌 · 米纸", "#f9ebda", 0.63, noise=0.026, glow=0.11)
    gold = mat("米线立牌 · 金色线", "#b8924d", 0.36, 0.35)
    x = -0.725
    box("小锅米线海报纸", (x, 19.217, 3.218), (0.695, 0.002, 1.607), ivory)
    for offset in (-0.333, 0.333):
        box("印金边线", (x + offset, 19.215, 3.218), (0.003, 0.001, 1.585), gold)
        for z in (2.438, 3.998):
            rod(
                "展架铆钉",
                (x + offset, 19.213, z),
                (x + offset, 19.207, z),
                0.006,
                gold,
                12,
            )
    posters.place("potRice", (x, 19.213, 3.012), 0.676, 0.79)
    for text, z, w, h, color in (
        ("荷园二楼20号窗口", 3.923, 0.590, 0.066, wine),
        ("最新推出", 3.79, 0.539, 0.112, red),
        ("云南小锅米线", 3.643, 0.608, 0.084, wine),
        ("现煮现吃  鲜香入味", 3.539, 0.52, 0.048, wine),
        ("热汤现煮  一碗过瘾", 2.52, 0.624, 0.064, wine),
    ):
        caption("米线立牌", text, x, 19.210, z, w, h, color)
    for z in (3.857, 3.449, 2.59):
        box("立牌分隔金线", (x, 19.213, z), (0.631, 0.001, 0.003), gold)


def drink_bar(f, p):
    def art(key, x, z, w, h, y=-0.05):
        posters.place(key, f.p(x, y, z), w, h, angle=f.angle)

    black = mat("饮品灯箱 · 墨", "#271d1b", 0.56)
    ruby = mat("饮品灯箱 · 玫红", "#be2042", 0.54, glow=0.11)
    mango = mat("炸鸡牌 · 藤黄", "#ffb732", 0.56, glow=0.18)
    for z in (2.225, 2.775):
        f.b("饮品灯箱软膜", 0, -0.045, z, 7.086, 0.002, 0.513, paper())
    art("tea", -2.938, 2.775, 1.155, 0.494)
    art("heart", 1.247, 2.775, 0.588, 0.358)
    art("orange", 2.799, 2.775, 1.43, 0.494)
    f.sign("新 起 點", -0.421, -0.054, 2.773, 1.694, 0.361, black)
    for i, t in enumerate("水果奶茶"):
        x = -2.159 + i * 0.212
        f.dot(x, -0.052, 2.843, 0.105, 0.105, ruby, 48)
        f.sign(t, x, -0.055, 2.843, 0.144, 0.137, paper())
    art("juices", -2.42, 2.224, 2.148, 0.477)
    art("juices", -0.15, 2.224, 2.148, 0.477)
    art("heart", 1.764, 2.217, 0.539, 0.335)
    art("orange", 1.176, 2.223, 0.485, 0.34)
    f.sign("新起點", 2.862, -0.054, 2.315, 0.672, 0.15, black)
    f.sign("水果奶茶", 2.862, -0.054, 2.127, 0.55, 0.112, ruby)
    f.b("柠檬茶贴纸", -1.72, 0.012, 1.73, 1.38, 0.008, 0.35, paper())
    art("berry", -2.24, 1.73, 0.333, 0.338, 0.004)
    art("tea", -1.277, 1.73, 0.469, 0.334, 0.004)
    f.sign("手打柠檬茶", -1.824, 0.001, 1.741, 0.475, 0.087, p.green)
    f.b("炸鸡广告黑底", 1.97, 0.012, 1.713, 1.917, 0.01, 0.357, black)
    art("wing", 1.49, 1.713, 0.424, 0.35, 0.003)
    f.sign("炸 鸡", 2.289, 0.001, 1.722, 0.739, 0.236, mango)


def rear_counter(f, p, x):
    """00:33. Two bands of print, with separate metal snap frames."""
    wine = mat("一层粉面 · 胭脂字", "#921f31", 0.58, glow=0.105)
    trim = mat("一层粉面 · 银包边", "#cac9c0", 0.25, 0.76)
    seal = mat("一层粉面 · 压条", "#555052", 0.38, 0.37)
    f.b("粉面灯箱纸", x, -0.119, 2.23, 4.555, 0.004, 0.59, paper())
    for z in (1.925, 2.535):
        f.b("灯片下沿", x, -0.135, z, 4.57, 0.045, 0.025, trim, 0.005)
        f.b("橡胶压缝", x, -0.158, z - 0.011, 4.56, 0.012, 0.006, seal)
    for i in range(5):
        u = x + (i - 2) * 1.139
        if x < -8 or i in (0, 4):
            f.b("压框", u, -0.134, 2.23, 0.018, 0.044, 0.594, trim, 0.003)
    if x > -8:
        f.sign("精 品 自 选", x - 0.61, -0.129, 2.225, 2.57, 0.365, wine)
        for i, idx in enumerate((1, 8, 9, 2, 4, 7)):
            posters.place(
                f"dish{idx}",
                f.p(x + 0.948 + 0.45 * (i % 3), -0.128, 2.101 + 0.264 * (i // 3)),
                0.376,
                0.243,
            )
        return
    for i, (title, small, poster) in enumerate(
        zip(
            ("肠粉", "汤粉面", "重庆小面", "鲜肉云吞"),
            ("dish19", "soupNoodle", None, "wonton"),
            ("steamRice", "clearSoup", "chiliOil", "dumplingSoup"),
        )
    ):
        u = x + (i - 1.5) * 1.139
        f.b("粉面海报背板", u, -0.078, 2.975, 1.134, 0.082, 0.841, trim, 0.008)
        posters.place(poster, f.p(u, -0.126, 2.975), 1.103, 0.791)
        if small:
            side = 1 if i == 1 else -1
            posters.place(small, f.p(u + side * 0.33, -0.129, 2.23), 0.391, 0.358)
            if i == 3:
                f.sign(title, u + 0.196, -0.133, 2.367, 0.666, 0.155, wine)
                f.sign("老麻抄手", u + 0.196, -0.133, 2.103, 0.655, 0.154, wine)
            else:
                f.sign(
                    title,
                    u - side * 0.197,
                    -0.133,
                    2.23,
                    0.52 if i == 0 else 0.644,
                    0.231,
                    wine,
                )
        else:
            f.sign(title, u, -0.133, 2.23, 0.949, 0.241, wine)
    for i in range(5):
        f.b(
            "上排铝框立边",
            x + (i - 2) * 1.139,
            -0.135,
            2.974,
            0.018,
            0.041,
            0.867,
            trim,
            0.003,
        )
    for z in (2.564, 3.388):
        f.b("上排铝框横边", x, -0.136, z, 4.57, 0.044, 0.024, trim, 0.003)
