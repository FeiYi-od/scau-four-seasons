# 从地面步行到高处

以 d699161 的 WSP、接触包和当前建筑层为共同来源。下面是可选装配，原始地图不随脚本运行而改变。

```sh
node --import tsx scripts/inspection/ascent/build.ts local/ascent-package
node --import tsx scripts/inspection/ascent/walk.ts local/ascent-out --trial
node --import tsx scripts/inspection/ascent/survey.ts local/survey
node --import tsx --test tests/map-ascent.test.ts
```

生成器在新目录输出三个文件。组装时把 `ascent.bin.gz` 放入目标树的 `public/campus/`，将 `ascent-proof.json` 中的 `ref` 追加到目标树的 `content/campus/atlas.json` 的 layers，把 `campus.ascent.json` 放入目标树的 `content/packs/`。同时撤下引用和内容包即可还原。安装后运行 walk 命令时省略 `--trial`，使用当前版本完整世界，输出另选新目录。命令末尾可只给路线名，例如 `hs12-4f hs13-5f`。

`--trial` 在内存加载相同的接触层与两块外露起步石；输出的 version 来自试装前加入实体的编译定义，实际层列表另列在 layers。每条路径只在创建 World 时设定室外出生点，之后全程使用 look 和 move。每帧保存脚高、地面状态与向下的支撑命中。恢复、无支撑、未到目标高度或未走回原入口会失败。华山四条退台路线还须经六人间走廊到达本楼的屋面层。原临时门槛已由两翼的楼板取代，见[华山装配说明](huashan.md)。

## 能走到哪里

| 路线 | 实测范围 |
| --- | --- |
| hs12-4f、hs12-5f、hs13-4f、hs13-5f | 从华山东门爬楼，经 12 栋或 13 栋西端走廊进入 17.40 m、20.90 m 两级退台，步入 5 米以上再返回。 |
| hs、js、xy | 圆塔五层、教三六层南廊、西园正门至湖侧三楼用餐露台。 |
| bridge、loop | 西桥入口、跨街桥、主馆西楼梯下至广场；同入口转向西端回转坡道。 |
| south、gallery | 主馆南梯至环廊；主馆东梯登北廊，再从西侧观众楼梯下行。 |
| east | 训练馆室外 39 级至辅房顶层平台，停在玻璃幕墙前。 |

建筑层 9008ad5b 下，12 条路线合计 3,058.14 米，115,200 帧，852 个检查点，未发生脱离地面或脚下无支撑。原版复测四道西端出口、训练馆东梯和西桥入口，六条均中途受阻或掉落。上述米数含往返和共用路段。

## 可复查来源

- 华山原稿 `src/districts/huashan/dorm_12_13/architecture.py` 3040–3124 行保留走廊开口，3304–3345 行是退台和女儿墙。原 site-nav 的 hs.walls 索引 196、198、211、213 却多出四个 2.117 米高的盒体。生成器先检查原盒坐标、页地址、当前 WSP 净空和门槛下的楼板，仅按原页顺序撤回 48 个碰撞面。四处约 14 厘米宽的缝由原板高程裁出接触带。Agent 查询举例为 `{"schema":1,"contact":{"id":"surface.building.-34.-12","sourceFace":518}}`。安装前有实体，安装后 retired 为 true，原坐标依然可查。
- 体育馆 `src/campus/arena/gym.py` 355–380、395–428 行。保留已装的 7 级桥梯，恢复另 26 级和训练馆 38 级花岗岩踏面，最上一级取真实窗槛外露窄面。玻璃按两个原始面阻挡。两个入口的起步石是游戏新增的可见固定实体，按原来首级和地面高差设定，无隐形斜坡。
- survey 命令接受 `scripts/campus/decode.mjs` 生成的目录；若不带目录则只查当前登记。输出按地块列出屋面接触三角数、近水平面标高及投影面积、入口、原始楼层和坡道资料。投影面积按面加总，重叠面未去重，不能用作测绘面积。楼层片、坡道段、锚点都不能单独证明能从地面走上去。
- 基础版共有 574 处登记屋面，25 处有关联锚点。site-nav 包含华山、西园、教三三组分层资料和竞赛馆馆外站。西园后场二层低屋面与湖侧用餐露台互不等同。华山主屋面 24.40 米处的楼板按原稿封顶。教三六楼南廊标高 24.292 米，主屋面约 28.22 米。此包不开放这些封闭屋顶。东实单独验收。

