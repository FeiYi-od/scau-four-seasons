# 华农五山 · 东门和西门

本地建筑外观研究稿，使用 Blender 5.2.2 LTS 生成。两份 .blend 均内置材质、网格、相机、昼夜灯光和说明，不依赖外部字体、插件或在线贴图。模型均以 CPU 模式保存。切换到对应帧即可选择机位，Ctrl + F12 会按时间轴渲染整套视角，单帧按 F12。两份工程相互独立。

| 帧 | East-Gate.blend | West-Gate.blend |
|---|---|---|
| 1 | 从校外向内斜俯看，参考校方 2022 年照片 | 门牌柱、入口与广场全景 |
| 2 | 沿校道向汇景北路看，参考 2026 年报到指南 | 榕树、耐候钢树池与西门题字 |
| 3 | 弧窗和南向雨棚近景 | 校名柱与柱脚 |
| 4 | 入口区俯瞰 | 广场和校道俯瞰 |
| 5 | 雨棚傍晚光照 | 蓝调时刻全景 |
| 6 | — | 稻穗镂空与背光 |
| 7 | — | 景墙、树池与老榕树夜景 |

## 外观精修

两处入口均增加路面细粒与沥青色差、铺地缝隙的高差和树干曲面的分段细节。东门门房按窗框围合成可透光的空间，补入百叶、值班台、座椅、档案柜和顶灯。窗后陈设与夜间照明为展示用推测，不能据此判断实际房间布置。雨棚有独立压条、密封圈和连接件。西门根据[树池正面图](https://imagepphcloud.thepaper.cn/pph/image/250/510/317.jpg)和[景墙夜景](https://imagepphcloud.thepaper.cn/pph/image/250/510/331.jpg)调整两株榕树的位置，补齐根须、草丛、压边和排水格栅。路灯与车位参考[入口外观](https://imagepphcloud.thepaper.cn/pph/image/250/510/307.jpg)估算。两处门禁设施均为外观模型。

## 模型分层

- 01 为门区核心建筑，02 为道路铺地、路灯、单车及街道设施，03 为植栽，04 为背景建筑，05 为机位与照明。背景体块用来表现尺度、遮挡和反光。整校接入时可以整体替换 02 至 04 组。
- 名称以 -Core.glb 结尾的文件仅保留 01 组。东门含岗亭、通道雨棚、闸机与车辆道闸。西门含门牌柱、题字、树池、折线景墙、琉璃柱、栅栏、稻穗与灯箱。其余 GLB 保留场地与植栽。GLB 使用基础材质，省略程序纹理、部分微倒角、相机、昼夜灯光和动画。叶簇共享网格，完整场景展开后面数较高。
- 位置以车行道中心为局部原点，入校方向为 Blender +Y，面向校内的右侧为 +X，竖直为 +Z，单位米。路面 Z=0，广场铺地 Z=0.13。单独导入核心资产时请补齐地坪。glTF 使用标准 Y 向上坐标，导回 Blender 可恢复本地轴向。

## 地理与外观依据

本地参考的是 [scau-four-seasons 6c6653c 底图](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/6c6653cef66d13349e39ab5c79fb42221149d3ab/src/campus/terrain74/inputs/geo/base.json) 和 [转换公式](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/main/src/campus/geo/parse_osm.py#L15-L17)。各自 JSON 文件和场景自定义属性保存了入口参考点、方向与统计。复核前不要直接覆盖整校地形。

| 场景 | WGS84 参考经纬度 | 由局部换算至项目米制水平面 |
|---|---|---|
| 东门 | [113.3623303, 23.1536798](https://www.openstreetmap.org/node/6510688860) | 绕 Z 轴转约 −1.33°，再平移到 (955.423, −699.962) |
| 西门 | [113.3407062, 23.1660033](https://www.openstreetmap.org/node/5808417502) | 绕 Z 轴转约 −150.36°，再平移到 (−1258.885, 664.865) |

- 东门即[校方交通公告](https://bwc.scau.edu.cn/2026/0828/c786a442337/page.htm)所称原汇景北门。对照[校方图集](https://www.thepaper.cn/newsDetail_forward_19891968)和[新生指南](https://gdic.scau.edu.cn/2026/0828/c11155a442315/page.htm)推估门房尺寸。弧窗半径 2.52 米、檐顶约 3.95 米，采用照片比例，两片雨棚沿不同方向伸出。保留 2022 年照片可见的雨棚，近年门禁及细部可能有变化。隔街住宅入口未并入华农校门。汇景北路只制作了临近路段，未完整复建公交总站。
- 东门与[项目 TS-011](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/main/docs/progress/districts/additional.csv#L63)的对应关系仍需确认。表中 84.21 平方米是建筑面积，未用作平面面积约束。
- 西门依据[校方改造报道](https://www.scau.edu.cn/2023/0504/c17646a344833/page.htm)和[校方照片](https://m.thepaper.cn/baijiahao_22958531)。主柱顶高 6.26 米为估计值。柱体与部分砖墙由分砖网格组成，稻穗图案为程序绘制的穿孔板，校名与“西门”使用本机字形转成网格，徽章、字体、植物均为近似。未分发字体文件。校门位置与 [871201136 校道](https://www.openstreetmap.org/way/871201136)在项目收录范围的最近端点相距约 65 米，已独立建模，接入前需核对原点及路网。HS-073 登记范围只含西门值班室。
- 植被与车位配置、窗后空间、隐蔽立面、墙体长度、周边建筑和地下高程未实测。照片日期跨年，未做摄影测量或全套室内。没有制作人物、实拍贴图、碰撞体和运行时交互。地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0。卫星图参考 Esri World Imagery，未打包或用作纹理。

## 在本机重新生成

从项目文件夹打开 PowerShell，使用未占用的输出目录。build.py 拒绝覆盖已有的同名成果。生成西门题字时需要 Windows 楷体和黑体。默认从系统 Fonts 目录读取，也可设置环境变量 SCAU_FONT_DIR，指向含有 simkai.ttf 和 simhei.ttf 的合法本地字库目录。已有 Blender 和 GLB 成品不会再请求系统字形。

~~~powershell
$blender = 'blender.exe'
& $blender --factory-startup -b --disable-autoexec -t 8 --python-exit-code 1 -P build.py -- East 复建 --glb
& $blender --factory-startup -b --disable-autoexec -t 8 --python-exit-code 1 -P build.py -- West 复建 --glb
& $blender --factory-startup -b --disable-autoexec -t 8 --python-exit-code 1 -P verify.py -- 复建
& $blender -b 复建\East-Gate.blend --disable-autoexec -t 8 --python-exit-code 1 -P preview.py -- 查看 8 1000 01 02 03 04 05
& $blender -b 复建\West-Gate.blend --disable-autoexec -t 8 --python-exit-code 1 -P preview.py -- 查看 8 1000 01 02 03 04 05 06 07
~~~

生成脚本在本地使用，按 GPL-3.0-only 提供。参考资料与标识保留各自署名和权利。

## 字形

默认从 Windows 系统字体目录读取 simkai.ttf 和 simhei.ttf。其他平台可通过环境变量 WUSHAN_SIMKAI 和 WUSHAN_SIMHEI 指定可用的本地中文字体文件。替换字体时应重新核对标识的宽高、笔画与朝向。字体只在复建时读取，仓库未附字体文件。

## 出图与接入范围

在当前目录运行上面的命令，输出到新的空目录。小图用于快速检查构图。正式样张使用 Blender 5.2.2 LTS、Cycles 和 OptiX，长边 4096 像素，16 位 RGB PNG。自适应采样设为 32 至 4096 次，噪声阈值 0.009，最多反弹 12 次，使用 OpenImageDenoise。

本目录提供单独复建的模型，未覆盖校园母工程、地面、碰撞或线上站点。导入整校前仍需在同版本副本中复核位置、高差、遮挡与通行。请将生成的工程和导出文件留在本地。
