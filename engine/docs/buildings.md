# 建筑、地基和屋面

主数据为固定来源 `d6991615be2ba2b407329827e34f15ae2f6de513` 的导出。空间层保留原 WSP 顶点序号、分片、材质和世界 XZ。只读原场景、原接触和竞赛馆 GLB。新内容由一个可选的 `atlas.layers` 项提供。无此项的地图继续使用原有坐标及存档键。

## 复算

在 `engine/` 目录运行。需要 Node 依赖和 Python 3.11+、NumPy、SciPy、Shapely 2。实测版本 3.13、2.5、1.18、2.1。新建空工作树时先生成配对快照。若已有正常解码的 `local/survey`，可将第一行的输出改成新目录，后续命令加 `--source-pair 新目录`。编译器核对两份已装配输入的每个源层。保留至少 2 GB 本地缓存空间。

```sh
node scripts/campus/decode.mjs "$PINNED_CAMPUS" --audit-pair local/survey
python3 -B scripts/campus/architecture.py --output local/structure-review --check
python3 -B scripts/campus/architecture.py --lookup 218d25ed8f60b907:8360
python3 -B tests/test_architecture.py
node --import tsx --test tests/contact-layers.test.ts
```

`--check` 在写入新目录后核对正式层压缩包散列及解压字节。制作新版本时省略这个选项。缓存默认位于 `local/architecture-cache`，源版本、分组、回放代码或中间输出改变时会拒绝使用，可指定新的 `--cache` 路径。重放对照 4,209 个 WSP 页的原始解压字节，保留分组、稳定排序、替换标记及原三角索引。克隆后第一次运行会重建临时血缘表，浏览器和发行包均不需要它。

产物在 `--output` 新目录内。复核 `summary.json` 的来源、逐地块残差、支撑计数与未处理原因，`catalog.json` 列出部件和页。采用时安装 `architecture.bin.gz` 并合入输出 `atlas.json` 对应文件引用。若另有带签名的岸线或替换层，维持岸线、建筑、站点替换的依赖次序。已完整纳入华山、西园退台和环廊，勿再叠加退台试验层。基础场景或接触改变后必须重新编译。存档兼容表由整图版本统一更新。

## 判断依据

* 原始高度从 `split/ground.raw` 与 `unassembled` 各层提取。在同一量化坐标系按三角有序 XY、材质和重复次序配对。出现重复数量变化时跳过歧义。对 532 个常规地块要求原始墙脚、墙高和边界吻合。恢复整栋统一基准，保留各翼原始高差。仅下延原地基下端，按实测地面留埋深。原有墙体空缺保留。
* 对重叠窗组只沿相同材质的整条三维边成组，歧义处再核对楼层高度。基准转换不改变原始门窗尺寸。16 个另行制作的高模按 `structures/datums.py` 所列原分组基准调整上部。单独保护车辆投影、已有低位台阶和靠地端点。游泳馆分段斜屋顶与西端回转坡道保留已有坡度。
* 每个已有接触三角的三个顶点都须与可见墙体投影一一匹配，容差 8 mm。质心只用于找候选。新屋面从可见实面派生，按厘米量化后去除退化面。高模依照表面朝向、天空遮挡、局部顶点与原面检验选择，保留陡峭收边。低退台从原站点、明确的标高、颜色、平面范围和法向共同识别。环廊按原坡面登记。禁止用建筑轮廓填满天井或生成跨层斜面。
* 语义部件按 `host.role` 稳定寻址。角色为 `shell`、`window`、`detail`、`roof`。一个建筑的多组同类三角可属于同一部件。统计中的 faces 是登记面数，matched 是对应的旧接触面数，added 是新增的真实接触面数。并非所有窗扇都能独立开合。
* 运行时使用 `surfaceFor(def)?.layers`。无画面查询可用 `components(host?)`、`component(stableId)`、`note(host)`、`source(contactId)`。屏幕拾取中对 `tile` 调用 `component(tile.page,tile.fragment+tile.sourceFace)`。同一组值可用 `--lookup PAGE:ORDINAL` 回溯，其中 ORDINAL 是后两项之和。例中西端回转段对应 built 装配面 134388，原始面 135612。原有非建筑实体优先保留自己的拾取 ID。

## 独立实测

```sh
QA_OUT=local/roof-check node --import tsx scripts/qa/roof-landing.ts
QA_OUT=local/roof-check node --import tsx scripts/qa/roof-decks.ts
QA_OUT=local/roof-check node --import tsx scripts/qa/roof-climb.ts
npm run test:floors
npm run test:routes
```

建筑单层试装版在 574 个已登记地块各选一处可容纳角色的源面，松手 1.2 米，站稳后前进并停下。实测 574 处均可落脚和行走，支撑必须属于预期建筑，且脚底胶囊与最近的实际支撑三角间隙不超过 35 mm。可以给第一条命令传地块键复测。另有西园、华山低翼和环廊共十处测点。第三条从华山 22 栋前地面实际发射腕索，松开、越过屋面并跳回地面，输出逐 tick 轨迹和输入记录。三项都只在初始位置使用调试姿态。后续地图若授权退役某栋建筑，原楼的点应从测试清单剔除，替代模型应单独重测。

单独的几何普查每米在建筑范围向下投射，筛去植被、水面、近地物和微小面。原图 406,399 个候选，1,752 个在接触面 35 mm 以内。建筑层装配后 406,513 个候选，403,879 个吻合。射线测量不含角色大小，和真实落脚测试口径不同。细瓦、饰物、退台缝边和极窄陡坡仍可能产生偏差。测得一处能落脚不能推出整栋都有楼梯通顶，也不能由此认定缺失的屋面、楼梯或室内已经建好。

### 可选的阳台与外廊

复算带有 `balcony` 部件的版本，在编译命令后加 `--balconies`。其他版本省略这个参数。导出仍为同一份建筑层，不能同时叠装两份。复测新接触时运行以下命令，允许追加单个地块键。

```sh
python3 -B scripts/campus/architecture.py --output local/gallery-review --balconies --check
QA_OUT=local/roof-check node --import tsx scripts/qa/roof-balconies.ts
```

板面和板底取自同一栋楼的原始墙体分组。每片要求材质、层高、进深、朝向和三个角都吻合，而且向下 18 cm 只有唯一配对。挡边、盖顶、扶手和隔墙的三个角都必须落在相应层板边。保留原接触能覆盖的竖面，补全其余真实面。板底和栏杆可以挡住角色，不额外登记为楼层。碰撞量化直接使用原标高，避免相邻渲染页使用的 1 mm 和 2 mm 网格产生厘米级台阶。按 `campus.plot.<地块>.balcony` 可追查本栋的楼板及附属结构。

在单独装配这一选项时，162 个地块匹配 1,872 块楼板。对应 188,452 个原模型三角，沿用 14,658 个竖面接触，另加 173,794 个接触。包体比同版未选该项多 749,307 字节。测试在每栋选一个净空合适的开间，从下方向上核实板底，再让玩家从上方 55 cm 处落地、走动和停下。162 个开间全部通过，其中 22 个跨物理分片。没有逐间核验所有住户，也没有把玻璃窗改成入口。选择此项后要重录旧轨迹并重新核对地图存档版本。
