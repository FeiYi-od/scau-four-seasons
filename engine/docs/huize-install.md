# 惠泽亭的可选包和复验

两笔提交只提供工具，不会修改现有地图。安装器将指定的地图数据与当前检出的引擎源码复制到新目录，原工程是回退版本。新增地点 “惠泽亭 · 西阶” 从 [-827.182335, -9.554112, 207.435511] 朝向亭内。保留原“惠泽亭”观景点 campus.lake。两者与建模原点、桌面和亭内铺装分别登记。详见 [双底本、旧亭和地面证据](huize.md)。

## 在独立副本验收

以下命令在 `engine/` 目录执行。需要 Python 3.10+ 和项目已有 Node 依赖。安装包单独保存，不提交 Blender 文件、媒体、地图数据或编译成果。先查目标项目 content/campus/atlas.json 的 layers 中 campus/architecture.bin.gz 的 SHA-256。按对应列核对来源，选不同版本时不要把结构层指纹手改成一致。

| 目标 | 结构层 SHA-256 | 本次对应的 bundle.json SHA-256 |
| --- | --- | --- |
| 地图基础版 | 9008ad5b5f491edbdbbfa196608cfab7f918b68b9cc97e2b2aba4db4e3be75e6 | 03a3b5694518bb79bb8c285417a7fafe946ee95052708e1fddbcfdbd8068d9c8 |
| assembly9 六层版 | 673d85c4eeffb79b22378e5db1184f2210c07aebc68c7dba23cde7876ad96647 | cd388083a9deb9c2ddb33fce7f36a94af9e407df8ce43783de8d6524d82a55fe |

```sh
# BASE 指向含 content/campus/atlas.json 的地图目录，PACK 为匹配的包目录。EXPECTED 从可信交接记录取。
H=scripts/inspection/huize
OUT=local/huize/new-trial
python3 -B "$H/check_bundle.py" "$BASE" "$PACK" --expect "$EXPECTED"
python3 -B "$H/bundle.py" mount "$BASE" "$PACK" "$OUT" --expect "$EXPECTED"
node --import tsx "$H/witness.ts" "$OUT" "$OUT/stances.json" --expect-installed
node --import tsx "$H/journey.ts" "$OUT" "$OUT/approach.json"
(cd "$OUT" && npm run typecheck && node scripts/build.mjs --map=campus)
```

打开新目录下的 dist/worlds/campus/五山引擎.html。手机中找到“惠泽亭 · 西阶”，向前可登台。新目录里的 node_modules 指向已安装的开发依赖。打包给审阅人只取 bundle.py pack 的输出，或在许可和发布审核后提供离线单页。

包内只有两个带来源 ID 的模型、实体清单、独立接触层和核对文件。安装器核验 bundle.json、所有包文件、地图版本、WSP 拼接结果、接触与结构层。缺结构层的旧引擎树要先接入地图线版本，不能跳过该依赖。接触层名称 huize，追加到已有层，已有八层时拒绝。原有 16 个片段和 1,220 个墙面按证据区间退役，只有对应楼体的旧屋面补层被替换。新包不改地形网格和线路，不提供旧存档迁移。两次重装都通过错结构、错包摘要、损坏接触、损坏细节、输出目录已有文件的拒绝测试。

## 从原件重建

按 [来源说明](huize.md) 取得独立件选区和新 proof.json。下面把全量原件、常驻层、按需层分别装配到新目录。只做正式候选时仅保留 near。单独打包后，安装免 Blender。重新导出导致的指纹变化需重新验收。

```sh
H=scripts/inspection/huize
STAGE=local/huize/stage
python3 -B "$H/stage.py" --assembly "$BASE" --local "$JOB/standalone" \
  --proof local/huize/provenance --out "$STAGE" --blender "$BLENDER" --variants before whole core near
python3 -B "$H/bundle.py" pack "$STAGE" local/huize/optional-pack
for layer in before whole core near; do (cd "$STAGE/$layer" && node scripts/build.mjs --dev) || exit 1; done
(cd "$STAGE/near" && node scripts/build.mjs --map=campus)
node "$H/measure.mjs" "$STAGE" local/huize/frames before whole core near fail corrupt cancel touch offline
FILM=1 node "$H/measure.mjs" "$STAGE" local/huize/traversal before near
```

