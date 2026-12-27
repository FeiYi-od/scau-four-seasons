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
