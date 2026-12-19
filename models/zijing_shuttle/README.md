# 华农五山 · 紫荆小巴与泰山九栋站

按学校 2023 年发布的 4 号泰山线、2024 年公开车队照片制作。场景为泰山九栋站临停的白色敞开电瓶车，未载人。

## 文件

- 复建/Zijing-04.blend　Blender 5.2.2 LTS 可编辑工程，含材质、车辆、站牌、植被、灯光和七个视角。默认使用 CPU。只切换相机，不包含行驶动画。几何体与字形均内置，无需额外贴图与字体。
- 复建/Zijing-04.glb　仅小巴，优先用来接入项目。轮心节点 Hub.FL、Hub.FR、Hub.RL、Hub.RR 支持单独转动。驾驶员左侧为车身局部 +X，右侧为 −X，轮子半径约 0.285 米。
- 复建/Taishan-9.glb　仅站牌及其灯杆，几何底端靠近局部原点。文字和路线为 2023 年试运行版本，站序按照去西南门方向。未制作付费码或运营信息。
- 复建/Zijing-04-Scene.glb　含小巴、站牌及完整道路植栽。三份 GLB 采用基础 PBR 材质，省略 Blender 相机、灯光、部分小倒角和程序纹理。完整环境的树叶用共享网格，展开后面数较高。
- 复建/Zijing-04.json　几何统计、轮心坐标与包围盒。尺寸单位米，路面 Z=0，Blender 局部 −Y 为前、+Z 为上。glTF 导出使用标准 Y 向上坐标。

| 帧 | 机位 | 帧 | 机位 |
|---|---|---|---|
| 1 | 泰山九栋站到站全景 | 2 | 上车侧和红色安全环 |
| 3 | 后排与脚踏板 | 4 | 仪表台、方向盘 |
| 5 | 侧面正交视图 | 6 | 弧形前挡和灯组 |
| 7 | 泰山九栋站牌 | | |

## 精修版

- 车头采用连续成形的 A 柱和贴合曲面的下保险杠，前灯有独立弧形灯罩、反射槽与固定环。车牌留白，未编造牌号。
- 四轮采用 96 段旋转胎体，胎肩切纹、胎侧模压圈、轮毂气门帽均跟随各自轮心。红色拉环为连续封闭管件。
- 加入座垫滚边和缝线、方向盘包边、喇叭图示、仪表分划及示意刻度。仪表与机械细节按可见形状估算，刻度与读数无实测含义。
- 胶皮、座椅、涂白树干、路面和地砖使用不同尺度的程序纹理，林带由共享枝叶实例组成。相机 4 和 6 调整了取景和焦点。

## 实景依据与估算

- [华南农业大学发布的试运行图文](https://m.thepaper.cn/newsDetail_forward_25650057)给出四条线路。参考[4 号车及站牌](https://imagepphcloud.thepaper.cn/pph/image/282/437/218.jpg)、[空车侧面](https://imagepphcloud.thepaper.cn/pph/image/282/437/199.jpg)、[驾驶座](https://imagepphcloud.thepaper.cn/pph/image/282/437/223.jpg)以及[同款车头近景](https://imagepphcloud.thepaper.cn/pph/image/282/437/224.jpg)。4 号站序采用西南门、教六、经管学院、教四、泰山九栋。未将这份旧线路表当作现行出行指南。
- [华农返校图文](https://m.thepaper.cn/newsDetail_forward_26464332)中的[车尾](https://imagepphcloud.thepaper.cn/pph/image/292/921/408.jpg)、[车顶和安全环](https://imagepphcloud.thepaper.cn/pph/image/292/921/406.jpg)及[车头组照](https://imagepphcloud.thepaper.cn/pph/image/292/921/402.jpg)可见开放式长椅、前后座布局、侧栏杆和灯组。参考车尾照片拍到其他线路，尾牌用本车线路重排。
- 未获得厂家规格、准确型号和现场量测。外形参考约 5.35 米长、1.55 米车身宽、2.07 米高，后视镜伸出车身，轮距、底盘、车尾连接、座椅底箱和仪表布局均为估算。车头字样、编号与标牌是自行排版的近似表现。未分发字体、校方照片或标志原件。
- 道路、站位、草地与植物用于画面展示，没有测量站点的绝对坐标。接入时应保留原校园道路，单独置入小巴及站牌。项目中[已有的校巴](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/main/src/seasons/street.py#L341-L342)为另一种较长的封闭车型。

## 本地生成

将 Blender 5.2.2 加入 PATH 后，在当前目录中运行。重建需要本机 Windows 黑体、楷体，脚本要求新的输出目录。

~~~powershell
$blender = (Get-Command blender).Source
& $blender -b --factory-startup --disable-autoexec -t 8 --python-exit-code 1 -P build.py -- 复建 --glb
& $blender -b 复建\Zijing-04.blend --disable-autoexec -t 8 --python-exit-code 1 -P preview.py -- 小图 10 1152 01 02 03 04 05 06 07
& $blender -b --factory-startup --disable-autoexec -t 8 --python-exit-code 1 -P verify.py -- 复建
~~~

模型生成脚本按 GPL-3.0-only 提供。校方图像和名称标识保留各自权利。

## 字形

默认从 Windows 系统字体目录读取 simkai.ttf 和 simhei.ttf。其他平台可通过环境变量 WUSHAN_SIMKAI 和 WUSHAN_SIMHEI 指定可用的本地中文字体文件。替换字体时应重新核对标识的宽高、笔画与朝向。字体只在复建时读取，仓库未附字体文件。

## 出图与接入范围

在当前目录运行上面的命令，输出到新的空目录。小图用于快速检查构图。正式样张使用 Blender 5.2.2 LTS、Cycles 和 OptiX，长边 4096 像素，16 位 RGB PNG。自适应采样设为 32 至 4096 次，噪声阈值 0.009，最多反弹 12 次，使用 OpenImageDenoise。

本目录提供单独复建的模型，未覆盖校园母工程、地面、碰撞或线上站点。导入整校前仍需在同版本副本中复核位置、高差、遮挡与通行。请将生成的工程和导出文件留在本地。