## 教三西楼梯的独立屋面出口

教三原稿 `src/districts/history/jiaosan/_b1.py` 的 stair 给出两跑共 22 级、踏深 0.32 米、层高 3.93 米。`_b2.py` 的 north_entry 在西塔平面坐标 (43.45, 38.45) 画了五层楼梯，到六楼改画栏杆。屋面整板没有洞。`_b3.py` 在它上方画了梯房和 1 米宽门，原始 WSP 的梯房仍是实体方盒。

`jsrf` 是**游戏补建**。沿用原西梯和门址，延长后墙和檐口到转角平台，补齐六楼到屋面的两跑、扶手、护栏和打开的门扇。保留外墙窗、邻接屋面、女儿墙及其他塔楼。原有三层精度中的门、实心梯房、封口栏杆和整板水平面按源块退役。仅替换原 36 个封口碰撞面、4 个水平面和 4 个檐边面。新接触和 GLB 共用建模函数，铺装缝与防滑条等装饰不进入碰撞。

先备好已安装建筑层的独立工作副本 `$stage`，可共存东实、超市、道路与 `ascent`，验证时还需要该目录可读取 `src`。可直接导入同步函数 `installJiaosan(stage)` 或在仓库运行以下命令。

```sh
node --import tsx scripts/inspection/ascent/jiaosan/install.ts "$stage"
node --import tsx scripts/inspection/ascent/jiaosan/walk.ts "$stage" "$stage/jsrf-route.json"
node --import tsx --test tests/map-ascent-roof.test.ts
```

生成器核验 WSP 页号和三组校正后源三角指纹，写入 `public/models/jsrf.glb.gz`、`public/campus/jsrf.bin.gz`、`content/packs/campus.jsrf.json` 和 `jsrf-proof.json`，最后原子更新副本内的 atlas 清单。恢复时同时撤下新增文件与 `campus/jsrf.bin.gz` 引用。结构层的 SHA-256 变动后需重新安装，缺失父层、源三角改变或与其他站点争用同一物理页或几何块都会报错。查看原楼板可查 `{"schema":1,"contact":{"id":"surface.architecture-roof-205503549.-22.-4","sourceFace":9}}`。

建筑层 `5c6b007f` 的联合试装中，从北入口外到在用主屋面再原路返回 238.66 米，共 10,992 帧。转角平台实测脚高 26.272 米，穿门 28.232 米，终点支撑为 `surface.architecture-roof-205503549.-22.-4`。全程每帧落地且有支撑。第 5,200 帧有一次踏面接触事件，角色当帧仍前进约 0.029 米。轨迹保留全部事件记录和脚高，可与新联装再比较。

## 数信楼和总馆的踏面

`buildAscent(root)` 输出的 `pack` 和 `bytes` 需成对装入目标树。旧版数信楼东阶首面三点不等高时，生成器识别旧指纹，维持原 140 面和两处起步石。新建筑层恢复刚性基准后，按 WSP 原页、块、面号、材质和投影面积额外纳入 434 面。高度已经由建筑层投影，总馆沿用 R74.3 共用平台，无需再施加一遍负 12 厘米的修正。明细和 R60 两份路线元数据的 SHA-256 见 `ascent-proof.json` 中的 `flights`。

