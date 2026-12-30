<!-- SPDX-License-Identifier: MIT -->
# 校园地表和美术装配

[先生成换版清单和旧新对照](campus-components.md)。在更新前保留旧图册与试烘焙。涉及多个维护者时按模型、铺装、土坡和接触层确认归属，记录测试坐标和原面号。

## 多个分区一起换稿

见[飘香路北门、荷园、十五号楼、三角市便民服务站与黑山南巷的装配记录](../scripts/inspection/five/README.md)。其中包含两栋旧楼按面号撤件、各入口道路衔接、分块接触层、旧档保留和航拍刷新。

## 西园三楼梯口

西园临华山路的门廊已随街面后退约 4.2 米。旧传送点仍在侧边石阶上，初始视线指向门侧的绿化带。以现有门洞中线向外留 1.2 米，入口 `campus.xy.stairdoor` 调到 `[-1114.2279, 2.13, -449.2185]`，视线对着门内梯段。修改 `content/campus/locations.json` 时同步检查 `corridors.json` 的末段。历史存档的迁移坐标仍指回原始调查点。

门右侧草带的低边取自 `scene.wsp` 页 `1/-18/-8` 的第 61 块，土面在第 1073 到 1111 面之间。原高边 2.899 米，现人行道约 2.49 米。土面与草叶共用坡度偏移，补缝沿人行道各半米段的实际端点插值。碰撞沿同一平面生成。楼梯边百叶柜根据 `0/-9/-4` 第 6 块第 1295 到 1304 面取轮廓。换源后先核对这两组面和高度，再调整 [入口几何](../src/content/xiyuanPortal.ts)。

从 `engine/` 运行 `node --import tsx --test tests/ground-xy-portal.test.ts` 检查门口直走、草面支撑和柜面。用 `QA_OUT="$work" node --import tsx scripts/inspection/walks/returns.ts` 检查侧向进门和临街往返。原始断崖检查仍用于旧版场景。西岸坡面装配后检查上下坡不断步、返回偏差、花箱避让和可见墙面，报告分别记录反向直行误差与修正后的落点。

## 改一个位置，先查对应的层

新路、楼前地坪和重导出的模型，先按[道路接入流程](../../.agents/skills/wushan-terrain/references/shared-roads.md)确定两端原面、楼层和公共铺装。用 [intake.py](../scripts/inspection/sitefit/intake.py) 同时核对原件与装配、周边试烘焙、接点和层间剖面。

从引擎根目录运行。已装配的地图可以直接查询、导出[校园美术库](campus-art.md)和跑回归。只有重做源几何时才需要下文的制作端调查和旧版底图。

~~~sh
printf '%s\n' '{"schema":1,"query":"qnsouth","audit":true}' | node --import tsx scripts/agent.ts campus art
node --import tsx --test tests/map-art.test.ts tests/map-gallery.test.ts tests/map-parkway.test.ts tests/map-junctions.test.ts
work=$(mktemp -d)
sc=scripts/inspection/sitefit
node --import tsx "$sc/network.ts" "$work/roads" 1.5 --wide --hull 1052608578.0
node --import tsx "$sc/drive.ts" "$work/roads" "$work/drives" "$sc/drives.json" qilin-east qilin-west
QA_OUT="$work" node --import tsx scripts/inspection/districts/walk.ts . "$sc/departures.json"
~~~

导航、支撑页与车辆轨迹必须来自同一编译版本。检查 `drives/report.json` 的实际完成记录，和 `walk/` 的逐次落脚。共建仓在仓库根目录运行 `python3 -I tools/ci/terrain.py world` 会核对整份路线清单。多人协作时，提交对应的来源页、生成器、签名产物和受影响的入口或道路证据。原始调查和临时预览留在本地。

| 涉及部位 | 先看 | 同步检查 |
| --- | --- | --- |
| [十四号楼与燕山研宿 8 栋](../../docs/model-deviations/exteriors.md) | [单楼与分区装配器](../scripts/inspection/exteriors/build.py) | 东西门槛、车棚接坡、旧楼退役、小院座位与五处旅行落点 |
| 林风亭和树木园 | `content/authoring/roads/arboretum.json`、`project_roads.py` | 弯道两侧和标线相对路面的高度 |
| 西园、华山、启林南的场地 | `bake.py`、`join_parcels.py`、`lake_verge.py` | 楼前铺装、门阶、草地、岸线和邻接原路 |
| 教五外侧服务路 | `content/authoring/roads/qnsouth.json`、`service_lane.py`、`service_paint.py` | 避开原建筑、旧路残面、树干碰撞和双向通行。绕行线为游戏补建，未作实地测绘 |
| 架空连廊 | `gallery.py`、`seam_lattice.py` | 由原楼板、端面生成支撑，分别走上层和下穿通道 |
| 传送全景和近景 | `overflight.py`、`flight_tiles.py` | 分区清单、内容指纹、落点及离开路线 |

