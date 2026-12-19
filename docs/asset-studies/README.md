# 五山校区模型图集

这里收录同一版源码生成的静帧。点击图名查看全尺寸 JPEG，原始成图为 16 位 RGB PNG。场景用于独立检查，未接入整校或在线版本。机位、参考资料和推测范围详见各模型目录。

使用 Blender 5.2.2 LTS、Cycles 和 RTX 5080 OptiX。长边 4096 像素，自适应采样 32 至 4096 次，噪声阈值 0.009，最多反弹 12 次，OpenImageDenoise 高质量降噪。

按各目录说明复建后，在这里用 [出图脚本](render_hq.py) 渲染。以下示例输出购物车第 1 和第 4 帧。省略帧号可渲染整套相机。WUSHAN_DEVICE 可选 OPTIX、CUDA、CPU，默认 OPTIX。不同参数请使用不同输出目录。

~~~sh
blender --factory-startup -b --disable-autoexec out/Campus-Cart.blend --python-exit-code 1 -P render_hq.py -- stills 1 4
~~~

## 校园购物车

黑色钢丝网篮、后翻网与万向轮。车体约 0.79 × 0.45 × 0.94 米，尺寸和隐藏连接件依据单张照片估算。 [复建源码和资料](../../models/campus_cart/)

![校园购物车](views/Campus-Cart-01.jpg)

| 机位 | 全尺寸图 | 分辨率 |
|---|---|---|
| 01 | [路灯下的购物车](views/Campus-Cart-01.jpg) | 4096 × 2560 |
| 02 | [整车与下层置物架](views/Campus-Cart-02.jpg) | 4096 × 2560 |
| 03 | [后翻网与握把](views/Campus-Cart-03.jpg) | 4096 × 2560 |
| 04 | [万向脚轮](views/Campus-Cart-04.jpg) | 4096 × 2560 |

## 洪泽湖北岸 · 12、13 号楼

12 号楼为体育教研部，13 号楼为校友之家。临湖面参考校方资料，侧后立面、层高与植被为估计。 [复建源码和资料](../../models/hongze_north/)

![洪泽湖北岸 · 12、13 号楼](views/Hongze-North-01.jpg)

| 机位 | 全尺寸图 | 分辨率 |
|---|---|---|
| 01 | [13号楼 · 临湖正面](views/Hongze-North-01.jpg) | 4096 × 2560 |
| 02 | [12号楼 · 临湖正面](views/Hongze-North-02.jpg) | 4096 × 2560 |
| 03 | [两楼 · 由湖面向北](views/Hongze-North-03.jpg) | 4096 × 2560 |
| 04 | [13号楼 · 门廊近景](views/Hongze-North-04.jpg) | 4096 × 2560 |
| 05 | [13号楼 · 东南斜看](views/Hongze-North-05.jpg) | 4096 × 2560 |
| 06 | [12号楼 · 西南斜看](views/Hongze-North-06.jpg) | 4096 × 2560 |
| 07 | [13号楼 · 按照片初设](views/Hongze-North-07.jpg) | 4096 × 3072 |
| 08 | [两楼 · 总平面](views/Hongze-North-08.jpg) | 4096 × 2560 |
| 09 | [湖畔 · 全景](views/Hongze-North-09.jpg) | 4096 × 2560 |

## 署名

地理参照数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0。模型及脚本的来源、许可与估算项见各自 README。参考照片和字体文件未随附。
