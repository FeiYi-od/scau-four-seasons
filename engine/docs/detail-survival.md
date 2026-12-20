# 零件从 Blender 到交付页的存留核查

华山宿舍楼下的停放单车在浏览时只剩车架和辐条。华山阳台门只剩锁板，教三西端的饮料像一排灰筒。三处完整缺件都发生在上游按单个三角形面积剔除的步骤。调整游戏镜头、灯光或纹理无法找回这些面。

## 固定样本

本次以旧站 `d6991615be2ba2b407329827e34f15ae2f6de513`、引擎 `dc381cd` 的签名场景为准。表中面数从原提取预设输出开始统计。末列是在约 1.6 米眼高、62° 垂直视野的指定取景中，原件通过深度遮挡后仍有完整 3×3 邻域的像素数。只表示这个取景中的视觉影响。

| 场景与实物 | 提取面数 | 旧站与 WSP 均保留 | 站姿可见内部像素 |
|---|---:|---:|---:|
| 华山 13 栋 B1，16 辆静态单车的 32 个胎圈 | 32,768 | 0 | 16,007 |
| 同组车的 16 个坐垫 | 3,584 | 0 | 2,771 |
| 华山 12、13 栋各 76 扇阳台门，两侧执手和连接轴共 304 组 | 30,400 | 0 | 1,889 |
| 教三西端一层售卖机，50 个瓶身侧标、50 个盖、50 个按键灯罩 | 4,000 | 0 | 48,260 |
| 对照组，教三 5 组连排课桌椅的 790 个座板侧轴 | 28,440 | 0 | 244 |

门上深色锁板还在。饮料标签的水平封口保留了 100 个面，彩色侧壁已全部丢失。课桌椅中另一种较大的铰链仍保留 3,036 个面，桌板和椅面可见。普通站姿下侧轴的缺失远不如前三例醒目。

## 证据边界

- 在隔离目录用 Blender 5.2.2 重新运行同版 `tools/site-geometry/extract.py`，华山的 4,094 对象、教三日光版的 793 对象均复现了原提取缓存，两个 JSON 和两个 NPZ 逐字节相同。提取脚本忽略隐藏物件、特定集合、倒角和部分微面。未进入提取缓存的几何不在本结论内。
- 身份来自同版生成器。华山 `dorm_12_13/architecture.py` 的单扇门与自行车、教三 `jiaosan/_b2.py` 的售卖机、`jiaosan/_seating.py` 的侧轴均核对了局部尺寸和重复数。每个胎圈由 32 根分离管段组成，检查各端点截面。售卖机按 5×10 阵列逐格校验颜色与中心。教三明确剔除的架空单车、北入口灯具以及华山衣物均不在样本内。
- 用相同布局和实例矩阵投回旧站量化网格。在基础层和精细层查三个有序整数顶点、平面 RGB 及材质类型。再忽略颜色、顶点起点和绕序复查缺面。玻璃和图集不作平涂样本。旧规则在建筑局部坐标筛面，华山阈值 0.00210 m²，教三 0.00064 m²，同时保留跨度大于 0.43 m 或高度大于 0.158 m 的面。
- 174 个对象的不透明面与以上假设完全吻合。保留的 145,718 个面按旧站浮点解码后，在签名 WSP 的分块网格内逐一唯一命中。另有 476 个钢辐条面通过面积筛选后因量化退化，120 个已被筛掉的辐条面即使保留也会退化。这两项均未计入表中的缺件。
- 每组两台只读取景相机。对照图左侧将一个对象的不透明面替回提取版，右侧使用交付页。两侧采用相同简化光照，保留相机附近 6 米包围盒内的邻接几何，玻璃和图集在遮挡测试中保守按实面处理。深度测试限定在该盒内，分辨率 1600×960。实际引擎截图另由 `witness.mjs` 原样生成。取景相机不改变玩家状态，无法证明各机位均能步行到达。

## 复验

在 `engine/` 目录执行。环境中的 `UPSTREAM` 指向同版上游 Git 工作树，`BLENDS` 包含两个原工程，`PAIR` 是按 [检查说明](inspection.md) 生成的同版解码目录，Python 需安装 NumPy。产物写入新目录，原文件和地图保持只读。

```sh
OUT=$(mktemp -d)
TOOLS="$UPSTREAM/tools/site-geometry"
mkdir "$OUT/source"
blender --factory-startup -b --disable-autoexec "$BLENDS/hs/huashan-12-13.blend" --python-exit-code 1 -P "$TOOLS/extract.py" -- hs "$OUT/source"
blender --factory-startup -b --disable-autoexec "$BLENDS/js/jiaosan3-v16-day.blend" --python-exit-code 1 -P "$TOOLS/extract.py" -- js "$OUT/source"
python3 -B -m unittest scripts.inspection.parts.test_audit
python3 -B -m scripts.inspection.parts.audit --source "$OUT/source" --pair "$PAIR" --tools "$TOOLS" --out "$OUT/audit"
node scripts/inspection/parts/render.mjs "$OUT/audit" "$OUT/pairs"
```

保持本工作树的校园开发服务运行，在相应端口执行实机拍摄。

```sh
WUSHAN_URL=http://127.0.0.1:4274 QA_OUT="$OUT/live" node scripts/qa/witness.mjs "$OUT/audit/poses.json"
```

