# 泰山东实与西亚兴安 · 校园装配试验

本包在同一校园中安装东区实验楼和泰山宿舍 13 栋西端超市。搭配五山引擎地图分支使用。测试路径直接从路面开始，楼内不切换地图。室内只复现原稿建过的范围。423 和商店商品布局包含原作者推定。超市依据 2022 年照片，不能用作现状导航。原稿和代码来源见 `content/campus/CREDITS.md`、`docs/room-sources.md`、`docs/r79-blender.md`、`docs/eastlab-signs.md`、`scripts/inspection/ts13/README.md`。

## 用已生成的独立包

在已安装依赖的 `engine/` 目录运行，`PACK` 指向解压后含 manifest.json 的目录。以下步骤只创建新目录，不修改现有地图。安装包只包含两个室内项目和必要的局部裁撤记录，不含建筑组和岸线的独立更新。它可以挂接在同一 WSP 与接触库的任意已验证组合上。校验失败时不要继续构建。

```sh
OUT="$PWD/local/map-integration/trial"
node --import tsx scripts/inspection/eastlab/bundle.ts mount "$PACK" "$OUT"
(cd "$OUT" && node scripts/build.mjs --map=campus)
node --import tsx scripts/inspection/eastlab/walk.ts "$OUT" --assembled
node scripts/inspection/eastlab/screens.mjs "$OUT" campus
node scripts/inspection/eastlab/open.mjs "$OUT"
```

最后一项离线实测在输出目录生成三个入口。可以直接打开 `东实南院.html`、`东实423.html` 或 `西亚兴安.html`，也可打开 `dist/worlds/campus/五山引擎.html`。链接末尾可加 `#east.south`、`#east.door`、`#east.room`、`#campus.ts13`、`#ts13.entry` 或 `#ts13.aisle`，也能在游戏内旅行。默认为校园原出生点。要撤销只需切回原构建。未替换正式校园存档。试装版本需独立存档。

## 从源重建

1. 按 `docs/r79-blender.md` 和 `docs/eastlab-signs.md` 提取东实、主梯和原作文字，令 `LAB` 指向含这三组 .bin 与 .json 的目录。R60 的 `day60/lab` 记作 `R60`。Python 3.11 以上及 NumPy。按同级 ts13 的 README 生成超市 `SHOP` 预览，保留 source.json。
2. 执行下面的 model.py 和 assemble.py。按 `docs/map-geometry.md` 生成 lab-signed.json、lab-contact.json，令 `PROOF` 指向这两份证据。stage.ts 最后可选传建筑团队准备的独立候选目录，要求含 atlas.json 和 architecture.bin.gz，且基础地图还未载入该层。部门版本合并进基图之后省略该参数。
3. 所有模型、入口和支撑随同一个施工版本构建。不要把两个 GLB 直接挂在既有外立面上。生成后按上面三项实测命令回归。复查 snapshot 中的屏幕中央是否仍被门框或投影幕遮挡。

```sh
python3 -B scripts/inspection/eastlab/model.py "$LAB" "$STUDY"
python3 -B scripts/inspection/eastlab/assemble.py "$R60" "$STUDY"
node --import tsx scripts/inspection/eastlab/stage.ts "$STUDY" "$PROOF" "$SHOP" "$OUT"
(cd "$OUT" && node scripts/build.mjs --map=campus)
node --import tsx scripts/inspection/eastlab/bundle.ts pack "$OUT" "$NEW_PACK"
```

## 验收口径

- 东实采用刚性楼层基准。原工程两条路线分别经三阶和坡道步行到 423，再按原路径下楼返院。只在起点定位，途中检查玩家落脚、进度、楼层和异常恢复。屋面支撑与楼梯连续性分开记录。楼梯原稿只通到六层，未开凿屋顶出口，电梯无载客动作。
- 只移除有证据的原东实外壳三角和接触面，安装完整新屋面时一并退役同名旧屋面附加层。超市只改现场低位地形、阶梯和入口。楼上宿舍保留。原网格的渲染面序保持不变。实际碰撞、拾取和原始 WSP 面可由 geometry 和 components 复查。
- 423 的 48 席保留作者位置，书包占用 20 号位。没有把靠桌椅子强行掉头来通过起坐。超市大多数钢椅和机房座位仍缺正向起身空间。未建楼层及房间、商品交互、动态梯厢不在本批。手机截图采用 Chromium 横屏触控模拟。
- 当前只做内容验收。完整 GLB 随校园启动载入，静态碰撞仍有较大成本。量产前需要分块按距离加载、端上预算和存档兼容实测。

## 恢复门头和复核退台

超市门头可以从同次抽取保留的 RAW 重建。程序核对英文和中文原字形、遮罩与地图的几何来源。碰撞与商品分区不依赖这块牌。建筑包本身已有低翼屋面时优先用原包，无需重复装配。下列示例适用于尚未补齐低翼的建筑试装版。没有单独建筑候选时省略 ARCH。所有输出必须是新目录。

```sh
python3 -B scripts/inspection/ts13/banner.py "$RAW" "$SIGN"
node --import tsx scripts/inspection/ts13/banner.ts "$SIGN"
node --import tsx scripts/inspection/eastlab/stage.ts "$STUDY" "$PROOF" "$SHOP" "$PRE" "$ARCH" --banner "$SIGN"
node --import tsx scripts/inspection/terraces/build.ts "$WINGS" "$PRE"
node --import tsx scripts/inspection/eastlab/stage.ts "$STUDY" "$PROOF" "$SHOP" "$OUT" "$ARCH" --banner "$SIGN" --terraces "$WINGS"
```

装配时再用当前建筑层解码原三角，逐字节比对低翼数据。位置、高度、已有楼面支撑或上游变化后需重跑。只在当前可见的实面上增加支撑，这一步不会修复原始网格裂口或凭空建造楼梯。打包时自动带入门头，排除试装建筑层和退台层。

## 汇总同版检查

先运行上述构建、walk、screens、open 四步，再执行下列命令。STAGES、PINNED_REPO 和 RIGID 采用 docs/map-geometry.md 的双版本对照目录、原始仓与刚性对照 JSON。检查结果写在 OUT 的 review.json。报告保留每个样本坐标、图像摘要和能回溯的组件 ID。没有较宽上表面的采样柱不计入高度对齐。楼顶有支撑不代表玩家能从楼道走上去。

```sh
node --import tsx scripts/inspection/map-geometry-audit.ts "$OUT" > "$OUT/columns.json"
node --import tsx scripts/inspection/map-geometry-glazing.ts "$STAGES" "$PINNED_REPO" "$RIGID" "$OUT" --issues > "$OUT/windows.json"
node --import tsx scripts/inspection/eastlab/review.ts "$OUT" "$OUT/columns.json" "$OUT/windows.json"
```
