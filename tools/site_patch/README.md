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
