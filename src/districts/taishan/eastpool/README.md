# 泰山 · 东区游泳场与游泳池更衣室看台（TS-009 / TS-010）

[泰山分区核对表](../../../../docs/progress/districts/audit/taishan.md) · [泰山实拍与几何记录](../evidence.md) · [整校装配入口](../../integration79/taishan79.py)

本目录为泰山片区 **TS-009（东区游泳场 / 五山游泳池，OSM `853584767` / `205495155` / `205495148`）** 与 **TS-010（东区游泳池更衣室与西侧三段阶梯看台，表列 2,620 m²）** 的独立可编辑 Blender 重建包。支持两种运行模式：

1. **独立空场景重建**：直接生成完整双泳池、西侧三段看台更衣室与日光环境，独立核验水体折射、看台内阶、出发台与高杆灯；
2. **本地分区小场景装配（`--context`）**：自动隐藏旧版 R74/R78 中因 OSM `covered=yes` 误加铁皮遮棚且错建为 8 泳道的通用泳池对象（`泰山 · 泳池 205495148`、`泰山 · 泳池 205495155`、`泰山 · 泳池铺装`），在不改动校园车行道、地形、芷园、东区实验楼、既有路灯与 R57 停放车辆的前提下完成真实露天双池 + 2,620 m² 看台更衣室装配与多视角 Cycles 检视。

R79 整校装配复用同一组几何和材质，隐藏对应旧模型。下列单体复建和分区测试与网页发布分开进行。

---

## 一、实证纠偏与主体定位（一次解决 TS-009 失实遮棚与 TS-010 未匹配缺口）