## 制作端的输入与次序

以下记录这批地表的生成依赖。示例使用绝对路径变量，所有输出指向新目录。需要 Node 依赖、支持 NumPy、SciPy、Shapely 2.1 和 Pillow WebP 的 Python 环境及 C++17 编译器。`TOOLS` 是当前版本的 `scripts/inspection/sitefit`。`SOURCE`、`HOST` 和 `STAGE` 分别是旧调查对应的引擎根、保留上游 PR 28 原始资产的宿主根和可写的候选引擎根。上游更版时重新核对放置与指纹。

1. `SOURCE` 带有原始 `local/survey` 和相符的 `content/campus/atlas.json`。`LINEAGE` 含 `lineage.json`、`lineage.u32`、`scene.bin`、`segments.npy`，须与 WSP 一致。`TRACE` 由 `lineage.py --kit "$KIT" --mesh "$MESH" --survey "$SURVEY" --out "$TRACE" xy js hs` 追溯到造型脚本、布局和源面。`TILES` 用同批 V11 的 `floor.jpg`、`granite.jpg`、`plaza.jpg`。
2. `SURVEYS` 是叠加场地前的四个 `capture.ts` 输出，导航摘要前缀 `441e57f8a521`。参数依次为 `xyfull -1223 -530 -975 -349 .50`、`jsfull -782 -170 -590 -20 .66`、`hsfull -1144 -445 -955 -315 .66`、`community 802 -320 1005 -81 .33`。`FIXED` 为对应 `survey.ts` 的 JSON。
3. `EAST` 必须从东侧改线、移栽之前的宿主捕获，导航摘要前缀 `82b5baae0684`。在该版本执行 `node --import tsx scripts/inspection/sitefit/capture.ts "$EAST" 645 -510 822 -420 .27 --source-road`。此开关只跳过道路贴面，已改过的底图仍会改变测量值。

~~~sh
(
  cd "$SOURCE" || exit 1
  "$PY" "$TOOLS/bake.py" --lineage "$LINEAGE" --trace "$TRACE" \
    --surveys "$SURVEYS" --sites xy js hs --finishes "$TILES" \
    --districts "$FIXED" --service "$EAST" --out "$INPUT"
)
"$PY" "$TOOLS/join_parcels.py" "$INPUT/sitefit.bin.gz" "$HOST" "$PACK"
"$PY" "$TOOLS/install_parcels.py" "$PACK" "$STAGE"
~~~

`join_parcels.py` 的输入宿主保留原版 `hsyard`，SHA-256 前缀 `7604707aaa2f`。只在已装过上一批时给最后一行追加 `--previous "$RECEIPT"`，指向与当前候选完全相符的上一批输出目录。保留新 `receipt.json` 和整包。不要把已经合成的宿主再当原版输入。

## 局部贴面和传送

在 `STAGE` 内执行。`OUT` 为新的绝对工作目录。只有路基或线形改变时才重投影相应道路。先采无贴面的路基，再写入同一套 `roadSurfaces.json`。最后一步的全景采集保留贴面。

~~~sh
cd "$STAGE" || exit 1
sc=scripts/inspection/sitefit
paint=src/view/roadSurfaces.json
mkdir -p "$OUT/sky"
node --import tsx "$sc/capture.ts" "$OUT/east" 645 -510 822 -420 .27 --source-road
"$PY" "$sc/service_paint.py" "$OUT/east" "$paint"
node --import tsx "$sc/capture.ts" "$OUT/lake" -1141 -451 -1077 -381 .116 --source-road
"$PY" "$sc/lake_verge.py" "$OUT/lake" "$paint"
node --import tsx "$sc/capture.ts" "$OUT/park" 166 436 228 478 .125 --source-road
"$PY" "$sc/project_roads.py" "$OUT/park" content/authoring/roads/arboretum.json "$paint"

node --import tsx "$sc/survey.ts" "$OUT/sky/fixed.json"
node --import tsx "$sc/capture.ts" "$OUT/sky/scene" -1600 -1152 1600 832 8
"$PY" "$sc/overflight.py" "$OUT/sky"
"$PY" "$sc/flight_detail.py" "$OUT/sky" "$OUT/hi"
"$PY" "$sc/flight_tiles.py" "$OUT/sky" "$OUT/hi" "$OUT/near" --reuse-unchanged
"$PY" "$sc/install_flight.py" "$OUT/sky" "$OUT/near" .
~~~

