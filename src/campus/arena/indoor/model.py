# SPDX-License-Identifier: GPL-3.0-only
"""A single source for the Blender mesh and the WebGL client."""
import argparse
import json
from pathlib import Path
from kit import PALETTE, Parts, clean, common_library
from aquatics import swimming, small_pool, swim_parts
from activities import skatepark, classes, studio, coffee, inventory
from bowl import bowl
from courts import equipment
from training import lobby, practice, shuttles, paddles, rackets
from circulation import connect


def rooms():
    # origin is relative to the exterior's local zero, before the R74 terrain lift.
    # rectangle bounds are for the centre of a walking visitor, not the outer walls.
    return [
        ("main", "竞赛馆", "1F", "MAIN", [150, -547.9, .08, 0], bowl,
         [-19.85, -9.29, 34.6, 9.05], [-16.6, -6.77, 1.68],
         [[-25.39, -20.25, 10.93], [3.1, 1.43, 3.46]],
         [[-.5, 9.15, 1.72], [5.8, -1.69, 1.85]], ["basketball", "volleyball"],
         "东侧舞台，西、南、北三面布置看台，檐口按实景只写馆名。切换到教学模式，活动座椅收起，布置四片排球场。"),
        ("hoops", "篮球训练馆", "1F", "MAIN", [204.55, -543.67, .08, 0], practice,
         [-7.46, -31.5, 7.46, 31.51], [-6.52, -28.82, 1.68],
         [[6.48, -32.24, 6.35], [-1.55, -11.97, 2.28]],
         [[-7.04, 2.5, 1.72], [.08, 11.6, 1.61]], ["basketball"],
         "一层平面在主场东侧画有两片篮球训练场。墙面、器械和窗格采用可替换的训练馆构件。"),
        ("bird", "羽毛球训练馆", "4F", "MAIN", [204.55, -543.67, 11.47, 0], shuttles,
         [-7.66, -32.76, 7.66, 32.8], [-7.1, -9.1, 1.68],
         [[-7.35, -16.37, 4.46], [1.17, -3.55, 1.14]],
         [[7.18, 3.36, 1.68], [-.33, 8.37, 1.51]], ["badminton"],
         "四层平面图将羽毛球训练馆标在篮球训练馆上方，并画有 7 片球场。间距按开间估排。"),
        ("net", "下层网球馆", "B1", "EAST", [262.16, -526.12, -4.87, 0], rackets,
         [-20.12, -18.6, 20.12, 18.6], [-18.2, -12.1, 1.68],
         [[-20.2, -17.53, 6.73], [-5.76, .52, 2.05]],
         [[4.71, 13.14, 1.69], [13.4, -1.9, 1.71]], ["tennis"],
         "负一层两片网球场，上空贯通至一层。二层另设两片。分隔网和面层颜色按游戏需要估配。"),
        ("upper", "上层网球馆", "2F", "EAST", [262.16, -526.12, 6.13, 0], rackets,
         [-20.12, -18.6, 20.12, 18.6], [18.56, -15.23, 1.68],
         [[20.08, -17.5, 7.22], [2.6, .5, 1.8]],
         [[10.86, -18.32, 1.74], [10.86, .39, 1.64]], ["tennis"],
         "二层平面标注两片网球场，三、四层平面标注网球场上空。按剖面分两层设置，层高为图上估计。"),
        ("table", "多功能训练室", "1F", "EAST", [231.23, -528.41, .08, 0], paddles,
         [-6.61, -13.46, 6.61, 12.78], [-.25, -11.52, 1.68],
         [[6.36, -12.97, 3.56], [-1.29, -1.05, .97]],
         [[-6.14, 2.57, 1.65], [-1.7, -1.98, .99]], ["table-tennis"],
         "东馆平面仅标注训练馆。这里可摆放六张活动球台，是游戏布场，未核实固定乒乓球馆。"),
        ("pool", "标准游泳池", "B1", "POOL", [-16.88, -522.21, -4.81, 0], swimming,
         [-28.23, -15.75, 28.23, 15.24], [-23.61, -14.52, 1.68],
         [[27.76, -15.38, 2.36], [-4.67, 1.23, 4.37]],
         [[5.25, -15.59, 1.66], [-3.27, 1.26, 3.15]], ["swim50"],
         "西馆负一层的 50 米标准池，10 道。实景照片可见 1–10 号出发台、彩色泳道和两端旗绳；水深待实测。"),
        ("short", "游泳训练池", "B1", "POOL", [20.34, -538.86, -4.81, 90], small_pool,
         [-14.14, -7.25, 14.14, 7.25], [-11.3, -6.65, 1.68],
         [[-14.59, -6.96, 3.36], [1.5, .36, 1.94]],
         [[13.84, 6.61, 1.66], [-2.43, -2.54, 1.18]], ["swim25"],
         "25 米训练池位于标准池以东，长轴转向南北。平面图画有 6 条泳道，池宽按图取 12.5 米；深度和室内色彩待实测。"),
        ("lobby", "北侧门厅", "1F", "MAIN", [154.5, -522.16, .101, 0], lobby,
         [-25.15, -5.22, 25.15, 4.77], [-6.4, 3.87, 1.68],
         [[-20.94, 4.71, 1.75], [-3.56, -2.61, 2.38]],
         [[8.44, 4.62, 1.68], [-.81, -4.03, 2.31]], [],
         "校内人流由北侧一层进入，西侧二层平台服务观众。这里示意北侧接待与休息空间，门牌和服务台为推定布置。"),
        ("skate", "树伞广场", "1F", "PLAZA", [42, -513, .138, 0], skatepark,
         [-7.71,-2.31,7.71,2.31], [-7.12,-1.789,1.68],
         [[94.2,167,113.5], [53.8,-24.4,3.41]], [[-8.35,-2.11,1.446], [4.87,.03,2.19]],
         ["skateboard"], "广场位于游泳馆和竞赛馆之间。保留原模型的 20 组树伞，按一层平面及实景补上室外滑板池。弧面、铺色和花池为估建。"),
        ("gym", "体能训练室", "2F", "EAST", [231.23, -528.41, 6.13, 0], studio,
         [-6.46,-13.16,6.46,11], [.02,3.13,1.68],
         [[6.55,-12.93,3.831], [-.71,1.61,1.14]], [[-5.95,2.36,1.67],[.64,11.81,2.341]],
         ["cycle","climb"], "设计说明把攀岩场、健身房列在主要步行流线旁，平面图未标注具体房间。二层训练用房内的单车、跑步机和横移抱石墙为组合示例，实际位置和器材尚待核验。"),
        ("class", "综合教学室", "4F", "EAST", [231.23, -528.41, 14.92, 0], classes,
         [-6.43,-13.16,6.43,12.58], [-.09,-12.35,1.68],
         [[6.36,-12.92,3.38],[-1.18,-.08,1.08]], [[-5.87,2.57,1.67],[-1.56,-1.99,1.02]],
         ["billiards","yoga","aerobics","wushu","taekwondo","shuttle"],
         "四层平面图标有训练馆。这里参考早期任务书，用同一间房轮换台球、瑜伽、健美操、武术、跆拳道和体测小游戏。未证实为现有固定设施。"),
        ("cafe", "泳馆休闲吧", "B1", "POOL", [-51.66,-513.6,-4.8,0], coffee,
         [-2.99,-8.55,3,8.54], [-.176,-7.59,1.68],
         [[-2.81,-8.277,2.328], [.46,1.853,1.452]], [[.076,8.53,1.68],[-.304,-3.18,1.529]], [],
         "设计说明提到游泳馆门厅的咖啡及休闲空间。按负一层西侧对外门厅的方位示意，家具、货架和门牌为可复用的游戏陈设。"),
    ]


