# 现场复核

## 测试环境

在仓根使用可信源码和锁定的依赖。CI 用 Node 22 和 Python 3.12 运行地形回归。`JOB` 是本次任务独立的绝对路径，放在仓库外，每个输出用新名字。已有相符环境直接复用。

~~~sh
JOB="$(mktemp -d)"
npm --prefix engine ci --ignore-scripts
python3.12 -m venv --copies "$JOB/venv"
PY="$JOB/venv/bin/python"
"$PY" -m pip install --only-binary=:all: -r src/campus/terrain74/requirements.txt Pillow==13.0.0
"$PY" -I tools/ci/terrain.py geometry
python3 -I tools/ci/terrain.py world
~~~

`geometry` 用公开数据和构造的反例检查入口、坡折、树根、试烘焙和旧址。`world` 只需 Python 标准库和引擎依赖，检查当前装配版的地形、传送落点、导航、已登记的离开路线、双向过桥、回放与实驾。看日志的测试文件和实际路线，识别尚未覆盖的地点。只测原表门阶可直接用下文的 `porches`。

在仓根用 `python3 -I tools/ci/review.py --staged` 核对待提交范围。PR 和合并队列按目标分支的检查器覆盖整个改动。重命名自动发现的测试时，保留同类命名，例如 `engine/tests/map-*.test.ts` 或 `engine/tests/*-steps.test.ts`，确认 Git 能识别迁移。删除、改到未收集路径、保留空测试都会报错。只提交 Blender 源文件时仍需另列待导出、待装配和待通行验证的地点。

验证新入口时，把同一份测试放到独立旧版和候选版的 `engine/tests/`，在各自的 `engine/` 执行 `node --import tsx --test --test-reporter=tap tests/map-entrances.test.ts`，按地点替换文件名。旧版须能加载原图并在通行断言处失败。导入报错、缺文件或 TAP 只出现文件名都不能证明复现。以五号楼西门为例，旧图 `6acf2f60` 从 `campus.no5` 可以走出落点，沿中线却在 `[-923.425,2.349,21.148]` 撞墙，距真门槛仍有 7.12 米。

## 同一坐标查四件事

以下命令在 `engine/` 运行。以五号楼西侧为例，分别检查入口前沿和旅行落点。更换地点时沿前进方向采左右边缘、中线、转角和两侧搭接处。

~~~sh
printf '%s\n' '{"schema":1,"xz":[-931,21]}' | node --import tsx scripts/agent.ts campus geometry
printf '%s\n' '{"schema":1,"kind":"ground","around":{"center":"campus.no5","radius":8}}' | node --import tsx scripts/agent.ts campus ground
sc=scripts/inspection/sitefit
node --import tsx "$sc/capture.ts" "$JOB/front" -942 8 -916 34 .25 --authoring
~~~

用候选版的分析器检查两份采样。旧版可能还没有该工具，在候选版的 `engine/` 内运行，保留不同的输入与报告路径。若旧采样缺字段，记录缺口并按页回查，不能按零命中交付。

~~~sh
"$PY" -B scripts/inspection/sitefit/overlap.py "$JOB/front" "$JOB/front.json" --box -940 10 -918 32
~~~

- **来源**　[geometry](../../../../engine/docs/map-geometry.md) 按 `page/chunk/sourceFace` 查 WSP 及原件退役状态。结构层修正后的角点和原始三角形分开看。GLB 另查 [模型](../../../../engine/docs/map-models.md)、`parts` 和 `content/authoring/`。同页相邻面未必来自同一物件。
- **画面**　`capture.ts --authoring` 采当前客户端处理后的面。不要加 `--relief-plan` 或 `--source-road`。读 `capture.json` 中的 `authoringWorld`、几何、接触和图层版本。对照基线与候选的 `sites`，追到源面，复查穿出范围和最大高度。叠面工具报告候选，合法分层、装饰线和真实穿插须看剖面与游戏画面。额外挂载的 GLB 还要对照实际放置变换。
- **支撑**　[ground](../../../../engine/docs/map-ground.md) 查实际层和树、桥、水。垂直叠层用含 Y 的 `point` 追踪同一宿主。沿踏步确认上表面、脚下接触与头顶净空，保留桥下、屋檐下、地库口原有的通路。
- **通行**　旅行落点、导航终点和真门槛常分处三地。分别复查。Agent 命令可加载共建玩法，基础地图测试用 `loadSources('campus')`。比较时保留各自的版本，用相同内容组合重跑，不能互借结果。