`overflight.py --reuse` 只在本次采集表、栅格化程序、地形校正脚本和两个缓存图像都一致时重用底稿。高分辨率中间缓存同时核对高程场和本机生成的光栅库。若脚本或模型有改动，用新目录重烘。原始采样文件、缓存图和本机编译文件留在本机。

`--reuse-unchanged` 核对原有分区和新采样结果。色彩、深度、边界等内容未变时可保留原文件，避免只因编码器变化而重发。仍须重建正式索引，局部试烘焙目录不能直接安装。

安装脚本报告 `Inspect retired sector` 时，用旧清单确认原文件指纹，用新清单核对旧范围和原锚点覆盖，再查全仓引用。无引用的旧产物先保留可恢复版本，再移出运行目录。六一运动场的单落点分区改为四落点时沿用了原来的 `campus.liuyi`。作者接口的 `audit` 会列出传送目录中未登记的压缩文件。

检查差异是否只涉及预期的场地、道路和航拍内容。用开头的命令复查受影响位置。涉及多层地面的改动同时保留上层、下层和交界处的实机画面。

### 复核门阶换版和旧存档

这批门阶以公开提交 `97480874` 为父版。早期采样使用的 `6acf2f60` 与它编译出的校园世界逐字节相同，版本为 `8977093035a0`，两者共用一条迁移。先在独立候选装好图册和地形包，保留父版的存档表。在 `engine/` 执行以下命令。

~~~sh
base=97480874f09d51eec0553708eb57e488db368376
node --import tsx scripts/inspection/relief/checkpoints.ts --base="$base" --write
node --import tsx scripts/inspection/relief/checkpoints.ts --base="$base"
node --import tsx --test --test-concurrency=1 tests/relief-restore.test.ts
~~~

只允许当前地形包声明的原父版。校验包括有序接触层、未改的碰撞页、测量高程、球场与岸线、车位迁移、实体和路径。工具复算旧、新模拟签名，保留全部历史来源，给原父版补一条迁移。只有 `--write` 会写 `content/campus/checkpoints.json`，独立修改过的存档表须先对账。新存档表会改变整图版本，随后用同一份候选执行航拍、实走和发布核验。

仅入口变动时，原球场、岸线与街灯保持原位。华山 2、3 栋之间的石道与旧湖岸共用材质，仅把新增的 132 面石道纳入入口迁移。工具逐项核验父版、采样源页、碰撞范围和原始字节。门阶以本栋支撑面和完整脚底接触复核，独立楼层与屋顶保留，仅带实心台基高度的入口可跨过完整人高。旧地面升入柱角或降到台阶侧面时，只有原站位受阻才在原脚半径内检查最近净空，原高度和升降路径均不得穿过既有墙体。树木迁移按原树号查新碰撞分区，只给被树干占据的站位寻找同层最近空位。另用原版实际保存的行走、持球、乘车与手机返回记录复验，不修改输入档的版本、坐标或物品。

### 同一份地图生成两档航拍

地形或模型已经装好、道路贴面已经确认时，在 `engine/` 运行以下命令可一次完成上面的全景、近景采集和复核。每次给一个新目录。预留至少 5 GiB 空间，多数用于本机高分辨率深度场。第一次先检查变化范围。

~~~sh
sc=scripts/inspection/sitefit
"$PY" -B "$sc/refresh_flight.py" "$OUT/compare"
cat "$OUT/compare/report.json"
"$PY" -B "$sc/refresh_flight.py" "$OUT/ready" --install
"$PY" -B "$sc/refresh_flight.py" "$OUT/rebuilt" --verify
node --import tsx --test --test-concurrency=1 tests/map-art.test.ts tests/transit.test.ts
~~~

默认只读。报告列出编译版本、模拟签名、落点、分区、实际变化的文件与退役分区。一个地址旁的改动可能同时进入相邻分区，例如五号楼东北角还在教三附近的航拍范围内。每次都重新计算颜色与高程，两者吻合才允许保留现有字节。`--install` 同步更新两份索引和有变化的图，保留退役文件供核查。`--verify` 重新采集后逐文件对照，有差异即退出失败。航拍只属于展示层，不给存档追加迁移。

正式构建会从当前地图复算采集头、有序接触层、导航、树木、地面数据、模型和落点，连同校史馆屋面与铺装镶面一起核对全景与近景使用同一份采集和光栅器。采集头使用上文的完整范围和 8 米步长。装配门阶后，完整分区清单还记录全景、采集和每块近景的联合摘要。即便同时拿旧图块和它的清单行替换新版，安装和构建也会拒绝。地形调试过程中，`--dev` 遇到过期的附加航拍会提示并省略全景和近景，仍可进场检查。最终验收须用新航拍实测传送和返回。

## 后加入的步道改变了旧坡面