def build(web=False):
    library = common_library(web)
    equipment(library, web)
    swim_parts(library, web)
    inventory(library, web)
    out = {}
    for key, name, level, wing, origin, builder, walk, spawn, hero, floor, sports, note in rooms():
        c = Parts(key, web)
        builder(c)
        out[key] = dict(name=name, level=level, wing=wing, origin=origin, walk=walk, spawn=spawn,
                        views=[hero, floor], sports=sports, note=note, layers=c.layers)
        if key=="class":
            out[key]["variants"] = {"billiards":"tables","yoga":"mats","aerobics":"floor",
                                    "wushu":"tatami","taekwondo":"tatami","shuttle":"run"}
    route=connect(out, web)
    return clean(dict(version=2, unit="m", axis="ENU", edition="web" if web else "hd", route=route,
                      palette=PALETTE, library={k: c.layers["building"] for k, c in library.items()},
                      rooms=out))


def summary(data):
    rooms = data["rooms"]
    records = [p for r in rooms.values() for group in r["layers"].values() for p in group]
    uses = [p[2] for p in records if p[0]=="@"]
    seats = [p for p in uses if p.startswith("seat.")]
    assert len(seats)==7570, len(seats)
    assert not set(uses)-data["library"].keys()
    return dict(edition=data["edition"], spaces=len(rooms), records=len(records), instances=len(uses),
                decks=len(data["route"]["decks"]), flights=len(data["route"]["stairs"]),
                prototypes=len(data["library"]), seats=len(seats))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--web", action="store_true")
    parser.add_argument("--out", type=Path)
    a = parser.parse_args()
    model = build(a.web)
    print(summary(model))
    if a.out:
        a.out.write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":"), allow_nan=False),
                         encoding="utf8")
