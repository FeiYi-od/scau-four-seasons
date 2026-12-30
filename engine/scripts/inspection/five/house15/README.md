# 十五号楼 · LS-013

游戏外装来自 [#88 建模源](../../../../../models/house15/README.md) 及其引用的 [几何函数](../../../../../models/house14/geometry.py)。原稿的层高、南立面和屋面细部含推定值。游戏保留东西两扇闭合门，适用范围至门前平台。屋顶和雨棚有独立支撑，未提供楼内通道。旧楼、原门阶与硬化层的替换范围见 [退役清单](../retire/house15.json)。

## 空间和来源

- 地块 `campus.plot.383469181`，楼体 `district.house15`，西门对面慢行带落点 `district.house15.arrival`。模型以米计，局部顶点已含 [原装配矩阵](../../../../../models/house15/assembly.json) 的朝向，按 `site.json` 的 `p` 平移一次。地面、路网、路灯和树都沿用现场。
- 刚性基准取东门槛，游戏高度 −2.02 米。西门槛 −3.76 米。两侧首级踏步沿整个前缘各取 101 个控制点，同时检查游戏地表和可见铺装。散水在门阶处断开，按纵向最多 24 厘米、横向 7 点取样，底边嵌入较低地表 14 厘米。北面五扇低窗的窗台和开口下缘同步抬高 6 厘米，窗头、楼梯间窗和主体保持原高。
- `house15.glb.gz` 的 7 个绘制批次通过 `extras.sourceSpans` 关联 199 组建模部件与散水顶面、侧边。单个构件沿用 `ls013.<名称>.<材质>`，保留门牌、格栅和窗框细节，无原始影像贴图。GPL-3.0-only，底图 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。

## 复建与复测

在 `engine/` 运行。使用项目 Python 几何环境、Node 及现有依赖。先将 `OUT` 指向空的临时目录。在本机五山任务中用 `kw-wushan-task` 包住整批流程，取 `OUT="$WUSHAN_SCRATCH"`。采样须保留 `--authoring`，使用现役游戏的路肩与坡面。

```sh
set -eu
: "${OUT:?}"
node --import tsx scripts/inspection/sitefit/capture.ts "$OUT/survey" -762 76 -700 104 .25 --authoring
python3 -IB scripts/inspection/five/house15/build.py "$OUT/survey" "$OUT/result"
python3 -IB scripts/inspection/five/house15/check.py "$OUT/result"
```

复核后取 `result/` 中同路径的 GLB 与 `site.json`，交由 [Five 公共装配](../install.py) 一并登记来源、退役旧层和生成支撑。装配完成后执行以下两条检查。

```sh
python3 -IB scripts/inspection/five/house15/check.py
node --import tsx scripts/inspection/five/house15/verify.mjs
```

第一条核对压缩包中的索引范围、六扇低窗的外露窗台和滴水边、厘米量化后的接触面，以及踏步、雨棚和屋顶的 10 对可见面和支撑面。第二条检查导航、落点、关门阻挡和 26 次双向实走，覆盖道路连接、两侧各三条门阶路线、两处雨棚、主屋面纵横向与两翼。每次只在起点放置角色，全程检查落地、阻挡与异常位移。
