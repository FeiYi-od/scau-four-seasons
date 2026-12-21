<!-- SPDX-License-Identifier: MIT -->
# 校园地表和美术装配

## 改一个位置，先查对应的层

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
"$PY" "$sc/flight_tiles.py" "$OUT/sky" "$OUT/hi" "$OUT/near"
"$PY" "$sc/install_flight.py" "$OUT/sky" "$OUT/near" .
~~~

安装脚本报告 `Inspect retired sector` 时，用旧清单确认原文件指纹，用新清单核对旧范围和原锚点覆盖，再查全仓引用。无引用的旧产物先保留可恢复版本，再移出运行目录。六一运动场的单落点分区改为四落点时沿用了原来的 `campus.liuyi`。作者接口的 `audit` 会列出传送目录中未登记的压缩文件。

检查差异是否只涉及预期的场地、道路和航拍内容。用开头的命令复查受影响位置。涉及多层地面的改动同时保留上层、下层和交界处的实机画面。
