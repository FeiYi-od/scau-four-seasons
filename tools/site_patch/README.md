# 从 Blender 底本取出一处建筑，再放回原位

用同一份底本和清单交接。作者只需打开选区文件，改完另存。维护者审阅差异后，把核准的改动回装到一份新工程。脚本不保存原工程，也不改网页、碰撞库、地图进度或部署。

## 取出

在仓库根目录运行。已用 Blender 5.2.2 LTS 测试，使用它自带的 Python、NumPy 和 bpy。每个输出目录必须还不存在。把下例的 `BASE` 换为实际文件，底本的取得方法见[复建手册](../../docs/REBUILD.md)。先核对输出中的集合或对象全名。站点编号沿用项目登记名，示例取自[惠泽亭记录](../../docs/progress/districts/audit/history.md)。

```sh
BLENDER=blender
BASE=/path/to/Wushan-R74.4.blend
JOB="$PWD/.wushan-parts/site-LS-029"
site_patch_cli() {
  "$BLENDER" --background --factory-startup --disable-autoexec --python-exit-code 1 \
    --python tools/site_patch/main.py -- "$@"
}

site_patch_cli list --base "$BASE" --out "$JOB/catalog"
site_patch_cli extract --base "$BASE" --site LS-029 --scene '春 · 五山' \
  --collection '惠泽亭 · 洪泽湖西岸 HZ55' --out "$JOB/take"
```

- `catalog.json` 列出场景、单位、集合和对象。用 `--collection` 递归选整栋，或用 `--object '完整对象名'`、`--id '稳定 ID'`。三者可重复，合并并去重。所选对象必须属于同一场景。不指定 `--scene` 时优先选包含整个选区的当前场景。集合中有灯光和摄影机时自动跳过。
- `site.blend` 的编辑集合包含原对象、数据块及原有依赖。保留原坐标、单位比例、层高、父级、可编辑网格、材质和共享网格关系。文件使用 Blender 的无损存储。独立母件若以亭心为零点，提取后仍以亭心为零点。要看原始高差、道路和邻楼，先选有地形的整校底本。
- 默认锁定选区水平边界外扩 12 米内的上下文。用 `--margin 20` 调整。自动参照只取与窗口相交的原求值三角，保留完整三角，不裁出新断面。包含底座、道路和邻楼几何，省去材质和编辑历史。要查看某个参照完整的原材料、细节与修饰器，可加 `--reference '对象名'` 或 `--reference 'collection:集合名'`。参照不参加回装。显式的 `--exclude-reference '集合名'` 可以排除高面数的周边树群，逐项记录在清单，不影响可编辑物和原底本。
- `manifest.json` 是底本和取件记录。保留原件，编辑者与维护者共用同一份。追踪底本 SHA-256、场景、米制换算、全局边界、对象身份、原集合、世界矩阵、父级、几何与材质指纹、参照范围、打包或外部依赖。在提取文件内绑定该清单。身份优先读取非空字符串 `wushan_id`，否则由原对象全名生成 `wsp.` 标识。需跨底本改名沿用的部件请预先在母件指定唯一 `wushan_id`。同名对象在不同底本中需结合底本指纹辨别。

## 接路与铺装

选用[公共地面材质](FINISHES.md)并验证导出件。沿[道路接入流程](../../.agents/skills/wushan-terrain/references/shared-roads.md)检查实际装配后的地坪、邻居、接缝和回程。保留原支撑、落点和已有地面归属，避免同一块路被两栋楼重复导出。

## 找可复用的构件和底本变化

沿用上面的函数和绝对路径。只扫描一份工程时保留 `--base` 与 `--out`。有独立工程时对每份加 `--peer`。同一作者的底本更新用 `--updated`，不把新版算作另一份复用证据。

~~~sh
site_patch_cli reuse --base "$BASE" --peer "$OTHER" --updated "$NEW_BASE" --out "$JOB/reuse"
~~~