- `lib1` 对应图书馆总馆地块 614119184。从原南广场走完整座 32 级宽梯、门槛和首层门厅。石阶芯体与饰面相差约 3 厘米，选用整宽芯体承托，承托点不会卡在细石材接缝。R60 元数据的目标还包括 1B 书库，这次只验证到门厅。
- `sx5` 对应 58 号数信楼地块 8503651。投影后的道路与首级差 82 厘米，按 R60 东入口的接近坡度补一块可见石坡，实体 `ascent.sx.apron`。从道路入楼，踏过室外 8 级和室内 8 跑共 96 级，到达五层楼梯厅。高层有梯面不代表每间教室都有室内模型。

两条用例会随新包参与全量走测。也可在联装副本内执行 `node --import tsx scripts/inspection/ascent/walk.ts checks/flights sx5 lib1`。

## 按地块查实走记录

在装完所有建筑和接触层的副本中生成走测记录，最后运行目录校验。输出文件需为新文件，旧版本轨迹或标为 trial 的轨迹会被拒收。若只执行部分走测，只有对应路线才计入目录。

```sh
(cd "$stage" && node --import tsx scripts/inspection/ascent/walk.ts checks/ascent)
node --import tsx scripts/inspection/ascent/jiaosan/walk.ts "$stage" "$stage/jsrf-route.json"
node --import tsx scripts/inspection/ascent/dorm9/walk.ts "$stage"
node --import tsx scripts/inspection/eastlab/roof/walk.ts "$stage"
node --import tsx scripts/inspection/ascent/access.ts "$stage" "$stage/content/authoring/roof-access.json"
```

`src/adapters/mapAscent.ts` 导出的 `mapAscent(world, request, root)` 读取作者目录，浏览器和世界运行时均不依赖该目录。未安装目录时返回 available 为 false。版本、几何签名、接触层和地块归属必须匹配，过期分页游标无效。每个文件记录 SHA-256 供外部复查，重新生成目录时会重新核对实走文件。

| request | 结果 |
| --- | --- |
| `{"schema":1,"kind":"main-roof"}` | 有主屋面终点的地块及其已验证路线。 |
| `{"schema":1,"id":"8503651"}` | 按地块号、实体、入口或调查编号查看标高和路线。 |
| `{"schema":1,"route":"jsrf"}` | 单条路线的世界坐标路点、往返距离、支撑及证据来源。 |
| `{"schema":1,"kind":"unverified","limit":12}` | 未有实走路线的地块。下一页保留筛选条件并带上 cursor。 |

joint7 联装版共有 574 个地块，10 个有指定终点的往返记录。18 条逐帧核验，东实两条按到达点及运行汇总核验。20 条共 219,204 帧、4,778.73 米，距离含共线路段。教三和东实的主屋面路线均在末段补建。分类表示已走到的目标，不能证明从任意方向可达，也不代表途中全部原始装饰几何均有碰撞。

## 启林南 33 栋与教五 A 栋

`buildAscent` 在已核对的校正层上增加两处。输入仍是冻结校园 d699161，接触从该版本原始 WSP 踏面和平台计算。`ascent-proof.json` 的 `qilin` 段含两份校核资料的哈希、区块与面号、投影到毫米的几何签名。老版地形仍走原兼容分支。当前建筑层如改变投影面，重建会拒收，需重新核对。无原件支持的屋面、封闭门和后方房间全部保留。

- `qn33` 从西侧室外经敞廊走完 16 跑 144 级，再沿九层外廊走出梯厅。源程序 `scau-four-seasons@5aaecd1/src/districts/qilin_south/model.py` 的 stairs33 及 cross_gallery 对应 0.356 米踏深、1.224 米踏宽及 8 处错层平台。首层大底板只取至外廊内边，避免把封闭房间一起设为可走。未跨入 32 栋。
- `a702` 使用 R63 A702C 的 front 路线核对方向、门洞和终点。旧稿最前段位于当前地形之下。从同一平面坐标的现地面出发，只接入仍可见的扇形入口 11 级、走廊、室内 12 跑 120 级、门槛、过道和自修室。每个转角的 6.2 厘米收边石均按原面纳入。未变更 A702 的门扇，也未接管同轮廓其他楼栋。
- joint10 副本内通过逐帧复测。前者 245.49 米、9,576 帧，后者 339.02 米、12,404 帧，均为往返。每帧支撑命中且未离地。复现时在已装新版的副本执行 `node --import tsx scripts/inspection/ascent/walk.ts checks/ascent qn33 a702`。如已产生同名轨迹请另选输出目录。

