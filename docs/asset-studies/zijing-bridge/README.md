# 五山 · 紫荆桥试装与减速带

[投稿进度](../PROGRESS.md) · [复建方法](https://github.com/FeiYi-od/scau-four-seasons/tree/567ca9afb62f62cd0680c70700087ba5a3009dd0/src/campus/addons/zijing_detail) · [装配偏差](https://github.com/FeiYi-od/scau-four-seasons/blob/567ca9afb62f62cd0680c70700087ba5a3009dd0/docs/model-deviations/zijing-bridge.md) · [车辆接触计算与路测](https://github.com/FeiYi-od/scau-four-seasons/blob/644b00e0e970ff1bd61d3b87a24f49648b58abe6/engine/docs/speed-humps.md)

## 从泰山向主校区看

| 原桥 | 同机位局部试装 |
| --- | --- |
| ![原桥](old.jpg) | ![试装](front.jpg) |

| 机动车道 | 非机动车道 | 人行道 |
| --- | --- | --- |
| ![车道](road.jpg) | ![骑行](bike.jpg) | ![人行](walk.jpg) |

局部试装沿用底板和 15 座桥墩。新廊柱靠近小巴原航点，外挑步道超出旧支撑，需要结合导航和碰撞再装配。下图为 Blender 5.2.2 LTS 的 Cycles 渲染缩图，包含减速带近地剖面。

![西接路与桥面](overview.jpg)

## 车辆过带

| 小巴 | 自行车直过 | 电动车沿边绕行 |
| --- | --- | --- |
| ![小巴](hump.jpg) | ![自行车](cycle1.jpg) | ![电动车](blue3.jpg) |

上图为离线回放截图。车辆轨迹按校园引擎 90 Hz 模拟记录，周围显示试装模型。独立引擎分支保留原桥，增加西侧大减速带，并为东门现有两道小减速带补上轮胎接触。西侧大带的高、宽和位置为估算。上图中替换的路面与花箱只用于试装。

底图采用[五山校园 0bdcd52](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/0bdcd524fa12bdfc9f63e8f9bb89335062847b3d)，详见[校园素材署名](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/0bdcd524fa12bdfc9f63e8f9bb89335062847b3d/engine/content/campus/CREDITS.md)及[引擎授权说明](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/0bdcd524fa12bdfc9f63e8f9bb89335062847b3d/engine/LICENSING.md)。路网数据 © OpenStreetMap contributors，适用 [ODbL 1.0](https://www.openstreetmap.org/copyright)。采用贡献者提供的过桥视频作观察参考，未上传视频原件。
