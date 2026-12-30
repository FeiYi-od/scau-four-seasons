# 泰山 · 北大门管控口（飘香路北端）

[泰山分区核对表](../../../../docs/progress/districts/audit/taishan.md) · [泰山实拍与几何记录](../evidence.md)

本目录为泰山片区**北大门管控口及南延通道**（设计桩号 `s = -18.5..85 m`，五山 R74.4 世界坐标，米制）的可编辑 Blender 程序化重建包。全部标牌与做旧 PBR 贴图由 [textures.py](textures.py) 调用跨平台开源字体（优先 Blender 内置 `Noto Sans CJK Regular.woff2` 与 `Inter.woff2`）确定性离线生成，仓库内**不存放**任何 `.png` / `.jpg` / `.blend` / 字体二进制或实拍照片。

模块通过 [__init__.py](__init__.py) 与 [build.py](build.py) 对外暴露 `install_geometry(parent=None, ...)`，支持包内相对导入与顶层隔离导入。支持两种运行模式：

1. **独立空场景模式（无需母工程）**：未检测到 `五山地貌 · DSM 滤波与场坪修正` / `校园车行道` 时，自动补入轻量参考地面 `NG_Standalone_RefGround`，并在未安装 `Wushan-R74.4.blend` 或传入 `--procedural-foliage` 时自动切换纯 BMesh 程序化植被降级模式（`procedural_fallback`），独立空场景无需下载 `Wushan-R74.4.blend` 或任何外部贴图/字体文件即可复建与校验；程序化生成 2K PBR 与中文标牌贴图需 `numpy` 与 `Pillow`（如 Blender 内置 Python 缺少时将自动调用系统 Python；若环境缺失开源 Noto 字体则自动回退系统无衬线字体，本次实测使用 Blender 5.2 自带 `Noto Sans CJK Regular.woff2` + `Inter.woff2`，SIL OFL 1.1）；
2. **本地底本上下文模式（`--context`）**：在只读底本副本中复用 `Wushan-R74.4.blend` 的 PolyHaven 照片树皮/枝叶原型（`r74_linked`，含 118 株乔木、288 丛灌木、14 盆栽与 4,767 片枯叶），并严格按可逆开关处理候选灰楼与冲突旧路灯。

---

## 一、诚实分级：实拍确认项、底本零破坏适配与估算待核项