## 原始三角面净空复核

`node --import tsx scripts/inspection/ascent/clearance.ts "$stage" "$out/楼梯返修.json"` 复用同一目录已有的实走轨迹，输出可回查的源面、命中高度、脚下静态支撑差和中心线净空。sites 是按地点列出的复核点，包含已在游戏侧处理的来源差异。walks 只列出有同版本轨迹并适用 WSP 三角检查的路线。原始面地址为页哈希、块号及块内零基三角序号，可用地图几何接口重查。

采点间隔约 9 厘米。除了向上测最近遮挡，还沿行进方向在三个高度测穿面。仅覆盖该步行中心线、原 WSP 两层近景和已装的高程修正，不覆盖独立 GLB、角色宽度、离线目录中缺席的路线，不能作为实际建筑的净空结论。

### R78 同址门阶

原稿依据为 `scau-four-seasons@5aaecd1/src/districts/{taishan,south}/model.py`。模型实际高度取冻结校园 d699161 对应页的原始三角形，经建筑高程层投影。保留原稿的实体墙、门和高低台差。泰山 4 栋东侧门是作者明确写成关闭的灰门，只恢复街面到下沉门廊的外露踏面。旧阶清单里的 102 行仅与上层装饰相叠，继续保留。

| 原 doorfinal.csv 行号 | 实走编号 | 可复核的范围 |
|---|---|---|
| 2、4 | ts3 | 泰山 3 栋，东侧 35 级，经天井至西街 |
| 6 | ts4w | 泰山 4 栋，西坡至服务中心门前 |
| 8 | ts4e | 泰山 4 栋，东侧下沉灰门外的 8 级 |
| 65、61 | ts7w、ts8w | 泰山 7 栋、8 栋各自的西沿街铺装 |
| 68、62 | ts78 | 两楼间的共用停车平台和两侧接坡 |
| 64 | ts8n | 泰山 8 栋，北侧铺砖路与办公室外阶 |
| 98 | j6 | 第六教学大楼，西南两跑共 34 级及平台 |
| 114、115 | xyas、xyan | 原乙组膳堂，华农酸奶文化馆南、北阶 |

`scripts/inspection/ascent/r78-retired.json` 列出 13 个候选的原始 NPZ、CSV、站点及 WSP 地址。单凭清单不会启用新梯。架构层写入的退役记录要能匹配源签名，旧入口支撑页必须已撤，贯穿两端需要同时安装。新旧同块、不同面的情况允许并存，同一片面发生重叠会中止编译。`r78-source.json` 中每块记录为 `[page, chunk, [first, count, ...]]`，原始面号从零开始。签名与面组不匹配时重新核对源模型，禁止按包围框批量修剪。

上表只描述复测目标。执行 `walk.ts`、`access.ts` 和 `clearance.ts` 后查看与联装版本一致的凭据。只有逐帧触地、真实踏面支撑命中和双向往返均通过的路线才能进入 Agent 索引。查询 `id: "doorfinal.csv#62"`、`id: "ts-dorm-08"` 或原站点 SHA 可回查相关地块。查询 `route: "ts78"` 时两栋楼共享同一条实测轨迹。检查 `walks[].stairCheck` 中的缺失面组、最大脚高偏差及超过 30 厘米的采样点。30 厘米用于发现支撑和可见面错层，不参与玩家移动判定。

北门 115 行还包括原稿 `terrain74/model/lower.npz` 的三段旧地基。初次撤掉落地阶和侧壁后，站在新踏面仍会撞到高约 52 厘米的混凝土挡边。回查定位到旧地基 5586、5641、5642 号构件，顶高 −0.305 米。按各构件八个顶点核回共 30 面，保留左右路沿 5585 和 5587。新阶附近其他横向地基低于踏面，未批量删除。
