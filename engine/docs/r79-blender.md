# 从五山 R79 整校工程追溯到具体物件

开发者和 Agent 可先读 [构件目录](../content/authoring/blender/index.json)，再只解压目标建筑的 `<id>.json.gz`。每个包都有原始 Blender 名、网格、父物件、集合、材质索引、引擎包围盒和面段。查询不需要启动 Blender，运行时也无需为每件家具创建常驻刚体。

四区 12 组共 10,223 个对象。另从同一工程取出既有东区实验楼及静态主梯的 654 个网格。合计 13 包、10,877 个对象，压缩包共 462,852 字节。东实沿用 TS-006，游泳场与更衣室看台共用一组几何，保留 TS-009 和 TS-010 两个调查编号。

## 查一把椅子

在 `engine/` 目录运行以下命令，仅需 Python 标准库。

```sh
python3 - <<'PY'
import gzip, hashlib, json, pathlib
root = pathlib.Path("content/authoring/blender")
catalog = json.loads((root / "index.json").read_bytes())
site, = (s for s in catalog["sites"] if "TS-006" in s["codes"])
buf = (root / (site["id"] + ".json.gz")).read_bytes()
assert hashlib.sha256(buf).hexdigest() == site["digest"]
page = json.loads(gzip.decompress(buf))
seat, = (o for o in page["objects"] if o["name"] == "423 · 第 21 席")
print(seat["id"], seat["collection"], seat["bounds"])
print([page["materials"][i] for i in seat["materials"]])
PY
```

- `id` 由来源包名和 Blender 完整对象名 UTF-8 的 SHA-256 前 20 位组成。重排、移动、换材质不会改变身份。改名或跨包重组时应给已引用的 ID 建映射。不要直接保存数组下标。
- `role` 根据名称和集合归类，表示调查线索。`entry` 可能是门框、门扇或门厅，需再按真实开口核对通行。坐点、碰撞、屋面支持和交互能力另行注册。
- `coordinateFrame` 采用游戏 XYZ，单位米。由 Blender 东、北、高得到 `[东, 高 - 6.13, -北]`。创作页边界 `[minXYZ,maxXYZ]` 四舍五入到毫米。未列子集合的对象直接归属站点集合。灯光和定位空物件仅存坐标。
- `materials` 是站点内材质表，空槽用 null。`start` 和 `triangles` 指向来源包内原始三角面段，均从零起算。`instanceOf` 指向同页主对象行，保留对应空间包围。压缩页省略变换矩阵，精确几何需用本地原始面包。
- 东实主梯与楼体共享一页，梯内物件有 `source=taishan-eastlab-lift`，其面段按电梯文件计。另有一张 `423 · 屏幕 A · 直走` 的局部坐标样片在原点，标为 `spatial=false`，供来源查询，空间检索应跳过。东实楼体文件仍保留该样片的原始 708 面以便定位。

## 提取与复核

上游校园仓版本为 `5aaecd112ef3d753dd4d32399678cfb34f0198be`。整校工程、上游脚本与旧地块目录的对应关系见 [R79 来源表](../content/authoring/r79.json)。以下步骤使用 Blender 5.2.2 LTS、Python 和 NumPy，设 `BLENDER` 为 Blender 可执行文件，`BLEND` 为整校文件，`UPSTREAM` 为上述版本的本地校园仓。

```sh
OUT=local/map-integration/blender
mkdir -p "$OUT/tmp"
export TMPDIR="$PWD/$OUT/tmp" PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1
"$BLENDER" --factory-startup --disable-autoexec --background -t 2 --python-exit-code 1 \
  --python scripts/inspection/r79_blender.py -- "$BLEND" --out "$OUT" --include-evaluated
"$BLENDER" --factory-startup --disable-autoexec --background -t 2 --python-exit-code 1 \
  --python scripts/inspection/r79_blender_lab.py -- "$BLEND" --out "$OUT"
python3 scripts/inspection/r79_blender_audit.py "$OUT/raw" --upstream "$UPSTREAM"
python3 scripts/inspection/r79_blender_audit.py "$OUT/evaluated"
python3 scripts/inspection/r79_blender_audit.py "$OUT/lab"
python3 scripts/inspection/r79_parts.py "$OUT"
python3 tests/r79_blender_test.py
```

