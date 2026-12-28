# 试装与回装

## 确认由谁接管

在已安装依赖的 `engine/` 运行。`BASE_REV` 是目标分支合入前的提交，`JOB`、`PY` 见[测试环境](inspection.md#测试环境)。

~~~sh
node --import tsx scripts/inspection/library/impact.mjs "$JOB/plan" --base="$BASE_REV"
node --import tsx scripts/inspection/library/tree-roots.ts "$JOB/trees.json"
~~~

- 比对 `plan/README.md` 和 `impact.json` 的旧址、新址、邻居、传送分区和待核路径。`--base` 覆盖已跟踪文件的工作树差异。未跟踪文件另起一次，用 `--path=仓根相对路径`。移动或移除时加 `--previous=旧图册目录`，同底本取件加 `--reuse=目录/reuse.json`。见[构件与试烘焙](../../../../engine/docs/campus-components.md)。
- `source-only` 需要导出并回装，`site-only` 只有位置关联，`check-export` 仍要核对内容。按[校园美术库](../../../../engine/docs/campus-art.md)检查 `data.version`、`data.audited`、`data.issues` 与实际指纹。`revision` 回到导出源查变更，核对来源和资产是否匹配。
- 并行施工按[预留清单](../../../../engine/scripts/inspection/library/terrain-owners.json)对照场地键、游戏 XZ 边界、WSP 页和原树行号。`reservedBy` 表示预留，`host` 表示已装配归属。复核树木位置、移栽前后别名和独立树池。只有接管完成后才根据新基线更新预留。
- 同一条路在挂高程前后都要做共边校验。在 `engine/` 执行 `node --import tsx scripts/inspection/sitefit/bakeRoadWelds.ts`，从两套原始支撑分别重算。两次的原面归属、折点、量化结果和反向边必须一致。若只有成品启用了拼缝，预留区即使只差 1 mm 也会报变动。此时回到原路面检查投影顺序，保留逐面检查和预留边界。
- 现场模型缺失时，从[共用地形工作台](../../../../tools/terrain_survey/README.md)按授权的旧图和底本查 `impact.py`、`job.py`、`site_studio.py check`、`section.py`。记录门槛、路肩和转角的锚点、宿主与高程。私有底图、路径和 Blender 母工程留在本机。

接入独立楼栋时先查 [楼栋装配与实走](../../../../engine/scripts/inspection/buildings/README.md)。按地块核对旧壳与旧梯归属，试烘焙门口至既有道路。保留旧传送名与树号，分别核对旧屋顶存档、新屋面支撑和抵达路线。

## 对照同一片现场

同时要查模型重导、接点和不同楼层时，优先走[接入现有路网](shared-roads.md#在投稿前试烘焙)。它会调用下方同一套试烘焙，已生成的 `trial/` 直接复用。

在基线和装配候选的 `engine/` 分别运行上下两行。两次使用相同坐标和同一个 `JOB`。下例选取华山 19 栋一带。局部试烘焙需要支持 WebP 的 Pillow 和 C++17 编译器。

~~~sh
"$PY" -B scripts/inspection/sitefit/trial.py "$JOB/before" --box -1324 -391 -1250 -381 --border 5
"$PY" -B scripts/inspection/sitefit/trial.py "$JOB/after" --box -1324 -391 -1250 -381 --border 5 --against "$JOB/before"
~~~

看 `after/index.html` 与 `trial.json`。核对真正比较到的范围、像素、高度、锚点和邻居。没有旧高度场时只能比较清单。上方航拍可能只看到屋顶，仍须在遮挡下[查脚下与通行](inspection.md)。

铺地交叠时，求双方三角形裁切后的交集，比较各角点和相交对角线。草皮露头、共面闪烁和原本位于铺装下的草坡分开统计。保留原始边界、树干底圈、灯座和平台高度，确认旧址没有残留碰撞，邻区仍有支撑。道路换版按[地表装配](../../../../engine/docs/map-assembly.md)分开采集无贴面的路基和最终铺装。

## 优化后先定位哪一层变了

| 现场 | 最小可复核对照 | 处理位置 |
| --- | --- | --- |
| 近看正常，后退后出现三角缺口或透出底色 | 固定视线越过分区和细节切换距离，分别列出上表面在各级的面积、原页和批次。切回近处再看一次。 | 同一楼梯、路面和屋脊会因三角形大小落入不同级。按来源补齐连续的上表面，再测驻留页、实际绘制面和上传预算。 |
| 人物停稳后脚底悬在草坡上，旁边台阶却正常 | 先从脚下垂射，记录首个可见面、物理支撑和停稳后的脚底高度。对照同一母面在切分前、场地贴地后、终版装配后的高度。沿三角面内部和两侧邻区一起取样。 | 检查整片草坡的下压量是否又用到了每个子面。用实际挂载的台阶和门前铺装限制回填。跨区同一角点一起求解，换层或不同精度的边保留原状。复算后核对边界和上方铺装，参看[地形装配](../../../../tools/terrain_survey/RELIEF.md#分区重烘)。 |
| 站定清楚，移动时反复闪白 | 固定光照、时间和风，同机位连拍作静止对照。再用等距小步往返，记录反复变亮变暗的像素和前两次命中的材质、坐标、父面。 | 先判断哪个面应该在上。只处理被覆盖区域及共边，保留背面、邻近踏鼻和原渐变。两片同材质相交不一定是闪烁来源。 |
| 接缝两端吻合，中段露线或陷脚 | 在直边两端、短边中点、对角交叉和相邻页取样，按最终量化精度复算。沿道路两边、中心和交界转角分别往返。 | 长边对多条短边时，每个分点都要落回同一个面。检查横向坡度和车轮接触，保留独立楼层。 |
| 看见桥面却撞墙，或桥下被吸到桥上 | 同一 XZ 记录踏面、桥下、水面与墙的 Y。桥两列、坡带、反方向、桥下分别测。 | 用原桥面生成分层支撑。水底和上层分开，保留墙柱、栏杆。检查水中旧档和桥头旧档。 |

复建有三次观察。先在未挂载地形包的底本采原格网，再以 `--authoring --relief-plan` 记录分割前的真实原面和全部角点权重，最后只用 `--authoring` 查看完整装配。单传 `--relief-plan` 不会进入分割前采样。若把修整后的草皮拿去算原高程，重新导出时就会改坏相邻地块。

行政楼车道曾出现近处路面正确、拉远后路基穿出的情况。按[复建说明](../../../../tools/terrain_survey/RELIEF.md)用同一份分割前采样同时核对 `admin_bed.py` 的交线和 `--courses` 的远近层。五号楼西侧铺石则要分别检查正在使用的原面和退役原面，核对三个角的颜色，确认旧墙没有提前消失。对应检查位于 `ground-paving-bed.test.ts`、`ground-stone-course.test.ts` 和 `map-entrances.test.ts`。

只变更装配层时，先从同一基线取出旧包。在仓根运行下列命令。`CANDIDATE` 是临时试装的 `candidate` 目录。公开地形包即可独立比较，无须测绘底图。

~~~sh
git show "$BASE_REV:engine/public/campus/relief.bin.gz" > "$JOB/before-relief.bin.gz"
"$PY" -IB tools/terrain_survey/grid_delta.py "$JOB/before-relief.bin.gz" \
  "$CANDIDATE/relief.bin.gz" --assembly-only > "$JOB/grid-delta.json"
(cd engine && node --import tsx ../tools/ci/terrain-installed.mjs "$CANDIDATE")
~~~

`sameSurvey` 核对底图、接触、父层顺序和原始测量字节。局部入口的支撑改动另见 `entrySupports`。若意外失败，用 `boundsXZ` 和 `firstPeakXZ` 定位最早出现差异的阶段。上游测量或有序依赖确实换版时去掉 `--assembly-only`，说明更改来源，并按实际差异范围复查相邻地块。同坐标框才可逐点比较。

`terrain-installed.mjs` 用当前源码核对候选目录的 `atlas.json` 和 `relief.bin.gz`，逐块检查已签名铺装、草地和查询地址。传入候选目录的绝对路径，省略参数则检查已装版。`world` 会自动检查已装版。试烘焙只读取当时已经装入的地形，画面未变不能证明新配方已生效。

## 分区更新后的复算

按[分区重烘](../../../../tools/terrain_survey/RELIEF.md#分区重烘)从同一装配输出独立候选。路缘、草根和门前嵌条的源签名属于区域改高前的坐标系。重放到游戏后，再复查施工后的场地、脚下地形和远景。任一层只改摘要，都可能掩盖旧面重新穿出的问题。

地形和新模型一起变更时，最终试装按以下顺序验收。

- 抽查路口、台阶、种植带和陡坡。按原页、块、源面和分片内面序配对，检查不同网格精度下的共同边。分层道路、台基、挡墙与水岸保持原来的承重关系。
- 比较草坡与铺装在交叠多边形每个角上的高度。报告最差位置、净距与旧址差集。仅采道路中心或源网格顶点会漏掉横穿步道的长三角面。
- 先在近景装入分片，再交给远景。抽查旧页卸载前后同一位置的颜色和拾取父面。新增子面使用终态范围，保留原面归属。
- 用最终土面检查桌面和手机各自的树干底缘，核对移栽后的树号及宿主。碰到空洞或多层支撑时按来源复核，不要把整棵树移动到上方平台。

- 入口与相邻道路用原始三角、最终三角、可站立层三份数据比对。碰撞与渲染应指向同一地块。路肩、围栏和有落差的台基检查导航终点能否从道路一侧实走到达。
- 共同边界分别取端点和沿线折点，处理跨格距误差。跨坡长边两侧同时细分，检查原面归属、正面积和外轮廓。两侧同号楼也可能由不同作者提供，不能按名称合并。
- 只在远景消失时先查静态转交表和源页是否已退出。只看单页会把已移交地面误报成空洞。近景退场后再回到原地，核对材质、阴影和拾取的页、块、原面。

## 只有地形包或上游依赖改变时整校重烘

依照[地形包复建](../../../../tools/terrain_survey/RELIEF.md)准备有权使用的 `elevation.npz` 和临水步道工作包。以下步骤由持有相符输入的装配方执行，公共 CI 无须这些资料。

1. 在当前基线的独立副本按依赖顺序合入新场地。保留旧版回退依据。`rebuild_world.py` 只会在临时挂载摘下唯一的末层 `campus/relief.bin.gz`。它后面已叠入新层时，先在装配副本整理顺序。不要拿旧 `atlas.json` 覆盖新地图。
2. 用全新目录执行 `--review`，必要时加 `--keep-samples`。[留样复核](../../../../tools/terrain_survey/RELIEF.md#留样复核)用同一批坐标和独立种子，列出共同样本和单侧缺失。签名、宿主和面号变动要从新来源重新取样。接缝签名不匹配时，先[按原边核对归属](regressions.md#重烘后边界签名改变)，逐处查看 `review` 和 `refused`。
3. 检查 `owners.json` 的跨边界地面与预留、`grades.json` 的共同格点和场地共边、`walk-surfaces.json` 的穿出面积与峰值。带树和临街地块同时核对 `planting.json`、`root-contacts.json`、`street.json`。依[树木共建](../../../../engine/docs/trees.md)用 `id`、`alias`、`earlier` 查同一株。桥下、挖空和水岸分层复查，别将坡下土面抬到通行层。
4. 确认同版后按下表把 `--review` 生成的四份候选一起装入试装副本，在另一空目录执行 `--review --verify`。再验收游戏实走和受影响的旧存档，交由发布方用同一装配重建正式航拍、分区索引和迁移凭据。`--reuse-unchanged` 只能复用画面、高度和边界仍一致的分区，局部试烘焙目录不可直接安装。

| `candidate/` 中的文件 | 仓根下的位置 |
| --- | --- |
| `atlas.json` | `engine/content/campus/atlas.json` |
| `relief.bin.gz` | `engine/public/campus/relief.bin.gz` |
| `ground_rims.receipt.json` | `tools/terrain_survey/ground_rims.receipt.json` |
| `roadCourses.json` | `engine/src/view/grounds/roadCourses.json` |

## 从路面坐标找回可重烘的原面

先在[草皮与草叶](regressions.md#草皮与草叶)区分叶片、草层和铺石，记下实走时的 X、Z、脚下高度和上表面。只在硬地自身低于承托时使用分段贴合。入口有真实高差时另查门槛、路沿和楼梯。

在仓根用本次 `--review --keep-samples` 留下的 `samples/seams`。这一步已经应用实际场地、树根和路面分割，还能查到封边前的原面。以下三个命令分别查看启林北 48 栋的一小段、重算完整登记、预览其中的四个跨页接面。均只向标准输出写 JSON。

~~~sh
SCENE="$JOB/试烘焙/samples/seams"
PROBE=tools/terrain_survey/inspect_paving.py
"$PY" -B "$PROBE" "$SCENE" --box 1139 -468.9 1139.35 -468.6
"$PY" -B "$PROBE" "$SCENE" --site qilin-48
"$PY" -B "$PROBE" "$SCENE" --site qilin-48 --box 1138 -469.09 1141 -467.6 \
  --source f2ae2015d07781e6/13/615,617 --source 8a9b57d24825d497/46/0,8
~~~

- `candidates` 列出与框相交的可见清单原面、层级、颜色和三角坐标。仍可能被建筑、台阶或其他路面遮挡。确认命中来源后再沿共边查邻面，跨出框的原面也要看到另一端。
- `samples` 记录拟合节点离支撑的距离，单位为毫米。核对 `previous` 和 `proposal` 的页、块、面和来源指纹。只有整个地段、相邻页和两端过渡都核实后才更新 [铺装登记](../../../../tools/terrain_survey/paving_profiles.json)。第三条只是局部复核，保留该处完整登记。
- 换了 Blender 底本时，按新坐标和命中面重新取件。若 `unchanged` 为真也要看新版支撑，地面标高变化可以不改变原件指纹。脚下高度正确而草皮穿出时，只处理硬地确实覆盖的草角和相邻共边，保留裸土、树根和坡口。
- 完整复建还会检查原有封边和远近层，单次预览不含这些检查。运行 `tests/ground-paving-profiles.test.ts`，按原机位对比压缝、共面、跨区加载和双向移动。站立抬脚、门阶过渡、露天平路分列记录。

## 路面拉远后消失

先确认近景的拼接、承托和原面都正确。只改了分层、显示距离、遮罩或绘制顺序时，可从已装配的公开模型单独复算远景路面。无需测绘母图。在仓根运行，默认只校验。结果确需更新时再执行第二行，核对差异并连同源修改一起提交。

~~~sh
"$PY" -B engine/scripts/inspection/sitefit/bake_courses.py --report "$JOB/courses.json"
"$PY" -B engine/scripts/inspection/sitefit/bake_courses.py --write
(cd engine && node --import tsx --test tests/ground-course-stream.test.ts)
~~~

- `roadCourses.json` 记录细节层退场时仍要保留的路面。每张面和宿主都要能回到同一底本、块、原面与装配面。新底本不能沿用旧面号。先核对坐标和来源，更新选面依据后再复算。
- [打包脚本](../../../../engine/scripts/campus/roadCells.ts)把这些路面和可转交的路缘放进地表小包，四个相邻地块最多共用一次下载。保留另有专用遮罩或分层的整页。不要把生成的小包加进源库，也不要为了几片路缘延长整栋楼的加载距离。
- 在相同画质和路径下，靠近、退出、回头，包含跨地块的斜视角。分别看地面第一命中、近远是否双绘，以及两端的请求字节、丢页、缓存峰值和耗时。先排除首帧着色器编译和反射突增，不能只看整站容量或平均帧率。