`reuse.json` 中的 `candidates` 按单位、几何指纹分组，保留材质、源工程、例件和依赖。跨来源的重复几何看 `multipleSources`。可进一步比对表面的候选看 `comparableFinish`，还要检查修改器、实例、贴图、比例、用途与许可。不同材质的同一几何可以共用形状，各自保留外观。扫描只写索引，不修改原件。仅比较本次提供的文件。

读 `revision.changes` 的稳定 ID、变化字段和新旧包围盒，核对单位是否变化。坐标是 Blender 源工程的 XYZ 米制，Z 向上。新旧底本必须分别保留。重新提取、检查锚点，按[共用构件与局部试烘焙](../../engine/docs/campus-components.md)核对游戏里的落位、道路、相邻分区和版本。

## 同形构件

两份米制底本里的静态网格完全相符，外观却不同时，可以只共用形状和经核实相同的材质槽。先按上节运行 `reuse`。对照两份原件与许可后，显式选定 `candidates[].geometry` 的完整指纹。以西园 V11 和华山 12、13 栋的分体机外机为例，令 `BASE` 和 `OTHER` 分别指向当次扫描使用的两个底本。

~~~sh
SHAPE=f69424bcd02e8120a42ef6e75e140957b97774bc1ba7360a54b6c54b014485d6
"$BLENDER" --background --factory-startup --offline-mode --disable-autoexec \
  --python-exit-code 1 --python tools/site_patch/variants.py -- \
  --survey "$JOB/reuse/reuse.json" --geometry "$SHAPE" \
  --member '西园 · 分体机外机' "$BASE" --member '华山 · 分体机外机' "$OTHER" \
  --out "$JOB/family"
"$BLENDER" --background --factory-startup --offline-mode --disable-autoexec \
  --python-exit-code 1 --python tools/site_patch/tests/variants_check.py -- \
  "$JOB/family" "$JOB/check"
~~~

- 输出 `variants.blend`、`variants.json` 和分类表。可按成员顺序各给一个 `--preview 路径.png`。试装场景把集合并排摆好，各自基点在底面中心。原对象的场地变换和几何指纹在回执中。还原原坐标时应扣除回执中的局部基点平移。
- 同名且指纹一致的槽跟随网格。不同的槽按对象附着，重开时逐槽核实。要保留共享关系，可在同一次追加中选中两款集合，之后放置集合实例。若单独追加多次，Blender 的导入设置可能会复制数据。两个集合只有一个形状，编辑几何会一起变化。想单独改形状先复制网格。
- 只接受明确选中的静态样品。换版、重复底本、同一底本内有多款外观、父级、动画、修改器、自定义法线、非内嵌贴图等需要先复核。不同 Blender 版本解析节点可能不同，先备份并核对来源。工具不回写原件，不移动游戏内摆放，不合并实体。只在信任的制作环境运行。
- 检查脚本针对一对同时具有共用和独立材质的样品，在新的空工程按底本引用数试放，每款最多 200 份。验证几何唯一性、贴图、共享和独立材质，再临时修改一侧的视口材质颜色。原库与另一侧材质应保持不变。试放数量不等于游戏里已落地的物件数。

## 编辑、审计、回装

保留 `site.blend` 和 `manifest.json`，编辑后以对象模式另存为 `$JOB/edited.blend`。选中物体时只改网格或局部变换。要给一栋楼添几何，可以进入编辑模式，在它原有的静态网格内操作。多对象共享同一网格时，先看改动是否应当同步给另外几件。只编辑一件时先在 Blender 中把网格设成单用户。

```sh
site_patch_cli audit --manifest "$JOB/take/manifest.json" --edited "$JOB/edited.blend" \
  --out "$JOB/review"
# 核对 review/audit.json 后另行执行
site_patch_cli apply --base "$BASE" --manifest "$JOB/take/manifest.json" \
  --edited "$JOB/edited.blend" --out "$JOB/installed"
```