以华山 19 栋为例，主道和三条入口铺装来自两次导出。若后一次改变了采样地形，旧主道可能悬空。先做一次最终地形采样，保留相符的 `fixed.json` 和 `scene/`。用道路轴线、宽度、支路起点确定施工范围。不要用整栋楼的矩形框移动车棚或门窗。

1. 未修的来源副本中，`road_join.py "$OUT/sky" --out "$OUT/junction"` 在旧主道与入口上重新取样。检查 `receipt.json` 和 `seams.json`。不同网格对角线可能交叉。只对齐端点会让红砖穿过铺装，需在两个三角形重叠区的每个角核对间距。
2. 仅对原来共用 XYZ 边、后来被单侧挖低的两种干坡地表恢复共边。跨到水岸、碰到另一个铺装所有者或来源不匹配时停止重投。核对模型、压缩清单、接触层与道路签名。确认范围后在独立候选副本运行 `road_join.py "$OUT/junction" --install`。这些是特定来源的制作步骤，已安装的成品无需再次执行。
3. 重采装配后的模型和地面。用 `"$PY" "$sc/path_roots.py" "$OUT/updated"` 检查草根覆盖。需要重建时加 `--out "$OUT/pathRoots.json"`，比较前后再放入 `src/view/botany/`。只沿靠地的铺装抑制草根，保留树池和桥下绿化。多层路面分别核对实体与支撑。
4. 从支路左中右三线双向实走，检查干坡两侧和低机位。运行 `"$PY" tests/test_terrain_paths.py` 和 `node --import tsx --test tests/map-shore.test.ts tests/map-threshold.test.ts`。正式航拍使用更新后的采样重新生成。源数据改变时保留原蓝图，依据报错重新定位与核验旧址。

## 路过时卡顿怎样查

使用同一个桌面窗口尺寸和相同版本，分别测试分区加载网页和独立 HTML。先从同一地点静止、跑过、转身回到附近，再走第三次。不要在测试中清缓存、反复截图或传送。网页用本机 127.0.0.1 动态端口，只读构建清单登记的文件。构建命令在 `engine/` 运行。

~~~sh
node scripts/build.mjs --map=campus --community --offline-location=huashan.bridge
node scripts/qa/walk-cost.mjs web "$OUT/web-walk"
node scripts/qa/walk-cost.mjs dist/worlds/campus/五山引擎.html "$OUT/file-walk"
~~~

默认路线从 X −1201.6、Z −475 向星湖方向跑 12 秒，实测首趟约 68 米。可在输出目录后依次指定游戏位置链接中的片段（省略井号）、每段秒数、`--trace`。最后一项可选，用于采集本机 CPU 调用栈。调用栈含本机路径，只用于内部定位。遇到路线被挡先检查起点、实际位移和地面。

- `report.json` 按阶段列出动画回调间隔、超过 25 和 50 毫秒的次数、渲染提交耗时、长任务、着色器链接、上传调用和资源传输。回调间隔受整机负载影响。提交时间不等于 GPU 画完的时间。
- `requests` 是阶段中发起的浏览器资源记录，`transfers` 只计有传输量的记录。`transferBytes` 来自 Resource Timing，含响应头，缓存命中可为零，未计主 HTML。地图内部的 `readBytes` 单独列出，一次读取可以直接来自缓存。文件总大小不能用来估算一次步行的网络传输。
- `profile.json` 留有时间线、每次调用及逐帧计数。对照首趟和返程定位首次编译、传输、解码，或重复发生的 CPU 工作。保留相同天气与视角，用冷启动副本做前后交叉对照。测试工具自身也有开销，实机仍需单独测。

## 分区补植

原有植株移动时沿用 `placements[].trees` 和 `treeSizes`，保留原调查编号。裸地新增乔木时可在同一条放置记录内提供 `saplings`，每株写作 `[x, y, z, 冠半径, 株高, 树种编号, 刷白高度]`。位置为引擎世界坐标，除树种外均为整数厘米。树种沿用[校园景观库](../src/content/landscape-kit.json)的 0–8 编号，刷白高度取 0 时保留原树皮。冠半径范围 0.4–24 米，株高 0.5–45 米。实测树冠直径 6 米时第四项填 `300`，近远景叶片外缘会略有变化。树根要实测脚下支撑，树冠和树干随同一个点位进入四季渲染、遮阴、航拍、碰撞、选取和查询。交件前移除对应的树木审阅代理。

引擎在旧调查和移栽校验后追加树位，各点在分米精度下必须有独立的 `ground.tree.x.z` 标识。用 `campus ground` 按位置查 `source.channel` 为 `saplings` 的记录，`site`、`asset` 和从零开始的 `row` 指向放置记录和株序。查询结果中的 `surveyTrees` 只统计原调查，新增数看 `plantedTrees`。不要保存批次实例序号作为树的身份。