浏览器每次仅启用一个 Chromium。数据来自本机回环或离线单页。FILM 保留两段对应帧 JPEG 与键盘输入、坐标和机位 JSON。同一姿态走 183 帧、停 54 帧、退 180 帧，另有首尾停留，每 3 个物理帧渲染一次，合片为每秒 30 帧。摄像机由游戏实时跟随，无手动修帧。

## 加载和数值边界

- 147 个真实 Blender 对象全部求值，总计 902,956 个三角形。按源节点拆分，检查节点变换、索引、顶点、法线和材料。16 组六向重复部件按原共享网格做 GPU 实例，旋转值逐项确认无精度损失，仍可用 glb.sourceId 和 model-source.json 追到原件。没有减面或 Draco 压缩。Blender 自定义噪声材质不直接映射到 glTF，预览使用源件的视口颜色和粗糙度等参数。
- 常驻 87 个对象、341,332 面、2,350,360 字节，保留台阶、铺装、六柱、栏杆、圆案、六凳、匾题、屋面和脊线。附加 60 个瓦片与装饰对象、561,624 面、1,999,843 字节。只在新试验副本的构建与场景挂接处启用按需层。摄像机进入 92 米取一次，超过 146 米才释放或中断。已显示的基础层不卸载，转身不触发重装。瓦片未到时只把瓦床着色为原瓦上表面投影面积加权的平均颜色，抵达后恢复原坐浆材质。断网或校验失败缺瓦和局部装饰，保留支撑和玩法。远处突入会看到装饰稍后出现。
- 物理按原件分离。302 个铺装面、15,094 个台身和结构阻挡面、9,882 个屋面按既有厘米格式编译。屋面支撑取瓦床，不把每一道瓦垄作为脚下台阶。六柱、石础和石案为 28 边旋转轮廓。六个圆凳使用引擎支持的内接方形座位代理，朝外落座。没有另画可见家具。受力边界与渲染圆面略有差别。
- journey.ts 只在开始用一次原观景点传送。按现有导航走 10 个路点，普通移动上阶，落座六号凳、起身，原路退至入口。在地图基础版 b12117aa0f6c 和六层追加版 3d0909ea2fbf 均有 472 个检查点。没有替换自动导航规则。另用 witness.ts 分别验证六席都可坐起。立面开口、桌椅周围每一方向和所有屋面点没有逐点测试。
- 浏览器复验包含桌面按键、412×890 触屏模拟的移动摇杆、近景延迟和取消、404、内容校验失败、本机 file URL 单页离线。镜头转身 6 次、离开再返回，近景至多一份。从 Y=105 米落下，在线、断网、校验失败、离线四种情况都落在 [-823.12720,-4.68762,208.70685] 附近。

入亭镜头的单轮对照取自 1280×800 Chromium，M5 Max 上的 Metal。连测 13 次，去前两次，计入同步读回。三角量是整场统计，含额外渲染通道。浏览器内存是启动场景 CDP backingStorageSize 快照，含其他对象和临时缓存。时延与后台负载有关，不能作为帧率或 GPU 内存保证。

| 方案 | 绘制次数 | 入口同步中位毫秒 | 启动缓存 MB |
| --- | ---: | ---: | ---: |
| 旧图 | 303 | 7.7 | 279.2 |
| 全量单件 | 1,204 | 14.0 | 303.6 |
| 仅常驻结构 | 627 | 10.9 | 288.7 |
| 按需且已装齐 | 738 | 9.3 | 288.3 |

保真版已在可见成本和启动传输上省于全量单件，但相对旧图仍增加绘制和三角量。低配手机、全校同时加载多座同量级建筑的成本没有实机验证。此包不自动发布。

## 将试装和其他建筑的按区加载同时使用

如构建中有 model-regions，试装器仅把存在独立细节层的惠泽亭从整件按区加载列表移出。常驻层和西阶会随地图启动，瓦饰按 92 米载入、146 米释放。其余建筑的距离与回退策略不变。传入的 BASE 必须是已经保留当前客户端玩法内容的完整数据树。直接拿其他分支导出的 content 和 public 整体替换可能撤销车辆、天空和存档定义。

只构建校园后也可用 `node scripts/inspection/huize/measure.mjs "$STAGE" local/huize/check near touch offline fail` 复验。HTTP 先取 dist/index.html，若不存在则取 dist/worlds/campus/index.html。离线优先取校园独立单页。

