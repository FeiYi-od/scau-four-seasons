# 燕山 · 校医院北门新院 YS-016

[逐栋清单](../../../../docs/progress/districts/audit/yanshan.md) · [位置、照片和待核项](../evidence.md#ys016) · [分区接口](../../CONTRACT.md)

从空场景独立生成门诊综合楼、两侧附楼、前后院、北门校道的一段和六层中有资料可查的室内空间。整校里仍保留原有通用楼体，本目录不改变 `model.py`、整校地形或线上站点。

![从西南角看门廊、左侧附楼和院前绿岛](west.jpg)

## 从大门走到窗口

进门左转是挂号收费，只有 01、02 两个窗口。正对门口的是取药台。位置和挂号窗口数量按现场反馈校正，取药台暂设三窗，尚待核实。

![从入口斜看左手的挂号收费双窗和正面的取药台](arrival.jpg)

| 从候诊区回看分诊台与取药台 | 三层针灸理疗床旁 |
| --- | --- |
| ![分诊台、地坪及天花](triage.jpg) | ![帘轨、灯具与床头设备](therapy_close.jpg) |

## 本地复建

以下命令从仓库根目录进入本目录后执行。测试使用 Python 3.10.11、Shapely 2.1.2、Blender 5.3.1 和 Noto Sans SC Bold。Python 预处理和 Blender 各自使用自己的解释器。Blender 命令请作为独立后台进程运行，会清空进程内的场景。

```sh
cd src/districts/yanshan/hospital
python -m pip install shapely==2.1.2
python network.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P build.py -- --glb
blender -b --factory-startup --disable-autoexec out/SCAU-Hospital.blend --python-exit-code 1 -P check.py -P road_check.py -- --strict --both-directions
```

- 缺少中文字体时，将环境变量 `SCAU_FONT`、`SCAU_CJK_FONT` 都指向可用的本地中文粗体文件。可用 `SCAU_LATIN` 指定英文。字标在构建时转成网格，打开工程无需外链字体。
- 输出写入 `out/`。默认保留已有工程。另存手工修改后，可在生成命令的 `--glb` 后追加 `--overwrite`。工程内以米为单位，切换时间线第 1 至 29 帧查看相机。第 7 帧正对门厅，14 至 16 帧分别是入口斜视、挂号收费和取药。
- `check.py` 复开后检查网格、外部依赖、相机、GLB 以及窗口数量、朝向和位置。检查记录在 `verification.json` 和 `road-verification.json`。build.py 和 road_check.py 还为查看器提供机位与路径数据，打包网页前请运行上面的全部命令。

导出分组和复现本页五张预览图可分别执行以下命令。省略 `--jpeg` 可生成 PNG，省略 `--render` 及其后的机位名可渲染全部机位。

```sh
blender -b --factory-startup --disable-autoexec out/SCAU-Hospital.blend --python-exit-code 1 -P architecture.py
blender -b --factory-startup --disable-autoexec out/SCAU-Hospital.blend --python-exit-code 1 -P render.py -- --width 1280 --samples 10 --jpeg --render west arrival roads therapy_close triage
```

| 文件 | 选择范围 |
| --- | --- |
| `SCAU-Hospital.blend` | 可编辑完整场景、程序材质、照明和机位 |
| `SCAU-Hospital.glb` | 全部 721 个网格对象，导出时简化程序着色器 |
| `YS-016-architecture.glb` | 主楼与附楼，已包含室内。不要重复追加内装 |
| `YS-016-interior.glb` | 内装单独导出，385 个对象，按 `IN1_` 至 `IN6_` 区分楼层 |
| `YS-016-roads.glb` | 单独的道路、路缘、车棚、铺装、标线和出入口设施 |

## 离线漫游

查看器与校园网页版独立。使用 Node.js 24、npm 和本机 Edge 复测。构建完成后可直接打开 `out/校医院漫游.html`，无需联网。仅查看网页无需安装 Node.js。

```sh
npm --prefix viewer install --no-package-lock
npm --prefix viewer run build
npm --prefix viewer run test:walk
npm --prefix viewer test
```

- 按 **4** 进入门厅，点击顶部三个按钮切换窗口。拖动环顾，WASD 或屏幕按钮移动，R 复位。左上角可选 18 个室内视角。楼层之间通过菜单切换，部分房间相互独立。
- 按 **6** 俯视院区，按 **T** 显示道路检测线。7、8、9 分别转到落客岛、西南入口、东侧连廊。
- `test:walk` 验证两个收费窗口和取药台都能从门厅走到、不可穿过台面，原右侧重复柜台区域可通行。完整测试用 Playwright 和已安装的 Edge 离线检查室内机位、触控尺寸布局、道路叠线和外景切换，可设置 `BROWSER_CHANNEL=chrome` 改用本机 Chrome。
- 本机输出的完整 GLB 为 48,810,984 字节，按实例计 1,843,774 个三角面，其中树冠和重复家具开销较大。查看器复用相同网格、按材质和楼层合批。单文件约 16.6 MiB，适合独立复核。整校接入前还需另做轻量化和移动设备性能测试。

## 院前环路

![西南接入口、门诊落客岛、两侧通道和后场](roads.jpg)

`lines.json` 和 `surfaces.json` 是按公示图比例尺换算的折线和铺装控制面，`index.json` 记录折线来源。修改边界后重新运行 `network.py`。它生成路面三角网格、路缘、铺装、接缝和绿化点位。安装 Matplotlib 与 NumPy 后可选运行 `python draw_plan.py` 生成 `out/renders/guide.png`。

`hospital_routes.py` 给出 14 条校道路段、出入口、院内环路及横道采样路径。`road_check.py` 对这 14 条路径和两处连廊分别正反向采样，合计 103,398 次。检查路面连续性和上方 2.30 米净空，普通路段检查宽 1.80 米，横道 2.40 米，连廊下 5.16 米。两处廊下最低上方命中高程约 3.69 米。未做车辆转弯包络、真实道路通行或整校碰撞测试。

## 坐标和接入边界

主楼墙线中心为平面原点，局部 X 沿长边朝东南，Y 指向后场，Z 朝上。道路 Z 为 0 米，门厅地坪为 0.30 米。GLB 沿用 glTF 的 Y 向上约定。

与 R74 的近似配准初值为绕 Z 旋转 −20.8004°，再将中心移至 (−539.685, 753.781) 米。该估计来自施工期底图与南廊角点，未回装复验。总装前应复核地坪、校道与围墙衔接，确认原轮廓 `1154193763` 的通用楼体和屋顶附属网格替换范围。

Python 脚本按 GPL-3.0-only 提供，查看器源码按 MIT 提供。预览图由本目录脚本直接渲染，未嵌入第三方照片或字体文件。校名、标志和引用资料权属归原权利人。仅供校园模型展示。
