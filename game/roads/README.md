# 华山 · 游戏路网和建筑重建

从地图搜「华山」，在 12、13 栋往西园走，沿西湖北岸去 19 栋。过步桥后，可以从 1、2 栋之间穿到南排宿舍，也可以贴着湖岸走到田径场东门，再转向泳场。

![游戏实拍，从篮球场上方看游泳场、东侧校道与田径场](../guide/huashan-swim.jpg)

## 楼号与道路

橙色是替换外观的楼体，灰蓝色保留原模型。深色校道重做了路面，绿色是新增步道，紫色是入口接线。图上方为北，范围取华山核心区。图画的是实际铺装走向，避障用的局部寻路线另存。

![华山道路和建筑落位图](../guide/huashan-layout.svg)

## 同机位看变化

两列均从《游历五山》的 `play.html?capture#huashan` 截取。基准列使用 `--original-roads`，分支列用默认构建。

| 原版 | 华山分支 |
| --- | --- |
| ![原泳池与草地交叠](../guide/huashan-beforepool.jpg) | ![校平泳池、池边围栏和球场](../guide/huashan-swim.jpg) |
| ![原运动场地表](../guide/huashan-beforefield.jpg) | ![新八道跑道和足球场](../guide/huashan-field.jpg) |
| ![原宿舍入口](../guide/huashan-beforedoors.jpg) | ![重建外廊、路面和门阶接线](../guide/huashan-finaldoors.jpg) |
| ![原西湖步桥](../guide/huashan-beforelake.jpg) | ![同一座桥，修复桥面通行和两岸接缝](../guide/huashan-finallake.jpg) |

| 沿湖宿舍与校道 | 南区与北区 |
| --- | --- |
| ![田径场东门坡道和湖岸道路](../guide/huashan-gate.jpg) | ![20 至 24 栋的外廊、屋顶和楼梯间](../guide/huashan-cluster.jpg) |
| ![沿湖弧形宿舍](../guide/huashan-lakedorm.jpg) | ![33 号楼与圆庭](../guide/huashan-engineering.jpg) |
| ![学生活动中心圆厅与侧翼](../guide/huashan-activity.jpg) | ![西园北侧楼群的连廊与玻璃楼梯间](../guide/huashan-north.jpg) |

![步行视角，从泳场东侧向北看](../guide/huashan-finalwalk.jpg)

## 落位依据和误差

- 用[校方校园地图](https://www.scau.edu.cn/17991/list.htm)核对建筑分布，用 [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9)辅助判读道路与场地边缘。工程坐标来自[项目底图](../../src/campus/terrain74/inputs/geo/base.json)。[轮廓子集](footprints.json)供只检出 game 和 tools/gamekit 的环境构建。完整仓库测试逐字段比对 26 组建筑和 16 组运动场地轮廓。地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0。
- 视频开头的全校俯视图用来核对相对位置，约 8–16 秒看南区工程楼、宿舍和泳池，约 16–23 秒看跑道和沿湖弧形宿舍，约 26–30 秒看北侧楼群。使用者提供的原片和外部影像均未打包。
- 取 1920 × 1080 总览中的足球场、主泳池、33 号楼圆庭、学活圆厅、步桥、西北网球场和泳场西南侧篮球场的近似中心，拟合局部仿射变换。像素坐标从左上角起，向右为 u、向下为 v。粗略换算为东向米数 `2.019u − 0.0135v − 1930.96`，北向米数 `−0.0399u − 2.1868v + 1353.19`。这只用于交叉检查。
- 另读 8/9、19、20、24 栋及机械工程楼的屋顶中心，与底图包围盒中心相差约 3、4、4、12、5 米。24 栋距控制点较远，投影误差最大。屋顶和地基存在视差，楼体按底图地面轮廓及游戏入口落位，未把这些偏差直接加到地基上。数字表示两份资料的差异，不代表实测精度。

## 分支改动

- [十区清单](../../docs/progress/districts/roads.csv)划给华山的 114 个原始道路编号全部保留。有依据的路段才改线。24 条重铺路面，泳场东边及田径场东门的 3 条重新设弯，21 条设置局部避障。学活处的 `860508656.0` 改为两段，墙体不穿通。
- [道路配置](huashan.json)中 `bendsEN` 与 `pathsEN` 用东、北米制坐标，原生导航、`approaches` 和 `detours` 用游戏平面坐标 X、Z，Z 等于负北向。新增 11 条步道合计约 654 米，覆盖运动场、泳场、球场、1–3 栋之间、19 栋北面和 20–23 栋之间。另外 13 条入口接线衔接门阶、西园和 12、13 栋。实际落点与母路共用节点。
- 按 17 组轮廓生成 1–11 和 14–24 栋宿舍，接回 61 组原生入口平台。12、13 栋与西园保留原精模和室内路线。另重建农业工程楼、32–34 号楼、学活、47 和 48 号楼及其间的楼体、泳场服务房。只替换指定旧楼的可见三角面，保留已有楼体碰撞和入口支撑。新增屋顶和连廊仅供观看，不能据此推断可进入的楼层。
- 校平两座泳池、八道田径场和球场的地面，增加 54 个运动区碰撞体。保留西湖步桥桥板和水域限制，补桥面支撑及泳场坡道，同步更新 1 米通行格和 8 米分区出口。
- 树冠下的通道、部分宽度、楼高、窗格与背面按可见特征估算。14–18 栋门位和远处水塔缺少定位依据，未另开门或猜放水塔。分支没有对全区道路、建筑做实地测量。

## 构建与复测

分支的 Game Preview 和本地构建默认使用新版，存档与基础版隔离。首次构建需要获取锁定的公开运行版。Windows 可把 `python3` 换成 `py -3`。

```sh
python3 -I tools/gamekit/build.py --check
python3 -I tools/gamekit/build.py --serve
```

打开[华山试玩](http://127.0.0.1:4187/play.html#huashan)。在另一终端复测。浏览器检查需要 Node.js、Playwright 和 Chromium，使用系统 Edge 可设置环境变量 `WUSHAN_BROWSER=msedge`。

```sh
python3 -I tools/gamekit/test_huashan.py -v
node tools/gamekit/walk_huashan.cjs 4187
```

运行 `python3 -I tools/gamekit/build.py --original-roads --serve 4188` 可同机位对照。两个版本都可用 `--out` 构建到各自的新目录。换底图或引擎后应重新核对路基、入口和几何页。离线检查只验证配置，完整网格测试需缓存。

本次在 Windows、Python 3.10 和 Edge 下复测。基础版 `a4269f5d0644`。新模型 437,884 个三角面，gzip 后约 4.5 MiB。

- 139 条区内路段按 1 厘米间隔抽样，中心线均通过通行格检查。游戏 API 完成 278 次双向端点寻路。新步道、入口线和学活拆出的南段另以不超过 0.5 米的步长做双向直线通行检测，共 3,244 次通过。
- 西湖桥两端 `[-1228.5,-374.82]` 和 `[-1217.6,-330.62]` 间，原版南行和北行分别约 299.4 和 299.5 米，分支约 46.4 和 46.3 米。桥面中线分 64 段，双向检测均为 `clear`。以上检查针对游戏步行，未逐条实测车辆。