## 实际往返

原表门阶在 `engine/content/authoring/structures/entrances.json.gz` 的 `items` 内。按楼栋轮廓 `key`、首级和门口的 `route.centers` 找到仍由原模型支撑的 `exterior` 行。以下命令从仓根执行，3 和 5 是同一住宅的两条入口记录，实际检查换成目标 `row`。

~~~sh
python3 -I tools/ci/terrain.py porches 3 5 --out "$JOB/doors.json"
~~~

沿原中心线从门外上阶，到达门口并原路退回。用 `--offset` 指定横向偏移米数，左右分次输出。检查 `trace`、`foot`、`blockedBy` 和最先失败的 `stage`。底层 `entries/walk.ts` 能在个别路线失败时正常写出报告，`porches` 另核对版本、来源、所选行、支撑和往返结果。已被新模型接管的行和独立建造的历史入口应测现役主模型，不能拿邻楼行号顶替。

发现 `off-stone` 时检查逐帧脚高、球底与下一阶竖边的接触。入口脚本带 `--trace` 时在有来源的样点附 `riser`，可区别真实穿地和球底接触前一级台阶时的抬升。保留原告警和不通过的路线，另存接触证据，不能降低全图判定标准。

平缓路面用 [reliefWalk.ts](../../../../engine/scripts/inspection/sitefit/reliefWalk.ts)。按现场坐标准备 `$JOB/paths.json`，写成对象数组，每条路线包含 `name` 和有序的 `points`，各点为游戏米制 `[X,Z]`。它按路基选择支撑，适合连续坡面。多层、真实踏步与有意落差用专属测试指定目标 Y 和宿主。

~~~sh
(cd engine && node --import tsx scripts/inspection/sitefit/reliefWalk.ts "$JOB/paths.json" "$JOB/walk.json")
~~~

道路按[地表装配](../../../../engine/docs/map-assembly.md)检查轮迹、车轮接地和下车。改变门阶时，给 `map-*.test.ts` 增加实际来路、上下口支撑和相邻阻挡的断言。只在起点放置角色，途中不传送、不自动救回。导航点到达后继续走过受影响的路段。

## 对照两次采样

从仓根运行[比较脚本](../scripts/compare.py)，只用 Python 标准库。先固定两版提交与构建日志中的世界指纹。以下 `OLD`、`NEW` 分别取各自跑法的指纹，至少 12 位。图面修改可能保留同一世界指纹，此时另记客户端构建版本。采集脚本和机位表两次用同一份。

**局部地表**　把前文两次 `--authoring` 的采集目录分别命名为 `base`、`candidate`，分析结果写成 `before.json`、`after.json`。保持采集窗口、步长、分析框和阈值相同。候选版的 `engine/` 须对应后一次输出。

~~~sh
C=.agents/skills/wushan-terrain/scripts/compare.py
python3 -I "$C" "$JOB/before.json" "$JOB/after.json" --versions "$OLD" "$NEW" \
  --captures "$JOB/base" "$JOB/candidate" --box -940 10 -918 32 \
  --engine engine --out "$JOB/site-diff.json"
~~~

先查 `fewerSamples` 和 `lostMaterials`。`pairs` 衡量交叠采样量。`--engine` 校验候选图层与本地文件，并按接触层展开上限核算余量。只有报告时可省略 `--captures` 和 `--engine`，此时采集窗口和展开余量均未核实。

