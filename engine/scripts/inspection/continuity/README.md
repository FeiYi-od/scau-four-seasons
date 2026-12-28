# 嵩山建筑原件与分区细节

绿榕园与三角市的可见件来自校园工程已有的 SouthB、green63、corner63 三份 Blender 导出。边界以 R63 的街角与门厅为准，R56 提供西翼二层室内和后楼。校园数据沿用 [原授权与署名](../../../content/campus/CREDITS.md)。校名和店铺标识归原权利人所有。无需分发参考影像或整校工作文件。

模型在 `public/campus/parts`，每包的指纹、宿主、米制范围（毫米整数）和距离在 `content/authoring/detail-packets.json`。来源账在 `detail-sources.json`。每行是原对象索引、对象名、原面数、原网页两级合计、被代替的当前面数、包内面数。三角市同一楼板分为前缘与后翼两个不相交部分。渲染按距离读取，保留原图层作为回退。所有原面引用通过页签名、分块、分块起始面和局部面序号核查。文件不进入物理或存档版本。

- SS-002 补齐连座、钢脚、餐具、灯箱、内窗、档口、入口与商铺陈设。二层两扇端门保持闭合。仅导入入口两道独立栏杆。
- SS-001 沿用 R63 店铺，旧菜档、旧车、台阶与场坪另属原有系统。南面东翼按原 `−79.4` 北坐标与 `−328.5` 东坐标切开并回接。旧楼板与弧廊按真实平面交线截取，西端按测得的楼层断面做中性收墙。收墙不代表已核实的门、店铺或通道。

## 重建和审查

在 `engine` 下运行。正常构建与测试直接读随仓增量，无需 Blender 或外部目录。

```sh
node --import tsx --test tests/detail-packets.test.ts tests/map-site-stream.test.ts tests/structure.test.ts
npm run typecheck
node scripts/build.mjs --community --dev --map=campus
```

源端重新烘焙需要上游 R60.1 与 R63 同步缓存，格式为 `<source>.json` 和平行的三角网格 `<source>.bin`，另需旧版 `selected.json`。Python 3.12、NumPy、SciPy 及 fast-simplification 0.2.0。后者只复算旧的简化招牌以核对退场面。脚本不会执行来源中的脚本。

```sh
python3 scripts/inspection/continuity/bake.py "$SYNC" --out "$STAGE"
diff -qr public/campus/parts "$STAGE/public/campus/parts"
cmp content/authoring/detail-packets.json "$STAGE/content/authoring/detail-packets.json"
cmp content/authoring/detail-sources.json "$STAGE/content/authoring/detail-sources.json"
```

若导出或地图变动，先比对来源和边界再更新对应映射。禁止直接更改散列绕过复核。用相同视角比较带 `?parts=0` 的基底和默认版，检查窗口、内街、转角、东翼近远景与遮挡。重新烘焙后必须保留同一桌椅组的脚、座、靠背以及完整的字形。玻璃须能透看已确认的陈设。

## 共建时怎样防止模型只剩外壳

先在上游确认原件，再检查装入游戏后的结果。模型的包围盒、面数、名字各自都不足以证明它完整。先看桌脚有没有到地面、座面上方有没有靠背、整段窗墙是否连续。退旧面时把楼板裁到新旧外墙的交线，避免用一个三角形的中心点决定整块楼板的去留。

下列命令在 `engine` 下运行。Python 3.12 或更新版本需有 NumPy 和 SciPy。用独立工作目录存放两版的小报告，临时采样完成后即可回收。普通投稿与 CI 无需私有原稿。未对照原件时，只声明可见层检查的范围。

### 一、核对原件和近景

`SYNC` 指向已授权的 Blender 导出目录，`OUT` 为本次新目录。每个输入为同名 JSON 和网格二进制文件，格式见 [roster.py](roster.py)。新组可用 `--extra 名称` 追加，目录内的脚本不会被执行。旧导出器的 `selected.json` 每行包含组名、对象名、层级、三角数、包围盒两个端点。两级按叠加计算。

```sh
node --import tsx scripts/inspection/sitefit/survey.ts "$OUT/fixed.json"
python3 -IB scripts/inspection/continuity/source_audit.py \
  "$SYNC" "$OUT/fixed.json" "$OUT/sources.json"
```