| 类别 | 明细 |
| --- | --- |
| **① 实拍确认项** | · **北门广场与硬景（`east_gate.py`）**：风化宽幅混凝土场坪（`NG_B01`，含 `-1.8 m` 挡土裙边与北西角平滑过渡边）、贴地道路标线（`NG_B02`，关闭投射阴影）、3 组条缝铸铁雨水箅与 1 处平齐圆井盖（`NG_B03`）、双排黑黄梯形橡胶减速带（`NG_B04`）；双面竹绿/镀锌灰波形围挡及 `SGN_20` 告示（`NG_A01_W/E`）、敞开式不锈钢拱门双扇大门（`NG_A02_W/E`）、北外街贴砖柱与矛尖铁艺栏杆（`NG_A03`）；灰砖底座（`NG_C01`）、跑道形拉丝不锈钢岗亭（`NG_C02`）、监控立杆与防水电箱（`NG_C03`）、橙色道闸与红白双横杆（`NG_C04`）、4 只互锁品红水马（`NG_C05`）、蓝底电动自行车告示与禁入 A 字架（`NG_C06_L/R`）。<br>· **西侧围网、执勤棚与闸机雨棚（`west_canopy.py`）**：西侧北段路缘石与混合砖面（`NG_B05_NORTH`）、高黑铁丝围网（`NG_D01`，北段 `3.78 m` / 南段 `3.15 m`，南尾贴地埋入 `-0.04 m`）、《通告》青蓝牌与校园绿白导视箭牌（`NG_D02_A/B`）、黄三角「学生宿舍区 减速慢行」牌（`NG_D03`）、灰顶四角折叠执勤棚及蓝苫布/斜靠白布挡板（`NG_D04`，木框与白布净空 `0.026 m`）、跨通道玻璃钢架雨棚（`NG_D05`）、4 机箱 3 通道不锈钢刷卡翼闸与「入口」圆标（`NG_D06`）、西侧刷卡柱/香槟棕机箱/800 元绿牌小道闸杆（`NG_D07`）。<br>· **南延通道与东南角（`south_lane.py`）**：入口分流直列栏杆（`NG_C07`，59 根竖直立柱共线最大偏差 `0.0177 mm`）、出口通道与白拱栏/反光弹力柱（`NG_C08..C10`、`NG_E01..E02`）、黑黄橡胶坡垫（`NG_B05_SOUTH`，外露 `0.055 m`）、人行道/候收桶/深绿波纹围挡/板房与薄膜大棚蓝墙起始段（`NG_E03..E08`，严守 `min_world_s >= 53.000 m`）。<br>· **标牌文字（`textures.py`）**：`65` 组键 / `188` 张 PNG，含 20 面校园实拍标识及西侧刷卡柱打印通知，全部由跨平台开源字体实时生成。 |
| **② 底本零破坏适配与可逆开关** | · **`hide_north_placeholders`（默认 `False`）**：保守默认**恢复/保持显示**北侧 14 栋候选灰楼（传 `hide_north_placeholders=True` 或 CLI `--hide-north-placeholders` 时设 `hide_viewport/hide_render = True`，传 `False` 或不带该参数时设回 `False` 恢复可见，全流程双向可逆）。10 项必保对象（含泰山 24 栋 `住宅 ｜ 205502453`、五山地貌、校园车行道等）始终强制核验可见。<br>· **`mask_old_lamps`（默认 `True`）**：对共享对象 `行道路灯` 按拓扑连通分量筛选落在走廊 `s ∈ [-8, 68], n ∈ [-5, 12.5]` 内的 3 根冲突杆（72 顶点），施加非破坏反向顶点组 `MASK` 修改器（`NG_Mask_Conflict_Lamps` / `NG_Hide_Conflict_Lamps`）；传 `--no-mask-old-lamps` 可立即移除恢复原状。<br>· **外部底本只读**：上下文模式拒绝原地覆盖 `--context` 底本；贴图默认写入外部临时缓存或 `<out_dir>/_textures_cache`，保存 `.blend` 前打包进工程文件以防跨机丢图。<br>· **渲染内存优化**：[render.py](render.py) 仅在内存中把 `OBJECT` 材质覆盖去重为共享 `DATA` 变体网格（避免 OptiX 重复 BVH 显存溢出），不改写磁盘上的 `.blend`。 |
| **③ 估算待核与未测范围** | · **尚未接入整校装配与游戏引擎**：当前仅完成独立单体与本地上下文 `.blend` 复验，**未接入 `integration79/taishan79.py`**，**未导出至游戏引擎或网页端**，未执行游戏内漫游、手机入口、触屏与旧存档实走测试。<br>· **独立降级植被外观**：未挂载 `Wushan-R74.4.blend` 时的 `procedural_fallback` 树冠采用轻量化多面体分叉剪影，仅用于零依赖几何与标牌校验；完整写实枝叶需在上下文模式复用 R74.4 树库。<br>· **估算与模糊小字**：板房背面、棚架后段进深、五金构件及排水坡度按邻近已知尺度估算；远距或运动模糊难以逐字辨清的小字（如 `SGN_14` 下白栏、`SGN_19` 下四条、`SGN_20` 围挡小黄告示）采用标准校园方向/安全提示样式，不杜撰具体楼名。 |

---

## 二、在仓库根目录复现

已在 **Windows + Blender 5.2.2 LTS + NVIDIA GeForce RTX 3080（Cycles OPTIX + OpenImageDenoise + AgX）** 实测通过。贴图生成依赖 `numpy` 与 `Pillow`（Blender 内置 Python 缺失时自动调用系统 Python）；“零外部底本依赖”仅指独立空场景无需下载 `Wushan-R74.4.blend` 或外部贴图/字体文件。如环境缺少开源 Noto 字体，将自动回退系统无衬线字体；本次实测命中 Blender 5.2 自带 `Noto Sans CJK Regular.woff2` + `Inter.woff2`（SIL OFL 1.1），溯源记录随 `--verify-out` 写入报告的 `fonts` 字段。

### 1. 纯 Python 配置、源码卫生与 CI 检查（零 Blender 依赖）

```sh
python3 -I src/districts/taishan/piaoxiang_north_gate/test_config.py
python3 -E -S -B src/districts/taishan/piaoxiang_north_gate/test_config.py
python3 -B src/districts/scene.py taishan
python3 -B src/districts/taishan/test_model.py
python3 -I tools/ci/check_districts.py --all --list
```

