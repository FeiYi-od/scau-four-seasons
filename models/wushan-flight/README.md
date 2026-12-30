# 飞越五山

从直-20 或 UH-1H 的座位看校园，也可以驾驶单座 F-16C。三架飞机都能进机库查看内构和机件动画。这里提供可复建的模型和独立网页原型。主游戏的手机、普通漫游和存档均未改动，校园内还没有登机点。

![飞越五山预览](preview.jpg)

## 试飞

用启用硬件加速的桌面 Chrome 打开 `build/飞越五山.html` 体验直-20，或用 `build/双机展览.html` 切换 UH-1H 和 F-16C。加载后即可离线巡游。选择「起降训练 → 碰撞演示」，保持鼠标静止即可观察近楼航段。按 `R` 重试，或点「校园巡游」重新出发。

| 场景 | 操作和反馈 |
| --- | --- |
| 巡游与乘坐 | `1` 看机外，`2` 回到选定座位。直升机可换到乘客席，由驾驶员接手。按住 `C` 移动鼠标环视，松开回正。座舱限制转头角度。空格暂停，`N` 开关声音。 |
| 航图 | `M` 开关全校图，切换实景、路网或跟随机位。直升机可选点飞往并悬停，点「返回环线」继续巡游。F-16C 选点跳到最近航段。手动驾驶看大图时暂停，自动巡游继续。 |
| 直升机驾驶 | 选驾驶席和「手动驾驶」。鼠标转向和调前进速度，`Shift` 上升，`Ctrl` 下降，`W/S` 前后，`A/D` 侧移或侧倾，`Q/E` 偏航，`X` 定高悬停，`O` 开关滑门。 |
| F-16C 驾驶 | 鼠标指向飞行方向，`R` 改平，`Shift` 增油并在满油门后持续加力，`Ctrl` 减油。`G` 收放起落架，`F` 切襟翼，`B` 减速或制动。左键点射或按住连射，松开停火。仅有视听反馈。 |
| 机库与留影 | 机库中 `X` 切换蒙皮透视，`M` 查看发动机舱，`R` 演示旋翼或涡扇。选择「校园巡游」退出。`P` 按选定分辨率保存当前画面，16K 分区绘制会短暂停顿并占用较多内存。 |

使用含 `campus.five` 图层的引擎复建后，可在「飞往地标」选择飘香路北门管控口、荷园饭堂、十五号楼、三角市便民服务站和黑山 12 栋南巷。直升机到达后会悬停，切到「俯瞰」可观察地标。旧版引擎没有这层时，沿用原来的航图与建筑。

![试飞中的碰撞反馈](impact.jpg)

`sim/collisions.js` 用分段凸体近似机身、机翼、起落架和旋翼扫掠范围，在相邻飞行状态之间检查楼面、树木、地形及训练场障碍。正常接地走起降流程。撞击时 `sim/wreck.js` 接管镜头，机体部件分离、下落，训练区河面有独立水花效果。校园建筑和树木保持原状。机炮没有目标、命中和伤害系统，两架直升机均未配武器。

## 从源码重建

保留同一检出的 `engine/` 目录。使用 Blender 5.2.2 自带的 glTF 2.0 导出器、Python 3.12、NumPy、Node.js 和 npm。以下命令从仓库根目录开始，建议在 Python 虚拟环境安装 NumPy。

```sh
cd models/wushan-flight
blender --factory-startup -b --python-exit-code 1 -P export.py -- --blend
python validate.py
cd sim
npm ci
python -m pip install numpy
python prepare.py
node package.cjs
node package.cjs --duo
```

`prepare.py` 从同版引擎读取校园地形、建筑、树位、路网、俯视图和角色。`build/` 中生成三份 Blender 工程、三份含 12 秒机件动画的 GLB 和两份独立 HTML。飞行、座位、航图和撞击逻辑由网页运行。仅需模型时可在 `validate.py` 后停止，详见[机体复建与参考资料](MODELS.md)。

切换引擎版本后重新运行 `python prepare.py`，并重建网页。脚本核对 `campus.five` 与地形、建筑底本及五份 GLB 的摘要，按图层记录清除旧面、移动树木，再从已放置的模型生成共用的显示和碰撞网格。保留材质底色和顶点色，省略纹理和面积小于 0.05 平方米的细节面，坐标以 10 厘米为单位量化。其余区域仍采用基础航拍网格，未逐一导入其他可选图层。

在 `sim/` 执行以下检查。浏览器测试使用 Playwright 调用本机 Chrome。带 `--test` 的页面提供固定步进和定位接口，常规包不提供。

```sh
node physics.test.mjs
node collision.test.cjs
node package.cjs --test
node package.cjs --duo --test
node impact.test.cjs
node navigation.test.cjs
node flight.test.cjs
node heli.test.cjs
node mouse.test.cjs
node impact.test.cjs --prod
```

有 `campus.five` 时，`collision.test.cjs` 会核对五处表面高程，并让三种飞机分别撞击荷园、十五号楼和黑山。北门和服务站附近有高树，探测屋顶的垂直射线会略过树冠，实际飞行保留树木碰撞。`node impact.test.cjs --images` 还会离线飞抵五处地标，验证三种飞机撞击荷园后的停飞和复位，并在 `sim/qa/` 留下截图。

选做全机原图时，回到 `models/wushan-flight/`，用支持 OptiX 的显卡执行 `blender -b --python-exit-code 1 -P modeling/render8k.py` 或改用 `render12k.py`。`render16k.py` 只处理直-20，分块拼接还需 Windows、`nvidia-smi` 和 FFmpeg。全机原图由 Cycles 渲染，座舱留影来自网页。分辨率提升只改变输出采样，机体网格共用。

## 依据、许可与局限

- 三架机体及仪表图案由本模块制作，建模脚本和自绘底图按 [GPL-3.0-only](../../LICENSE) 提供。飞行代码按各文件 SPDX 声明授权。机号、舱内布局、性能和损毁过程为游戏近似，不能用于真实飞行或维修。
- 试飞按检出版本读取[校园数据](../../engine/content/campus/CREDITS.md)。在 `534d3bb1` 验证过五处新地标。俯视图、低中层级建筑面与树位经过简化，局部细节可能缺失。训练跑道及校外环境为虚构。地图含 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，原始地图与衍生数据库遵循 ODbL 1.0。
- 座位复用五山引擎的 `createAvatar`、骨架与坐姿。原始网格来自 Mint 的 [Young Man in White T-Shirt](https://mint.gg/free-3d-models/young-man-in-white-t-shirt)，CC0。详见[引擎许可](../../engine/LICENSING.md)和[人物来源](../../engine/art/NOTICE.md)。Three.js 使用 MIT 许可。
- F-16C 的声音节选自 Tech. Sgt. Matthew Hecht、177th Fighter Wing 在 DVIDS 发布的 [Warren Grove Range Training](https://www.dvidshub.net/video/360287/warren-grove-range-training)，来源页标为公有领域，见[录音说明](sim/RECORDING.txt)。其余飞行音效由程序合成。