脚本先验整校 SHA-256，再以只读库链接方式在空白后台会话引入指定集合。四区一次读入，另用一次独立选择提取东实，均不回写源工程。日常更新创作包可省略 `--include-evaluated` 和对应检查。启用 `--upstream` 时，审计程序校验后执行上游三个中心区生成器和几何收集器，用来逐件比较。日常离线回归仅运行末行。

四区检查覆盖 25 个退役物件和 14 处替换键。现场确认这些旧名称在源库中、新增四区集合中无重名旧体。整校活动场景的旧体排除依据上游同一哈希的 `docs/progress/r79/verify.json` 与 `src/districts/integration79/audit.py`。选择性读取无法证明网页世界已移除所有旧瓦片或同位置异名几何，接入前仍需按来源核对。

## 原始几何与成本

`raw/` 使用修改器之前的网格，`evaluated/` 使用 Blender 依赖图求值后的网格，`lab/` 为东实静态原件。每个站点有 JSON 和小端二进制文件。给定 `T=counts.triangles`，文件大小为 `80*T` 字节。依次读取 `9T` 个 float32 顶点、`9T` 个 float32 角法向、`T` 个 uint32 对象行号、`T` 个 uint32 材质行号。共享对象用主对象几何乘 `relative` 的三行四列仿射变换，法向用逆转置，镜像需调绕序。基色为线性值，程序化节点连接处用视口颜色或标量回退，`linked` 记录相关输入。纹理和节点网络没有烘焙进包。

| 四区统计 | 原始网格 | 求值后 |
| --- | ---: | ---: |
| 页内复用后存储的三角面 | 2,315,344 | 7,760,172 |
| 实例完全展开的三角面 | 53,865,774 | 59,310,602 |
| 存储面中零面积 | 864 | 10,818 |
| 非零面积中法向异常 | 0 | 1,154 |

四区有 9,250 个网格对象、788 个空物件和 185 盏灯，跨组去重后为 2,004 个网格、485 个材质。7,146 个实例复用同站点源面，重算包围盒最大差 0.059 毫米。仅档案楼一栋，倒角使面数由 28,816 增至 167,440。近景可单独保留细节，远景应优先用共享网格与低成本外壳。

东实单独展开，楼体 3,080,278 面，静态主梯 222,874 面。严格零面积分别为 79,603 和 11,872 面，主梯另有 6 面法向异常。诊断包保留原面号，提交渲染或碰撞前应跳过零面积并按有效面回算法线。书包、屏幕细字和室内设备适合按距离加载。电梯只取静态主梯，动画场景的副本未并入。

## 地形、门槛和屋顶

旧地形流程的 `src/campus/terrain744/rebuild.py` 继承 `terrain743/place.py`。其 `route` 优先按宿主地块刚性平移。漏识别的长而薄的网格可能落入大面随坡规则，随后 `terrain744/apply74.py` 的 `modpoints` 会按每个顶点取地形差值。排查旧楼时先看 `moves.json`、`attachment.csv` 和宿主，避免将长窗带、门框或屋面分到地形层。高差优先由基座、台阶和门前坡道衔接。

R79 中心区在地形流程之后装配。三个生成器合计 757 个网格、71,794 个引用顶点，经单一父级平移和 float32 量化后与整校原网格逐件一致，最大误差 0.029 毫米。窗、玻璃和幕墙命名的 343 件中，长度至少 15 厘米的 15,568 条水平边和 9,426 条竖直边均未出现额外高差或侧移。此检查只覆盖原网格，无法排除后续修改器、网页编译或其他楼体的问题。

竹园宾馆东翼首层基点为 -2.525 米，旧地块为 -1.760 米，差 0.765 米。其余有明确根基点且能对应旧地块的七组差异均小于 5 毫米。请保留东翼原始世界位置，另行核对门外地形。泰山三组缺少统一根物件，`pivotSource=bounds-base` 表示包围盒底心，仅供定位。

东实原始朝上平面量得一至六层完成面分别为 2.440、6.270、10.100、13.930、17.760、21.590 米。423 活动地板在 13.942 米，门底在 13.956 米。两翼屋面主体均在 25.456 米，最高构筑物达到 29.394 米。楼顶站立高度应来自可支撑面。审计结果写入 `lab/audit.json`，其中平面面积按朝上三角形累加，叠面可能重复计入，仍需实测入口净空与可达路径。
