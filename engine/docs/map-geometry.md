# 从游戏拾取追到原始三角面

`geometry` 只读当前游戏编译的空间包。坐标为米，顺序是东、上、南。将 R79 模型的世界 XZ 传进来可以调查旧版同一位置。输出中的 `atlas.source`、`geometry`、`contact` 和 `layers` 标识这次实际读取的版本。原始面号只在对应压缩页和片段内有效。

```sh
npm run -s agent -- schema --only=geometry
printf '%s\n' '{"schema":1,"xz":[-464.735,-95.577]}' | npm run -s agent -- campus geometry
printf '%s\n' '{"schema":1,"face":{"page":"6b6637b1fcaed0d9","chunk":9,"sourceFace":294}}' | npm run -s agent -- campus geometry
printf '%s\n' '{"schema":1,"xz":[-476.253,-160.665]}' | npm run -s agent -- campus geometry
printf '%s\n' '{"schema":1,"point":[-715.0789,24.292,-81.436],"limit":3}' | npm run -s agent -- campus geometry
printf '%s\n' '{"schema":1,"face":{"page":"63af8dde86fdf726","chunk":7,"sourceFace":1757}}' | npm run -s agent -- campus geometry
```

前两次查询对照档案馆的现状和原件。旧屋面标高 30.572 米，按页号仍能读回，`placement.status` 为 `retired`。当前 GLB 与新的 `central-archives-roof` 支撑面在该处都是 16.73 米。`layers` 只列仍生效的 WSP 面，不能用它推断替换后的 GLB 高度。第三次查询的教学科研楼仍保留原 WSP 屋面，可对照 24.05 米原标高、24.051 米结构标高及 1 毫米接触差。

- 游戏里用 `wushan.pick(u,v).hits` 取含 `tile` 的单条命中，再把 `{schema:1,hit}` 编码成 JSON 输入。GLB 和树木等其他来源请分别用 `parts`、`ground`。坐标查询按页包围盒选取，长屋面可能跨越页中心所在的格子。批量读取可复用 `const read = geometryReader(def)`，其解码缓存上限 12 MiB。首次编译地图仍会完整校验资源。
- `xz` 从最高层向下，`point` 先列与输入 Y 最接近的层。返回的 `levels` 是该处所有 Surface 支撑层。同一页可能含多层，用 ID 和 Y 共同定位。`layers[].nearestLevel.delta` 等于可视面高度减支撑高度。`cover` 属于遮雨几何。通行、头顶净空、固定箱和动态物体需另查运行时。`limit` 为 1 至 40，分别限制面层和立面，`stats` 保留截断前的数量。
- `selected` 给出原始三角面、材质组、颜色或纹理坐标、物理分卷和偏移。分卷名相对 `public/`。面号和块号从零起算，`fragment` 是页内本块之前的三角面数。远景简化面可引用多个源面的顶点，分别列在 `sourceFaces` 和 `sourceCorners`。屏幕命中的实际三角形及其到源几何的距离另列在 `rendered`。`hosts` 只接受来源表的明确关联。`plots` 是扣除内院后的平面轮廓候选。
- 启用结构高程层时，`selected.triangle` 仍为原始 WSP。高程修正后的角点在 `selected.structural.triangle`，宿主和构件在 `component`。法向、面积、层高与覆盖按结构几何计算。`layers[].rawY` 为同一三角面在修正前的高度。屏幕拾取能提供逐角编号时，`rendered.distanceToSource`、`rendered.distanceToStructure` 分别量出对应点的偏移。无编号时量到三角面最近点。额外支撑层的 `source` 可校验父几何、父接触包和本层摘要。
- `reach` 从正东开始向南，每隔 45° 裁剪一次近共面三角形，最多探查 1.2 米。法向绝对点积须大于 0.9995，中心外推高差小于 25 毫米，射线上的间隙超过 5 毫米就中断。最低到达 1.19 米、朝上法向分量至少 0.8、位于最高层 5 毫米内、属于主结构页且在轮廓楼基上方超过 2 米时列为 `roofCandidate`。挑檐、棚顶和屋面设备仍需复核。窄踏步和斜坡各自保留倾角。近垂直面另列 `walls`，`riser-size` 仅指高度接近踏步。

## 校园抽样与立面复查

```sh
node --import tsx --test tests/map-geometry.test.ts
node --import tsx scripts/inspection/map-geometry-audit.ts > "$OUT/columns.json"
node scripts/campus/decode.mjs "$PINNED_REPO" --audit-pair "$OUT/stages"
node --import tsx scripts/inspection/map-geometry-rigid.ts "$OUT/stages" > "$OUT/rigid.json"
node --import tsx scripts/inspection/map-geometry-glazing.ts "$OUT/stages" "$PINNED_REPO" "$OUT/rigid.json" > "$OUT/windows.json"
```

`OUT` 为已创建的独立工作目录，`stages` 要尚未创建。`PINNED_REPO` 是本地校园仓库的 d699161 工作树。前三种查询和建筑轮廓抽样都不依赖它。立面对照会重放固定版本的原有离线解码器。

