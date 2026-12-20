# 华农牌坊的街道物件与通行

保留原始 WSP 和接触表。以同一批 Blender 源轮廓生成 24 个固定实体，碰撞、场景拾取和步行或车辆导航共享实体 ID。地图兼容标识已更新。旧存档按 `content/campus/checkpoints.json` 显式迁移，恢复前检查落点。显示开关 `?gateFit=0`、`?fixtureShadows=0` 和 `?gateApron=0` 分别用于对照原件、局部阴影和路面标记，不改变物理。

## 来源和边界

- 上游固定在 `d6991615be2ba2b407329827e34f15ae2f6de513`。位置来自 `web/source/web/src/gate.js`、`planters.js` 的裁口、原始花叶分段和解码后的 `fine.raw`，脚座尺寸依据 `src/seasons/planting_beds.py` 的摆放顺序及 `life10.py` 的 25 边花岗岩倒角。复测报告含源文件和数据卷签名。
- 以源面序号、同一量化坐标系下的三个顶点、颜色与材质逐字节核对。75,242 个源面各对应一个 WSP 面。球顶原有 288 个退化三角在编译器里已剔除，不计入。只要有一面找不到或不唯一，停止生成。地面另查每个底圈顶点正下方可见沥青及物理高程，湿地、空洞、叠层和超差均不拟合。
- 6 个石球原轮廓和球心保持不变。在同一分块增补 1,350 个三角，至多增加 2 个绘制调用。保留原倒角高度，下方圆柱段按实测路面补足，最上端针对现有球体裁口收口。新增部分的拾取路径独立，名称以 `gate.plinth.fine.` 开头，尾部为对应源球首面。
- 18 个花钵各自整体下移 71 至 80.5 毫米。16,848 个钵体面、648 个土面和 45,362 个花叶面共用各自所属钵的刚性高度偏移，没有另绘花叶。原有的分块、面号、法向和颜色保持不变。
- 报告的 `profiles.bodies` 按照原始六球、十八钵顺序给出米制世界坐标，Y 向上。经线表的列名见 `profiles.meridian`。用 `shiftY` 还原原钵高度时从拟合高度减去这个数。土面单列，叶丛不参与硬质包围体。
- 在 `9264b6e` 的接触表中，六球和受测的两盆花均不能阻挡玩家。实走时最近距中心 4 至 12.9 厘米。四个外侧球和两盆花实骑的车轮最近距中心 0.6 至 1.9 厘米。两个内侧球比召车侧偏更近，实骑未穿过这两处。以上为旧版对照。当前版本的实际接触和通行见下节。

## 核对

从 `engine/` 目录运行。Python 需要 NumPy。`UPSTREAM` 指向上述版本的只读上游检出，`SURVEY` 指向 `scripts/campus/decode.mjs` 输出目录。默认只读核对。确认源面变化后才加 `--write` 重新生成渲染索引。

```sh
mkdir -p local/gate
python3 -B scripts/campus/gate_fit.py --source "$UPSTREAM" --survey "$SURVEY" --report local/gate/bodies.json
node_modules/.bin/tsx --test tests/gate-fit.test.ts
QA_OUT=local/gate node_modules/.bin/tsx scripts/qa/gate-fit.ts
```

在两个构建或同一构建的两个开关状态下固定天气、时刻和普通相机，低机位检查脚座。手机视口两次都加 `MOBILE=1`，输出另选目录。

```sh
QA_FIXTURES=1 WUSHAN_URL='http://127.0.0.1:4187/?gateFit=0' QA_OUT=local/gate/before node scripts/qa/exterior.mjs
QA_FIXTURES=1 WUSHAN_URL='http://127.0.0.1:4187/' QA_COMPARE=local/gate/before QA_OUT=local/gate/after node scripts/qa/exterior.mjs
```

## 从建模源生成接触轮廓

`scripts/campus/gate_profiles.py` 只导出碰撞编译所需的轮廓。脚本没有分配刚体、质量、固定方式或玩家通行策略。输入为同一版本上游模型解码前后的成对记录。已有 `--audit-pair` 输出可以复用，首次运行选用尚不存在的目录。

```sh
PAIR=local/gate-pair
node scripts/campus/decode.mjs "$UPSTREAM" --audit-pair "$PAIR"
python3 -B scripts/campus/gate_fit.py --source "$UPSTREAM" --survey "$PAIR" --report local/gate-bodies.json
python3 -B scripts/campus/gate_profiles.py --source "$UPSTREAM" --survey "$PAIR" --input local/gate-bodies.json --out local/gate-profiles.json
```