再次导出后，追加 `--baseline "$PREVIOUS/sources.json"`。原有对象漏出两级、消失、近景替代失效、顶或脚缩短时，报告会列明对象并返回失败。每端缩短达到 15 cm 且超过或等于该轴原跨度的 20% 时记录。跨版本匹配使用来源、组、原名，允许调整行序。更名、移位、宿主改版或来源指纹变化时，应核对原始网格和替代件并更新凭据。东实、泰九使用独立资产，旧条目单列供复核。车辆、旧稿和单独生成的前庭、停车位不作为缺件统计。

### 二、把反复出现的构件带回近景

在删除小面之前按物件成组留存。下例只在本地生成可以回读的原件子集，供近景装配。选择表达式匹配整段对象名。

```sh
python3 -IB scripts/inspection/continuity/reserve.py "$SYNC" "$OUT/sources.json" \
  SouthB dining '芷园 · (?:靠背椅|(?:午)?餐桌)(?:\.\d+)?' "$OUT/near"
```

工具保留每个物件的来源行号、材质与放置矩阵，同一个来源网格只写一次。回读 `near.json` 和 `near.bin` 后逐顶点、索引、材料核验，`receipt.json` 中分列存储面数与展开面数。这一步不会改动游戏。近景先按房间、可见范围和材质分批，确认相机、遮挡与碰撞后再绑定替代关系。复用网格节省文件空间，近景实际绘制的三角数仍需控制。远景保留体块，近景就绪后才隐藏匹配的旧面，卸载或读取失败时显示原件。不要把整份归档、私有参考影像、试烘焙副本一起提交。

### 三、检查装配后的整段立面

`SCRATCH` 为可回收的临时目录。用同一版本的固定模型清单、地形和分块。当前全图边界来自 `content/authoring/overflight.json` 的 `box`。

```sh
node --import tsx scripts/inspection/sitefit/capture.ts "$SCRATCH/scene" -1600 -1152 1600 832 4 --authoring
python3 -IB scripts/inspection/continuity/facades.py "$SCRATCH/scene" \
  "$OUT/fixed.json" "$OUT/perimeters.json"
```

改版时追加 `--baseline "$PREVIOUS/perimeters.json"` 检查新增缺口。报告中的 `before`、`after` 对比本版原底与近景替换，历史版本比较另由基线参数完成。每条外边按不超过 1 m 的间距采样，在 2.5 m 内找同向墙面，连续 6 m 缺少对应面就列出边号、长度、坐标。按站点核实架空层、玻璃、退界和旧底图偏移，不凭空封口。覆盖率反映轮廓匹配，不能代表房间、碰撞或可达性。去现场用同一相机比较，并保留门口、转角和远近切换的结果。

```sh
python3 -IB -m unittest discover -s tests -p test_map_continuity.py -v
node --import tsx --test tests/detail-packets.test.ts
```

## 从原件核对到实际游玩

绿榕园（SS-002）和三角市（SS-001）用同一批构件验证三个环节。修改任何一层后都要检查另外两层。

1. 近景包保留绿榕园 R56 西翼的 18 张桌、108 张连座和六个档口。三角市沿用 R63 商铺，B56 东翼仅补回被裁掉的南段。保留 R76 隐藏旧菜档的选择。用相同机位切换正常模式与 `?parts=0`，检查玻璃前的旧楼板、双层扶手和远近切换。
2. 在 `src/content/songshan.ts` 核对入口、阶梯、坡面和东翼支撑，用 `songshanLedger.json` 校验原片。西翼地砖顶为 5.123113 米。三角市露台高 7.935 米，三层屋面高 11.09 米，同一处不能把屋面下的楼板再当露台。更换底图后先重测接缝，再更新签名。
3. 在 `scripts/campus/songshan.py` 维护可交互实体。座位从有净空的外侧接近，夹在桌间或被端墙挡住的位置只显示模型。到绿榕园正门厅面向入口按 E，楼上在落点转身可回到门厅。两端原作封闭门后仍有整墙。三角市南广场开放店前步行区，橱窗后没有室内入口。

从 `engine/` 运行以下检查。修改后另用旧存档回到原路边落点，步行进入，确认游戏内搜索和选点页都能找到三个新位置。

```sh
python3 -IB scripts/campus/songshan.py --check
node --import tsx --test tests/map-songshan.test.ts tests/detail-packets.test.ts tests/map-site-stream.test.ts
```
