# 泰山区 18 栋 · 创新创业学院与创客空间（TS-012 / 轮廓 205502513）

[泰山分区核对表](../../../../docs/progress/districts/audit/taishan.md) · [泰山实拍与几何记录](../evidence.md) · [整校装配入口](../../integration79/taishan79.py)

本目录为泰山区 **TS-012（泰山区 18 栋，创新创业学院 / 创客空间，OSM 轮廓 `205502513`）** 的独立可编辑 Blender 重建包。支持两种运行模式：

1. **独立空场景重建**：直接生成单栋模型与日光棚，独立复核门廊、文字、窗墙与屋顶几何；
2. **本地分区小场景装配（`--context`）**：自动隐藏旧版 R74.4 通用盒体 `教学科研楼 ｜ 205502513`，在不改校园车行道、人行道、既有乔木与 R57 停放车辆的前提下完成坡地接地、同机位前后对比与多角度 Cycles 检视。

R79 整校装配复用同一组几何和材质，隐藏对应旧模型。下列单体复建和分区测试与网页发布分开进行。

---

## 一、18 栋与地图轮廓

[十区进度说明](../../../../docs/progress/districts/README.md)记录了校方 18 栋与地图 28 栋的门牌冲突。本版采用校方名称「泰山区 18 栋」。根据创客空间的西立面和迎新导览航拍中的相邻楼栋，暂将 TS-012 对应到轮廓 `205502513`，保留原始地图数据。仍需现场门牌和相邻楼号同框照片核对，尤其要与 TS-035 区分。

西南角为 `(1055.508, -685.310)`。梯形西边 33.604 m、南边 66.289 m、北边 84.711 m、东斜边 38.310 m 均为模型尺寸。学校资料提到的 4104 室用于核对楼层用途，室内房间未逐间复原。

---

## 二、公开资料与时间口径

本模块未向仓库拷贝任何网页图片或外部照片贴图，所有外墙面砖、石材、玻璃、木格栅与景石均采用纯程序化 PBR 节点生成；立体文字仅提取自 Blender 5.2 内置 Noto Sans CJK Regular（[OFL-Noto.txt](OFL-Noto.txt)，SIL Open Font License 1.1）的 24 个字符矢量轮廓存于 [glyphs.json](glyphs.json)。

