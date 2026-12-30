<!-- SPDX-License-Identifier: GPL-3.0-only -->
# 泰山 · 飘香路北门管控口

[Fnw-quqi 提交的 #73 原件](../../../../../src/districts/taishan/piaoxiang_north_gate/README.md)来自 `b3350f52`，取件修订为 `593905f7`。沿用 GPL-3.0-only、[Noto 与 Inter 字体说明](../../../../../src/districts/taishan/piaoxiang_north_gate/OFL-Noto.txt)及 © OpenStreetMap contributors，ODbL 1.0。游戏包只包含重新生成的几何、顶点色和贴图，不分发照片、字体或母工程。

## 范围和接口

游戏实体为 `district.piaoxiang73`，旅行点为 `district.piaoxiang73.arrival`。游戏世界以米计，东、上、南为正。Blender 的 `(X, Y, Z)` 在现役场景中对应 `(X, Z - 6.13, -Y)`。模型顶点在锚点 `[1393,-20,340]` 的局部空间，运行时只平移一次。其余坐标、支撑和障碍均以世界坐标记录。旅行点在双蓝牌北侧，北接既有路口，避开西侧导视牌对第三人称相机的遮挡。

- 复建东侧门扇和岗亭、西侧执勤棚与刷卡闸、南延通道和东侧出口。8 个绘制批次的 `sourceSpans` 对应 229 段，稳定键由原件名和表面类型产生，`sourceNames` 保留原件名。标牌、砖面、混凝土、围挡、围网复用作者的字形、UV 和程序纹理。小管件保留中心线并减少圆周段数，使用 glTF 面法线。
- 场坪 B01 只取桩号 -3 至 56 米，保留北侧原车道和南弯原楼。不导入独立参考地面、占位植被和南弯以外的 E08 大棚、板房及对应 14 号牌。按现役 `ba662bf912c9` 的道路和可见面测量，中线与西侧交接原高差约 21–24 厘米。主体刚性调低 18 厘米，铺面高于原路面约 3–6 厘米。西侧过街坡口 `(1388.34,352.80)` 的原草坡突出 6.2 厘米，按局部剖面收坡，保留坡端和路缘。实装前重测此处 8,046 点、车道 12,455 点。
- 游戏内 C04、D07 道闸常开，D06 中间两台机箱各退 18 厘米，留出约 83 厘米的人行口。此为游戏通行适配，未接入读卡或升降玩法。后雨棚按屋脊折面支撑，东侧 E06 按斜顶波峰取样，仅西墙、北山墙和东立柱阻挡。
- 为保留旧路 `188244784.0` 与 `603105946.0` 在 `(1392.97,337.76)` 的交点，双蓝牌、分流栏杆、水马与黑黄岛 C05–C09 整组东移 0.75 米。西支沿旧路穿过执勤棚北侧，D04 白靠板和底座转到棚北。D01 原稿为连续围网，游戏内仅拆去桩号 14 至 17 米两柱之间的三道横梁和两块网片，保留原立柱、其余栏跨和砖台。这个开口是为兼容游戏旧路所作的取舍，未作为实地出入口认定。复测覆盖南北各 2 米支臂及向西至 `(1385.45,337.81)` 的整段原路，含砖台两侧路缘。
- 退役位于通道内的两盏烘焙路灯，主块 `7b31b99dc4c3da37` 的 42、45 以及对应底脚与灯头。保留南转角第三盏灯和同页相邻面。6 株占道树保留原树号与冠幅，15694 移至东侧草地，7880、3819、7881、15695、11389 移到 B05 的 5 个原树池。使用同批 `install.py` 统一签名、登记和挂载。

## 复建与核查

在 `engine/` 运行，先提供独立空的 `WUSHAN_SCRATCH`、Blender 5.2.2 的可执行路径 `BLENDER` 和同版 `datafiles/fonts` 目录 `FONTS`。生成版本为 Python 3.12.14、NumPy 2.5.5、Pillow 13.0.0。先生成图再启动 Blender，以便作者的导视牌根据图集比例取 UV。`face-order.json` 只保存两处端柱、监控箱、风扇、闸机的倒角和端盖面序，消除 BMesh 每次运行的枚举差异。每行记录批次内的首面偏移和三角形排序号，键为保留绕序的三个局部顶点的 float32 小端字节，不含坐标或网格。更换原件时同步审查面序。验证命令不会修改现役装配。

```sh
set -eu
d=scripts/inspection/five/piaoxiang73
t="${WUSHAN_SCRATCH:?}/north"
mkdir "$t"
python3 -IB "$d/paint.py" "$t" "$FONTS"
"$BLENDER" --factory-startup --disable-autoexec -b -t 2 --python-exit-code 1 -P "$d/extract.py" -- "$t"
python3 -IB "$d/bake.py" "$t" "$t"
python3 -IB "$d/verify.py" --site "$t/site.json" --model "$t/piaoxiang73.glb.gz"
cmp "$t/site.json" "$d/site.json"
cmp "$t/piaoxiang73.glb.gz" public/models/piaoxiang73.glb.gz
```

局部对照直接读取装配前的地面调查。对照数据需来自同一地形版本，坐标顺序为西、北、东、南。

```sh
node --import tsx scripts/inspection/sitefit/capture.ts "$WUSHAN_SCRATCH/survey" 1360 300 1424 408 .25 --authoring
python3 -IB "$d/verify.py" --survey "$WUSHAN_SCRATCH/survey"
```

整包装配后执行 `node --import tsx scripts/inspection/five/piaoxiang73/walk.ts`。从旅行点起步，逐段往返北侧道路、西通道、机动车道、东出口和雨棚中间闸口，检查世界、树号、地面支撑与步幅。此处的机动车道测试使用步行控制器，车辆应另行试驾。东出口应沿入口往北到 z=327.32 绕过 E01 护栏的北端，勿从双蓝牌前横穿护栏。
