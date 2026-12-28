# 飞越五山的机体复建

三架飞机由 Blender Python 脚本按米制建模。模型原点位于停机坪，机头朝 +X。Blender 使用 +Y 向左、+Z 向上，导出的 glTF 使用 +Y 向上、+Z 向右。每个文件自带一段 12 秒的机件展示动画。

## 导出

在本目录运行 Blender 5.2.2 LTS，启用随附的 glTF 2.0 扩展。默认命令只生成三份 GLB 并校验，不启动画面渲染。生成目录为 `build/`，已有同名输出会被替换。

```sh
blender --factory-startup -b --python-exit-code 1 -P export.py
```

用 `--model` 可单独复建一架。加 `--blend` 保留可编辑工程，加 `--preview` 可选渲染一张 3840 × 2160 的全机图。渲染使用 Cycles，优先选择可用的 GPU。下方示例只构建直-20。

```sh
blender --factory-startup -b --python-exit-code 1 -P export.py -- --model Z-20 --blend --preview
```

| 机型参数 | 默认输出 | 三角面 | 活动通道 | 内嵌图像 |
| --- | --- | ---: | ---: | ---: |
| `Z-20` | `build/Z-20.glb` | 315,530 | 10 | 20 |
| `UH-1H` | `build/UH-1H.glb` | 255,962 | 10 | 13 |
| `F-16C` | `build/F-16C.glb` | 381,038 | 21 | 15 |

三机导出后，也可用普通 Python 运行 `python validate.py` 复查文件结构、纹理内嵌、活动节点、动画时间序列和旋转四元数。Blender 可导入这三份 GLB 播放第 1–289 帧，检查舱门、检修盖、旋翼、舵面和起落架。生成的工程、模型和预览图只需保存在本地。

## 建模依据与估算

- **直-20**由 [z20.py](modeling/z20.py)、[zdrive.py](modeling/zdrive.py) 和 [zcabin.py](modeling/zcabin.py) 生成。参考[国防部介绍](https://www.mod.gov.cn/gfbw/gfjy_index/4808008.html)和[航展照片](https://commons.wikimedia.org/wiki/File:Z-20_Airshow_China_2022_ground.jpg)制作五叶旋翼、机体、轮架与滑门。机号 LH 96217 为装饰。两名机组、八个客座、五块主屏和后舱布置按展示需要估算。机身的中文小标牌用自绘笔画生成。
- **UH-1H**由 [huey.py](modeling/huey.py)、[uhframe.py](modeling/uhframe.py) 和 [cabin.py](modeling/cabin.py) 生成。参考[飞行博物馆展品](https://www.museumofflight.org/Exhibits-and-Events/Aircraft/bell-uh-1h-iroquois-huey)、[传动布局图](https://milviz.com/Online_products/Manuals/UH-1H_Flight_Manual.pdf#page=57)和 [NASA 试验报告](https://ntrs.nasa.gov/api/citations/19830024247/downloads/19830024247.pdf#page=17)。座位配置、舱内设备、管线走向和控制杆行程为展示估算。
- **F-16C**由 [falcon.py](modeling/falcon.py)、[jetframe.py](modeling/jetframe.py)、[cabin.py](modeling/cabin.py) 和 [fairing.py](modeling/fairing.py) 生成。参考[机型简介](https://www.shaw.af.mil/About-Us/Fact-Sheets/Display/Article/663884/f-16c-fighting-falcon/)、[机身结构资料](https://www.joebaugher.com/usaf_fighters/f16_5.html)、[驾驶舱照片](https://commons.wikimedia.org/wiki/File:F-16C_cockpit_m02006112700032.jpg)和[左翼根双通风口照片](https://commons.wikimedia.org/wiki/File:F-16-Vulcan-Cannon-2vent.jpg)。机翼内部、发动机、起落架折叠路径和设备布局为示意。左翼根整流罩只有外观，模型不含内部武器机构。

机体网格、材质与仪表图案由本模块生成。上述图片和资料仅供外形参考，模型不嵌入原照片或其他游戏的资产。[finish.py](modeling/finish.py) 使用固定种子生成漆面和法线图，烘焙局部遮蔽。仪表底图 [panel.png](modeling/art/panel.png) 和 [glass.png](modeling/art/glass.png) 已随附，常规复建不需单独安装字体或 Pillow。若要编辑图案，可用带 Pillow 的 Python 依次运行 `python modeling/cabin.py --atlas` 和 `python modeling/zcabin.py --atlas`。该操作会替换两张底图，文字外观取决于本机可用字体。

本模块的建模脚本和自绘仪表底图按 [GPL-3.0-only](../../LICENSE) 提供。原机体涂装和标识归相应权利人。
