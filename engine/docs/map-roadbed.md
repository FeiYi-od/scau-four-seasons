# 道路、路肩与坡脚

当前版本的[装配顺序与复测](map-assembly.md)包含后续的场地、路面和跨层通行处理。下文数据保留各版路基的原始调查结果。早期东侧服务路 `1052608578.0` 穿过建筑 `957193796`，现已在保留原墙体的前提下增设游戏绕行线，见[道路来源](../content/authoring/roads/qnsouth.json)。

道路编译器从校园路网选出待复核的段，按原始街道网格和 WSP 三角形测量路面，再生成独立的 `campus/roadbed.bin.gz`。生成器不会写入正式地图、原始 Blender、WSP 或上游调查。运行版没有地名判断。移除这一层即可回到原来的接触与渲染。

## 复现

在引擎根目录运行。RAW 指向与当前校园版本一致的解码结果，需要 `inputs.json`、`base.json`、`groups.json`、`streets.raw` 和 `under.f32`。脚本核对源版本与文件摘要。输出目录必须是新目录。下面给的是此工作树的原始调查路径。

```sh
RAW=local/map-integration/shape/stages
OUT=local/map-integration/roadbed/new-run
R=scripts/inspection/roadbed
node --import tsx "$R/build.ts" "$RAW" "$OUT"
node --import tsx "$R/walk.ts" "$OUT"
node --import tsx "$R/reserve.ts" "$OUT" content/authoring/structures/entrances.json.gz
node --import tsx --test tests/map-roadbed*.test.ts tests/map-site-cuts.test.ts
```

按当前整装内容保留其他 layers，只用生成的 `ref.json` 添加或替换同路径的引用。包放在整装目录下的 `public/campus/roadbed.bin.gz`。独立测试使用临时清单，重复生成和回放时会先从测试清单剥离已有 roadbed。原清单始终不变。整装读写分离，STAGE 需含已装配的 content、public 与 src。把 CHECK 设为独立的检查目录。

```sh
node --import tsx "$R/walk.ts" --stage "$STAGE" "$CHECK"
node --import tsx "$R/sweep.ts" "$RAW" "$CHECK/sweep.json" "$STAGE"
node --import tsx "$R/review.ts" "$CHECK/sweep.json" "$CHECK/review.json" "$STAGE"
```

## 数据如何对齐

- `scripts/campus/decode.mjs` 导出的地表来自连续高度场，`scripts/campus/surface.py` 以 2 米为间距生成支撑。教二西侧的 R69 街面另外修过坡度，仍保留在街道模型中。原始路面、基础和土层采用不同的三角形对角线。同一个平面位置会出现土层穿过沥青、实际站立高度却更低的情况。
- `source.ts` 逐顶点回查 R69 街道组和来源面号，`clearance.ts` 裁剪路面与土层的真实投影，求解基础顶点需要下移的量。保留坐标、原面和接缝，禁止植被再次把交叠面抬回路上。现有几何查询会同时报告原面与修正后的顶点。
- `fit.ts` 在原有 2 米网格两片三角面上按 25 厘米间距测量拟合误差，限定每个顶点相对实测面的偏移量。`aprons.ts` 按需要加密到 50 厘米。路面高度直接来自原三角形。岸边低处的高程由 `scripts/campus/banks.py` 单独产生。岸坡仍采用原样，只有经过签名校验的干燥路面采样可以改变。
- 运行时同一份细分数据同时驱动 `SurfaceData.height`、Agent 路面查询和 Rapier。每个接触格只有一层地形。离开区块后随原碰撞页回收。网格边上的样本在两侧区块采用同一地址，卸载、重建不改变接缝。树根只保留原有的实测锚点偏移。
- `dry.ts` 对每个采样影响的六个三角面做水体和岸边石台投影相交测试，窄于网格的水缝也参与检查。`audit.ts` 从实际打包数据重新计算全部有效位移和遮挡。坡面、桥、双层路、台阶、建筑和现存室内地面须分开检查。
- `reserved.json` 的 reserve 是后续作者应避开的原网格顶点集合，按 `i + j * cols` 寻址。refinedCells 用 `i + j * (cols - 1)`。可选入口索引会检查从门槛至外接近点的完整路径，覆盖原门宽并加上完整网格对角线余量。

## v12 数据与边界

基于源版本 `d6991615be2ba2b407329827e34f15ae2f6de513`，包摘要为 `b76fb62a2e7e774f69a8da0b8f4712fe367ae23331d0ca1c67b561fbf830503f`，共 13,375 字节。两次独立生成的包内容相同。全校扫描覆盖 551 条来源线共 53.26 公里。按 1 米间距筛查的 275,669 个单层样本里，地面低于可见铺装至少 18 厘米的候选由 357 降至 65，高于铺装的候选由 496 降至 478。消除 310 个候选，未新增。筛查候选还包含真实台阶、相邻墙体与建筑底下的旧铺装，不可直接据此改高度。