| 来源页面 | 可直接核实的事实 |
| --- | --- |
| [创新创业学院官网（学院简介 / 空间风貌）](https://cxcyxy.scau.edu.cn/4444/list.htm) | 正西无畸变正立面：4 层建筑；左端灰色竖向塔楼（华农圆形校徽 + 红色竖排立体字「创新创业学院」+ 3 层左侧微挑折台）；右侧 4 大跨暖陶土橙色水平条纹面砖立面；2–4 层每跨 6 格带气窗玻璃窗、室内竖百叶与 4 层左 1 跨防盗窗栅；1 层第 2 跨深灰方钢悬挑门廊（两侧 4 柱序列）、3 级花岗岩石阶、中央黑色防滑地垫、自动玻璃大门与门厅前台；门廊上方「创客空间 MAKER SPACE」立体字与双斜拉杆；1 层第 4 跨蓝灰竖向金属帘与右缘蓝框；西南角黄蜡石景石（红色竖刻「创新创业学院」）与热带阔叶绿丛；屋顶 12 字绿色立体牌匾「华农科创大学生创业孵化器」；门前两根白色细灯柱与矮灌木花槽。 |
| [澎湃新闻 2022 华农迎新导览](https://www.thepaper.cn/newsDetail_forward_19891968)（高位照 `215` 与航拍 `267`） | 确认朝向：4 跨橙色主立面朝**西**（33.604 m 边），灰色塔楼在**西北角**；66.289 m **南立面**为浅灰白色 4 层连续横向窗带，西南转角保留橙色包边，西起第 3 跨 2/3 层间设青蓝色挑檐标识块；航拍确认平屋顶、西北塔楼出顶机房与通信天线，以及与北邻泰山 14 栋、10 栋的相对位置。 |
| [国际教育学院 2026 级报到指南](https://gdic.scau.edu.cn/2026/0828/c11155a442315/page.htm) | 证实西北塔楼底部 2 排 × 3 列共 6 台空调外机群；同时显示 2026 年屋顶牌匾已更替为红色行书「生物质工程研究院」。 |
| [生物质工程研究院官网](https://ibe.scau.edu.cn/) 与 [生物质学院 2026 通知](https://cfb.scau.edu.cn/2026/1026/c19630a449924/page.htm) | 交叉印证「创客空间 4 楼（4104 室）」与生物质工程研究院牌匾字体演进。 |
| [OpenStreetMap way/205502513](https://www.openstreetmap.org/way/205502513) | 轮廓四顶点与朝向基准（数据 © OpenStreetMap 贡献者，ODbL 1.0），沿用项目既有 `blocks.json` 局部米制坐标与 R74.4 标高基准 `Z_BASE = 4.530 m`。 |

- **时间口径选择**：本版统一采用 **2019–2022 官方完整正立面口径**（屋顶绿字「华农科创大学生创业孵化器」+ 门廊「创客空间 MAKER SPACE」），与本区 13 栋超市的 2022 澎湃导览口径一致；2026 年屋顶变更因缺少同期全立面及东/北侧照片，未做跨年代混拼，留待补拍后按需提供年代切换。

---

## 三、实拍确认项、估算适配项与待核项

| 类别 | 明细 |
| --- | --- |
| **实拍确认** | 4 层梯形体量、西北灰砖塔楼（3F 左挑、出顶机房、4 根通信天线、底 6 台空调外机）、西 4 跨暖陶土橙面砖、2–4 层 6 格窗与 4F 左 1 跨防盗栅、1F 悬挑深灰方钢门廊/3 级石阶/黑地垫/开启玻璃门、4 组实拍文字与圆形校徽、第 4 跨金属竖帘与蓝框、黄蜡石景石与阔叶绿丛、南立面浅灰白窗带/橙色包边/青蓝挑檐牌。 |
| **R74.4 地形适配（明示非实拍原貌）** | 实拍西侧前坪较为平缓；但 R74.4 底图地形由建筑平台 `Z = 4.530 m` 急降至西侧人行道（南端 `Y ≈ -678` 处约 `+0.32 m`，北端 `Y ≈ -656` 处约 `-0.42 m`）。为在不改动校园车行道、路缘、既有乔木与 R57 车辆的前提下消除悬空，采用全周界花岗岩块石挡土台基（深埋至 `Z = -1.07 m`）+ 西南切角退让既有乔木（实测净距 `1.49 m`）+ 沿墙非对称花岗岩双跑衔接台阶（南跑 24 级落至 `+0.426 m`，北跑 29 级落至 `-0.429 m`，均以红灰砖平台与石沿顺接人行道）。整校若未来更新西侧场坪地形，可同步缩减挡土台基与外阶。 |
| **估算与待核（绝不凭空加招牌）** | ① **北立面（面 14 栋）与东斜立面（38.31 m）**：暂无近景实拍，严格沿用南立面已证实的浅灰白框架与连续窗带模数，未臆造任何牌匾或次入口；② **门厅室内**：透视纵深 9.6 m 的前台、木格栅形象墙、展框与长凳按入口透视比例推定，展板不臆造小字，其余楼层及非门厅房间未建模；③ **屋顶设施**：东侧梯间、防水分格条、检修步道、4 座通风帽与 4 台室外机组按航拍比例克制布置；④ **2026 屋顶行书牌匾与 1F 第 1/3 跨内部**：待后续补拍核实。 |

---

## 四、在仓库根目录运行

已用 **Blender 5.2.2 LTS**（Apple Silicon Metal GPU）实测通过，仅依赖 Blender 内置 Python 模块。以下命令均在仓库根目录执行：

### 1. 独立空场景复建与几何核验

```sh
blender --factory-startup -b --python-exit-code 1 -P src/districts/taishan/maker18/build.py -- review/maker18/standalone --overwrite
blender --factory-startup -b review/maker18/standalone/taishan-maker18.blend --python-exit-code 1 -P src/districts/taishan/maker18/verify.py -- review/maker18/standalone/verify.json
blender --factory-startup -b review/maker18/standalone/taishan-maker18.blend --python-exit-code 1 -P src/districts/taishan/maker18/render.py -- --out review/maker18/standalone --views front_clear --res 960x640 --samples 24
```

### 2. 本地分区小场景装配、接地核验与多视角渲染

以下命令供已有裁切小场景的维护者复测。仓库不分发局部场景，独立复建无需该文件。

```sh
blender --factory-startup -b --python-exit-code 1 -P src/districts/taishan/maker18/build.py -- --context review/maker18/local_scene.blend --out review/maker18/maker18_in_context.blend --overwrite
blender --factory-startup -b review/maker18/maker18_in_context.blend --python-exit-code 1 -P src/districts/taishan/maker18/verify.py -- review/maker18/verify_context.json
blender --factory-startup -b review/maker18/maker18_in_context.blend --python-exit-code 1 -P src/districts/taishan/maker18/render.py -- --out review/maker18/round3 --views front,front_clear,sw_aerial,entry_close,tower_close,stone_close,south_facade,west_grade,east_roof,north_back --res 1080x720 --samples 32
```

---

## 五、脚本分工、开销与核验结果

- `config.py`：`205502513` 精确四顶点、局部米制坐标系、跨距层高、场地控制点（西道路红线、SW 既有树干、R57 停放车）与 10 组核验机位。
- `geom.py`：局部米制 BMesh 构建器、自动法线统一与零退化面剔除、多材质挤出 3D 文字生成。
- `materials.py`：纯程序化 PBR 材质库（四面立面均采用 `(x+y, z)` 投射避免竖向拉伸，外立面招牌采用哑光低镜反避免西晒反白）。
- `shell.py`：梯形 4 层楼板/内衬、西北塔楼、4 跨暖橙西正立面、悬挑门廊与 9.6 m 可透视门厅、南/北/东斜立面、屋顶设施及 R74.4 坡地台基与双跑非对称外阶。
- `signage.py`：3D 校徽、4 组中英文立体字、后置钢支架、雕琢黄蜡石碑、凹槽花槽、多枝百叶实体灌木与细羽棕榈丛、白色灯柱。
- `verify.py`：零退化面、文字完整度、主入口 `2.8 m × 2.5 m` 步行净空、西路红线、既有树干/车辆退让及 R74.4 地形接地/零侵占车行道核验。

**Round 3 最终实测数值**（`verify_context.json` 与 `standalone/verify.json`）：

- 网格规模：`113` 个可编辑网格对象、`49,790` 顶点、`71,316` 三角面（其中灌木枝叶占约一半，后续网页轻量化只需简化灌木即可压至 ~35k 三角面）。
- 几何与场地安全：`zeroAreaFaces = 0`，西端最外沿 `X = 1049.487`（距西侧校道红线净距 `0.287 m`），`roadOverlaps = 0`，距 SW 既有乔木 `1.49 m`，距既有西侧 R57 停放车 `6.577 m`，主入口步行净宽 `2.8 m` 无遮挡，四角相对 R74.4 地形最小净高 `+0.0391 m` 且台基全周深埋至 `-1.07 m` 零悬空。
- 视觉自检返修：历经三轮 10 机位 Cycles 检视，依次修复了灌木低模球、挡土墙竖向贴图拉伸、西晒招牌反白与白色屋顶背架抢字、西南角橙灰墙共面 Z-fighting、花槽埋土不显、棕榈宽叶片折纸感及南北外阶末级相对人行道标高差。

---

## 六、许可与第三方署名

- 本目录全部 Python 脚本采用 `GPL-3.0-only`（见各文件头 SPDX 声明）。
- `glyphs.json` 的字形几何提取自 Blender 5.2 内置 Noto Sans CJK Regular，遵循 [SIL Open Font License 1.1](OFL-Noto.txt)。
- 建筑平面轮廓数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，采用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。