`audit` 不依赖整校文件。返回值 0 说明审计已跑完且无阻断项，仍要查看 warning。`error` 或脚本异常按上方启动命令返回非零。报告缺失也不算通过。若底本已更新，重新从新版提取，勿篡改校验值或把另一栋楼的清单拼过来。

`apply` 会重跑审计、核对原始底本及目标对象，只导入变更的网格数据，沿用原对象、原有材质和集合关系，按原变换通道写入。未改的物件不会作为新楼再次插入。程序重开新文件，复验选区的世界矩阵、边界、几何与材质。全库其余对象逐一核对身份、父子关系、变换通道、集合、网格、材质槽和修饰器名称。只有复验通过才有 `merged.blend`。未修改且没有外部文件依赖时，直接复制原文件并核对 SHA-256。检查 `verification.json` 的 `ok`、`changedOutsideScope`、`installedDiscrepancies` 和 `mergedSha256`。整校复验要留足内存及与底本相当的磁盘空间。

### 如何读偏差

将实测位置、预期和实际、原因及证据写入[项目偏差记录](../../docs/model-deviations/)。AI Agent 可以按[仓库 Skill](../../.agents/skills/wushan-site-edit/SKILL.md)执行。

`audit.json` 使用 schema 1。通过 `site`、`source.sha256`、`edited.sha256` 和 `manifestSha256` 对应同一次改动。`changes` 逐对象列出原值、现值和差量。世界矩阵仍按原 Blender 单位，平移乘 `units.metersPerUnit` 后才是米。边界为求值包围盒在世界坐标的外接框。坐标次序是 X、Y、Z，Z 向上。全校工程的 X 向东、Y 向北。

`issues` 每条有 `id`、`name`、`code`、`severity`、`value`、`unit`、`expected`、`actual`、`cause`、`evidence`。值可为 null，成因无法判断时写“待查”。全局问题用 `@scene`。其中 `position` 比较对象原点，`elevation` 比较世界边界的最低处，`boundary` 比较六个极值。请同时查看 `delta.elevationM` 和 `delta.boundaryM` 中的正负方向。高差本身不能证明地面塌陷或台阶能通行。

| 级别 | 如何处理 |
| --- | --- |
| info | 正常网格变化，检查目标 ID、面数和改动范围。 |
| warning | 变换或世界边界移动、改名等。核对局部接缝、邻楼与接地。允许继续，改名仍保留原对象的名称。 |
| error | 底本不一致、缺件、重复、无登记对象、参照被改、单位变化、严重轴向或尺度异常等。回装停止。 |

当前回装面向有稳定身份的静态建筑。新增或删去独立对象、修改材质、替换依赖和父级、改动画或形态键等应另按源工程流程处理。对已识别的越界改动会拒绝回装。不会替作者重定原点、猜测高程、自动缩放、翻转坐标或消除自相交。每轴转向达到 80°、镜像、缩放或最长尺寸达到 5 倍或降至 1/5、水平边界离开取件窗口都会阻拦。成因归属、照片依据、门洞净空、路面及碰撞仍需另查。指纹用于核对版本与对象差异，对不可信的来件仍需按[维护手册](../../docs/MAINTAINERS.md)隔离复测。

## 回归

测试只写指定的新目录。第一组自动建厘米制场景，含非零高程、旋转父节点、共用网格的邻楼、道路与远楼。第二组读取 `src/fetch_projects.py` 固定 SHA-256 的惠泽亭独立母件。两组都实测原样回装、只改一件网格及位置、放大百倍、转轴、改单位、双件、失件、篡改参照和错误底本。另可渲染两组固定机位核对。

```sh
python3 -B tools/site_patch/tests/run.py --blender "$BLENDER" --out "$JOB/test"
python3 -B tools/site_patch/tests/run.py --blender "$BLENDER" --out "$JOB/hz" \
  --huize /path/to/Huize-Pavilion.blend
for v in clean edit; do
  "$BLENDER" --background --factory-startup --disable-autoexec "$JOB/hz/$v/merged.blend" \
    --python-exit-code 1 --python tools/site_patch/tests/views.py -- "$JOB/hz/view-$v"
done
```