## 分支装配和验收

已有整合地图时，直接执行 `node scripts/build.mjs --map=campus`。下列流程供拿到原始编译中间件的协作者复现。它只向新目录写入。每版签名对应一组输入，不要单独拷贝其中一层或用旧地图覆盖当前引擎目录。

### 复现 520279de0b02

此版用 `b413c42` 识别地图与客户端的共同来源，`c74a366` 是保存车辆、玩法、天气等改动的客户端。MAP 为地图线导出的 58bc7424ad86 版（joint17，缺门前高程的中间件），SOIL 为同一次调查的 soil2.json.gz，PACK 为建筑层 19979aec 对应的惠泽亭包。完整构建依赖这三份本地输入，仓库中的已装版本可直接运行。需在装好依赖的 `engine/` 目录执行。RUN 要指向不存在的新目录。

```sh
H=scripts/inspection/huize
RUN="$PWD/local/huize/grade-check"
OUT="$RUN/trial/near"
mkdir -p "$RUN/player"
git archive c74a366 content public | tar -x -C "$RUN/player"
python3 -B "$H/assemble.py" "$MAP" --engine "$RUN/player" --base b413c42 \
  --soil "$SOIL" --grade "$RUN/grade" \
  --map-digest fd2d90a7200cc29ea4b17a0cd24518400b38b11ffb6c5586832b56ef33359c29 \
  --package "$PACK" --expect b62c5c9ac846037cdb871d2911c00740e9f270f848789642d0162d386fe61000 \
  --out "$OUT"
(cd "$OUT" && node scripts/build.mjs --map=campus)
```

去掉 `--out` 可预览清单。若已生成 grade 目录，复查时不再传 `--soil`。脚本忽略地图输入中的 src、scripts、node_modules，调用当前工具给地面补编。除了修正采样和树基，路面及碰撞面须逐字节保留。对照共同来源后，22 份地图变更与 8 份引擎变更在本版无交集。遇到双方改同一文件且内容不同、删除原文件、输入夹带符号链接、编译依据过期或摘要不符会中断。两次从原始调查重新装配所得 content 与 public 逐文件相同。

### 定点回归

RAW 为同版地图调查目录，含 walk.json。入口取景在离线单页内用正常地点旅行。指定最后的 arcade.json 时另加一张十开间截图，位置取自同版轨迹，在记录中明确标为 walk-sample。只需要取景时可省略这份参数。

```sh
python3 -B "$H/test_assemble.py"
(cd "$OUT" && node --import tsx scripts/inspection/walks/verify.ts)
node --import tsx scripts/inspection/roadbed/arcadeWalk.ts "$RUN/arcade" "$RAW" "$OUT"
node --import tsx "$H/journey.ts" "$OUT" "$RUN/approach.json"
(cd "$OUT" && node --import tsx scripts/inspection/ascent/walk.ts checks/ascent ts3 ts4e ts4w ts7w ts8w ts8n ts78 j6 xyas xyan)
(cd "$OUT" && node --import tsx scripts/inspection/ascent/access.ts . ascent-evidence.json)
(cd "$OUT" && node --import tsx scripts/inspection/ascent/clearance.ts . ascent-clearance.json)
node "$H/portals.mjs" "$OUT" "$RUN/entrances" "$RUN/arcade/arcade.json"
```

本次入口十条往返共 12,056 帧、319.280 米。十处开间 28 趟往返共 495.896 米，2,284 点全部匹配可见面，最大脚面差 2.08 厘米。西园湖侧两段及正门一段，存档恢复和回放终点偏差为零。以上覆盖相应路线，不代表所有房间均可进入。泰四原有一扇闭门保留，现有通路只到门廊。只跑部分楼梯生成的 Agent 证据不能替代全校索引。

室内路线仅在换装或输入有变化时重跑。复用作者路线须先校验两个版本的源层与模型，生成新的验证目录。原图证据另存，本次回放由新地图编译。

```sh
python3 -B "$H/routes.py" "$MAP" "$OUT" "$RUN/paths" --grade "$RUN/grade"
node --import tsx scripts/inspection/eastlab/roof/walk.ts "$RUN/paths"
node --import tsx scripts/inspection/ascent/dorm9/walk.ts "$RUN/paths"
```

东实上屋顶的楼梯为游戏补建。西阶前的原有车辆靠近左侧踏步，实走取中间路线。