**全校叠面**　把两次全校分析结果放在各自目录。两份报告的 `rect` 和 `settings` 必须一致，包括材料分类 `palette`。例如旧分类把石板桥面计入草地时，用同一新版分析器重跑两版，不能只改报告标记。

~~~sh
python3 -I "$C" "$JOB/base/campus.json" "$JOB/candidate/campus.json" \
  --versions "$OLD" "$NEW" --out "$JOB/campus-diff.json"
~~~

- `review.ranked` 列新增和扩大候选。默认用当前组最高复查分乘以面积或峰值的增长比例。加 `--sort area` 或 `--sort peak` 按增量从大到小排，`position`、`kind`、`source` 可按坐标、类型、两组来源排。`area` 和 `peak` 按旧、新排列，单位为平方米和米。`unmatched` 表示未找到同类旧组，旧峰值为空。换几何底本时 `review` 为空。
- 按 `point` 回查同层位置，对照 `before`、`after` 中的框和两侧 `sources`。先配同类同位置的源面对，其余用外框间距与代表点高度估计对应关系。`split`、`merge`、`regroup` 按整组面积合计与最大峰值比较。`sourceChanged` 表示代表面变化。未增长的拆并和换面另存 `review.reminders`。
- 外框可能包住相邻的独立面。分组、分数和仅在旧版找到的 `beforeOnly` 数量只帮助安排复核。即使候选清零，也要回到原坐标检查画面、真实支撑与往返路线，用已复现的几何和物理断言判断回归。

在 `engine/` 可用以下两个工具缩小复查范围。`overlapSupport.ts` 在候选版实测每组代表点第二个面的支撑，核对版本、材料和源页。传入当前版的 `overlap.py` 报告，保留同位置的高架、隧道与楼层。`detours.ts` 按登记道路逐段查步行、车行的局部绕行。去掉末尾道路编号可扫全校。

~~~sh
node --import tsx scripts/inspection/sitefit/overlapSupport.ts "$JOB/front.json" "$JOB/support.json"
node --import tsx scripts/inspection/sitefit/detours.ts "$JOB/roads.json" --replay 205482913.0
~~~

`--replay` 只沿原中心线双向步行复查入选路段。另查 `no-pair`、`unrouted`、未采样的台阶和短路。先确认是否真墙、跨层、单向或无行车空间，再复测实际导航线与车辆。切勿仅因规划绕路就删除墙体。对照时以路段 ID、起止里程和端点高度定位，避开分段变化导致的序号偏移。

**防止合并掩盖新问题**　如果同一片铺地缩小、拆分或换了代表面，先看原处是否还剩穿面。两版沿用同一 WSP 时，再从 `engine/` 对同窗、同步长的最终采样直接求面积差。以下命令中的两个输入目录与上文的 `--captures` 相同。

~~~sh
F=scripts/inspection/sitefit
"$PY" -B "$F/overlap_delta.py" "$JOB/base" "$JOB/candidate" "$JOB/change.json" --versions "$OLD" "$NEW"
node --import tsx "$F/overlapSupport.ts" "$JOB/change.json" "$JOB/change-support.json"
~~~

先逐片裁出旧版已覆盖的同类投影，再将余下的区域分组。只在两侧地坪高差不超过 35 厘米处抵扣旧面，土面或标线比原冲突额外抬高超过 4 毫米也会保留。按需要用 `--box X0 Z0 X1 Z1` 限定复查范围。`gap` 是当前两面高差，`peak` 是该组最大高差。小于默认 0.0025 平方米的独立区域未列出，查零星白点时用 `--minimum 0`。此清单与未修复的原有穿面要分开看。它不包含 GLB、人物或动态草叶，也无法发现已经完全被移除的路段。

