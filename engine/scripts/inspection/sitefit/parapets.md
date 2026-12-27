# 宿舍屋顶远景缺口检查

先在 `content/campus/plots.json` 核对楼名和轮廓号。在 `engine/` 启用已安装的 Node 依赖、Python 3.11 以上、NumPy 和 Shapely。以下检查只采一栋楼周围的矩形，读取现役场景，不写入游戏资产。

```sh
python3 -B scripts/inspection/sitefit/parapets.py inspect 613936878
```

可用 `--capture 目录` 复用已有的 `capture.ts --authoring` 调查。默认查 `src/campus/master.py` 中的 pale 色卡。要查其他已确认的压顶材质，可传 `--ink d8ceba00` 格式的十六进制 RGB 与 WSP 种类。

## 看结果

- `upperWspFaces` 是楼栋包围框加一米内，高于底座四米的 WSP 候选面数。零值时先用场景拾取查独立模型。例如华山 20 栋（693341417）的远近景都命中 `hssouth.glb.gz` 中的 `hssouth-693341417-0`，原件来自 `tools/gamekit/huashan_dorms.py`。不能按旧 WSP 补一层屋顶。
- `rims` 只识别此类宿舍 0.84 米高、有常驻墙身和部分常驻压顶的连续单环。异形多院落、材质不同或压顶全在细节层时可能为空。三角面先回到原始半毫米格点，忽略共线面。投影应包围屋顶，几何并集面积应与有效三角面积之和相等。
- `top` 和 `sides` 按 L0、L1、L2 列出原有顶面和竖面面数。L0 随楼体显示，L1 和 L2 会依次退出。面积单位为平方米。`detailArea` 只算细节层顶面。调查包含所有距离层，因此还要看 `carried` 和 `detailOnly`。前者按几何签名、页、块、片段和源面号匹配本包已接入的面，后者是仍需查看的细节面数。
- 有候选时，在同一光照下，从相同方向的近景与约 110 米远的俯视机位检查屋檐，再拍凹口侧面。燕研 7 可用眼点 `[-199,137,-583]`、目标 `[-183,24,-608]`、竖向视角 29°。东侧凹口另用 `[-134,78,-534]`、`[-172,23.9,-610]`、20°。核对现场是否能透出草木或下层墙体，并排除相邻楼遮挡、已有其他显示层与独立模型。
- 若台阶上方没有门，先核对全距离层的原生墙窗和入口资料。泰山 5 北、西面在近处也是窗户，和远景压顶缺失分开处理。

## 已核实原件

| 楼栋 | 轮廓号 | Y（米） | 随墙显示的原顶面 | 随墙显示的原侧面 | 增加的顶面投影（平方米） |
|---|---|---|---:|---:|---:|
| 启林北 41 | 969710195 | -0.600 | 308 | 0 | 78.515 |
| 启林北 42 | 969710196 | 3.456 | 305 | 0 | 79.175 |
| 燕研 7 | 613936878 | 24.479 | 105 | 4 | 41.335 |
| 泰山 5 | 205502450 | 15.913 | 296 | 0 | 66.240 |

Y 取常驻墙顶值。部分细节层的原生顶点与之相差 0.5 毫米，保留各自实际坐标。燕研 7 的四个侧面来自东侧凹口两张 1.4 米长的原始墙片。两座启林北宿舍共用一个宿主页，在各自块内独立裁剪。每栋保留一个带原件地址的索引批次，近处仅折叠已转移的原面，保留源序号。

## 复建与验收

在空的隔离工作目录中运行。比较通过后无需重新烘焙航拍，完整调查本来就包括这些原件。

```sh
set -eu
out=${WUSHAN_SCRATCH:?}
capture=node_modules/.bin/tsx
site=scripts/inspection/sitefit
"$capture" "$site/capture.ts" "$out/qilin" 1348 -315 1427 -260 .5 --authoring
"$capture" "$site/capture.ts" "$out/yanshan" -219 -625 -147 -591 .5 --authoring
"$capture" "$site/capture.ts" "$out/taishan" 883 598 953 638 .5 --authoring
python3 -B "$site/parapets.py" build "$out" "$out/caps.json"
cmp "$out/caps.json" src/view/residenceParapets.json
node_modules/.bin/tsx --test tests/residence-parapets.test.ts
```

新地点需先逐项核实 `CAPS` 的面积、分档、竖面与共线面计数，再检查宿主范围、远景绘制次数、每个源面的位置和拾取。切勿直接提升整页或挪动接触层。同一栋的三个层级不能相互重叠绘制。