优先对照 `pairs/cycle-standing.png`、`pairs/drinks.png`、`pairs/door.png` 与 `live/<机位>/0000.jpg`。在 `audit/audit.json` 按 `witnesses` 找原对象索引和 WSP 页号，`pairs/visibility.json` 记录逐部件像素。样本模板、部件形状或上游规则变化时，固定核查会停下要求重新确认样本。

## 更新模型后盲扫

新模型或新交付流到手时，先扫全部模板。扫描阶段不读故障名单、历史机位、物品名称或固定模板编号。物品名称仅用于展示。输入为同一版源模型提取、实例矩阵、布局和成对解码的旧站流。工作区的 `content/campus/upstream.json` 必须与解码版本一致。复核 WSP 时还须使用同版签名场景。

沿用上文变量。运行西园扫描前，将 `XY_BLEND` 指向同版西园 V11 工程，另行提取到同一目录。只有两站素材时将 `--sites` 改为 `hs js`。

```sh
blender --factory-startup -b --disable-autoexec "$XY_BLEND" --python-exit-code 1 -P "$TOOLS/extract.py" -- xy "$OUT/source"
python3 -B -m scripts.inspection.parts.scan --source "$OUT/source" --pair "$PAIR" --tools "$TOOLS" --sites hs js xy --out "$OUT/scan"
node scripts/inspection/parts/rank.mjs "$OUT/scan" "$OUT/rank"
python3 -B -m scripts.inspection.parts.replay --source "$OUT/source" --pair "$PAIR" --tools "$TOOLS" --scan "$OUT/scan" --ranking "$OUT/rank" --out "$OUT/replay"
node scripts/inspection/parts/render.mjs "$OUT/replay" "$OUT/preview"
WUSHAN_URL=http://127.0.0.1:4274 QA_OUT="$OUT/actual" node scripts/qa/witness.mjs "$OUT/replay/poses.json"
```

先读 `rank/shortlist.json`。每行代表一组相似外形，`variants` 保留重复楼层和配色。用 `rank/ranked.json` 查全部候选、可见角度和逐组缺失情况。`replay` 默认抽取前八组，可传 `--names` 指定本次结果中的机位。签名页不一致、重着色、重叠导致归属不唯一时停止取证。`scan/<站点>-masks.npz` 用模板号索引，数组按原提取中不透明面顺序排列。值 0 表示未判丢失，1 表示缺面但未达到部件筛选条件，2 起为部件组编号。

- **判定范围**　以同一对象中至少三个有序、同颜料且唯一命中的三角面为定位依据，合计面积至少 0.001 m²。整件无锚点、超出量化网格和大面失配分别留在待核项。无法仅凭流中不存在就判断作者有意剔除还是转换出错。改变绕序、颜色或量化退化的面不判删除。同一模板只计所有可定位实例都缺少的面。
- **几何分组**　按同色共享顶点分连通件。缺失面积达到 65% 后，再按面数、主轴尺度、是否完全消失聚合。组内累计缺失面积须达到 0.001 m²。直径相同的多段弯管可聚到一起。尺寸分桶只供审阅，同形物件的语义归属仍由源文件决定。
- **可见性**　每个模板取靠近中位位置及远处的一至两个实例。对大物体取一至两个密集区域。以候选为中心在八个方向、1.05 和 1.85 米两档距离上寻找有地面且身体空间无阻挡的站姿观察点。先用配对流相邻几何和原对象缺面作深度测试，再选代表机位回到签名 WSP 复验。初筛不包含其他站点的遮挡，也不证明玩家能走到机位。
- **排序**　初筛使用 480×288、垂直 62°。上下左右四邻同属该部件的像素计 1，细边计 0.2。近于 1.5 米的取景按距离平方折减。保留最高分视角，以实例数平方根加权。没有可站机位、仅剩细边、所有取景都被遮挡各自单列。这个分数用于排查顺序，无法代表所有游玩路径的曝光频率。

固定基线三站共 171 个候选模板，经 2,022 个观察点得 145 个具有内部可见像素的模板。11 个无站位，8 个只有细边，7 个在所选机位被挡。同形折叠后共 63 个审阅组。1,619 个明确排除对象未进入候选。教三售卖机排在本楼第一，西园三个椅壳模板均排进西园前三，692 把座椅的壳体合计损失面积 99.443%。

盲扫还找出华山 12、13 栋阳台栏杆。以此版的 `hs-86` 为例，原 `architecture.py` 的 `railing` 建立五道横杆。`balconies.py` 将其按开间分段后弯曲，每个三角面最长轴向跨度约 0.2281 m，最大面积约 0.000597 m²。两栋共 152 组、760 根弧形横杆，提取版的 671,740 个面全部在旧站流中消失，立柱仍在。十个相关立面对象共 300,358 个留存面已在签名场景中唯一配对。

仅在此固定版本上使用有名单的事后验收。它独立核对逐面掩码、显式排除项和已知误差，扫描器不加载这些预期结果。

```sh
python3 -B -m unittest scripts.inspection.parts.test_audit scripts.inspection.parts.test_scan
python3 -B -m scripts.inspection.parts.benchmark --source "$OUT/source" --scan "$OUT/scan" --ranking "$OUT/rank"
```