**固定机位**　给 `A`、`B` 分别填入两版的本机游戏地址或离线 HTML 路径。需要本机 Chrome 或 Chromium，可设 `CHROME_PATH`。画面用 `ground-survey/run.mjs`，保留同目录 PNG。选定与改动位置相符的机位，桌面、触屏分开比。触屏在两次采集都加 `--touch` 并换新目录。

~~~sh
S=engine/scripts/inspection/ground-survey
node "$S/run.mjs" "$S/views.json" "$A" "$JOB/old" --sources xy.fan hs.right
node "$S/run.mjs" "$S/views.json" "$B" "$JOB/new" --sources xy.fan hs.right
python3 -I "$C" "$JOB/old/wobble.json" "$JOB/new/wobble.json" --versions "$OLD" "$NEW" \
  --views "$S/views.json" --camera xy.fan hs.right --out "$JOB/view-diff.json"
~~~

不指定 `--camera` 时须拍齐机位表。两次的机位、顺序、模拟时刻、视口与来源采样模式要一致。`atLimit` 表示触及取样上限，换近景复核。亮度反转也会来自窗框和树叶。对照同名 PNG 和射线源面判断。脚本成功只表示可比较。

## 查新增漏底

新增街区、移动模型或重切路缘时，用 [ground_voids.py](../../../../engine/scripts/inspection/sitefit/ground_voids.py) 查地表投影围出的开口。先固定前后两版的机位和视口，保留原图。局部采样会截断长边，几何对照需两份全图。已有同版完整采样和固定模型清单就复用，只补缺的一侧。现场复查聚焦改动区、旧址、相邻接缝和新增暴露处，无须重走无关楼栋。

