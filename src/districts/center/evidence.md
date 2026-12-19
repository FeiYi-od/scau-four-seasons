# 竹园宾馆南排与接待厅

从鄱阳路向北看，竹园宾馆南排的石阶位于两翼之间。沿石阶上行，穿过四柱门廊和玻璃门，正对接待台。湖畔东翼见 [lakeside.md](lakeside.md)，[田家炳体育馆](gymnasium.md)、[档案馆（49号楼）](archives.md)与[图书馆与信息馆](library.md)另记。

## 正门朝向

R78 试装和 R79 初版把南排入口放在北面，朝向内院。复核[校方 2019 年手绘地图第 1 页](https://www.scau.edu.cn/_upload/article/files/91/7b/44ce55df4b02a79ed9c344cb8705/2fbcfa2e-c34a-4dd2-a780-c524d80e6128.pdf#page=1)时，在第六教学楼北面、田家炳体育馆西侧找到南排两翼。图中低门厅和台阶朝向教六一侧的[鄱阳路](https://www.openstreetmap.org/way/856284164)。据此将南排绕原中心转向南侧，保持[楼栋轮廓](https://www.openstreetmap.org/way/986109451)和湖畔楼群原位。[宾馆地图点](https://www.openstreetmap.org/node/9115828835)在院内，只标注酒店，未标注入口。

校图用于判读方位。下面的尺寸和高程为模型取值，未作现场测量。

## 入口与大堂

- [正面](https://dimg04.tripcdn.com/images/20010800000032ahr3348.jpg)和[斜侧](https://dimg04.tripcdn.com/images/02316224x9babmwfh7D24.jpg)可见两跑石阶、四根圆柱、玻璃挑棚、黑底红字电子屏及上方的「竹園賓館」。模型从路边往上分下段 9 级、上段 8 级，每级高 138 毫米、深 320 毫米，两段之间留 1.4 米平台。上平台进深约 6 米。浅色门框外宽按照片比例估为 4.5 米。屏幕用欢迎词代替临时活动内容。
- [侧面窗格](https://dimg04.tripcdn.com/images/20040800000032ajkC006.jpg)与[入口近照](https://dimg04.tripcdn.com/images/200t0j000000ak1ur2165.jpg)用于核对四层红色遮阳格构、开窗、横百叶与浅色面板。用[南排轮廓](https://www.openstreetmap.org/way/986109451)定位，每层按 3.17 米、两翼各十个大开间估算。背面缺近照，窗位仅作推定。
- [门内侧视](https://dimg04.tripcdn.com/images/200r090000003q6hl5F5D.jpg)可见柜台与玻璃门平行。[正看前台](https://dimg04.tripcdn.com/images/200n090000003q6fg5C58.jpg)时，左侧通道标 B，右侧标 C、A。指示牌提供通行方向，各座仍缺独立轮廓对应。[校舍资料第 65 页](https://gf.gzggzy.cn/gz2/M00/43/51/CsUnsmbNkw6Aa-moAZvdJAzI81k615.pdf#page=65)表 3-8 第 53 项记载前台大厅面积 111.24 平方米。柜台、钟表和金字墙参考[酒店相册](https://jp.trip.com/hotels/guangzhou-hotel-detail-5859432/zhuyuan-hotel/photo.html)，文字和字形做了近似处理。
- [华农植保学院的湖岸照片](https://zb.scau.edu.cn/2024/0314/c15028a368409/page.htm)用于辨认水边建筑与植被。餐厅、北侧院落和各层客房未逐间复原。

## 脚本复核

以 [fit.json](../facade78/fit.json) 中 `986109451` 的基面 6.547 米为准，[model.py](model.py) 内大堂地坪高出基面 2.684 米。阶底中心约在全校 `(-212.90, -295.28, 6.93)`，由此向北经中平台、玻璃门抵达接待台。检查[机位表](../facade78/cameras.json)第 1、2、3、49 帧可依次查看这条路线，第 7 帧看北侧背面，第 8 帧保留湖岸全景。原版试装图的入口方向与本次修订不同。

相册含不同年份的照片。仓库只保留链接，照片未作贴图。字形轮廓所用字体见 [Iansui](OFL-Iansui.txt) 和 [Noto](OFL-Noto.txt) 许可。地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。

## R80 复开检查

南排仍沿原有建筑轮廓布置，门廊、前台、内廊和首层窗格一同转向。石阶下沿向南接到既有步道。模型中门厅地坪为 9.23 米，外阶前缘约为 6.93 米。门前与台阶冲突的绿化实例移至北侧，原场景树位保留。

用 Blender 5.2.2 复开整校副本，检查第 1、49、288 至 291 帧。南门正面和斜侧能看到门廊与外阶的衔接。室内复核范围包括接待台、茶几和内廊门锁。楼栋归属和各房间净尺寸仍待核实。复建见 [R80 说明](../integration80/README.md)。
