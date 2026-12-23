# 泰山 · 校园通快递服务中心

这是五山泰山生活区的独立 Blender 重建件。主厅、两排蓝白柜、黄色柜、分拣钢架、蓝篷寄件区和两块承运商标志都可分组编辑。只保留固定设施与环境参照。柜格和货架均为空，不导入视频帧、人物、包裹、袋子、广告贴纸、运单、联系方式或车辆。屏幕为几何示意，取件机无真实业务功能。

## 实拍核对

参考贡献者提供的约 106 秒竖屏实拍。下表时间从视频开头计，原片未随工程分发。

| 片段 | 对应部件 | 复核机位 |
| --- | --- | --- |
| 00:00–00:14 | 华农泰山一路路牌、浅色挑檐、华农与校园通固定门楣、临街柜体及蓝架 | Street、Front |
| 00:15–00:26 | 大件区角钢架、空格柜、柜前消防瓶、出库扫描台 | Entry |
| 00:27–00:44 | 纵向双排蓝白柜、黄柜、柜门和锁舌、灰架、风扇与吊灯 | Aisle、Pickup |
| 00:45–01:05 | 中段出口、末端柜台、侧棚入口、排水沟与坡口 | Canopy |
| 01:06–01:27 | 蓝色围布、橙色下襟、遮阳布、绿色拼接地面和空架 | Shelves |
| 01:33–01:40 | 顺丰速运与华南农业大学顺丰授权合作点挂牌、梯子 | SF |
| 01:41–01:46 | 蓝篷末端水泥地、树边京东快递红牌、钢架侧面 | JD、Carriers |

## 定位与估算

核对底本为 [86d1b2a](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/86d1b2a8f3ff559ce6335ecd8de606482a562e02)。道路名称见[分区道路表](../../../../docs/progress/districts/roads.csv)中的华农泰山一路 205493508、853584754、853584755 及泰山二路 852603758。该路牌仅能辅助判断街区，未由[楼栋清单](../../../../docs/progress/districts/buildings.csv)核定独立建筑轮廓，不占用未命名地块。无整校坐标和高程承诺，未写入正式地形、关卡、导航或完成统计。

一 Blender 单位为一米。站厅左前立柱附近为原点，沿门面向右为 +X，朝主厅内为 +Y，Z 向上。主厅约 29 × 6.2 米，侧棚约 18 × 6.4 米，檐口约高 3.3 米，柜高约 2.13 米。以上尺寸与柜格数、层数、钢构间距、前后开口、树木位置及路缘，按步行镜头、人体与设备比例推算。画面未覆盖的相邻区域只作背景。蓝篷与主厅之间转角为行走顺序推断。正式装配前请核对实际轴线、出口宽度、树池、路缘及邻楼，再调整根节点，去掉第 05、06 组示意街道和植被，复核碰撞与地表支撑。

## 复建

使用 Blender 5.2.2 LTS。中文字体优先取本地黑体、Noto Sans CJK 或苹方，也可设置环境变量 WUSHAN_LABEL_FONT 指定字体文件。字体转为网格，不分发字库。请从仓库根目录执行，首个命令输出可编辑工程和两个交换模型。

~~~sh
blender --factory-startup -b --python-exit-code 1 -P src/districts/taishan/express/build.py -- --out Wushan-parts/taishan-express --glb --context
blender --factory-startup -b Wushan-parts/taishan-express/station.blend --python-exit-code 1 -P src/districts/taishan/express/verify.py
blender --factory-startup -b Wushan-parts/taishan-express/station.blend --python-exit-code 1 -P src/districts/taishan/express/render.py -- --out Wushan-parts/taishan-express/8K --gpu --width 7680 --samples 192 Front Aisle Carriers
~~~

- `station.blend` 为材质和机位底本，时间轴第 1–11 帧切换机位。选中最外层空物体可整体移动站体。为便于编辑，近景圆角修改器只在渲染时求值。
- `station.glb` 保留站体和街道参照，`context.glb` 另带林地与草丛。GLB 使用 Y 向上，保留基础色、金属度和粗糙度。程序纹理、摄影机与光照以 Blender 为准。只生成工程可省略两个导出开关，省略植被另加 `--bare`。
- `verify.py` 复开保存的工程，沿 6 条通道每隔至多 4 厘米，检查中心和两侧各 24.5 厘米处 1.89 米高度内的路面与遮挡。该采样不代替人物动画和引擎实走。
- `render.py` 的 `--gpu` 选用 OptiX。省略时用 CPU。将宽度改为 3840 可出 4K。末尾可传机位名称，省略时渲染全部。

## 素材与权利

脚本按文件头许可。门头复用[校园库校徽及中英文标准组合](../../../../engine/content/campus/scau-logo-green.svg)，解析成白色网格。出处、校名和标志权利见[校园署名](../../../../engine/content/campus/CREDITS.md)。校园通、顺丰、京东标志按实拍外形在局部搭建，仅用于校园场景识别，相关权利归各自权利人。此模型为非官方复原，不能用作实地导航或营业指引。