沿用[测试环境](#测试环境)的 `JOB` 和 `PY`。`OLD_ENGINE`、`NEW_ENGINE` 分别是已安装依赖的两个 `engine/` 绝对路径。各自在同一提交内串行采集最终面和模型，统一用候选版脚本分析。不要加 `--relief-plan` 或 `--source-road`。

~~~sh
scan_ground_voids() (
  set -u
  cd "$1" || exit 1
  out="$JOB/void-$2"
  shift 2
  F=scripts/inspection/sitefit
  node --import tsx "$F/capture.ts" "$out" -1600 -1152 1600 832 8 --authoring &&
  node --import tsx "$F/survey.ts" "$out/fixed.json" &&
  "$PY" -B "$NEW_ENGINE/$F/ground_voids.py" "$out" "$out/fixed.json" "$out/report.json" --root "$PWD" "$@"
)
scan_ground_voids "$OLD_ENGINE" before &&
scan_ground_voids "$NEW_ENGINE" after --reference "$JOB/void-before/report.json" --reject-added
~~~

`--reject-added` 会先写出报告，检测到新增暴露区时返回 1。先看 `summary.added` 计入的开口，用 `addedXZ` 找新露出的位置。换底本或几何时按坐标重建基线，不混用旧报告。若已有[全校对照](regressions.md)，直接读 `before/voids.json` 和 `after/voids.json`。

~~~sh
python3 -I - "$JOB/void-before/report.json" "$JOB/void-after/report.json" <<'PY'
import json, pathlib, sys
old, new = (json.loads(pathlib.Path(p).read_bytes()) for p in sys.argv[1:])
assert new["reference"] == old["world"]
for s in sorted(new["sites"], key=lambda s: -s["addedArea"]):
    if s["addedArea"] >= new["settings"]["minimum"]:
        print(s["id"], s["addedArea"], s["addedXZ"], s["building"])
PY
~~~

1. **看新增区域。** `outline` 是原始边界，`openArea` 是扣除遮挡后的面积。`addedArea` 计算本次 `open` 减去旧版全部暴露区的面积。即使总数不变、原洞缩小也可能露出新边。附近楼名仅供定位。
2. **沿缺口核实。** `point` 的 Y 来自测量地面。`first` 只列该点下方的背景面，空表也不能断言角色会跌落。`contacts` 仅给附近向上支撑的线索。沿各段 `open` 核对同机位首命中、真实脚底与两侧高差，按[实际往返](#实际往返)区分可走的漏底和确实悬空。水岸、建筑、陡壁和不闭合的边另查。
3. **从原边重切。** 查 `rim` 的 `page/chunk/fragment/face/side` 和 `edge`。长路缘对多条短边时，按对侧分点重切长边，保留原坡、踏鼻和墙脚，复查中段、两端与[远近层](assembly.md#优化后先定位哪一层变了)。不要靠改 Z、抬高整面或开遮罩盖缝。将每个失败像素绑定到应命中的原面，按下一节回放，再查开口是否移到邻边。

## 把缝隙留成回归测试

先从旧版的 `ground.gaps` 和原图选点。绿色底色也会漏光。再沿 `open` 的最宽处和边界拐点定点取样，检查 `ground.rays` 的首个命中。只有像素坐标的射线若穿到校外背景面 `f647a6b352435262/4/0`，`--require-closed` 会失败，差分报告标记 `backdrop`。检查校外原背景时显式填写该源面。用地面两侧的原始三角形认定修复后的归属，避免用错误接管的草面、遮挡物或新盖板填答案。机位行第七项可填 `[[x,y,page,chunk,sourceFace],…]`，默认像素网格 1344 × 840。横屏手机两侧视野更宽，按实测追加宽、高。由视口高度和垂直视角还原射线，不能按横向百分比换算。

泰山 5 幢在石砖、沥青与树池交界有 11 个桌面和 21 个手机定点。下列命令从仓根运行，使用[对照两次采样](#对照两次采样)的 `A`、`B`、`OLD`、`NEW` 和 `C`。

~~~sh
S=engine/scripts/inspection/ground-survey
for view in gate gate-touch; do
  set --
  if test "$view" = gate-touch; then set -- --touch; fi
  node "$S/run.mjs" "$S/$view-views.json" "$A" "$JOB/$view-old" "$@"
  node "$S/run.mjs" "$S/$view-views.json" "$B" "$JOB/$view-new" "$@" --require-closed
  python3 -I "$C" "$JOB/$view-old/wobble.json" "$JOB/$view-new/wobble.json" \
    --views "$S/$view-views.json" --versions "$OLD" "$NEW" --require-closed --out "$JOB/$view-diff.json"
done
~~~

`referenceRays` 是定点数，`unresolved` 为两版各自未命中的数目。逐机位展开 `witnesses` 可见透空、无命中或命中了别的源面。严格模式只约束候选版已登记的定点，遗漏、越界、首命中错误或无定点时均失败。`ground.gaps` 另列自动搜索到的开口，两者不能混算。若只改渲染代码，地图指纹可能不变，交接时另记两版源提交与客户端文件指纹。

`engine/tests/map-huijing-joints.test.ts` 用实际视锥和装配后的子面复算射线，不依赖浏览器。新场地沿用这套检验方法，按附近可见面和实际支撑选择机位，不要照搬其他楼的高度。

### 低机位和旧物件

- 从地面两侧各沿边看一次，尤其要走回头路。高度调整会让原侧壁背向来路。若下层仍有草色，天空像素数可以一直为零。按[燕山二栋双向机位](../../../../engine/scripts/inspection/ground-survey/README.md#草边反向透底)同时检查第一命中。双端都留能打到原缺口的旧版机位。
- 改过台阶或坡度后，检查邻格上的桌椅、树池和停车点。坐板的高度跟随原木条。两脚的支撑要从当前装配读取。不要用新地坪反写旧座位身份。按 `engine/tests/street.test.ts` 从座椅朝向换算左右脚，在最新支撑上各验一次，再试入座、落座和起身时读旧档。
- 同一原始面可能有楼梯、路面和侧壁。沿用原面号，旧子面序号不动，新增侧壁排在最后。用 `ground-stair-query.test.ts` 核对拾取、模型来源和第一个非法编号。