### 2. 模式 A：独立空场景复建、校验与晴天预览

```sh
blender --factory-startup --disable-autoexec -b --python-exit-code 1 -P src/districts/taishan/piaoxiang_north_gate/build.py -- .wushan-parts/piaoxiang_north_gate/standalone --overwrite --procedural-foliage --verify-out .wushan-parts/piaoxiang_north_gate/standalone/verify_standalone.json
blender --factory-startup --disable-autoexec -b .wushan-parts/piaoxiang_north_gate/standalone/taishan-piaoxiang-north-gate.blend --python-exit-code 1 -P src/districts/taishan/piaoxiang_north_gate/verify.py -- --out .wushan-parts/piaoxiang_north_gate/standalone/verify_standalone_reopen.json
blender --factory-startup --disable-autoexec -b .wushan-parts/piaoxiang_north_gate/standalone/taishan-piaoxiang-north-gate.blend --python-exit-code 1 -P src/districts/taishan/piaoxiang_north_gate/render.py -- --mode daylight --views daylight_02_checkpoint_closeup --res 1280x720 --samples 48 --out .wushan-parts/piaoxiang_north_gate/standalone/renders
```

### 3. 模式 B：本地底本上下文复建、全检与 RTX 3080 Cycles 渲染

仓库不分发母工程或 R74.4 树库，以下命令供已备本地底本副本与 `Wushan-R74.4.blend` 的维护者复测：

```sh
blender --factory-startup --disable-autoexec -b --python-exit-code 1 -P src/districts/taishan/piaoxiang_north_gate/build.py -- --context <south_base.blend> --out .wushan-parts/piaoxiang_north_gate/context/north_gate_official_context.blend --overwrite --hide-north-placeholders --verify-out .wushan-parts/piaoxiang_north_gate/context/verify_context.json
blender --factory-startup --disable-autoexec -b .wushan-parts/piaoxiang_north_gate/context/north_gate_official_context.blend --python-exit-code 1 -P src/districts/taishan/piaoxiang_north_gate/verify.py -- --context --expect-placeholders-hidden --expect-lamps-masked --out .wushan-parts/piaoxiang_north_gate/context/verify_context_reopen.json
blender --factory-startup --disable-autoexec -b .wushan-parts/piaoxiang_north_gate/context/north_gate_official_context.blend --python-exit-code 1 -P src/districts/taishan/piaoxiang_north_gate/render.py -- --mode daylight --views all --res 1920x1080 --samples 128 --out .wushan-parts/piaoxiang_north_gate/context/renders/daylight
blender --factory-startup --disable-autoexec -b .wushan-parts/piaoxiang_north_gate/context/north_gate_official_context.blend --python-exit-code 1 -P src/districts/taishan/piaoxiang_north_gate/render.py -- --mode overcast --views n2s_t006,n2s_t009,n2s_t014 --res 1920x1080 --samples 96 --real-dir <frames_real_dir> --compare-dir .wushan-parts/piaoxiang_north_gate/context/renders/compare_pairs --out .wushan-parts/piaoxiang_north_gate/context/renders/overcast
```

如需在默认保守策略下保留北侧 14 栋候选灰楼，去掉 `--hide-north-placeholders` 与 `--expect-placeholders-hidden` 即可；如需关闭旧路灯遮罩，附加 `--no-mask-old-lamps`。

---

## 三、实测校验指标（Blender 5.2.2 LTS / RTX 3080）