未装结构高程层的 d699161 导出有 574 个建筑轮廓，每个最多取 3 个内部采样点。1,720 列中有 1,269 列的宽阔上表面与最近的 Surface 层相差超过 8 厘米，涉及 501 个轮廓。这项检查定位漏接触候选，不能统计可登顶楼栋。

用于独立归档时，给抽样命令追加根目录参数，或在测试时指定 `WUSHAN_GEOMETRY_TEST_ROOT`。归档根目录包含 `content/campus/atlas.json` 和全部已引用的 `public/campus` 资源，须保留同一父几何和接触包。窗面对照可在 `rigid.json` 参数后追加相同根目录和 `--pairs`。此时归档还需 `upstream.json` 与 `plots.json`。`pairIndex` 以 WSP 页摘要和页内面序号标识原始窗面配对，面序号等于片段偏移加片段内源面号。

窗面用游戏的 `paneCorners` 识别，按源组与面号核对抬升前后的平面位置、颜色，再逐角对照 WSP。190,934 条可比的原始水平边中，44,984 条抬升后高差变化超过 5 厘米，均与原始高程格网采样差相符，偏差小于 3 毫米。压缩引起的边高差误差最大约 3.86 毫米。重放门前构件、接缝、土壤和路面处理未移动这些窗面。93,654 对共对角线的面中有 745 对跨页，最大接缝 4 毫米，12 对角点编码不一致，2 对材质变化种子不同。统计单位是面边和配对，不能直接换算成窗户数量。

`active` 只在归档包含结构高程时返回，测量加载结构层和场景 CPU 拟合后的窗边。按 5 毫米和 5 厘米分别记录恢复与遗留情况。窗面接缝检查追踪原来共用对角线的两片三角形，对照同一源角点的三维距离。`openedSeams` 统计原本不超过 5 毫米、加载后超过阈值的配对。`seamExamples` 记录前 200 对的大缝，包含面号、原始来源、结构宿主及裂缝宽度。离线源面修复以 `repair` 单列。

`rigidTable` 只处理原始 `walls` 层。以业已登记的原地坪和目标楼基确定每栋的统一升降量。排除专项模型、叠加包、壳体边线总长不符、归属不清和跨组共点冲突。表内 `runs` 为零基的源组、起始面、面数、地块序号。导入方使用 `const resolve = rigidProjection(capture,table)`，随后取 `resolve(frame,face)?.p` 的三角形世界坐标替代原逐顶点地形升降。无返回值的面继续原流程。楼板、屋顶、门槛和碰撞应沿用同一楼体平移量，禁止在已刚性修复的楼体上叠加。

原始表包含 457 个轮廓的 851,336 个三角面。源面投影复查中，391 个轮廓上的 33,327 条偏斜边恢复原有水平，剩余 11,657 条仍需处理。十八号楼上述示例的边高差从 2.320 米恢复到 0。东实、泰山 13 栋均未套用通用立面修复。以上是源面验证，未写回游戏包。

## 东实独立试装

```sh
python3 -B tests/map-geometry-inspection.py
python3 -B scripts/inspection/map-geometry-eastlab.py "$LAB" > "$OUT/lab-signed.json"
python3 -B scripts/inspection/map-geometry-contacts.py "$OUT/stages" "$OUT/lab-signed.json" --route "$STUDY/source.json" > "$OUT/lab-contact.json"
```

需要 NumPy。`LAB` 指向 `r79_blender_lab.py` 输出的 `lab` 目录。`--route` 为可选参数，使用东实试装的实际步行路线。两份结果都只输出 JSON。

1. 可视几何表的 `spans` 为页摘要、块号、首面、面数。只接受三个对应角逐坐标差均不超过 5 毫米的面，允许顶点顺序不同。旧面最长轴至少 20 毫米，新面至少 12 毫米。基线命中 119,876 面，最大误差 4.70 毫米。附近钟楼和车辆均不得按楼体包围盒一起裁掉。新模型若只接一部分，需按实际加载的对象重新筛选。
2. 接触表的 `spans` 为原始 Surface 页键、首面、面数，按原始序号一次筛选后再压紧。以源三角形最长平面边重新计算立面，逐条比对 `obstacles.f32` 与厘米量化接触面，排除歧义项。4,795 面共 50 段，`evidenceColumns` 对应每一行的完整出处。替换前需复核两份摘要，新模型结构和接触应同时就绪。
3. `proximity` 使用 1.76 米身高、0.29 米半径，每 3.5 厘米对路径邻近的旧三角面作保守距离检查。旧台阶路线靠近 `surface.wall-urban.24.17` 的 984、985、1210 至 1213 号面，这六个面在替换表内。检查只覆盖旧接触页，角色实机行走另测。

## 窗面接缝的离线复核

`active.remainingByTag` 按原始组统计仍偏斜的窗边及高程构件覆盖情况。`coverage` 用窗边中点到平面轮廓 1.5 米以内的候选数量分类。`unresolvedNearPlot` 只列仅有一份候选的记录，仍需查看具体源面。