8 条来源道路上共 22 趟正反向实走，计划总长 516.07 米。只在每一趟开始时设置起点。每隔 5 个物理步记录一次，2,357 个脚底样本平均误差 1.47 厘米，95 分位为 2.53 厘米，最大 10.24 厘米。全部到达且观测点均有支撑。回放会对缺失可见面、离地、未到达和超限误差报错。

350 个原始网格顶点、16 处已锚定树根和 2,588 个细分高度差参与校正。394 个地表格分布于 20 个区块，每区块最多增加 1,320 个三角面。7,948 处有效位移未与 11 个水体或 5,821 片岸石相交。2,282 个受影响的 R69 沥青采样在二次贴地后未见土层反盖。729 个实测门阶的 6,151 个路径点与保留区没有重叠。

检查输出中 `proof.json` 保存源校验、面号、各处测量和修正依据，`audit.json` 保存水域和遮挡核验，`walk.json` 保存正反向轨迹与每次落脚的可见面。审查结果按位置保留物理支撑、身体空间、前后净空与原面来源。东侧 1052608578.0 在建筑 957193796 处确有墙体，测试只覆盖可通行的东段，未删除墙体或道路。

## 西南门粤汉路与剩余疑点

v14a 在 v12 上增加西南门进场路。RAW 还需同批次的 `life.raw`，并在生成与回放时都加 `--gate`。用独立新目录运行。

```sh
OUT=local/map-integration/roadbed/forecourt
node --import tsx "$R/build.ts" "$RAW" "$OUT" --gate
node --import tsx "$R/walk.ts" "$OUT" --gate
node --import tsx "$R/reserve.ts" "$OUT" content/authoring/structures/entrances.json.gz
```

按上面的安装方式试装后，可以再次回放。入口表可选，传入时会标出距实测门阶路径三米以内的候选及最近的来源行号。

```sh
node --import tsx "$R/walk.ts" --stage "$STAGE" "$CHECK" --gate
node --import tsx "$R/sweep.ts" "$RAW" "$CHECK/sweep.json" "$STAGE"
node --import tsx "$R/review.ts" "$CHECK/sweep.json" "$CHECK/review.json" "$STAGE" content/authoring/structures/entrances.json.gz
```

`gate.ts` 追溯到源对象的 14 片铺装。首段高于来路，沿第一对三角形逐渐接回铺装标高，边线和中线的 6 片标记跟随同一坡面。原稿、路面范围和停车位置不变。进场方向增加三条不同偏移的往返测试。停车侧路线止于客车前，继续向前的碰撞查询命中 `fleet.coach.yuehan`，记录在 `walk.json` 的 continued 中。

v14a 包摘要为 `7ca64a3d4f6a63d08a4508de6634a3967af23b97a94c5873765d414af07443a0`，共 15,480 字节。两次独立生成相同，关闭此选项后仍可生成原 v12。校正 468 个原网格顶点、16 处树根和 3,017 个细分样本，涉及 23 个区块的 461 个格子。10,229 处有效位移未碰到受保护的水体和岸石。推荐避开的原网格顶点共 1,054 个，与 729 个门阶的路径和门宽检查均无交集。所有 28 趟测试到达终点，计划总长 768.07 米。新增 6 趟脚底与路面最大误差由 20.3 厘米降至 6.4 厘米。

以相同的清单与相同的空间键比对，原先的 853 处候选消除 338 处，未新增。剩下的 515 处必须结合实际支撑审查。180 处对应踏面，65 处另有实体地板，61 处身体与墙相交，8 处有上盖和挡墙，28 处存在更高的可见表面。另有 53 处邻墙、83 处临近入口、21 处临水。余下 9 处地面偏低、7 处偏高。分类按上述检测的优先级互斥，墙边、水岸和入口附近仍可能存在真实缺陷。原始采样、可见面、双向射线与支撑结果全部保留，分类不会删除模型或改变游戏行为。

## 贴岸道路

v15 保留 v14a 的全部网格。部分铺装末端距离真实岸石只有两厘米。移动 50 厘米格仍会牵动石台下的岸坡。因此 `--edges` 在同一个 roadbed 文件里存储额外的可流式加载路面，不占新的层位。它从五条来源道路筛出紧邻岸线的高差面，按岸石、水面投影裁剪，沿原三角形插值高程，再对厘米量化后的结果复核。支撑页始终附带原接触、几何和导航摘要。每个输出面在 `roadbed.edges` 中对应一个 `[路段ID, 来源页键, chunk, fragment, face]`，顺序与页和面序号一致。合入其他补充数据时请保留整个原始头和尾部的接触字节。几何查询的 `source.edge` 提供页边界和逐面索引。

