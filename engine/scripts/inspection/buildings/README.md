# 独立楼栋装配

在 `engine/` 运行。Python 环境按[地形工作台](../../../../.agents/skills/wushan-terrain/references/inspection.md#测试环境)配置，另需 NumPy、SciPy、Shapely 2.1 和 Pillow。先完成引擎的 `npm ci`。下列两条命令可从已提交的独立输入检查复建与实走，无需原作者的整校工程。将 `JOB` 指向新建的空目录。

```sh
"$PY" -IB scripts/inspection/buildings/install.py --report "$JOB/buildings.json"
node --import tsx scripts/inspection/buildings/witness.ts "$JOB/walk.json"
```

- `sites/*.json` 声明楼号、地块、作者与输入指纹。以各区 `src/districts/<区>/buildings/*.glb.xz` 为可还原的上游单体。解包后校验 GLB、内嵌贴图、三角数和来源。修改单体须同步原件与稿件依据。原始母工程、实拍及私人参考留在作者侧。
- 每个地块只允许一个接管者。先核对 `prior` 与 `withdraw` 对应的旧壳、旧梯、可见面和碰撞。旧入口铺装、邻楼、道路和树不随包围盒整体删除。若底图指纹变化，应重取上游证据再重算。
- 使用刚性变换放置楼体。由实测地面、门槛、原踏步和路面共同决定铺地。指定的原树按原编号与移栽前坐标校验。对同面修整核对来源与面积，模型渲染和接触保持同源。没有依据的内景和楼梯保持关闭。
- `id` 标识稿件，`asset` 标识运行资产，`site` 关联所属区域，`parcel` 关联原建筑实体。保留旧地点和已签署的存档前驱。各区模型按需加载，空间接触共享一个 `buildings.bin.gz`。

## Blender 程序材质

先看导出的 GLB。红砖、窗帘或马赛克砖在 Blender 里有颜色，进游戏却变白时，先检查着色器中的程序节点是否烘焙。能用原贴图、原顶点色或原底色时保留原件。运行端不会用材质名猜颜色。

确实缺底色时，在楼栋的 `sites/*.json` 写入 `proceduralColours`，用 `blend` 和 `glb` 记录母件和导出物 SHA-256。`linearRGB` 按材质原名给出 0 到 1 的线性 RGB 三元组。只影响丢失底色且没有颜色顶点的批次，玻璃透明度和铺地处理仍由原规则决定。原件改动后须复核色样。用下列命令检查来源、导出色和几何归属。

```sh
"$PY" -IB scripts/inspection/buildings/paint_test.py
```

HS-032、HS-037、HS-042 和 YS-008 的色样取自对应母件中主着色器的 Base Color。音乐楼两种窗帘玻璃使用混色节点两端的均值，门侧大理石和毛石取石料色带两端的均值。这里只恢复近似底色，细小纹理仍需单独烘焙。

## 新一批

先在独立工作区准备本批所有输入和安装项，按已有分组填好 `group`。检查改动范围后才用 `--install "$GROUP"` 写入。上一批交付后用新组名，避免压平前驱。更换稿件后恢复该批起点再装配。若 `install.py` 不带 `--install`，只验证差异。

```sh
"$PY" -IB scripts/inspection/buildings/install.py --install "$GROUP" --report "$JOB/fitted.json"
"$PY" -IB scripts/inspection/sitefit/bake_courses.py --write
node --import tsx scripts/inspection/buildings/witness.ts "$JOB/routes.json"
"$PY" -IB scripts/inspection/sitefit/refresh_flight.py "$JOB/flight" --install
```

检查首尾落点、双向实走、旧入口、屋面支撑与地方搜索。屋面采点只证明该表面有支撑，通往屋面的路线另验。再跑干净副本的字节复建、地形检查、旧存档恢复与网页实机。按同机位观察远近和微动，核实门廊、砖面、铺装、树木与邻楼，保留变化前后的对照。若路口被截断或原名错配，保留原版，先查来源。

## 替换边界

1. 分区作者画出的立面、雨棚和屋顶设备可能超出旧建筑地块。先在原绘图器取出对应宿主，再凭源页、三角数、颜色和坐标签名核对。不得用矩形范围擦除背景。教一和教二用 `legacy_facades.py` 重建旧窗墙。温氏综合训练馆多出的斜切角由 `old_gym.py` 从实际连通的棚顶和梁找回。艺术学院的服务百叶仍由旧层签名绑定，生成 `art24Roof.json`，加载中保留旧壳。
2. 检查新模型内的止滑条、踏面、窗框和楼板。把有依据的同面交叠按真实交界线切开，重新插值 UV。只有显示面需要修整时，沿用原件派生的支撑。门口与外路按两个方向各走一次，核对落脚高度和树号。相邻道路共享一个块并不代表修改了同一角点。
3. 对照 `tests/map-building-packets.test.ts` 锁定每批的旧楼、暂未加载的新楼、实走和前驱恢复。测试脚本会检查旧面能否在等待时显示、接管后消失，以及相邻路面是否保留。换底图前应先复查原始地址，必要时重取 `tools/terrain_survey/bind_grade.py` 的相邻地面。

## 同一块地面有多个作者时

先对旧版与候选运行 `scripts/inspection/sitefit/review_pair.py --base "$BASE" --head "$HEAD" --out "$JOB/pair" --actions --streets`。检查草地穿过硬地、门口断面、相邻色差和道路。沿入口低视角再看一次，特别注意路缘的窄三角。取证时保存相机、世界坐标、页、块、显示面和原始父面。

当地形或旧楼裁剪变化，先重建道路，再从未应用最终接缝的场景取样。下列命令接在 `bake_courses.py` 之后、航拍之前，在独立的空目录输出，避免旧数据混入。

```sh
S=scripts/inspection/sitefit
node --import tsx "$S/survey.ts" "$JOB/fixed.json"
node --import tsx "$S/capture.ts" "$JOB/survey" -1600 -1152 1600 832 2 --authoring --substrate --paired
node --import tsx "$S/capture.ts" "$JOB/live" -1600 -1152 1600 832 2 --authoring --courses --unseated
"$PY" -B ../tools/terrain_survey/bind_grade.py --root . --fixed "$JOB/fixed.json" \
  --survey "$JOB/survey" --client "$JOB/live" --out "$JOB/grade.json"
cmp "$JOB/grade.json" src/view/grounds/gradeJoins.json
"$PY" -IB scripts/inspection/buildings/grade_claims_test.py
node --import tsx --test tests/ground-grade-joins.test.ts
```

如果生成结果有差异，用页与块比对发生变化的行。核对上游楼体实际撤下面、父面、边界高程、材质及颜色，确认与既有地面修改相互独立后才更新对应签名。替换地块与路面不得同时改同一个父面。检查跨块共边、转角和远近两档，保留原有台阶、无障碍坡道和导航。通过实走、存档和实机复核后，统一重算航拍。
