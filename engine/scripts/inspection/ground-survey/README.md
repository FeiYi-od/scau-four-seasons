# 校园地表复测

在 `engine` 下用本机构建页面运行。可以只列出要复查的机位。去掉名称会顺序采集 42 个旅行点和 7 个近景，用同一个浏览器页面。另开报告目录加 `--touch` 做横屏触控视口复测。默认不访问外网。

```sh
S=scripts/inspection/ground-survey
node "$S/run.mjs" "$S/views.json" "$WUSHAN_URL" local/ground-desktop --sources xy.fan hs.right campus.southwest-gate
node "$S/run.mjs" "$S/views.json" "$WUSHAN_URL" local/ground-touch --touch north-block avenue red campus.north-link
```

机位行依次为名称、实际旅行点 ID、世界坐标相机位置、目标、垂直视角和小时。新机位应将相机放在人物前方或侧方。报告内的 `pose` 和 `actor` 可用于排查视野遮挡。输出直接读 WebGL 画布，不包含手机、摇杆和网页控件。

- 保留 [flicker.mjs](../flicker.mjs) 的静止复拍、九帧毫米位移、亮度反转计数和可选的 `--sources` 字段。静止帧不一致、模拟时钟改变、资源或渲染异常均使命令失败。
- `wobble.json` 的 `out[机位].ground.peaks` 最多记录画面中下部 8 个高频区域中心。每处留存像素序列与射线最前四层的面号、坐标及材质。前两层都是 45 米内的分区面且射线距离差不足 4 毫米时，`nearPair` 为真。边缘、交叉线和斜视透视仍需对照原始三角面核实。
- `ground.gaps` 在白天画面用亮色筛选，再验证中心直达天空、两侧命中近处地面或桥水面，至少一侧带分区来源。逐点记录原图像素和两侧射线。每个视角最多追查 16 个候选区域，保留 5 处。窄缝、暗缝、下层仍有地面或树荫遮挡的开口可能漏检。桥边护栏和正常落差也可能命中，需要看图并回查几何。
- 每张同名 PNG 对应未位移的中间帧。比较修改前后时保持世界、机位、顺序和视口一致。总量 `ratings[2]` 也会统计远楼窗框、树叶和其他正常运动边缘，不能单独据此判断地面。

## 带来源的饰面

`node --import tsx scripts/inspection/ground-survey/inlays.ts --check` 从本机当前 WSP、场地饰面和路床复测。传入一个尚不存在的 JSON 文件路径代替 `--check` 可导出供比对的索引。原始几何、路床、接触网格和存档均不重写。派生文件为 [inlays.json](../../../src/view/grounds/inlays.json)，校验命令为 `node --import tsx --test tests/map-inlays.test.ts`。

- 西园饭堂湖侧室外大台阶。按 [architecture.js](../../../../models/xiyuan/architecture.js) 的 33 级扇形台阶核对，每级 3 条横纹、79 条纵缝及立缝、1 个包边盒。分别取实装踏面最高宽边和立面法线，恢复距表面 1、1.4 毫米的线条。落在 2 毫米格的细部取最小可表达的正间距。24 毫米高包边按同一台阶前沿统一三级精度的坐标，保留原石材、颜色和台阶高度。
- 华山宿舍圆弧门台。按 [architecture.py](../../../../src/districts/huashan/dorm_12_13/architecture.py) 的两层弧形实体复核。贴砖底面与混凝土顶面同在 6.620 米。将 160 个重合内面折回缺失的 80 段外侧立边。顶面保持 6.642 米。运行时仍使用原分区和原面号，拾取可查实际立边。
- 西南门斑马线。沿用 [gate.ts](../roadbed/gate.ts) 的 6 毫米标线厚度，将原 11 条斑马线各顶点贴合 `1b6cd0250ce9248a/8/1090–1091` 两个路面。保留横向位置和跨页归属。
- 教师发展中心东梯。沿 [design.py](../../../../src/campus/design.py) 最低一级花岗岩的端面 `70333494854c8a61/0/199–200`，以原平台墙体 `9b6281fdb8939ffd/11/2027–2030` 的实际转角为界，保留外露的 29 毫米，端面高度仍为 171 毫米。复查相机放在 `[-94.8,4.42,344.5]`，目标 `[-92.94,3.335,353.37]`，垂直视角 52°，游戏时间 14.1 时。沿视线每次进退 1 毫米，横屏 844×390 的 (258,178) 应持续命中 2030 面，原石材正面与墙角之间仍可拾取 199 和 200 面。

