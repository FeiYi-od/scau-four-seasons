# 五山校区模型图集

[投稿与同步进度](PROGRESS.md)　·　[离线东门浏览页源码](east-viewer/)　·　[小巴和购物车的离线试驾源码](test-track/)

这里收录各模型的渲染图和原楼对照。点击图名查看全尺寸 JPEG，原始成图为 16 位 RGB PNG。场景用于独立检查，未接入整校或在线版本。机位、参考资料和推测范围详见各模型目录。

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

## 紫荆小巴 · 泰山线

按 2023 年试运行资料表现 4 号车与泰山九栋站。每排三人，共 17 个乘客位和 1 个驾驶位。扫码牌为座号演示，站牌为历史版本。 [复建源码和资料](../../models/zijing_shuttle/)

![紫荆小巴 · 泰山线](views/Zijing-04-01.jpg)

| 机位 | 全尺寸图 | 分辨率 |
|---|---|---|
| 01 | [泰山九栋站 · 到站](views/Zijing-04-01.jpg) | 4096 × 2560 |
| 02 | [乘车侧 · 红色安全环](views/Zijing-04-02.jpg) | 4096 × 2560 |
| 03 | [车尾 · 反向排座](views/Zijing-04-03.jpg) | 4096 × 2560 |
| 04 | [驾驶位 · 仪表盘](views/Zijing-04-04.jpg) | 4096 × 2560 |
| 05 | [车辆侧视](views/Zijing-04-05.jpg) | 4096 × 2560 |
| 06 | [正面 · 车头铭牌](views/Zijing-04-06.jpg) | 4096 × 2560 |
| 07 | [站牌 · 泰山线](views/Zijing-04-07.jpg) | 4096 × 2560 |
| 08 | [乘客视角 · 06 至 08 号座位](views/Zijing-04-08.jpg) | 4096 × 2560 |

## 东门 · 原汇景北门

东门人行、非机动车、机动车与保安室分设九组开关。新增四层外卖架、圆弧减速带与白色直行箭头。广场按 20×20 砖一组排布，单砖节距约 15 厘米。闸翼构造、取餐编号和绝对尺寸待现场核实。 [复建源码和资料](../../models/wushan_gates/)

![东门 · 原汇景北门](views/East-Gate-01.jpg)

| 机位 | 全尺寸图 | 分辨率 |
|---|---|---|
| 01 | [校外 · 向内俯视](views/East-Gate-01.jpg) | 4096 × 2560 |
| 02 | [校内 · 临近出口](views/East-Gate-02.jpg) | 4096 × 2560 |
| 03 | [弧窗 · 东南侧](views/East-Gate-03.jpg) | 4096 × 2560 |
| 04 | [东门 · 鸟瞰](views/East-Gate-04.jpg) | 4096 × 2560 |
| 05 | [傍晚 · 雨棚下](views/East-Gate-05.jpg) | 4096 × 2560 |
| 06 | [铺地 · 砖面与拼花](views/East-Gate-06.jpg) | 4096 × 2560 |

第六张使用[额外铺地机位](east-viewer/closeup.py)拍摄。可按[离线复建说明](east-viewer/)检查开关和铺装。

## 西门 · 榕树广场

树池、折线景墙和穿孔稻穗板。校名按本地字形重排，柱高和门区位置待核。 [复建源码和资料](../../models/wushan_gates/)

![西门 · 榕树广场](views/West-Gate-01.jpg)

| 机位 | 全尺寸图 | 分辨率 |
|---|---|---|
| 01 | [西门 · 正面](views/West-Gate-01.jpg) | 4096 × 2560 |
| 02 | [树池 · 题字与景墙](views/West-Gate-02.jpg) | 4096 × 2560 |
| 03 | [西门 · 校名柱](views/West-Gate-03.jpg) | 4096 × 2560 |
| 04 | [入校 · 鸟瞰](views/West-Gate-04.jpg) | 4096 × 2560 |
| 05 | [蓝调 · 西门广场](views/West-Gate-05.jpg) | 4096 × 2560 |
| 06 | [灯影 · 稻穗纹样](views/West-Gate-06.jpg) | 4096 × 2560 |
| 07 | [灯影 · 古榕与红砖](views/West-Gate-07.jpg) | 4096 × 2560 |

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

## 十四号楼 · 方案对照

01–04 为底本地形候选，05 为原通用楼体，06–07 为按实拍推测的坡地版本。01 和 05 同机位、同光线。两种版本只选其一。原底本仍保留。 [复建源码和资料](../../models/house14/)

![十四号楼 · 方案对照](views/House14-01.jpg)

| 机位 | 全尺寸图 | 分辨率 |
|---|---|---|
| 01 | [地形适配 · 珠江路 · 西北全景](views/House14-01.jpg) | 4096 × 2560 |
| 02 | [地形适配 · 西入口 · 门廊与楼号](views/House14-02.jpg) | 4096 × 2560 |
| 03 | [地形适配 · 东南 · 侧立面](views/House14-03.jpg) | 4096 × 2560 |
| 04 | [地形适配 · 东入口 · 下层核对](views/House14-04.jpg) | 4096 × 2560 |
| 05 | [原通用体 · 珠江路 · 西北全景](views/House14-05.jpg) | 4096 × 2560 |
| 06 | [坡地研究 · 东南 · 侧立面](views/House14-06.jpg) | 4096 × 2560 |
| 07 | [坡地研究 · 东入口 · 下层核对](views/House14-07.jpg) | 4096 × 2560 |

## 署名

地理参照数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0。模型及脚本的来源、许可与估算项见各自 README。参考照片和字体文件未随附。
