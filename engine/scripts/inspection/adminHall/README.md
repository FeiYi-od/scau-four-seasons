# 行政楼屋面和南窗

对应 `campus.hall`、OSM 614119172。底座和中心使用 `src/seasons/places.py` 的 A 以及现役 WSP 的场地高程，游戏中为 `(-491.27, -1.45, 194.52)`。东、西两座端楼和门廊的局部高差保留。外开窗、窗后隔断和室内灯光根据原有建模和游戏规则表现，未经逐室测绘。

## 复建

在引擎目录执行。用空白的 Blender 5.2、Python 3.11 以上及 NumPy、SciPy。以下命令在已经隔离的临时区中验证，原图集、Blender 工程和 WSP 无需写入。若当前 WSP 的页、材质或高度已变，回到源模型和实机核实。

```sh
set -eu
out=${WUSHAN_SCRATCH:?}
export PYTHONDONTWRITEBYTECODE=1
blender -b --factory-startup --python-exit-code 1 \
  -P scripts/inspection/adminHall/blender.py -- "$out/admin.npz"
node_modules/.bin/tsx scripts/inspection/sitefit/capture.ts \
  "$out/native" -577 134 -414 308 1 --source-road
python3 -B scripts/inspection/adminHall/fit.py "$out/native" "$out/admin.npz" "$out/rebuilt"
cmp "$out/rebuilt/index.json" src/view/adminHall/index.json
cmp "$out/rebuilt/seams.json" src/view/adminHall/seams.json
cmp "$out/rebuilt/layers.json" src/view/adminHall/layers.json
node_modules/.bin/tsx --test tests/admin-hall.test.ts
```

- `architecture.roof` 的八片屋面在三个距离层分开存放。常驻层只有 1,465 个绿釉板瓦面，另 967 面及其下衬、432 面封檐分布在两个细节层。用实际场景三角形补齐远景。每座屋面对应 304 个瓦面。复建逐点核实瓦面样本、29 厘米封檐和投影面积。
- `glass11` 提供 100 间前楼办公室的 600 片玻璃，其中 19 扇外开。其余 504 片来自中庭、上部幕墙和门廊。保留分扇和开度，同室六片共用原窗格着色规则。两端的正面石屏有独立浮雕来源。缺少外部石屏扫描文件时，复建采样跳过该独立雕刻，游戏内原始浮雕仍在。
- `index.json` 以两个常驻页为宿主。每个连续源面段按小端保存各顶点的三维局部格点、颜料号与窗格角点，再保存三角形索引。拾取返回原始页、块、偏移和面号。原处仅折叠已转移的显示面，保留原序号和其他层附加的子面。
- `seams.json` 只对齐已经归入这八片屋面的同源角点。每轴移动至多 2 毫米。七条正脊的两侧中点沿脊错开，保留原有横坐标，核对分段共线、覆盖完整。原色、接触层、导航和存档均不改动。
- `--source-road` 给出对齐前的原始角点。常规 `--authoring` 与航拍采集使用和游戏相同的对齐坐标。完整采集原本就包含全部距离层，保持原始出处和面数。发布前按地图装配流程重烘航拍，签名包含 `projection.adminHall`。
- `layers.json` 按现役 WSP 外侧纵深校验前楼压顶线和上部幕墙横条。10 个背面三角形使用现有的 `SurfaceLayers` 深度排序，实际净距分别为 16、17、18 或 26 毫米。两层保持原来的法线、墨色、轮廓和拾取地址。