1. **TS-009 东区游泳场纠偏**：R74.4 / R78 的通用场地脚本（`src/campus/fields.py`）因读取到 OSM `way/205495155` 上的 `covered=yes` 标签，为 50 m 主池盖上了蓝白大跨度铁皮棚且只生成 8 条泳道。交叉核对 2022 年澎湃新闻华农导览航拍图 `271` 与 Bilibili 紫荆路实拍骑行视频 `BV18EcFzPEE3`（`sheet-01/02`）证实：**东区游泳场实为露天双池**——南侧为标准 50 m × 25 m **10 泳道**竞赛池（10 道水底 T 字线、9 条分段抗波浪泳道线、南北共 20 座蓝座白面竞赛出发台与 1–10 白色道号），北侧为 25 m × 12 m 浅水训练池，并配两座 10.5 m 高 1-2-3 六圆灯三角高杆投光灯与标志性 2.0 m 暖灰大格防滑地砖。
2. **TS-010 东区游泳池更衣室定位与重建**：[校园建设整体提升工程项目建议书表 3-8 第 164 项](https://gf.gzggzy.cn/gz2/M00/43/51/CsUnsmbNkw6Aa-moAZvdJAzI81k615.pdf#page=69)记录「东区游泳池更衣室」建于 2005 年，建筑面积 **2,620.00 m²**，在 R74.4 逐栋核查表（`docs/progress/districts/audit/taishan.md`）中处于 `未匹配` 状态，原底本仅在双池西侧（`X ∈ [683.4, 705.9]`）铺了一张单面灰地坪。对照航拍图 `271` 确认：该 2,620 m² 建筑正是双池西侧紧邻东区运动场道路的**底层更衣室 + 上部三段阶梯混凝土看台**（长约 71.2 m × 进深 16.4 m，含底层中央青蓝釉面瓷砖入池门厅、临池柱廊、下段 4 级 + 中部通廊与双小控制箱 + 上段 3 跨 7 级风化坐阶、两座白色内凹楼梯通道箱、南北两端悬挑观景阳台及西南角宽大入口石阶）。

---

## 二、公开资料来源（零外部照片拷入仓库）

本模块未向仓库拷入任何网络图片或外部照片贴图，所有池底蓝砖、物理折射水体、2.0 m 池岸大格地砖、风化看台混凝土、乱毛石挡墙、青蓝釉面砖与细丝围网均由纯程序化 PBR 节点生成；出发台 1–10 立体道号仅提取自 Blender 5.2 内置 Noto Sans CJK Regular（[OFL-Noto.txt](OFL-Noto.txt)，SIL Open Font License 1.1）的 10 个数字轮廓存于 [digits.json](digits.json)。

| 来源资料 | 可直接核实的事实 |
| --- | --- |
| [澎湃新闻 2022 华农迎新导览](https://www.thepaper.cn/newsDetail_forward_19891968)（航拍图 `271`） | 露天双池（南 50 m 10 泳道 + 北 25 m 浅池）、9 条黄蓝分段泳道线、南北两端各 10 座出发台、池边暖砂岩压顶与 2.0 m 大格地砖及铸铁圆地漏、两座 6 圆灯三角高杆灯、橙红救生圈、西侧 3 跨阶梯混凝土看台（下段 4 级 + 中部横廊双小方箱 + 上段 3 跨 7 级 + 两座白色内凹楼梯通道箱 + 中央平檐白色门框与青蓝内壁门厅 + 南北悬挑阳台与白色角柱 + 西南宽大室外石阶）、北侧毛石挡墙及东侧黑色围网。 |
| [Bilibili 骑行实拍《广东单体面积最大的大学-华南农业大学》](https://www.bilibili.com/video/BV18EcFzPEE3/)（紫荆路东行经过东实与游泳场段，本地帧表 `sheet-01/02`） | 证实近年仍为露天泳池无遮棚；确认紫荆路侧低挡墙 + 黑色细丝钢丝围网 + 下段深翠绿半透防窥网、蓝色出发台座体与面向紫荆路的白色数字道号（可读 4/5/6 号）、东岸 6 圆灯高杆灯及相对东区实验楼、芷园的高差与街景尺度。 |
| [校园建设整体提升工程项目建议书表 3-8（第 69 页）](https://gf.gzggzy.cn/gz2/M00/43/51/CsUnsmbNkw6Aa-moAZvdJAzI81k615.pdf#page=69) | 第 163 项「东区游泳场」（2005 年，722.80 m²）与第 164 项「东区游泳池更衣室」（2005 年，2,620.00 m²）及第 353 页「对一大一小两个游泳池进行修缮」记录。 |
| [OpenStreetMap 853584767](https://www.openstreetmap.org/way/853584767) / [205495155](https://www.openstreetmap.org/way/205495155) / [205495148](https://www.openstreetmap.org/way/205495148) | 外框与双池精确平面坐标（数据 © OpenStreetMap 贡献者，ODbL 1.0）。 |

---

## 三、实拍确认项、R74.4 地形适配与待核项

| 类别 | 明细 |
| --- | --- |
| **实拍确认** | 露天 10 道 50 m 主池与 25 m 浅池、9 条黄蓝红分段泳道线、20 座蓝座白面竞赛出发台与 1–10 立体道号、不锈钢扶梯与救生圈、2.0 m 大格池岸地砖与圆地漏、2 座 1-2-3 六圆灯高杆灯、西侧三段阶梯混凝土看台（11 排坐阶、两座白色内凹通道箱、两座中部小方箱、中央白色门框雨棚与青蓝釉面砖门厅、南北悬挑阳台与角柱、西南入口宽阶）、北/南/东毛石挡墙、细丝黑色围网与临紫荆路下段翠绿防窥网。 |
| **R74.4 地形适配（明示非实测原貌）** | ① **池底不改公共地形**：R74.4 场地内部地貌平底为 `Z = 2.586 m`，故将池岸完成面定为 `Z_BASE = 3.050 m`（较旧单面地坪 `2.74 m` 抬高 `0.31 m`），使双池水底 `Z = 2.650 m / 2.680 m` 严格高于既有地表 `+0.064 m`（零穿模、无需修改公共地形网格），水面位于 `Z = 2.985 m` 保留 `0.335 m` 真实折射水层，四周挡墙基脚统一深埋至 `Z = 2.200 m` 消除悬空；② **四周退让与斜坡收口**：南、东、北毛石挡墙与围网按 R74.4 实际切坡采用连续斜坡收口，西南宽阶采用 20 级踏步 + 中部平台衔接至 `Z = 6.15 m`，全区严守四侧车行道、既有路灯与 R57 停放车净距。 |
| **估算与待核（绝不凭空加招牌）** | ① **西侧临东区运动场道路背立面**：实拍 271 仅见顶缘，暂无西侧近景实拍，按更衣室采光通风功能做克制的 12 跨白色抹灰背墙、壁柱与真凹深百叶高窗，未臆造任何标牌或次门；② **更衣室室内与看台下层细部**：仅建中央门厅 4.4 m 进深检票台/洗脚槽/导流栏与两座通道箱 6 级下行内阶，未重建男女淋浴更衣室内景；③ **南看台前缘临时宣传横幅与围网小型公告牌**：因实拍字迹不可辨，均按无字建筑原貌留白，绝不臆造文字；④ **2 座救生高椅位置与浅池 6 道底线细节**：按同类校内泳池比例合理布置，待现场近拍进一步复核。 |

---

## 四、在仓库根目录运行

已用 **Blender 5.2.2 LTS**（Apple Silicon Metal GPU）实测通过，仅依赖 Blender 内置 Python 模块：

### 1. 独立空场景复建、核验与预览

```sh
blender --factory-startup -b --python-exit-code 1 -P src/districts/taishan/eastpool/build.py -- review/eastpool/standalone --overwrite
blender --factory-startup -b review/eastpool/standalone/taishan-eastpool.blend --python-exit-code 1 -P src/districts/taishan/eastpool/verify.py -- review/eastpool/standalone/verify.json
blender --factory-startup -b review/eastpool/standalone/taishan-eastpool.blend --python-exit-code 1 -P src/districts/taishan/eastpool/render.py -- --out review/eastpool/standalone --views se_aerial,grandstand_hero --res 960x640 --samples 24
```

### 2. 本地分区小场景装配、接地核验与 10 机位渲染

以下命令供已有裁切小场景的维护者复测。仓库不分发局部场景，独立复建无需该文件。

```sh
blender --factory-startup -b --python-exit-code 1 -P src/districts/taishan/eastpool/build.py -- --context review/eastpool/local_scene.blend --out review/eastpool/eastpool_in_context.blend --overwrite
blender --factory-startup -b review/eastpool/eastpool_in_context.blend --python-exit-code 1 -P src/districts/taishan/eastpool/verify.py -- review/eastpool/verify_context.json
blender --factory-startup -b review/eastpool/eastpool_in_context.blend --python-exit-code 1 -P src/districts/taishan/eastpool/render.py -- --out review/eastpool/round3 --res 1080x720 --samples 32
```

---

## 五、脚本分工、开销与三轮核验摘要

- `config.py`：`853584767` / `205495155` / `205495148` 局部坐标系、双池与看台断面尺寸、既有路灯/R57 停放车控制点及 10 组核验机位。
- `geom.py`：局部米制 BMesh 构建器（闭合长方体、UV/UZ/VZ 任意断面挤出、圆柱/圆台、救生圈环体与 3D 立体数字）。
- `materials.py`：纯程序化 PBR 材质库（折射泳池水体、水下焦散蓝砖、2.0 m 大格池岸地砖、风化看台混凝土、噪声扭曲花岗岩毛石挡墙、青蓝釉面墙砖、细丝体育场围网与绿防窥网）。
- `grandstand.py`：TS-010 底层更衣室与临池柱廊、中央青蓝瓷砖门厅、11 排三段阶梯看台、两座带 6 级下行内阶的白色内凹通道箱、南北悬挑阳台、西南 20 级宽阶及西侧百叶高窗背立面。
- `pools.py`：TS-009 下凹 50 m 10 道主池与 25 m 浅池、9 条分段泳道线、20 座含 1–10 立体道号出发台、6 座不锈钢扶梯、救生圈与高椅、2 座 6 圆灯高杆灯及四侧顺滑斜坡挡墙与围网。
- `verify.py`：零退化面、实拍构件齐全度、中央门厅 2.9 m × 2.2 m 步行净空、双池水底高于 R74.4 地表、基础深埋零悬空、路灯/R57 停放车安全净距及零侵占四侧车行道自动断言。

**Round 3 最终实测指标**（`verify_context.json` 与 `standalone/verify.json`）：

- 网格规模：`88` 个可编辑网格对象、`26,204` 顶点、`43,032` 三角面（控制在轻量 6 万面参考预算之内，其中 9 条分段泳道浮标约占 ~17k 面，后续网页版若需再压面仅需降低浮标圆柱分段即可降至 ~25k 面）。
- 几何与场地安全：`zeroAreaFaces = 0`，`roadOverlaps = 0`，池底高于 R74.4 地表最小 `+0.064 m`，裙座最低埋深 `Z = 2.200 m`（低于地表 `0.386 m` 零悬空），距既有路灯杆最小净距 `2.260 m`，距既有 R57 停放车最小净距 `3.604 m`，中央更衣室入口净宽 `2.9 m` 无遮挡。
- 三轮视觉检视返修：
  - **Round 1 -> Round 2**：将围网丝径由粗栅细化为 4 mm 体育场细丝网；深化主池/浅池钴蓝瓷砖与折射水体避免日光洗白；放亮并丰富风化混凝土坐阶与噪声扭曲卧砌毛石挡墙；将南/东/北三侧锯齿台阶挡墙改为连续顺滑斜坡；拆出底层防潮勒脚露出临池白色结构方柱；将西侧背墙实测化为真凹深百叶通风高窗并移除未实证红砖顶帽；为门厅补齐釉面砖缝、门拉手与导流栏；深化铸铁地漏多孔细节。
  - **Round 2 -> Round 3**：掏空被后廊实体封堵的两座白色内凹通道箱洞口，真实呈现 6 级下行内阶与不锈钢中央扶手；将西南宽阶南侧挡墙与紫荆路围网标高毫米级齐平顺接（消除 9 cm 跌落缝）；同步完成独立空场景与本地上下文双路径核验。

---

## 六、许可与第三方署名

- 本目录全部 Python 脚本采用 `GPL-3.0-only`（见各文件头 SPDX 声明）。
- `digits.json` 数字轮廓提取自 Blender 5.2 内置 Noto Sans CJK Regular，遵循 [SIL Open Font License 1.1](OFL-Noto.txt)。
- 场地与泳池平面轮廓数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，采用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。
