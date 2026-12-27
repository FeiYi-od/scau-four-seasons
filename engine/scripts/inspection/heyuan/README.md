# 启林南 · 荷园饭堂正门与挑空中庭

这是 [QN-006](../../../../docs/progress/districts/buildings.csv) 的局部模型，地图轮廓 [205491391](https://www.openstreetmap.org/way/205491391)。从室外平台穿过软帘和玻璃门，可以看到两侧档口、七跑楼梯和挑空层。全校底图仍使用既有楼体。模型范围和接地依据见[定位记录](../../../../docs/model-deviations/qilin-heyuan.md)。

## 录像对照

依据共建素材库「手持录像」中的《荷园一到三楼加外景.mov》。原片为 3840 × 2160，取进门、上楼、回望和出门片段的关键帧交叉核对。默认使用几何图案。在本机可将录像中的印刷品单独裁出，贴入原有牌框。以下是最适合核对的六个机位。三维场景采用透视相机，手持视频的广角畸变和防抖裁切仍会造成差别。

| 时间 | 核对部位 | 生成脚本 |
| --- | --- | --- |
| 00:02 | 弧形挑檐、圆柱包板、屋面护栏和金色题字 | [entrance.py](entrance.py)、[signage.py](signage.py) |
| 00:06 | 门前铺地、两座花箱、立牌、右侧卷口伞筒 | [court.py](court.py)、[entrance.py](entrance.py) |
| 00:10 | 玻璃雨篷的点式连接件、红色题字、营业时间牌、透明软帘下缘 | [signage.py](signage.py)、[entrance.py](entrance.py) |
| 00:15 | 中间两扇向内开启的门、拉手、三色条、地面导向纹 | [entrance.py](entrance.py)、[hall.py](hall.py) |
| 00:18 | 入口左侧冰淇淋橱窗、右侧饮品铺、中央首跑、关屏和两排灯笼 | [shops.py](shops.py)、[stairs.py](stairs.py) |
| 00:22 | 回廊、挑空顶梁、转向梯、挂灯与展板背面 | [hall.py](hall.py)、[stairs.py](stairs.py) |

室外高差参考 01:35、10:28 与 14:38，楼梯参考 02:25、05:00 到 05:50 及 09:35 至 10:00。默认门头两组「荷园」按字形轮廓分开绘制。普通小字使用本地中文字体转网格。默认菜品和贴纸为几何示意，两个版本都省去服务电话号码。只建了画面可见的铺面与部分陈设。未建人物、后厨及各楼层完整用餐区。开门角度为静态展示，未接入通行、交互和游戏碰撞。

## 本机复建

在仓库根目录运行，使用 Blender 5.2.2 LTS 自带的 Python、NumPy 和本机中文字体。默认查找微软雅黑粗体、Noto Sans CJK Bold 或苹方。也可在第一个命令末尾加 `--font /path/to/font.ttc` 指向本地字体。普通字贴的形状会随字体略有变化。字体文件不打包。以下命令均在后台运行。

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P engine/scripts/inspection/heyuan/build.py -- out/heyuan --optix --width 7680 --samples 192 --views 006,018,005,010,002,015,022
blender -b --factory-startup --disable-autoexec out/heyuan/heyuan.blend --python-exit-code 1 -P engine/scripts/inspection/heyuan/check_scene.py
blender -b --factory-startup --disable-autoexec out/heyuan/heyuan.blend --python-exit-code 1 -P engine/scripts/inspection/heyuan/export_glb.py -- out/heyuan/heyuan.glb
python -B engine/scripts/inspection/heyuan/check_glb.py out/heyuan/heyuan.glb --source out/heyuan/heyuan.blend
```

- 只生成工程和机位，省去 `--views` 及其参数即可。没有 OptiX 的机器去掉 `--optix` 使用 CPU。草图可用 `--width 1280 --samples 8 --views 006,018 --preview`，不写工程和机位表。
- 高精度图为 Cycles 原生 7680 × 4320，AgX，最大 192 样本，自适应阈值 0.015，间接光最多 9 次反弹。降噪使用反照率和法线辅助通道。静帧编号对应秒数，**005 是补拍模型全景**，无实拍配对。另有 000、028、628、878 四个探索机位。时间线帧号为编号加一，工程打开时在第 7 帧。并非逐帧动画。
- `check_scene.py` 与工程同目录的 `cameras.json` 配合，检查相机、输入依赖、基本构造数量、踏面高度与有限坐标。另从室外宽阶、门内过道、全部踏面和转向平台选 209 个点，分别向下验支撑、向上验净空。此项不包含横向碰撞或游戏实走。独立运行 `check_glb.py` 需 Python 3.10 或更新版本和 NumPy。带 `--source` 时还会比对源工程摘要。
- 三维预览为自包含 GLB，省去集合 90 中的环境参照和小于 5 毫米的细倒角，软帘用高度渐变代替程序材质。实时预览不含完整的 Cycles 玻璃、噪声节点与照明。检查质感请用 PNG。
- [grove.py](grove.py) 沿用启林南运动场的树冠处理方式，直接复用仓库 [geometry.py](../../../../models/wushan_gates/geometry.py) 与 [trees.py](../../../../models/wushan_gates/trees.py)。场景的程序材质和几何工具见 [common.py](common.py)。脚本采用 GPL-3.0-only。请勿将原始录像、实拍对照图、本机字体和生成的二进制文件加入本目录。

## 实拍贴图版

[作者 Fork 的独立预览和机位图](https://github.com/FeiYi-od/scau-four-seasons/releases/tag/qilin-heyuan-v1)包含带贴图的模型。下载 `heyuan-viewer.zip` 并完整解压，打开 `三维浏览.html`。第 11 至 14 个机位可近看门头、铜锅海报、楼梯餐牌和饮品灯箱。浏览页使用简化材质，Cycles 渲染图单独打包。

在 Blender 打开发布版工程，从「文件 → 外部数据 → 解包资源」选择使用当前目录的文件，Blender 5.2.2 会将随工程内嵌的 21 张裁片写入同级 `textures/` 目录。复建时将 `--posters` 指向该目录。直接浏览无需解包。校园印刷品仅作为场景内的外观参考，图案、广告和标识归各自权利人。使用时请单独核对相应授权。

### 从本地素材复建

生成工程时追加 `--posters 贴图目录`。目录需包含 [posters.py](posters.py) 所列的 21 张原尺寸 PNG。未提供参数时，沿用几何图案，无需录像、FFmpeg 或网络。指定目录后，缺图或尺寸不符会在构建前报错。模型仍使用独立的牌框、软帘、支架和立牌。门楣上的金色字保留原有立体几何。

| 录像时间 | 取样位置 |
| --- | --- |
| 00:09–00:10、14:34 | 门口立牌、荷园横幅、铜锅海报、营业时间牌。侧拍补足铜锅右下角被支架遮挡的部分。 |
| 00:25、00:32–00:33 | 饮品档口、灯箱、窗口贴画和后排档口。 |
| 02:35–02:36、02:40 后第 8 帧 | 楼梯餐牌、下沿花纹与菜名、前方米线立牌。右上菜图有一小段超出画面，用同盘可见的边缘对称续接。 |
| 10:35 | 室外两块布告栏的可见部分。 |

如果从原片提取，请先将上述 3840 × 2160 帧保存在本地 `frames` 目录。文件名以三位秒数表示，例如 `010.jpg`。02:40 的补充帧名为 `160-08.jpg`，从该秒起按零计数。用 FFmpeg 读取未经缩放的帧。以下指令在仓库根目录运行。

```sh
python -B engine/scripts/inspection/heyuan/posters.py frames out/prints
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P engine/scripts/inspection/heyuan/build.py -- out/heyuan --posters out/prints --optix --views 010,018
```

用上节命令检查和导出。实拍版在 `check_glb.py` 末尾加 `--expect-posters 21`，默认版可用 `--expect-posters 0`。两种工程都能离开素材目录使用。实拍版在 Blender 和 GLB 中嵌入裁片，按四角映射校正透视，在遮挡边缘使用局部 UV 分区。原片的光影、运动模糊和有限分辨率会保留。微小文字和被挡内容无法完整恢复。仓库只跟踪脚本和说明。原片与包含现场人员的对照帧不在发布包内。