```sh
OUT=local/map-integration/roadbed/shore
node --import tsx "$R/build.ts" "$RAW" "$OUT" --gate --edges
node --import tsx "$R/walk.ts" "$OUT" --gate --edges
node --import tsx "$R/reserve.ts" "$OUT" content/authoring/structures/entrances.json.gz
node --import tsx "$R/walk.ts" --stage "$STAGE" "$CHECK" --gate --edges
```

摘要 `cbab952b5032d615eb38af985d203e4448421bc3367d47180901521810c322b8`，21,064 字节，两次独立生成一致。190 个原始面生成 12 页共 284 个接触三角形。逐面反查原稿，顶点与原平面高差最大 5.31 毫米。所有中心点都有对应的渲染面，无草地反盖。接触三角形与水面和岸石的最小分离轴间隙为 5.37 毫米。原网格加路面外接范围保留 1,371 个顶点，与实测门阶无重叠。

加入贴岸支撑的采样仍然参与同一套筛查，`edgeChecks` 保留原地面和实际支撑两种高度。275,669 个样本中，原来 853 个疑点减少至 493 个，没有新增，含原有 21 个临水和 1 个邻墙点的改善。18 趟临水实测的对照组中，原先有 8 趟未到终点。试装后 18 趟全部到达，峰值脚底误差由 1.004 米降至 4.81 厘米。共 46 趟，计划总长 934.07 米，4,276 个落脚采样均有支撑，平均误差 1.42 厘米，95 分位 2.33 厘米，最大 10.09 厘米。

水边步道 `857432458.0` 的 3 到 6 段回放沿中心线。第 5 段向水侧偏移 20 厘米时，逆向行走仍可撞到真实凸起的 `surface.quay.-18.-7`，不宜把这条偏移线当作全宽净空。保留石台和原水底。

## 侧坡、路缘与门阶交界

v16 增加 `--verges`。输入还需 `content/authoring/structures/entrances.json.gz`，来源校验和写入 proof.json。华农长江路、黄河东路、原校医院旁、体育馆西北坡脚等候选沿原曲面逐点复查。保护 729 处有方向与宽度的入口，保留真实墙线、桥面和现有覆盖层。输出中 `rejects` 按 50 厘米采样键保留原因。对经过原网格角点的局部变化，使用 4 厘米整数倍位移，并在相邻网格精确消除插值造成的外扩。门阶、岸石和相邻低处仍归各自的原始支撑管理。

```sh
OUT=local/map-integration/roadbed/verges
node --import tsx "$R/build.ts" "$RAW" "$OUT" --gate --edges --verges
node --import tsx "$R/reserve.ts" "$OUT" content/authoring/structures/entrances.json.gz
node --import tsx "$R/walk.ts" "$OUT" --gate --edges --verges
node --import tsx "$R/walk.ts" --stage "$STAGE" "$CHECK" --gate --edges --verges
```

摘要 `d052549fd86b33eac6c3ffbfb3e8808b50f0164388a1e629f0ed5b68c0d7918d`，25,254 字节。两次独立生成一致。与入口相交的保留点为零。11,620 处网格有效位移均未触及水体或岸石。增加 20 趟往返，计划总长 171.7 米，最大脚底原始误差由 34.33 厘米降至 8.82 厘米。总共 66 趟 1,105.77 米，5,101 处脚底样本平均原始误差 1.44 厘米，95 分位 2.54 厘米，最大 10.09 厘米，无离地与缺失支撑。脚底胶囊在横坡上会比中心下方的路面高。对新侧坡额外记录接触射线和切面理论值。理论高差为 `RADIUS × (1 / 法线竖直分量 − 1)`，不改变回放结果或实际高度。原有 46 趟仍按原始平均误差验收，20 趟侧坡分别核验接触与切面误差，全部路线的原始峰值限制不变。

本轮基准有 478 个剩余候选，比原始筛查少 375 个，未新增。四个没有被其他标签覆盖的点均保留，等待结合其他作者的入口与楼体版本判断。华山路两点紧邻现有 land 切片，东侧服务路一点位于建筑 957193796 旁，西跨街桥一点接近桥梯。未移动建筑或挖掉桥下支撑。

## 地图落点和 Agent 反查

路面高于底层地形时，导航以前会取到已经埋住的岸坡。现在 `SurfaceData.roadHeight` 只在有签名的 roadbed-edge 页内查询对应三角形。上层桥面仍优先，普通地形、水域、挖空位置和完整净空下的独立道路保持原标高。没有修改路径代价或步行与车辆控制。`SurfaceData.height` 保留地面和水底计算语义。Agent 查询可以传入一片 `surface.roadbed-edge.*` 的 ID，也可在原坐标查询 `probe.navigation.pavement`。它含实际命中的面号、源路段与 WSP 面、图层摘要及原始归档签名。