`active.paneRepair` 仅对原始 `walls` 中同涂料且共用完整对角线的矩形窗生成修复建议。候选墙段与窗线的横向距离不超过 22 厘米，正弦偏差不超过 0.01，覆盖窗宽至少 60%。必须恰有一个候选宿主，且原地坪至目标地坪的平移量能复现已登记的另一片窗面。已有双片同属的窗若与唯一候选不同，另列 `wholePane.review`，不自动重分。

`repairs[].change.page` 和 `ordinal` 是待重新归属的 WSP 页及页内面序。先核对 `geometry`、`active.layers`、`change.active` 和 `witness`，再在上游结构编译阶段按 `part` 确认归属，重算相关接触。量化高度 `change.y` 用于验算。清单不会写回地图。应在生成新包后重跑同一检查，防止修复旧缝时拉开另一扇窗。纯函数测试可运行 `node --import tsx --test tests/map-geometry-pane-pairs.test.ts`。

## 试装、退役和碰撞编号

```sh
printf '%s\n' '{"schema":1,"contact":{"id":"surface.wall-urban.24.17","sourceFace":984}}' | npm run -s agent -- campus geometry
printf '%s\n' '{"schema":1,"contact":{"id":"surface.wall-ground.31.15","activeFace":1}}' | npm run -s agent -- campus geometry
printf '%s\n' '{"schema":1,"face":{"page":"f647a6b352435262","chunk":4,"sourceFace":0,"child":8}}' | npm run -s agent -- campus geometry
printf '%s\n' '{"schema":1,"face":{"page":"2950f329a51f6197","chunk":15,"sourceFace":77,"child":1}}' | npm run -s agent -- campus geometry
```

- `contact.id` 使用完整接触页键。原始 `sourceFace` 与压紧后的 `activeFace` 二选一，均从零起算。返回原始 `triangle` 和现行 `activeTriangle`，退役面保留原面号与放置来源，`activeFace` 和 `activeTriangle` 均为空。整页替换时仅在首次明确回查该页时读取已校验摘要的高程层目录。
- 当前几何剖面排除所有退役的 WSP 面。明确输入旧 `face` 仍能取回原角点，`placement.status` 分别以 `retired` 和 `lowered` 标记替换和降高。附近受影响的数量按候选三角形平面包围盒统计。新 GLB、固定实体和原遮雨层分别核查，不把 WSP 剖面的空白直接解释为空房间。
- 重新分片的远景底面共享一个原始面号。额外的 `tile.child` 和 `structural.triangle` 标记当前子面。屏幕拾取提供世界角点时可反推子面，原 WSP 不变。
- 华山泳场这条命令可查到母面 77 的第一片补面。省略 `child` 可读母面及 `selected.rimChildren` 的起始编号和数量。补面排在已有铺装子面之后，奇数尾部的退化占位不编号。`rim.donor` 是补缝前的块内面序，`rim.index` 是该条命令内从零起算的三角面序，`rim.stamp` 与地形层摘要可用来核对来源。
- 补面沿用母面宿主。降高面缺少直接登记时，仅当放置记录的模型摘要与当前资源一致且只有一个固定实体引用时，`hosts` 才补列该放置实体，如 `district.hsroads.pool`。
- 按坐标查询时，补面出现在 `layers` 或 `walls`。可见面跨出母面时不外推原高度，物理支撑仍以 `levels` 和实走为准。
- 修改跨页补面后，重采 `--authoring --seam-plan` 并重新封装地形层。`groundEdges.rimBounds` 仅记录越界页，六个数依次是向外取整到毫米的 XYZ 最小值和最大值。分区索引在首帧加载前合并这些边界。用 `node --import tsx --test tests/ground-rim-bounds.test.ts` 核对原 WSP、相邻落点、远景和清退重载。
- 在完整试装目录执行 `node --import tsx scripts/inspection/map-geometry-audit.ts` 时还会检查每个裁切块与每个压紧的接触页。`placements[].retiredComponents[].orphan` 表示整组可视面已移除、附加支撑却仍生效，修复前应按构件 ID 和原始来源检查。窗面对照的 `active.placement` 单列刻意退役的旧窗面和不完整配对。

## 逐条定位待复核的窗边

在 glazing 命令的归档目录参数后传入 `--issues`，输出的 `active.issues` 按剩余偏差绝对值降序排列。只列出原先与当前偏差都超过 0.05 米的边，新增问题另见 `introducedOver5cm`。运行 eastlab/review.ts 会把有版本标记的独立清单写入试装目录的 `窗边复查.json`，同时检查总数和重复地址。

每条 `query` 可以原样提交给同一版的 `geometry`。用 `query.face` 和三角面内 `edge` 定位游戏显示面，用 `tag`、`sourceFrame`、`sourceFace` 找到上游几何。`xz` 是边中点水平坐标，`change` 是引入地形后的有向高度差变化，`current` 是现有层下的剩余偏差，单位为米。`part` 来自实际构件索引，`near` 只列 1.5 米以内地块，不自动认领屋主。统计单位为边，同一扇窗可能包含多条边。
