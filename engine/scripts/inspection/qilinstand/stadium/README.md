# 启林南运动场全场工程

这里复建启林南的田径场、足球场、主席台、两翼看台、跳远区、计分屏、入口、六块篮球场、两块排球场及外围环境。按米建模，局部原点为紫红墙脚中点，+X 朝东，+Y 朝北，+Z 朝上。实拍依据、同名场地排除和定位偏差见[记录](../../../../../docs/model-deviations/qilin-south-stand.md)。

## 从空目录复建

从 `engine/` 运行。实测 Python 3.12.14、NumPy 2.5.5、SciPy 1.18.1、Pillow 13、Shapely 2.2、fontTools 4.69.1、Blender 5.2.2 LTS。普通 Python 用于生成共用轮廓与检查 GLB，Blender 脚本用随附的 Python 和 NumPy。脚本生成的中间数据、模型与渲染图均留在本机，输出路径请指向专用目录。

```sh
python -B scripts/inspection/qilinstand/stadium/prepare.py local/qilin-art
blender -b --factory-startup --python-exit-code 7 -P scripts/inspection/qilinstand/stadium/build.py -- local/qilin-art
blender -b --factory-startup --disable-autoexec local/qilin-art/stadium.blend --python-exit-code 7 -P scripts/inspection/qilinstand/stadium/check_scene.py
blender -b --factory-startup --disable-autoexec local/qilin-art/stadium.blend --python-exit-code 7 -P scripts/inspection/qilinstand/stadium/export_glb.py -- local/qilin-art/stadium.glb
python -B scripts/inspection/qilinstand/stadium/check_glb.py local/qilin-art/stadium.glb --source local/qilin-art/stadium.blend
```

复用同一提交的 [主席台剖面](../stand.py)、[八字与校徽](../INSCRIPTION.md)、[树木](../../../../../models/wushan_gates/trees.py)和同目录的 geometry.py。校训由轮廓直接生成。另一处公益球场小牌仅还原可辨认的标题，生成时按顺序寻找黑体、微软雅黑、Noto Sans CJK 和苹方，转成网格。缺少这些本机字体时打印提示并略去这行小字，不影响八字校训。工程不内嵌字体文件、原片或截帧。

## 渲染和机位

在有 OptiX 设备的机器上复验东直道、草带、砂面。省略 `--optix` 可走 CPU。加 `--width 1280 --samples 8` 可快速检查。默认保存工程；下列命令用相同输入单独出图，保留已有工程。

```sh
blender -b --factory-startup --python-exit-code 7 -P scripts/inspection/qilinstand/stadium/build.py -- local/qilin-art --optix --samples 128 --views 05,26,18,27,28 --preview-only
```

| 时间线帧号 | 核对内容 |
|---|---|
| 01 / 15 | 全场、北弯与内场相对位置 |
| 07 / 08 / 09 | 西北门坡道、不锈钢双弯、金字正立面 |
| 60 / 65 / 68 | 按手持录像相应秒数校正的西直道机位 |
| 14 / 04 / 16 | 西直道、南弯投掷区、南侧球门与球网 |
| 05 / 26 / 17 | 东直道、球场间草带、篮球架与围网 |
| 18 / 27 / 28 | 跳远区、松砂压痕、黑色护边与浮砂 |

精修版使用 7680 × 4320，Cycles 自适应上限 128。五个东侧细部机位最低 12 采样、阈值 0.017，其余最低 9 采样、阈值 0.023。砂床有 673 × 1591 个顶点，压痕和堆边是几何，浮砂和近景颗粒合并成网格。GLB 用同一高度场每隔六格取点，保留场内 25 棵行道树和砂面纹理，省略宿舍、外围林带及体积雾。两种文件均为静态美术资源。

## 进入游戏踩沙

[沙面](../../../../src/systems/sand.ts)、[鞋底载荷](../../../../src/systems/sandFooting.ts)和[绘制](../../../../src/view/grounds/sand.ts)直接使用校园引擎。保留旧东看台，将体验区放在附近空地。按下列命令验证，再从仓库根目录执行 `python -I tools/gamekit/build.py --source --out local/qilin-site`，用本地 HTTP 服务打开 `play.html#here_11272_1160_180_0_840`。沿红胶道向南走进沙坑，原地跳起再落地，转身查看脚印。

```sh
node --import tsx --test tests/sand.test.ts tests/sand-view.test.ts tests/sand-walking.test.ts
```

行走、跑步和跳跃按脚底接触加载。载荷由单脚或双脚分担的质量、法向速度和缓冲行程估算。压实后继续下陷的幅度减小，部分砂被挤至印边。脚底和绘制共用约 2 厘米间距的高度网格。阻力和沉降系数用于游戏手感，未做材料实测。仅本机玩家步行时写入，压痕保留在本次场景，读档后重置。车辆、其他玩家、NPC 及单粒砂的碰撞不参与求解。

全场工程独立于[西侧约 40 米试装](../README.md)。不要直接覆盖正式 atlas 或把全场 GLB 叠在旧场地上。正式替换需统一重建场地、接触、草叶遮罩及各级地形，届时将游戏沙坑迁回新跑道旁并去重。底图 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0。校徽及题字等标识权利归各自权利人，代码按各文件 SPDX 和仓库许可分发。