最后一条可以单独重跑。省略 `--input` 时仍会从资产重算，提供该参数时还会对比历史报告中的轮廓、几何签名、部件计数和位置。接触卷的其他区域更新时会重新检查当前支撑高程，并记录本次卷签名。两份独立的成对解码在 `9264b6e` 上生成字节一致的结果，SHA-256 为 `cc05aa37411cd0b5e86e583a0e41c64268c07bdffe2d0eb78382304a082d32ff`。

- `profiles[].center` 为采用拟合的世界 XYZ，单位米。石球为原截球的球心，钵为中心轴和钵体最高最低点中面交点。该坐标没有假定物体重心。`contactY` 是原接触面高度，`groundY` 是可见路面高度。
- `levels` 由下而上列出每圈的 `[相对 center.y 的高度, 平均半径]`。石球的 `radius` 是原球半径，`foot` 另列脚座，`footOffsetXZ` 是其相对球轴的微小偏移。花钵的外壁、沿口内侧和土面分别见 `levels`、`inside`、`soil`。平均轮廓略去单圈的微小倾斜，精确极值可查 `gate-bodies.json`。花叶单独溯源，不进入硬质轮廓。
- 所有索引从 0 开始。`source.blender` 按 `[对象名前缀, 同类创建序号, 首多边形, 数量]` 标识原始脚本建模阶段，由 `studio.py` 的网格行列数及 `planting_beds.py`、`street12.py`、`life10.py` 的建模顺序追溯。`source.before` 为变换前的 `unassembled/fine.raw`，`source.fine` 为装配后 `fine.raw`，区间均为 `[首三角面, 数量]`。石球装配前有旧球体和反光带两段。按反光带和原钵土盘分别回查轴心，偏差大于 1.5 毫米即中止。
- `source.wsp` 按 `[pages 索引, 分块序号, 分块内首三角面, 数量]` 标识可见面。每个球有 2,112 个解码面，WSP 中有 2,064 个非退化面。花钵每个有 972 个可见面，`source.foliage` 单独按相同规则标识花叶。Blender、网页组装前、网页组装后的拓扑不同，分组可追溯，不能直接互换面号。补接的脚座没有 WSP 面号。

## 门前热熔标线和铸铁井盖

`?gateApron=0` 单独恢复原始标线和井盖。`?gateApron=0&gateFit=0` 同时查看原花钵和石球。阴影开关独立。该版本调整牌坊两侧的附着物显示。地形、碰撞和车辆状态不变。

```sh
python3 -B scripts/campus/gate_apron.py --source "$UPSTREAM" --survey "$PAIR" --report local/gate-road-report.json
node_modules/.bin/tsx --test tests/gate-apron.test.ts tests/gate-fit.test.ts
QA_FIXTURES=1 WUSHAN_URL='http://127.0.0.1:4187/?gateApron=0' QA_OUT=local/gate/control node scripts/qa/exterior.mjs
QA_FIXTURES=1 WUSHAN_URL='http://127.0.0.1:4187/' QA_COMPARE=local/gate/control QA_OUT=local/gate/fitted node scripts/qa/exterior.mjs
```

离线脚本另需 Shapely 2。默认重算并核对 `src/view/gateApron.json`。加 `--out local/candidate.json --write` 可把候选写到单独目录。只在人工复核通过后用 `--write` 更新显示索引。本次投影文件 SHA-256 为 `2ccaba6cf02b1287ba9fc6b15b878ea8da0771e5e8ce217b3422ae002e5c22ad`。