```sh
node --import tsx "$R/navigation.ts" "$CHECK/sweep.json" "$CHECK/navigation.json" "$STAGE" --stage
```

本地试装也可以将最后的目录替换为 OUT 并去掉 `--stage`。脚本校验筛查与当前装配一致。v16 独立试装的 162 个贴岸路网样本里，67 个需要取到较高的真实铺装面，最大可见面误差 4.31 毫米。其余 95 个保留原地面。全部 12 个接触页都能直接以 ID 反查可见位置。其中 67 个上层样本原导航允许 47 个作为通行点，另外 20 个仍有既有道路代价、岸边或阻挡约束。以上数字分别报告高度与通行性。

## 西园临街退役踏步

编译与回放附加 `--treads`。要求同次解码的 `retired-steps.json`、`walk.json`、`ground.raw`、`height.f32`。编译器只受理已复核的 618 组，逐一检查两个原始踏面都在退役范围，原始场景中已清空，旧的两套高程仍指向踏面，路肩露出真实铺装。用原解码器的撤除踏步后高程恢复两点。位于建筑裁切范围内的格点仍参与外缘插值，故同时更新两点，但保留全部原来的地形裁切标记。

`roadbed.land` 携带原始接触页键、三角形总数、变化的顶点编号和原、新标高。它只处理地形切片。挂载时在改动地形前检查原有面数、旧标高和目标插值。原来的实体、法线朝向、楼板及开口位置不变。试装中 `surface.land.-36.-16` 的 31 个三角形保留原始序号，四个位置对应十二个重复顶点。地形签名或实际标高冲突时拒绝装配。

    node --import tsx "$R/build.ts" "$RAW" "$OUT" --gate --edges --verges --treads
    node --import tsx "$R/walk.ts" "$OUT" --gate --edges --verges --treads
    node --import tsx "$R/walk.ts" --stage "$STAGE" "$CHECK" --gate --edges --verges --treads

v17 独立回放中，华山路六条路肩线双向实走，最大脚底误差从 42.8 厘米降至 1.9 厘米。累计 78 趟，计划 1,213.77 米，5,617 个足底采样，无离地或支撑丢失。729 处门阶走廊与占用范围没有交集。全校筛查还剩 476 个候选，其中两个待复核的独立点分别临近东侧实墙及西跨街桥。以上六条路线只覆盖露天铺装。沿原始路网几何中线进入饭堂西侧开间时，原版与 v17 均存在楼板缺口，需要按建筑来源另行处理。

## 西园饭堂十个临街开间

`--arcade` 独立恢复原稿已有的楼板与外墙接触，需同次解码的 `walk.json`。原模型 `models/xiyuan/plan.js` 的西墙控制线和 `architecture.js` 的 `buildWestArcade` 定义了十个开间。原铺底约 56.94 米长，实际网格顶部为 2.168 米。改动前，这里只剩地下层约 −2.57 米和更高楼层的接触。编译器从原 WSP 找出与这组结构的材料、尺寸、姿态匹配的 20 个楼板面和 248 个外立面三角形。玻璃、立柱、窗下墙、端墙均保留原位置。不会生成额外外墙盒、延长道路或填掉地下层。

    node --import tsx "$R/build.ts" "$RAW" "$OUT" --gate --edges --verges --treads --arcade
    node --import tsx "$R/arcadeWalk.ts" "$OUT" "$RAW"
    node --import tsx "$R/arcadeWalk.ts" "$CHECK" "$RAW" "$STAGE"
    node --import tsx "$R/walk.ts" --stage "$STAGE" "$CHECK" --gate --edges --verges --treads

接触数据附在 roadbed 中已有的岸路页之后，3 页楼板和 3 页外立面随物理块加载。只将楼板列为支撑，不改变导航地形。每个接触面都保存开间号、WSP 原页键、块号、块的起始面数与对应面号。局部替换若裁掉或移动其中一面会直接报冲突。可用 `mapGround` 传入 `{"schema":1,"id":"surface.roadbed-arcade.-36.-16"}`，或在这一层按位置查询，从 `source.arcade` 获取实体宿主 317102401、开间与来源。门前分级编译仍需保留原始 roadbed 的支持表、页表、元数据和二进制尾部。

v18 与 joint14b 其余图层的试装中，十开间逐间从原有内堂地板走入并原路返回，另有 3 条室内纵线及 1 条临街道路双向通行。28 趟共 495.896 米，2,284 个落脚采样，没有离地、支撑缺失或找不到可见铺装的情况，最大脚底偏差 2.08 厘米。十个开间的柱体、窗玻璃和窗下墙共 30 次物理探测全部命中，地下层仍然存在。另复走 v17 原来的 78 趟全部通过。沿街立面保留原稿中的实墙，进入这排开间要从内堂走。