所有处理由对应几何和依赖包的签名控制。在地面细分后原地装配，既有贴图、面数和层级保持不变。原材料导出和地面细分规划不套用这一步。对比视角为 `xy.fan xy.middle xy.upper xy.descend hs.front hs.porch hs.right campus.southwest-gate gate.crossing gate.reverse`。触控宽屏还会拍到华山 17 栋侧墙和地面红色饰带，需分开核对来源。

## 启林两桥与车陂涌

[桥面来源](../../campus/crossings.py)为 OSM way 694564812 和 896046315 的中心线及已装配的横断面。桥宽仍采用底图估值 4 米和 7.2 米，护栏、路缘和通行高度沿用现役测样。[地图署名](../../../content/campus/CREDITS.md)沿用原输入。下面的高差都来自游戏场景。

四个桥头已经有带横坡的沥青路面。原有补面从桥头铺到桥尾，跨过了两侧的已有路面，灰色补面与沥青交替露出。相邻路缘比沥青高 3 至 7 毫米，边缘同一平面坐标有两个高度。按 8 条原沥青边的三维端点裁到缺口，宽桥的中心虚线和沥青共用一张网格，继续使用原有路面材质。两桥各一次绘制。落脚测试在行车带内和桥头外各取点，验证补面仅覆盖开口，且与通行高度相差不到 15 毫米。

旧水面为 WSP 墨 3，游戏实际水面为 `campus.water.p960.m577`。两岸坡地、石铺和沥青使用了更密的分割，少了水线至岸缘的立面。沿 X 为 862 至 1230 米的连续水岸，逐条匹配同端点且走向唯一的干岸边。最大横向分割差 159.48 毫米。325 条岸段生成 660 面，继承各自水线来源页、块和面号。水线高于旱地时用现有石砌饰面，低于草坡时保持土坡材质。高低关系翻转的边在交点分片。未移动旧地面、水位、碰撞、树木或导航网格。东弯处原水位仍比岸外支撑高约 3.9 米，石砌侧壁为视觉收口，不新增可站平台。外侧下一段水位陡升约 7 米，不属于这次修补范围。

墨 3 岸缘使用 1 或 2 毫米格。[实际水面](../../../content/campus/hydrology.json)保留 0.1 毫米，还需按前端的单精度顶点核对。小桥东侧两者仅差 0.1 毫米，横屏视角仍能从立面顶端看见天空。编译器先核对水体来源版本，再对每个岸段端点选择同时落在物理水域与渲染水域内的最近格点。立面从上、下两种方向接近水面时分别向接触的一侧量化。650 个端点都复核水域实体、横向距离、接触方向和小于 2 毫米的高差。相邻分块共用较粗的格，不改水面本身。

小桥西岸草坡的水边端点与桥台石面同高，北端低 9 毫米。桥面支撑在共用点上方 2.653 米，此处依据坡岸自身高度补 2 个三角面。三角形沿 9 毫米的竖边细分，保留草坡母面 3 及临水石面 57，移动端复核像素为 (223,128)。

从 `engine` 在独立临时目录内复核。Python 需 NumPy。为 `channel.py` 增加 `--out <未存在文件>` 可导出新索引，默认逐项校验 [channel.json](../../../src/view/grounds/channel.json)。重跑已装配的采样时会跳过原水面继承出的侧壁。

```sh
S=scripts/inspection/ground-survey
node --import tsx scripts/inspection/sitefit/capture.ts "$WUSHAN_SCRATCH/qilin" 850 -720 1247 -204 2 --authoring
python3 -B "$S/channel.py" "$WUSHAN_SCRATCH/qilin"
node --import tsx --test tests/map-channel.test.ts
QA_OUT="$WUSHAN_SCRATCH/walk" node --import tsx scripts/qa/pathing.ts \
  north-link:south-link south-link:north-link west-link:east-link east-link:west-link \
  north-link:south-link:blue south-link:north-link:blue west-link:east-link:yellow east-link:west-link:yellow
node "$S/run.mjs" "$S/channel-views.json" "$WUSHAN_URL" local/qilin-desktop --sources --require-closed
node "$S/run.mjs" "$S/channel-views.json" "$WUSHAN_URL" local/qilin-touch --sources --touch --require-closed
```