| 检查项 | 模式 A（独立空场景 + 程序化降级） | 模式 B（上下文 + R74.4 真树） |
| --- | --- | --- |
| 综合结果 | `ok = true`（9/9，`failures = []`） | `ok = true`（18/18，`failures = []`） |
| 产物规模 | `88.77 MB`，`994` 对象 / `169` 唯一网格（含参考地面），`231,426` 唯一顶点 / `181,454` 唯一面 | `507.24 MB`，`993` 对象 / `168` 唯一网格，`3,707,156` 唯一顶点 / `2,989,737` 唯一面 |
| 退化面 / 缺图 | `0` 退化面 / `0` NaN，`158/158` 贴图已打包（`0` 缺失） | `0` 退化面 / `0` NaN，`221/221` 贴图已打包（`0` 缺失） |
| `NG_E08` 边界红线 | `min_world_s = 53.00199 m`（`≥ 53.000 m`，`0` 越界点） | `min_world_s = 53.00199 m`（`≥ 53.000 m`，`0` 越界点） |
| `NG_C07` 立柱共线 | `59` 根竖杆，最大偏差 **`0.0177 mm`**（`≤ 5.0 mm`） | `59` 根竖杆，最大偏差 **`0.0177 mm`**（`≤ 5.0 mm`） |
| `NG_D04` 白布净空 / 坡垫外露 | 净空 `0.026 m`（`≥ 0.020 m`）/ `0.055 m`（`≥ 0.035 m`） | 净空 `0.026 m`（`≥ 0.020 m`）/ `0.055 m`（`≥ 0.035 m`） |
| 跨模块 BVH 碰撞 | 13 对全部 `0` 重叠 | 13 对全部 `0` 重叠 |
| 必保 / 候选灰楼 / 旧路灯 | 独立模式不适用 | 10/10 可见、14/14 隐藏、`行道路灯` 走廊内 `0` / 走廊外 `6,216` |
| 扩框地面突刺与北西角外缘 | 独立模式不适用 | `s ∈ [-18, 72], n ∈ [-16, 25]` 共 `3,417` 铺面点突刺 `0`；北西角 `144` 个外缘样本最大高差 **`0.05857 m`**（`≤ 0.08 m`） |
| 围挡 / 网尾 / 大门净距 | 独立模式不适用 | `NG_A01_E/W` 悬空 `0`（39/34 截面）；`NG_D01` 南尾 `max_gap = -0.0376 m`；`NG_A02_E` `[0.0211, 0.0429] m`、`NG_A02_W` `[0.0219, 0.0426] m` |
| 118 株乔木与低干净空 | `118` 株（`procedural_fallback`） | `118` 株（`r74_linked`），`0` 悬空、`0` 树干硬碰撞、`NG_Tree_W18↔NG_D01 = 0`、`NG_Tree_E24↔NG_E07 = 0` |
| `daylight_02` 双蓝牌入画 | `NG_C06_L = true`、`NG_C06_R = true` | `NG_C06_L = true`、`NG_C06_R = true` |
| Cycles GPU 渲染耗时 | `1280×720 / 48 spp` 晴天预览 `5.71 s` | `1920×1080 / 128 spp` 晴天 3 张 `90.88 s`；`1920×1080 / 96 spp` 阴天 3 张 + 双联对比图 `77.77 s` |

纯 Python 与 CI 门禁记录：
- `test_config.py`（`-I` 与 `-E -S -B`）：`6/6` 通过；
- `scene.py taishan`、`taishan/test_model.py`（`9/9`）、`check_districts.py --all --list`（`26` 项、`0` 未覆盖，已将 `taishan/piaoxiang_north_gate` 列入 `NESTED_MANUAL`）：全部通过；
- `tools/ci/test_districts.py -v`：`26/27` 通过（唯一报错为上游既有 `test_only_registered_entry_points_and_no_execution_in_list` 在 Windows NTFS 创建含换行符文件名 `odd\nname.py` 时触发 `OSError [Errno 22]`，未改动该上游用例）。

---

## 四、文件分工与开源许可署名

- **文件分工**：`__init__.py`、`config.py`、`layout.json`、`textures.py`、`east_gate.py`、`west_canopy.py`、`south_lane.py`、`foliage.py`、`build.py`、`verify.py`、`render.py`、`test_config.py`、`OFL-Noto.txt`、`README.md`。
- **代码许可**：本目录全部 Python 脚本采用 `GPL-3.0-only`（见各文件首行 SPDX 声明）。
- **字体署名**：标牌生成优先使用 Blender 5.2 内置开源字体 `Noto Sans CJK Regular.woff2` 与 `Inter.woff2`，遵循 [SIL Open Font License 1.1](OFL-Noto.txt)（不随仓库分发字体二进制）。
- **地理与背景底本署名**：道路与邻域基准源自校园底本与 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，采用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。
- **可选树库与天光环境**：上下文模式复用的 PolyHaven 树木/蕨类原型与 `overcast_soil_puresky.hdr` 来自本地只读底本与 `Wushan-R74.4.blend`，遵循 CC0，不随本包分发。