1. `src/seasons/street12.py` 定义门前标线和井盖。网页版将其放入 `fine`，与路面走不同的高程处理。用源修订、`fine.raw` 和 WSP 页面签名约束范围，再逐面核对字节。两侧共 64 组候选 496 面，含井盖的整圈侧壁。
2. 在 XZ 平面将标线和井盖与可见沥青三角相交，逐个相交多边形计算顶点高差。覆盖须越过轮廓至少 8 毫米，不能靠近其他楼层。只接受量化误差范围内的分区微缝，间隙和重叠总面积低于千分之一，邻接标高差低于 2 毫米。物理地表与可见路面差超过 25 毫米、邻近路沿、遇到未知覆盖或有缺件就保留整组原位。原始隔离栏有位置、尺寸及部件证据，只记录遮挡，未调整栏架。
3. 外侧通过 18 组共 300 面。五条长线加七道中间采样线以贴合坡度，四个箭头和六条横线仅调整原顶点的高度。标线距可见沥青 2.58 至 7.18 毫米。三处井盖整体下移，盖沿在路面下，盖板最高点高出 4.62 至 4.77 毫米。保留原井盖纹理与起伏。其余七组原位，包括首面 500149 的白线以及 500257、500258、500259、500260、500261、500265 的黄线。复测报告按组列出被遮挡的物体面、额外表层、原始编号及实际支撑面地址。
4. 内侧过街区自第 26 组开始，按标线、箭头或整只井盖判定。26 条过街线中 20 条通过，6 条短线中 5 条通过，6 个箭头中 4 个通过。已核验的油漆面距沥青 3.09 至 5.95 毫米。第四只井盖（`fine.raw` 583868–583955）整体下移 82.5 毫米，盖板与凸纹在沥青上方 1.49 至 4.67 毫米。近路边的 9 组仍保留原高，包括 7 组遮挡未排除、1 组跨支撑变化和 1 组沥青覆盖不足。可在 `[-133.84,-3.42,536.7]` 朝 `[-134.9,-4.92,530.35]` 检查过街线，在 `[-124.6,-4.75,523.39]` 朝 `[-123.05,-5.022,523.01]` 检查井盖。
5. 渲染端 `RoadOverlay` 只读取通过约束的面索引。标线细分增加 140 个三角，额外面保留原始拾取编号。普通和低角度的 WebGL 复测在开启阴影时记录到两个通道合计增加 280 个三角，绘制调用数不变。世界坐标系、WSP 面号和存档均不受显示开关影响。

两侧合计调整 48 组共 458 面，原地保留 16 组共 38 面。四个井盖各按完整外轮廓和顶部花纹验证。内侧增补使用原面数，不增绘制调用。环岛及门区长边线不在这批校正范围内。

## 运行时与复测

`src/adapters/gate.ts` 检查模型修订号、几何卷、接触表及装配索引的签名，读入 `content/campus/gate-profiles.json`。每段面范围只能属于一个实体。生成的底座按原球首面溯源。点选叶片可以找到花钵，叶片不阻挡玩家。花钵外侧、翻沿和内部土面按截面生成同一张闭合网格。石球下部与独立裁出的脚座在接缝处合并。Rapier 在三角形公共边消除多余接触。

可在其他内容包中定义绕本地 Y 轴旋转的静态实体。截面自底端沿外壁向上，可沿内壁折回，最后封向中心。单位为米。编译时拒绝自交、重复、穿轴和零面积的截面。Agent 预演同时检查外壁相交、完全包埋、承载地面与可达性。

```json
{
  "id": "yard.urn",
  "name": "花缸",
  "p": [0,0.5,-3],
  "body": {
    "shape": "lathe", "mode": "fixed", "surface": "stone", "sides": 16,
    "profile": [[-0.5,0.28],[-0.33,0.28],[0.26,0.67],[0.5,0.72],[0.5,0.61],[0.17,0.53],[0.08,0.38]]
  },
  "view": {"kind": "lathe"}
}
```

- `node --import tsx --test tests/lathe.test.ts tests/gate-contact.test.ts` 检查面朝向、闭合、编译、接触、Agent 预演、存档索引与导航只读性。
- `node --import tsx scripts/qa/gate-clearance.ts` 用调试指令摆放车辆和人物，之后用普通交互和同一油门。9 种设计分别正对六球、中缝和侧面通道，共 72 次。中缝约一米，四种两轮车均通过，五种宽车碰到实体，旁边通道全部能过。前杠能同时覆盖两球，按实际行进先后判定。报告存下轨迹、车宽、车速、接触事件和预期首碰对象。
- `WUSHAN_URL=http://127.0.0.1:4187/ node scripts/qa/gate-picker.mjs` 直接对 WebGL 画面取样，核对六球、六座、十八花钵的实体与来源页、分块和面号。加 `MOBILE=1` 复测竖屏。
- 一米网格保守绕开障碍，最后几米按当前车身宽度验算连接段。宽车导航可到附近停靠，驾驶员仍可自行选道。没有场馆禁行区或到点自动刹车。