[13 个机位](channel-views.json)中有 19 条定点射线。机位行可追加第七项，格式为 `[[x,y,page,chunk,sourceFace], ...]`。前两个数为 1344 × 840 画布上的像素坐标，原点在左上，触控测试按垂直视角重投影像素中心。触控发现的裂缝可在面号后附加原画布的宽和高，例如小桥东岸使用 `[225,269,"99b0259b1297729e",0,134,844,390]`。报告保存在 `ground.rays`。启用 `--require-closed` 时，没有定点、仍命中天空或命中其他物体都会报错。只写 `[x,y]` 时，命中天空或校外背景面 `f647a6b352435262/4/0` 均算未封闭。检查背景面自身需要显式指定其源面。自动搜索到的 `north.shore` 左上角桥栏空隙保留真实透空。桥头 `north.deck` 的石铺与沥青 6 毫米共边属于独立陆侧接缝。

## 鄱阳路桥下支流

水域 `campus.water.m304.p276` 的两个湖口和支流使用同一实体。WSP 页 `bbabc238a88025e1` 第 1 块 698、699 面沿岸与草坡之间最大高差为 2.018 米。第 2 块还穿过一处窄步道。沿原支流外侧 30 段草坡和步道边生成 68 面，最大平面分割差 73.41 毫米。两侧湖口有 5 条水面共边在同一水平位置相差 490 毫米，沿原折线向下收边 10 面。原水线、挡墙 691、692、桥体、脚下支撑和道路全部保留。原墙顶高出支流水面约 10 厘米，石砌立面只补到原水线，不另开水道。支流在 Z 为 318 至 324.4 米的区间仍有约 2.64 米的水面高差。

使用上节的脚本和 [11 个视角](tributary-views.json)，桌面和触屏各检查 25 个定点。生成器只使用实装 WSP 地面和现役水域，跳过新增侧边。原墙、桥面和桥下净空由独立的桥体检查复核。

```sh
S=scripts/inspection/ground-survey
node --import tsx scripts/inspection/sitefit/capture.ts "$WUSHAN_SCRATCH/py" -380 278 -320 362 .2 --authoring
python3 -B "$S/channel.py" "$WUSHAN_SCRATCH/py" --poyang
node --import tsx --test tests/map-channel.test.ts
node "$S/run.mjs" "$S/tributary-views.json" "$WUSHAN_URL" local/py-desktop --sources --require-closed
node "$S/run.mjs" "$S/tributary-views.json" "$WUSHAN_URL" local/py-touch --sources --touch --require-closed
```

## 西南门退让广场

[原模型](../../../../src/campus/avenue24.py)将石板顶面放在原土层之上约 138 毫米，板厚 240 毫米。[树池施工](../../../../src/campus/underfoot24.py)挖去了两处石板。保留 711 块实装石板与 [southwest](../../campus/southwest-paving.ts) 已登记的承重面，树池不补板。旧高程下西南角有 22.27 平方米土坡穿过可见石板，接触网格在约 31.63 平方米内高过石板。最高处在 X −696.5969、Z 514.5969，位于两条边的交点，单查顶点会漏掉 788 毫米的高差。

[地形编译](../../../../tools/terrain_survey/southwest.py)对每块板与土坡相交的多边形逐角约束，沿原有草坡修正 38 个源面、同一母面 107 的已有细分顶点和 20 个接触网格点。高度在原材质、原分区上改动，不改变三角形数量、平面坐标、标线或树池。接地修正位于 X −698 至 −692、Z 508 至 520，旧档中的角色与落地物件应以当前脚下承重面为准。石板外南坡仍有一条狭长的原三角面明暗折线。

从已装入新版地形的 `engine` 运行 [步行复测](southwest.ts)。脚本检查 4266 个承重顶点和三个交点附近的位置，从原旅行点出发穿越西南角、上南坡、按原路返回。除起点旅行外全程用正常移动指令。再用 [7 个视角](southwest-views.json) 复核 18 条原先被坡地遮挡的射线能否命中预期的石板面。

```sh
S=scripts/inspection/ground-survey
node --import tsx --test tests/southwest-gate.test.ts
node --import tsx "$S/southwest.ts"
node "$S/run.mjs" "$S/southwest-views.json" "$WUSHAN_URL" local/sw-desktop --sources --require-closed
node "$S/run.mjs" "$S/southwest-views.json" "$WUSHAN_URL" local/sw-touch --sources --touch --require-closed
```

## 教师发展中心西北路口

[原路网](../../../../src/campus/terrain743/roads74.py)中的车行道有路拱，慢行带保留整边。实装页 `9b6281fdb8939ffd` 的第 2 块面 108、109、119 和第 5 块面 203、218 各对两条半长沥青边。中点相差 10.5 至 21.5 毫米。第 203 面两端比沥青高，中间反而低。原有全长共边检查无法识别这组接缝。

