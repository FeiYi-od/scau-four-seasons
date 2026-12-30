# 启林南 · 荷园饭堂三层餐厅与双入口

这是 [QN-006](../../../../docs/progress/districts/buildings.csv) 的局部模型，地图轮廓 [205491391](https://www.openstreetmap.org/way/205491391)。金字门、临车道的「荷园食堂」门和楼内的疏散小门各自独立。模型覆盖中庭七跑楼梯、三层就餐区、窗口可见的备餐区和弧形外墙至车棚一带。全校底图仍使用既有楼体。模型范围和接地依据见[定位记录](../../../../docs/model-deviations/qilin-heyuan.md)。

## 录像对照

依据共建素材库「手持录像」中的《荷园一到三楼加外景.mov》。原片为 3840 × 2160，取进门、上楼、回望和出门片段的关键帧交叉核对。默认使用几何图案。在本机可将录像中的印刷品单独裁出，贴入原有牌框。以下时间均为片内定位。三维场景采用透视相机，手持视频的广角畸变和防抖裁切仍会造成差别。

| 时间 | 核对部位 | 生成脚本 |
| --- | --- | --- |
| 00:02 | 弧形挑檐、圆柱包板、屋面护栏和金色题字 | [entrance.py](entrance.py)、[signage.py](signage.py) |
| 00:06 | 门前铺地、两座花箱、立牌、右侧卷口伞筒 | [court.py](court.py)、[entrance.py](entrance.py) |
| 00:10 | 玻璃雨篷的点式连接件、红色题字、营业时间牌、透明软帘下缘 | [signage.py](signage.py)、[entrance.py](entrance.py) |
| 00:15 | 中间两扇向内开启的门、拉手、三色条、地面导向纹 | [entrance.py](entrance.py)、[hall.py](hall.py) |
| 00:18 | 入口左侧冰淇淋橱窗、右侧饮品铺、中央首跑、中庭显示屏和两排灯笼 | [shops.py](shops.py)、[stairs.py](stairs.py) |
| 00:22 | 回廊、挑空顶梁、转向梯、挂灯与展板背面 | [hall.py](hall.py)、[stairs.py](stairs.py) |
| 01:15、02:15 | 一楼转角的早点、调料台、伸缩排队带和窗内可见的锅具、台面与餐具 | [lower_dining.py](lower_dining.py) |
| 01:25–02:05 | 食品留样柜、17 和 18 号麻辣烫窗口、展墙、临路入口、外阶和停车处 | [lobby.py](lobby.py)、[second_gate.py](second_gate.py) |
| 03:20–04:35 | 二楼明档、7 号小份菜、8 号热煲菜、绿椅长桌和风扇 | [lower_dining.py](lower_dining.py) |
| 05:00–10:00 | 三楼小炒、特色汤饭、曲木椅、收餐台、精准农业展廊、疏散小门 | [third_dining.py](third_dining.py)、[escape.py](escape.py)、[lobby.py](lobby.py) |
| 10:25–13:20、14:38 | 窗带、弧形翼、室外空调、雨棚、车棚通道及后场双门 | [wings.py](wings.py)、[outer_yard.py](outer_yard.py) |

门后楼梯间按现场反馈示意下行出楼。梯段转向、平台与出口位置没有测量。柜内为食品留样盒，内容仅作示意。只建了从公共区可见的备餐设备，深处后厨、完整菜单和未拍到的窗口名称留待[补拍核对](https://github.com/KevinYoung-Kw/scau-wushan/issues/78)。没有添加人物、可用二维码或联系方式。门扇为静态展示，没有接入游戏通行与碰撞。

## 本机复建

在仓库根目录运行，使用 Blender 5.2.2 LTS 自带的 Python、NumPy 和本机中文字体。默认查找微软雅黑粗体、Noto Sans CJK Bold 或苹方。也可在第一个命令末尾加 `--font /path/to/font.ttc` 指向本地字体。普通字贴的形状会随字体略有变化。字体文件不打包。以下命令均在后台运行。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P engine/scripts/inspection/heyuan/build.py -- out/heyuan --optix --width 7680 --samples 192 --views 106,213,306
blender -b --factory-startup --disable-autoexec out/heyuan/heyuan.blend --python-exit-code 1 -P engine/scripts/inspection/heyuan/check_scene.py
blender -b --factory-startup --disable-autoexec out/heyuan/heyuan.blend --python-exit-code 1 -P engine/scripts/inspection/heyuan/export_glb.py -- out/heyuan/heyuan.glb
python -B engine/scripts/inspection/heyuan/check_glb.py out/heyuan/heyuan.glb --source out/heyuan/heyuan.blend
```

- 只生成工程和机位，省去 `--views` 及其参数即可。没有 OptiX 的机器去掉 `--optix` 使用 CPU。草图可用 `--width 1280 --samples 8 --views 006,018 --preview`，不写工程和机位表。
- 默认设置为 Cycles 原生 7680 × 4320、16 位 PNG、AgX、最高 192 样本、自适应阈值 0.015，间接光最多 9 次反弹。降噪使用反照率和法线辅助通道。使用 `--width 15360 --views 106` 可单独渲染 15360 × 8640 的麻辣烫与留样柜。此时使用 2048 像素分块、0.026 阈值与 CPU 降噪。显存和系统内存不足时请降低宽度。
- 共 54 台相机。门口的 002、006、010、015、018、022 等机位按原片秒数编号。005 为补充全景。`tour.json` 中 41 个机位按区域编号，与录像秒数无关。112、113 为楼梯餐牌和饮品档的出图相机，对应浏览页的 12 和 13。时间线帧号为编号加一，工程打开时在第 7 帧。并非逐帧动画。
- `check_scene.py` 与工程同目录的 `cameras.json` 配合，检查相机、输入依赖、基本构造数量、踏面高度与有限坐标。另从室外宽阶、门内过道、全部踏面和转向平台选 390 个点，分别向下验支撑、向上验净空。此项不包含横向碰撞或游戏实走。独立运行 `check_glb.py` 需 Python 3.10 或更新版本和 NumPy。带 `--source` 时还会比对源工程摘要。
- 三维预览为自包含 GLB，省去集合 90 中的环境参照和小于 5 毫米的细倒角，软帘用高度渐变代替程序材质。实时预览不含完整的 Cycles 玻璃、噪声节点与照明。检查质感请用 PNG。
- [grove.py](grove.py) 沿用启林南运动场的树冠处理方式，直接复用仓库 [geometry.py](../../../../models/wushan_gates/geometry.py) 与 [trees.py](../../../../models/wushan_gates/trees.py)。场景的程序材质和几何工具见 [common.py](common.py)。脚本采用 GPL-3.0-only。请勿将原始录像、实拍对照图、本机字体和生成的二进制文件加入本目录。

## 近景复核

| 录像时间 | 可辨信息及复原取舍 | 实现 |
| --- | --- | --- |
| 00:32–00:33 | 肠粉、汤粉面、重庆小面与精品自选。只保留能读出的 1–6 号。第四栏的「老麻抄手」为推测。 | [shops.py](shops.py) |
| 01:15、02:15 | 保温台与双层餐具车。食物、餐具细部、调料瓶和托盘排布参照画面补全。中间未拍清的灯箱保留空白。 | [service_detail.py](service_detail.py) |
| 02:35–02:40 | 楼梯餐牌的 19 个菜名与云南小锅米线立牌在高清版用独立字形。立牌挡住的标题中段留空。 | [menu_art.py](menu_art.py) |
| 02:55、04:35、07:30、07:55 | 一二楼桌心、三楼木桌外角。248、306、177 张桌贴共用一版。小字按文明用餐场景拟写，方纹没有编码。 | [table_print.py](table_print.py) |
| 一楼门厅和三层餐厅 | 柜门、卷盘、阀件、玻璃与立管。箱内细部为估算，没有检查记录或人员信息。 | [fire_cabinet.py](fire_cabinet.py) |

中庭显示屏默认待机。构建时给 `build.py` 增加 `--screen 海报.png`，原图会等比居中嵌入 4.606 m × 1.940 m 的显示区。输出工程和 GLB 各包含一份海报。校验时在下表的图片数上加 1。机位 111 可直接检查。GLB 屏幕背板使用 `extras.display_id = heyuanAtrium`。本地浏览页在「门厅中庭」「中庭大屏」支持临时选图，刷新后恢复工程内的内容。

## 贴图方案

[下载近景版模型和浏览包](https://github.com/FeiYi-od/scau-four-seasons/releases/tag/qilin-heyuan-v3) · [上一版](https://github.com/FeiYi-od/scau-four-seasons/releases/tag/qilin-heyuan-v2)

完整解压 `heyuan-viewer.zip`。打开「三维浏览.html」选择区域和机位。浏览页保留 14 个入口和细部视图，另加 41 个机位。打开「贴图对照.html」可以在同一机位拖动分割线，前 12 组比较更新前后的模型，后 9 组保留上一版的印刷品与重绘图对照。两侧都是模型渲染。浏览包中的「重绘贴图」可直接作为本版 `--posters` 的输入目录。

| 生成方式 | 依赖 | 回读参数 |
| --- | --- | --- |
| 默认几何 | 无需视频、图片或网络 | `--expect-posters 0` |
| 实拍对照 | 入口 21 张和翼部 16 张局部印刷品裁片 | `--expect-posters 37` |
| 旧版重绘 | 入口 21 张和 `dining1.png` 至 `dining5.png` 五张图集 | `--expect-posters 26` |
| 近景重绘 | `campus.png`、`fascia.png`、`notice.png`、`safety.png`，加 `dining1.png` 至 `dining9.png` 以及 `table.png` | `--expect-posters 14` |

各贴图版均用 `--posters 贴图目录`。可解包对应的 Blender 工程来取得输入，选择「文件 → 外部数据 → 解包资源」并使用当前目录。用实际解包出的 PNG 所在目录作为参数。同一目录同时有实拍和重绘时优先使用相应图集。只提供旧版入口 21 张裁片仍可建模，新增区域用几何示意。第 6 至 8 张图集应成套使用。缺少桌贴印刷图时，使用几何色带和方纹。图片尺寸与 UV 分区见 [posters.py](posters.py)。

重绘版用生成式图像按现场印刷品重绘文字和菜图，按分区 UV 贴回三维灯箱。二楼「大份」旁的「菜」按相邻「小份菜」推测，不填编号。宣传廊的 16 张餐饮与农业图片仅用于表现展墙排版，并非现场活动记录。菜品照片、微小字形和配色不能当作考据资料。校园印刷品、广告和标识归各自权利人，复用请单独核实授权。

### 从本地素材复建

| 录像时间 | 取样位置 |
| --- | --- |
| 00:09–00:10、14:34 | 门口立牌、荷园横幅、铜锅海报、营业时间牌。侧拍补足铜锅右下角被支架遮挡的部分。 |
| 00:25、00:32–00:33 | 饮品档口、灯箱、窗口贴画和后排档口。 |
| 01:15、01:29、02:15 | 早餐、麻辣烫、麻辣拌和转角窗口。 |
| 02:35–02:36、02:40 后第 8 帧 | 楼梯餐牌、下沿花纹与菜名、前方米线立牌。右上菜图有一小段超出画面，用同盘可见的边缘对称续接。 |
| 03:45、04:10、07:05 | 二楼餐牌、汤盅、荷花菜图及三楼红色灯牌。 |
| 10:35 | 室外两块布告栏的可见部分。 |

如果从原片提取，请先将上述 3840 × 2160 帧保存在本地 `frames` 目录。文件名以三位秒数表示，例如 `010.jpg`。02:40 的补充帧名为 `160-08.jpg`，从该秒起按零计数。用 FFmpeg 读取未经缩放的帧。以下指令在仓库根目录运行。

```sh
python -B engine/scripts/inspection/heyuan/posters.py frames out/prints
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P engine/scripts/inspection/heyuan/build.py -- out/heyuan --posters out/prints --optix --views 010,018
```

用上节命令检查和导出，在 `check_glb.py` 末尾追加上表对应参数。打包后的工程均可离开素材目录使用。实拍版在 Blender 和 GLB 中嵌入裁片，按四角映射校正透视，在遮挡边缘使用局部 UV 分区。原片的光影、运动模糊和有限分辨率会保留。微小文字和被挡内容无法完整恢复。仓库只跟踪脚本和说明。原片与包含现场人员的对照帧不在发布包内。