示例故意移动石案并抬高桌面，仅供核对回装范围。工作文件与渲染输出留在本地，不作为正式建模改动提交。

## 核对单体与全校的锚点

独立模型的原点可能是亭心、基准轴线或门厅。它在独立文件中的坐标不代表校园中的位置。需要对比时，从未改过的两个底本分别提取同一建筑。将双方清单交给 `anchor.py`。下面沿用前文整校的 `$JOB/take`，独立件采用 [固定版 Huize-Pavilion.blend](../../src/fetch_projects.py)。

```sh
site_patch_cli extract --base /path/to/Huize-Pavilion.blend --site LS-029 \
  --collection '惠泽亭 · 洪泽湖西岸 HZ55' --out "$JOB/standalone"
python3 -B tools/site_patch/anchor.py --local "$JOB/standalone/manifest.json" \
  --world "$JOB/take/manifest.json" --out "$JOB/anchor" \
  --expect -820.98 -209.38 -3.35 --yaw 0
python3 -B tools/site_patch/tests/test_anchor.py -v
```

本命令只读取两份 JSON，输出 `anchor.json`。运行不需要 Blender，也不改模型、校准场景或放行跨底本回装。通过后仍从实际目标底本提取并配套回装。程序无法靠文件名判断哪份底本有真实高程。请检查 `local.source`、`world.source` 和两份清单的 SHA-256。`--expect X Y Z` 是已知局部原点在全校中的米制位置，`--yaw` 是绕 +Z 逆时针的角度。两者都可省略。没有独立坐标依据时，结果只证明这两份清单的相对关系。

脚本按同一站点、稳定 ID、对象类型与完整几何指纹一一配对，空节点和邻楼参照不参与。每个对象先换算为米，再求 `全校矩阵 × 局部矩阵的逆`。由每一对的矩阵独立推出共同的位移和水平转角，再逐件复核八个外包角点和两个方向的边界包含关系。材料是否相同单列。少于两个独立几何指纹、局部对象缺配对、镜像、倾斜、剪切、非单位实物比例或超过 1 毫米的交叉误差，都会留下问题并返回非零。程序不忽略异常件。通过后 `transform.worldFromLocalM` 作用于米制列向量，`worldFromLocalBU` 作用于 Blender 单位的列向量，均为行序 4×4 数组。未通过时 `transform` 为 null。

### 惠泽亭实测

以独立件 `6936cefd…` 和本次复建的 Wushan-R74.4 `a22ff9d0…` 对照，147 个对象逐件匹配，其中 47 组独立几何指纹，147 组材质均一致。水平转角 0°，比例 1，位移按毫米取整为 `[-820.98, -209.38, -3.35]` 米。各配对与共同矩阵的最大角点误差 0.031 毫米。水平位置可在 [places.py 的 H](../../src/seasons/places.py#L4) 核对。地形工程对 [HZ55 与洪泽湖共用 -3.35 米](../../src/campus/terrain743/place.py#L72)。若仅搬到目标 XY 而保留 Z=0，整亭抬高 3.35 米。若误把独立坐标当全校坐标，原点三维差约 847.266 米。

| 指代 | 单体 Z 米 | 全校 Z 米 |
| --- | ---: | ---: |
| 亭心设计原点 | 0 | -3.350 |
| 亭心六边形铺地顶 | 0.610 | -2.740 |
| 入口宽平台与三级步石最高处 | 0.461 | -2.889 |
| 石案桌面最高处 | 1.367 | -1.983 |
| 绿釉短宝顶最高处 | 7.651 | 4.301 |

这里的标高来自模型世界边界。入口伸出使全亭包围盒中心偏离亭心约 1.24 米。不能用包围盒中心、最低点或脚下铺地替代原项目的定位基准。上表也不代表实地测绘或运行时碰撞结果。