[半边检查](../../../../tools/terrain_survey/faculty_edge.py)只登记这五条实机透空的慢行带母面。在同一分块内找两个反向、独占、同材质的路面半边，核对中点、原始编号、分区精度和实际地面。遇到台阶、已有立边、重复表面或不匹配的端点停止。沿用 `groundEdges` 回填高度差，方向反转时仍在相交点切分。保留可见路面、承重和导航。

在本地已装配的客户端用[两个机位](faculty-views.json)查九条曾通向天空的射线。第一个机位从北梯口向西看，第二个机位看西北角石道。远处跨分区接缝另查。

```sh
S=scripts/inspection/ground-survey
node "$S/run.mjs" "$S/faculty-views.json" "$WUSHAN_URL" local/faculty-desktop --sources --require-closed
node "$S/run.mjs" "$S/faculty-views.json" "$WUSHAN_URL" local/faculty-touch --touch --sources --require-closed
```

## 入口铺地与梯脚

[路网底稿](../../../../src/campus/landscape.py)在普通建筑外铺设 1.65 米宽的花岗岩。原草地采样更密，局部穿过石板。[入口修整](../../../../tools/terrain_survey/pavement.py)仅登记教师发展中心东梯、莘园饭堂西侧和 18-1 号楼窄巷三处实测铺面。按分区、母面、材质和顶点签名取回石板，在每个相交多边形的角点求垂直净空，并把落在同一个草地顶点上的改动同步到相邻面。西巷横跨 1 和 2 毫米两种精度，统一使用两侧都能表示的高度。保留入口石材、台阶、承重格网、墙体及树木。

东梯与 [梯脚路面](../../../../tools/terrain_survey/stair_paving.py)相接。先装入路面分片，入口修整再读取辅道 367 至 369 的实际几何，沿用邻接草皮的九个角点。入口编译后需重新生成地表接缝。莘园楼梯下方的陡坡是挡土面，嵩山区 41 栋坐标 X −376.5、Z −153.71 的步行面是 7.98 米高的台阶，这两处的埋地相交不作路面处理。

[三个机位](pavement-views.json)逐条校验 33 条射线命中的母面，包括西巷楼梯后侧从两墙之间才能看见的窄条。使用已安装两组修正的本地客户端，在 `engine` 执行以下检查。

```sh
S=scripts/inspection/ground-survey
node "$S/run.mjs" "$S/pavement-views.json" "$WUSHAN_URL" local/apron-desktop --sources --require-closed
node "$S/run.mjs" "$S/pavement-views.json" "$WUSHAN_URL" local/apron-touch --touch --sources --require-closed
```

## 泰山 5 幢与东侧路缘

[桌面](gate-views.json)和[手机横屏](gate-touch-views.json)共 32 条固定射线，分别检查 1344 × 840 和 844 × 390 下的首命中。手机记录在源面号后追加原始宽和高，画面两侧的点不能换到窄视场强测。复现命令与旧版失败条件见[地形 Skill](../../../../.agents/skills/wushan-terrain/references/inspection.md#把缝隙留成回归测试)。

在 `engine/` 对照原始来源可运行以下命令。输入必须是当前图层组合，包含原始树池分片。原页、材质或路肩控制点变化时，先复核两侧及旧扇面，再重建对应记录。

~~~sh
node --import tsx scripts/inspection/sitefit/capture.ts "$JOB/ts5" 880 594 964 651 .25 --source-road
"$PY" -B scripts/inspection/sitefit/huijing_joints.py "$JOB/ts5"
node --import tsx --test tests/map-huijing-joints.test.ts
~~~

## 草边反向透底

燕山二栋西侧的原始草面和铺装在俯视图上没有缺口。南侧沿地面回望，视线却会穿到校外底面。相反朝向、眼高与低视角共用 [8 个机位](yanshan-south-views.json)。按两种视口各查 222 条首命中，保留北侧和近地机位，防止补一边后漏到另一边。

```sh
S=scripts/inspection/ground-survey
node "$S/run.mjs" "$S/yanshan-south-views.json" "$WUSHAN_URL" local/ys-d --require-closed
node "$S/run.mjs" "$S/yanshan-south-views.json" "$WUSHAN_URL" local/ys-m --touch --require-closed
```

若画面只露出低处的草色，自动找天空白点会漏检。抽查 `ground.rays` 的前景源键，核对侧壁是否接回 `ebc531eed754f266/3` 的原草坡与路沿。
